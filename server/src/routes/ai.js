import express from 'express';
import { requireAuth } from '../middleware/auth.js';
import { logAudit } from '../middleware/audit.js';
import { processChatMessage, confirmChatAction } from '../services/aiService.js';
import { generateSmartReorders } from '../services/forecastService.js';
import { getSprayWeatherAdvisory } from '../services/weatherService.js';
import { generateDailySummary, sendWhatsAppMessage, buildWhatsAppLink } from '../services/whatsappService.js';
import { runAutoReminders } from '../services/automationService.js';

const router = express.Router();

router.get('/chat/history', requireAuth, async (req, res) => {
  const sessionId = req.query.sessionId || 'default';
  const msgs = (await req.tdb.find('chatMessages', { sessionId })).sort((a, b) =>
    String(a.createdAtIso || a.createdAt).localeCompare(String(b.createdAtIso || b.createdAt))
  );
  res.json(msgs);
});

router.post('/chat/message', requireAuth, async (req, res) => {
  const { message, sessionId } = req.body || {};
  if (!message) return res.status(400).json({ error: 'Message required' });
  const assistantMsg = await processChatMessage(message, req.user, sessionId || 'default');
  res.json(assistantMsg);
});

router.post('/chat/confirm', requireAuth, async (req, res) => {
  const { messageId, decision } = req.body || {};
  try {
    const result = await confirmChatAction(messageId, decision, req.user);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.get('/reorders', requireAuth, async (req, res) => {
  res.json(await generateSmartReorders(req.user.orgId));
});

router.post('/reorders/approve', requireAuth, async (req, res) => {
  const item = req.body;
  const po = await req.tdb.create('purchases', {
    poNumber: `PO-SR-${Date.now().toString().slice(-4)}`,
    invoiceNo: `DRAFT-${Date.now().toString().slice(-4)}`,
    invoiceDate: new Date().toISOString().slice(0, 10),
    supplierId: item.supplierId,
    supplierName: item.supplierName,
    branchId: req.user.branchId || '',
    type: 'purchase',
    status: 'ordered',
    items: [
      {
        productId: item.productId,
        brand: item.brand,
        qty: item.suggestedQty,
        rate: Math.round(item.estimatedCost / Math.max(1, item.suggestedQty)),
        gstRate: 18,
      },
    ],
    subtotal: item.estimatedCost,
    gstAmount: 0,
    discount: 0,
    creditNoteAmount: 0,
    total: item.estimatedCost,
    paidAmount: 0,
    dueDate: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    schemeNotes: `Smart Reorder (${item.season}) approved`,
    ocrSource: false,
    createdBy: req.user.name,
  });
  await logAudit(req.user, 'SMART_REORDER_APPROVED', 'Purchase', po._id, `Approved PO ${po.poNumber} for ${item.brand}`);
  res.status(201).json(po);
});

router.get('/weather', requireAuth, async (req, res) => {
  const org = (await req.tdb.findById('organizations', req.user.orgId)) || {};
  const data = await getSprayWeatherAdvisory(
    org.aiSettings?.weatherLat || 19.9975,
    org.aiSettings?.weatherLon || 73.7898,
    org.aiSettings?.weatherLocationName || 'Nashik, Maharashtra'
  );
  res.json(data);
});

router.get('/daily-summary', requireAuth, async (req, res) => {
  res.json(await generateDailySummary(req.user.orgId));
});

router.get('/reminders', requireAuth, async (req, res) => {
  res.json(await req.tdb.find('reminders'));
});

router.post('/reminders/auto-scan', requireAuth, async (req, res) => {
  const result = await runAutoReminders(req.user.orgId);
  await logAudit(req.user, 'AUTO_REMINDERS_SCAN', 'Reminder', req.user.orgId, `Auto-generated ${result.generatedCount} smart reminders`);
  res.json(result);
});

// Offers & UPI payment link broadcast to opted-in farmers
router.post('/broadcast/offers', requireAuth, async (req, res) => {
  const { title, message, includePaymentLink } = req.body || {};
  if (!message) return res.status(400).json({ error: 'Offer message is required' });
  const [customers, org] = await Promise.all([
    req.tdb.find('customers'),
    req.tdb.findById('organizations', req.user.orgId),
  ]);
  const optedIn = customers.filter((c) => c.optedInWhatsApp !== false && c.phone);
  const recipients = optedIn.map((c) => {
    const upiLine =
      includePaymentLink && org?.upiId && Number(c.balance || 0) > 0
        ? `\nPay Pending Balance (₹${c.balance}): upi://pay?pa=${encodeURIComponent(org.upiId)}&pn=${encodeURIComponent(org.name || 'AgroShop')}&am=${c.balance}&cu=INR`
        : '';
    const fullText = `Namaste ${c.name} ji,\n*${title || org?.name || 'Special Offer'}*\n${message}${upiLine}`;
    return {
      customerId: c._id,
      name: c.name,
      village: c.village,
      phone: c.phone,
      waLink: buildWhatsAppLink(c.phone, fullText),
    };
  });
  await logAudit(req.user, 'OFFER_BROADCAST_PREPARED', 'Customer', req.user.orgId, `Prepared WhatsApp offer for ${recipients.length} opted-in farmers`);
  res.json({ count: recipients.length, recipients });
});

router.post('/reminders/:id/send', requireAuth, async (req, res) => {
  const rem = await req.tdb.findById('reminders', req.params.id);
  if (!rem) return res.status(404).json({ error: 'Reminder not found' });
  const delivery = await sendWhatsAppMessage(rem.targetPhone, `${rem.title}\n${rem.message}`, req.user.orgId);
  const updated = await req.tdb.updateById('reminders', rem._id, { status: 'sent' });
  await logAudit(req.user, 'WHATSAPP_REMINDER_SENT', 'Reminder', rem._id, `Sent via ${delivery.provider}`);
  res.json({ reminder: updated, delivery });
});

router.get('/crop-labels', requireAuth, async (req, res) => {
  res.json(await req.tdb.find('cropLabels'));
});

router.get('/disease-scans', requireAuth, async (req, res) => {
  const scans = await req.tdb.find('diseaseScans');
  res.json(scans.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))));
});

router.post('/disease-scan', requireAuth, async (req, res) => {
  const { crop, symptoms, customerId, customerName, imageName } = req.body || {};
  if (!crop) return res.status(400).json({ error: 'Crop is required' });
  const labels = await req.tdb.find('cropLabels');
  const lowerSym = String(symptoms || '').toLowerCase();

  const cropMatches = labels.filter((l) => l.crop.toLowerCase() === String(crop).toLowerCase());
  let matched = cropMatches.find((l) =>
    lowerSym.split(/\s+/).some((w) => w.length > 3 && l.pestOrDisease.toLowerCase().includes(w))
  );
  if (!matched) matched = cropMatches[0] || null;

  const detectedDisease = matched
    ? matched.pestOrDisease
    : `Unverified symptom on ${crop} — Agronomist review required`;

  const advice = matched
    ? `Approved Label Match (${matched.approvedSource}): ${matched.brand} (${matched.technicalName}) — Dosage: ${matched.dosagePerLitre} (${matched.dosagePerAcre}). Waiting Period: ${matched.waitingPeriodDays} days. ${matched.notes} — NOTE: Dosage taken strictly from approved label data, never AI-invented.`
    : 'No approved label match found in local CIB&RC database. Please consult an agronomist/expert before recommending any chemical.';

  const scan = await req.tdb.create('diseaseScans', {
    customerId: customerId || '',
    customerName: customerName || 'Walk-in Farmer',
    crop,
    symptoms: symptoms || 'Leaf photo uploaded',
    imageName: imageName || 'crop_photo.jpg',
    detectedDisease,
    confidence: matched ? 86 : 45,
    status: 'pending_review',
    matchedLabelId: matched?._id || '',
    advice,
    expertNotes: '',
  });
  await logAudit(req.user, 'DISEASE_SCAN_CREATED', 'DiseaseScan', scan._id, `Scanned ${crop}: ${detectedDisease}`);
  res.status(201).json(scan);
});

router.post('/disease-scans/:id/approve', requireAuth, async (req, res) => {
  const updated = await req.tdb.updateById('diseaseScans', req.params.id, {
    status: 'expert_approved',
    expertNotes: req.body.expertNotes || `Reviewed & approved by ${req.user.name}`,
  });
  if (!updated) return res.status(404).json({ error: 'Scan not found' });
  await logAudit(req.user, 'DISEASE_SCAN_APPROVED', 'DiseaseScan', updated._id, `Expert approved advice for ${updated.crop}`);
  res.json(updated);
});

export default router;
