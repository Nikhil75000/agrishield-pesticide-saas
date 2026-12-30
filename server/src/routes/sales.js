import express from 'express';
import { requireAuth } from '../middleware/auth.js';
import { logAudit } from '../middleware/audit.js';
import { buildWhatsAppLink } from '../services/whatsappService.js';

const router = express.Router();

router.get('/', requireAuth, async (req, res) => {
  const sales = await req.tdb.find('sales');
  res.json(sales.sort((a, b) => String(b.createdAt || b.date).localeCompare(String(a.createdAt || a.date))));
});

async function createSingleSale(tdb, body, user, isOfflineSync = false) {
  const org = (await tdb.findById('organizations', user.orgId)) || {};
  const branchId = body.branchId || user?.branchId || '';
  const today = new Date().toISOString().slice(0, 10);
  const rawItems = Array.isArray(body.items) ? body.items : [];
  if (!rawItems.length) throw new Error('Cart is empty');

  const resolvedItems = [];
  let subtotal = 0;
  let gstAmount = 0;
  let grossTotal = 0;

  for (const line of rawItems) {
    const product = await tdb.findById('products', line.productId);
    if (!product) throw new Error(`Product not found: ${line.productId}`);
    if (product.banned || product.recalled) {
      throw new Error(`Compliance Block: ${product.brand} is ${product.banned ? 'BANNED' : 'RECALLED'} and cannot be sold.`);
    }

    const qty = Number(line.qty || 1);
    if (qty <= 0) throw new Error('Quantity must be greater than 0');

    let batch = line.batchId ? await tdb.findById('batches', line.batchId) : null;
    if (batch && batch.expiryDate < today) {
      throw new Error(`Compliance Block: Batch ${batch.batchNo} of ${product.brand} is EXPIRED (${batch.expiryDate}).`);
    }
    if (!batch) {
      const allBatches = (await tdb.find('batches', { productId: product._id }))
        .filter((b) => b.expiryDate >= today && b.qty > 0)
        .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
      batch = allBatches.find((b) => !branchId || b.branchId === branchId) || allBatches[0];
    }
    if (!batch) {
      throw new Error(`No non-expired stock available for ${product.brand}`);
    }

    await tdb.updateById('batches', batch._id, {
      qty: Math.max(0, Number(batch.qty || 0) - qty),
      lastSoldAt: today,
    });

    const rate = Number(line.rate ?? product.sellingPrice);
    const discPct = Number(line.discountPercent || 0);
    const grossLine = rate * qty;
    const netLine = grossLine * (1 - discPct / 100);
    const gstRate = Number(product.gstRate ?? 18);
    const taxable = netLine / (1 + gstRate / 100);
    const lineGst = netLine - taxable;

    grossTotal += grossLine;
    subtotal += taxable;
    gstAmount += lineGst;

    resolvedItems.push({
      productId: product._id,
      brand: product.brand,
      technicalName: product.technicalName,
      batchId: batch._id,
      batchNo: batch.batchNo,
      expiryDate: batch.expiryDate,
      hsnCode: product.hsnCode,
      qty,
      unit: product.unit,
      rate,
      mrp: product.mrp,
      gstRate,
      discountPercent: discPct,
      taxableAmount: Number(taxable.toFixed(2)),
      gstAmount: Number(lineGst.toFixed(2)),
      lineTotal: Number(netLine.toFixed(2)),
    });
  }

  const totalAfterLineDisc = resolvedItems.reduce((s, i) => s + i.lineTotal, 0);
  const overallDiscPct = Number(body.discountPercent || 0);
  const overallDiscAmt = overallDiscPct > 0 ? totalAfterLineDisc * (overallDiscPct / 100) : Number(body.discount || 0);
  const finalTotal = Math.max(0, Math.round(totalAfterLineDisc - overallDiscAmt));
  const effectiveDiscPct = grossTotal > 0 ? Number((((grossTotal - finalTotal) / grossTotal) * 100).toFixed(1)) : 0;

  const paymentMode = body.paymentMode || 'cash';
  const paidAmount = paymentMode === 'credit' ? Number(body.paidAmount || 0) : Number(body.paidAmount ?? finalTotal);
  const dueAmount = Math.max(0, finalTotal - paidAmount);

  const customer = body.customerId ? await tdb.findById('customers', body.customerId) : null;
  const maxAllowed = Number(org.maxDiscountPercent || 12);
  const unusualDiscountFlag = effectiveDiscPct > maxAllowed;

  const existingSales = await tdb.find('sales');
  const nextNum = 1001 + existingSales.length;
  const invoiceNo = `${org.invoicePrefix || 'AS'}-${new Date().getFullYear().toString().slice(-2)}-${nextNum}`;

  const sale = await tdb.create('sales', {
    invoiceNo,
    date: body.date || today,
    branchId,
    customerId: customer?._id || '',
    customerName: customer?.name || body.customerName || 'Walk-in Farmer',
    customerPhone: customer?.phone || body.customerPhone || '',
    items: resolvedItems,
    subtotal: Number(subtotal.toFixed(2)),
    gstAmount: Number(gstAmount.toFixed(2)),
    discount: Number((grossTotal - finalTotal).toFixed(2)),
    discountPercent: effectiveDiscPct,
    total: finalTotal,
    paymentMode,
    paidAmount,
    dueAmount,
    status: isOfflineSync ? 'offline_synced' : 'completed',
    unusualDiscountFlag,
    offlineId: body.offlineId || '',
    notes: body.notes || '',
    createdBy: user?.name || 'Cashier',
  });

  if (customer) {
    const newBal = Number(customer.balance || 0) + dueAmount;
    const earnedPts = Math.floor(finalTotal / 100);
    await tdb.updateById('customers', customer._id, {
      balance: newBal,
      loyaltyPoints: Number(customer.loyaltyPoints || 0) + earnedPts,
      lastPurchaseDate: today,
    });
    if (dueAmount > 0) {
      await tdb.create('ledgerEntries', {
        entityType: 'customer',
        entityId: customer._id,
        entityName: customer.name,
        date: sale.date,
        type: 'sale',
        referenceNo: sale.invoiceNo,
        debit: dueAmount,
        credit: 0,
        balanceAfter: newBal,
        notes: `Udhaar bill ${sale.invoiceNo}`,
        createdBy: user?.name || 'Cashier',
      });
    }
  }

  if (body.homeDelivery) {
    await tdb.create('deliveries', {
      saleId: sale._id,
      invoiceNo: sale.invoiceNo,
      customerName: sale.customerName,
      village: customer?.village || body.village || '',
      phone: sale.customerPhone,
      address: body.deliveryAddress || customer?.village || 'Farmer address',
      driverName: body.driverName || 'Unassigned',
      status: 'packed',
      scheduledDate: sale.date,
      notes: sale.items.map((i) => `${i.brand} x${i.qty}`).join(', '),
    });
  }

  if (unusualDiscountFlag) {
    await logAudit(user, 'SALE_UNUSUAL_DISCOUNT', 'Sale', sale._id, `Fraud Alert: ${effectiveDiscPct}% discount on ${invoiceNo} (max ${maxAllowed}%)`);
  } else {
    await logAudit(user, 'SALE_CREATED', 'Sale', sale._id, `Invoice ${invoiceNo} ₹${finalTotal} (${paymentMode})`);
  }

  const msg = `Namaste ${sale.customerName} ji,\nThank you for shopping at ${org.name || 'AgriShield'}!\nInvoice: *${sale.invoiceNo}*\nDate: ${sale.date}\nItems: ${sale.items.map((i) => `${i.brand} x${i.qty}`).join(', ')}\nTotal: *₹${sale.total}*\nPaid: ₹${sale.paidAmount} | Balance Due: ₹${sale.dueAmount}`;
  return { ...sale, whatsappLink: buildWhatsAppLink(sale.customerPhone, msg) };
}

router.post('/', requireAuth, async (req, res) => {
  try {
    const sale = await createSingleSale(req.tdb, req.body, req.user, false);
    res.status(201).json(sale);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/sync-offline', requireAuth, async (req, res) => {
  const queue = Array.isArray(req.body.bills) ? req.body.bills : [];
  const results = [];
  for (const b of queue) {
    try {
      const saved = await createSingleSale(req.tdb, b, req.user, true);
      results.push({ offlineId: b.offlineId, status: 'synced', invoiceNo: saved.invoiceNo });
    } catch (err) {
      results.push({ offlineId: b.offlineId, status: 'error', error: err.message });
    }
  }
  res.json({ syncedCount: results.filter((r) => r.status === 'synced').length, results });
});

router.post('/:id/return', requireAuth, async (req, res) => {
  const sale = await req.tdb.findById('sales', req.params.id);
  if (!sale) return res.status(404).json({ error: 'Sale not found' });
  if (sale.status === 'returned') return res.status(400).json({ error: 'Already returned' });

  for (const item of sale.items || []) {
    if (item.batchId) {
      const batch = await req.tdb.findById('batches', item.batchId);
      if (batch) {
        await req.tdb.updateById('batches', batch._id, { qty: Number(batch.qty || 0) + Number(item.qty || 0) });
      }
    }
  }
  if (sale.customerId && sale.dueAmount > 0) {
    const cus = await req.tdb.findById('customers', sale.customerId);
    if (cus) {
      const newBal = Math.max(0, Number(cus.balance || 0) - Number(sale.dueAmount || 0));
      await req.tdb.updateById('customers', cus._id, { balance: newBal });
      await req.tdb.create('ledgerEntries', {
        entityType: 'customer',
        entityId: cus._id,
        entityName: cus.name,
        date: new Date().toISOString().slice(0, 10),
        type: 'return',
        referenceNo: sale.invoiceNo,
        debit: 0,
        credit: sale.dueAmount,
        balanceAfter: newBal,
        notes: `Sales return for ${sale.invoiceNo}`,
        createdBy: req.user.name,
      });
    }
  }
  const updated = await req.tdb.updateById('sales', sale._id, { status: 'returned' });
  await logAudit(req.user, 'SALE_RETURNED', 'Sale', sale._id, `Returned invoice ${sale.invoiceNo}`);
  res.json(updated);
});

export default router;
