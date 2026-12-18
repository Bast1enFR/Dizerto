// Période médiane entre kicks (ms), ramenée entre 80 et 180 BPM
export function estimatePeriod(onsets: number[]): number {
  if (onsets.length < 4) return 0;
  const iv: number[] = [];
  for (let i = 1; i < onsets.length; i++) {
    let d = onsets[i] - onsets[i - 1];
    if (d <= 0) continue;
    while (d < 333) d *= 2;
    while (d > 750) d /= 2;
    iv.push(d);
  }
  if (iv.length < 3) return 0;
  iv.sort((a, b) => a - b);
  return iv[Math.floor(iv.length / 2)];
}
