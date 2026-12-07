export function formatRupiah(amount: number): string {
  return `Rp${Math.round(amount).toLocaleString('id-ID')}`;
}

export function formatDateId(ms: number | string | Date): string {
  const d = new Date(ms);
  return d.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTimeId(ms: number | string | Date): string {
  const d = new Date(ms);
  return d.toLocaleString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatTimer(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

export function getCategoryTint(category: string): { bg: string; ink: string } {
  if (category === 'TWK') return { bg: 'var(--tint-twk-bg)', ink: 'var(--tint-twk-ink)' };
  if (category === 'TIU') return { bg: 'var(--tint-tiu-bg)', ink: 'var(--tint-tiu-ink)' };
  if (category === 'TKP') return { bg: 'var(--tint-tkp-bg)', ink: 'var(--tint-tkp-ink)' };
  return { bg: 'var(--color-surface-subtle)', ink: 'var(--color-ink-secondary)' };
}
