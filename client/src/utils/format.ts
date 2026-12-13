export function formatCurrency(cents: number, currency = 'USD'): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(cents / 100);
}

export function formatRelativeDate(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDaysUntil(days?: number): {
  label: string;
  tone: 'danger' | 'warn' | 'ok';
} {
  if (days === undefined) {
    return { label: 'Unknown', tone: 'ok' };
  }
  if (days < 0) {
    return { label: `${Math.abs(days)}d overdue`, tone: 'danger' };
  }
  if (days === 0) {
    return { label: 'Due today', tone: 'danger' };
  }
  if (days <= 30) {
    return { label: `In ${days}d`, tone: 'danger' };
  }
  if (days <= 60) {
    return { label: `In ${days}d`, tone: 'warn' };
  }
  return { label: `In ${days}d`, tone: 'ok' };
}
