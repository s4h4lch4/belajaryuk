import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { authClient } from '../lib/auth-client';
import { getSavedReferralCode } from '../lib/api';

type AuthMode = 'login' | 'register' | 'forgot' | 'reset';

function translateAuthError(rawMessage?: string, status?: number): string {
  if (status === 429) {
    return 'Terlalu banyak percobaan. Silakan tunggu 1 menit lalu coba lagi.';
  }
  const msg = (rawMessage || '').trim();
  const lower = msg.toLowerCase();
  if (lower.includes('invalid email or password') || lower.includes('invalid_email_or_password')) {
    return 'Email atau kata sandi salah. Periksa kembali lalu coba lagi.';
  }
  if (lower.includes('already exists') || lower.includes('user_already_exists')) {
    return 'Tidak dapat menyelesaikan pendaftaran dengan email tersebut. Jika sudah pernah mendaftar, silakan masuk atau gunakan Lupa Kata Sandi.';
  }
  if (lower.includes('too many') || lower.includes('rate limit')) {
    return 'Terlalu banyak percobaan. Silakan tunggu 1 menit lalu coba lagi.';
  }
  if (lower.includes('invalid token') || lower.includes('expired')) {
    return 'Tautan reset sudah kedaluwarsa atau tidak valid. Silakan minta tautan baru.';
  }
  if (lower.includes('password is too short')) {
    return 'Kata sandi terlalu pendek. Gunakan minimal 6 karakter.';
  }
  return msg || 'Terjadi kesalahan saat autentikasi. Silakan coba lagi.';
}

export function AuthPage({ onRefreshMe }: { onRefreshMe: () => Promise<void> }) {
  const [searchParams] = useSearchParams();
  const resetToken = searchParams.get('token') || '';
  const initialMode: AuthMode = resetToken
    ? 'reset'
    : searchParams.get('mode') === 'register'
      ? 'register'
      : searchParams.get('mode') === 'forgot'
        ? 'forgot'
        : 'login';

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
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
    setInfoMsg('');
    setResendMsg('');
    setLoading(true);
    try {
      if (mode === 'forgot') {
        const res = await authClient.requestPasswordReset({
          email: email.trim(),
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (res.error) {
          throw new Error(res.error.message || 'Gagal mengirim tautan reset kata sandi.');
        }
        setInfoMsg(
          'Jika email terdaftar, tautan untuk mengatur ulang kata sandi telah dikirim ke inbox kamu. Cek juga folder Spam.'
        );
        return;
      }

      if (mode === 'reset') {
        if (!resetToken) {
          throw new Error('Token reset kata sandi tidak ditemukan atau sudah kedaluwarsa. Minta tautan baru.');
        }
        if (password.length < 6) {
          throw new Error('Kata sandi baru minimal 6 karakter.');
        }
        if (password !== confirmPassword) {
          throw new Error('Konfirmasi kata sandi tidak cocok.');
        }
        const res = await authClient.resetPassword({
          newPassword: password,
          token: resetToken,
        });
        if (res.error) {
          throw new Error(res.error.message || 'Gagal mengatur ulang kata sandi. Tautan mungkin sudah kedaluwarsa.');
        }
        setPassword('');
        setConfirmPassword('');
        setMode('login');
        setInfoMsg('Kata sandi berhasil diperbarui. Silakan masuk dengan kata sandi barumu.');
        navigate('/auth', { replace: true });
        return;
      }

      if (mode === 'register') {
        const res = await authClient.signUp.email({
          name: name.trim(),
          email: email.trim(),
          password,
          callbackURL: `${window.location.origin}/hub`,
          ...(savedRef ? { referredByCode: savedRef } : {}),
        } as Parameters<typeof authClient.signUp.email>[0]);
        if (res.error) {
          throw new Error(translateAuthError(res.error.message, res.error.status));
        }
      } else {
        const res = await authClient.signIn.email({
          email: email.trim(),
          password,
        });
        if (res.error) {
          const msg = res.error.message || '';
          if (msg.toLowerCase().includes('verified') || res.error.status === 403) {
            setNeedsVerification(true);
            setError(
              'Email kamu belum diverifikasi. Silakan klik tautan verifikasi di inbox atau kirim ulang email verifikasi.'
            );
            return;
          }
          throw new Error(translateAuthError(msg, res.error.status));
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

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError('');
    setInfoMsg('');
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
                Kami telah mengirim tautan verifikasi ke <strong className="text-[#25221e]">{email}</strong>. Klik
                tombol verifikasi di email tersebut untuk mengaktifkan akun dan langsung masuk ke BelajarYuk.
              </p>
              <p className="text-xs text-[#625f5c]">
                Belum menemukan emailnya? Periksa folder <strong>Spam</strong> atau <strong>Promosi</strong>, lalu klik
                tombol kirim ulang di bawah jika masih belum masuk.
              </p>

              {error && (
                <div
                  className="rounded-lg bg-[#fef2f2] border border-[#fecaca] px-3.5 py-2.5 text-xs text-[#b91c1c]"
                  role="alert"
                >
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
                  className="btn-primary w-full text-sm cursor-pointer"
                >
                  {resending ? 'Mengirim ulang...' : 'Kirim Ulang Email Verifikasi'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNeedsVerification(false);
                    switchMode('login');
                  }}
                  className="btn-secondary w-full text-sm cursor-pointer"
                >
                  Kembali ke Halaman Masuk
                </button>
              </div>
            </div>
          ) : (
            <>
              <h1 className="text-2xl font-bold text-[#25221e]">
                {mode === 'register'
                  ? 'Buat Akun BelajarYuk'
                  : mode === 'forgot'
                    ? 'Lupa Kata Sandi'
                    : mode === 'reset'
                      ? 'Buat Kata Sandi Baru'
                      : 'Masuk ke BelajarYuk'}
              </h1>
              <p className="mt-1.5 text-sm text-[#4a4743]">
                {mode === 'register'
                  ? 'Daftar untuk mengakses tryout gratis, materi dasar, dan catatan progres belajarmu.'
                  : mode === 'forgot'
                    ? 'Masukkan email akunmu dan kami akan mengirimkan tautan untuk mengatur ulang kata sandi.'
                    : mode === 'reset'
                      ? 'Masukkan kata sandi baru minimal 6 karakter untuk akun BelajarYuk kamu.'
                      : 'Lanjutkan latihan tryout CAT, materi, dan jadwal flashcard kamu.'}
              </p>

              {mode === 'register' && savedRef && (
                <div className="mt-4 rounded-lg bg-[#ebf5f0] border border-[#cde7dc] px-3.5 py-2.5 text-xs font-medium text-[#0f766e]">
                  Kode referral <span className="font-mono-num font-bold">{savedRef}</span> terdeteksi dan otomatis
                  tersimpan untuk diskon checkout.
                </div>
              )}

              {infoMsg && (
                <div
                  className="mt-4 rounded-lg bg-[#ebf5f0] border border-[#cde7dc] px-3.5 py-2.5 text-sm font-medium text-[#0f766e]"
                  role="status"
                >
                  {infoMsg}
                </div>
              )}

              {error && (
                <div
                  className="mt-4 rounded-lg bg-[#fef2f2] border border-[#fecaca] px-3.5 py-2.5 text-sm text-[#b91c1c]"
                  role="alert"
                >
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

                {mode !== 'reset' && (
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
                )}

                {mode !== 'forgot' && (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="auth-password" className="block text-sm font-medium text-[#25221e]">
                        {mode === 'reset' ? 'Kata Sandi Baru' : 'Kata Sandi'}
                      </label>
                      {mode === 'login' && (
                        <button
                          type="button"
                          onClick={() => switchMode('forgot')}
                          className="text-xs font-semibold text-[#0f66ae] hover:underline cursor-pointer"
                        >
                          Lupa kata sandi?
                        </button>
                      )}
                    </div>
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
                )}

                {mode === 'reset' && (
                  <div>
                    <label htmlFor="auth-confirm-password" className="block text-sm font-medium text-[#25221e] mb-1.5">
                      Ulangi Kata Sandi Baru
                    </label>
                    <input
                      id="auth-confirm-password"
                      type="password"
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Ketik ulang kata sandi baru"
                      className="input-field"
                    />
                  </div>
                )}

                <button type="submit" disabled={loading} className="btn-primary w-full cursor-pointer">
                  {loading
                    ? 'Memproses...'
                    : mode === 'register'
                      ? 'Daftar Sekarang'
                      : mode === 'forgot'
                        ? 'Kirim Tautan Reset'
                        : mode === 'reset'
                          ? 'Simpan Kata Sandi Baru'
                          : 'Masuk ke Akun'}
                </button>
              </form>

              <div className="mt-6 pt-5 border-t border-[#e4e4e4] text-center text-sm text-[#4a4743]">
                {mode === 'register' || mode === 'forgot' || mode === 'reset' ? (
                  <>
                    Sudah ingat akunmu?{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('login')}
                      className="font-semibold text-[#0f66ae] hover:underline cursor-pointer"
                    >
                      Masuk di sini
                    </button>
                  </>
                ) : (
                  <>
                    Belum punya akun?{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('register')}
                      className="font-semibold text-[#0f66ae] hover:underline cursor-pointer"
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
