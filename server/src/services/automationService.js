import { tenantDb } from '../config/db.js';

// Automatically scans shop stock, expiry, licences, farmer dues, and supplier payables
// and creates smart actionable reminders without duplicate spam.
export async function runAutoReminders(orgId) {
  const tdb = tenantDb(orgId);
  const [org, products, batches, customers, suppliers, licences, existingReminders] = await Promise.all([
    tdb.findById('organizations', orgId),
    tdb.find('products'),
    tdb.find('batches'),
    tdb.find('customers'),
    tdb.find('suppliers'),
    tdb.find('licences'),
    tdb.find('reminders'),
  ]);

  const today = new Date().toISOString().slice(0, 10);
  const in30 = new Date();
  in30.setDate(in30.getDate() + 30);
  const in30Str = in30.toISOString().slice(0, 10);

  const existingKeys = new Set(existingReminders.map((r) => `${r.type}:${r.title}`));
  const created = [];

  // 1. Expiring batches (<30 days)
  for (const b of batches) {
    if (b.qty > 0 && b.expiryDate >= today && b.expiryDate <= in30Str) {
      const p = products.find((x) => x._id === b.productId);
      const title = `${p?.brand || 'Product'} batch ${b.batchNo} expiring on ${b.expiryDate}`;
      if (!existingKeys.has(`expiry:${title}`)) {
        created.push(
          await tdb.create('reminders', {
            type: 'expiry',
            title,
            message: `${b.qty} ${p?.unit || 'units'} remaining. Prioritize FEFO sales or raise supplier expiry claim.`,
            targetPhone: org?.phone || '',
            status: 'pending',
            dueDate: b.expiryDate,
            channel: 'whatsapp',
            payload: { batchId: b._id, productId: b.productId },
          })
        );
      }
    }
  }

  // 2. Farmer Udhaar due reminders
  for (const c of customers) {
    if (Number(c.balance || 0) > 0) {
      const title = `Udhaar Due: ${c.name} (₹${Number(c.balance).toLocaleString('en-IN')})`;
      if (!existingKeys.has(`due:${title}`)) {
        const upiLink = org?.upiId
          ? ` Pay via UPI: upi://pay?pa=${encodeURIComponent(org.upiId)}&pn=${encodeURIComponent(org.name || 'AgroShop')}&am=${c.balance}&cu=INR`
          : '';
        created.push(
          await tdb.create('reminders', {
            type: 'due',
            title,
            message: `Namaste ${c.name} ji, aapka ₹${Number(c.balance).toLocaleString('en-IN')} balance pending hai.${c.harvestRepaymentDate ? ` Harvest date: ${c.harvestRepaymentDate}.` : ''}${upiLink}`,
            targetPhone: c.phone || '',
            status: 'pending',
            dueDate: c.harvestRepaymentDate || in30Str,
            channel: 'whatsapp',
            payload: { customerId: c._id, amount: c.balance },
          })
        );
      }
    }
  }

  // 3. Licence renewal alerts (<30 days)
  for (const l of licences) {
    if (l.expiryDate && l.expiryDate <= in30Str) {
      const title = `Licence Renewal: ${l.type} (${l.licenceNo})`;
      if (!existingKeys.has(`licence:${title}`)) {
        created.push(
          await tdb.create('reminders', {
            type: 'licence',
            title,
            message: `Licence ${l.licenceNo} expires on ${l.expiryDate}. Prepare renewal documents.`,
            targetPhone: org?.phone || '',
            status: 'pending',
            dueDate: l.expiryDate,
            channel: 'app',
            payload: { licenceId: l._id },
          })
        );
      }
    }
  }

  // 4. Supplier payment alerts
  for (const s of suppliers) {
    if (Number(s.balance || 0) > 0) {
      const title = `Supplier Payable: ${s.name} (₹${Number(s.balance).toLocaleString('en-IN')})`;
      if (!existingKeys.has(`supplier_payment:${title}`)) {
        created.push(
          await tdb.create('reminders', {
            type: 'supplier_payment',
            title,
            message: `Pending supplier payable ₹${Number(s.balance).toLocaleString('en-IN')} to ${s.name}.`,
            targetPhone: s.phone || '',
            status: 'pending',
            dueDate: in30Str,
            channel: 'whatsapp',
            payload: { supplierId: s._id, amount: s.balance },
          })
        );
      }
    }
  }

  return { generatedCount: created.length, created };
}
