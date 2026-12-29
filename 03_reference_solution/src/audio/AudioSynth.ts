import type { SimEvent } from '../sim/types';

/**
 * Zero-asset procedural Web Audio synthesizer.
 * Covers all combat, reinforcement, and state-transition cues;
 * gracefully no-ops in headless browsers or restricted audio contexts without throwing.
 */
export class AudioSynth {
  private ctx: AudioContext | null = null;
  public muted = false;
  private lastHitSoundMs = 0;

  public unlock(): void {
    if (this.muted) return;
    try {
      const AudioCtor =
        window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;
      if (!this.ctx) {
        this.ctx = new AudioCtor();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => undefined);
      }
    } catch {
      this.ctx = null;
    }
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (!this.muted) {
      this.unlock();
    }
    return this.muted;
  }

  public playEvents(events: SimEvent[]): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const nowMs = performance.now();
    for (const ev of events) {
      switch (ev.type) {
        case 'shot':
          if (ev.weaponId === 'rail') this.tone(720, 170, 0.2, 'sawtooth', 0.08);
          else if (ev.weaponId === 'scatter') this.tone(220, 70, 0.12, 'square', 0.07);
          else this.tone(520, 310, 0.06, 'triangle', 0.05);
          break;
        case 'enemy_shot':
          this.tone(320, 190, 0.07, 'sine', 0.03);
          break;
        case 'hit':
          if (nowMs - this.lastHitSoundMs >= 45) {
            this.lastHitSoundMs = nowMs;
            this.tone(420, 260, 0.045, 'triangle', 0.035);
          }
          break;
        case 'dash':
          this.tone(260, 740, 0.14, 'sine', 0.07);
          break;
        case 'kill':
          this.tone(360, 120, 0.15, 'sawtooth', 0.07);
          break;
        case 'pickup':
          this.tone(520, 880, 0.16, 'sine', 0.07);
          break;
        case 'player_hit':
          this.tone(150, 60, 0.18, 'square', 0.09);
          break;
        case 'spawn_telegraph':
          this.tone(220, 330, 0.14, 'sine', 0.035);
          break;
        case 'wave_clear':
          this.tone(480, 780, 0.24, 'triangle', 0.065);
          break;
        case 'wave_start':
          this.tone(440, 660, 0.22, 'triangle', 0.06);
          break;
        case 'victory':
          this.tone(523, 1046, 0.35, 'triangle', 0.09);
          break;
        case 'gameover':
          this.tone(240, 80, 0.4, 'sawtooth', 0.09);
          break;
        default:
          break;
      }
    }
  }

  private tone(
    startFreq: number,
    endFreq: number,
    durationSec: number,
    type: OscillatorType,
    volume: number
  ): void {
    if (!this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(startFreq, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + durationSec);
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + durationSec);
    } catch {
      // Ignore audio errors on restricted devices
    }
  }
}
