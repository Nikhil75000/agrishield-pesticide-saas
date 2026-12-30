import express from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { logAudit } from '../middleware/audit.js';

const router = express.Router();

router.get('/', requireAuth, async (req, res) => {
  const { branchId } = req.query;
  const [products, batches] = await Promise.all([req.tdb.find('products'), req.tdb.find('batches')]);
  const today = new Date().toISOString().slice(0, 10);
  const in30 = new Date();
  in30.setDate(in30.getDate() + 30);
  const in30Str = in30.toISOString().slice(0, 10);
  const deadCutoff = new Date();
  deadCutoff.setDate(deadCutoff.getDate() - 90);
  const deadStr = deadCutoff.toISOString().slice(0, 10);

  const enriched = products.map((p) => {
    const pBatches = batches
      .filter((b) => b.productId === p._id && (!branchId || b.branchId === branchId))
      .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));

    const validQty = pBatches
      .filter((b) => b.expiryDate >= today && b.qty > 0)
      .reduce((s, b) => s + Number(b.qty || 0), 0);
    const expiredQty = pBatches
      .filter((b) => b.expiryDate < today && b.qty > 0)
      .reduce((s, b) => s + Number(b.qty || 0), 0);
    const damagedQty = pBatches.reduce((s, b) => s + Number(b.damagedQty || 0), 0);
    const fefoBatch = pBatches.find((b) => b.expiryDate >= today && b.qty > 0) || null;
    const expiringSoon = pBatches.some((b) => b.expiryDate >= today && b.expiryDate <= in30Str && b.qty > 0);
    const deadStock = pBatches.some((b) => b.qty > 0 && b.lastSoldAt && b.lastSoldAt < deadStr);

    return {
      ...p,
      validQty,
      expiredQty,
      damagedQty,
      totalCartons: p.unitsPerCarton ? Number((validQty / p.unitsPerCarton).toFixed(2)) : 0,
      lowStock: !p.banned && !p.recalled && validQty < (p.reorderLevel || 20),
      expiringSoon,
      deadStock,
      fefoBatch,
      batches: pBatches,
    };
  });

  res.json(enriched);
});

router.get('/barcode/:code', requireAuth, async (req, res) => {
  const code = req.params.code.trim();
  const product = await req.tdb.findOne('products', { barcode: code });
  if (!product) return res.status(404).json({ error: `No product found for barcode ${code}` });
  const today = new Date().toISOString().slice(0, 10);
  const batches = (await req.tdb.find('batches', { productId: product._id }))
    .filter((b) => b.expiryDate >= today && b.qty > 0)
    .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
  res.json({ product, fefoBatch: batches[0] || null, batches });
});

router.post('/', requireAuth, requireRole('owner', 'manager', 'storekeeper'), async (req, res) => {
  const body = req.body || {};
  if (!body.brand || !body.technicalName) {
    return res.status(400).json({ error: 'Brand and technical name are required' });
  }
  const created = await req.tdb.create('products', {
    ...body,
    hsnCode: body.hsnCode || '38089199',
    gstRate: Number(body.gstRate ?? 18),
    mrp: Number(body.mrp || 0),
    sellingPrice: Number(body.sellingPrice || body.mrp || 0),
    dealerPrice: Number(body.dealerPrice || body.sellingPrice || 0),
    purchasePrice: Number(body.purchasePrice || 0),
    unitsPerCarton: Number(body.unitsPerCarton || 20),
    reorderLevel: Number(body.reorderLevel || 20),
    crops: Array.isArray(body.crops) ? body.crops : String(body.crops || '').split(',').map((s) => s.trim()).filter(Boolean),
    banned: Boolean(body.banned),
    recalled: Boolean(body.recalled),
  });
  await logAudit(req.user, 'PRODUCT_CREATED', 'Product', created._id, `Added product ${created.brand}`);
  res.status(201).json(created);
});

router.put('/:id', requireAuth, requireRole('owner', 'manager', 'storekeeper'), async (req, res) => {
  const updated = await req.tdb.updateById('products', req.params.id, req.body);
  if (!updated) return res.status(404).json({ error: 'Product not found' });
  await logAudit(req.user, 'PRODUCT_UPDATED', 'Product', updated._id, `Updated product ${updated.brand}`, req.body);
  res.json(updated);
});

router.post('/:id/batches', requireAuth, requireRole('owner', 'manager', 'storekeeper'), async (req, res) => {
  const product = await req.tdb.findById('products', req.params.id);
  if (!product) return res.status(404).json({ error: 'Product not found' });
  const { batchNo, mfgDate, expiryDate, qty, damagedQty, purchaseRate, mrp, branchId, supplierId, invoiceNo } = req.body;
  if (!batchNo || !expiryDate) return res.status(400).json({ error: 'Batch number and expiry date required' });
  const batch = await req.tdb.create('batches', {
    productId: product._id,
    branchId: branchId || req.user.branchId || '',
    batchNo,
    mfgDate: mfgDate || new Date().toISOString().slice(0, 10),
    expiryDate,
    qty: Number(qty || 0),
    damagedQty: Number(damagedQty || 0),
    purchaseRate: Number(purchaseRate || product.purchasePrice || 0),
    mrp: Number(mrp || product.mrp || 0),
    supplierId: supplierId || '',
    invoiceNo: invoiceNo || '',
    lastSoldAt: new Date().toISOString().slice(0, 10),
  });
  await logAudit(req.user, 'BATCH_ADDED', 'Batch', batch._id, `Added batch ${batch.batchNo} (${batch.qty} ${product.unit}) to ${product.brand}`);
  res.status(201).json(batch);
});

router.patch('/batches/:batchId', requireAuth, requireRole('owner', 'manager', 'storekeeper'), async (req, res) => {
  const existing = await req.tdb.findById('batches', req.params.batchId);
  if (!existing) return res.status(404).json({ error: 'Batch not found' });

  const patch = { ...req.body };
  // Support delta stock update (e.g. { deltaQty: +10 } or { deltaQty: -2, markDamaged: true })
  if (patch.deltaQty !== undefined) {
    const delta = Number(patch.deltaQty || 0);
    patch.qty = Math.max(0, Number(existing.qty || 0) + delta);
    if (patch.markDamaged && delta < 0) {
      patch.damagedQty = Number(existing.damagedQty || 0) + Math.abs(delta);
    }
    delete patch.deltaQty;
    delete patch.markDamaged;
  }

  const updated = await req.tdb.updateById('batches', req.params.batchId, patch);
  await logAudit(
    req.user,
    'STOCK_UPDATED',
    'Batch',
    updated._id,
    `Updated batch ${updated.batchNo}: qty ${existing.qty} → ${updated.qty} (damaged: ${updated.damagedQty || 0})`,
    patch
  );
  res.json(updated);
});

router.delete('/:id', requireAuth, requireRole('owner', 'manager'), async (req, res) => {
  const ok = await req.tdb.deleteById('products', req.params.id);
  if (!ok) return res.status(404).json({ error: 'Product not found' });
  await logAudit(req.user, 'PRODUCT_DELETED', 'Product', req.params.id, 'Deleted product');
  res.json({ ok: true });
});

export default router;
