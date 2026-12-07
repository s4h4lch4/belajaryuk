import React from 'react';

export function LoadingState({ label = 'Memuat data...' }: { label?: string }) {
  return (
    <div className="card-surface p-8 text-center" role="status" aria-live="polite">
      <div className="mx-auto mb-3 h-7 w-7 rounded-full border-2 border-[#e4e4e4] border-t-[#d63826] animate-spin" />
      <p className="text-sm font-medium text-[#4a4743]">{label}</p>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="card-surface p-8 text-center max-w-xl mx-auto">
      <h3 className="text-lg font-semibold text-[#25221e]">{title}</h3>
      <p className="mt-2 text-sm text-[#4a4743] leading-relaxed">{description}</p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="rounded-xl border border-[#fecaca] bg-[#fef2f2] p-6 text-center max-w-xl mx-auto" role="alert">
      <h3 className="text-base font-semibold text-[#b91c1c]">Terjadi kendala saat memuat halaman</h3>
      <p className="mt-1.5 text-sm text-[#7f1d1d]">{message}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="btn-secondary mt-4">
          Coba Muat Ulang
        </button>
      )}
    </div>
  );
}
