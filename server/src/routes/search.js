import express from 'express';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();

router.get('/', requireAuth, async (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  if (!q) {
    return res.json({ query: '', products: [], batches: [], sales: [], customers: [], suppliers: [], licences: [] });
  }

  const [products, batches, sales, customers, suppliers, licences] = await Promise.all([
    req.tdb.find('products'),
    req.tdb.find('batches'),
    req.tdb.find('sales'),
    req.tdb.find('customers'),
    req.tdb.find('suppliers'),
    req.tdb.find('licences'),
  ]);

  const hit = (...fields) => fields.some((f) => String(f || '').toLowerCase().includes(q));

  res.json({
    query: q,
    products: products
      .filter((p) => hit(p.brand, p.technicalName, p.company, p.barcode, p.hsnCode, p.category, (p.crops || []).join(' ')))
      .slice(0, 8),
    batches: batches
      .filter((b) => hit(b.batchNo, b.invoiceNo, b.expiryDate))
      .map((b) => ({ ...b, brand: products.find((p) => p._id === b.productId)?.brand || '' }))
      .slice(0, 8),
    sales: sales
      .filter((s) => hit(s.invoiceNo, s.customerName, s.customerPhone, s.paymentMode, s.date))
      .slice(0, 8),
    customers: customers
      .filter((c) => hit(c.name, c.phone, c.village, (c.crops || []).join(' ')))
      .slice(0, 8),
    suppliers: suppliers
      .filter((s) => hit(s.name, s.gstin, s.phone, s.address))
      .slice(0, 6),
    licences: licences
      .filter((l) => hit(l.type, l.licenceNo, l.issuedBy))
      .slice(0, 5),
  });
});

export default router;
