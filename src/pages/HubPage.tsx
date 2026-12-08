import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../lib/api';
import { useSiteConfig } from '../lib/site-config';
import type { MePayload } from '../components/AppShell';
import { ErrorState, LoadingState } from '../components/States';

interface ProgramItem {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  status: 'active' | 'coming_soon';
  joinedWaitlist: boolean;
}

export function HubPage({ me }: { me: MePayload | null }) {
  const { config } = useSiteConfig();
  const isAdmin = me?.user?.role === 'admin' || me?.user?.role === 'super_admin';
  const [programs, setPrograms] = useState<ProgramItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [activeWaitlistId, setActiveWaitlistId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Record<string, string>>({});

  const loadPrograms = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiFetch<{ programs: ProgramItem[] }>('/api/programs');
      setPrograms(data.programs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat katalog program.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPrograms();
  }, []);

  const handleJoinWaitlist = async (programId: string) => {
    if (!me?.user && !guestEmail.trim()) {
      setActiveWaitlistId(programId);
      return;
    }
    try {
      const res = await apiFetch<{ message: string }>(`/api/programs/${programId}/waitlist`, {
        method: 'POST',
        body: JSON.stringify({ email: me?.user?.email || guestEmail.trim() }),
      });
      setPrograms((prev) =>
        prev.map((p) => (p.id === programId ? { ...p, joinedWaitlist: true } : p))
      );
      setFeedback((prev) => ({ ...prev, [programId]: res.message }));
      setActiveWaitlistId(null);
    } catch (err) {
      setFeedback((prev) => ({
        ...prev,
        [programId]: err instanceof Error ? err.message : 'Gagal mendaftar waitlist.',
      }));
    }
  };

  const activePrograms = programs.filter((p) => p.status === 'active');
  const comingSoonPrograms = programs.filter((p) => p.status !== 'active');

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-[28px] sm:text-[32px] font-bold text-[#25221e]">{config.hub_title}</h1>
          <p className="mt-1.5 text-[15px] text-[#4a4743]">{config.hub_subtitle}</p>
        </div>
        {isAdmin && (
          <Link to="/admin?tab=programs" className="btn-secondary text-xs min-h-[40px] shrink-0">
            Kelola Daftar Program
          </Link>
        )}
      </div>

      {loading && <LoadingState label="Memuat katalog program belajar..." />}
      {error && <ErrorState message={error} onRetry={loadPrograms} />}

      {!loading && !error && (
        <>
          {/* Active Program Highlight */}
          <section aria-label="Program aktif">
            <h2 className="text-sm font-semibold uppercase tracking-[0.06em] text-[#625f5c] mb-3">
              {config.hub_active_heading}
            </h2>
            <div className="space-y-4">
              {activePrograms.map((prog) => (
                <div
                  key={prog.id}
                  className="card-surface p-6 sm:p-7 bg-[#fff6f0]/70 border-[#f2d0be] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6"
                >
                  <div className="max-w-2xl">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="rounded-full bg-[#ebf5f0] px-3 py-1 text-xs font-semibold text-[#0f766e]">
                        Aktif
                      </span>
                      <span className="text-xs font-medium text-[#625f5c]">{prog.subtitle}</span>
                    </div>
                    <h3 className="mt-2.5 text-2xl font-bold text-[#25221e]">{prog.title}</h3>
                    <p className="mt-2 text-sm sm:text-[15px] text-[#4a4743] leading-relaxed">
                      {prog.description}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-3 shrink-0">
                    <Link to="/cpns" className="btn-primary">
                      Masuk Ruang Belajar
                    </Link>
                    <Link to="/cpns/tryout" className="btn-secondary">
                      Langsung ke Tryout CAT
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Coming Soon Programs + Waitlist */}
          <section aria-label="Program segera hadir">
            <h2 className="text-sm font-semibold uppercase tracking-[0.06em] text-[#625f5c] mb-3">
              {config.hub_upcoming_heading}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {comingSoonPrograms.map((prog) => (
                <div key={prog.id} className="card-surface p-5 bg-white flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full bg-[#f3f4f6] px-2.5 py-1 text-xs font-semibold text-[#4b5563]">
                        Segera Hadir
                      </span>
                    </div>
                    <h3 className="mt-3 text-lg font-semibold text-[#25221e]">{prog.title}</h3>
                    <p className="text-xs font-medium text-[#625f5c] mt-0.5">{prog.subtitle}</p>
                    <p className="mt-2.5 text-sm text-[#4a4743] leading-relaxed">{prog.description}</p>
                  </div>

                  <div className="mt-5 pt-4 border-t border-[#e4e4e4]">
                    {prog.joinedWaitlist ? (
                      <p className="text-xs font-semibold text-[#0f766e]">
                        Terdaftar di daftar tunggu. Kami akan mengabarimu saat dibuka.
                      </p>
                    ) : activeWaitlistId === prog.id && !me?.user ? (
                      <div className="space-y-2">
                        <label htmlFor={`wl-${prog.id}`} className="block text-xs font-medium text-[#25221e]">
                          Email untuk notifikasi
                        </label>
                        <input
                          id={`wl-${prog.id}`}
                          type="email"
                          value={guestEmail}
                          onChange={(e) => setGuestEmail(e.target.value)}
                          placeholder="email@contoh.com"
                          className="input-field text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => handleJoinWaitlist(prog.id)}
                          className="btn-secondary w-full text-sm"
                        >
                          Simpan ke Waitlist
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleJoinWaitlist(prog.id)}
                        className="btn-secondary w-full text-sm"
                      >
                        Ingatkan Saya
                      </button>
                    )}

                    {feedback[prog.id] && !prog.joinedWaitlist && (
                      <p className="mt-2 text-xs text-[#b91c1c]">{feedback[prog.id]}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
