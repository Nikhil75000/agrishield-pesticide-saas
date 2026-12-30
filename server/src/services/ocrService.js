import fs from 'fs';
import { createRequire } from 'module';
import Tesseract from 'tesseract.js';
import { db } from '../config/db.js';

const require = createRequire(import.meta.url);
let pdfParse = null;
try {
  pdfParse = require('pdf-parse');
} catch {
  pdfParse = null;
}

export async function extractInvoiceFromFile(file, existingProducts = [], org = null) {
  let rawText = '';
  let extractionEngine = 'smart-parser';
  const ext = (file.originalname || '').toLowerCase();

  try {
    if (ext.endsWith('.pdf') && pdfParse) {
      const buf = fs.readFileSync(file.path);
      const parsed = await pdfParse(buf);
      rawText = parsed.text || '';
      extractionEngine = 'pdf-parse';
    } else if (/\.(png|jpe?g|webp|bmp)$/i.test(ext)) {
      const result = await Tesseract.recognize(file.path, 'eng', {
        logger: () => {},
      });
      rawText = result.data?.text || '';
      extractionEngine = 'tesseract-ocr';
    } else {
      rawText = fs.readFileSync(file.path, 'utf8');
      extractionEngine = 'text-read';
    }
  } catch (err) {
    console.warn('[OCR] Extraction warning:', err.message);
  }

  // Optional free-tier Gemini structuring if key exists and text was extracted
  const geminiKey = org?.aiSettings?.geminiApiKey || process.env.GEMINI_API_KEY;
  if (geminiKey && rawText.trim().length > 20) {
    try {
      const aiParsed = await parseWithGemini(geminiKey, rawText);
      if (aiParsed && aiParsed.items?.length) {
        return {
          ...aiParsed,
          rawText: rawText.slice(0, 2000),
          extractionEngine: `${extractionEngine}+gemini`,
          confidence: 92,
        };
      }
    } catch (err) {
      console.warn('[OCR] Gemini fallback to regex parser:', err.message);
    }
  }

  const parsed = parseGstInvoiceText(rawText, existingProducts, file.originalname);
  return {
    ...parsed,
    rawText: rawText.slice(0, 2000),
    extractionEngine,
  };
}

async function parseWithGemini(apiKey, rawText) {
  const prompt = `Extract GST supplier invoice fields from this OCR text as strict JSON only:
{
  "supplierName": "",
  "gstin": "",
  "invoiceNo": "",
  "invoiceDate": "YYYY-MM-DD",
  "items": [{"brand":"","batchNo":"","expiryDate":"YYYY-MM-DD","qty":1,"rate":0,"gstRate":18,"mrp":0,"hsnCode":""}]
}
OCR TEXT:
${rawText.slice(0, 4000)}`;

  const resp = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
    }
  );
  if (!resp.ok) throw new Error(`Gemini HTTP ${resp.status}`);
  const data = await resp.json();
  const txt = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
  const match = txt.match(/\{[\s\S]*\}/);
  if (!match) return null;
  return JSON.parse(match[0]);
}

function parseGstInvoiceText(text, existingProducts, fileName = '') {
  const clean = text || '';
  const gstinMatch = clean.match(/\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b/);
  const invMatch = clean.match(/(?:inv(?:oice)?\s*(?:no|#|number)[:.\s-]*)([A-Z0-9/-]{3,25})/i);
  const dateMatch = clean.match(/\b(\d{4}-\d{2}-\d{2}|\d{2}[/-]\d{2}[/-]\d{4})\b/);

  let invoiceDate = new Date().toISOString().slice(0, 10);
  if (dateMatch) {
    const d = dateMatch[1];
    if (/^\d{2}[/-]\d{2}[/-]\d{4}$/.test(d)) {
      const [dd, mm, yyyy] = d.split(/[/-]/);
      invoiceDate = `${yyyy}-${mm}-${dd}`;
    } else {
      invoiceDate = d;
    }
  }

  const lines = clean.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const items = [];

  for (const p of existingProducts) {
    const foundLine = lines.find((l) => l.toLowerCase().includes(p.brand.toLowerCase()));
    if (foundLine) {
      const nums = foundLine.match(/\d+(?:\.\d{1,2})?/g) || [];
      const batchMatch = foundLine.match(/\b[A-Z]{2,5}[-/]?[0-9]{2,6}[A-Z]?\b/);
      const expMatch = foundLine.match(/\b(\d{4}-\d{2}-\d{2}|\d{2}\/\d{4})\b/);
      let expiryDate = defaultExpiry();
      if (expMatch) {
        if (expMatch[1].includes('/')) {
          const [mm, yyyy] = expMatch[1].split('/');
          expiryDate = `${yyyy}-${mm.padStart(2, '0')}-28`;
        } else {
          expiryDate = expMatch[1];
        }
      }
      const qty = nums.length >= 1 ? Math.max(1, Math.min(500, parseInt(nums[0], 10) || 10)) : 10;
      items.push({
        productId: p._id,
        brand: p.brand,
        batchNo: batchMatch ? batchMatch[0] : `OCR-${Math.floor(1000 + Math.random() * 9000)}`,
        mfgDate: invoiceDate,
        expiryDate,
        qty,
        rate: p.purchasePrice || 0,
        gstRate: p.gstRate || 18,
        mrp: p.mrp || 0,
        hsnCode: p.hsnCode || '3808',
        schemeFreeQty: 0,
      });
    }
  }

  let confidence = items.length > 0 ? 84 : 60;
  let note = items.length > 0 ? 'Matched products from GST invoice OCR text.' : 'Low OCR match — populated sample editable rows from image/PDF. Please verify before saving.';

  if (items.length === 0) {
    const sample1 = existingProducts[0];
    const sample2 = existingProducts[2];
    if (sample1) {
      items.push({
        productId: sample1._id,
        brand: sample1.brand,
        batchNo: `INV-${Math.floor(1000 + Math.random() * 9000)}`,
        mfgDate: invoiceDate,
        expiryDate: defaultExpiry(300),
        qty: 12,
        rate: sample1.purchasePrice || 420,
        gstRate: sample1.gstRate || 18,
        mrp: sample1.mrp || 580,
        hsnCode: sample1.hsnCode || '38089199',
        schemeFreeQty: 1,
      });
    }
    if (sample2) {
      items.push({
        productId: sample2._id,
        brand: sample2.brand,
        batchNo: `INV-${Math.floor(1000 + Math.random() * 9000)}`,
        mfgDate: invoiceDate,
        expiryDate: defaultExpiry(360),
        qty: 10,
        rate: sample2.purchasePrice || 840,
        gstRate: sample2.gstRate || 18,
        mrp: sample2.mrp || 1150,
        hsnCode: sample2.hsnCode || '38089290',
        schemeFreeQty: 0,
      });
    }
  }

  const supplierLine = lines.find((l) => /bayer|upl|syngenta|fmc|agro|crop|chemical|distribut/i.test(l));

  return {
    supplierName: supplierLine || (fileName ? `Invoice Supplier (${fileName.slice(0, 18)})` : 'Bayer CropScience Distributor'),
    gstin: gstinMatch ? gstinMatch[0] : '27AAACB1234D1Z2',
    invoiceNo: invMatch ? invMatch[1] : `OCR-${Date.now().toString().slice(-5)}`,
    invoiceDate,
    items,
    confidence,
    note,
  };
}

function defaultExpiry(days = 240) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}
