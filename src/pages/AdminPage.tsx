import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiFetch } from '../lib/api';
import { formatDateTimeId, formatRupiah } from '../lib/format';
import type { MePayload } from '../components/AppShell';
import { EmptyState, ErrorState, LoadingState } from '../components/States';
import { SvgFrame } from '../components/SvgFrame';
import { AdminProgramsTab } from '../components/admin/AdminProgramsTab';
import { AdminQrisTab } from '../components/admin/AdminQrisTab';
import { SuperAdminSiteCmsTab } from '../components/admin/SuperAdminSiteCmsTab';

type AdminTab = 'overview' | 'orders' | 'qris' | 'pricing' | 'programs' | 'packages' | 'content' | 'affiliates' | 'users' | 'site';
type OrderFilter = 'all' | 'pending_verification' | 'pending_payment' | 'paid' | 'rejected';

interface QcPreview {
  valid: boolean;
  issues: Array<{ rule: string; severity: 'error' | 'warning'; message: string }>;
  summary: {
    packageNumber: number;
    title: string;
    tier: string;
    totalQuestions: number;
    counts: { TWK: number; TIU: number; TKP: number };
    figuralCount: number;
    svgPreviews: Array<{
      number: number;
      subTopic: string;
      questionSvg: string | null;
      optionSvgs: Array<{ key: string; svg: string }>;
    }>;
  } | null;
}

interface RecentOrder {
  id: string;
  orderCode: string;
  userName: string;
  userEmail: string;
  productName: string;
  finalAmount: number;
  status: string;
  createdAt: number;
}

interface OverviewPayload {
  metrics: Record<string, number>;
  waitlistByProgram: Array<{ programId: string; title: string; count: number }>;
  recentOrders: RecentOrder[];
}

interface ProductItem {
  id: string;
  slug: string;
  name: string;
  description: string;
  type: string;
  price: number;
  originalPrice: number | null;
  packageQuota: number;
  durationDays: number;
  isActive: boolean;
}

interface UserItem {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  role: string;
  streakCount: number;
  createdAt: string | number;
}

const ORDER_STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  pending_payment: { label: 'Belum Bayar', cls: 'bg-[#fdf0e4] text-[#9a3412] border-[#f5d5c6]' },
  pending_verification: { label: 'Menunggu ACC', cls: 'bg-[#eff6ff] text-[#0f66ae] border-[#bfdbfe]' },
  paid: { label: 'Lunas', cls: 'bg-[#ebf5f0] text-[#0f766e] border-[#cde7dc]' },
  rejected: { label: 'Ditolak', cls: 'bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]' },
};

const ROLE_BADGE: Record<string, { label: string; cls: string }> = {
  super_admin: { label: 'Super Admin', cls: 'bg-[#25221e] text-white border-[#25221e]' },
  admin: { label: 'Admin', cls: 'bg-[#fff6f0] text-[#9a3412] border-[#f2d0be]' },
  user: { label: 'Peserta', cls: 'bg-[#f9f7f6] text-[#4a4743] border-[#e4e4e4]' },
};

export function AdminPage({ me }: { me: MePayload | null }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const isSuperAdmin = me?.user?.role === 'super_admin';
  const isAdmin = me?.user?.role === 'admin' || isSuperAdmin;

  const initialTabParam = searchParams.get('tab') as AdminTab | null;
  const validTabs: AdminTab[] = ['overview', 'orders', 'qris', 'pricing', 'programs', 'packages', 'content', 'affiliates', 'users', 'site'];
  const [tab, setTab] = useState<AdminTab>(
    initialTabParam && validTabs.includes(initialTabParam) ? initialTabParam : 'overview'
  );
  const [cmsSection, setCmsSection] = useState<'banner' | 'landing' | 'pages' | 'coupons' | 'qris'>('banner');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  // Overview
  const [overview, setOverview] = useState<OverviewPayload | null>(null);
  const [testEmailTo, setTestEmailTo] = useState('');
  const [testEmailBusy, setTestEmailBusy] = useState(false);
  const [testEmailResult, setTestEmailResult] = useState<{ ok: boolean; text: string } | null>(null);

  // Orders
  const [orders, setOrders] = useState<Array<Record<string, any>>>([]);
  const [orderFilter, setOrderFilter] = useState<OrderFilter>('all');
  const [orderBusyId, setOrderBusyId] = useState<string | null>(null);

  // Pricing (Products)
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [priceDrafts, setPriceDrafts] = useState<
    Record<string, { price: string; originalPrice: string; name: string; description: string }>
  >({});
  const [savingProductId, setSavingProductId] = useState<string | null>(null);

  // Packages (Bank Soal)
  const [packages, setPackages] = useState<Array<Record<string, any>>>([]);
  const [pkgPayload, setPkgPayload] = useState<unknown>(null);
  const [pkgQc, setPkgQc] = useState<QcPreview | null>(null);
  const [pkgImportMsg, setPkgImportMsg] = useState('');
  const [pkgBusy, setPkgBusy] = useState(false);

  // Content (Materials & Flashcards)
  const [materials, setMaterials] = useState<Array<Record<string, any>>>([]);
  const [decks, setDecks] = useState<Array<Record<string, any>>>([]);
  const [contentMsg, setContentMsg] = useState('');

  // Affiliates & Withdrawals
  const [affiliates, setAffiliates] = useState<Array<Record<string, any>>>([]);
  const [withdrawals, setWithdrawals] = useState<Array<Record<string, any>>>([]);

  // Users & Admins
  const [users, setUsers] = useState<UserItem[]>([]);
  const [userQuery, setUserQuery] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | 'user' | 'admin'>('all');
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [creatingAdmin, setCreatingAdmin] = useState(false);
  const [userBusyId, setUserBusyId] = useState<string | null>(null);

  const showToast = (kind: 'success' | 'error', text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  };

  const loadTab = async (targetTab: AdminTab) => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    if (targetTab === 'programs' || targetTab === 'qris' || targetTab === 'site') {
      setLoading(false);
      setError('');
      return;
    }
    setLoading(true);
    setError('');
    try {
      if (targetTab === 'overview') {
        const res = await apiFetch<OverviewPayload>('/api/admin/overview');
        setOverview(res);
      } else if (targetTab === 'orders') {
        const res = await apiFetch<{ orders: Array<Record<string, any>> }>('/api/admin/orders');
        setOrders(res.orders);
      } else if (targetTab === 'pricing') {
        const res = await apiFetch<{ products: ProductItem[] }>('/api/admin/settings');
        setProducts(res.products);
        const drafts: Record<string, { price: string; originalPrice: string; name: string; description: string }> = {};
        for (const p of res.products) {
          drafts[p.id] = {
            name: p.name,
            description: p.description || '',
            price: String(p.price),
            originalPrice: p.originalPrice ? String(p.originalPrice) : '',
          };
        }
        setPriceDrafts(drafts);
      } else if (targetTab === 'packages') {
        const res = await apiFetch<{ packages: Array<Record<string, any>> }>('/api/admin/packages');
        setPackages(res.packages);
      } else if (targetTab === 'content') {
        const [mRes, fRes] = await Promise.all([
          apiFetch<{ materials: Array<Record<string, any>> }>('/api/admin/materials'),
          apiFetch<{ decks: Array<Record<string, any>> }>('/api/admin/flashcards'),
        ]);
        setMaterials(mRes.materials);
        setDecks(fRes.decks);
      } else if (targetTab === 'affiliates') {
        const res = await apiFetch<{
          affiliates: Array<Record<string, any>>;
          withdrawals: Array<Record<string, any>>;
        }>('/api/admin/affiliates');
        setAffiliates(res.affiliates);
        setWithdrawals(res.withdrawals);
      } else if (targetTab === 'users') {
        const res = await apiFetch<{ users: UserItem[] }>('/api/admin/settings');
        setUsers(res.users);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data Console.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTab(tab);
  }, [tab, me?.user?.id, me?.user?.role]);

  if (!isAdmin) {
    return (
      <EmptyState
        title="Halaman Khusus Admin BelajarYuk"
        description="Masuk menggunakan akun Admin atau Super Admin untuk mengelola verifikasi order, harga paket, konten belajar, dan pengguna."
        action={<Link to="/hub" className="btn-secondary">Kembali ke Hub</Link>}
      />
    );
  }

  // Approve order handler (reused in Overview & Orders tab)
  const handleApproveOrder = async (orderId: string, refreshTab: AdminTab) => {
    setOrderBusyId(orderId);
    try {
      await apiFetch(`/api/admin/orders/${orderId}/approve`, { method: 'POST' });
      showToast('success', 'Order berhasil disetujui dan akses paket langsung aktif.');
      await loadTab(refreshTab);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Gagal menyetujui order.');
    } finally {
      setOrderBusyId(null);
    }
  };

  const handleRejectOrder = async (orderId: string) => {
    const reason = window.prompt('Alasan penolakan order:', 'Nominal transfer tidak sesuai kode unik.') || '';
    if (!reason.trim()) return;
    setOrderBusyId(orderId);
    try {
      await apiFetch(`/api/admin/orders/${orderId}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason: reason.trim() }),
      });
      showToast('success', 'Order ditandai ditolak.');
      await loadTab('orders');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Gagal menolak order.');
    } finally {
      setOrderBusyId(null);
    }
  };

  // Test Brevo Email
  const handleTestEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setTestEmailBusy(true);
    setTestEmailResult(null);
    try {
      const res = await apiFetch<{ ok: boolean; to?: string; from?: string; messageId?: string; error?: string }>(
        '/api/admin/test-email',
        {
          method: 'POST',
          body: JSON.stringify({ toEmail: testEmailTo.trim() || undefined }),
        }
      );
      setTestEmailResult({
        ok: true,
        text: `Terkirim ke ${res.to} dari ${res.from}${res.messageId ? ` (ID: ${res.messageId})` : ''}. Cek Inbox atau folder Spam.`,
      });
    } catch (err) {
      setTestEmailResult({
        ok: false,
        text: err instanceof Error ? err.message : 'Gagal mengirim email uji.',
      });
    } finally {
      setTestEmailBusy(false);
    }
  };

  // Save product price
  const handleSaveProduct = async (product: ProductItem) => {
    const draft = priceDrafts[product.id];
    if (!draft) return;
    const parsedPrice = Number(draft.price);
    const parsedOriginal = draft.originalPrice.trim() ? Number(draft.originalPrice) : null;
    if (Number.isNaN(parsedPrice) || parsedPrice < 0) {
      showToast('error', 'Harga paket harus berupa angka yang valid.');
      return;
    }
    if (parsedOriginal !== null && (Number.isNaN(parsedOriginal) || parsedOriginal < 0)) {
      showToast('error', 'Harga coret harus berupa angka yang valid atau dikosongkan.');
      return;
    }
    setSavingProductId(product.id);
    try {
      await apiFetch(`/api/admin/products/${product.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: draft.name.trim() || product.name,
          description: draft.description.trim(),
          price: parsedPrice,
          originalPrice: parsedOriginal,
        }),
      });
      showToast('success', `Harga paket "${draft.name.trim() || product.name}" berhasil diperbarui.`);
      await loadTab('pricing');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Gagal memperbarui harga paket.');
    } finally {
      setSavingProductId(null);
    }
  };

  const handleToggleProductActive = async (product: ProductItem) => {
    setSavingProductId(product.id);
    try {
      await apiFetch(`/api/admin/products/${product.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !product.isActive }),
      });
      showToast('success', `Status paket "${product.name}" diperbarui.`);
      await loadTab('pricing');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Gagal mengubah status paket.');
    } finally {
      setSavingProductId(null);
    }
  };

  // Package JSON Upload + Auto-QC
  const handlePackageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPkgImportMsg('');
    setPkgQc(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      setPkgPayload(parsed);
      const qc = await apiFetch<QcPreview>('/api/admin/packages/validate', {
        method: 'POST',
        body: JSON.stringify(parsed),
      });
      setPkgQc(qc);
    } catch (err) {
      setPkgImportMsg(err instanceof Error ? `File JSON tidak valid: ${err.message}` : 'Gagal membaca file JSON.');
    }
  };

  const handleImportPackage = async () => {
    if (!pkgPayload) return;
    setPkgBusy(true);
    setPkgImportMsg('');
    try {
      const res = await apiFetch<{ importedQuestions: number }>('/api/admin/packages/import', {
        method: 'POST',
        body: JSON.stringify({ payload: pkgPayload, status: 'published' }),
      });
      setPkgImportMsg(`Berhasil mengimpor ${res.importedQuestions} soal ke Cloudflare D1.`);
      setPkgPayload(null);
      setPkgQc(null);
      await loadTab('packages');
    } catch (err) {
      setPkgImportMsg(err instanceof Error ? err.message : 'Gagal mengimpor paket.');
    } finally {
      setPkgBusy(false);
    }
  };

  // Materials / Flashcards JSON Upload
  const handleContentJsonUpload = async (kind: 'materials' | 'flashcards', e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setContentMsg('');
    try {
      const parsed = JSON.parse(await file.text());
      const res = await apiFetch<{ importedCount?: number; importedDecks?: number; importedCards?: number }>(
        `/api/admin/${kind}/import`,
        {
          method: 'POST',
          body: JSON.stringify(parsed),
        }
      );
      if (kind === 'materials') {
        setContentMsg(`Berhasil mengimpor ${res.importedCount} modul Belajar Materi ke D1.`);
      } else {
        setContentMsg(`Berhasil mengimpor ${res.importedDecks} deck (${res.importedCards} kartu Flashcard) ke D1.`);
      }
      await loadTab('content');
    } catch (err) {
      setContentMsg(err instanceof Error ? err.message : 'Gagal mengimpor JSON.');
    }
  };

  // Super Admin: Create new admin
  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingAdmin(true);
    try {
      await apiFetch('/api/admin/admins', {
        method: 'POST',
        body: JSON.stringify({
          name: newAdminName.trim(),
          email: newAdminEmail.trim(),
          password: newAdminPassword,
        }),
      });
      setNewAdminName('');
      setNewAdminEmail('');
      setNewAdminPassword('');
      showToast('success', 'Akun Admin baru berhasil dibuat dan langsung terverifikasi.');
      await loadTab('users');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Gagal membuat akun admin.');
    } finally {
      setCreatingAdmin(false);
    }
  };

  // Super Admin: Promote / Demote role
  const handleChangeRole = async (target: UserItem, nextRole: 'user' | 'admin') => {
    setUserBusyId(target.id);
    try {
      await apiFetch(`/api/admin/users/${target.id}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role: nextRole }),
      });
      showToast(
        'success',
        nextRole === 'admin'
          ? `${target.name} kini menjadi Admin.`
          : `Akses Admin untuk ${target.name} telah dicabut.`
      );
      await loadTab('users');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Gagal mengubah peran pengguna.');
    } finally {
      setUserBusyId(null);
    }
  };

  // Admin & Super Admin: Delete user
  const handleDeleteUser = async (target: UserItem) => {
    const confirmed = window.confirm(
      `Hapus akun "${target.name}" (${target.email}) secara permanen? Semua riwayat tryout, progres, dan pesanan akun ini akan ikut terhapus.`
    );
    if (!confirmed) return;
    setUserBusyId(target.id);
    try {
      await apiFetch(`/api/admin/users/${target.id}`, { method: 'DELETE' });
      showToast('success', `Akun ${target.email} berhasil dihapus.`);
      await loadTab('users');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Gagal menghapus pengguna.');
    } finally {
      setUserBusyId(null);
    }
  };

  // Grant package access
  const handleGrantAccess = async (target: UserItem, type: 'membership' | 'all_tryouts') => {
    setUserBusyId(target.id);
    try {
      await apiFetch(`/api/admin/users/${target.id}/grant`, {
        method: 'POST',
        body: JSON.stringify({ type, days: 90 }),
      });
      showToast(
        'success',
        type === 'all_tryouts'
          ? `Akses Semua 35 Tryout diberikan ke ${target.name}.`
          : `Membership 90 hari diberikan ke ${target.name}.`
      );
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Gagal memberikan akses.');
    } finally {
      setUserBusyId(null);
    }
  };

  const tabs: Array<{ key: AdminTab; label: string; badge?: number }> = [
    { key: 'overview', label: 'Overview' },
    { key: 'orders', label: 'Verifikasi Order', badge: overview?.metrics.pendingVerificationCount || 0 },
    { key: 'qris', label: 'QRIS Dinamis' },
    { key: 'pricing', label: 'Harga Paket' },
    { key: 'programs', label: 'Program Hub' },
    { key: 'packages', label: 'Bank Soal' },
    { key: 'content', label: 'Materi & Flashcard' },
    { key: 'affiliates', label: 'Affiliate' },
    { key: 'users', label: isSuperAdmin ? 'Pengguna & Admin' : 'Pengguna' },
    ...(isSuperAdmin ? [{ key: 'site' as AdminTab, label: 'Kontrol Situs' }] : []),
  ];

  const handleSwitchTab = (next: AdminTab) => {
    setTab(next);
    setSearchParams(next === 'overview' ? {} : { tab: next }, { replace: true });
  };

  const filteredOrders = orders.filter((o) => (orderFilter === 'all' ? true : o.status === orderFilter));

  const filteredUsers = users.filter((u) => {
    const matchRole =
      userRoleFilter === 'all'
        ? true
        : userRoleFilter === 'admin'
          ? u.role === 'admin' || u.role === 'super_admin'
          : u.role === 'user';
    if (!matchRole) return false;
    const q = userQuery.trim().toLowerCase();
    if (!q) return true;
    return u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
  });

  const maxWaitlist = Math.max(1, ...(overview?.waitlistByProgram.map((w) => w.count) || [1]));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-[26px] sm:text-[32px] font-bold text-[#25221e] leading-tight">
              {isSuperAdmin ? 'Super Admin Console' : 'Admin Console'}
            </h1>
            <span
              className={`rounded-full border px-3 py-0.5 text-xs font-semibold ${
                isSuperAdmin
                  ? 'bg-[#25221e] text-white border-[#25221e]'
                  : 'bg-[#fff6f0] text-[#9a3412] border-[#f2d0be]'
              }`}
            >
              {isSuperAdmin ? 'Super Admin' : 'Admin'}
            </span>
          </div>
          <p className="mt-1 text-sm text-[#4a4743]">
            {isSuperAdmin
              ? 'Kelola orderan, harga paket, bank soal, pengguna, serta tambah atau atur akun Admin.'
              : 'Kelola verifikasi orderan, harga paket, bank soal, konten belajar, dan pengguna.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadTab(tab)}
          className="btn-secondary text-xs min-h-[40px] self-start sm:self-auto cursor-pointer"
        >
          Muat Ulang Data
        </button>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-sm font-medium flex items-center justify-between gap-3 ${
            toast.kind === 'success'
              ? 'border-[#cde7dc] bg-[#ebf5f0] text-[#0f766e]'
              : 'border-[#fecaca] bg-[#fef2f2] text-[#b91c1c]'
          }`}
        >
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-xs font-semibold underline cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div
        className="flex flex-wrap gap-2 border-b border-[#e4e4e4] pb-3"
        role="tablist"
        aria-label="Menu Konsol Admin"
      >
        {tabs.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={tab === item.key}
            onClick={() => handleSwitchTab(item.key)}
            className={`inline-flex items-center gap-2 min-h-[42px] px-4 rounded-[10px] text-sm font-semibold border transition-colors cursor-pointer ${
              tab === item.key
                ? 'bg-[#25221e] text-white border-[#25221e]'
                : 'bg-white text-[#4a4743] border-[#e4e4e4] hover:bg-[#f9f7f6] hover:text-[#25221e]'
            }`}
          >
            <span>{item.label}</span>
            {typeof item.badge === 'number' && item.badge > 0 && (
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-mono-num font-bold ${
                  tab === item.key ? 'bg-[#d63826] text-white' : 'bg-[#fff6f0] text-[#d63826]'
                }`}
              >
                {item.badge}
              </span>
            )}
          </button>
        ))}
      </div>

      {loading && <LoadingState label="Memuat data Console..." />}
      {error && <ErrorState message={error} onRetry={() => loadTab(tab)} />}

      {/* TAB 1: INTERACTIVE OVERVIEW */}
      {!loading && !error && tab === 'overview' && overview && (
        <div className="space-y-6">
          {/* Interactive KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <button
              type="button"
              onClick={() => {
                setOrderFilter('paid');
                setTab('orders');
              }}
              className="card-surface p-5 bg-white text-left hover:border-[#0f766e] transition-colors cursor-pointer group"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-[#625f5c]">Total Omzet Lunas</p>
                <span className="text-xs font-semibold text-[#0f766e] group-hover:underline">Detail</span>
              </div>
              <p className="mt-2 font-mono-num text-2xl font-bold text-[#0f766e]">
                {formatRupiah(overview.metrics.totalRevenue || 0)}
              </p>
              <p className="mt-1 text-xs text-[#625f5c]">
                {overview.metrics.paidOrdersCount || 0} transaksi berhasil
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                setOrderFilter('pending_verification');
                setTab('orders');
              }}
              className={`card-surface p-5 text-left transition-colors cursor-pointer group ${
                (overview.metrics.pendingVerificationCount || 0) > 0
                  ? 'bg-[#fff6f0] border-[#f2d0be] hover:border-[#d63826]'
                  : 'bg-white hover:border-[#c9c7c5]'
              }`}
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-[#9a3412]">Menunggu Verifikasi</p>
                <span className="text-xs font-semibold text-[#d63826] group-hover:underline">Proses</span>
              </div>
              <p className="mt-2 font-mono-num text-2xl font-bold text-[#d63826]">
                {overview.metrics.pendingVerificationCount || 0}
              </p>
              <p className="mt-1 text-xs text-[#7c2d12]">
                {overview.metrics.pendingPaymentCount || 0} order belum bayar
              </p>
            </button>

            <button
              type="button"
              onClick={() => setTab('users')}
              className="card-surface p-5 bg-white text-left hover:border-[#25221e] transition-colors cursor-pointer group"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-[#625f5c]">Total Pengguna</p>
                <span className="text-xs font-semibold text-[#25221e] group-hover:underline">Kelola</span>
              </div>
              <p className="mt-2 font-mono-num text-2xl font-bold text-[#25221e]">
                {overview.metrics.totalUsers || 0}
              </p>
              <p className="mt-1 text-xs text-[#625f5c]">
                {overview.metrics.verifiedUsersCount || 0} terverifikasi · {overview.metrics.adminsCount || 0} admin
              </p>
            </button>

            <button
              type="button"
              onClick={() => setTab('affiliates')}
              className="card-surface p-5 bg-white text-left hover:border-[#25221e] transition-colors cursor-pointer group"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-[#625f5c]">Komisi Affiliate</p>
                <span className="text-xs font-semibold text-[#25221e] group-hover:underline">Cek</span>
              </div>
              <p className="mt-2 font-mono-num text-2xl font-bold text-[#25221e]">
                {formatRupiah(overview.metrics.affiliateOwed || 0)}
              </p>
              <p className="mt-1 text-xs text-[#625f5c]">
                {overview.metrics.pendingWithdrawalsCount || 0} withdraw menunggu
              </p>
            </button>
          </div>

          {/* Quick Actions + Recent Orders */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Recent Orders with 1-Click Approve */}
            <div className="lg:col-span-7 card-surface p-5 bg-white space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-[#25221e]">Pesanan Terbaru</h2>
                  <p className="text-xs text-[#625f5c]">Setujui pesanan langsung dari halaman ini.</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setOrderFilter('all');
                    setTab('orders');
                  }}
                  className="text-xs font-semibold text-[#d63826] hover:underline cursor-pointer"
                >
                  Lihat Semua
                </button>
              </div>

              {overview.recentOrders.length === 0 ? (
                <p className="text-sm text-[#625f5c] py-4">Belum ada pesanan masuk.</p>
              ) : (
                <div className="divide-y divide-[#f0efef]">
                  {overview.recentOrders.map((o) => {
                    const badge = ORDER_STATUS_BADGE[o.status] || ORDER_STATUS_BADGE.pending_payment;
                    return (
                      <div key={o.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono-num text-xs font-bold text-[#25221e]">{o.orderCode}</span>
                            <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badge.cls}`}>
                              {badge.label}
                            </span>
                          </div>
                          <p className="text-sm font-medium text-[#25221e] truncate mt-0.5">
                            {o.productName} · <span className="font-mono-num font-semibold">{formatRupiah(o.finalAmount)}</span>
                          </p>
                          <p className="text-xs text-[#625f5c] truncate">
                            {o.userName} ({o.userEmail}) · {formatDateTimeId(o.createdAt)}
                          </p>
                        </div>
                        {o.status !== 'paid' && (
                          <button
                            type="button"
                            disabled={orderBusyId === o.id}
                            onClick={() => handleApproveOrder(o.id, 'overview')}
                            className="btn-primary text-xs min-h-[38px] px-3.5 shrink-0 cursor-pointer"
                          >
                            {orderBusyId === o.id ? 'Memproses...' : 'ACC 1-Klik'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right Column: Content Inventory + Quick Shortcuts */}
            <div className="lg:col-span-5 space-y-5">
              <div className="card-surface p-5 bg-white space-y-3">
                <h2 className="text-base font-bold text-[#25221e]">Akses Cepat & Inventaris</h2>
                <div className="divide-y divide-[#f0efef]">
                  <button
                    type="button"
                    onClick={() => setTab('packages')}
                    className="w-full py-2.5 flex items-center justify-between text-sm hover:text-[#d63826] transition-colors cursor-pointer"
                  >
                    <span className="text-[#4a4743]">Paket Tryout SKD</span>
                    <strong className="font-mono-num text-[#25221e]">{overview.metrics.packagesCount} / 35 paket</strong>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('content')}
                    className="w-full py-2.5 flex items-center justify-between text-sm hover:text-[#d63826] transition-colors cursor-pointer"
                  >
                    <span className="text-[#4a4743]">Modul Belajar Materi</span>
                    <strong className="font-mono-num text-[#25221e]">{overview.metrics.materialsCount} modul</strong>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('content')}
                    className="w-full py-2.5 flex items-center justify-between text-sm hover:text-[#d63826] transition-colors cursor-pointer"
                  >
                    <span className="text-[#4a4743]">Deck Flashcard SRS</span>
                    <strong className="font-mono-num text-[#25221e]">{overview.metrics.decksCount} deck</strong>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('pricing')}
                    className="w-full py-2.5 flex items-center justify-between text-sm hover:text-[#d63826] transition-colors cursor-pointer"
                  >
                    <span className="text-[#4a4743]">Atur Harga Paket</span>
                    <strong className="text-xs text-[#d63826]">Edit Harga</strong>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSwitchTab('programs')}
                    className="w-full py-2.5 flex items-center justify-between text-sm hover:text-[#d63826] transition-colors cursor-pointer"
                  >
                    <span className="text-[#4a4743]">Edit Program Hub / Segera Hadir</span>
                    <strong className="text-xs text-[#0f66ae]">Kelola</strong>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSwitchTab('qris')}
                    className="w-full py-2.5 flex items-center justify-between text-sm hover:text-[#d63826] transition-colors cursor-pointer"
                  >
                    <span className="text-[#4a4743]">Ubah QRIS Dinamis & Webhook</span>
                    <strong className="text-xs text-[#0f766e]">Atur QRIS</strong>
                  </button>
                  {isSuperAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setCmsSection('banner');
                        handleSwitchTab('site');
                      }}
                      className="w-full py-2.5 flex items-center justify-between text-sm hover:text-[#d63826] transition-colors cursor-pointer"
                    >
                      <span className="text-[#4a4743]">Edit Tampilan & Teks Website</span>
                      <strong className="text-xs text-[#0f766e]">Kontrol Situs</strong>
                    </button>
                  )}
                </div>
              </div>

              {/* Waitlist Demand Bars */}
              <div className="card-surface p-5 bg-white space-y-3">
                <h2 className="text-base font-bold text-[#25221e]">Minat Program Berikutnya</h2>
                <div className="space-y-3">
                  {overview.waitlistByProgram.map((w) => (
                    <div key={w.programId} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium text-[#25221e]">{w.title}</span>
                        <span className="font-mono-num text-[#625f5c]">{w.count} peminat</span>
                      </div>
                      <div className="h-2 rounded-full bg-[#f3f2f1] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#d63826] transition-all"
                          style={{ width: `${Math.max(4, Math.round((w.count / maxWaitlist) * 100))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Brevo Email Verification Diagnostic */}
          <div className="card-surface p-5 bg-white">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-[#25221e]">Uji Kirim Email Verifikasi (Brevo)</h2>
                <p className="text-xs text-[#625f5c] mt-0.5">
                  Pastikan pengiriman email verifikasi ke pengguna berjalan lancar dan cek langsung bila ada error dari Brevo.
                </p>
              </div>
              <form onSubmit={handleTestEmail} className="flex flex-col sm:flex-row gap-2 w-full md:w-auto">
                <input
                  type="email"
                  value={testEmailTo}
                  onChange={(e) => setTestEmailTo(e.target.value)}
                  placeholder="Email tujuan (misal: emailmu@gmail.com)"
                  aria-label="Email tujuan uji verifikasi"
                  className="input-field text-sm min-w-[240px]"
                />
                <button
                  type="submit"
                  disabled={testEmailBusy}
                  className="btn-dark text-xs min-h-[42px] px-4 shrink-0 cursor-pointer"
                >
                  {testEmailBusy ? 'Mengirim...' : 'Kirim Email Uji'}
                </button>
              </form>
            </div>
            {testEmailResult && (
              <div
                role="status"
                className={`mt-3 rounded-lg border px-3.5 py-2.5 text-xs font-medium ${
                  testEmailResult.ok
                    ? 'border-[#cde7dc] bg-[#ebf5f0] text-[#0f766e]'
                    : 'border-[#fecaca] bg-[#fef2f2] text-[#b91c1c]'
                }`}
              >
                {testEmailResult.text}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: ORDERS VERIFICATION */}
      {!loading && !error && tab === 'orders' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['all', 'Semua'],
                ['pending_verification', 'Menunggu ACC'],
                ['pending_payment', 'Belum Bayar'],
                ['paid', 'Lunas'],
                ['rejected', 'Ditolak'],
              ] as Array<[OrderFilter, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setOrderFilter(key)}
                className={`min-h-[38px] px-3.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                  orderFilter === key
                    ? 'bg-[#25221e] text-white border-[#25221e]'
                    : 'bg-white text-[#4a4743] border-[#e4e4e4] hover:bg-[#f9f7f6]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {filteredOrders.length === 0 ? (
            <EmptyState
              title="Tidak ada pesanan pada filter ini"
              description="Pesanan QRIS dari pengguna akan muncul di sini untuk verifikasi 1-klik."
            />
          ) : (
            filteredOrders.map((o) => {
              const badge = ORDER_STATUS_BADGE[o.status] || ORDER_STATUS_BADGE.pending_payment;
              return (
                <div
                  key={o.id}
                  className="card-surface p-5 bg-white flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-num text-xs font-bold text-[#25221e]">{o.orderCode}</span>
                      <span className="text-xs text-[#625f5c]">{formatDateTimeId(o.createdAt)}</span>
                      <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-[#25221e]">
                      {o.productName} ·{' '}
                      <span className="font-mono-num text-[#d63826]">{formatRupiah(o.finalAmount)}</span> (kode unik +
                      {o.uniqueCode})
                    </p>
                    <p className="text-xs text-[#4a4743]">
                      Pembeli: {o.userName} ({o.userEmail}) {o.referralCode ? `· Ref: ${o.referralCode}` : ''}
                    </p>
                    {o.proofUrl && (
                      <a
                        href={o.proofUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-block text-xs font-semibold text-[#0f66ae] hover:underline"
                      >
                        Lihat Bukti Transfer
                      </a>
                    )}
                  </div>

                  {o.status !== 'paid' && (
                    <div className="flex flex-wrap gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={orderBusyId === o.id}
                        onClick={() => handleApproveOrder(o.id, 'orders')}
                        className="btn-primary text-xs min-h-[40px] cursor-pointer"
                      >
                        {orderBusyId === o.id ? 'Memproses...' : 'Approve 1-Klik'}
                      </button>
                      <button
                        type="button"
                        disabled={orderBusyId === o.id}
                        onClick={() => handleRejectOrder(o.id)}
                        className="btn-secondary text-xs min-h-[40px] cursor-pointer"
                      >
                        Tolak
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 3: EDIT HARGA PAKET */}
      {!loading && !error && tab === 'pricing' && (
        <div className="space-y-4">
          <div className="card-surface p-5 bg-white">
            <h2 className="text-base font-bold text-[#25221e]">Kelola Harga Paket & Langganan</h2>
            <p className="mt-1 text-xs text-[#625f5c]">
              Perubahan harga langsung berlaku di halaman Paket & Harga dan checkout QRIS Dinamis.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {products.map((p) => {
              const draft = priceDrafts[p.id] || {
                name: p.name,
                description: p.description || '',
                price: String(p.price),
                originalPrice: p.originalPrice ? String(p.originalPrice) : '',
              };
              const isBusy = savingProductId === p.id;
              return (
                <div
                  key={p.id}
                  className={`card-surface p-5 bg-white space-y-4 ${!p.isActive ? 'opacity-70' : ''}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="rounded-full bg-[#f9f7f6] border border-[#e4e4e4] px-2.5 py-0.5 text-[11px] font-semibold text-[#4a4743]">
                        {p.type}
                      </span>
                      <p className="mt-1.5 text-xs text-[#625f5c]">{p.description}</p>
                    </div>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleToggleProductActive(p)}
                      className={`rounded-full px-3 py-1 text-xs font-semibold border shrink-0 cursor-pointer ${
                        p.isActive
                          ? 'bg-[#ebf5f0] text-[#0f766e] border-[#cde7dc]'
                          : 'bg-[#fef2f2] text-[#b91c1c] border-[#fecaca]'
                      }`}
                    >
                      {p.isActive ? 'Aktif' : 'Nonaktif'}
                    </button>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <label htmlFor={`prod-name-${p.id}`} className="block text-xs font-medium text-[#25221e] mb-1">
                        Nama Paket
                      </label>
                      <input
                        id={`prod-name-${p.id}`}
                        type="text"
                        value={draft.name}
                        onChange={(e) =>
                          setPriceDrafts((prev) => ({
                            ...prev,
                            [p.id]: { ...draft, name: e.target.value },
                          }))
                        }
                        className="input-field text-sm"
                      />
                    </div>

                    <div>
                      <label htmlFor={`prod-desc-${p.id}`} className="block text-xs font-medium text-[#25221e] mb-1">
                        Deskripsi Singkat
                      </label>
                      <input
                        id={`prod-desc-${p.id}`}
                        type="text"
                        value={draft.description}
                        onChange={(e) =>
                          setPriceDrafts((prev) => ({
                            ...prev,
                            [p.id]: { ...draft, description: e.target.value },
                          }))
                        }
                        className="input-field text-sm"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label htmlFor={`prod-price-${p.id}`} className="block text-xs font-medium text-[#25221e] mb-1">
                          Harga Jual (Rp)
                        </label>
                        <input
                          id={`prod-price-${p.id}`}
                          type="number"
                          min={0}
                          step={1000}
                          value={draft.price}
                          onChange={(e) =>
                            setPriceDrafts((prev) => ({
                              ...prev,
                              [p.id]: { ...draft, price: e.target.value },
                            }))
                          }
                          className="input-field text-sm font-mono-num"
                        />
                      </div>

                      <div>
                        <label htmlFor={`prod-orig-${p.id}`} className="block text-xs font-medium text-[#25221e] mb-1">
                          Harga Coret (Opsional)
                        </label>
                        <input
                          id={`prod-orig-${p.id}`}
                          type="number"
                          min={0}
                          step={1000}
                          placeholder="Kosongkan jika tidak ada"
                          value={draft.originalPrice}
                          onChange={(e) =>
                            setPriceDrafts((prev) => ({
                              ...prev,
                              [p.id]: { ...draft, originalPrice: e.target.value },
                            }))
                          }
                          className="input-field text-sm font-mono-num"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[#f0efef]">
                    <span className="text-xs text-[#625f5c]">
                      Saat ini: <strong className="font-mono-num text-[#25221e]">{formatRupiah(p.price)}</strong>
                    </span>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleSaveProduct(p)}
                      className="btn-primary text-xs min-h-[40px] px-4 cursor-pointer"
                    >
                      {isBusy ? 'Menyimpan...' : 'Simpan Harga'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2B: QRIS DINAMIS & WEBHOOK (ADMIN & SUPER ADMIN) */}
      {!loading && !error && tab === 'qris' && <AdminQrisTab onToast={showToast} />}

      {/* TAB 3B: PROGRAM HUB & SEGERA HADIR (ADMIN & SUPER ADMIN) */}
      {!loading && !error && tab === 'programs' && <AdminProgramsTab onToast={showToast} />}

      {/* TAB 8: KONTROL SITUS (SUPER ADMIN ONLY) */}
      {!loading && !error && tab === 'site' && isSuperAdmin && (
        <SuperAdminSiteCmsTab onToast={showToast} initialSection={cmsSection} />
      )}

      {/* TAB 4: BANK SOAL JSON UPLOADER + AUTO-QC */}
      {!loading && !error && tab === 'packages' && (
        <div className="space-y-6">
          <div className="card-surface p-6 bg-white space-y-4">
            <div>
              <h2 className="text-lg font-semibold text-[#25221e]">Upload Bank Soal Tryout JSON + Auto-QC</h2>
              <p className="text-sm text-[#4a4743] mt-1">
                Pilih file <code className="font-mono-num">paket-01.json</code> s.d.{' '}
                <code className="font-mono-num">paket-35.json</code>. Sistem memvalidasi 110 soal, skor TWK/TIU/TKP,
                sebaran kunci, dan preview SVG Figural sebelum menyimpan ke D1.
              </p>
            </div>

            <input
              type="file"
              accept="application/json,.json"
              onChange={handlePackageFile}
              aria-label="Pilih file JSON paket tryout"
              className="block w-full text-sm text-[#4a4743] file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border file:border-[#d8d7d6] file:bg-[#f9f7f6] file:font-semibold"
            />

            {pkgImportMsg && <p className="text-sm font-semibold text-[#0f766e]">{pkgImportMsg}</p>}

            {pkgQc && pkgQc.summary && (
              <div className="rounded-xl border border-[#e4e4e4] bg-[#fefdfc] p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-[#25221e]">
                      Paket #{pkgQc.summary.packageNumber}: {pkgQc.summary.title} ({pkgQc.summary.tier})
                    </p>
                    <p className="text-xs text-[#625f5c] font-mono-num">
                      Total {pkgQc.summary.totalQuestions} soal (TWK {pkgQc.summary.counts.TWK}, TIU{' '}
                      {pkgQc.summary.counts.TIU}, TKP {pkgQc.summary.counts.TKP}) · Figural SVG:{' '}
                      {pkgQc.summary.figuralCount}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      pkgQc.valid ? 'bg-[#ebf5f0] text-[#0f766e]' : 'bg-[#fef2f2] text-[#b91c1c]'
                    }`}
                  >
                    {pkgQc.valid ? 'Auto-QC PASS' : 'Auto-QC FAIL'}
                  </span>
                </div>

                {pkgQc.issues.length > 0 && (
                  <ul className="space-y-1 text-xs max-h-40 overflow-y-auto">
                    {pkgQc.issues.map((iss, idx) => (
                      <li key={idx} className={iss.severity === 'error' ? 'text-[#b91c1c]' : 'text-[#9a3412]'}>
                        [{iss.rule}] {iss.message}
                      </li>
                    ))}
                  </ul>
                )}

                {pkgQc.summary.svgPreviews.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold text-[#625f5c] mb-2">
                      Preview Visual TIU Figural SVG (2 sampel pertama):
                    </p>
                    <div className="flex flex-wrap gap-3">
                      {pkgQc.summary.svgPreviews.slice(0, 2).map((sp) => (
                        <div key={sp.number} className="space-y-1">
                          <p className="text-[11px] font-mono-num text-[#625f5c]">Soal #{sp.number}</p>
                          <SvgFrame svg={sp.questionSvg || sp.optionSvgs[0]?.svg || null} compact />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  disabled={!pkgQc.valid || pkgBusy}
                  onClick={handleImportPackage}
                  className="btn-primary text-sm cursor-pointer"
                >
                  {pkgBusy ? 'Mengimpor ke D1...' : 'Simpan & Terbitkan Paket ke D1'}
                </button>
              </div>
            )}
          </div>

          {/* Existing Packages Table */}
          <div className="card-surface p-5 bg-white overflow-x-auto">
            <h3 className="text-base font-semibold text-[#25221e] mb-3">Daftar Paket di Database ({packages.length})</h3>
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#e4e4e4] text-xs text-[#625f5c]">
                  <th className="py-2 pr-3">No</th>
                  <th className="py-2 px-2">Judul</th>
                  <th className="py-2 px-2">Tier</th>
                  <th className="py-2 px-2">Akses</th>
                  <th className="py-2 pl-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f0efef]">
                {packages.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 pr-3 font-mono-num font-bold">#{p.packageNumber}</td>
                    <td className="py-2.5 px-2 font-medium">{p.title}</td>
                    <td className="py-2.5 px-2 text-xs">{p.difficultyTier}</td>
                    <td className="py-2.5 px-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/admin/packages/${p.id}`, {
                            method: 'PATCH',
                            body: JSON.stringify({ isFree: !p.isFree }),
                          });
                          loadTab('packages');
                        }}
                        className="text-xs font-semibold text-[#0f66ae] hover:underline cursor-pointer"
                      >
                        {p.isFree ? 'Gratis (ubah ke Berbayar)' : 'Berbayar (ubah ke Gratis)'}
                      </button>
                    </td>
                    <td className="py-2.5 pl-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/admin/packages/${p.id}`, {
                            method: 'PATCH',
                            body: JSON.stringify({ status: p.status === 'published' ? 'draft' : 'published' }),
                          });
                          loadTab('packages');
                        }}
                        className="text-xs font-semibold text-[#0f766e] hover:underline cursor-pointer"
                      >
                        {p.status}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: MATERIALS & FLASHCARDS JSON UPLOADER */}
      {!loading && !error && tab === 'content' && (
        <div className="space-y-6">
          {contentMsg && (
            <div className="rounded-xl border border-[#cde7dc] bg-[#ebf5f0] p-4 text-sm font-semibold text-[#0f766e]">
              {contentMsg}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="card-surface p-6 bg-white space-y-3">
              <h2 className="text-base font-bold text-[#25221e]">Upload JSON Belajar Materi</h2>
              <p className="text-xs text-[#4a4743] leading-relaxed">
                Unggah file <code className="font-mono-num">materi-twk.json</code>,{' '}
                <code className="font-mono-num">materi-tiu.json</code>, atau{' '}
                <code className="font-mono-num">materi-tkp.json</code>. Upload ulang dengan slug sama otomatis
                memperbarui konten.
              </p>
              <input
                type="file"
                accept="application/json,.json"
                aria-label="Upload JSON Belajar Materi"
                onChange={(e) => handleContentJsonUpload('materials', e)}
                className="block w-full text-sm text-[#4a4743] file:mr-3 file:py-2 file:px-3.5 file:rounded-lg file:border file:border-[#d8d7d6] file:bg-[#f9f7f6] file:font-semibold"
              />
            </div>

            <div className="card-surface p-6 bg-white space-y-3">
              <h2 className="text-base font-bold text-[#25221e]">Upload JSON Flashcard SRS</h2>
              <p className="text-xs text-[#4a4743] leading-relaxed">
                Unggah file <code className="font-mono-num">flashcard-twk.json</code>,{' '}
                <code className="font-mono-num">flashcard-tiu.json</code>, atau{' '}
                <code className="font-mono-num">flashcard-tkp.json</code>. Progres review SM-2 user tetap terjaga saat
                upsert.
              </p>
              <input
                type="file"
                accept="application/json,.json"
                aria-label="Upload JSON Flashcard"
                onChange={(e) => handleContentJsonUpload('flashcards', e)}
                className="block w-full text-sm text-[#4a4743] file:mr-3 file:py-2 file:px-3.5 file:rounded-lg file:border file:border-[#d8d7d6] file:bg-[#f9f7f6] file:font-semibold"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="card-surface p-5 bg-white">
              <h3 className="text-base font-semibold text-[#25221e] mb-3">Modul Materi ({materials.length})</h3>
              <ul className="divide-y divide-[#f0efef] text-sm">
                {materials.map((m) => (
                  <li key={m.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-[#25221e] truncate">{m.title}</p>
                      <p className="text-xs text-[#625f5c]">{m.subTopic}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/admin/materials/${m.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({ isFree: !m.isFree }),
                        });
                        loadTab('content');
                      }}
                      className="text-xs font-semibold text-[#0f66ae] shrink-0 cursor-pointer"
                    >
                      {m.isFree ? 'Gratis' : 'Member'}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div className="card-surface p-5 bg-white">
              <h3 className="text-base font-semibold text-[#25221e] mb-3">Deck Flashcard ({decks.length})</h3>
              <ul className="divide-y divide-[#f0efef] text-sm">
                {decks.map((d) => (
                  <li key={d.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-[#25221e] truncate">{d.title}</p>
                      <p className="text-xs text-[#625f5c]">
                        {d.subTopic} · <span className="font-mono-num">{d.cardCount} kartu</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/admin/flashcards/${d.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({ isFree: !d.isFree }),
                        });
                        loadTab('content');
                      }}
                      className="text-xs font-semibold text-[#0f66ae] shrink-0 cursor-pointer"
                    >
                      {d.isFree ? 'Gratis' : 'Member'}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: AFFILIATES & WITHDRAWALS */}
      {!loading && !error && tab === 'affiliates' && (
        <div className="space-y-6">
          <div className="card-surface p-5 bg-white overflow-x-auto">
            <h2 className="text-base font-semibold text-[#25221e] mb-3">
              Daftar Affiliate (Atur % Komisi & Diskon Pembeli)
            </h2>
            {affiliates.length === 0 ? (
              <p className="text-sm text-[#625f5c]">Belum ada pendaftar affiliate.</p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#e4e4e4] text-xs text-[#625f5c]">
                    <th className="py-2 pr-3">Kode</th>
                    <th className="py-2 px-2">User</th>
                    <th className="py-2 px-2">Komisi</th>
                    <th className="py-2 px-2">Diskon Pembeli</th>
                    <th className="py-2 px-2">Status</th>
                    <th className="py-2 pl-2">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f0efef]">
                  {affiliates.map((a) => (
                    <tr key={a.id}>
                      <td className="py-2.5 pr-3 font-mono-num font-bold">{a.code}</td>
                      <td className="py-2.5 px-2 text-xs">
                        <p className="font-medium text-[#25221e]">{a.userName}</p>
                        <p className="text-[#625f5c]">{a.userEmail}</p>
                      </td>
                      <td className="py-2.5 px-2 font-mono-num">{a.commissionRate}%</td>
                      <td className="py-2.5 px-2 font-mono-num">
                        {a.buyerDiscountType === 'fixed'
                          ? formatRupiah(a.buyerDiscountValue)
                          : `${a.buyerDiscountValue}%`}
                      </td>
                      <td className="py-2.5 px-2 text-xs font-semibold">{a.status}</td>
                      <td className="py-2.5 pl-2 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await apiFetch(`/api/admin/affiliates/${a.id}`, {
                              method: 'PATCH',
                              body: JSON.stringify({ status: a.status === 'active' ? 'suspended' : 'active' }),
                            });
                            loadTab('affiliates');
                          }}
                          className="text-xs font-semibold text-[#0f766e] hover:underline cursor-pointer"
                        >
                          {a.status === 'active' ? 'Nonaktifkan' : 'ACC / Aktifkan'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const rate = Number(
                              window.prompt(`Persentase komisi baru untuk ${a.code}:`, String(a.commissionRate))
                            );
                            const discVal = Number(
                              window.prompt(
                                `Nilai diskon pembeli untuk ${a.code} (${a.buyerDiscountType}):`,
                                String(a.buyerDiscountValue)
                              )
                            );
                            if (Number.isNaN(rate) || Number.isNaN(discVal)) return;
                            await apiFetch(`/api/admin/affiliates/${a.id}`, {
                              method: 'PATCH',
                              body: JSON.stringify({ commissionRate: rate, buyerDiscountValue: discVal }),
                            });
                            loadTab('affiliates');
                          }}
                          className="text-xs font-semibold text-[#0f66ae] hover:underline cursor-pointer"
                        >
                          Atur Tarif
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="card-surface p-5 bg-white overflow-x-auto">
            <h2 className="text-base font-semibold text-[#25221e] mb-3">Pengajuan Pencairan (Withdraw)</h2>
            {withdrawals.length === 0 ? (
              <p className="text-sm text-[#625f5c]">Belum ada pengajuan pencairan.</p>
            ) : (
              <div className="space-y-3">
                {withdrawals.map((w) => (
                  <div
                    key={w.id}
                    className="rounded-xl border border-[#e4e4e4] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="text-sm">
                      <p className="font-mono-num font-bold text-[#25221e]">
                        {formatRupiah(w.amount)} · Kode {w.affiliateCode}
                      </p>
                      <p className="text-xs text-[#4a4743]">
                        {w.bankName} {w.accountNumber} a.n. {w.accountHolder} · Status: <strong>{w.status}</strong>
                      </p>
                    </div>
                    {w.status === 'pending' && (
                      <button
                        type="button"
                        onClick={async () => {
                          const ref = window.prompt('Nomor referensi transfer (opsional):') || 'TRF-MANUAL';
                          await apiFetch(`/api/admin/withdrawals/${w.id}/process`, {
                            method: 'POST',
                            body: JSON.stringify({ status: 'paid', transferRef: ref }),
                          });
                          loadTab('affiliates');
                        }}
                        className="btn-primary text-xs min-h-[38px] cursor-pointer"
                      >
                        Tandai Lunas
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 7: PENGGUNA & MANAJEMEN ADMIN */}
      {!loading && !error && tab === 'users' && (
        <div className="space-y-6">
          {/* Super Admin Only: Create New Admin Form */}
          {isSuperAdmin && (
            <div className="card-surface p-5 bg-white space-y-4">
              <div>
                <h2 className="text-base font-bold text-[#25221e]">Tambah Admin Baru (Khusus Super Admin)</h2>
                <p className="text-xs text-[#625f5c] mt-0.5">
                  Admin baru dapat menyetujui order, mengatur harga paket, mengelola bank soal, dan menghapus akun
                  peserta, tetapi tidak dapat menambah atau menghapus Admin lain.
                </p>
              </div>
              <form onSubmit={handleCreateAdmin} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                <div>
                  <label htmlFor="new-admin-name" className="block text-xs font-medium text-[#25221e] mb-1">
                    Nama Admin
                  </label>
                  <input
                    id="new-admin-name"
                    type="text"
                    required
                    value={newAdminName}
                    onChange={(e) => setNewAdminName(e.target.value)}
                    placeholder="Contoh: Admin Operasional"
                    className="input-field text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="new-admin-email" className="block text-xs font-medium text-[#25221e] mb-1">
                    Email Login
                  </label>
                  <input
                    id="new-admin-email"
                    type="email"
                    required
                    value={newAdminEmail}
                    onChange={(e) => setNewAdminEmail(e.target.value)}
                    placeholder="admin2@belajaryuk.com"
                    className="input-field text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="new-admin-pass" className="block text-xs font-medium text-[#25221e] mb-1">
                    Password Awal
                  </label>
                  <input
                    id="new-admin-pass"
                    type="password"
                    required
                    minLength={6}
                    value={newAdminPassword}
                    onChange={(e) => setNewAdminPassword(e.target.value)}
                    placeholder="Min. 6 karakter"
                    className="input-field text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={creatingAdmin}
                  className="btn-primary text-sm min-h-[44px] cursor-pointer"
                >
                  {creatingAdmin ? 'Membuat...' : 'Buat Akun Admin'}
                </button>
              </form>
            </div>
          )}

          {/* User List + Search & Role Filters */}
          <div className="card-surface p-5 bg-white space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#25221e]">
                  Daftar Pengguna ({filteredUsers.length} dari {users.length})
                </h2>
                <p className="text-xs text-[#625f5c]">
                  Berikan akses paket manual atau hapus akun yang tidak diperlukan.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="search"
                  value={userQuery}
                  onChange={(e) => setUserQuery(e.target.value)}
                  placeholder="Cari nama atau email..."
                  aria-label="Cari pengguna"
                  className="input-field text-sm w-full sm:w-[220px]"
                />
                <div className="flex gap-1.5">
                  {(
                    [
                      ['all', 'Semua'],
                      ['user', 'Peserta'],
                      ['admin', 'Admin'],
                    ] as Array<['all' | 'user' | 'admin', string]>
                  ).map(([rk, rl]) => (
                    <button
                      key={rk}
                      type="button"
                      onClick={() => setUserRoleFilter(rk)}
                      className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold border cursor-pointer ${
                        userRoleFilter === rk
                          ? 'bg-[#25221e] text-white border-[#25221e]'
                          : 'bg-white text-[#4a4743] border-[#e4e4e4] hover:bg-[#f9f7f6]'
                      }`}
                    >
                      {rl}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {filteredUsers.length === 0 ? (
              <p className="text-sm text-[#625f5c] py-4">Tidak ada pengguna yang cocok dengan pencarian.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#e4e4e4] text-xs text-[#625f5c]">
                      <th className="py-2.5 pr-3">Pengguna</th>
                      <th className="py-2.5 px-2">Peran</th>
                      <th className="py-2.5 px-2">Status Email</th>
                      <th className="py-2.5 pl-2">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f0efef]">
                    {filteredUsers.map((u) => {
                      const roleInfo = ROLE_BADGE[u.role] || ROLE_BADGE.user;
                      const isSelf = u.id === me?.user?.id;
                      const canDelete =
                        !isSelf && u.role !== 'super_admin' && (isSuperAdmin || u.role === 'user');
                      const isBusy = userBusyId === u.id;

                      return (
                        <tr key={u.id}>
                          <td className="py-3 pr-3">
                            <p className="font-semibold text-[#25221e]">
                              {u.name} {isSelf && <span className="text-xs text-[#625f5c]">(Kamu)</span>}
                            </p>
                            <p className="text-xs text-[#625f5c]">{u.email}</p>
                          </td>
                          <td className="py-3 px-2">
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${roleInfo.cls}`}
                            >
                              {roleInfo.label}
                            </span>
                          </td>
                          <td className="py-3 px-2">
                            <span
                              className={`text-xs font-semibold ${
                                u.emailVerified ? 'text-[#0f766e]' : 'text-[#9a3412]'
                              }`}
                            >
                              {u.emailVerified ? 'Terverifikasi' : 'Belum Verifikasi'}
                            </span>
                          </td>
                          <td className="py-3 pl-2">
                            <div className="flex flex-wrap items-center gap-2">
                              {u.role === 'user' && (
                                <>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleGrantAccess(u, 'all_tryouts')}
                                    className="rounded-lg border border-[#e4e4e4] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0f766e] hover:bg-[#ebf5f0] cursor-pointer"
                                  >
                                    +35 Tryout
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleGrantAccess(u, 'membership')}
                                    className="rounded-lg border border-[#e4e4e4] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0f66ae] hover:bg-[#eff6ff] cursor-pointer"
                                  >
                                    +Member 90h
                                  </button>
                                </>
                              )}

                              {isSuperAdmin && !isSelf && u.role !== 'super_admin' && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleChangeRole(u, u.role === 'admin' ? 'user' : 'admin')}
                                  className="rounded-lg border border-[#e4e4e4] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#25221e] hover:bg-[#f9f7f6] cursor-pointer"
                                >
                                  {u.role === 'admin' ? 'Cabut Admin' : 'Jadikan Admin'}
                                </button>
                              )}

                              {canDelete && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleDeleteUser(u)}
                                  className="rounded-lg border border-[#fecaca] bg-[#fef2f2] px-2.5 py-1.5 text-xs font-semibold text-[#b91c1c] hover:bg-[#fee2e2] cursor-pointer"
                                >
                                  Hapus
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
