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
  const navigate = useNavigate();

  const savedRef = getSavedReferralCode();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'register') {
        const res = await authClient.signUp.email({
          name: name.trim(),
          email: email.trim(),
          password,
          ...(savedRef ? { referredByCode: savedRef } : {}),
        } as Parameters<typeof authClient.signUp.email>[0]);
        if (res.error) {
          throw new Error(res.error.message || 'Gagal mendaftar akun.');
        }
      } else {
        const res = await authClient.signIn.email({
          email: email.trim(),
          password,
        });
        if (res.error) {
          throw new Error(res.error.message || 'Email atau kata sandi salah.');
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
        </div>
      </div>
    </div>
  );
}
