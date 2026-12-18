/** Deterministic mulberry32 PRNG returning next state and float in [0, 1). */
export function nextRandom(state: number): { readonly state: number; readonly value: number } {
  const next = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(next ^ (next >>> 15), 1 | next);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { state: next >>> 0, value };
}

export function randomRange(
  state: number,
  min: number,
  max: number,
): { readonly state: number; readonly value: number } {
  const res = nextRandom(state);
  return { state: res.state, value: min + (max - min) * res.value };
}

export function randomInt(
  state: number,
  minInclusive: number,
  maxInclusive: number,
): { readonly state: number; readonly value: number } {
  const res = nextRandom(state);
  const span = Math.max(1, maxInclusive - minInclusive + 1);
  return { state: res.state, value: minInclusive + Math.floor(res.value * span) };
}
