import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { authClient } from '../lib/auth-client';
import { apiFetch } from '../lib/api';
import { useSiteConfig } from '../lib/site-config';
import {
  IconAlert,
  IconBook,
  IconCards,
  IconChart,
  IconClose,
  IconGrid,
  IconMenu,
  IconShare,
  IconShield,
  IconTag,
  IconTimer,
} from './Icons';

export interface MePayload {
  user: {
    id: string;
    name: string;
    email: string;
    emailVerified: boolean;
    role: string;
    streakCount: number;
    lastActiveDate: string | null;
  } | null;
  access: {
    hasMembership: boolean;
    hasAllTryouts: boolean;
    remainingTryoutQuota: number;
    membershipExpiresAt: number | null;
  } | null;
}

interface NavGroup {
  label: string;
  items: Array<{
    to: string;
    label: string;
    icon: React.ReactNode;
    adminOnly?: boolean;
  }>;
}

export function AppShell({
  me,
  onRefreshMe,
  children,
}: {
  me: MePayload | null;
  onRefreshMe: () => Promise<void>;
  children: React.ReactNode;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const { config } = useSiteConfig();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [sendingVerify, setSendingVerify] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState('');
  const [verifyErr, setVerifyErr] = useState('');

  const handleResendVerification = async () => {
    setSendingVerify(true);
    setVerifyMsg('');
    setVerifyErr('');
    try {
      const res = await apiFetch<{ message: string }>('/api/verify-email/resend', {
        method: 'POST',
      });
      setVerifyMsg(res.message);
    } catch (err) {
      setVerifyErr(err instanceof Error ? err.message : 'Gagal mengirim email verifikasi.');
    } finally {
      setSendingVerify(false);
    }
  };

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  const groups: NavGroup[] = [
    {
      label: 'Program',
      items: [
        { to: '/hub', label: 'BelajarYuk Hub', icon: <IconGrid /> },
      ],
    },
    {
      label: 'CPNS SKD 2026',
      items: [
        { to: '/cpns', label: 'Track Progress', icon: <IconChart /> },
        { to: '/cpns/tryout', label: 'Tryout CAT BKN', icon: <IconTimer /> },
        { to: '/cpns/materi', label: 'Belajar Materi', icon: <IconBook /> },
        { to: '/cpns/flashcard', label: 'Flashcard SRS', icon: <IconCards /> },
        { to: '/cpns/mistakes', label: 'Mistake Bank', icon: <IconAlert /> },
      ],
    },
    {
      label: 'Paket & Akun',
      items: [
        { to: '/pricing', label: 'Paket & Harga', icon: <IconTag /> },
        { to: '/affiliate', label: 'Program Affiliate', icon: <IconShare /> },
        ...(me?.user?.role === 'admin' || me?.user?.role === 'super_admin'
          ? [
              {
                to: '/admin',
                label: me.user.role === 'super_admin' ? 'Super Admin' : 'Admin Console',
                icon: <IconShield />,
                adminOnly: true,
              },
            ]
          : []),
      ],
    },
  ];

  const handleSignOut = async () => {
    await authClient.signOut();
    await onRefreshMe();
    navigate('/');
  };

  const renderNavLinks = (isCollapsed: boolean) => (
    <nav aria-label="Navigasi utama" className="space-y-5">
      {groups.map((group) => (
        <div key={group.label}>
          {!isCollapsed && (
            <p className="px-3 mb-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#625f5c]">
              {group.label}
            </p>
          )}
          <ul className="space-y-1">
            {group.items.map((item) => {
              const active =
                item.to === '/cpns'
                  ? location.pathname === '/cpns'
                  : location.pathname === item.to || location.pathname.startsWith(`${item.to}/`);

              return (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    aria-current={active ? 'page' : undefined}
                    title={isCollapsed ? item.label : undefined}
                    className={`flex items-center gap-3 min-h-[44px] rounded-[10px] px-3 text-[14px] transition-colors ${
                      active
                        ? 'bg-[#fff6f0] text-[#25221e] font-semibold border border-[#f5d5c6]'
                        : 'text-[#4a4743] hover:bg-[#f9f7f6] hover:text-[#25221e] border border-transparent'
                    }`}
                  >
                    <span className={active ? 'text-[#d63826]' : 'text-[#625f5c]'}>{item.icon}</span>
                    {!isCollapsed && <span className="truncate">{item.label}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="min-h-dvh flex flex-col bg-[#fefdfc]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 btn-dark"
      >
        Langsung ke konten utama
      </a>

      {/* Global Announcement Banner (controlled by Super Admin) */}
      {config.announcement_enabled === 'true' && config.announcement_text.trim() && (
        <div className="bg-[#25221e] text-white text-xs sm:text-sm py-2 px-4 text-center">
          <span className="font-medium">{config.announcement_text}</span>
          {config.announcement_link.trim() && (
            <Link to={config.announcement_link.trim()} className="ml-2 underline font-semibold text-[#ffd4c2]">
              Selengkapnya
            </Link>
          )}
        </div>
      )}

      {/* Top Navbar */}
      <header className="sticky top-0 z-30 h-16 border-b border-[#e4e4e4] bg-[#fefdfc]/95 backdrop-blur-sm">
        <div className="h-full px-4 lg:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden inline-flex items-center gap-1.5 min-h-[44px] px-2.5 rounded-lg border border-[#e4e4e4] bg-white text-sm font-medium text-[#25221e]"
            >
              <IconMenu className="w-5 h-5" />
              <span>Menu</span>
            </button>
            <Link to={me?.user ? '/hub' : '/'} className="flex items-center">
              <img
                src="/logo.png"
                alt="BelajarYuk"
                width={151}
                height={36}
                className="h-8 sm:h-9 w-auto object-contain"
              />
            </Link>
          </div>

          <div className="flex items-center gap-2.5">
            {me?.user && (
              <div className="hidden sm:inline-flex items-center gap-2 rounded-full border border-[#e4e4e4] bg-[#fff6f0] px-3 py-1.5 text-xs font-semibold text-[#9a3412]">
                <span>Streak</span>
                <span className="font-mono-num text-[#d63826]">{me.user.streakCount} hari</span>
              </div>
            )}

            {me?.user ? (
              <div className="flex items-center gap-2">
                {(me.user.role === 'super_admin' || me.user.role === 'admin') && (
                  <span className="hidden sm:inline-flex items-center rounded-full border border-[#f2d0be] bg-[#fff6f0] px-2.5 py-0.5 text-[11px] font-semibold text-[#9a3412]">
                    {me.user.role === 'super_admin' ? 'Super Admin' : 'Admin'}
                  </span>
                )}
                <span className="hidden md:inline text-sm text-[#4a4743] max-w-[160px] truncate">
                  {me.user.name}
                </span>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="btn-secondary text-sm px-3 py-1.5 min-h-[40px]"
                >
                  Keluar
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link to="/auth" className="btn-secondary text-sm px-3.5 min-h-[40px]">
                  Masuk
                </Link>
                <Link to="/auth?mode=register" className="btn-primary text-sm px-3.5 min-h-[40px]">
                  Daftar Akun
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="flex flex-1 min-w-0">
        {/* Desktop Collapsible Sidebar */}
        <aside
          className={`hidden lg:flex flex-col shrink-0 border-r border-[#e4e4e4] bg-[#fefdfc] transition-[width] duration-150 ${
            collapsed ? 'w-[76px]' : 'w-[244px]'
          }`}
        >
          <div className="p-3 flex-1 overflow-y-auto">{renderNavLinks(collapsed)}</div>
          <div className="p-3 border-t border-[#e4e4e4]">
            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              aria-expanded={!collapsed}
              className="w-full min-h-[40px] rounded-lg border border-[#e4e4e4] bg-white px-3 text-xs font-medium text-[#4a4743] hover:bg-[#f9f7f6]"
            >
              {collapsed ? 'Buka' : 'Perkecil Sidebar'}
            </button>
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex" role="dialog" aria-modal="true" aria-label="Menu navigasi">
            <div className="fixed inset-0 bg-black/35" onClick={() => setMobileOpen(false)} />
            <div className="relative z-10 w-[280px] max-w-[85vw] bg-[#fefdfc] h-full border-r border-[#e4e4e4] flex flex-col">
              <div className="h-16 px-4 flex items-center justify-between border-b border-[#e4e4e4]">
                <span className="font-bold text-base text-[#25221e]">Navigasi BelajarYuk</span>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Tutup menu"
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg hover:bg-[#f9f7f6]"
                >
                  <IconClose />
                </button>
              </div>
              <div className="p-4 flex-1 overflow-y-auto">{renderNavLinks(false)}</div>
            </div>
          </div>
        )}

        {/* Main Content */}
        <main id="main-content" className="flex-1 min-w-0">
          <div className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 lg:px-8">
            {me?.user && !me.user.emailVerified && (
              <div
                className="mb-6 rounded-xl border border-[#f2d0be] bg-[#fff6f0] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                role="status"
              >
                <div className="text-sm text-[#7c2d12]">
                  <p className="font-semibold text-[#9a3412]">
                    Akun belum terverifikasi ({me.user.email})
                  </p>
                  <p className="text-xs mt-0.5 text-[#7c2d12]">
                    Kamu tetap bisa memakai BelajarYuk. Verifikasi emailmu lewat tautan yang kami kirim ke inbox.
                  </p>
                  {verifyMsg && (
                    <p className="text-xs font-semibold text-[#0f766e] mt-1.5">{verifyMsg}</p>
                  )}
                  {verifyErr && (
                    <p className="text-xs font-semibold text-[#b91c1c] mt-1.5">{verifyErr}</p>
                  )}
                </div>
                <button
                  type="button"
                  disabled={sendingVerify}
                  onClick={handleResendVerification}
                  className="btn-secondary text-xs min-h-[38px] shrink-0"
                >
                  {sendingVerify ? 'Mengirim...' : 'Kirim Email Verifikasi'}
                </button>
              </div>
            )}
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
