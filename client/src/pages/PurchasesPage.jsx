import React, { useEffect, useState } from 'react';
import { UploadCloud, FileCheck2, Truck, Plus, Sparkles, X, RotateCcw } from 'lucide-react';
import { api, formatINR } from '../api/client';

export default function PurchasesPage() {
  const [suppliers, setSuppliers] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [products, setProducts] = useState([]);
  const [ocrResult, setOcrResult] = useState(null);
  const [scanning, setScanning] = useState(false);
  const [selectedSupplierId, setSelectedSupplierId] = useState('');
  const [showAddSupplier, setShowAddSupplier] = useState(false);
  const [showManualModal, setShowManualModal] = useState(false);
  const [supForm, setSupForm] = useState({ name: '', gstin: '', phone: '', address: '', leadTimeDays: 5, creditDays: 30 });
  const [manualForm, setManualForm] = useState({
    type: 'purchase',
    supplierId: '',
    invoiceNo: '',
    productId: '',
    batchNo: '',
    expiryDate: '',
    qty: 10,
    schemeFreeQty: 0,
    rate: 0,
    gstRate: 18,
    schemeNotes: '',
  });

  const load = async () => {
    const [sup, pur, prod] = await Promise.all([api('/purchases/suppliers'), api('/purchases'), api('/products')]);
    setSuppliers(sup);
    setPurchases(pur);
    setProducts(prod);
    if (sup[0] && !selectedSupplierId) setSelectedSupplierId(sup[0]._id);
    if (sup[0] && !manualForm.supplierId) setManualForm((f) => ({ ...f, supplierId: sup[0]._id }));
    if (prod[0] && !manualForm.productId) setManualForm((f) => ({ ...f, productId: prod[0]._id, rate: prod[0].purchasePrice || 0 }));
  };

  useEffect(() => {
    load();
  }, []);

  const handleOcrUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setScanning(true);
    try {
      const form = new FormData();
      form.append('invoice', file);
      const data = await api('/purchases/ocr-scan', { method: 'POST', body: form });
      setOcrResult(data);
    } catch (err) {
      alert(`OCR failed: ${err.message}`);
    } finally {
      setScanning(false);
      e.target.value = '';
    }
  };

  const updateOcrItem = (idx, key, val) => {
    setOcrResult((prev) => ({
      ...prev,
      items: prev.items.map((item, i) => (i === idx ? { ...item, [key]: val } : item)),
    }));
  };

  const saveOcrPurchase = async () => {
    if (!ocrResult?.items?.length) return;
    try {
      await api('/purchases', {
        method: 'POST',
        body: {
          supplierId: selectedSupplierId,
          supplierName: ocrResult.supplierName,
          invoiceNo: ocrResult.invoiceNo,
          invoiceDate: ocrResult.invoiceDate,
          type: 'purchase',
          status: 'received',
          ocrSource: true,
          items: ocrResult.items,
        },
      });
      alert('GST Bill imported! Stock batches and supplier ledger updated.');
      setOcrResult(null);
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  const addSupplier = async (e) => {
    e.preventDefault();
    await api('/purchases/suppliers', { method: 'POST', body: supForm });
    setShowAddSupplier(false);
    setSupForm({ name: '', gstin: '', phone: '', address: '', leadTimeDays: 5, creditDays: 30 });
    load();
  };

  const saveManualEntry = async (e) => {
    e.preventDefault();
    const prod = products.find((p) => p._id === manualForm.productId);
    await api('/purchases', {
      method: 'POST',
      body: {
        supplierId: manualForm.supplierId,
        invoiceNo: manualForm.invoiceNo || undefined,
        type: manualForm.type,
        status: manualForm.type === 'purchase' ? 'received' : 'returned',
        schemeNotes: manualForm.schemeNotes,
        items: [
          {
            productId: manualForm.productId,
            brand: prod?.brand || 'Product',
            batchNo: manualForm.batchNo || `B-${Date.now().toString().slice(-4)}`,
            expiryDate: manualForm.expiryDate || undefined,
            qty: Number(manualForm.qty || 1),
            schemeFreeQty: Number(manualForm.schemeFreeQty || 0),
            rate: Number(manualForm.rate || 0),
            gstRate: Number(manualForm.gstRate || 18),
            mrp: prod?.mrp || 0,
          },
        ],
      },
    });
    setShowManualModal(false);
    load();
  };

  const paySupplier = async (sup) => {
    const amt = prompt(`Enter payment amount to ${sup.name} (Pending: ₹${sup.balance}):`, sup.balance);
    if (!amt) return;
    await api(`/purchases/suppliers/${sup._id}/pay`, { method: 'POST', body: { amount: Number(amt) } });
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Purchases, Suppliers, Returns & GST Bill OCR</h1>
          <p className="text-xs text-slate-500">Upload supplier GST invoice photo/PDF or record POs, goods receipts, purchase returns & expiry claims</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setShowAddSupplier(true)}
            className="flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Plus className="h-4 w-4" /> Add Supplier
          </button>
          <button
            onClick={() => setShowManualModal(true)}
            className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <RotateCcw className="h-4 w-4" /> Manual GRN / Return / Claim
          </button>
        </div>
      </div>

      {/* OCR Upload Card */}
      <div className="rounded-2xl border-2 border-dashed border-emerald-300 bg-emerald-50/50 p-6">
        <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
          <div className="flex items-start gap-3">
            <div className="rounded-2xl bg-emerald-600 p-3 text-white">
              <UploadCloud className="h-6 w-6" />
            </div>
            <div>
              <h2 className="flex items-center gap-1.5 text-sm font-bold text-emerald-950">
                Upload Supplier GST Bill (Image or PDF) <Sparkles className="h-4 w-4 text-emerald-600" />
              </h2>
              <p className="mt-1 text-xs text-emerald-800/80">
                Powered by Tesseract.js OCR + pdf-parse (+ optional free Gemini API). Verify extracted rows and save straight to FEFO stock.
              </p>
            </div>
          </div>
          <label className="cursor-pointer rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700">
            {scanning ? 'Extracting Bill...' : 'Choose Image / PDF'}
            <input type="file" accept="image/*,.pdf" onChange={handleOcrUpload} className="hidden" />
          </label>
        </div>

        {ocrResult && (
          <div className="mt-5 rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-800">
                <FileCheck2 className="h-4 w-4" /> Extracted via {ocrResult.extractionEngine} (Confidence {ocrResult.confidence}%)
              </div>
              <select
                value={selectedSupplierId}
                onChange={(e) => setSelectedSupplierId(e.target.value)}
                className="rounded-lg border border-slate-300 px-2 py-1 text-xs"
              >
                <option value="">Select Supplier</option>
                {suppliers.map((s) => (
                  <option key={s._id} value={s._id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div className="mb-3 grid grid-cols-1 gap-2 text-xs sm:grid-cols-3">
              <input value={ocrResult.supplierName} onChange={(e) => setOcrResult({ ...ocrResult, supplierName: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-1.5" placeholder="Supplier Name" />
              <input value={ocrResult.invoiceNo} onChange={(e) => setOcrResult({ ...ocrResult, invoiceNo: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-1.5" placeholder="Invoice No" />
              <input type="date" value={ocrResult.invoiceDate} onChange={(e) => setOcrResult({ ...ocrResult, invoiceDate: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-1.5" />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                  <tr>
                    <th className="p-2">Product</th>
                    <th className="p-2">Batch No</th>
                    <th className="p-2">Expiry</th>
                    <th className="p-2">Qty</th>
                    <th className="p-2">Free Scheme</th>
                    <th className="p-2">Rate ₹</th>
                    <th className="p-2">GST%</th>
                  </tr>
                </thead>
                <tbody>
                  {ocrResult.items.map((item, idx) => (
                    <tr key={idx} className="border-t border-slate-100">
                      <td className="p-1.5">
                        <select
                          value={item.productId}
                          onChange={(e) => updateOcrItem(idx, 'productId', e.target.value)}
                          className="rounded border border-slate-200 px-2 py-1 text-xs"
                        >
                          {products.map((p) => (
                            <option key={p._id} value={p._id}>{p.brand}</option>
                          ))}
                        </select>
                      </td>
                      <td className="p-1.5"><input value={item.batchNo} onChange={(e) => updateOcrItem(idx, 'batchNo', e.target.value)} className="w-24 rounded border border-slate-200 px-2 py-1" /></td>
                      <td className="p-1.5"><input type="date" value={item.expiryDate} onChange={(e) => updateOcrItem(idx, 'expiryDate', e.target.value)} className="rounded border border-slate-200 px-2 py-1" /></td>
                      <td className="p-1.5"><input type="number" value={item.qty} onChange={(e) => updateOcrItem(idx, 'qty', Number(e.target.value))} className="w-16 rounded border border-slate-200 px-2 py-1" /></td>
                      <td className="p-1.5"><input type="number" value={item.schemeFreeQty || 0} onChange={(e) => updateOcrItem(idx, 'schemeFreeQty', Number(e.target.value))} className="w-14 rounded border border-slate-200 px-2 py-1" /></td>
                      <td className="p-1.5"><input type="number" value={item.rate} onChange={(e) => updateOcrItem(idx, 'rate', Number(e.target.value))} className="w-20 rounded border border-slate-200 px-2 py-1" /></td>
                      <td className="p-1.5"><input type="number" value={item.gstRate} onChange={(e) => updateOcrItem(idx, 'gstRate', Number(e.target.value))} className="w-14 rounded border border-slate-200 px-2 py-1" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-3 flex justify-end gap-2">
              <button onClick={() => setOcrResult(null)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs">Cancel</button>
              <button onClick={saveOcrPurchase} className="rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700">
                Confirm & Add to Stock Batches
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Suppliers */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {suppliers.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-400 md:col-span-3">
            No suppliers added yet. Click <strong>Add Supplier</strong> to track distributors, lead times & payables.
          </div>
        )}
        {suppliers.map((s) => (
          <div key={s._id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-2">
              <Truck className="h-4 w-4 text-emerald-600" />
              <div className="text-sm font-bold text-slate-900">{s.name}</div>
            </div>
            <div className="mt-2 space-y-1 text-xs text-slate-500">
              <div>GSTIN: {s.gstin || '—'}</div>
              <div>Lead Time: {s.leadTimeDays}d • Credit: {s.creditDays}d</div>
              <div className="pt-1 text-sm font-bold text-slate-900">Payable: {formatINR(s.balance)}</div>
            </div>
            <button
              onClick={() => paySupplier(s)}
              className="mt-3 w-full rounded-xl border border-emerald-200 bg-emerald-50 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
            >
              Record Payment
            </button>
          </div>
        ))}
      </div>

      {/* Purchases Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-4 py-3 text-sm font-bold text-slate-900">Purchase Orders, Receipts & Returns</div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5">PO / Invoice</th>
                <th className="px-4 py-2.5">Type</th>
                <th className="px-4 py-2.5">Supplier</th>
                <th className="px-4 py-2.5">Date / Due</th>
                <th className="px-4 py-2.5">Total</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {purchases.map((p) => (
                <tr key={p._id}>
                  <td className="px-4 py-2.5 font-mono font-semibold">
                    {p.invoiceNo}
                    {p.ocrSource && <span className="ml-1.5 rounded bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold text-emerald-700">OCR</span>}
                  </td>
                  <td className="px-4 py-2.5 uppercase text-[10px] font-bold">{p.type}</td>
                  <td className="px-4 py-2.5">{p.supplierName}</td>
                  <td className="px-4 py-2.5 text-slate-500">{p.invoiceDate} / Due {p.dueDate}</td>
                  <td className="px-4 py-2.5 font-semibold">{formatINR(p.total)}</td>
                  <td className="px-4 py-2.5 uppercase">{p.status}</td>
                  <td className="px-4 py-2.5 text-slate-500">{p.schemeNotes || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Supplier Modal */}
      {showAddSupplier && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <form onSubmit={addSupplier} className="w-full max-w-md space-y-3 rounded-2xl bg-white p-6 text-xs shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Add Supplier / Distributor</h3>
              <button type="button" onClick={() => setShowAddSupplier(false)}><X className="h-5 w-5 text-slate-400" /></button>
            </div>
            <input required placeholder="Supplier Name *" value={supForm.name} onChange={(e) => setSupForm({ ...supForm, name: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            <input placeholder="GSTIN" value={supForm.gstin} onChange={(e) => setSupForm({ ...supForm, gstin: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            <input placeholder="Phone" value={supForm.phone} onChange={(e) => setSupForm({ ...supForm, phone: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            <input placeholder="Address" value={supForm.address} onChange={(e) => setSupForm({ ...supForm, address: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            <div className="grid grid-cols-2 gap-2">
              <input type="number" placeholder="Lead Time (days)" value={supForm.leadTimeDays} onChange={(e) => setSupForm({ ...supForm, leadTimeDays: Number(e.target.value) })} className="rounded-lg border border-slate-300 px-3 py-2" />
              <input type="number" placeholder="Credit Days" value={supForm.creditDays} onChange={(e) => setSupForm({ ...supForm, creditDays: Number(e.target.value) })} className="rounded-lg border border-slate-300 px-3 py-2" />
            </div>
            <button type="submit" className="w-full rounded-xl bg-emerald-600 py-2.5 font-semibold text-white hover:bg-emerald-700">Save Supplier</button>
          </form>
        </div>
      )}

      {/* Manual GRN / Purchase Return / Expiry Claim Modal */}
      {showManualModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <form onSubmit={saveManualEntry} className="w-full max-w-md space-y-3 rounded-2xl bg-white p-6 text-xs shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Record Purchase / Return / Expiry Claim</h3>
              <button type="button" onClick={() => setShowManualModal(false)}><X className="h-5 w-5 text-slate-400" /></button>
            </div>
            <select value={manualForm.type} onChange={(e) => setManualForm({ ...manualForm, type: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
              <option value="purchase">Purchase / Goods Receipt (GRN)</option>
              <option value="return">Purchase Return (Credit Note)</option>
              <option value="expiry_claim">Expiry Claim (Credit Note)</option>
            </select>
            <select value={manualForm.supplierId} onChange={(e) => setManualForm({ ...manualForm, supplierId: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
              <option value="">Select Supplier</option>
              {suppliers.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
            </select>
            <select value={manualForm.productId} onChange={(e) => setManualForm({ ...manualForm, productId: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
              <option value="">Select Product</option>
              {products.map((p) => <option key={p._id} value={p._id}>{p.brand}</option>)}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input placeholder="Invoice / Ref No" value={manualForm.invoiceNo} onChange={(e) => setManualForm({ ...manualForm, invoiceNo: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
              <input placeholder="Batch No" value={manualForm.batchNo} onChange={(e) => setManualForm({ ...manualForm, batchNo: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
              <input type="date" value={manualForm.expiryDate} onChange={(e) => setManualForm({ ...manualForm, expiryDate: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
              <input type="number" placeholder="Qty" value={manualForm.qty} onChange={(e) => setManualForm({ ...manualForm, qty: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
              <input type="number" placeholder="Rate ₹" value={manualForm.rate} onChange={(e) => setManualForm({ ...manualForm, rate: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
              <input type="number" placeholder="Free Scheme Qty" value={manualForm.schemeFreeQty} onChange={(e) => setManualForm({ ...manualForm, schemeFreeQty: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
            </div>
            <input placeholder="Scheme / Credit Note Remarks" value={manualForm.schemeNotes} onChange={(e) => setManualForm({ ...manualForm, schemeNotes: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
            <button type="submit" className="w-full rounded-xl bg-emerald-600 py-2.5 font-semibold text-white hover:bg-emerald-700">Save Entry</button>
          </form>
        </div>
      )}
    </div>
  );
}
