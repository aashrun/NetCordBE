// Small sums the report needs.
export const num = (v, d = 0) => (v == null || Number.isNaN(Number(v)) ? null : Number(Number(v).toFixed(d)));
export const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
export const variance = (a, m = mean(a)) => a.reduce((s, v) => s + (v - m) ** 2, 0) / Math.max(1, a.length - 1);

// Difference between two groups of rallies that is too big to be chance (as a share of the first), or null.
export function realChange(a, b, atLeast) {
  if (a.length < 5 || b.length < 5) return null;
  const [ma, mb] = [mean(a), mean(b)];
  const se = Math.sqrt(variance(a, ma) / a.length + variance(b, mb) / b.length);
  const change = (mb - ma) / Math.max(ma, 1e-6);
  return Math.abs(mb - ma) > 2 * se && Math.abs(change) >= atLeast ? change : null;
}

// Which of two kinds of rallies was won more often, if the difference is too big to be chance.
export function wonMore(a, b) {
  if (a.length < 6 || b.length < 6) return null;
  const share = (rows) => rows.filter((r) => r.winner === 'you').length / rows.length;
  const [p, q] = [share(a), share(b)];
  const se = Math.sqrt((p * (1 - p)) / a.length + (q * (1 - q)) / b.length);
  if (Math.abs(p - q) < 0.25 || Math.abs(p - q) <= 1.6 * se) return null;
  return p > q ? 'first' : 'second';
}
