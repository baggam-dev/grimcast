/**
 * Deterministic Mulberry32 PRNG for reproducible shuffles and replays.
 * Never touches Math.random().
 */
export class SeededRng {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
    if (this.state === 0) {
      this.state = 0x6d2b79f5;
    }
  }

  /** Returns a float in [0, 1). */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Returns an integer in [0, maxInclusive]. */
  nextIntInclusive(maxInclusive: number): number {
    if (maxInclusive <= 0) return 0;
    return Math.floor(this.next() * (maxInclusive + 1));
  }

  /** Unbiased in-place Fisher-Yates shuffle using inclusive upper bound. */
  shuffle<T>(items: T[]): T[] {
    for (let i = items.length - 1; i > 0; i--) {
      const j = this.nextIntInclusive(i);
      const tmp = items[i];
      items[i] = items[j];
      items[j] = tmp;
    }
    return items;
  }

  getState(): number {
    return this.state;
  }
}
