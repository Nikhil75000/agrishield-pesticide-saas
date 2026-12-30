import React, { useState } from 'react';
import { Printer, X, MessageCircle, FileText, Receipt } from 'lucide-react';
import { formatINR } from '../api/client';

export default function InvoicePrintModal({ sale, organization, onClose }) {
  const [format, setFormat] = useState('a4'); // 'a4' | 'thermal'
  if (!sale) return null;

  const waMessage = `Namaste ${sale.customerName} ji,\nThank you for purchasing from ${organization?.name || 'AgriShield'}!\nInvoice: ${sale.invoiceNo}\nDate: ${sale.date}\nItems: ${(sale.items || []).map((i) => `${i.brand} x${i.qty}`).join(', ')}\nTotal: ₹${sale.total}\nPaid: ₹${sale.paidAmount} | Balance Due: ₹${sale.dueAmount}`;
  const digits = String(sale.customerPhone || '').replace(/\D/g, '');
  const waHref = sale.whatsappLink || `https://wa.me/${digits.length === 10 ? '91' + digits : digits}?text=${encodeURIComponent(waMessage)}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setFormat('a4')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
                format === 'a4' ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              <FileText className="h-3.5 w-3.5" /> A4 GST Invoice
            </button>
            <button
              onClick={() => setFormat('thermal')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
                format === 'thermal' ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              <Receipt className="h-3.5 w-3.5" /> 80mm Thermal
            </button>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={waHref}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1.5 rounded-lg bg-green-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-green-700"
            >
              <MessageCircle className="h-3.5 w-3.5" /> Share WhatsApp
            </a>
            <button
              onClick={() => window.print()}
              className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
            >
              <Printer className="h-3.5 w-3.5" /> Print
            </button>
            <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto bg-slate-100 p-6">
          <div
            id="invoice-print-area"
            className={`mx-auto rounded-lg border border-slate-200 bg-white p-6 shadow-sm ${
              format === 'thermal' ? 'max-w-[320px] font-mono text-[11px]' : 'max-w-[700px] text-xs'
            }`}
          >
            <div className="border-b border-dashed border-slate-300 pb-3 text-center">
              <h2 className={`${format === 'thermal' ? 'text-sm' : 'text-lg'} font-bold text-slate-900`}>
                {organization?.name || 'Kisan Suraksha Agro Agencies'}
              </h2>
              <p className="text-slate-600">{organization?.address}</p>
              <p className="text-slate-600">
                GSTIN: {organization?.gstin} | Ph: {organization?.phone}
              </p>
              <div className="mt-1 inline-block rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                Tax Invoice (GST)
              </div>
            </div>

            <div className="my-3 flex flex-wrap justify-between gap-2 text-slate-700">
              <div>
                <div><strong>Bill To:</strong> {sale.customerName}</div>
                {sale.customerPhone && <div>Ph: {sale.customerPhone}</div>}
              </div>
              <div className="text-right">
                <div><strong>Invoice:</strong> {sale.invoiceNo}</div>
                <div><strong>Date:</strong> {sale.date}</div>
                <div><strong>Mode:</strong> {String(sale.paymentMode || '').toUpperCase()}</div>
              </div>
            </div>

            <table className="w-full border-collapse border-t border-b border-slate-300 text-left">
              <thead>
                <tr className="bg-slate-50 text-[10px] uppercase text-slate-600">
                  <th className="py-1.5 pr-1">Item / Batch / Exp</th>
                  <th className="py-1.5 text-right">Qty</th>
                  {format === 'a4' && <th className="py-1.5 text-right">HSN</th>}
                  <th className="py-1.5 text-right">Rate</th>
                  {format === 'a4' && <th className="py-1.5 text-right">GST%</th>}
                  <th className="py-1.5 text-right">Amt</th>
                </tr>
              </thead>
              <tbody>
                {(sale.items || []).map((i, idx) => (
                  <tr key={idx} className="border-t border-slate-100">
                    <td className="py-1.5 pr-1">
                      <div className="font-semibold text-slate-900">{i.brand}</div>
                      <div className="text-[10px] text-slate-500">
                        B: {i.batchNo} | Exp: {i.expiryDate}
                      </div>
                    </td>
                    <td className="py-1.5 text-right">{i.qty}</td>
                    {format === 'a4' && <td className="py-1.5 text-right">{i.hsnCode}</td>}
                    <td className="py-1.5 text-right">{i.rate}</td>
                    {format === 'a4' && <td className="py-1.5 text-right">{i.gstRate}%</td>}
                    <td className="py-1.5 text-right font-medium">{Number(i.lineTotal || 0).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="mt-3 ml-auto max-w-[240px] space-y-1 text-right">
              <div className="flex justify-between text-slate-600">
                <span>Taxable Subtotal:</span>
                <span>{formatINR(sale.subtotal)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>GST (CGST+SGST):</span>
                <span>{formatINR(sale.gstAmount)}</span>
              </div>
              {Number(sale.discount || 0) > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Discount:</span>
                  <span>-{formatINR(sale.discount)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-300 pt-1 text-sm font-bold text-slate-900">
                <span>Grand Total:</span>
                <span>{formatINR(sale.total)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Paid / Due:</span>
                <span>{formatINR(sale.paidAmount)} / {formatINR(sale.dueAmount)}</span>
              </div>
            </div>

            <div className="mt-5 border-t border-dashed border-slate-300 pt-2 text-center text-[10px] text-slate-500">
              Use pesticide strictly as per approved CIB&RC label instructions.
              <br />
              UPI: {organization?.upiId || 'kisansuraksha@upi'} • Thank you!
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
