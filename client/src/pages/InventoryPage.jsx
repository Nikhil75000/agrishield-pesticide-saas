import React, { useEffect, useState } from 'react';
import { Plus, ScanLine, Ban, Layers, X, SlidersHorizontal, Calculator, ChevronDown, ChevronUp } from 'lucide-react';
import { api, formatINR } from '../api/client';
import BarcodeScanner from '../components/BarcodeScanner';

export default function InventoryPage() {
  const [products, setProducts] = useState([]);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [showAddProduct, setShowAddProduct] = useState(false);
  const [batchModalProduct, setBatchModalProduct] = useState(null);
  const [stockUpdateBatch, setStockUpdateBatch] = useState(null);
  const [expandedId, setExpandedId] = useState(null);
  const [stockForm, setStockForm] = useState({ mode: 'add', qty: 10, markDamaged: false });
  const [convCartons, setConvCartons] = useState(1);

  const [newProd, setNewProd] = useState({
    brand: '',
    technicalName: '',
    formulation: 'SC',
    packSize: '250 ml',
    company: '',
    hsnCode: '38089199',
    gstRate: 18,
    mrp: '',
    sellingPrice: '',
    dealerPrice: '',
    purchasePrice: '',
    barcode: '',
    unit: 'bottle',
    unitsPerCarton: 20,
    reorderLevel: 25,
    category: 'Insecticide',
    crops: '',
  });
  const [newBatch, setNewBatch] = useState({
    batchNo: '',
    mfgDate: new Date().toISOString().slice(0, 10),
    expiryDate: '',
    qty: 20,
    damagedQty: 0,
    purchaseRate: '',
  });

  const load = () => {
    api('/products').then(setProducts).catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = products.filter((p) => {
    const matchesSearch =
      !search.trim() ||
      `${p.brand} ${p.technicalName} ${p.company} ${p.barcode} ${p.hsnCode}`.toLowerCase().includes(search.toLowerCase());
    if (!matchesSearch) return false;
    if (filter === 'low') return p.lowStock;
    if (filter === 'expiring') return p.expiringSoon || p.expiredQty > 0;
    if (filter === 'dead') return p.deadStock;
    if (filter === 'blocked') return p.banned || p.recalled;
    return true;
  });

  const handleAddProduct = async (e) => {
    e.preventDefault();
    try {
      await api('/products', { method: 'POST', body: newProd });
      setShowAddProduct(false);
      setNewProd({ ...newProd, brand: '', technicalName: '', barcode: '', mrp: '', sellingPrice: '', purchasePrice: '' });
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleAddBatch = async (e) => {
    e.preventDefault();
    try {
      await api(`/products/${batchModalProduct._id}/batches`, { method: 'POST', body: newBatch });
      setBatchModalProduct(null);
      setNewBatch({ batchNo: '', mfgDate: new Date().toISOString().slice(0, 10), expiryDate: '', qty: 20, damagedQty: 0, purchaseRate: '' });
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleStockAdjust = async (e) => {
    e.preventDefault();
    if (!stockUpdateBatch) return;
    try {
      const n = Number(stockForm.qty || 0);
      const body =
        stockForm.mode === 'set'
          ? { qty: Math.max(0, n) }
          : { deltaQty: stockForm.mode === 'add' ? Math.abs(n) : -Math.abs(n), markDamaged: stockForm.markDamaged };
      await api(`/products/batches/${stockUpdateBatch._id}`, { method: 'PATCH', body });
      setStockUpdateBatch(null);
      setStockForm({ mode: 'add', qty: 10, markDamaged: false });
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  const toggleBan = async (p) => {
    await api(`/products/${p._id}`, { method: 'PUT', body: { banned: !p.banned } });
    load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Stock Updates, Products & FEFO Batches</h1>
          <p className="text-xs text-slate-500">Quick stock adjustments (+Add / -Reduce / Damaged), carton unit conversion, FEFO auto-pick & barcode scan</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setScannerOpen(true)}
            className="flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ScanLine className="h-4 w-4 text-emerald-600" /> Scan Barcode
          </button>
          <button
            onClick={() => setShowAddProduct(true)}
            className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" /> Add Product
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'all', label: `All (${products.length})` },
          { id: 'low', label: `Low Stock (${products.filter((p) => p.lowStock).length})` },
          { id: 'expiring', label: `Expiring / Expired (${products.filter((p) => p.expiringSoon || p.expiredQty > 0).length})` },
          { id: 'dead', label: `Dead Stock (${products.filter((p) => p.deadStock).length})` },
          { id: 'blocked', label: `Banned/Recalled (${products.filter((p) => p.banned || p.recalled).length})` },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setFilter(t.id)}
            className={`rounded-full px-3 py-1.5 text-xs font-medium ${
              filter === t.id ? 'bg-emerald-600 text-white' : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter brand, technical, barcode..."
          className="ml-auto rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-emerald-500"
        />
      </div>

      {/* Product Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Product & Technical</th>
                <th className="px-4 py-3">HSN / GST</th>
                <th className="px-4 py-3">MRP / Sell / Dealer</th>
                <th className="px-4 py-3">Valid Stock (Unit Conv.)</th>
                <th className="px-4 py-3">FEFO Next Batch</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Stock Updates & Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-xs text-slate-400">
                    No products yet. Click <strong>Add Product</strong> above or upload a GST bill in Purchases & OCR.
                  </td>
                </tr>
              )}
              {filtered.map((p) => (
                <React.Fragment key={p._id}>
                  <tr className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <button
                        onClick={() => setExpandedId(expandedId === p._id ? null : p._id)}
                        className="flex items-center gap-1.5 text-left font-semibold text-slate-900 hover:text-emerald-600"
                      >
                        {expandedId === p._id ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                        {p.brand}
                      </button>
                      <div className="pl-5 text-[11px] text-slate-500">{p.technicalName} • {p.packSize}</div>
                      <div className="pl-5 text-[10px] text-slate-400">{p.company} • Barcode: {p.barcode || '—'}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div>{p.hsnCode}</div>
                      <div className="text-[11px] text-slate-500">{p.gstRate}% GST</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-emerald-700">{formatINR(p.sellingPrice)}</div>
                      <div className="text-[11px] text-slate-500">MRP {formatINR(p.mrp)} • Dealer {formatINR(p.dealerPrice)}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900">{p.validQty} {p.unit}</div>
                      <div className="text-[11px] text-slate-500">{p.totalCartons} cartons ({p.unitsPerCarton}/ctn)</div>
                      {p.damagedQty > 0 && <div className="text-[10px] text-rose-600">Damaged: {p.damagedQty}</div>}
                    </td>
                    <td className="px-4 py-3">
                      {p.fefoBatch ? (
                        <div>
                          <div className="font-mono font-medium text-slate-800">{p.fefoBatch.batchNo}</div>
                          <div className="text-[11px] text-slate-500">Exp: {p.fefoBatch.expiryDate} ({p.fefoBatch.qty})</div>
                        </div>
                      ) : (
                        <span className="text-slate-400">No active batch</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {p.banned && <span className="rounded bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">BANNED</span>}
                        {p.lowStock && <span className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">LOW</span>}
                        {p.expiringSoon && <span className="rounded bg-orange-100 px-2 py-0.5 text-[10px] font-bold text-orange-800">EXP SOON</span>}
                        {p.deadStock && <span className="rounded bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700">DEAD</span>}
                        {!p.banned && !p.lowStock && !p.expiringSoon && !p.deadStock && (
                          <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">OK</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1.5">
                        {p.fefoBatch && (
                          <button
                            onClick={() => setStockUpdateBatch({ ...p.fefoBatch, brand: p.brand, unit: p.unit, unitsPerCarton: p.unitsPerCarton })}
                            className="flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                            title="Quick Stock Update"
                          >
                            <SlidersHorizontal className="h-3 w-3" /> Update Stock
                          </button>
                        )}
                        <button
                          onClick={() => setBatchModalProduct(p)}
                          className="flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-emerald-50 hover:text-emerald-700"
                        >
                          <Layers className="h-3 w-3" /> +Batch
                        </button>
                        <button
                          onClick={() => toggleBan(p)}
                          title={p.banned ? 'Unblock product' : 'Block banned product'}
                          className={`rounded-lg p-1.5 ${p.banned ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-500 hover:text-rose-600'}`}
                        >
                          <Ban className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>

                  {/* Expandable Batch & Unit Conversion Drawer */}
                  {expandedId === p._id && (
                    <tr className="bg-slate-50/70">
                      <td colSpan={7} className="px-6 py-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            All Batches (FEFO Order) — {p.brand}
                          </div>
                          <div className="flex items-center gap-2 text-[11px] text-slate-600">
                            <Calculator className="h-3.5 w-3.5 text-emerald-600" />
                            <span>Unit Converter:</span>
                            <input
                              type="number"
                              min="1"
                              value={convCartons}
                              onChange={(e) => setConvCartons(Number(e.target.value) || 0)}
                              className="w-14 rounded border border-slate-300 px-1.5 py-0.5 text-center"
                            />
                            <span>carton(s) = <strong>{convCartons * (p.unitsPerCarton || 20)}</strong> {p.unit}s</span>
                          </div>
                        </div>
                        {p.batches.length === 0 ? (
                          <p className="text-xs text-slate-400">No batches recorded yet. Click "+Batch" to add stock.</p>
                        ) : (
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                            {p.batches.map((b) => (
                              <div key={b._id} className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-2.5 text-xs">
                                <div>
                                  <div className="font-mono font-bold text-slate-900">{b.batchNo}</div>
                                  <div className="text-[10px] text-slate-500">Mfg: {b.mfgDate || '—'} • Exp: {b.expiryDate}</div>
                                  <div className="mt-0.5 font-semibold text-emerald-700">
                                    Qty: {b.qty} {p.unit} {b.damagedQty > 0 ? `(Damaged: ${b.damagedQty})` : ''}
                                  </div>
                                </div>
                                <button
                                  onClick={() => setStockUpdateBatch({ ...b, brand: p.brand, unit: p.unit, unitsPerCarton: p.unitsPerCarton })}
                                  className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-emerald-100 hover:text-emerald-800"
                                >
                                  Adjust
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Quick Stock Adjustment Modal */}
      {stockUpdateBatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <form onSubmit={handleStockAdjust} className="w-full max-w-md space-y-3 rounded-2xl bg-white p-6 text-xs shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Update Stock — {stockUpdateBatch.brand} ({stockUpdateBatch.batchNo})
              </h3>
              <button type="button" onClick={() => setStockUpdateBatch(null)}><X className="h-5 w-5 text-slate-400" /></button>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              Current Stock: <strong>{stockUpdateBatch.qty} {stockUpdateBatch.unit}</strong> • Damaged: <strong>{stockUpdateBatch.damagedQty || 0}</strong>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'add', label: '+ Add Stock' },
                { id: 'reduce', label: '- Reduce' },
                { id: 'set', label: '= Set Exact' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setStockForm({ ...stockForm, mode: m.id })}
                  className={`rounded-xl py-2 font-semibold ${
                    stockForm.mode === m.id ? 'bg-emerald-600 text-white' : 'border border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <input
              required
              type="number"
              min="0"
              value={stockForm.qty}
              onChange={(e) => setStockForm({ ...stockForm, qty: e.target.value })}
              placeholder="Quantity"
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
            />
            {stockForm.mode === 'reduce' && (
              <label className="flex items-center gap-2 text-xs text-slate-600">
                <input
                  type="checkbox"
                  checked={stockForm.markDamaged}
                  onChange={(e) => setStockForm({ ...stockForm, markDamaged: e.target.checked })}
                />
                Mark reduced quantity as Damaged / Leaked Stock
              </label>
            )}
            <button type="submit" className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700">
              Save Stock Update
            </button>
          </form>
        </div>
      )}

      {/* Add Product Modal */}
      {showAddProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <form onSubmit={handleAddProduct} className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Add Agrochemical Product</h3>
              <button type="button" onClick={() => setShowAddProduct(false)}><X className="h-5 w-5 text-slate-400" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <input required placeholder="Brand Name *" value={newProd.brand} onChange={(e) => setNewProd({ ...newProd, brand: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
              <input required placeholder="Technical Name *" value={newProd.technicalName} onChange={(e) => setNewProd({ ...newProd, technicalName: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
              <input placeholder="Company" value={newProd.company} onChange={(e) => setNewProd({ ...newProd, company: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
              <input placeholder="Pack Size (e.g. 250 ml)" value={newProd.packSize} onChange={(e) => setNewProd({ ...newProd, packSize: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
              <input placeholder="HSN Code" value={newProd.hsnCode} onChange={(e) => setNewProd({ ...newProd, hsnCode: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
              <input type="number" placeholder="GST %" value={newProd.gstRate} onChange={(e) => setNewProd({ ...newProd, gstRate: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
              <input type="number" placeholder="MRP ₹" value={newProd.mrp} onChange={(e) => setNewProd({ ...newProd, mrp: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
              <input type="number" placeholder="Selling Price ₹" value={newProd.sellingPrice} onChange={(e) => setNewProd({ ...newProd, sellingPrice: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
              <input type="number" placeholder="Dealer Price ₹" value={newProd.dealerPrice} onChange={(e) => setNewProd({ ...newProd, dealerPrice: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
              <input type="number" placeholder="Purchase Price ₹" value={newProd.purchasePrice} onChange={(e) => setNewProd({ ...newProd, purchasePrice: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
              <input placeholder="Barcode" value={newProd.barcode} onChange={(e) => setNewProd({ ...newProd, barcode: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
              <input type="number" placeholder="Units per Carton" value={newProd.unitsPerCarton} onChange={(e) => setNewProd({ ...newProd, unitsPerCarton: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
              <input type="number" placeholder="Reorder Level" value={newProd.reorderLevel} onChange={(e) => setNewProd({ ...newProd, reorderLevel: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
              <input placeholder="Crops (e.g. Cotton, Tomato)" value={newProd.crops} onChange={(e) => setNewProd({ ...newProd, crops: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
            </div>
            <button type="submit" className="mt-4 w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700">
              Save Product
            </button>
          </form>
        </div>
      )}

      {/* Add Batch Modal */}
      {batchModalProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <form onSubmit={handleAddBatch} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Add Batch — {batchModalProduct.brand}</h3>
              <button type="button" onClick={() => setBatchModalProduct(null)}><X className="h-5 w-5 text-slate-400" /></button>
            </div>
            <div className="space-y-3 text-xs">
              <input required placeholder="Batch Number" value={newBatch.batchNo} onChange={(e) => setNewBatch({ ...newBatch, batchNo: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-slate-500">Mfg Date</label>
                  <input type="date" value={newBatch.mfgDate} onChange={(e) => setNewBatch({ ...newBatch, mfgDate: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
                </div>
                <div>
                  <label className="text-[10px] text-slate-500">Expiry Date *</label>
                  <input required type="date" value={newBatch.expiryDate} onChange={(e) => setNewBatch({ ...newBatch, expiryDate: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input type="number" placeholder="Qty" value={newBatch.qty} onChange={(e) => setNewBatch({ ...newBatch, qty: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
                <input type="number" placeholder="Damaged Qty" value={newBatch.damagedQty} onChange={(e) => setNewBatch({ ...newBatch, damagedQty: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
              </div>
            </div>
            <button type="submit" className="mt-4 w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700">
              Save Batch
            </button>
          </form>
        </div>
      )}

      <BarcodeScanner open={scannerOpen} onClose={() => setScannerOpen(false)} onScan={(code) => setSearch(code)} />
    </div>
  );
}
