import express from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { logAudit } from '../middleware/audit.js';

const router = express.Router();

router.get('/summary', requireAuth, async (req, res) => {
  const [sales, purchases, expenses, closings, customers, products] = await Promise.all([
    req.tdb.find('sales'),
    req.tdb.find('purchases'),
    req.tdb.find('expenses'),
    req.tdb.find('cashClosings'),
    req.tdb.find('customers'),
    req.tdb.find('products'),
  ]);

  const validSales = sales.filter((s) => s.status !== 'returned');
  const revenue = validSales.reduce((s, x) => s + Number(x.total || 0), 0);
  const outputGst = validSales.reduce((s, x) => s + Number(x.gstAmount || 0), 0);
  const inputGst = purchases.filter((p) => p.type === 'purchase').reduce((s, x) => s + Number(x.gstAmount || 0), 0);
  const totalExpenses = expenses.reduce((s, x) => s + Number(x.amount || 0), 0);

  let cogs = 0;
  const prodSales = {};
  for (const s of validSales) {
    for (const i of s.items || []) {
      const p = products.find((x) => x._id === i.productId);
      cogs += Number(p?.purchasePrice || i.rate * 0.78) * Number(i.qty || 0);
      prodSales[i.brand] = (prodSales[i.brand] || 0) + Number(i.qty || 0);
    }
  }

  const grossProfit = revenue - cogs;
  const netProfit = grossProfit - totalExpenses;

  const gstByRate = {};
  for (const s of validSales) {
    for (const i of s.items || []) {
      const key = `${i.gstRate}%`;
      if (!gstByRate[key]) gstByRate[key] = { rate: key, taxable: 0, gst: 0, total: 0 };
      gstByRate[key].taxable += Number(i.taxableAmount || 0);
      gstByRate[key].gst += Number(i.gstAmount || 0);
      gstByRate[key].total += Number(i.lineTotal || 0);
    }
  }

  const today = new Date().toISOString().slice(0, 10);
  const todayCashSales = validSales
    .filter((s) => s.date === today && s.paymentMode === 'cash')
    .reduce((sum, s) => sum + Number(s.paidAmount || 0), 0);
  const todayCashExpenses = expenses
    .filter((e) => e.date === today && e.paymentMode === 'cash')
    .reduce((sum, e) => sum + Number(e.amount || 0), 0);

  const slowMovers = products
    .filter((p) => !p.banned && (prodSales[p.brand] || 0) <= 2)
    .map((p) => ({ brand: p.brand, company: p.company, soldQty: prodSales[p.brand] || 0 }));

  res.json({
    pnl: {
      revenue: Math.round(revenue),
      estimatedCogs: Math.round(cogs),
      grossProfit: Math.round(grossProfit),
      totalExpenses: Math.round(totalExpenses),
      netProfit: Math.round(netProfit),
    },
    gst: {
      outputGst: Math.round(outputGst),
      inputGst: Math.round(inputGst),
      netPayable: Math.round(Math.max(0, outputGst - inputGst)),
      breakdown: Object.values(gstByRate).map((g) => ({
        rate: g.rate,
        taxable: Math.round(g.taxable),
        gst: Math.round(g.gst),
        total: Math.round(g.total),
      })),
    },
    cashClosingPreview: {
      date: today,
      todayCashSales: Math.round(todayCashSales),
      todayCashExpenses: Math.round(todayCashExpenses),
    },
    expenses: expenses.sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))),
    closings: closings.sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))),
    pendingCreditCount: customers.filter((c) => c.balance > 0).length,
    totalPendingCredit: Math.round(customers.reduce((s, c) => s + Number(c.balance || 0), 0)),
    slowMovers,
  });
});

router.post('/expenses', requireAuth, async (req, res) => {
  const b = req.body || {};
  const exp = await req.tdb.create('expenses', {
    branchId: b.branchId || req.user.branchId || '',
    date: b.date || new Date().toISOString().slice(0, 10),
    category: b.category || 'Misc',
    description: b.description || '',
    amount: Number(b.amount || 0),
    paymentMode: b.paymentMode || 'cash',
    createdBy: req.user.name,
  });
  await logAudit(req.user, 'EXPENSE_ADDED', 'Expense', exp._id, `Expense ₹${exp.amount} (${exp.category})`);
  res.status(201).json(exp);
});

router.post('/cash-closing', requireAuth, requireRole('owner', 'manager', 'cashier'), async (req, res) => {
  const b = req.body || {};
  const openingCash = Number(b.openingCash || 0);
  const cashSales = Number(b.cashSales || 0);
  const cashExpenses = Number(b.cashExpenses || 0);
  const expectedCash = openingCash + cashSales - cashExpenses;
  const actualCash = Number(b.actualCash || 0);
  const closing = await req.tdb.create('cashClosings', {
    branchId: b.branchId || req.user.branchId || '',
    date: b.date || new Date().toISOString().slice(0, 10),
    openingCash,
    cashSales,
    cashExpenses,
    expectedCash,
    actualCash,
    variance: actualCash - expectedCash,
    closedBy: req.user.name,
    notes: b.notes || '',
  });
  await logAudit(req.user, 'CASH_CLOSED', 'CashClosing', closing._id, `Daily cash closed: actual ₹${actualCash}, variance ₹${closing.variance}`);
  res.status(201).json(closing);
});

router.get('/export/csv', requireAuth, async (req, res) => {
  const sales = await req.tdb.find('sales');
  const header = 'InvoiceNo,Date,Customer,Phone,PaymentMode,Subtotal,GST,Discount,Total,Paid,Due,Status';
  const rows = sales.map((s) =>
    [s.invoiceNo, s.date, `"${s.customerName}"`, s.customerPhone, s.paymentMode, s.subtotal, s.gstAmount, s.discount, s.total, s.paidAmount, s.dueAmount, s.status].join(',')
  );
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="agrishield-sales-gst.csv"');
  res.send([header, ...rows].join('\n'));
});

router.get('/export/tally-xml', requireAuth, async (req, res) => {
  const sales = await req.tdb.find('sales');
  const vouchers = sales
    .slice(0, 100)
    .map(
      (s) => `
    <TALLYMESSAGE>
      <VOUCHER VCHTYPE="Sales" ACTION="Create">
        <DATE>${String(s.date || '').replace(/-/g, '')}</DATE>
        <VOUCHERNUMBER>${s.invoiceNo}</VOUCHERNUMBER>
        <PARTYLEDGERNAME>${s.customerName || 'Cash'}</PARTYLEDGERNAME>
        <ALLLEDGERENTRIES.LIST>
          <LEDGERNAME>${s.customerName || 'Cash'}</LEDGERNAME>
          <AMOUNT>-${s.total}</AMOUNT>
        </ALLLEDGERENTRIES.LIST>
        <ALLLEDGERENTRIES.LIST>
          <LEDGERNAME>Sales GST</LEDGERNAME>
          <AMOUNT>${s.total}</AMOUNT>
        </ALLLEDGERENTRIES.LIST>
      </VOUCHER>
    </TALLYMESSAGE>`
    )
    .join('');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
  <HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER>
  <BODY><IMPORTDATA><REQUESTDATA>${vouchers}</REQUESTDATA></IMPORTDATA></BODY>
</ENVELOPE>`;
  res.setHeader('Content-Type', 'application/xml');
  res.setHeader('Content-Disposition', 'attachment; filename="agrishield-tally-export.xml"');
  res.send(xml);
});

export default router;
