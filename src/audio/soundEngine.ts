export type SfxKind = 'coin' | 'bell' | 'sail' | 'hammer' | 'bump' | 'alert' | 'click' | 'cannon' | 'clash' | 'fanfare';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private ambienceGain: GainNode | null = null;
  private ambienceStarted = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ambienceGain && this.ctx) {
      this.ambienceGain.gain.setTargetAtTime(muted ? 0 : 0.035, this.ctx.currentTime, 0.2);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    if (!this.muted) {
      this.unlock();
    }
    return this.muted;
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.ambienceStarted) return;
    this.ambienceStarted = true;
    this.startSeaAmbience(ctx);
  }

  private startSeaAmbience(ctx: AudioContext): void {
    // Filtered noise modulated by a slow LFO creates gentle Mediterranean wave ambience.
    const bufferSize = ctx.sampleRate * 4;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.02 * white) / 1.02;
      data[i] = lastOut * 2.2;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.14;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 180;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : 0.035;
    this.ambienceGain = master;

    noise.connect(filter);
    filter.connect(master);
    master.connect(ctx.destination);

    noise.start();
    lfo.start();
  }

  public play(kind: SfxKind): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    switch (kind) {
      case 'coin': {
        this.tone(ctx, now, 1180, 1560, 0.08, 'triangle', 0.08);
        this.tone(ctx, now + 0.06, 1560, 2080, 0.14, 'sine', 0.06);
        break;
      }
      case 'bell': {
        this.tone(ctx, now, 587, 585, 0.55, 'sine', 0.09);
        this.tone(ctx, now, 1174, 1170, 0.35, 'triangle', 0.04);
        break;
      }
      case 'sail': {
        this.noiseBurst(ctx, now, 0.28, 420, 0.07);
        break;
      }
      case 'hammer': {
        this.tone(ctx, now, 220, 95, 0.09, 'square', 0.05);
        this.tone(ctx, now + 0.12, 240, 100, 0.09, 'square', 0.05);
        break;
      }
      case 'bump': {
        this.tone(ctx, now, 125, 58, 0.16, 'sine', 0.09);
        break;
      }
      case 'alert': {
        this.tone(ctx, now, 440, 392, 0.14, 'triangle', 0.07);
        this.tone(ctx, now + 0.15, 349, 329, 0.22, 'triangle', 0.06);
        break;
      }
      case 'click': {
        this.tone(ctx, now, 620, 480, 0.035, 'triangle', 0.03);
        break;
      }
      case 'cannon': {
        this.noiseBurst(ctx, now, 0.28, 190, 0.16);
        this.tone(ctx, now, 110, 42, 0.24, 'sine', 0.14);
        break;
      }
      case 'clash': {
        this.noiseBurst(ctx, now, 0.14, 1400, 0.1);
        this.tone(ctx, now, 520, 260, 0.12, 'sawtooth', 0.06);
        break;
      }
      case 'fanfare': {
        this.tone(ctx, now, 523, 523, 0.16, 'triangle', 0.09);
        this.tone(ctx, now + 0.12, 659, 659, 0.18, 'triangle', 0.09);
        this.tone(ctx, now + 0.24, 784, 784, 0.34, 'triangle', 0.11);
        break;
      }
    }
  }

  private tone(
    ctx: AudioContext,
    startTime: number,
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), startTime + duration);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private noiseBurst(
    ctx: AudioContext,
    startTime: number,
    duration: number,
    cutoff: number,
    volume: number,
  ): void {
    const size = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, size, ctx.sampleRate);
    const ch = buffer.getChannelData(0);
    for (let i = 0; i < size; i++) ch[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(cutoff, startTime);
    filter.Q.value = 1.1;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(startTime);
  }
}

export const soundEngine = new SoundEngine();
