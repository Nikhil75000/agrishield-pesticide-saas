import express from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { logAudit } from '../middleware/audit.js';

const router = express.Router();

router.get('/', requireAuth, async (req, res) => {
  const [branches, transfers, deliveries] = await Promise.all([
    req.tdb.find('branches'),
    req.tdb.find('transfers'),
    req.tdb.find('deliveries'),
  ]);
  res.json({ branches, transfers, deliveries });
});

router.post('/', requireAuth, requireRole('owner'), async (req, res) => {
  const b = req.body || {};
  const created = await req.tdb.create('branches', {
    name: b.name,
    code: b.code || 'BR',
    address: b.address || '',
    city: b.city || '',
    state: b.state || '',
    phone: b.phone || '',
    licenceNo: b.licenceNo || '',
    isMain: false,
  });
  await logAudit(req.user, 'BRANCH_CREATED', 'Branch', created._id, `Added branch ${created.name}`);
  res.status(201).json(created);
});

router.post('/transfer', requireAuth, requireRole('owner', 'manager', 'storekeeper'), async (req, res) => {
  const { fromBranchId, toBranchId, productId, batchId, qty, notes } = req.body || {};
  const quantity = Number(qty || 0);
  if (!fromBranchId || !toBranchId || !batchId || quantity <= 0) {
    return res.status(400).json({ error: 'Valid source, destination, batch, and quantity required' });
  }
  const srcBatch = await req.tdb.findById('batches', batchId);
  if (!srcBatch || srcBatch.qty < quantity) return res.status(400).json({ error: 'Insufficient stock in source batch' });

  const [fromBr, toBr, prod] = await Promise.all([
    req.tdb.findById('branches', fromBranchId),
    req.tdb.findById('branches', toBranchId),
    req.tdb.findById('products', productId || srcBatch.productId),
  ]);

  await req.tdb.updateById('batches', srcBatch._id, { qty: srcBatch.qty - quantity });
  await req.tdb.create('batches', {
    productId: srcBatch.productId,
    branchId: toBranchId,
    batchNo: srcBatch.batchNo,
    mfgDate: srcBatch.mfgDate,
    expiryDate: srcBatch.expiryDate,
    qty: quantity,
    damagedQty: 0,
    purchaseRate: srcBatch.purchaseRate,
    mrp: srcBatch.mrp,
    supplierId: srcBatch.supplierId,
    invoiceNo: `TRF-${srcBatch.batchNo}`,
    lastSoldAt: new Date().toISOString().slice(0, 10),
  });

  const trf = await req.tdb.create('transfers', {
    fromBranchId,
    fromBranchName: fromBr?.name || 'Source',
    toBranchId,
    toBranchName: toBr?.name || 'Destination',
    productId: srcBatch.productId,
    brand: prod?.brand || 'Product',
    batchId,
    batchNo: srcBatch.batchNo,
    qty: quantity,
    status: 'completed',
    requestedBy: req.user.name,
    notes: notes || '',
  });
  await logAudit(req.user, 'STOCK_TRANSFER', 'Transfer', trf._id, `Transferred ${quantity} ${trf.brand} (${trf.batchNo}) to ${trf.toBranchName}`);
  res.status(201).json(trf);
});

router.patch('/deliveries/:id', requireAuth, async (req, res) => {
  const updated = await req.tdb.updateById('deliveries', req.params.id, req.body);
  if (!updated) return res.status(404).json({ error: 'Delivery not found' });
  await logAudit(req.user, 'DELIVERY_UPDATED', 'Delivery', updated._id, `Delivery ${updated.invoiceNo} -> ${updated.status}`);
  res.json(updated);
});

export default router;
