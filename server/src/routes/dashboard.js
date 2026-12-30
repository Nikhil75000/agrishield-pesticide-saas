import express from 'express';
import { requireAuth } from '../middleware/auth.js';
import { generateDailySummary } from '../services/whatsappService.js';
import { maskOrgSecrets } from '../utils/crypto.js';

const router = express.Router();

router.get('/', requireAuth, async (req, res) => {
  const [org, products, batches, sales, customers, suppliers, licences, expenses] = await Promise.all([
    req.tdb.findById('organizations', req.user.orgId),
    req.tdb.find('products'),
    req.tdb.find('batches'),
    req.tdb.find('sales'),
    req.tdb.find('customers'),
    req.tdb.find('suppliers'),
    req.tdb.find('licences'),
    req.tdb.find('expenses'),
  ]);

  const today = new Date().toISOString().slice(0, 10);
  const in30 = new Date();
  in30.setDate(in30.getDate() + 30);
  const in30Str = in30.toISOString().slice(0, 10);
  const deadCutoff = new Date();
  deadCutoff.setDate(deadCutoff.getDate() - 90);
  const deadStr = deadCutoff.toISOString().slice(0, 10);

  const todaySales = sales.filter((s) => s.date === today && s.status !== 'returned');
  const todayRevenue = todaySales.reduce((s, x) => s + Number(x.total || 0), 0);
  const totalRevenue = sales.filter((s) => s.status !== 'returned').reduce((s, x) => s + Number(x.total || 0), 0);
  const totalExpenses = expenses.reduce((s, x) => s + Number(x.amount || 0), 0);
  const totalUdhaar = customers.reduce((s, c) => s + Number(c.balance || 0), 0);
  const supplierPayables = suppliers.reduce((s, x) => s + Number(x.balance || 0), 0);
  const stockValue = batches.reduce((sum, b) => sum + Math.max(0, b.qty) * Number(b.purchaseRate || 0), 0);

  const lowStockItems = [];
  for (const p of products) {
    if (p.banned || p.recalled) continue;
    const validQty = batches
      .filter((b) => b.productId === p._id && b.expiryDate >= today && b.qty > 0)
      .reduce((s, b) => s + b.qty, 0);
    if (validQty < (p.reorderLevel || 20)) {
      lowStockItems.push({ productId: p._id, brand: p.brand, validQty, reorderLevel: p.reorderLevel || 20, unit: p.unit });
    }
  }

  const expiringSoon = batches
    .filter((b) => b.qty > 0 && b.expiryDate >= today && b.expiryDate <= in30Str)
    .map((b) => ({ ...b, brand: products.find((p) => p._id === b.productId)?.brand || '' }));

  const expiredBatches = batches
    .filter((b) => b.qty > 0 && b.expiryDate < today)
    .map((b) => ({ ...b, brand: products.find((p) => p._id === b.productId)?.brand || '' }));

  const deadStock = batches
    .filter((b) => b.qty > 0 && b.lastSoldAt && b.lastSoldAt < deadStr && b.expiryDate >= today)
    .map((b) => ({ ...b, brand: products.find((p) => p._id === b.productId)?.brand || '' }));

  const damagedStock = batches
    .filter((b) => Number(b.damagedQty || 0) > 0)
    .map((b) => ({ ...b, brand: products.find((p) => p._id === b.productId)?.brand || '' }));

  const licenceAlerts = licences.filter((l) => l.expiryDate <= in30Str);
  const fraudAlerts = sales.filter((s) => s.unusualDiscountFlag);

  const productSalesMap = {};
  for (const s of sales) {
    if (s.status === 'returned') continue;
    for (const item of s.items || []) {
      productSalesMap[item.brand] = (productSalesMap[item.brand] || 0) + Number(item.lineTotal || 0);
    }
  }
  const bestSellers = Object.entries(productSalesMap)
    .map(([name, revenue]) => ({ name, revenue: Math.round(revenue) }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 6);

  const salesTrend = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const daySum = sales
      .filter((s) => s.date === key && s.status !== 'returned')
      .reduce((sum, s) => sum + Number(s.total || 0), 0);
    salesTrend.push({ date: key.slice(5), sales: Math.round(daySum) });
  }

  const dailySummary = await generateDailySummary(req.user.orgId);

  res.json({
    organization: maskOrgSecrets(org || {}),
    kpis: {
      todayRevenue: Math.round(todayRevenue),
      todayBills: todaySales.length,
      totalRevenue: Math.round(totalRevenue),
      totalExpenses: Math.round(totalExpenses),
      stockValue: Math.round(stockValue),
      totalUdhaar: Math.round(totalUdhaar),
      supplierPayables: Math.round(supplierPayables),
      productCount: products.length,
    },
    alerts: {
      lowStockItems,
      expiringSoon,
      expiredBatches,
      deadStock,
      damagedStock,
      licenceAlerts,
      fraudAlerts,
    },
    charts: {
      bestSellers,
      salesTrend,
    },
    dailySummary,
  });
});

export default router;
