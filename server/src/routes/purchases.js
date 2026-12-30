import express from 'express';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { fileURLToPath } from 'url';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { logAudit } from '../middleware/audit.js';
import { extractInvoiceFromFile } from '../services/ocrService.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const uploadDir = path.resolve(__dirname, '../../uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const upload = multer({ dest: uploadDir, limits: { fileSize: 15 * 1024 * 1024 } });
const router = express.Router();

router.get('/suppliers', requireAuth, async (req, res) => {
  res.json(await req.tdb.find('suppliers'));
});

router.post('/suppliers', requireAuth, requireRole('owner', 'manager'), async (req, res) => {
  const body = req.body || {};
  if (!body.name) return res.status(400).json({ error: 'Supplier name required' });
  const sup = await req.tdb.create('suppliers', {
    name: body.name,
    gstin: body.gstin || '',
    phone: body.phone || '',
    email: body.email || '',
    address: body.address || '',
    leadTimeDays: Number(body.leadTimeDays || 5),
    creditDays: Number(body.creditDays || 30),
    balance: Number(body.balance || 0),
  });
  await logAudit(req.user, 'SUPPLIER_CREATED', 'Supplier', sup._id, `Added supplier ${sup.name}`);
  res.status(201).json(sup);
});

router.post('/suppliers/:id/pay', requireAuth, requireRole('owner', 'manager'), async (req, res) => {
  const sup = await req.tdb.findById('suppliers', req.params.id);
  if (!sup) return res.status(404).json({ error: 'Supplier not found' });
  const amount = Number(req.body.amount || 0);
  if (amount <= 0) return res.status(400).json({ error: 'Valid amount required' });
  const newBal = Math.max(0, Number(sup.balance || 0) - amount);
  await req.tdb.updateById('suppliers', sup._id, { balance: newBal });
  const entry = await req.tdb.create('ledgerEntries', {
    entityType: 'supplier',
    entityId: sup._id,
    entityName: sup.name,
    date: new Date().toISOString().slice(0, 10),
    type: 'payment',
    referenceNo: req.body.referenceNo || `SUP-PAY-${Date.now().toString().slice(-4)}`,
    debit: amount,
    credit: 0,
    balanceAfter: newBal,
    notes: req.body.notes || 'Supplier payment',
    createdBy: req.user.name,
  });
  await logAudit(req.user, 'SUPPLIER_PAYMENT', 'Supplier', sup._id, `Paid ₹${amount} to ${sup.name}`);
  res.json({ balance: newBal, entry });
});

router.get('/', requireAuth, async (req, res) => {
  const list = await req.tdb.find('purchases');
  res.json(list.sort((a, b) => String(b.invoiceDate || '').localeCompare(String(a.invoiceDate || ''))));
});

router.post('/ocr-scan', requireAuth, upload.single('invoice'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Please upload a GST bill image or PDF' });
  try {
    const [products, org] = await Promise.all([
      req.tdb.find('products'),
      req.tdb.findById('organizations', req.user.orgId),
    ]);
    const extracted = await extractInvoiceFromFile(req.file, products, org);
    await logAudit(req.user, 'INVOICE_OCR_SCANNED', 'Purchase', req.file.originalname, `Scanned GST bill via ${extracted.extractionEngine}`);
    res.json(extracted);
  } finally {
    try {
      fs.unlinkSync(req.file.path);
    } catch {}
  }
});

router.post('/', requireAuth, requireRole('owner', 'manager', 'storekeeper'), async (req, res) => {
  const body = req.body || {};
  const supplier = body.supplierId ? await req.tdb.findById('suppliers', body.supplierId) : null;
  const items = Array.isArray(body.items) ? body.items : [];
  if (!items.length) return res.status(400).json({ error: 'At least one item is required' });

  let subtotal = 0;
  let gstAmount = 0;
  for (const item of items) {
    const lineBase = Number(item.qty || 0) * Number(item.rate || 0);
    const lineGst = (lineBase * Number(item.gstRate || 0)) / 100;
    subtotal += lineBase;
    gstAmount += lineGst;
  }
  const discount = Number(body.discount || 0);
  const creditNoteAmount = Number(body.creditNoteAmount || 0);
  const total = Math.max(0, Math.round(subtotal + gstAmount - discount - creditNoteAmount));
  const paidAmount = Number(body.paidAmount || 0);
  const type = body.type || 'purchase';
  const status = body.status || 'received';

  const purchase = await req.tdb.create('purchases', {
    poNumber: body.poNumber || `PO-${Date.now().toString().slice(-5)}`,
    invoiceNo: body.invoiceNo || `GRN-${Date.now().toString().slice(-5)}`,
    invoiceDate: body.invoiceDate || new Date().toISOString().slice(0, 10),
    supplierId: supplier?._id || body.supplierId || '',
    supplierName: supplier?.name || body.supplierName || 'Supplier',
    branchId: body.branchId || req.user.branchId || '',
    type,
    status,
    items,
    subtotal: Number(subtotal.toFixed(2)),
    gstAmount: Number(gstAmount.toFixed(2)),
    discount,
    creditNoteAmount,
    total,
    paidAmount,
    dueDate: body.dueDate || new Date(Date.now() + (supplier?.creditDays || 30) * 86400000).toISOString().slice(0, 10),
    schemeNotes: body.schemeNotes || '',
    ocrSource: Boolean(body.ocrSource),
    createdBy: req.user.name,
  });

  if (type === 'purchase' && status === 'received') {
    for (const item of items) {
      if (!item.productId) continue;
      const totalQty = Number(item.qty || 0) + Number(item.schemeFreeQty || 0);
      await req.tdb.create('batches', {
        productId: item.productId,
        branchId: purchase.branchId,
        batchNo: item.batchNo || `B-${Date.now().toString().slice(-4)}`,
        mfgDate: item.mfgDate || purchase.invoiceDate,
        expiryDate: item.expiryDate || new Date(Date.now() + 270 * 86400000).toISOString().slice(0, 10),
        qty: totalQty,
        damagedQty: 0,
        purchaseRate: Number(item.rate || 0),
        mrp: Number(item.mrp || item.rate || 0),
        supplierId: purchase.supplierId,
        invoiceNo: purchase.invoiceNo,
        lastSoldAt: purchase.invoiceDate,
      });
    }
    if (supplier) {
      const unpaid = Math.max(0, total - paidAmount);
      const newBal = Number(supplier.balance || 0) + unpaid;
      await req.tdb.updateById('suppliers', supplier._id, { balance: newBal });
      await req.tdb.create('ledgerEntries', {
        entityType: 'supplier',
        entityId: supplier._id,
        entityName: supplier.name,
        date: purchase.invoiceDate,
        type: 'purchase',
        referenceNo: purchase.invoiceNo,
        debit: paidAmount,
        credit: total,
        balanceAfter: newBal,
        notes: body.ocrSource ? 'GST Bill OCR auto-import' : 'Goods Receipt',
        createdBy: req.user.name,
      });
    }
  } else if ((type === 'return' || type === 'expiry_claim') && supplier) {
    const newBal = Math.max(0, Number(supplier.balance || 0) - total);
    await req.tdb.updateById('suppliers', supplier._id, { balance: newBal });
    await req.tdb.create('ledgerEntries', {
      entityType: 'supplier',
      entityId: supplier._id,
      entityName: supplier.name,
      date: purchase.invoiceDate,
      type: 'credit_note',
      referenceNo: purchase.invoiceNo,
      debit: total,
      credit: 0,
      balanceAfter: newBal,
      notes: `${type === 'expiry_claim' ? 'Expiry claim' : 'Purchase return'} credit note`,
      createdBy: req.user.name,
    });
  }

  await logAudit(req.user, 'PURCHASE_SAVED', 'Purchase', purchase._id, `${type.toUpperCase()} ${purchase.invoiceNo} (₹${total})`);
  res.status(201).json(purchase);
});

export default router;
