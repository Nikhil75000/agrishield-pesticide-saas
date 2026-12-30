import express from 'express';
import { requireAuth } from '../middleware/auth.js';
import { logAudit } from '../middleware/audit.js';
import { buildWhatsAppLink } from '../services/whatsappService.js';

const router = express.Router();

router.get('/', requireAuth, async (req, res) => {
  res.json(await req.tdb.find('customers'));
});

router.post('/', requireAuth, async (req, res) => {
  const b = req.body || {};
  if (!b.name) return res.status(400).json({ error: 'Customer name required' });
  const created = await req.tdb.create('customers', {
    name: b.name,
    phone: b.phone || '',
    village: b.village || '',
    crops: Array.isArray(b.crops) ? b.crops : String(b.crops || '').split(',').map((s) => s.trim()).filter(Boolean),
    landAreaAcres: Number(b.landAreaAcres || 0),
    creditLimit: Number(b.creditLimit || 25000),
    balance: Number(b.balance || 0),
    harvestRepaymentDate: b.harvestRepaymentDate || '',
    loyaltyPoints: Number(b.loyaltyPoints || 0),
    optedInWhatsApp: b.optedInWhatsApp !== false,
    customerType: b.customerType || 'farmer',
    lastPurchaseDate: '',
  });
  await logAudit(req.user, 'CUSTOMER_CREATED', 'Customer', created._id, `Added ${created.name} (${created.village})`);
  res.status(201).json(created);
});

router.get('/:id/ledger', requireAuth, async (req, res) => {
  const customer = await req.tdb.findById('customers', req.params.id);
  if (!customer) return res.status(404).json({ error: 'Customer not found' });
  const entries = (await req.tdb.find('ledgerEntries', { entityType: 'customer', entityId: customer._id })).sort((a, b) =>
    String(b.date || '').localeCompare(String(a.date || ''))
  );
  const purchases = (await req.tdb.find('sales', { customerId: customer._id })).sort((a, b) =>
    String(b.date || '').localeCompare(String(a.date || ''))
  );
  const reminderMsg = `Namaste ${customer.name} ji, aapka ₹${Number(customer.balance || 0).toLocaleString('en-IN')} udhaar balance pending hai.${customer.harvestRepaymentDate ? ` Harvest repayment date: ${customer.harvestRepaymentDate}.` : ''} Kripya samay par bhugtan karein.`;
  res.json({
    customer,
    entries,
    purchases,
    whatsappDueLink: buildWhatsAppLink(customer.phone, reminderMsg),
  });
});

router.post('/:id/payment', requireAuth, async (req, res) => {
  const customer = await req.tdb.findById('customers', req.params.id);
  if (!customer) return res.status(404).json({ error: 'Customer not found' });
  const amount = Number(req.body.amount || 0);
  if (amount <= 0) return res.status(400).json({ error: 'Amount must be positive' });
  const newBal = Math.max(0, Number(customer.balance || 0) - amount);
  await req.tdb.updateById('customers', customer._id, { balance: newBal });
  const entry = await req.tdb.create('ledgerEntries', {
    entityType: 'customer',
    entityId: customer._id,
    entityName: customer.name,
    date: new Date().toISOString().slice(0, 10),
    type: 'payment',
    referenceNo: req.body.referenceNo || `PAY-${Date.now().toString().slice(-5)}`,
    debit: 0,
    credit: amount,
    balanceAfter: newBal,
    notes: req.body.notes || `Payment received (${req.body.mode || 'cash'})`,
    createdBy: req.user.name,
  });
  await logAudit(req.user, 'CUSTOMER_PAYMENT', 'Customer', customer._id, `Collected ₹${amount} from ${customer.name}`);
  res.json({ balance: newBal, entry });
});

export default router;
