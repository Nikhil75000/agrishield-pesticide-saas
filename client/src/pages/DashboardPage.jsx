import React, { useEffect, useState } from 'react';
import {
  TrendingUp,
  AlertTriangle,
  Clock,
  Wallet,
  Package,
  ShieldAlert,
  MessageCircle,
  ArrowUpRight,
} from 'lucide-react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, BarChart, Bar } from 'recharts';
import { api, formatINR } from '../api/client';

export default function DashboardPage({ onNavigate }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api('/dashboard')
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="py-12 text-center text-sm text-slate-500">Loading shop dashboard...</div>;
  if (!data) return <div className="py-12 text-center text-sm text-rose-600">Could not load dashboard.</div>;

  const { kpis, alerts, charts, dailySummary } = data;

  const cards = [
    { label: "Today's Sales", value: formatINR(kpis.todayRevenue), sub: `${kpis.todayBills} bills`, icon: TrendingUp, color: 'text-emerald-700 bg-emerald-50' },
    { label: 'Inventory Value', value: formatINR(kpis.stockValue), sub: `${kpis.productCount} SKUs`, icon: Package, color: 'text-teal-700 bg-teal-50' },
    { label: 'Market Udhaar (Due)', value: formatINR(kpis.totalUdhaar), sub: 'Farmer & dealer credit', icon: Wallet, color: 'text-amber-700 bg-amber-50' },
    { label: 'Supplier Payables', value: formatINR(kpis.supplierPayables), sub: 'Credit bills pending', icon: Clock, color: 'text-slate-700 bg-slate-100' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{data.organization?.name || 'Dashboard'}</h1>
          <p className="text-xs text-slate-500">Real-time overview of billing, FEFO batches, compliance & AI alerts</p>
        </div>
        <button
          onClick={() => onNavigate('billing')}
          className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700"
        >
          New GST Bill <ArrowUpRight className="h-4 w-4" />
        </button>
      </div>

      {/* Fresh Shop Onboarding Banner when empty */}
      {kpis.productCount === 0 && (
        <div className="rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50 to-teal-50 p-5 shadow-sm">
          <h2 className="text-base font-bold text-emerald-950">Welcome to your fresh shop workspace!</h2>
          <p className="mt-1 text-xs text-emerald-800">
            Your database is completely clean and isolated to your shop. Start adding your real data:
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button onClick={() => onNavigate('inventory')} className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700">
              1. Add Products & Batches
            </button>
            <button onClick={() => onNavigate('customers')} className="rounded-xl border border-emerald-300 bg-white px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-50">
              2. Add Farmers / Customers
            </button>
            <button onClick={() => onNavigate('billing')} className="rounded-xl border border-emerald-300 bg-white px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-50">
              3. Create First GST Bill
            </button>
            <button onClick={() => onNavigate('settings')} className="rounded-xl border border-emerald-300 bg-white px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-50">
              4. Configure Shop GSTIN & Tier
            </button>
          </div>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div key={c.label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">{c.label}</span>
                <div className={`rounded-lg p-2 ${c.color}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-900">{c.value}</div>
              <div className="mt-1 text-[11px] text-slate-500">{c.sub}</div>
            </div>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-3 text-sm font-semibold text-slate-900">7-Day Sales Trend</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={charts.salesTrend}>
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Area type="monotone" dataKey="sales" stroke="#059669" fill="#d1fae5" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="mb-3 text-sm font-semibold text-slate-900">Best Selling Products (₹)</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.bestSellers}>
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="revenue" fill="#0d9488" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Alerts + Daily WhatsApp Summary */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-2">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900">
            <AlertTriangle className="h-4 w-4 text-amber-600" /> Actionable Shop Alerts
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3">
              <div className="text-xs font-bold text-rose-800">Expired / Blocked ({alerts.expiredBatches.length})</div>
              {alerts.expiredBatches.length === 0 ? (
                <p className="mt-1 text-xs text-rose-700/80">No expired stock.</p>
              ) : (
                alerts.expiredBatches.map((b) => (
                  <div key={b._id} className="mt-1 text-xs text-rose-800">
                    • {b.brand} ({b.batchNo}) — Exp {b.expiryDate} ({b.qty} left)
                  </div>
                ))
              )}
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
              <div className="text-xs font-bold text-amber-800">Expiring &lt;30 Days ({alerts.expiringSoon.length})</div>
              {alerts.expiringSoon.map((b) => (
                <div key={b._id} className="mt-1 text-xs text-amber-900">
                  • {b.brand} ({b.batchNo}) — {b.expiryDate} (Qty {b.qty})
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3">
              <div className="text-xs font-bold text-blue-800">Low Stock ({alerts.lowStockItems.length})</div>
              {alerts.lowStockItems.map((i) => (
                <div key={i.productId} className="mt-1 text-xs text-blue-900">
                  • {i.brand}: {i.validQty} / min {i.reorderLevel} {i.unit}
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-purple-200 bg-purple-50/70 p-3">
              <div className="flex items-center gap-1 text-xs font-bold text-purple-800">
                <ShieldAlert className="h-3.5 w-3.5" /> Fraud / Unusual Discount ({alerts.fraudAlerts.length})
              </div>
              {alerts.fraudAlerts.length === 0 ? (
                <p className="mt-1 text-xs text-purple-700/80">All discounts within policy.</p>
              ) : (
                alerts.fraudAlerts.map((s) => (
                  <div key={s._id} className="mt-1 text-xs text-purple-900">
                    • {s.invoiceNo}: <strong>{s.discountPercent}%</strong> discount by {s.createdBy}
                  </div>
                ))
              )}
            </div>
          </div>
          {alerts.deadStock.length > 0 && (
            <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
              <strong>Dead Stock Alert (&gt;90 days no sale):</strong>{' '}
              {alerts.deadStock.map((d) => `${d.brand} (${d.batchNo}, ${d.qty} qty)`).join(', ')}
            </div>
          )}
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-emerald-200 bg-gradient-to-b from-emerald-50 to-white p-4 shadow-sm">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-900">
              <MessageCircle className="h-4 w-4 text-green-600" /> Owner Daily WhatsApp Summary
            </div>
            <pre className="mt-3 whitespace-pre-wrap rounded-xl border border-emerald-100 bg-white p-3 font-sans text-xs leading-relaxed text-slate-700">
              {dailySummary?.text}
            </pre>
          </div>
          <a
            href={dailySummary?.waLink}
            target="_blank"
            rel="noreferrer"
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-green-600 py-2.5 text-xs font-semibold text-white hover:bg-green-700"
          >
            <MessageCircle className="h-4 w-4" /> Send Summary on WhatsApp
          </a>
        </div>
      </div>
    </div>
  );
}
