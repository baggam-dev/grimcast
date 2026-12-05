/**
 * Lightweight procedural WebAudio feedback cues for Stage B combat.
 * Automatically unlocks on first user gesture and fails silently in headless browsers.
 */
export class SoundEffects {
  private ctx: AudioContext | null = null;
  private muted = false;
  private volume = 0.8;

  unlock(): void {
    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
      } catch {
        return;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
  }

  playTone(freq: number, endFreq: number, durationSec: number, type: OscillatorType = 'triangle', gainPeak = 0.08): void {
    if (this.muted || this.volume <= 0 || !this.ctx || this.ctx.state !== 'running') return;
    try {
      const scaledPeak = Math.max(0.002, gainPeak * this.volume);
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + durationSec);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(scaledPeak, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + durationSec + 0.02);
    } catch {
      // Ignore audio errors in restricted environments
    }
  }

  playSelect(): void {
    this.playTone(520, 660, 0.06, 'sine', 0.05);
  }

  playFireball(): void {
    this.playTone(260, 95, 0.22, 'sawtooth', 0.08);
  }

  playFrost(): void {
    this.playTone(880, 520, 0.16, 'triangle', 0.07);
  }

  playShield(): void {
    this.playTone(330, 550, 0.2, 'sine', 0.08);
  }

  playEnemyHit(hpLost: number): void {
    if (hpLost > 0) {
      this.playTone(130, 55, 0.22, 'sawtooth', 0.11);
    } else {
      this.playTone(300, 180, 0.14, 'square', 0.06);
    }
  }

  playVictory(): void {
    this.playTone(440, 660, 0.18, 'triangle', 0.08);
    setTimeout(() => this.playTone(660, 880, 0.28, 'triangle', 0.08), 140);
  }
}
