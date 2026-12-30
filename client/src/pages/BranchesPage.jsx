import React, { useEffect, useState } from 'react';
import { Building2, ArrowLeftRight, Truck, Plus, X } from 'lucide-react';
import { api } from '../api/client';

export default function BranchesPage() {
  const [data, setData] = useState({ branches: [], transfers: [], deliveries: [] });
  const [products, setProducts] = useState([]);
  const [form, setForm] = useState({ fromBranchId: '', toBranchId: '', productId: '', batchId: '', qty: 5 });
  const [showAddBranch, setShowAddBranch] = useState(false);
  const [brForm, setBrForm] = useState({ name: '', code: '', address: '', city: '', phone: '', licenceNo: '' });

  const load = async () => {
    const [b, p] = await Promise.all([api('/branches'), api('/products')]);
    setData(b);
    setProducts(p);
    if (b.branches.length >= 2 && !form.fromBranchId) {
      setForm((prev) => ({ ...prev, fromBranchId: b.branches[0]._id, toBranchId: b.branches[1]._id }));
    }
  };

  useEffect(() => {
    load();
  }, []);

  const selectedProduct = products.find((p) => p._id === form.productId);

  const addBranch = async (e) => {
    e.preventDefault();
    await api('/branches', { method: 'POST', body: brForm });
    setShowAddBranch(false);
    setBrForm({ name: '', code: '', address: '', city: '', phone: '', licenceNo: '' });
    load();
  };

  const doTransfer = async (e) => {
    e.preventDefault();
    try {
      await api('/branches/transfer', { method: 'POST', body: form });
      alert('Stock transferred successfully!');
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  const updateDelivery = async (id, status) => {
    await api(`/branches/deliveries/${id}`, { method: 'PATCH', body: { status } });
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Multi-Branch Stock Transfers & Home Delivery</h1>
          <p className="text-xs text-slate-500">Manage multiple retail counters, inter-branch batch transfers & farmer deliveries</p>
        </div>
        <button
          onClick={() => setShowAddBranch(true)}
          className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" /> Add Branch
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {data.branches.map((b) => (
          <div key={b._id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-2 font-bold text-slate-900">
              <Building2 className="h-4 w-4 text-emerald-600" /> {b.name} ({b.code})
            </div>
            <div className="mt-1 text-xs text-slate-500">{b.address || 'Main counter'} {b.city ? `, ${b.city}` : ''}</div>
            <div className="mt-1 text-xs text-slate-600">Licence: <span className="font-mono">{b.licenceNo || '—'}</span></div>
          </div>
        ))}
      </div>

      <form onSubmit={doTransfer} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h3 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-900">
          <ArrowLeftRight className="h-4 w-4 text-emerald-600" /> Transfer Stock Between Branches
        </h3>
        <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-6">
          <select value={form.fromBranchId} onChange={(e) => setForm({ ...form, fromBranchId: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-2">
            {data.branches.map((b) => <option key={b._id} value={b._id}>From: {b.name}</option>)}
          </select>
          <select value={form.toBranchId} onChange={(e) => setForm({ ...form, toBranchId: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-2">
            {data.branches.map((b) => <option key={b._id} value={b._id}>To: {b.name}</option>)}
          </select>
          <select value={form.productId} onChange={(e) => setForm({ ...form, productId: e.target.value, batchId: '' })} className="rounded-lg border border-slate-300 px-2.5 py-2">
            <option value="">Select Product</option>
            {products.map((p) => <option key={p._id} value={p._id}>{p.brand}</option>)}
          </select>
          <select value={form.batchId} onChange={(e) => setForm({ ...form, batchId: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-2">
            <option value="">Select Batch</option>
            {(selectedProduct?.batches || []).filter((b) => b.qty > 0).map((b) => (
              <option key={b._id} value={b._id}>{b.batchNo} ({b.qty} qty)</option>
            ))}
          </select>
          <input type="number" min="1" value={form.qty} onChange={(e) => setForm({ ...form, qty: Number(e.target.value) })} className="rounded-lg border border-slate-300 px-2.5 py-2" placeholder="Qty" />
          <button type="submit" className="rounded-lg bg-emerald-600 px-3 py-2 font-semibold text-white hover:bg-emerald-700">
            Transfer
          </button>
        </div>
      </form>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h3 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-900">
          <Truck className="h-4 w-4 text-emerald-600" /> Home Delivery Tracking
        </h3>
        <div className="space-y-2 text-xs">
          {data.deliveries.length === 0 && <p className="text-slate-400">No deliveries scheduled yet. Check "Schedule Home Delivery" in Fast GST Billing.</p>}
          {data.deliveries.map((d) => (
            <div key={d._id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 p-3">
              <div>
                <div className="font-bold text-slate-900">{d.invoiceNo} — {d.customerName} ({d.village})</div>
                <div className="text-[11px] text-slate-500">{d.notes} • Driver: {d.driverName}</div>
              </div>
              <select
                value={d.status}
                onChange={(e) => updateDelivery(d._id, e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold uppercase"
              >
                <option value="packed">Packed</option>
                <option value="dispatched">Dispatched</option>
                <option value="delivered">Delivered</option>
              </select>
            </div>
          ))}
        </div>
      </div>

      {showAddBranch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <form onSubmit={addBranch} className="w-full max-w-md space-y-3 rounded-2xl bg-white p-6 text-xs shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Add New Branch</h3>
              <button type="button" onClick={() => setShowAddBranch(false)}><X className="h-5 w-5 text-slate-400" /></button>
            </div>
            <input required placeholder="Branch Name *" value={brForm.name} onChange={(e) => setBrForm({ ...brForm, name: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            <input placeholder="Branch Code (e.g. BR2)" value={brForm.code} onChange={(e) => setBrForm({ ...brForm, code: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            <input placeholder="Address" value={brForm.address} onChange={(e) => setBrForm({ ...brForm, address: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            <input placeholder="City" value={brForm.city} onChange={(e) => setBrForm({ ...brForm, city: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            <input placeholder="Licence No" value={brForm.licenceNo} onChange={(e) => setBrForm({ ...brForm, licenceNo: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            <button type="submit" className="w-full rounded-xl bg-emerald-600 py-2.5 font-semibold text-white hover:bg-emerald-700">Create Branch</button>
          </form>
        </div>
      )}
    </div>
  );
}
