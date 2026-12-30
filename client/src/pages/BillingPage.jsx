import React, { useEffect, useState } from 'react';
import { ScanLine, Trash2, Printer, MessageCircle, RotateCcw, Plus, Minus, Truck } from 'lucide-react';
import { api, formatINR, queueOfflineBill } from '../api/client';
import { useAuth } from '../context/AuthContext';
import BarcodeScanner from '../components/BarcodeScanner';
import InvoicePrintModal from '../components/InvoicePrintModal';

export default function BillingPage() {
  const { organization } = useAuth();
  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [sales, setSales] = useState([]);
  const [cart, setCart] = useState([]);
  const [search, setSearch] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [paymentMode, setPaymentMode] = useState('cash');
  const [discountPercent, setDiscountPercent] = useState(0);
  const [paidAmount, setPaidAmount] = useState('');
  const [homeDelivery, setHomeDelivery] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [printSale, setPrintSale] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const load = async () => {
    const [p, c, s] = await Promise.all([api('/products'), api('/customers'), api('/sales')]);
    setProducts(p);
    setCustomers(c);
    setSales(s);
  };

  useEffect(() => {
    load();
  }, []);

  const addToCart = (p) => {
    if (p.banned || p.recalled) {
      alert(`Compliance Block: ${p.brand} is BANNED/RECALLED and cannot be billed.`);
      return;
    }
    if (!p.fefoBatch) {
      alert(`No non-expired stock available for ${p.brand}.`);
      return;
    }
    setCart((prev) => {
      const existing = prev.find((i) => i.productId === p._id);
      if (existing) {
        return prev.map((i) => (i.productId === p._id ? { ...i, qty: i.qty + 1 } : i));
      }
      const customer = customers.find((c) => c._id === customerId);
      const rate = customer?.customerType === 'dealer' ? p.dealerPrice : p.sellingPrice;
      return [
        ...prev,
        {
          productId: p._id,
          brand: p.brand,
          batchId: p.fefoBatch._id,
          batchNo: p.fefoBatch.batchNo,
          expiryDate: p.fefoBatch.expiryDate,
          rate,
          gstRate: p.gstRate,
          qty: 1,
          unit: p.unit,
        },
      ];
    });
  };

  const handleBarcode = async (code) => {
    try {
      const res = await api(`/products/barcode/${encodeURIComponent(code)}`);
      if (res.product) {
        addToCart({ ...res.product, fefoBatch: res.fefoBatch });
      }
    } catch (err) {
      alert(err.message);
    }
  };

  const gross = cart.reduce((s, i) => s + i.rate * i.qty, 0);
  const discAmt = (gross * Number(discountPercent || 0)) / 100;
  const total = Math.max(0, Math.round(gross - discAmt));

  const submitBill = async () => {
    if (!cart.length) return;
    setSubmitting(true);
    const payload = {
      customerId,
      items: cart.map((i) => ({ productId: i.productId, batchId: i.batchId, qty: i.qty, rate: i.rate })),
      paymentMode,
      discountPercent: Number(discountPercent || 0),
      paidAmount: paymentMode === 'credit' ? Number(paidAmount || 0) : total,
      homeDelivery,
    };

    try {
      if (!navigator.onLine) {
        queueOfflineBill(payload);
        window.dispatchEvent(new Event('agrishield:offline-updated'));
        alert('Offline mode: Bill saved locally and will sync when back online.');
        setCart([]);
        return;
      }
      const created = await api('/sales', { method: 'POST', body: payload });
      setPrintSale(created);
      setCart([]);
      setDiscountPercent(0);
      setPaidAmount('');
      setHomeDelivery(false);
      load();
    } catch (err) {
      if (!navigator.onLine || /failed to fetch/i.test(err.message)) {
        queueOfflineBill(payload);
        window.dispatchEvent(new Event('agrishield:offline-updated'));
        alert('Server unreachable — bill queued offline for later sync.');
        setCart([]);
      } else {
        alert(err.message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const returnSale = async (sale) => {
    if (!confirm(`Return invoice ${sale.invoiceNo} and restore stock?`)) return;
    await api(`/sales/${sale._id}/return`, { method: 'POST' });
    load();
  };

  const visibleProducts = products.filter(
    (p) => !search.trim() || `${p.brand} ${p.technicalName} ${p.barcode}`.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-5">
        {/* Product picker */}
        <div className="space-y-3 xl:col-span-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-xl font-bold text-slate-900">Fast GST Billing (FEFO)</h1>
            <button
              onClick={() => setScannerOpen(true)}
              className="flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <ScanLine className="h-4 w-4" /> Scan Barcode
            </button>
          </div>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search brand, technical name, or barcode..."
            className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm outline-none focus:border-emerald-500"
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {visibleProducts.map((p) => (
              <button
                key={p._id}
                onClick={() => addToCart(p)}
                disabled={p.banned || !p.fefoBatch}
                className={`rounded-2xl border p-3.5 text-left transition ${
                  p.banned
                    ? 'cursor-not-allowed border-rose-200 bg-rose-50/50 opacity-75'
                    : !p.fefoBatch
                    ? 'cursor-not-allowed border-slate-200 bg-slate-50 opacity-60'
                    : 'border-slate-200 bg-white hover:border-emerald-400 hover:shadow-md'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="text-sm font-bold text-slate-900">{p.brand}</div>
                  <span className="text-xs font-bold text-emerald-700">{formatINR(p.sellingPrice)}</span>
                </div>
                <div className="mt-0.5 line-clamp-1 text-[11px] text-slate-500">{p.technicalName}</div>
                <div className="mt-2 flex items-center justify-between text-[10px]">
                  {p.banned ? (
                    <span className="font-bold text-rose-700">BANNED — BLOCKED</span>
                  ) : p.fefoBatch ? (
                    <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-medium text-emerald-700">
                      FEFO: {p.fefoBatch.batchNo} ({p.fefoBatch.expiryDate})
                    </span>
                  ) : (
                    <span className="font-medium text-slate-500">Out of stock</span>
                  )}
                  <span className="font-semibold text-slate-600">{p.validQty} {p.unit}</span>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Cart */}
        <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm xl:col-span-2">
          <h2 className="text-sm font-bold text-slate-900">Current Customer Bill</h2>

          <div className="mt-3">
            <label className="mb-1 block text-[11px] font-medium text-slate-500">Farmer / Dealer</label>
            <select
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-emerald-500"
            >
              <option value="">Walk-in Farmer (Cash)</option>
              {customers.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name} ({c.village}) — Due: ₹{c.balance}
                </option>
              ))}
            </select>
          </div>

          <div className="my-3 flex-1 space-y-2 overflow-y-auto">
            {cart.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-xs text-slate-400">
                Click a product or scan barcode to add to bill
              </div>
            ) : (
              cart.map((i) => (
                <div key={i.productId} className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 p-2.5 text-xs">
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-slate-900">{i.brand}</div>
                    <div className="text-[10px] text-slate-500">FEFO {i.batchNo} • {formatINR(i.rate)} • GST {i.gstRate}%</div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => setCart((p) => p.map((x) => (x.productId === i.productId ? { ...x, qty: Math.max(1, x.qty - 1) } : x)))}
                      className="rounded bg-white p-1 shadow-sm"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="w-6 text-center font-bold">{i.qty}</span>
                    <button
                      onClick={() => setCart((p) => p.map((x) => (x.productId === i.productId ? { ...x, qty: x.qty + 1 } : x)))}
                      className="rounded bg-white p-1 shadow-sm"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                    <button
                      onClick={() => setCart((p) => p.filter((x) => x.productId !== i.productId))}
                      className="ml-1 text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="space-y-3 border-t border-slate-200 pt-3 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] text-slate-500">Payment Mode</label>
                <select value={paymentMode} onChange={(e) => setPaymentMode(e.target.value)} className="w-full rounded-lg border border-slate-300 px-2 py-1.5">
                  <option value="cash">Cash</option>
                  <option value="upi">UPI</option>
                  <option value="card">Card</option>
                  <option value="credit">Credit (Udhaar)</option>
                </select>
              </div>
              <div>
                <label className="text-[10px] text-slate-500">Discount %</label>
                <input
                  type="number"
                  min="0"
                  max="50"
                  value={discountPercent}
                  onChange={(e) => setDiscountPercent(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2 py-1.5"
                />
              </div>
            </div>

            {paymentMode === 'credit' && (
              <input
                type="number"
                placeholder="Advance paid today (₹)"
                value={paidAmount}
                onChange={(e) => setPaidAmount(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            )}

            <label className="flex items-center gap-2 text-[11px] text-slate-600">
              <input type="checkbox" checked={homeDelivery} onChange={(e) => setHomeDelivery(e.target.checked)} />
              <Truck className="h-3.5 w-3.5 text-emerald-600" /> Schedule Home Delivery
            </label>

            {Number(discountPercent) > (organization?.maxDiscountPercent || 12) && (
              <div className="rounded-lg bg-amber-50 p-2 text-[11px] font-medium text-amber-800">
                Warning: Discount exceeds {organization?.maxDiscountPercent || 12}% policy — will be flagged for owner review.
              </div>
            )}

            <div className="flex items-center justify-between text-base font-bold text-slate-900">
              <span>Grand Total (Incl. GST)</span>
              <span className="text-emerald-700">{formatINR(total)}</span>
            </div>

            <button
              onClick={submitBill}
              disabled={!cart.length || submitting}
              className="w-full rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-40"
            >
              {submitting ? 'Generating Bill...' : 'Generate GST Bill & Print'}
            </button>
          </div>
        </div>
      </div>

      {/* Recent Bills */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-4 py-3 text-sm font-bold text-slate-900">Recent Invoices</div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Invoice</th>
                <th className="px-4 py-2.5">Customer</th>
                <th className="px-4 py-2.5">Date</th>
                <th className="px-4 py-2.5">Mode</th>
                <th className="px-4 py-2.5">Total / Due</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sales.slice(0, 12).map((s) => (
                <tr key={s._id}>
                  <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">{s.invoiceNo}</td>
                  <td className="px-4 py-2.5">{s.customerName}</td>
                  <td className="px-4 py-2.5 text-slate-500">{s.date}</td>
                  <td className="px-4 py-2.5 uppercase">{s.paymentMode}</td>
                  <td className="px-4 py-2.5">
                    <span className="font-semibold">{formatINR(s.total)}</span>
                    {s.dueAmount > 0 && <span className="ml-1 text-[10px] text-amber-700">(Due {formatINR(s.dueAmount)})</span>}
                  </td>
                  <td className="px-4 py-2.5">
                    <span className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${s.status === 'returned' ? 'bg-rose-100 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`}>
                      {s.status}
                    </span>
                    {s.unusualDiscountFlag && <span className="ml-1 rounded bg-purple-100 px-1.5 py-0.5 text-[10px] font-bold text-purple-700">DISC!</span>}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <div className="inline-flex gap-1.5">
                      <button onClick={() => setPrintSale(s)} className="rounded-lg bg-slate-100 p-1.5 text-slate-700 hover:bg-emerald-50 hover:text-emerald-700" title="Print / WhatsApp">
                        <Printer className="h-3.5 w-3.5" />
                      </button>
                      {s.status !== 'returned' && (
                        <button onClick={() => returnSale(s)} className="rounded-lg bg-slate-100 p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600" title="Sales Return">
                          <RotateCcw className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <BarcodeScanner open={scannerOpen} onClose={() => setScannerOpen(false)} onScan={handleBarcode} />
      <InvoicePrintModal sale={printSale} organization={organization} onClose={() => setPrintSale(null)} />
    </div>
  );
}
