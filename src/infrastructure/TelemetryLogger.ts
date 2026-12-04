export interface TelemetryEvent {
  readonly timestampMs: number;
  readonly kind: 'select' | 'cancel' | 'cast_ok' | 'cast_fail' | 'ui_blocked';
  readonly message: string;
}

export class TelemetryLogger {
  private readonly events: TelemetryEvent[] = [];
  private readonly maxEvents = 50;

  record(kind: TelemetryEvent['kind'], message: string): TelemetryEvent {
    const evt: TelemetryEvent = {
      timestampMs: Date.now(),
      kind,
      message,
    };
    this.events.push(evt);
    if (this.events.length > this.maxEvents) {
      this.events.shift();
    }
    return evt;
  }

  getRecent(limit = 10): readonly TelemetryEvent[] {
    return this.events.slice(-limit);
  }
}
