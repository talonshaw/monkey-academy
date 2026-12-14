import type { SfxName } from '../core/sfx';

/**
 * 音效：沿用原版 WebAudio 合成音（无外部音频资源）。
 * 浏览器要求用户手势后才能播放，因此对外暴露 unlock()。
 */
export class SoundPlayer {
  private ctx: AudioContext | null = null;
  private enabled: boolean;

  constructor(enabled = true) {
    this.enabled = enabled;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  /** 首次用户手势时调用，解锁 AudioContext */
  unlock(): void {
    const ctx = this.context();
    if (ctx && ctx.state === 'suspended') void ctx.resume();
  }

  play(name: SfxName): void {
    if (!this.enabled) return;
    switch (name) {
      case 'ok':
        this.beep(523, 0.1, 'triangle', 0.22, 0);
        this.beep(659, 0.1, 'triangle', 0.22, 0.08);
        this.beep(784, 0.14, 'triangle', 0.22, 0.16);
        break;
      case 'bad':
        this.beep(220, 0.18, 'sawtooth', 0.18, 0);
        this.beep(160, 0.22, 'sawtooth', 0.18, 0.1);
        break;
      case 'redraw':
        this.beep(700, 0.08, 'triangle', 0.2, 0);
        this.beep(900, 0.1, 'triangle', 0.2, 0.07);
        this.beep(1100, 0.14, 'triangle', 0.2, 0.14);
        break;
      case 'smack':
        this.beep(120, 0.16, 'square', 0.3, 0);
        this.beep(90, 0.22, 'square', 0.25, 0.12);
        break;
      case 'lose':
        this.beep(300, 0.1, 'square', 0.15, 0.2);
        this.beep(200, 0.12, 'square', 0.15, 0.28);
        break;
      case 'expectant':
        this.beep(520, 0.1, 'triangle', 0.18, 0);
        this.beep(380, 0.14, 'triangle', 0.18, 0.1);
        break;
      case 'faint':
        this.beep(180, 0.2, 'sawtooth', 0.25, 0);
        this.beep(110, 0.24, 'sawtooth', 0.22, 0.16);
        this.beep(60, 0.34, 'sine', 0.2, 0.34);
        break;
      case 'normal':
        this.beep(600, 0.09, 'triangle', 0.18, 0);
        this.beep(820, 0.12, 'triangle', 0.18, 0.08);
        break;
      case 'click':
        this.beep(330, 0.05, 'square', 0.1);
        break;
    }
  }

  private context(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    this.ctx = new Ctor();
    return this.ctx;
  }

  private beep(freq: number, duration: number, type: OscillatorType, volume: number, when = 0): void {
    const ctx = this.context();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    osc.connect(gain);
    gain.connect(ctx.destination);
    const start = ctx.currentTime + when;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }
}
