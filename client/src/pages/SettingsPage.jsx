import React, { useEffect, useState } from 'react';
import { Save, Download, Users, Database, Upload, KeyRound, Lock } from 'lucide-react';
import { api, getToken } from '../api/client';
import { useAuth } from '../context/AuthContext';
import OwnerLogo from '../components/OwnerLogo';

export default function SettingsPage() {
  const { user, refreshOrg } = useAuth();
  const [settings, setSettings] = useState(null);
  const [users, setUsers] = useState([]);
  const [dbMode, setDbMode] = useState('json');
  const [encryption, setEncryption] = useState(null);
  const [saving, setSaving] = useState(false);
  const [ownerForm, setOwnerForm] = useState({ name: '', avatarUrl: '' });
  const [savingProfile, setSavingProfile] = useState(false);
  const [staffForm, setStaffForm] = useState({ name: '', email: '', phone: '', password: '', role: 'cashier' });
  const [addingStaff, setAddingStaff] = useState(false);

  useEffect(() => {
    api('/system/settings')
      .then((d) => {
        setSettings(d.organization);
        setUsers(d.users || []);
        setDbMode(d.dbMode);
        setEncryption(d.encryption || null);
        setOwnerForm({
          name: d.organization?.ownerName || user?.name || '',
          avatarUrl: d.organization?.ownerPicture || user?.avatarUrl || '',
        });
      })
      .catch(() => {});
  }, [user]);

  const handlePhotoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      alert('Please choose an image smaller than 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setOwnerForm((prev) => ({ ...prev, avatarUrl: String(reader.result) }));
    };
    reader.readAsDataURL(file);
  };

  const saveOwnerProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await api('/system/owner-profile', { method: 'POST', body: ownerForm });
      await refreshOrg();
      alert('Owner logo name and profile picture updated across the application!');
    } catch (err) {
      alert(err.message);
    } finally {
      setSavingProfile(false);
    }
  };

  const saveSettings = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api('/system/settings', { method: 'PUT', body: settings });
      await refreshOrg();
      alert('Settings saved! Shop tier & OIDC configuration updated.');
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  const downloadBackup = async (encrypted = true) => {
    const resp = await fetch(`/api/system/backup?encrypted=${encrypted}`, {
      headers: { Authorization: `Bearer ${getToken()}` },
    });
    const blob = await resp.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `agrishield-backup-${new Date().toISOString().slice(0, 10)}${encrypted ? '.enc.json' : '.json'}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const addStaffUser = async (e) => {
    e.preventDefault();
    setAddingStaff(true);
    try {
      const created = await api('/system/users', { method: 'POST', body: staffForm });
      setUsers((prev) => [...prev, created]);
      setStaffForm({ name: '', email: '', phone: '', password: '', role: 'cashier' });
      alert(`Staff member ${created.name} (${created.role}) added!`);
    } catch (err) {
      alert(err.message);
    } finally {
      setAddingStaff(false);
    }
  };

  if (!settings) return <div className="py-12 text-center text-sm text-slate-500">Loading settings...</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Settings, Owner Logo, OIDC & Backup</h1>
          <p className="text-xs text-slate-500">Customize shop owner branding, Google/OIDC sign-in, shop tier & AI keys</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
            <Lock className="h-3.5 w-3.5" /> {encryption?.algorithm || 'AES-256-GCM'} Encrypted
          </span>
          <span className="flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700">
            <Database className="h-3.5 w-3.5 text-emerald-600" /> DB Mode: {dbMode === 'mongo' ? 'MongoDB' : 'Local Persistent Store'}
          </span>
          <button
            onClick={() => downloadBackup(true)}
            className="flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
          >
            <Lock className="h-3.5 w-3.5" /> Encrypted Backup
          </button>
          <button
            onClick={() => downloadBackup(false)}
            className="flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" /> Plain JSON
          </button>
        </div>
      </div>

      {/* Shop Owner Name & Picture as Application Logo */}
      <form onSubmit={saveOwnerProfile} className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Shop Owner Branding (Shown as App Logo & Avatar)</h2>
            <p className="text-xs text-slate-500">Automatically populated when signing in with Google / OIDC, or customize manually below.</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2">
            <OwnerLogo
              ownerName={ownerForm.name}
              ownerPicture={ownerForm.avatarUrl}
              shopName={settings.name}
              tier={settings.shopTier}
            />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
          <input
            required
            placeholder="Owner Name (shown as logo)"
            value={ownerForm.name}
            onChange={(e) => setOwnerForm({ ...ownerForm, name: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-2"
          />
          <input
            placeholder="Profile Picture URL (or upload →)"
            value={ownerForm.avatarUrl}
            onChange={(e) => setOwnerForm({ ...ownerForm, avatarUrl: e.target.value })}
            className="rounded-lg border border-slate-300 px-3 py-2"
          />
          <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-emerald-400 bg-emerald-50 px-3 py-2 font-semibold text-emerald-700 hover:bg-emerald-100">
            <Upload className="h-3.5 w-3.5" /> Upload Photo
            <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
          </label>
        </div>
        <button
          type="submit"
          disabled={savingProfile}
          className="mt-3 flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
        >
          <Save className="h-3.5 w-3.5" /> {savingProfile ? 'Updating...' : 'Update Owner Logo & Picture'}
        </button>
      </form>

      <form onSubmit={saveSettings} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
          <div>
            <label className="mb-1 block font-semibold text-slate-700">Shop Name</label>
            <input value={settings.name || ''} onChange={(e) => setSettings({ ...settings, name: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-700">Shop Size Tier</label>
            <select value={settings.shopTier || 'wholesale'} onChange={(e) => setSettings({ ...settings, shopTier: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2">
              <option value="small">Small Retail (Billing, Stock, Expiry, Udhaar, WhatsApp)</option>
              <option value="medium">Medium / Big (+ Purchases, Accounts, Compliance)</option>
              <option value="wholesale">Wholesale / Chain (+ Branches, Transfers, Delivery)</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-700">GSTIN</label>
            <input value={settings.gstin || ''} onChange={(e) => setSettings({ ...settings, gstin: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
          </div>
          <div>
            <label className="mb-1 block font-semibold text-slate-700">Max Allowed Discount % (Fraud Alert)</label>
            <input type="number" value={settings.maxDiscountPercent ?? 12} onChange={(e) => setSettings({ ...settings, maxDiscountPercent: Number(e.target.value) })} className="w-full rounded-lg border border-slate-300 px-3 py-2" />
          </div>
        </div>

        {/* Google Sign-In & OIDC SSO Settings */}
        <div className="border-t border-slate-200 pt-4">
          <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600">
            <KeyRound className="h-3.5 w-3.5 text-emerald-600" /> Sign-In with Google & OIDC Provider
          </h3>
          <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
            <input
              placeholder="Google Client ID (e.g. xxxx.apps.googleusercontent.com)"
              value={settings.authSettings?.googleClientId || ''}
              onChange={(e) => setSettings({ ...settings, authSettings: { ...settings.authSettings, googleClientId: e.target.value } })}
              className="rounded-lg border border-slate-300 px-3 py-2 sm:col-span-2"
            />
            <input
              placeholder="OIDC Issuer URL (e.g. https://accounts.google.com or Auth0 domain)"
              value={settings.authSettings?.oidcIssuer || ''}
              onChange={(e) => setSettings({ ...settings, authSettings: { ...settings.authSettings, oidcIssuer: e.target.value } })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              placeholder="OIDC Redirect URI (http://localhost:5000/api/auth/oidc/callback)"
              value={settings.authSettings?.oidcRedirectUri || 'http://localhost:5000/api/auth/oidc/callback'}
              onChange={(e) => setSettings({ ...settings, authSettings: { ...settings.authSettings, oidcRedirectUri: e.target.value } })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              placeholder="OIDC Client ID"
              value={settings.authSettings?.oidcClientId || ''}
              onChange={(e) => setSettings({ ...settings, authSettings: { ...settings.authSettings, oidcClientId: e.target.value } })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              type="password"
              placeholder="OIDC Client Secret"
              value={settings.authSettings?.oidcClientSecret || ''}
              onChange={(e) => setSettings({ ...settings, authSettings: { ...settings.authSettings, oidcClientSecret: e.target.value } })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
        </div>

        <div className="border-t border-slate-200 pt-4">
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Free AI & Official WhatsApp API Keys (Optional)</h3>
          <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
            <input
              placeholder="Gemini API Key (Free tier)"
              value={settings.aiSettings?.geminiApiKey || ''}
              onChange={(e) => setSettings({ ...settings, aiSettings: { ...settings.aiSettings, geminiApiKey: e.target.value } })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              placeholder="Groq API Key (Free tier)"
              value={settings.aiSettings?.groqApiKey || ''}
              onChange={(e) => setSettings({ ...settings, aiSettings: { ...settings.aiSettings, groqApiKey: e.target.value } })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              placeholder="WhatsApp Business Access Token"
              value={settings.aiSettings?.whatsappAccessToken || ''}
              onChange={(e) => setSettings({ ...settings, aiSettings: { ...settings.aiSettings, whatsappAccessToken: e.target.value } })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              placeholder="WhatsApp Phone Number ID"
              value={settings.aiSettings?.whatsappPhoneNumberId || ''}
              onChange={(e) => setSettings({ ...settings, aiSettings: { ...settings.aiSettings, whatsappPhoneNumberId: e.target.value } })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
        </div>

        <button type="submit" disabled={saving} className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700">
          <Save className="h-4 w-4" /> {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </form>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-900">
          <Users className="h-4 w-4 text-emerald-600" /> Staff Users & Roles (Owner / Manager / Cashier / Storekeeper)
        </h3>
        <form onSubmit={addStaffUser} className="mb-4 grid grid-cols-1 gap-2 text-xs sm:grid-cols-5">
          <input required placeholder="Staff Name" value={staffForm.name} onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
          <input required type="email" placeholder="Email" value={staffForm.email} onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
          <input required type="password" minLength={6} placeholder="Password" value={staffForm.password} onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2" />
          <select value={staffForm.role} onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2">
            <option value="cashier">Cashier</option>
            <option value="manager">Manager</option>
            <option value="storekeeper">Storekeeper</option>
            <option value="owner">Owner</option>
          </select>
          <button type="submit" disabled={addingStaff} className="rounded-lg bg-emerald-600 px-3 py-2 font-semibold text-white hover:bg-emerald-700">
            {addingStaff ? 'Adding...' : '+ Add Staff'}
          </button>
        </form>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-4">
          {users.map((u) => (
            <div key={u._id} className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
              <div className="font-bold text-slate-900">{u.name}</div>
              <div className="text-[11px] text-slate-500">{u.email}</div>
              <span className="mt-1 inline-block rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-700">{u.role}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
