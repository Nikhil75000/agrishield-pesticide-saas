import express from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { logAudit } from '../middleware/audit.js';

const router = express.Router();

router.get('/licences', requireAuth, async (req, res) => {
  const list = await req.tdb.find('licences');
  const today = new Date().toISOString().slice(0, 10);
  const in30 = new Date();
  in30.setDate(in30.getDate() + 30);
  const in30Str = in30.toISOString().slice(0, 10);
  res.json(
    list.map((l) => ({
      ...l,
      status: l.expiryDate < today ? 'expired' : l.expiryDate <= in30Str ? 'expiring_soon' : 'active',
    }))
  );
});

router.post('/licences', requireAuth, requireRole('owner', 'manager'), async (req, res) => {
  const b = req.body || {};
  const created = await req.tdb.create('licences', {
    branchId: b.branchId || req.user.branchId || '',
    type: b.type || 'Insecticide Retail Licence',
    licenceNo: b.licenceNo || '',
    issuedBy: b.issuedBy || 'Dept. of Agriculture',
    issueDate: b.issueDate || '',
    expiryDate: b.expiryDate || '',
    notes: b.notes || '',
  });
  await logAudit(req.user, 'LICENCE_ADDED', 'Licence', created._id, `Added ${created.type} (${created.licenceNo})`);
  res.status(201).json(created);
});

router.get('/registers', requireAuth, async (req, res) => {
  const [products, batches, sales] = await Promise.all([
    req.tdb.find('products'),
    req.tdb.find('batches'),
    req.tdb.find('sales'),
  ]);
  const today = new Date().toISOString().slice(0, 10);

  const stockRegister = batches.map((b) => {
    const p = products.find((x) => x._id === b.productId) || {};
    return {
      date: b.mfgDate || b.createdAt?.slice(0, 10),
      brand: p.brand,
      technicalName: p.technicalName,
      company: p.company,
      batchNo: b.batchNo,
      mfgDate: b.mfgDate,
      expiryDate: b.expiryDate,
      supplierInvoice: b.invoiceNo,
      qty: b.qty,
      damagedQty: b.damagedQty || 0,
      status: p.banned ? 'BANNED' : p.recalled ? 'RECALLED' : b.expiryDate < today ? 'EXPIRED' : 'ACTIVE',
    };
  });

  const salesRegister = [];
  for (const s of sales) {
    if (s.status === 'returned') continue;
    for (const i of s.items || []) {
      salesRegister.push({
        date: s.date,
        invoiceNo: s.invoiceNo,
        customerName: s.customerName,
        brand: i.brand,
        technicalName: i.technicalName,
        batchNo: i.batchNo,
        expiryDate: i.expiryDate,
        qty: i.qty,
        unit: i.unit,
        rate: i.rate,
        gstRate: i.gstRate,
        lineTotal: i.lineTotal,
      });
    }
  }

  const blockedProducts = products.filter((p) => p.banned || p.recalled);
  res.json({ stockRegister, salesRegister, blockedProducts });
});

router.get('/audit-logs', requireAuth, async (req, res) => {
  const logs = await req.tdb.find('auditLogs');
  res.json(logs.sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || ''))).slice(0, 150));
});

export default router;
