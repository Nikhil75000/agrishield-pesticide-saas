import React, { useEffect, useState } from 'react';
import { CloudSun, Sparkles, Leaf, MessageCircle, CheckCircle2, ShoppingCart, RefreshCw, Megaphone } from 'lucide-react';
import { api, formatINR } from '../api/client';

export default function AutomationPage() {
  const [reorders, setReorders] = useState(null);
  const [weather, setWeather] = useState(null);
  const [reminders, setReminders] = useState([]);
  const [scans, setScans] = useState([]);
  const [scanForm, setScanForm] = useState({ crop: 'Tomato', symptoms: 'Brown spots on lower leaves', customerName: 'Walk-in Farmer' });
  const [scanningAuto, setScanningAuto] = useState(false);
  const [offerForm, setOfferForm] = useState({ title: 'Seasonal Spray Offer', message: 'Special Kharif/Rabi discount on branded fungicides & fertilizers this week!', includePaymentLink: true });
  const [broadcastResult, setBroadcastResult] = useState(null);

  const load = async () => {
    const [r, w, rem, ds] = await Promise.all([
      api('/ai/reorders'),
      api('/ai/weather'),
      api('/ai/reminders'),
      api('/ai/disease-scans'),
    ]);
    setReorders(r);
    setWeather(w);
    setReminders(rem);
    setScans(ds);
  };

  useEffect(() => {
    load();
  }, []);

  const runAutoScan = async () => {
    setScanningAuto(true);
    try {
      const res = await api('/ai/reminders/auto-scan', { method: 'POST' });
      alert(`Auto-Automation scan complete: generated ${res.generatedCount} new reminder(s).`);
      load();
    } finally {
      setScanningAuto(false);
    }
  };

  const prepareOfferBroadcast = async (e) => {
    e.preventDefault();
    const res = await api('/ai/broadcast/offers', { method: 'POST', body: offerForm });
    setBroadcastResult(res);
  };

  const approveReorder = async (item) => {
    await api('/ai/reorders/approve', { method: 'POST', body: item });
    alert(`Draft PO created for ${item.brand} (${item.suggestedQty} ${item.unit}).`);
    load();
  };

  const sendReminder = async (rem) => {
    const res = await api(`/ai/reminders/${rem._id}/send`, { method: 'POST' });
    if (res.delivery?.waLink && !res.delivery.sentViaApi) {
      window.open(res.delivery.waLink, '_blank');
    }
    load();
  };

  const runDiseaseScan = async (e) => {
    e.preventDefault();
    await api('/ai/disease-scan', { method: 'POST', body: scanForm });
    load();
  };

  const approveScan = async (id) => {
    await api(`/ai/disease-scans/${id}/approve`, { method: 'POST', body: {} });
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">AI Automation, Smart Reorder, Weather & Crop Doctor</h1>
          <p className="text-xs text-slate-500">Zero-cost APIs: Open-Meteo weather alerts, Kharif/Rabi forecasting, auto-reminders, UPI offers & approved-label disease detection</p>
        </div>
        <button
          onClick={runAutoScan}
          disabled={scanningAuto}
          className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${scanningAuto ? 'animate-spin' : ''}`} />
          {scanningAuto ? 'Scanning Shop...' : 'Auto-Generate All Reminders'}
        </button>
      </div>

      {/* Weather Spray Advisory */}
      {weather && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="rounded-2xl bg-sky-100 p-3 text-sky-700">
                <CloudSun className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">Weather-Based Spray Alert — {weather.locationName}</h2>
                <p className="text-xs text-slate-500">{weather.source}</p>
              </div>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-xs font-bold ${
                weather.sprayStatus === 'SAFE'
                  ? 'bg-emerald-100 text-emerald-700'
                  : weather.sprayStatus === 'CAUTION'
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-rose-100 text-rose-700'
              }`}
            >
              Spray Status: {weather.sprayStatus}
            </span>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
            <div className="rounded-xl bg-slate-50 p-3">Temp: <strong>{weather.temperature}°C</strong></div>
            <div className="rounded-xl bg-slate-50 p-3">Humidity: <strong>{weather.humidity}%</strong></div>
            <div className="rounded-xl bg-slate-50 p-3">Wind: <strong>{weather.windSpeed} km/h</strong></div>
            <div className="rounded-xl bg-slate-50 p-3">Rain Prob (6h): <strong>{weather.rainProbabilityNext6h}%</strong></div>
          </div>
          <div className="mt-3 text-xs text-slate-700">
            <strong>Best Window:</strong> {weather.bestWindow} — {weather.alerts.join(' ')}
          </div>
        </div>
      )}

      {/* Smart Reordering */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <Sparkles className="h-4 w-4 text-emerald-600" /> Smart Reordering ({reorders?.season || 'Season'} Forecast)
          </h2>
          <span className="text-xs text-slate-500">Est. Reorder Value: <strong>{formatINR(reorders?.totalEstimatedValue || 0)}</strong></span>
        </div>
        {(reorders?.recommendations || []).length === 0 ? (
          <p className="text-xs text-slate-400">All products are adequately stocked (or add products in Stock & FEFO to enable seasonal forecasting).</p>
        ) : (
          <div className="space-y-2">
            {(reorders?.recommendations || []).map((r) => (
              <div key={r.productId} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
                <div>
                  <div className="font-bold text-slate-900">
                    {r.brand} <span className={`ml-1 rounded px-1.5 py-0.5 text-[9px] uppercase ${r.urgency === 'critical' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800'}`}>{r.urgency}</span>
                  </div>
                  <div className="text-[11px] text-slate-500">{r.reason} Supplier: {r.supplierName}</div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <div className="font-bold text-emerald-700">Order {r.suggestedQty} {r.unit}</div>
                    <div className="text-[10px] text-slate-500">~{formatINR(r.estimatedCost)}</div>
                  </div>
                  <button
                    onClick={() => approveReorder(r)}
                    className="flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <ShoppingCart className="h-3.5 w-3.5" /> Approve PO
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* WhatsApp Offers & UPI Payment Links Broadcast */}
      <form onSubmit={prepareOfferBroadcast} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-1 flex items-center gap-1.5 text-sm font-bold text-slate-900">
          <Megaphone className="h-4 w-4 text-emerald-600" /> Farmer Offers & UPI Payment Links (Opted-In WhatsApp)
        </h2>
        <p className="mb-3 text-xs text-slate-500">Send seasonal offers and one-click UPI payment links to farmers who opted into WhatsApp updates.</p>
        <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-3">
          <input value={offerForm.title} onChange={(e) => setOfferForm({ ...offerForm, title: e.target.value })} placeholder="Offer Headline" className="rounded-lg border border-slate-300 px-3 py-2" />
          <input value={offerForm.message} onChange={(e) => setOfferForm({ ...offerForm, message: e.target.value })} placeholder="Message for farmers" className="rounded-lg border border-slate-300 px-3 py-2 sm:col-span-2" />
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <label className="flex items-center gap-2 text-slate-600">
            <input type="checkbox" checked={offerForm.includePaymentLink} onChange={(e) => setOfferForm({ ...offerForm, includePaymentLink: e.target.checked })} />
            Attach UPI Payment Link for farmers with pending Udhaar
          </label>
          <button type="submit" className="rounded-xl bg-green-600 px-4 py-2 font-semibold text-white hover:bg-green-700">
            Prepare Opted-In Links
          </button>
        </div>
        {broadcastResult && (
          <div className="mt-3 space-y-1.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs">
            <div className="font-bold text-emerald-900">Ready for {broadcastResult.count} opted-in farmer(s):</div>
            {broadcastResult.recipients.map((r) => (
              <div key={r.customerId} className="flex items-center justify-between">
                <span>{r.name} ({r.village}) — {r.phone}</span>
                <a href={r.waLink} target="_blank" rel="noreferrer" className="font-semibold text-green-700 underline">Send WhatsApp →</a>
              </div>
            ))}
          </div>
        )}
      </form>

      {/* Crop Disease Detection (Approved Label Only) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-1 flex items-center gap-1.5 text-sm font-bold text-slate-900">
          <Leaf className="h-4 w-4 text-emerald-600" /> Crop Disease Detection (Approved CIB&RC Labels Only)
        </h2>
        <p className="mb-4 text-xs text-slate-500">AI never invents pesticide dosages. Every suggestion pulls strictly from approved label records and queues for expert review.</p>
        <form onSubmit={runDiseaseScan} className="mb-4 grid grid-cols-1 gap-2 text-xs sm:grid-cols-4">
          <select value={scanForm.crop} onChange={(e) => setScanForm({ ...scanForm, crop: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2">
            <option>Tomato</option><option>Grapes</option><option>Onion</option><option>Potato</option>
          </select>
          <input value={scanForm.symptoms} onChange={(e) => setScanForm({ ...scanForm, symptoms: e.target.value })} placeholder="Observed symptoms (e.g. blight, thrips)" className="rounded-lg border border-slate-300 px-3 py-2 sm:col-span-2" />
          <button type="submit" className="rounded-lg bg-emerald-600 px-3 py-2 font-semibold text-white hover:bg-emerald-700">Analyze & Match Label</button>
        </form>
        <div className="space-y-2.5">
          {scans.map((s) => (
            <div key={s._id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold text-slate-900">{s.crop}: {s.detectedDisease} ({s.confidence}%)</div>
                {s.status === 'pending_review' ? (
                  <button
                    onClick={() => approveScan(s._id)}
                    className="flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white"
                  >
                    <CheckCircle2 className="h-3 w-3" /> Expert Approve
                  </button>
                ) : (
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">Expert Approved</span>
                )}
              </div>
              <p className="mt-1.5 text-slate-700">{s.advice}</p>
            </div>
          ))}
        </div>
      </div>

      {/* WhatsApp Reminders Queue */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-900">
          <MessageCircle className="h-4 w-4 text-green-600" /> Automated WhatsApp Reminders ({reminders.length})
        </h2>
        <div className="space-y-2">
          {reminders.length === 0 && (
            <p className="text-xs text-slate-400">No pending reminders. Click <strong>Auto-Generate All Reminders</strong> above to scan dues, expiry & licences.</p>
          )}
          {reminders.map((rem) => (
            <div key={rem._id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
              <div>
                <div className="font-bold text-slate-900">{rem.title}</div>
                <div className="text-[11px] text-slate-500">{rem.message}</div>
              </div>
              <button
                onClick={() => sendReminder(rem)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  rem.status === 'sent' ? 'bg-slate-200 text-slate-700' : 'bg-green-600 text-white hover:bg-green-700'
                }`}
              >
                {rem.status === 'sent' ? 'Sent (Resend)' : 'Send WhatsApp'}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
