import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, X, Keyboard } from 'lucide-react';

export default function BarcodeScanner({ open, onClose, onScan }) {
  const [manualCode, setManualCode] = useState('');
  const [cameraError, setCameraError] = useState('');
  const scannerRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const regionId = 'agrishield-qr-reader';

    const startCamera = async () => {
      try {
        const html5QrCode = new Html5Qrcode(regionId);
        scannerRef.current = html5QrCode;
        await html5QrCode.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 220, height: 140 } },
          (decodedText) => {
            if (!active) return;
            onScan(decodedText);
            onClose();
          },
          () => {}
        );
      } catch (err) {
        if (active) setCameraError('Camera unavailable — use USB barcode scanner or type barcode below.');
      }
    };

    const t = setTimeout(startCamera, 150);
    return () => {
      active = false;
      clearTimeout(t);
      if (scannerRef.current) {
        scannerRef.current.stop().catch(() => {});
        scannerRef.current = null;
      }
    };
  }, [open, onClose, onScan]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2 font-semibold text-slate-900">
            <Camera className="h-5 w-5 text-emerald-600" /> Barcode / QR Scanner
          </div>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div id="agrishield-qr-reader" className="min-h-[200px] overflow-hidden rounded-xl bg-slate-900" />
        {cameraError && <p className="mt-2 text-xs text-amber-700">{cameraError}</p>}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!manualCode.trim()) return;
            onScan(manualCode.trim());
            setManualCode('');
            onClose();
          }}
          className="mt-4 flex gap-2"
        >
          <div className="relative flex-1">
            <Keyboard className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              autoFocus
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="Or scan/enter barcode (e.g. 8901001000011)"
              className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-xs outline-none focus:border-emerald-500"
            />
          </div>
          <button type="submit" className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700">
            Lookup
          </button>
        </form>
      </div>
    </div>
  );
}
