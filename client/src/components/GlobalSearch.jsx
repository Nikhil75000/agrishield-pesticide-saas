import React, { useEffect, useState } from 'react';
import { Search, X, Package, Layers, Receipt, Users, Truck, ShieldCheck } from 'lucide-react';
import { api, formatINR } from '../api/client';

export default function GlobalSearch({ open, onClose, onNavigate }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(async () => {
      if (!query.trim()) {
        setResults(null);
        return;
      }
      setLoading(true);
      try {
        const data = await api(`/search?q=${encodeURIComponent(query.trim())}`);
        setResults(data);
      } catch {
        setResults(null);
      } finally {
        setLoading(false);
      }
    }, 180);
    return () => clearTimeout(t);
  }, [query, open]);

  if (!open) return null;

  const go = (page) => {
    onNavigate(page);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/50 p-4 pt-16 backdrop-blur-sm">
      <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3">
          <Search className="h-5 w-5 text-emerald-600" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search anywhere: product, batch, barcode, GST bill, farmer, supplier, licence..."
            className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
          />
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="max-h-[65vh] overflow-y-auto p-4">
          {!query.trim() && (
            <p className="py-8 text-center text-sm text-slate-400">
              Try searching: <span className="font-medium text-slate-600">Confidor</span>,{' '}
              <span className="font-medium text-slate-600">BAY-2409A</span>,{' '}
              <span className="font-medium text-slate-600">KS-26-1001</span>,{' '}
              <span className="font-medium text-slate-600">Suresh</span>, or{' '}
              <span className="font-medium text-slate-600">UPL</span>
            </p>
          )}
          {loading && <p className="py-6 text-center text-sm text-slate-500">Searching across shop database...</p>}
          {results && !loading && (
            <div className="space-y-5 text-sm">
              {results.products.length > 0 && (
                <div>
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    <Package className="h-3.5 w-3.5" /> Products
                  </div>
                  <div className="space-y-1">
                    {results.products.map((p) => (
                      <button
                        key={p._id}
                        onClick={() => go('inventory')}
                        className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left hover:bg-emerald-50"
                      >
                        <div>
                          <div className="font-medium text-slate-900">{p.brand}</div>
                          <div className="text-xs text-slate-500">{p.technicalName} • {p.packSize} • HSN {p.hsnCode}</div>
                        </div>
                        <span className="font-semibold text-emerald-700">{formatINR(p.sellingPrice)}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {results.batches.length > 0 && (
                <div>
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    <Layers className="h-3.5 w-3.5" /> Batches
                  </div>
                  <div className="space-y-1">
                    {results.batches.map((b) => (
                      <button
                        key={b._id}
                        onClick={() => go('inventory')}
                        className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left hover:bg-emerald-50"
                      >
                        <div>
                          <div className="font-medium text-slate-900">{b.batchNo} — {b.brand}</div>
                          <div className="text-xs text-slate-500">Exp: {b.expiryDate} • Qty: {b.qty}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {results.sales.length > 0 && (
                <div>
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    <Receipt className="h-3.5 w-3.5" /> Sales / GST Bills
                  </div>
                  <div className="space-y-1">
                    {results.sales.map((s) => (
                      <button
                        key={s._id}
                        onClick={() => go('billing')}
                        className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left hover:bg-emerald-50"
                      >
                        <div>
                          <div className="font-medium text-slate-900">{s.invoiceNo} — {s.customerName}</div>
                          <div className="text-xs text-slate-500">{s.date} • {s.paymentMode.toUpperCase()}</div>
                        </div>
                        <span className="font-semibold text-slate-800">{formatINR(s.total)}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {results.customers.length > 0 && (
                <div>
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    <Users className="h-3.5 w-3.5" /> Farmers & Customers
                  </div>
                  <div className="space-y-1">
                    {results.customers.map((c) => (
                      <button
                        key={c._id}
                        onClick={() => go('customers')}
                        className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left hover:bg-emerald-50"
                      >
                        <div>
                          <div className="font-medium text-slate-900">{c.name}</div>
                          <div className="text-xs text-slate-500">{c.village} • {c.phone} • {(c.crops || []).join(', ')}</div>
                        </div>
                        <span className="text-xs font-semibold text-amber-700">Due: {formatINR(c.balance)}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {results.suppliers.length > 0 && (
                <div>
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    <Truck className="h-3.5 w-3.5" /> Suppliers
                  </div>
                  <div className="space-y-1">
                    {results.suppliers.map((s) => (
                      <button
                        key={s._id}
                        onClick={() => go('purchases')}
                        className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left hover:bg-emerald-50"
                      >
                        <div>
                          <div className="font-medium text-slate-900">{s.name}</div>
                          <div className="text-xs text-slate-500">GSTIN: {s.gstin}</div>
                        </div>
                        <span className="text-xs font-semibold text-slate-700">Payable: {formatINR(s.balance)}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {results.licences.length > 0 && (
                <div>
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    <ShieldCheck className="h-3.5 w-3.5" /> Licences
                  </div>
                  <div className="space-y-1">
                    {results.licences.map((l) => (
                      <button
                        key={l._id}
                        onClick={() => go('compliance')}
                        className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left hover:bg-emerald-50"
                      >
                        <div className="font-medium text-slate-900">{l.type}</div>
                        <span className="text-xs text-slate-500">Exp: {l.expiryDate}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {!results.products.length &&
                !results.batches.length &&
                !results.sales.length &&
                !results.customers.length &&
                !results.suppliers.length &&
                !results.licences.length && (
                  <p className="py-6 text-center text-sm text-slate-400">No matches found for "{query}".</p>
                )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
