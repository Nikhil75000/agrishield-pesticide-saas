import React, { useEffect, useState } from 'react';
import { ShieldCheck, FileSpreadsheet, History, Ban, Plus, Download, X } from 'lucide-react';
import { api, formatINR } from '../api/client';

export default function CompliancePage() {
  const [tab, setTab] = useState('licences');
  const [licences, setLicences] = useState([]);
  const [registers, setRegisters] = useState({ stockRegister: [], salesRegister: [], blockedProducts: [] });
  const [auditLogs, setAuditLogs] = useState([]);
  const [showAddLic, setShowAddLic] = useState(false);
  const [licForm, setLicForm] = useState({
    type: 'Insecticide Retail Licence',
    licenceNo: '',
    issuedBy: 'Dept. of Agriculture',
    issueDate: '',
    expiryDate: '',
    notes: '',
  });

  const load = () => {
    Promise.all([api('/compliance/licences'), api('/compliance/registers'), api('/compliance/audit-logs')])
      .then(([l, r, a]) => {
        setLicences(l);
        setRegisters(r);
        setAuditLogs(a);
      })
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const addLicence = async (e) => {
    e.preventDefault();
    await api('/compliance/licences', { method: 'POST', body: licForm });
    setShowAddLic(false);
    setLicForm({ type: 'Insecticide Retail Licence', licenceNo: '', issuedBy: 'Dept. of Agriculture', issueDate: '', expiryDate: '', notes: '' });
    load();
  };

  const exportCsv = (rows, filename) => {
    if (!rows.length) return alert('No records to export.');
    const keys = Object.keys(rows[0]);
    const csv = [keys.join(','), ...rows.map((r) => keys.map((k) => `"${String(r[k] ?? '').replace(/"/g, '""')}"`).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Compliance, Licences & Audit Registers</h1>
          <p className="text-xs text-slate-500">Insecticide/Fertilizer/Seed licence alerts, exportable Stock & Sales Registers & full Audit Log</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setShowAddLic(true)}
            className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" /> Add Licence
          </button>
          <button
            onClick={() => exportCsv(tab === 'sales' ? registers.salesRegister : registers.stockRegister, `agrishield-${tab}-register.csv`)}
            className="flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4" /> Export Register CSV
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'licences', label: 'Licences & Alerts', icon: ShieldCheck },
          { id: 'stock', label: 'Stock Register', icon: FileSpreadsheet },
          { id: 'sales', label: 'Sales Register', icon: FileSpreadsheet },
          { id: 'audit', label: 'Audit Log', icon: History },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                tab === t.id ? 'bg-emerald-600 text-white' : 'border border-slate-200 bg-white text-slate-600'
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'licences' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {licences.length === 0 && (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-400 md:col-span-3">
                No licences added yet. Click <strong>Add Licence</strong> to track Insecticide, Fertilizer & Seed renewal dates.
              </div>
            )}
            {licences.map((l) => (
              <div key={l._id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-start justify-between gap-2">
                  <div className="text-sm font-bold text-slate-900">{l.type}</div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                      l.status === 'active' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                    }`}
                  >
                    {l.status.replace('_', ' ')}
                  </span>
                </div>
                <div className="mt-2 space-y-1 text-xs text-slate-600">
                  <div><strong>No:</strong> <span className="font-mono">{l.licenceNo}</span></div>
                  <div><strong>Issued by:</strong> {l.issuedBy}</div>
                  <div><strong>Expiry:</strong> {l.expiryDate}</div>
                  {l.notes && <div className="text-[11px] text-amber-700">{l.notes}</div>}
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4">
            <h3 className="mb-2 flex items-center gap-1.5 text-sm font-bold text-rose-900">
              <Ban className="h-4 w-4" /> Blocked / Banned / Recalled Products ({registers.blockedProducts.length})
            </h3>
            {registers.blockedProducts.length === 0 ? (
              <p className="text-xs text-rose-800/80">No banned or recalled products currently in catalog.</p>
            ) : (
              registers.blockedProducts.map((p) => (
                <div key={p._id} className="text-xs text-rose-800">
                  • <strong>{p.brand}</strong> ({p.technicalName}) — {p.recallReason || 'Blocked from POS billing'}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'stock' && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
              <tr>
                <th className="p-3">Brand / Technical</th>
                <th className="p-3">Batch No</th>
                <th className="p-3">Mfg / Exp</th>
                <th className="p-3">Qty</th>
                <th className="p-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {registers.stockRegister.map((r, i) => (
                <tr key={i}>
                  <td className="p-3">
                    <div className="font-semibold">{r.brand}</div>
                    <div className="text-[10px] text-slate-500">{r.technicalName}</div>
                  </td>
                  <td className="p-3 font-mono">{r.batchNo}</td>
                  <td className="p-3 text-slate-500">{r.mfgDate} → {r.expiryDate}</td>
                  <td className="p-3 font-bold">{r.qty}</td>
                  <td className="p-3">
                    <span className={`rounded px-2 py-0.5 text-[10px] font-bold ${r.status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                      {r.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'sales' && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
              <tr>
                <th className="p-3">Date / Invoice</th>
                <th className="p-3">Farmer</th>
                <th className="p-3">Product / Batch</th>
                <th className="p-3">Qty</th>
                <th className="p-3">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {registers.salesRegister.map((r, i) => (
                <tr key={i}>
                  <td className="p-3">{r.date} • <span className="font-mono">{r.invoiceNo}</span></td>
                  <td className="p-3">{r.customerName}</td>
                  <td className="p-3">{r.brand} ({r.batchNo})</td>
                  <td className="p-3">{r.qty} {r.unit}</td>
                  <td className="p-3 font-semibold">{formatINR(r.lineTotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'audit' && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
              <tr>
                <th className="p-3">Time</th>
                <th className="p-3">User / Role</th>
                <th className="p-3">Action</th>
                <th className="p-3">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.map((a) => (
                <tr key={a._id}>
                  <td className="p-3 text-slate-500">{String(a.timestamp || '').slice(0, 16).replace('T', ' ')}</td>
                  <td className="p-3">{a.userName} <span className="text-[10px] uppercase text-slate-400">({a.role})</span></td>
                  <td className="p-3 font-mono text-[11px] font-semibold text-emerald-700">{a.action}</td>
                  <td className="p-3">{a.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Add Licence Modal */}
      {showAddLic && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <form onSubmit={addLicence} className="w-full max-w-md space-y-3 rounded-2xl bg-white p-6 text-xs shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Add Agro Licence</h3>
              <button type="button" onClick={() => setShowAddLic(false)}><X className="h-5 w-5 text-slate-400" /></button>
            </div>
            <select value={licForm.type} onChange={(e) => setLicForm({ ...licForm, type: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
              <option>Insecticide Retail Licence</option>
              <option>Fertilizer Dealer Licence</option>
              <option>Seed Licence</option>
              <option>Wholesale Pesticide Licence</option>
            </select>
            <input required placeholder="Licence Number *" value={licForm.licenceNo} onChange={(e) => setLicForm({ ...licForm, licenceNo: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            <input placeholder="Issued By" value={licForm.issuedBy} onChange={(e) => setLicForm({ ...licForm, issuedBy: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            <div className="grid grid-cols-2 gap-2">
              <div><label className="text-[10px] text-slate-500">Issue Date</label><input type="date" value={licForm.issueDate} onChange={(e) => setLicForm({ ...licForm, issueDate: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" /></div>
              <div><label className="text-[10px] text-slate-500">Expiry Date *</label><input required type="date" value={licForm.expiryDate} onChange={(e) => setLicForm({ ...licForm, expiryDate: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" /></div>
            </div>
            <input placeholder="Renewal notes" value={licForm.notes} onChange={(e) => setLicForm({ ...licForm, notes: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            <button type="submit" className="w-full rounded-xl bg-emerald-600 py-2.5 font-semibold text-white hover:bg-emerald-700">Save Licence</button>
          </form>
        </div>
      )}
    </div>
  );
}
