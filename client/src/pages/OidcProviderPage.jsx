import React, { useEffect, useState } from 'react';
import { KeyRound, Plus, Copy, Trash2, Check, Globe, ShieldCheck } from 'lucide-react';
import { api } from '../api/client';

export default function OidcProviderPage() {
  const [info, setInfo] = useState({ issuer: '', discoveryUrl: '', jwksUrl: '', clients: [] });
  const [form, setForm] = useState({ name: '', redirectUris: 'http://localhost:5000/api/auth/oidc/callback' });
  const [copiedKey, setCopiedKey] = useState('');
  const [loading, setLoading] = useState(true);

  const load = () => {
    api('/oidc/clients')
      .then(setInfo)
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const copyText = (val, key) => {
    navigator.clipboard?.writeText(val);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 1600);
  };

  const createClient = async (e) => {
    e.preventDefault();
    try {
      await api('/oidc/clients', { method: 'POST', body: form });
      setForm({ name: '', redirectUris: 'http://localhost:5000/api/auth/oidc/callback' });
      load();
    } catch (err) {
      alert(err.message);
    }
  };

  const deleteClient = async (id) => {
    if (!confirm('Revoke this OIDC client? Connected apps using it will stop working.')) return;
    await api(`/oidc/clients/${id}`, { method: 'DELETE' });
    load();
  };

  if (loading) return <div className="py-12 text-center text-sm text-slate-500">Loading Self-Hosted OIDC Provider...</div>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900">
          <KeyRound className="h-5 w-5 text-emerald-600" /> Self-Hosted OIDC Identity Provider (Zero-Cost)
        </h1>
        <p className="text-xs text-slate-500">
          Your own RS256 OpenID Connect server — use for your own apps or distribute Client IDs & Secrets to external apps with zero third-party fees.
        </p>
      </div>

      {/* Discovery Endpoints */}
      <div className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm">
        <div className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900">
          <Globe className="h-4 w-4 text-emerald-600" /> Standard OIDC Endpoints (RFC 6749 / OpenID Connect Core)
        </div>
        <div className="grid grid-cols-1 gap-3 text-xs md:grid-cols-3">
          {[
            { label: 'Issuer URL', val: info.issuer, key: 'iss' },
            { label: 'Discovery (.well-known)', val: info.discoveryUrl, key: 'disc' },
            { label: 'Public JWKS (RS256)', val: info.jwksUrl, key: 'jwks' },
          ].map((e) => (
            <div key={e.key} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-[10px] font-bold uppercase text-slate-500">{e.label}</div>
              <div className="mt-1 flex items-center justify-between gap-2">
                <code className="truncate font-mono text-[11px] text-emerald-700">{e.val}</code>
                <button
                  onClick={() => copyText(e.val, e.key)}
                  className="shrink-0 rounded-lg bg-white p-1.5 text-slate-600 ring-1 ring-slate-200 hover:text-emerald-600"
                >
                  {copiedKey === e.key ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Register New OIDC Client App */}
      <form onSubmit={createClient} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-900">
          <Plus className="h-4 w-4 text-emerald-600" /> Register & Distribute New OIDC Application
        </h2>
        <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
          <input
            required
            placeholder="App Name (e.g. Partner Portal / Mobile App)"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="rounded-xl border border-slate-300 px-3 py-2.5"
          />
          <input
            required
            placeholder="Allowed Redirect URI(s), comma-separated"
            value={form.redirectUris}
            onChange={(e) => setForm({ ...form, redirectUris: e.target.value })}
            className="rounded-xl border border-slate-300 px-3 py-2.5"
          />
          <button
            type="submit"
            className="rounded-xl bg-emerald-600 px-4 py-2.5 font-semibold text-white hover:bg-emerald-700"
          >
            Generate Client ID & Secret
          </button>
        </div>
      </form>

      {/* Issued Clients List */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-900">
          <ShieldCheck className="h-4 w-4 text-emerald-600" /> Issued OIDC Clients ({info.clients.length})
        </h2>
        {info.clients.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-400">
            No OIDC client apps issued yet. Create one above to connect any external website, mobile app, or partner service to your own identity server.
          </p>
        ) : (
          <div className="space-y-3">
            {info.clients.map((c) => (
              <div key={c._id} className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-bold text-slate-900">{c.name}</div>
                  <button
                    onClick={() => deleteClient(c._id)}
                    className="flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Revoke
                  </button>
                </div>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="flex items-center justify-between rounded-lg bg-white px-3 py-2 ring-1 ring-slate-200">
                    <span className="truncate font-mono text-[11px]"><strong>Client ID:</strong> {c.clientId}</span>
                    <button onClick={() => copyText(c.clientId, `cid-${c._id}`)} className="ml-2 text-slate-500 hover:text-emerald-600">
                      {copiedKey === `cid-${c._id}` ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                  <div className="flex items-center justify-between rounded-lg bg-white px-3 py-2 ring-1 ring-slate-200">
                    <span className="truncate font-mono text-[11px]"><strong>Secret:</strong> {c.clientSecret}</span>
                    <button onClick={() => copyText(c.clientSecret, `sec-${c._id}`)} className="ml-2 text-slate-500 hover:text-emerald-600">
                      {copiedKey === `sec-${c._id}` ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>
                <div className="mt-2 text-[11px] text-slate-500">
                  <strong>Redirect URIs:</strong> {(c.redirectUris || []).join(', ')}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
