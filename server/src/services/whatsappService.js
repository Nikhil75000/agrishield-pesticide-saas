import { tenantDb } from '../config/db.js';

export function buildWhatsAppLink(phone, message) {
  const digits = String(phone || '').replace(/\D/g, '');
  const full = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${full}?text=${encodeURIComponent(message)}`;
}

export async function sendWhatsAppMessage(phone, message, orgId) {
  const tdb = tenantDb(orgId);
  const org = orgId ? await tdb.findById('organizations', orgId) : null;
  const token = org?.aiSettings?.whatsappAccessToken || process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneId = org?.aiSettings?.whatsappPhoneNumberId || process.env.WHATSAPP_PHONE_NUMBER_ID;
  const waLink = buildWhatsAppLink(phone, message);

  if (token && phoneId && phone) {
    try {
      const digits = String(phone).replace(/\D/g, '');
      const to = digits.length === 10 ? `91${digits}` : digits;
      const resp = await fetch(`https://graph.facebook.com/v20.0/${phoneId}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to,
          type: 'text',
          text: { body: message },
        }),
      });
      if (resp.ok) {
        return { sentViaApi: true, provider: 'WhatsApp Business Cloud API', waLink };
      }
    } catch (err) {
      console.warn('[WhatsApp] Cloud API fallback to wa.me link:', err.message);
    }
  }

  return { sentViaApi: false, provider: 'WhatsApp Deep Link (wa.me)', waLink };
}

export async function generateDailySummary(orgId) {
  const tdb = tenantDb(orgId);
  const [org, sales, batches, products, customers, licences] = await Promise.all([
    tdb.findById('organizations', orgId),
    tdb.find('sales'),
    tdb.find('batches'),
    tdb.find('products'),
    tdb.find('customers'),
    tdb.find('licences'),
  ]);

  const shop = org || { name: 'AgriShield Shop' };
  const today = new Date().toISOString().slice(0, 10);
  const in30 = new Date();
  in30.setDate(in30.getDate() + 30);
  const in30Str = in30.toISOString().slice(0, 10);

  const todaySales = sales.filter((s) => s.date === today && s.status !== 'returned');
  const totalSales = todaySales.reduce((sum, s) => sum + Number(s.total || 0), 0);
  const cashSales = todaySales.filter((s) => s.paymentMode === 'cash').reduce((sum, s) => sum + Number(s.paidAmount || 0), 0);
  const upiSales = todaySales.filter((s) => s.paymentMode === 'upi').reduce((sum, s) => sum + Number(s.paidAmount || 0), 0);
  const creditAdded = todaySales.reduce((sum, s) => sum + Number(s.dueAmount || 0), 0);
  const totalPendingUdhaar = customers.reduce((sum, c) => sum + Number(c.balance || 0), 0);

  const expiringSoon = batches.filter((b) => b.qty > 0 && b.expiryDate >= today && b.expiryDate <= in30Str);
  const lowStock = products.filter((p) => {
    if (p.banned) return false;
    const qty = batches.filter((b) => b.productId === p._id && b.expiryDate >= today).reduce((s, b) => s + b.qty, 0);
    return qty < (p.reorderLevel || 20);
  });
  const expiringLicences = licences.filter((l) => l.expiryDate <= in30Str);

  const text = [
    `*${shop.name} — Daily Summary (${today})*`,
    `Sales Today: ₹${totalSales.toLocaleString('en-IN')} (${todaySales.length} bills)`,
    `Cash: ₹${cashSales.toLocaleString('en-IN')} | UPI: ₹${upiSales.toLocaleString('en-IN')} | Udhaar: ₹${creditAdded.toLocaleString('en-IN')}`,
    `Total Market Udhaar: ₹${totalPendingUdhaar.toLocaleString('en-IN')}`,
    `Urgent Stock: ${lowStock.length} low-stock | ${expiringSoon.length} batch(es) expiring <30d`,
    expiringLicences.length ? `Compliance Alert: ${expiringLicences.length} licence(s) expiring soon!` : `Compliance: All licences active`,
  ].join('\n');

  return {
    date: today,
    shopName: shop.name,
    metrics: {
      billCount: todaySales.length,
      totalSales,
      cashSales,
      upiSales,
      creditAdded,
      totalPendingUdhaar,
      expiringBatchesCount: expiringSoon.length,
      lowStockCount: lowStock.length,
      expiringLicencesCount: expiringLicences.length,
    },
    text,
    waLink: buildWhatsAppLink(shop.phone, text),
  };
}
