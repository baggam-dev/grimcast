import { TICK_RATE } from '../enemies/EnemyStateMachine.ts';

export const FIXED_DT_SEC = 1 / TICK_RATE;
export const MAX_STEPS_PER_FRAME = 5;

/**
 * Deterministic 30Hz fixed-timestep accumulator.
 * Pauses cleanly without losing state or advancing simulation ticks.
 */
export class BattleClock {
  private accumulatorSec = 0;
  private paused = false;
  private totalTicks = 0;

  isPaused(): boolean {
    return this.paused;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.accumulatorSec = 0;
    }
  }

  getTotalTicks(): number {
    return this.totalTicks;
  }

  getElapsedSec(): number {
    return this.totalTicks * FIXED_DT_SEC;
  }

  /**
   * Advances the accumulator by dtSec and invokes stepFn for each 30Hz tick.
   * Returns number of ticks executed and interpolation alpha in [0, 1).
   */
  advance(dtSec: number, stepFn: (tick: number) => void): { steps: number; alpha: number } {
    if (this.paused) {
      return { steps: 0, alpha: 0 };
    }

    const clampedDt = Math.min(Math.max(dtSec, 0), 0.1);
    this.accumulatorSec += clampedDt;

    let steps = 0;
    while (this.accumulatorSec >= FIXED_DT_SEC && steps < MAX_STEPS_PER_FRAME) {
      this.accumulatorSec -= FIXED_DT_SEC;
      this.totalTicks += 1;
      stepFn(this.totalTicks);
      steps += 1;
    }

    return {
      steps,
      alpha: this.accumulatorSec / FIXED_DT_SEC,
    };
  }
}
