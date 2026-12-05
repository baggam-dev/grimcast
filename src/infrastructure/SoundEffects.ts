export type BgmTrack = 'none' | 'title' | 'battle' | 'boss';

interface BgmPattern {
  readonly stepMs: number;
  readonly leadWave: OscillatorType;
  readonly bassWave: OscillatorType;
  readonly leadHz: readonly number[];
  readonly bassHz: readonly number[];
}

// Atmospheric dark-fantasy minor chiptune loops (D minor / Phrygian)
const BGM_PATTERNS: Record<Exclude<BgmTrack, 'none'>, BgmPattern> = {
  title: {
    stepMs: 360,
    leadWave: 'triangle',
    bassWave: 'sine',
    leadHz: [293.66, 0, 349.23, 440, 392, 0, 349.23, 329.63, 293.66, 0, 440, 523.25, 493.88, 0, 440, 349.23],
    bassHz: [73.42, 0, 0, 0, 87.31, 0, 0, 0, 65.41, 0, 0, 0, 82.41, 0, 73.42, 0],
  },
  battle: {
    stepMs: 210,
    leadWave: 'square',
    bassWave: 'triangle',
    leadHz: [293.66, 349.23, 440, 349.23, 523.25, 440, 392, 349.23, 329.63, 392, 440, 392, 349.23, 329.63, 293.66, 0],
    bassHz: [146.83, 0, 146.83, 0, 174.61, 0, 174.61, 0, 130.81, 0, 130.81, 0, 164.81, 0, 146.83, 110],
  },
  boss: {
    stepMs: 165,
    leadWave: 'sawtooth',
    bassWave: 'square',
    leadHz: [293.66, 311.13, 440, 311.13, 587.33, 523.25, 440, 311.13, 293.66, 349.23, 440, 523.25, 587.33, 440, 392, 311.13],
    bassHz: [73.42, 73.42, 0, 77.78, 87.31, 0, 73.42, 0, 65.41, 65.41, 0, 73.42, 82.41, 87.31, 77.78, 73.42],
  },
};

/**
 * Lightweight procedural WebAudio SFX & 3-track dark-fantasy chiptune BGM engine.
 * Automatically unlocks on first user gesture and fails silently in headless browsers.
 */
export class SoundEffects {
  private ctx: AudioContext | null = null;
  private muted = false;
  private volume = 0.8;
  private bgmMuted = false;
  private bgmVolume = 0.45;
  private currentTrack: BgmTrack = 'none';
  private bgmStep = 0;
  private bgmTimer: number | null = null;

  unlock(): void {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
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
    this.ensureBgmLoop();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
  }

  setBgmMuted(muted: boolean): void {
    this.bgmMuted = muted;
  }

  setBgmVolume(volume: number): void {
    this.bgmVolume = Math.max(0, Math.min(1, volume));
  }

  setBgmTrack(track: BgmTrack): void {
    if (this.currentTrack === track) return;
    this.currentTrack = track;
    this.bgmStep = 0;
    this.stopBgmTimer();
    this.ensureBgmLoop();
  }

  private stopBgmTimer(): void {
    if (this.bgmTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  private ensureBgmLoop(): void {
    if (typeof window === 'undefined') return;
    if (this.currentTrack === 'none' || this.bgmTimer !== null) return;
    const pattern = BGM_PATTERNS[this.currentTrack];
    this.bgmTimer = window.setInterval(() => {
      if (this.bgmMuted || this.bgmVolume <= 0 || !this.ctx || this.ctx.state !== 'running') {
        return;
      }
      const idx = this.bgmStep % pattern.leadHz.length;
      this.bgmStep++;
      const lead = pattern.leadHz[idx];
      const bass = pattern.bassHz[idx];
      const durSec = (pattern.stepMs / 1000) * 0.85;
      if (lead > 0) {
        this.playBgmVoice(lead, durSec, pattern.leadWave, 0.026 * this.bgmVolume);
      }
      if (bass > 0) {
        this.playBgmVoice(bass, durSec * 1.15, pattern.bassWave, 0.036 * this.bgmVolume);
      }
    }, pattern.stepMs);
  }

  private playBgmVoice(
    freq: number,
    durationSec: number,
    type: OscillatorType,
    gainPeak: number,
  ): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(type === 'sawtooth' ? 1100 : 1450, now);

      gain.gain.setValueAtTime(0.0008, now);
      gain.gain.linearRampToValueAtTime(Math.max(0.001, gainPeak), now + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + durationSec);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + durationSec + 0.02);
    } catch {
      // Ignore audio errors in restricted environments
    }
  }

  playTone(
    freq: number,
    endFreq: number,
    durationSec: number,
    type: OscillatorType = 'triangle',
    gainPeak = 0.08,
  ): void {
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

  playInferno(): void {
    this.playTone(190, 60, 0.34, 'sawtooth', 0.11);
    setTimeout(() => this.playTone(320, 110, 0.24, 'square', 0.07), 55);
  }

  playFrost(): void {
    this.playTone(880, 520, 0.16, 'triangle', 0.07);
  }

  playShield(): void {
    this.playTone(330, 550, 0.2, 'sine', 0.08);
  }

  playHeal(): void {
    this.playTone(523, 659, 0.16, 'sine', 0.08);
    setTimeout(() => this.playTone(659, 1046, 0.24, 'triangle', 0.08), 85);
  }

  playReflect(): void {
    this.playTone(540, 1080, 0.18, 'triangle', 0.09);
  }

  playCombo(): void {
    this.playTone(587, 880, 0.16, 'triangle', 0.08);
    setTimeout(() => this.playTone(880, 1175, 0.22, 'sine', 0.07), 90);
  }

  playEnemyDie(): void {
    this.playTone(220, 75, 0.2, 'square', 0.07);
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
