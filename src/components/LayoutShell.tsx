import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Bell,
  BookMarked,
  BookOpen,
  CheckCheck,
  Code2,
  FileEdit,
  FileText,
  Globe,
  HardDrive,
  Image,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  Moon,
  PanelLeftClose,
  Search,
  Settings,
  Shield,
  SlidersHorizontal,
  Sun,
  Table2,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { clearBrowserCaches } from '../lib/cacheManager';
import type { RoutePath } from '../types/editorial';
import { AuthGateCard } from './AuthGateCard';

interface NavGroup {
  label: string;
  items: {
    path: RoutePath;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Dashboards',
    items: [
      { path: '/dashboard', label: 'Overview', icon: LayoutDashboard },
      { path: '/dashboard/analytics', label: 'Analytics', icon: BarChart3 },
    ],
  },
  {
    label: 'Newsroom Apps',
    items: [
      { path: '/apps/chat', label: 'Chat', icon: MessageSquare },
      { path: '/apps/mail', label: 'Mail', icon: Mail },
      { path: '/apps/editor', label: 'Editor', icon: FileEdit },
      { path: '/apps/pages', label: 'Pages', icon: FileText },
      { path: '/apps/tables', label: 'Table Builder', icon: Table2 },
      { path: '/apps/ads', label: 'AdSense & Ads', icon: Code2 },
    ],
  },
  {
    label: 'Management',
    items: [
      { path: '/users', label: 'Users', icon: Users },
      { path: '/roles', label: 'Roles', icon: Shield },
    ],
  },
  {
    label: 'Account',
    items: [
      { path: '/profile', label: 'Profile', icon: User },
      { path: '/profile/gallery', label: 'Gallery', icon: Image },
    ],
  },
  {
    label: 'Settings',
    items: [
      { path: '/settings/profile', label: 'Profile Settings', icon: Settings },
      { path: '/settings/password', label: 'Password', icon: KeyRound },
      { path: '/settings/header', label: 'Header SEO', icon: Globe },
      { path: '/settings/general', label: 'Identitas & Menu', icon: SlidersHorizontal },
      { path: '/settings/cache', label: 'Cache & Kompresi', icon: HardDrive },
    ],
  },
  {
    label: 'Developer',
    items: [
      { path: '/guide', label: 'Panduan & SQL', icon: BookMarked },
      { path: '/docs', label: 'API Docs', icon: BookOpen },
    ],
  },
];

const ROUTE_BREADCRUMBS: Record<RoutePath, string> = {
  '/dashboard': 'Dashboard',
  '/dashboard/analytics': 'Dashboard / Analytics',
  '/apps/chat': 'Apps / Chat',
  '/apps/mail': 'Apps / Mail',
  '/apps/editor': 'Apps / Editor',
  '/apps/pages': 'Apps / Pages Statis',
  '/apps/tables': 'Apps / Table Builder',
  '/apps/ads': 'Apps / AdSense & Display Ads',
  '/users': 'Management / Users',
  '/roles': 'Management / Roles',
  '/profile': 'Account / Profile',
  '/profile/gallery': 'Account / Gallery',
  '/settings/profile': 'Settings / Profile',
  '/settings/password': 'Settings / Password',
  '/settings/header': 'Settings / Header SEO & Tracking',
  '/settings/general': 'Settings / Identitas, Menu & Kontak',
  '/settings/cache': 'Settings / Cache & Kompresi Media',
  '/guide': 'Developer / Laman Panduan & Seed SQL',
  '/docs': 'Developer / Swagger API Docs',
};

interface LayoutShellProps {
  currentRoute: RoutePath;
  onNavigate: (path: RoutePath) => void;
  darkMode: boolean;
  onToggleDark: () => void;
  children: React.ReactNode;
}

export function LayoutShell({
  currentRoute,
  onNavigate,
  darkMode,
  onToggleDark,
  children,
}: LayoutShellProps) {
  const {
    user,
    firebaseUser,
    wsConnected,
    notifications,
    unreadCount,
    siteProfile,
    authModalOpen,
    setAuthModalOpen,
    markNotificationRead,
    markAllNotificationsRead,
    resendVerificationEmail,
    reloadFirebaseAuthUser,
    logout,
    hasPermission,
    clearAllAppCache,
  } = useAuth();
  const [resendingEmail, setResendingEmail] = useState(false);
  const [verifyNotice, setVerifyNotice] = useState('');
  const [quickClearing, setQuickClearing] = useState(false);
  const [quickClearedDone, setQuickClearedDone] = useState(false);

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const handleQuickClearCache = async () => {
    if (quickClearing) return;
    setQuickClearing(true);
    try {
      if (user && hasPermission('settings:manage')) {
        await clearAllAppCache(['all']);
      } else {
        await clearBrowserCaches(['all']);
        handleSelectRoute('/settings/cache');
      }
      setQuickClearedDone(true);
      window.setTimeout(() => setQuickClearedDone(false), 2500);
    } catch {
      handleSelectRoute('/settings/cache');
    } finally {
      setQuickClearing(false);
    }
  };

  const filteredNavItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const all = NAV_GROUPS.flatMap((g) => g.items.map((item) => ({ ...item, group: g.label })));
    if (!q) return all;
    return all.filter(
      (i) => i.label.toLowerCase().includes(q) || i.path.toLowerCase().includes(q),
    );
  }, [searchQuery]);

  const handleSelectRoute = (path: RoutePath) => {
    onNavigate(path);
    setMobileMenuOpen(false);
    setSearchOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-[#F7F9FA] dark:bg-[#0B1416] text-slate-900 dark:text-slate-100">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar (Haze Evergreen Slate) */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-[252px] bg-[#112124] text-slate-200 border-r border-[#1D3236] flex flex-col transition-transform duration-200 shrink-0 ${
          sidebarCollapsed ? 'lg:w-[76px]' : 'lg:w-[252px]'
        } ${
          mobileMenuOpen
            ? 'translate-x-0 visible'
            : '-translate-x-full invisible lg:visible lg:translate-x-0'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-[#1D3236] shrink-0">
          <button
            type="button"
            onClick={() => handleSelectRoute('/dashboard')}
            className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 rounded-lg min-w-0"
          >
            {siteProfile?.branding.iconUrl ? (
              <img
                src={siteProfile.branding.iconUrl}
                alt={siteProfile.branding.mediaName || 'Haze'}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-lg object-cover border border-emerald-500/30 shrink-0"
              />
            ) : (
              <span className="w-8 h-8 rounded-lg bg-emerald-600 text-white font-display font-bold text-base flex items-center justify-center shrink-0">
                {(siteProfile?.branding.mediaName || 'H').slice(0, 1).toUpperCase()}
              </span>
            )}
            {!sidebarCollapsed && (
              <span className="font-display font-bold text-base tracking-tight text-white truncate">
                {siteProfile?.branding.mediaName || 'Haze'}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden p-1.5 text-slate-400 hover:text-white rounded-md"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Main navigation">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              {!sidebarCollapsed && (
                <p className="px-3 mb-1.5 text-[11px] font-medium text-slate-400 tracking-wide">
                  {group.label}
                </p>
              )}
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = currentRoute === item.path;
                  return (
                    <li key={item.path}>
                      <button
                        type="button"
                        onClick={() => handleSelectRoute(item.path)}
                        title={sidebarCollapsed ? item.label : undefined}
                        className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                          active
                            ? 'bg-[#193A36] text-emerald-300 border border-emerald-500/25'
                            : 'text-slate-300 hover:bg-[#182C30] hover:text-white border border-transparent'
                        }`}
                      >
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            active ? 'text-emerald-400' : 'text-slate-400'
                          }`}
                        />
                        {!sidebarCollapsed && <span>{item.label}</span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-[#1D3236]">
          <div className="flex items-center gap-2.5 px-2 py-1.5 text-xs text-slate-400">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                wsConnected ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
              aria-hidden="true"
            />
            {!sidebarCollapsed && (
              <span className="truncate">
                {wsConnected ? 'WebSocket Aktif' : 'Menghubungkan WS...'}
              </span>
            )}
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 dark:bg-[#111E21]/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 lg:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              aria-label="Toggle sidebar"
              className="hidden lg:inline-flex p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
            <nav aria-label="Breadcrumb" className="text-sm font-medium text-slate-700 dark:text-slate-200 truncate">
              {ROUTE_BREADCRUMBS[currentRoute]}
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search routes"
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <Search className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => handleSelectRoute('/guide')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <BookMarked className="w-3.5 h-3.5" />
              <span>Panduan</span>
            </button>

            <button
              type="button"
              onClick={() => handleSelectRoute('/docs')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Swagger Docs</span>
            </button>

            <button
              type="button"
              onClick={() => void handleQuickClearCache()}
              disabled={quickClearing}
              title="Bersihkan cache sistem & browser"
              className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <Trash2 className="w-3.5 h-3.5 text-emerald-600" />
              <span>
                {quickClearing ? 'Membersihkan...' : quickClearedDone ? 'Cache Bersih' : 'Clear Cache'}
              </span>
            </button>

            <button
              type="button"
              onClick={onToggleDark}
              aria-label="Toggle color mode"
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Live WebSocket Notifications Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Notifications"
                className="relative p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Notifikasi Real-Time
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {wsConnected ? 'Terhubung via WebSocket' : 'Menghubungkan ulang...'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void markAllNotificationsRead()}
                      className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 hover:text-emerald-700 whitespace-nowrap"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      <span>Tandai dibaca</span>
                    </button>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {notifications.length === 0 ? (
                      <p className="p-4 text-xs text-slate-500 text-center">
                        Belum ada notifikasi.
                      </p>
                    ) : (
                      notifications.slice(0, 10).map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => void markNotificationRead(n.id)}
                          className={`w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors ${
                            n.read ? 'opacity-70' : 'bg-emerald-50/40 dark:bg-emerald-950/20'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {n.title}
                            </span>
                            <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                              {new Date(n.createdAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 line-clamp-2">
                            {n.message}
                          </p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User Session Button */}
            {user ? (
              <div className="flex items-center gap-2 pl-2 border-l border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => handleSelectRoute('/profile')}
                  className="flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <span className="w-7 h-7 rounded-full bg-emerald-600 text-white text-xs font-semibold flex items-center justify-center shrink-0">
                    {user.name.slice(0, 2).toUpperCase()}
                  </span>
                  <span className="hidden md:block text-left">
                    <span className="block text-xs font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {user.name}
                    </span>
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {user.roleName}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => void logout()}
                  aria-label="Sign out"
                  title="Keluar sesi Firebase"
                  className="p-2 rounded-lg text-slate-500 hover:text-red-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0"
              >
                Masuk / Daftar
              </button>
            )}
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto">
          {firebaseUser && !firebaseUser.emailVerified && (
            <div className="mb-5 px-4 py-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-amber-900 dark:text-amber-200">
                <p className="font-semibold">
                  Verifikasi Email Diperlukan ({firebaseUser.email})
                </p>
                <p className="mt-0.5 text-amber-800 dark:text-amber-300">
                  {verifyNotice ||
                    'Aturan keamanan Firestore mensyaratkan email terverifikasi untuk menulis data redaksi. Buka tautan di kotak masuk Anda lalu muat ulang status.'}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={resendingEmail}
                  onClick={async () => {
                    setResendingEmail(true);
                    try {
                      await resendVerificationEmail();
                      setVerifyNotice('Email verifikasi ulang telah dikirim ke kotak masuk Anda.');
                    } catch (err) {
                      setVerifyNotice(err instanceof Error ? err.message : 'Gagal mengirim ulang email.');
                    } finally {
                      setResendingEmail(false);
                    }
                  }}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 text-amber-900 dark:text-amber-100 hover:bg-amber-100 whitespace-nowrap"
                >
                  {resendingEmail ? 'Mengirim...' : 'Kirim Ulang Verifikasi Email'}
                </button>
                <button
                  type="button"
                  onClick={() => void reloadFirebaseAuthUser()}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 whitespace-nowrap"
                >
                  Saya Sudah Verifikasi (Muat Ulang)
                </button>
              </div>
            </div>
          )}
          {children}
        </main>
      </div>

      {/* Quick Search / Command Modal */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-start justify-center pt-20 p-4"
          onClick={() => setSearchOpen(false)}
        >
          <div
            className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full overflow-hidden shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari modul (Users, Roles, Editor, Swagger)..."
                className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                aria-label="Close search"
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {filteredNavItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.path}
                    type="button"
                    onClick={() => handleSelectRoute(item.path)}
                    className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/60 text-left"
                  >
                    <span className="flex items-center gap-2.5 text-sm font-medium text-slate-800 dark:text-slate-200">
                      <Icon className="w-4 h-4 text-emerald-600" />
                      <span>{item.label}</span>
                    </span>
                    <span className="text-xs font-mono text-slate-400">{item.path}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Auth Modal */}
      {authModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setAuthModalOpen(false)}
        >
          <div className="relative w-full max-w-lg" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setAuthModalOpen(false)}
              aria-label="Close authentication modal"
              className="absolute top-3 right-3 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="w-4 h-4" />
            </button>
            <AuthGateCard onSuccess={() => setAuthModalOpen(false)} />
          </div>
        </div>
      )}
    </div>
  );
}
