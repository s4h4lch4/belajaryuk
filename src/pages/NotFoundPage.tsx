import React from 'react';
import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <div className="max-w-lg mx-auto py-16 text-center space-y-4">
      <p className="font-mono-num text-xs font-bold uppercase tracking-[0.08em] text-[#d63826]">
        Error 404
      </p>
      <h1 className="text-2xl sm:text-3xl font-bold text-[#25221e]">Halaman Tidak Ditemukan</h1>
      <p className="text-sm text-[#4a4743] leading-relaxed">
        Tautan yang kamu buka tidak tersedia atau mungkin sudah dipindahkan. Gunakan tombol di bawah untuk kembali ke ruang belajar.
      </p>
      <div className="pt-3 flex flex-wrap items-center justify-center gap-3">
        <Link to="/hub" className="btn-primary text-sm">
          Buka BelajarYuk Hub
        </Link>
        <Link to="/" className="btn-secondary text-sm">
          Kembali ke Beranda
        </Link>
      </div>
    </div>
  );
}
