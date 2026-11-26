export function quantile(values, q) {
  const sorted = values.slice().sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))))];
}

const erf = (x) => { const t = 1 / (1 + 0.3275911 * x); return 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); };
// Mann-Whitney U, two-sided, normal approximation with tie correction
export function rankTest(a, b) {
  const all = a.map((v) => [v, 0]).concat(b.map((v) => [v, 1])).sort((x, y) => x[0] - y[0]), n = all.length;
  let rankSum = 0, ties = 0;
  for (let i = 0; i < n;) {
    let j = i;
    while (j < n && all[j][0] === all[i][0]) j++;
    const rank = (i + j + 1) / 2;
    for (let k = i; k < j; k++) if (all[k][1] === 0) rankSum += rank;
    ties += (j - i) ** 3 - (j - i);
    i = j;
  }
  const n1 = a.length, n2 = b.length, sd = Math.sqrt(n1 * n2 / 12 * ((n + 1) - ties / (n * (n - 1))));
  const z = sd ? (rankSum - n1 * (n1 + 1) / 2 - n1 * n2 / 2) / sd : 0;
  return 2 * (1 - 0.5 * (1 + erf(Math.abs(z) / Math.SQRT2)));
}

function logChoose(n, k) {
  let log = 0;
  for (let i = 1; i <= Math.min(k, n - k); i++) log += Math.log((n - i + 1) / i);
  return log;
}

// Two-sided Fisher exact test. Clear rates often sit at 0% or 100%.
export function clearRateTest(a, n1, b, n2) {
  const wins = a + b;
  const logTotal = logChoose(n1 + n2, wins);
  const logP = (x) => logChoose(n1, x) + logChoose(n2, wins - x) - logTotal;
  const observed = logP(a);
  let p = 0;
  for (let x = Math.max(0, wins - n2); x <= Math.min(n1, wins); x++) {
    const log = logP(x);
    if (log <= observed + 1e-10) p += Math.exp(log);
  }
  return Math.min(1, p);
}
