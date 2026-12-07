import {
  logicalGroundDistance,
  type LogicalPos,
} from '../spatial/BattleProjectionMath.ts';

export type FieldZoneKind = 'oil' | 'fire' | 'tornado' | 'poison';

export interface FieldZone {
  readonly id: number;
  kind: FieldZoneKind;
  readonly x: number;
  readonly d: number;
  readonly radius: number;
  remainingTicks: number;
  burnTickCounter: number;
  readonly dps?: number;
}

export interface IgnitionResult {
  readonly ignitedZones: readonly FieldZone[];
}

export const OIL_DURATION_TICKS = 210; // 7.0s
export const FIRE_DURATION_TICKS = 135; // 4.5s
export const TORNADO_DURATION_TICKS = 75; // 2.5s
export const POISON_DURATION_TICKS = 180; // 6.0s
export const FIRE_BURN_INTERVAL_TICKS = 18; // 0.6s
export const POISON_PULSE_INTERVAL_TICKS = 15; // 0.5s
export const FIRE_IGNITION_BURST_DAMAGE = 12;
export const FIRE_BURN_TICK_DAMAGE = 6;
export const OIL_SLOW_FACTOR = 0.25;

/**
 * Pure domain floor field manager for Oil, Ignited Fire, Tornado, and Poison zones.
 * All distance checks use logicalGroundDistance for 1:1 parity with 3D floor circles.
 */
export class FieldEffectSystem {
  public readonly zones: FieldZone[] = [];
  private nextZoneId = 1;

  spawnZone(
    kind: FieldZoneKind,
    pos: LogicalPos,
    radius: number,
    durationTicks?: number,
    dps?: number,
  ): FieldZone {
    const defaultDuration =
      kind === 'oil'
        ? OIL_DURATION_TICKS
        : kind === 'fire'
          ? FIRE_DURATION_TICKS
          : kind === 'poison'
            ? POISON_DURATION_TICKS
            : TORNADO_DURATION_TICKS;

    const zone: FieldZone = {
      id: this.nextZoneId++,
      kind,
      x: pos.x,
      d: pos.d,
      radius,
      remainingTicks: durationTicks ?? defaultDuration,
      burnTickCounter: 0,
      dps,
    };
    this.zones.push(zone);
    return zone;
  }

  /**
   * Ignites any oil zone overlapping the given fire impact circle,
   * converting it in-place into a blazing fire zone.
   */
  tryIgniteAt(impactPos: LogicalPos, impactRadius: number): IgnitionResult {
    const ignited: FieldZone[] = [];
    for (const zone of this.zones) {
      if (zone.kind !== 'oil') continue;
      const dist = logicalGroundDistance(impactPos, { x: zone.x, d: zone.d });
      if (dist <= zone.radius + impactRadius) {
        zone.kind = 'fire';
        zone.remainingTicks = FIRE_DURATION_TICKS;
        zone.burnTickCounter = 0;
        ignited.push(zone);
      }
    }
    return { ignitedZones: ignited };
  }

  /** Advances zone timers and returns fire/poison zones that should pulse damage this tick. */
  stepTick(): { burnPulses: FieldZone[]; poisonPulses: FieldZone[] } {
    const burnPulses: FieldZone[] = [];
    const poisonPulses: FieldZone[] = [];

    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i];
      z.remainingTicks -= 1;

      if (z.kind === 'fire') {
        z.burnTickCounter += 1;
        if (z.burnTickCounter >= FIRE_BURN_INTERVAL_TICKS) {
          z.burnTickCounter = 0;
          burnPulses.push(z);
        }
      } else if (z.kind === 'poison') {
        z.burnTickCounter += 1;
        if (z.burnTickCounter >= POISON_PULSE_INTERVAL_TICKS) {
          z.burnTickCounter = 0;
          poisonPulses.push(z);
        }
      }

      if (z.remainingTicks <= 0) {
        this.zones.splice(i, 1);
      }
    }

    return { burnPulses, poisonPulses };
  }

  isInsideZone(pos: LogicalPos, zone: FieldZone): boolean {
    return logicalGroundDistance(pos, { x: zone.x, d: zone.d }) <= zone.radius;
  }

  clear(): void {
    this.zones.length = 0;
  }
}
