import React, { useEffect, useRef, useState } from 'react';
import { Sprout, ShieldCheck, Bot, ScanLine, ArrowRight, KeyRound, Info, Upload, UserPlus, LogIn } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';
import OwnerLogo from '../components/OwnerLogo';

const DEMO_USERS = [
  { role: 'Owner', email: 'owner@agrishield.in', pass: 'admin123', desc: 'Full control, AI settings, branches & backup' },
  { role: 'Manager', email: 'manager@agrishield.in', pass: 'staff123', desc: 'Purchases, accounts, compliance & stock' },
  { role: 'Cashier', email: 'cashier@agrishield.in', pass: 'staff123', desc: 'Fast GST billing, udhaar & WhatsApp bills' },
  { role: 'Storekeeper', email: 'store@agrishield.in', pass: 'staff123', desc: 'Batches, FEFO, GRN & transfers' },
];

export default function LoginPage() {
  const { login, register, loginWithGoogle } = useAuth();
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [regForm, setRegForm] = useState({
    name: '',
    shopName: '',
    shopTier: 'small',
    phone: '',
    email: '',
    password: '',
    avatarUrl: '',
  });
  const [error, setError] = useState(() => window.sessionStorage.getItem('agrishield_auth_error') || '');
  const [loading, setLoading] = useState(false);
  const [providers, setProviders] = useState({ google: { enabled: false }, oidc: { enabled: false } });
  const googleBtnRef = useRef(null);

  useEffect(() => {
    window.sessionStorage.removeItem('agrishield_auth_error');
    api('/auth/providers')
      .then((p) => setProviders(p))
      .catch(() => {});
  }, []);

  // Initialize real Google Identity Services button when GOOGLE_CLIENT_ID is configured
  useEffect(() => {
    if (!providers.google?.enabled || !providers.google?.clientId) return;
    const init = () => {
      if (!window.google?.accounts?.id || !googleBtnRef.current) return false;
      window.google.accounts.id.initialize({
        client_id: providers.google.clientId,
        callback: async (response) => {
          setError('');
          setLoading(true);
          try {
            await loginWithGoogle(response.credential);
          } catch (err) {
            setError(err.message);
          } finally {
            setLoading(false);
          }
        },
      });
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: 'outline',
        size: 'large',
        width: googleBtnRef.current.offsetWidth || 340,
        text: 'signin_with',
        shape: 'pill',
      });
      return true;
    };

    if (!init()) {
      const timer = setInterval(() => {
        if (init()) clearInterval(timer);
      }, 300);
      return () => clearInterval(timer);
    }
  }, [providers.google, loginWithGoogle, mode]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email, password);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await register(regForm);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handlePhotoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setError('Please choose a profile picture smaller than 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setRegForm((prev) => ({ ...prev, avatarUrl: String(reader.result) }));
    };
    reader.readAsDataURL(file);
  };

  const quickLogin = async (u) => {
    setEmail(u.email);
    setPassword(u.pass);
    setError('');
    setLoading(true);
    try {
      await login(u.email, u.pass);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-slate-50 lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-800 p-10 text-white lg:flex">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15">
            <Sprout className="h-6 w-6" />
          </div>
          <div>
            <div className="text-xl font-bold">AgriShield SaaS</div>
            <div className="text-xs text-emerald-100">Smart Management for Pesticide & Agrochemical Shops</div>
          </div>
        </div>

        <div className="space-y-6">
          <h1 className="text-3xl font-bold leading-tight">
            Less data entry.
            <br />
            FEFO stock, OCR GST bills & AI chatbot in one app.
          </h1>
          <div className="grid gap-4 text-sm text-emerald-50">
            <div className="flex items-start gap-3">
              <ScanLine className="mt-0.5 h-5 w-5 text-emerald-300" />
              <div><strong>Upload GST Bill (Image/PDF):</strong> Auto-extract batch, expiry, HSN, qty & GST into stock.</div>
            </div>
            <div className="flex items-start gap-3">
              <Bot className="mt-0.5 h-5 w-5 text-emerald-300" />
              <div><strong>Realtime AI Chatbot:</strong> Hindi, Hinglish & English with voice & confirmation safety.</div>
            </div>
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 text-emerald-300" />
              <div><strong>Personalized Owner Branding:</strong> Your name and photo appear as the application logo across every screen.</div>
            </div>
          </div>
        </div>

        <div className="text-xs text-emerald-200">
          Supports Small Retail • Medium/Big • Wholesale/Multi-Branch Chains
        </div>
      </div>

      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-md space-y-5">
          {/* Login / Register Toggle */}
          <div className="grid grid-cols-2 rounded-2xl border border-slate-200 bg-white p-1 shadow-sm">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-semibold transition ${
                mode === 'login' ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <LogIn className="h-4 w-4" /> Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-semibold transition ${
                mode === 'register' ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <UserPlus className="h-4 w-4" /> Register New
            </button>
          </div>

          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            {error && <div className="rounded-lg bg-rose-50 p-3 text-xs font-medium text-rose-700">{error}</div>}

            {mode === 'login' ? (
              <>
                <div className="space-y-2.5">
                  {providers.google?.enabled ? (
                    <div ref={googleBtnRef} className="flex justify-center" />
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        setError(
                          'To enable live Sign in with Google, add GOOGLE_CLIENT_ID in server/.env or Settings → Sign-In & OIDC.'
                        )
                      }
                      className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
                    >
                      <svg className="h-4 w-4" viewBox="0 0 24 24">
                        <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.6-2.5C16.9 3.4 14.7 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.9 9.1-9.3 0-.6-.1-1.1-.2-1.6H12z" />
                      </svg>
                      Sign in with Google
                    </button>
                  )}

                  {providers.oidc?.enabled ? (
                    <a
                      href="/api/auth/oidc/login"
                      className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 py-2.5 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-100"
                    >
                      <KeyRound className="h-4 w-4" /> Continue with OIDC SSO
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        setError(
                          'To enable live OIDC SSO, configure OIDC_ISSUER & OIDC_CLIENT_ID in server/.env or Settings → Sign-In & OIDC.'
                        )
                      }
                      className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                    >
                      <KeyRound className="h-4 w-4 text-emerald-600" /> Continue with OIDC SSO
                    </button>
                  )}

                  {(!providers.google?.enabled || !providers.oidc?.enabled) && (
                    <div className="flex items-start gap-1.5 rounded-lg bg-slate-50 p-2.5 text-[11px] text-slate-500">
                      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      <span>
                        Configure <code className="font-mono">GOOGLE_CLIENT_ID</code> or <code className="font-mono">OIDC_ISSUER</code> in{' '}
                        <code className="font-mono">server/.env</code> or inside <strong>Settings</strong>.
                      </span>
                    </div>
                  )}
                </div>

                <div className="relative flex items-center py-1">
                  <div className="flex-grow border-t border-slate-200" />
                  <span className="mx-3 text-[11px] uppercase tracking-wider text-slate-400">or email</span>
                  <div className="flex-grow border-t border-slate-200" />
                </div>

                <form onSubmit={handleLogin} className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Email</label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Password</label>
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {loading ? 'Signing in...' : 'Sign In'} <ArrowRight className="h-4 w-4" />
                  </button>
                </form>
              </>
            ) : (
              <form onSubmit={handleRegister} className="space-y-3 text-xs">
                <div className="flex items-center justify-between rounded-xl border border-emerald-100 bg-emerald-50/70 px-3 py-2">
                  <span className="text-[11px] font-medium text-emerald-800">Logo Preview:</span>
                  <OwnerLogo
                    ownerName={regForm.name || 'Your Name'}
                    ownerPicture={regForm.avatarUrl}
                    shopName={regForm.shopName || 'Your Agro Shop'}
                    tier={regForm.shopTier}
                    size="sm"
                  />
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <input
                    required
                    placeholder="Owner Full Name *"
                    value={regForm.name}
                    onChange={(e) => setRegForm({ ...regForm, name: e.target.value })}
                    className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-emerald-500"
                  />
                  <input
                    placeholder="Shop Name"
                    value={regForm.shopName}
                    onChange={(e) => setRegForm({ ...regForm, shopName: e.target.value })}
                    className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <select
                    value={regForm.shopTier}
                    onChange={(e) => setRegForm({ ...regForm, shopTier: e.target.value })}
                    className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-emerald-500"
                  >
                    <option value="small">Small Retail Shop</option>
                    <option value="medium">Medium / Big Shop</option>
                    <option value="wholesale">Wholesale / Chain</option>
                  </select>
                  <input
                    placeholder="Phone (WhatsApp)"
                    value={regForm.phone}
                    onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })}
                    className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-emerald-500"
                  />
                </div>

                <input
                  required
                  type="email"
                  placeholder="Email Address *"
                  value={regForm.email}
                  onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-emerald-500"
                />
                <input
                  required
                  type="password"
                  minLength={6}
                  placeholder="Password (min 6 chars) *"
                  value={regForm.password}
                  onChange={(e) => setRegForm({ ...regForm, password: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-emerald-500"
                />

                <div className="flex gap-2">
                  <input
                    placeholder="Photo URL (optional)"
                    value={regForm.avatarUrl}
                    onChange={(e) => setRegForm({ ...regForm, avatarUrl: e.target.value })}
                    className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs outline-none focus:border-emerald-500"
                  />
                  <label className="flex cursor-pointer items-center gap-1 rounded-xl border border-dashed border-emerald-400 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100">
                    <Upload className="h-3.5 w-3.5" /> Photo
                    <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {loading ? 'Creating account...' : 'Create Owner Account'} <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            )}
          </div>

          {mode === 'login' && providers.demoEnabled && (
            <div className="space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">Quick Demo Roles</div>
              <div className="grid grid-cols-2 gap-2">
                {DEMO_USERS.map((u) => (
                  <button
                    key={u.email}
                    onClick={() => quickLogin(u)}
                    className="rounded-xl border border-slate-200 bg-white p-3 text-left transition hover:border-emerald-400 hover:bg-emerald-50/40"
                  >
                    <div className="text-xs font-bold text-slate-900">{u.role}</div>
                    <div className="mt-0.5 text-[11px] text-slate-500">{u.desc}</div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
