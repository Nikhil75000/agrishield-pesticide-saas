import React, { useEffect, useState } from 'react';
import { Plus, MessageCircle, BookOpen, Wallet, X } from 'lucide-react';
import { api, formatINR } from '../api/client';

export default function CustomersPage() {
  const [customers, setCustomers] = useState([]);
  const [showAdd, setShowAdd] = useState(false);
  const [ledgerData, setLedgerData] = useState(null);
  const [form, setForm] = useState({
    name: '',
    phone: '',
    village: '',
    crops: '',
    landAreaAcres: 3,
    creditLimit: 25000,
    harvestRepaymentDate: '',
    customerType: 'farmer',
  });

  const load = () => api('/customers').then(setCustomers).catch(() => {});
  useEffect(() => {
    load();
  }, []);

  const openLedger = async (c) => {
    const data = await api(`/customers/${c._id}/ledger`);
    setLedgerData(data);
  };

  const collectPayment = async (c) => {
    const amt = prompt(`Collect payment from ${c.name} (Pending ₹${c.balance}):`, Math.min(c.balance, 2000));
    if (!amt) return;
    await api(`/customers/${c._id}/payment`, { method: 'POST', body: { amount: Number(amt), mode: 'cash' } });
    load();
    if (ledgerData?.customer?._id === c._id) openLedger(c);
  };

  const addCustomer = async (e) => {
    e.preventDefault();
    await api('/customers', { method: 'POST', body: form });
    setShowAdd(false);
    setForm({ name: '', phone: '', village: '', crops: '', landAreaAcres: 3, creditLimit: 25000, harvestRepaymentDate: '', customerType: 'farmer' });
    load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Farmers, Dealers & Udhaar Ledger</h1>
          <p className="text-xs text-slate-500">Track village, crops, land area, credit limits, harvest-time repayment dates & loyalty points</p>
        </div>
        <button
          onClick={() => setShowAdd(true)}
          className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" /> Add Farmer / Dealer
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {customers.map((c) => {
          const pct = Math.min(100, Math.round(((c.balance || 0) / Math.max(1, c.creditLimit || 1)) * 100));
          return (
            <div key={c._id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-bold text-slate-900">{c.name}</span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-slate-600">{c.customerType}</span>
                  </div>
                  <div className="text-xs text-slate-500">{c.village} • {c.phone}</div>
                </div>
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                  {c.loyaltyPoints} pts
                </span>
              </div>

              <div className="mt-3 text-xs text-slate-600">
                Crops: <strong>{(c.crops || []).join(', ') || '—'}</strong>
                {c.landAreaAcres > 0 && <span> • {c.landAreaAcres} acres</span>}
              </div>
              {c.harvestRepaymentDate && (
                <div className="mt-1 text-[11px] text-amber-700">Harvest Repayment: {c.harvestRepaymentDate}</div>
              )}

              <div className="mt-3">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">Udhaar Balance</span>
                  <span className="font-bold text-slate-900">{formatINR(c.balance)} / {formatINR(c.creditLimit)}</span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full ${pct > 85 ? 'bg-rose-500' : pct > 50 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>

              <div className="mt-4 flex gap-2">
                <button
                  onClick={() => openLedger(c)}
                  className="flex flex-1 items-center justify-center gap-1 rounded-xl border border-slate-200 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <BookOpen className="h-3.5 w-3.5" /> Ledger
                </button>
                <button
                  onClick={() => collectPayment(c)}
                  className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-600 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <Wallet className="h-3.5 w-3.5" /> Receive ₹
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Ledger Modal */}
      {ledgerData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">{ledgerData.customer.name} — Account Ledger</h3>
                <p className="text-xs text-slate-500">Current Balance: {formatINR(ledgerData.customer.balance)}</p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={ledgerData.whatsappDueLink}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1 rounded-lg bg-green-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-green-700"
                >
                  <MessageCircle className="h-3.5 w-3.5" /> Send Due Reminder
                </a>
                <button onClick={() => setLedgerData(null)}><X className="h-5 w-5 text-slate-400" /></button>
              </div>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                <tr>
                  <th className="p-2">Date</th>
                  <th className="p-2">Ref</th>
                  <th className="p-2">Type</th>
                  <th className="p-2 text-right">Debit</th>
                  <th className="p-2 text-right">Credit</th>
                  <th className="p-2 text-right">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ledgerData.entries.map((e) => (
                  <tr key={e._id}>
                    <td className="p-2">{e.date}</td>
                    <td className="p-2 font-mono">{e.referenceNo}</td>
                    <td className="p-2 uppercase">{e.type}</td>
                    <td className="p-2 text-right text-rose-700">{e.debit ? formatINR(e.debit) : '—'}</td>
                    <td className="p-2 text-right text-emerald-700">{e.credit ? formatINR(e.credit) : '—'}</td>
                    <td className="p-2 text-right font-semibold">{formatINR(e.balanceAfter)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Farmer Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <form onSubmit={addCustomer} className="w-full max-w-md space-y-3 rounded-2xl bg-white p-6 text-xs shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Add Farmer / Dealer</h3>
              <button type="button" onClick={() => setShowAdd(false)}><X className="h-5 w-5 text-slate-400" /></button>
            </div>
            <input required placeholder="Full Name *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            <input placeholder="Phone (WhatsApp)" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            <input placeholder="Village" value={form.village} onChange={(e) => setForm({ ...form, village: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            <input placeholder="Crops (comma separated, e.g. Grapes, Onion)" value={form.crops} onChange={(e) => setForm({ ...form, crops: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            <div className="grid grid-cols-2 gap-2">
              <input type="number" placeholder="Land (acres)" value={form.landAreaAcres} onChange={(e) => setForm({ ...form, landAreaAcres: Number(e.target.value) })} className="rounded-lg border border-slate-300 px-3 py-2" />
              <input type="number" placeholder="Credit Limit ₹" value={form.creditLimit} onChange={(e) => setForm({ ...form, creditLimit: Number(e.target.value) })} className="rounded-lg border border-slate-300 px-3 py-2" />
            </div>
            <div>
              <label className="text-[10px] text-slate-500">Harvest Repayment Date</label>
              <input type="date" value={form.harvestRepaymentDate} onChange={(e) => setForm({ ...form, harvestRepaymentDate: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            </div>
            <button type="submit" className="w-full rounded-xl bg-emerald-600 py-2.5 font-semibold text-white hover:bg-emerald-700">Save Profile</button>
          </form>
        </div>
      )}
    </div>
  );
}
