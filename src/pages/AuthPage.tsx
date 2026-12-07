import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { authClient } from '../lib/auth-client';
import { getSavedReferralCode } from '../lib/api';

export function AuthPage({ onRefreshMe }: { onRefreshMe: () => Promise<void> }) {
  const [searchParams] = useSearchParams();
  const initialMode = searchParams.get('mode') === 'register' ? 'register' : 'login';
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [needsVerification, setNeedsVerification] = useState(false);
  const [resendMsg, setResendMsg] = useState('');
  const [resending, setResending] = useState(false);
  const navigate = useNavigate();

  const savedRef = getSavedReferralCode();

  const handleResend = async () => {
    if (!email.trim()) return;
    setResending(true);
    setResendMsg('');
    try {
      const res = await authClient.sendVerificationEmail({
        email: email.trim(),
        callbackURL: `${window.location.origin}/hub`,
      });
      if (res.error) {
        throw new Error(res.error.message || 'Gagal mengirim ulang email verifikasi.');
      }
      setResendMsg('Email verifikasi baru sudah dikirim. Cek Inbox atau folder Spam/Promosi.');
    } catch (err) {
      setResendMsg(err instanceof Error ? err.message : 'Gagal mengirim ulang email.');
    } finally {
      setResending(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setResendMsg('');
    setLoading(true);
    try {
      if (mode === 'register') {
        const res = await authClient.signUp.email({
          name: name.trim(),
          email: email.trim(),
          password,
          callbackURL: `${window.location.origin}/hub`,
          ...(savedRef ? { referredByCode: savedRef } : {}),
        } as Parameters<typeof authClient.signUp.email>[0]);
        if (res.error) {
          throw new Error(res.error.message || 'Gagal mendaftar akun.');
        }

        // If server requires email verification, no active session token is returned yet
        const hasToken = Boolean((res.data as { token?: string | null } | null)?.token);
        if (!hasToken) {
          setNeedsVerification(true);
          return;
        }
      } else {
        const res = await authClient.signIn.email({
          email: email.trim(),
          password,
        });
        if (res.error) {
          const msg = res.error.message || 'Email atau kata sandi salah.';
          if (msg.toLowerCase().includes('verified') || res.error.status === 403) {
            setNeedsVerification(true);
            setError('Email kamu belum diverifikasi. Silakan klik tautan verifikasi di inbox atau kirim ulang email verifikasi.');
            return;
          }
          throw new Error(msg);
        }
      }
      await onRefreshMe();
      navigate('/hub');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan saat autentikasi.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[#fefdfc] flex flex-col justify-center px-4 py-12">
      <div className="mx-auto w-full max-w-md">
        <Link to="/" className="inline-flex items-center mb-6">
          <img
            src="/logo.png"
            alt="BelajarYuk"
            width={168}
            height={40}
            className="h-9 sm:h-10 w-auto object-contain"
          />
        </Link>

        <div className="card-surface p-6 sm:p-8 bg-white">
          {needsVerification ? (
            <div className="space-y-4">
              <h1 className="text-2xl font-bold text-[#25221e]">Cek Inbox Email Kamu</h1>
              <p className="text-sm text-[#4a4743] leading-relaxed">
                Kami telah mengirim tautan verifikasi ke <strong className="text-[#25221e]">{email}</strong>. Klik tombol verifikasi di email tersebut untuk mengaktifkan akun dan langsung masuk ke BelajarYuk.
              </p>
              <p className="text-xs text-[#625f5c]">
                Belum menemukan emailnya? Periksa folder <strong>Spam</strong> atau <strong>Promosi</strong>, lalu klik tombol kirim ulang di bawah jika masih belum masuk.
              </p>

              {error && (
                <div className="rounded-lg bg-[#fef2f2] border border-[#fecaca] px-3.5 py-2.5 text-xs text-[#b91c1c]" role="alert">
                  {error}
                </div>
              )}

              {resendMsg && (
                <div className="rounded-lg bg-[#ebf5f0] border border-[#cde7dc] px-3.5 py-2.5 text-xs font-medium text-[#0f766e]">
                  {resendMsg}
                </div>
              )}

              <div className="pt-2 flex flex-col gap-2.5">
                <button
                  type="button"
                  disabled={resending}
                  onClick={handleResend}
                  className="btn-primary w-full text-sm"
                >
                  {resending ? 'Mengirim ulang...' : 'Kirim Ulang Email Verifikasi'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNeedsVerification(false);
                    setMode('login');
                    setError('');
                  }}
                  className="btn-secondary w-full text-sm"
                >
                  Kembali ke Halaman Masuk
                </button>
              </div>
            </div>
          ) : (
            <>
              <h1 className="text-2xl font-bold text-[#25221e]">
                {mode === 'register' ? 'Buat Akun BelajarYuk' : 'Masuk ke BelajarYuk'}
              </h1>
              <p className="mt-1.5 text-sm text-[#4a4743]">
                {mode === 'register'
                  ? 'Daftar untuk mengakses tryout gratis, materi dasar, dan catatan progres belajarmu.'
                  : 'Lanjutkan latihan tryout CAT, materi, dan jadwal flashcard kamu.'}
              </p>

              {mode === 'register' && savedRef && (
                <div className="mt-4 rounded-lg bg-[#ebf5f0] border border-[#cde7dc] px-3.5 py-2.5 text-xs font-medium text-[#0f766e]">
                  Kode referral <span className="font-mono-num font-bold">{savedRef}</span> terdeteksi dan otomatis tersimpan untuk diskon checkout.
                </div>
              )}

              {error && (
                <div className="mt-4 rounded-lg bg-[#fef2f2] border border-[#fecaca] px-3.5 py-2.5 text-sm text-[#b91c1c]" role="alert">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="mt-5 space-y-4">
                {mode === 'register' && (
                  <div>
                    <label htmlFor="auth-name" className="block text-sm font-medium text-[#25221e] mb-1.5">
                      Nama Lengkap
                    </label>
                    <input
                      id="auth-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Nama lengkap kamu"
                      className="input-field"
                    />
                  </div>
                )}

                <div>
                  <label htmlFor="auth-email" className="block text-sm font-medium text-[#25221e] mb-1.5">
                    Alamat Email
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="email@contoh.com"
                    className="input-field"
                  />
                </div>

                <div>
                  <label htmlFor="auth-password" className="block text-sm font-medium text-[#25221e] mb-1.5">
                    Kata Sandi
                  </label>
                  <input
                    id="auth-password"
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className="input-field"
                  />
                </div>

                <button type="submit" disabled={loading} className="btn-primary w-full">
                  {loading
                    ? 'Memproses...'
                    : mode === 'register'
                    ? 'Daftar Sekarang'
                    : 'Masuk ke Akun'}
                </button>
              </form>

              <div className="mt-6 pt-5 border-t border-[#e4e4e4] text-center text-sm text-[#4a4743]">
                {mode === 'register' ? (
                  <>
                    Sudah punya akun?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setMode('login');
                        setError('');
                      }}
                      className="font-semibold text-[#0f66ae] hover:underline"
                    >
                      Masuk di sini
                    </button>
                  </>
                ) : (
                  <>
                    Belum punya akun?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setMode('register');
                        setError('');
                      }}
                      className="font-semibold text-[#0f66ae] hover:underline"
                    >
                      Buat akun gratis
                    </button>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
