import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Package,
  ReceiptText,
  ShoppingBag,
  Users,
  ShieldCheck,
  Wallet,
  Sparkles,
  Building2,
  Settings,
  Search,
  Bot,
  Menu,
  X,
  LogOut,
  Wifi,
  WifiOff,
  RefreshCw,
  Sun,
  Moon,
  KeyRound,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { api, clearOfflineBills, getOfflineBills } from '../api/client';
import GlobalSearch from './GlobalSearch';
import ChatbotWidget from './ChatbotWidget';
import OwnerLogo, { OwnerAvatar } from './OwnerLogo';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, tiers: ['small', 'medium', 'wholesale'] },
  { id: 'billing', label: 'Fast GST Billing', icon: ReceiptText, tiers: ['small', 'medium', 'wholesale'] },
  { id: 'inventory', label: 'Stock & FEFO', icon: Package, tiers: ['small', 'medium', 'wholesale'] },
  { id: 'customers', label: 'Farmers & Udhaar', icon: Users, tiers: ['small', 'medium', 'wholesale'] },
  { id: 'purchases', label: 'Purchases & OCR', icon: ShoppingBag, tiers: ['medium', 'wholesale'] },
  { id: 'automation', label: 'AI & Automation', icon: Sparkles, tiers: ['small', 'medium', 'wholesale'] },
  { id: 'compliance', label: 'Compliance & Logs', icon: ShieldCheck, tiers: ['medium', 'wholesale'] },
  { id: 'accounts', label: 'Accounts & GST', icon: Wallet, tiers: ['medium', 'wholesale'] },
  { id: 'branches', label: 'Branches & Delivery', icon: Building2, tiers: ['wholesale'] },
  { id: 'oidc', label: 'Self-Hosted OIDC', icon: KeyRound, tiers: ['small', 'medium', 'wholesale'] },
  { id: 'settings', label: 'Settings & Users', icon: Settings, tiers: ['small', 'medium', 'wholesale'] },
];

export default function Layout({ activePage, onNavigate, children }) {
  const { user, organization, logout } = useAuth();
  const { dark, toggleTheme } = useTheme();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const [offlineCount, setOfflineCount] = useState(getOfflineBills().length);
  const [syncing, setSyncing] = useState(false);

  const tier = organization?.shopTier || 'small';
  const visibleNav = NAV_ITEMS.filter((item) => item.tiers.includes(tier));

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    const onQueue = () => setOfflineCount(getOfflineBills().length);

    window.addEventListener('keydown', onKey);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('agrishield:offline-updated', onQueue);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('agrishield:offline-updated', onQueue);
    };
  }, []);

  const syncOfflineQueue = async () => {
    const queue = getOfflineBills();
    if (!queue.length) return;
    setSyncing(true);
    try {
      const res = await api('/sales/sync-offline', { method: 'POST', body: { bills: queue } });
      clearOfflineBills();
      setOfflineCount(0);
      alert(`Synced ${res.syncedCount} offline bill(s) to server.`);
    } catch (err) {
      alert(`Sync failed: ${err.message}`);
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/50 backdrop-blur-xs lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform dark:border-slate-800 dark:bg-slate-900 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-4 dark:border-slate-800">
          <OwnerLogo
            ownerName={organization?.ownerName || user?.name}
            ownerPicture={organization?.ownerPicture || user?.avatarUrl}
            shopName={organization?.name}
            tier={tier}
          />
          <button onClick={() => setSidebarOpen(false)} className="rounded-lg p-1 text-slate-400 lg:hidden">
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  onNavigate(item.id);
                  setSidebarOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  active
                    ? 'bg-emerald-50 text-emerald-700 shadow-sm ring-1 ring-emerald-200/70 dark:bg-emerald-900/40 dark:text-emerald-300 dark:ring-emerald-700/50'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`} />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-3 dark:border-slate-800">
          <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/70">
            <div className="flex min-w-0 items-center gap-2">
              <OwnerAvatar name={user?.name} picture={user?.avatarUrl} size="sm" />
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">{user?.name}</div>
                <div className="text-[10px] capitalize text-slate-500 dark:text-slate-400">
                  {user?.role} {user?.authProvider && user.authProvider !== 'local' ? `• ${user.authProvider}` : ''}
                </div>
              </div>
            </div>
            <button
              onClick={logout}
              title="Sign out"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90">
          <div className="flex items-center gap-3">
            <button onClick={() => setSidebarOpen(true)} className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden">
              <Menu className="h-5 w-5" />
            </button>
            <button
              onClick={() => setSearchOpen(true)}
              className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500 transition hover:border-emerald-400 hover:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 sm:w-80"
            >
              <Search className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <span className="truncate">Search anywhere...</span>
              <kbd className="ml-auto hidden rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700 sm:inline">
                Ctrl+K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {offlineCount > 0 && (
              <button
                onClick={syncOfflineQueue}
                disabled={syncing}
                className="flex items-center gap-1.5 rounded-lg bg-amber-100 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-200"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                Sync {offlineCount} offline
              </button>
            )}
            <span
              className={`hidden items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium sm:inline-flex ${
                online
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
              }`}
            >
              {online ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              {online ? 'Online' : 'Offline Mode'}
            </span>
            <button
              onClick={toggleTheme}
              title={dark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 transition hover:border-emerald-400 dark:border-slate-700 dark:bg-slate-800 dark:text-amber-300"
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              onClick={() => setChatOpen((v) => !v)}
              className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-3 py-2 text-xs font-semibold text-white shadow-sm hover:from-emerald-700 hover:to-teal-700"
            >
              <Bot className="h-4 w-4" />
              <span className="hidden sm:inline">AI Chatbot</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 md:p-6">{children}</main>
      </div>

      <GlobalSearch open={searchOpen} onClose={() => setSearchOpen(false)} onNavigate={onNavigate} />
      <ChatbotWidget open={chatOpen} onClose={() => setChatOpen(false)} />

      {!chatOpen && (
        <button
          onClick={() => setChatOpen(true)}
          className="fixed bottom-5 right-5 z-30 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg hover:bg-emerald-700 sm:hidden"
        >
          <Bot className="h-6 w-6" />
        </button>
      )}
    </div>
  );
}
