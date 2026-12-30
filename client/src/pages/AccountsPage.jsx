import React, { useEffect, useState } from 'react';
import { Download, Plus, Wallet } from 'lucide-react';
import { api, formatINR, getToken } from '../api/client';

export default function AccountsPage() {
  const [data, setData] = useState(null);
  const [expenseForm, setExpenseForm] = useState({ category: 'Transport', description: '', amount: '', paymentMode: 'cash' });
  const [closingForm, setClosingForm] = useState({ openingCash: 2000, actualCash: '', notes: '' });

  const load = () => api('/accounts/summary').then(setData).catch(() => {});
  useEffect(() => {
    load();
  }, []);

  const addExpense = async (e) => {
    e.preventDefault();
    await api('/accounts/expenses', { method: 'POST', body: expenseForm });
    setExpenseForm({ category: 'Transport', description: '', amount: '', paymentMode: 'cash' });
    load();
  };

  const closeCash = async (e) => {
    e.preventDefault();
    await api('/accounts/cash-closing', {
      method: 'POST',
      body: {
        openingCash: Number(closingForm.openingCash || 0),
        cashSales: data.cashClosingPreview.todayCashSales,
        cashExpenses: data.cashClosingPreview.todayCashExpenses,
        actualCash: Number(closingForm.actualCash || 0),
        notes: closingForm.notes,
      },
    });
    alert('Daily cash closing recorded!');
    setClosingForm({ openingCash: 2000, actualCash: '', notes: '' });
    load();
  };

  const downloadFile = async (path, filename) => {
    const resp = await fetch(`/api${path}`, { headers: { Authorization: `Bearer ${getToken()}` } });
    const blob = await resp.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!data) return <div className="py-12 text-center text-sm text-slate-500">Loading accounts...</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Accounts, GST Reports & Cash Closing</h1>
          <p className="text-xs text-slate-500">P&L summary, GST output vs input, expenses, daily drawer closing & Excel/Tally exports</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => downloadFile('/accounts/export/csv', 'agrishield-sales-gst.csv')}
            className="flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" /> Excel CSV Export
          </button>
          <button
            onClick={() => downloadFile('/accounts/export/tally-xml', 'agrishield-tally-export.xml')}
            className="flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" /> Tally XML Export
          </button>
        </div>
      </div>

      {/* P&L */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs text-slate-500">Sales Revenue</div>
          <div className="mt-1 text-xl font-bold text-slate-900">{formatINR(data.pnl.revenue)}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs text-slate-500">Gross Profit (Est.)</div>
          <div className="mt-1 text-xl font-bold text-emerald-700">{formatINR(data.pnl.grossProfit)}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs text-slate-500">Total Expenses</div>
          <div className="mt-1 text-xl font-bold text-rose-700">{formatINR(data.pnl.totalExpenses)}</div>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 shadow-sm">
          <div className="text-xs text-emerald-700">Net Profit</div>
          <div className="mt-1 text-xl font-bold text-emerald-900">{formatINR(data.pnl.netProfit)}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* GST Report */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-3 text-sm font-bold text-slate-900">GST Summary</h3>
          <div className="mb-3 grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-xl bg-slate-50 p-2.5">
              <div className="text-slate-500">Output GST</div>
              <div className="font-bold">{formatINR(data.gst.outputGst)}</div>
            </div>
            <div className="rounded-xl bg-slate-50 p-2.5">
              <div className="text-slate-500">Input GST</div>
              <div className="font-bold">{formatINR(data.gst.inputGst)}</div>
            </div>
            <div className="rounded-xl bg-emerald-50 p-2.5">
              <div className="text-emerald-700">Net Payable</div>
              <div className="font-bold text-emerald-900">{formatINR(data.gst.netPayable)}</div>
            </div>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
              <tr><th className="p-2">Rate</th><th className="p-2 text-right">Taxable</th><th className="p-2 text-right">GST</th><th className="p-2 text-right">Total</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.gst.breakdown.map((g) => (
                <tr key={g.rate}><td className="p-2 font-semibold">{g.rate}</td><td className="p-2 text-right">{formatINR(g.taxable)}</td><td className="p-2 text-right">{formatINR(g.gst)}</td><td className="p-2 text-right font-semibold">{formatINR(g.total)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Daily Cash Closing */}
        <form onSubmit={closeCash} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <Wallet className="h-4 w-4 text-emerald-600" /> Daily Cash Closing ({data.cashClosingPreview.date})
          </h3>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-xl bg-emerald-50 p-2.5">Cash Sales Today: <strong>{formatINR(data.cashClosingPreview.todayCashSales)}</strong></div>
            <div className="rounded-xl bg-rose-50 p-2.5">Cash Expenses: <strong>{formatINR(data.cashClosingPreview.todayCashExpenses)}</strong></div>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
            <input type="number" placeholder="Opening Cash ₹" value={closingForm.openingCash} onChange={(e) => setClosingForm({ ...closingForm, openingCash: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
            <input required type="number" placeholder="Actual Drawer Cash ₹" value={closingForm.actualCash} onChange={(e) => setClosingForm({ ...closingForm, actualCash: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
          </div>
          <input placeholder="Closing note (optional)" value={closingForm.notes} onChange={(e) => setClosingForm({ ...closingForm, notes: e.target.value })} className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          <button type="submit" className="mt-3 w-full rounded-xl bg-emerald-600 py-2 text-xs font-semibold text-white hover:bg-emerald-700">
            Submit Cash Closing
          </button>
        </form>
      </div>

      {/* Add Expense */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h3 className="mb-3 text-sm font-bold text-slate-900">Shop Expenses</h3>
        <form onSubmit={addExpense} className="mb-4 grid grid-cols-1 gap-2 text-xs sm:grid-cols-5">
          <select value={expenseForm.category} onChange={(e) => setExpenseForm({ ...expenseForm, category: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-2">
            <option>Transport</option><option>Electricity</option><option>Rent</option><option>Salary</option><option>Misc</option>
          </select>
          <input required placeholder="Description" value={expenseForm.description} onChange={(e) => setExpenseForm({ ...expenseForm, description: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-2 sm:col-span-2" />
          <input required type="number" placeholder="Amount ₹" value={expenseForm.amount} onChange={(e) => setExpenseForm({ ...expenseForm, amount: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-2" />
          <button type="submit" className="flex items-center justify-center gap-1 rounded-lg bg-slate-900 px-3 py-2 font-semibold text-white">
            <Plus className="h-3.5 w-3.5" /> Add
          </button>
        </form>
        <div className="divide-y divide-slate-100 text-xs">
          {data.expenses.map((ex) => (
            <div key={ex._id} className="flex items-center justify-between py-2">
              <div><span className="font-semibold">{ex.category}</span> — {ex.description} <span className="text-slate-400">({ex.date})</span></div>
              <div className="font-bold text-rose-700">{formatINR(ex.amount)}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
