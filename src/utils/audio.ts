/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  AetheriaBgmPlayer,
  getScreenBgmTrack,
  type BgmTrackId
} from './bgm';
import { AetheriaSpecialUltimateBgmPlayer } from './specialUltimateBgm';
import type { ImpactSoundTier } from './combatImpact';
import { shouldPlayMenuClick } from './menuPresentation';

export { getBgmVolumeMultiplierForDevice } from './bgm';

export const SPECIAL_ULTIMATE_BGM_NAME = 'Resonance of Aetheria';
export const SPECIAL_ULTIMATE_THEME_DURATION_MS = 9_000;

// Coordinates file-backed music with lightweight procedural combat SFX.
class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private impactCompressor: DynamicsCompressorNode | null = null;
  private impactNoiseBuffer: AudioBuffer | null = null;
  private lastImpactAt = -Infinity;
  private lastImpactPriority = -1;
  private lastMenuClickAt = -Infinity;
  private lastRejectionAt = -Infinity;
  private isMuted: boolean = false;
  private isMusicPlaying: boolean = false;
  private foreground = true;
  private readonly audioListeners = new Set<() => void>();
  public subscribe = (listener: () => void) => {
    this.audioListeners.add(listener);
    return () => { this.audioListeners.delete(listener); };
  };
  private bgmVolScale: number = 1.0;
  private sfxVolScale: number = 1.0;

  constructor() {
    // Lazy initialisation inside user interaction
  }

  private init() {
    if (this.ctx) return;
    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      this.ctx = new AudioContextClass();
      
      // Setup gain structure
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.isMuted ? 0 : 0.8;
      this.masterGain.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxVolScale * 0.5; // Scaled SFX
      this.sfxGain.connect(this.masterGain);

      this.impactCompressor = this.ctx.createDynamicsCompressor();
      this.impactCompressor.threshold.value = -18;
      this.impactCompressor.knee.value = 12;
      this.impactCompressor.ratio.value = 6;
      this.impactCompressor.attack.value = 0.003;
      this.impactCompressor.release.value = 0.12;
      this.impactCompressor.connect(this.sfxGain);

      const noiseLength = Math.floor(this.ctx.sampleRate * 0.18);
      this.impactNoiseBuffer = this.ctx.createBuffer(1, noiseLength, this.ctx.sampleRate);
      const noiseData = this.impactNoiseBuffer.getChannelData(0);
      for (let i = 0; i < noiseLength; i += 1) {
        noiseData[i] = (Math.random() * 2 - 1) * (1 - (i / noiseLength));
      }

    } catch (e) {
      console.warn("Web Audio API not supported", e);
    }
  }

  public resume() {
    if (!this.foreground) return;
    this.init();
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => { /* Retry on the next interaction. */ });
    }
  }

  public setMute(muted: boolean) {
    this.isMuted = muted;
    this.audioListeners.forEach(listener => listener());
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.value = muted ? 0 : 0.8;
    }
  }

  public getMuteState() {
    return this.isMuted;
  }

  public getMusicState() {
    return this.isMusicPlaying;
  }

  // The menu shows the saved preference before the browser permits playback.
  public restoreMusicPreference(enabled: boolean) {
    this.isMusicPlaying = enabled;
    this.audioListeners.forEach(listener => listener());
  }

  public setBgmVolume(scale: number) {
    this.bgmVolScale = scale;
    AetheriaBgmPlayer.setVolume(scale);
    AetheriaSpecialUltimateBgmPlayer.setVolume(scale);
  }

  public setSfxVolume(scale: number) {
    this.sfxVolScale = scale;
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setValueAtTime(scale * 0.5, this.ctx.currentTime);
    }
  }

  public getBgmVolume() {
    return this.bgmVolScale;
  }

  public getSfxVolume() {
    return this.sfxVolScale;
  }

  public pauseCombatTheme() {
    AetheriaBgmPlayer.duck(0, 450);
  }

  public resumeCombatTheme() {
    AetheriaBgmPlayer.duck(1, 850);
  }

  public prepareSpecialUltimateTheme() {
    if (this.isMusicPlaying && this.bgmVolScale > 0 && navigator.onLine !== false) {
      AetheriaSpecialUltimateBgmPlayer.preload();
    }
  }

  public playSpecialUltimateTheme() {
    this.resume();
    if (!this.foreground || !this.isMusicPlaying || this.bgmVolScale === 0 || navigator.onLine === false) return;
    this.pauseCombatTheme();
    AetheriaSpecialUltimateBgmPlayer.play();
  }

  public pauseSpecialUltimateTheme() {
    AetheriaSpecialUltimateBgmPlayer.pause();
  }

  public resumeSpecialUltimateTheme() {
    if (this.foreground && this.isMusicPlaying && navigator.onLine !== false) AetheriaSpecialUltimateBgmPlayer.resume();
  }

  public stopSpecialUltimateTheme(resumeCombat: boolean = true) {
    AetheriaSpecialUltimateBgmPlayer.stop();
    // Unmounting during a cutscene must not leave the next screen ducked.
    AetheriaBgmPlayer.duck(1, resumeCombat ? 850 : 0);
  }

  public changeBgmForScreen(screen: string) {
    AetheriaBgmPlayer.setBaseTrack(getScreenBgmTrack(screen));
  }

  public updateConnection(online: boolean) {
    AetheriaBgmPlayer.setOnline(online);
    if (!online) this.stopSpecialUltimateTheme(false);
  }

  public updateVisibility(visible: boolean) {
    this.foreground = visible;
    AetheriaBgmPlayer.setVisible(visible);
    if (!visible) {
      this.pauseSpecialUltimateTheme();
      if (this.ctx?.state === 'running') void this.ctx.suspend().catch(() => {});
    } else if (this.ctx?.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  public retryMusicPlayback() {
    if (this.isMusicPlaying) AetheriaBgmPlayer.retryPlayback();
  }

  public setBgmContext(track: BgmTrackId | null) {
    AetheriaBgmPlayer.setBaseTrack(track);
  }

  public setBossFightActive(active: boolean) {
    AetheriaBgmPlayer.setBossFightActive(active);
  }

  // --- PLAY PROCEDURAL SFX ---

  public playSummonSwoop(maxRarity: number) {
    this.resume();
    if (!this.foreground || !this.ctx || this.isMuted) return;

    const duration = maxRarity >= 5 ? 2.5 : maxRarity === 4 ? 1.8 : 1.2;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(80, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(maxRarity >= 5 ? 1800 : maxRarity === 4 ? 1200 : 800, this.ctx.currentTime + duration);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(150, this.ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(3000, this.ctx.currentTime + duration);

    gain.gain.setValueAtTime(0.01, this.ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.3, this.ctx.currentTime + duration * 0.8);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain!);

    osc.start();
    osc.stop(this.ctx.currentTime + duration);
  }

  public playSummonExplosion(maxRarity: number) {
    this.resume();
    if (!this.foreground || !this.ctx || this.isMuted) return;

    const duration = maxRarity >= 5 ? 2.0 : maxRarity === 4 ? 1.4 : 0.8;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(160, this.ctx.currentTime);
    osc1.frequency.exponentialRampToValueAtTime(30, this.ctx.currentTime + duration);

    osc2.type = 'sawtooth';
    osc2.frequency.setValueAtTime(maxRarity >= 5 ? 300 : 200, this.ctx.currentTime);
    osc2.frequency.exponentialRampToValueAtTime(20, this.ctx.currentTime + duration * 0.5);

    gain.gain.setValueAtTime(0.5, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(this.sfxGain!);

    osc1.start();
    osc2.start();
    osc1.stop(this.ctx.currentTime + duration);
    osc2.stop(this.ctx.currentTime + duration);

    // If 5-star, add a high bell resonance chime for legendary impact
    if (maxRarity >= 5) {
      const playBell = (freq: number, delay: number) => {
        if (!this.ctx) return;
        const bOsc = this.ctx.createOscillator();
        const bGain = this.ctx.createGain();
        bOsc.type = 'sine';
        bOsc.frequency.setValueAtTime(freq, this.ctx.currentTime + delay);
        bGain.gain.setValueAtTime(0.3, this.ctx.currentTime + delay);
        bGain.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + delay + 1.2);
        bOsc.connect(bGain);
        bGain.connect(this.sfxGain!);
        bOsc.start(this.ctx.currentTime + delay);
        bOsc.stop(this.ctx.currentTime + delay + 1.2);
      };
      playBell(880, 0.05);
      playBell(1100, 0.15);
      playBell(1320, 0.25);
    }
  }

  public playClick(cue: 'click' | 'confirm' | 'cancel' = 'click') {
    const now = performance.now();
    if (!shouldPlayMenuClick(now, this.lastMenuClickAt)) return;
    this.lastMenuClickAt = now;
    this.resume();
    if (!this.foreground || !this.ctx || this.isMuted) return;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    
    osc.type = 'sine';
    const [from, to, duration] = cue === 'confirm' ? [660, 1047, 0.13] : cue === 'cancel' ? [580, 370, 0.09] : [800, 1200, 0.08];
    osc.frequency.setValueAtTime(from, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(to, this.ctx.currentTime + duration);

    gain.gain.setValueAtTime(0.06, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);

    osc.connect(gain);
    gain.connect(this.sfxGain!);
    osc.start();
    osc.stop(this.ctx.currentTime + duration + 0.02);
  }

  public playRejectedAction() {
    const now = performance.now();
    if (now - this.lastRejectionAt < 240 || !this.foreground || this.isMuted || this.sfxVolScale <= 0) return;
    this.lastRejectionAt = now;
    this.resume();
    if (!this.ctx || !this.sfxGain) return;
    const start = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, start);
    osc.frequency.exponentialRampToValueAtTime(270, start + 0.13);
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(0.085, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.15);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(start);
    osc.stop(start + 0.16);
  }

  public playSlash() {
    this.resume();
    if (!this.foreground || !this.ctx || this.isMuted) return;

    // Synthesize friction noise slash via rapid sawtooth swept frequency
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(300, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(900, this.ctx.currentTime + 0.12);

    gain.gain.setValueAtTime(0.2, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.12);

    osc.connect(gain);
    gain.connect(this.sfxGain!);
    osc.start();
    osc.stop(this.ctx.currentTime + 0.12);
  }

  public playHit() {
    this.resume();
    if (!this.foreground || !this.ctx || this.isMuted) return;

    // Heavy crash impact
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(150, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(40, this.ctx.currentTime + 0.15);

    osc2.type = 'sawtooth';
    osc2.frequency.setValueAtTime(220, this.ctx.currentTime);
    osc2.frequency.exponentialRampToValueAtTime(60, this.ctx.currentTime + 0.1);

    gain.gain.setValueAtTime(0.4, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.15);

    osc.connect(gain);
    osc2.connect(gain);
    gain.connect(this.sfxGain!);

    osc.start();
    osc2.start();
    osc.stop(this.ctx.currentTime + 0.15);
    osc2.stop(this.ctx.currentTime + 0.15);
  }

  public playCombatImpact(tier: ImpactSoundTier, element: string, isCritical: boolean = false) {
    this.resume();
    if (!this.foreground || !this.ctx || !this.impactCompressor || !this.impactNoiseBuffer || this.isMuted) return;

    const priority: Record<ImpactSoundTier, number> = {
      light: 0,
      heavy: 1,
      shield: 2,
      critical: 3,
      boss: 4,
    };
    const nowMs = performance.now();
    const throttleMs = tier === 'light' ? 30 : 45;
    if (nowMs - this.lastImpactAt < throttleMs && priority[tier] <= this.lastImpactPriority) return;
    this.lastImpactAt = nowMs;
    this.lastImpactPriority = priority[tier];

    const config: Record<ImpactSoundTier, { frequency: number; gain: number; duration: number; noise: number }> = {
      light: { frequency: 190, gain: 0.12, duration: 0.08, noise: 0.035 },
      heavy: { frequency: 135, gain: 0.19, duration: 0.12, noise: 0.06 },
      shield: { frequency: 310, gain: 0.17, duration: 0.15, noise: 0.075 },
      critical: { frequency: 225, gain: 0.22, duration: 0.16, noise: 0.08 },
      boss: { frequency: 90, gain: 0.26, duration: 0.2, noise: 0.09 },
    };
    const elementPitch: Record<string, number> = {
      Pyro: 1.08,
      Hydro: 0.96,
      Cryo: 1.15,
      Electro: 1.22,
      Anemo: 1.04,
      Geo: 0.84,
      Dendro: 0.92,
    };
    const values = config[tier];
    const currentTime = this.ctx.currentTime;
    const destination = this.impactCompressor;

    const body = this.ctx.createOscillator();
    const bodyGain = this.ctx.createGain();
    body.type = tier === 'shield' ? 'triangle' : 'sine';
    body.frequency.setValueAtTime(values.frequency * (elementPitch[element] ?? 1), currentTime);
    body.frequency.exponentialRampToValueAtTime(Math.max(35, values.frequency * 0.32), currentTime + values.duration);
    bodyGain.gain.setValueAtTime(values.gain, currentTime);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, currentTime + values.duration);
    body.connect(bodyGain);
    bodyGain.connect(destination);
    body.start(currentTime);
    body.stop(currentTime + values.duration);

    const noise = this.ctx.createBufferSource();
    const noiseFilter = this.ctx.createBiquadFilter();
    const noiseGain = this.ctx.createGain();
    noise.buffer = this.impactNoiseBuffer;
    noiseFilter.type = tier === 'shield' ? 'highpass' : 'bandpass';
    noiseFilter.frequency.value = tier === 'shield' ? 1800 : 720;
    noiseGain.gain.setValueAtTime(values.noise, currentTime);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, currentTime + values.duration * 0.75);
    noise.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(destination);
    noise.start(currentTime);
    noise.stop(currentTime + values.duration);

    if (isCritical || tier === 'critical' || tier === 'boss') {
      const accent = this.ctx.createOscillator();
      const accentGain = this.ctx.createGain();
      accent.type = 'triangle';
      accent.frequency.setValueAtTime(tier === 'boss' ? 360 : 720, currentTime);
      accent.frequency.exponentialRampToValueAtTime(tier === 'boss' ? 120 : 420, currentTime + 0.11);
      accentGain.gain.setValueAtTime(tier === 'boss' ? 0.1 : 0.075, currentTime);
      accentGain.gain.exponentialRampToValueAtTime(0.001, currentTime + 0.12);
      accent.connect(accentGain);
      accentGain.connect(destination);
      accent.start(currentTime);
      accent.stop(currentTime + 0.12);
    }
  }

  public playDodge() {
    this.resume();
    if (!this.foreground || !this.ctx || this.isMuted) return;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(600, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1800, this.ctx.currentTime + 0.15);

    gain.gain.setValueAtTime(0.15, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.15);

    osc.connect(gain);
    gain.connect(this.sfxGain!);
    osc.start();
    osc.stop(this.ctx.currentTime + 0.15);
  }

  public playParry() {
    this.resume();
    if (!this.foreground || !this.ctx || this.isMuted) return;

    // Metal shield clang: high triangle wave with fast decay
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(880, this.ctx.currentTime);
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(1240, this.ctx.currentTime);

    gain.gain.setValueAtTime(0.3, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.25);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(this.sfxGain!);

    osc1.start();
    osc2.start();
    osc1.stop(this.ctx.currentTime + 0.25);
    osc2.stop(this.ctx.currentTime + 0.25);
  }

  public playSkill() {
    this.resume();
    if (!this.foreground || !this.ctx || this.isMuted) return;

    // Beautiful resonance sweep
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(400, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1200, this.ctx.currentTime + 0.4);

    gain.gain.setValueAtTime(0.25, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.4);

    osc.connect(gain);
    gain.connect(this.sfxGain!);
    osc.start();
    osc.stop(this.ctx.currentTime + 0.4);
  }

  public playUltimate() {
    this.resume();
    if (!this.foreground || !this.ctx || this.isMuted) return;

    // Celestial roar boom
    const oscMajor = this.ctx.createOscillator();
    const oscSub = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    oscMajor.type = 'sawtooth';
    oscMajor.frequency.setValueAtTime(180, this.ctx.currentTime);
    oscMajor.frequency.exponentialRampToValueAtTime(50, this.ctx.currentTime + 0.8);

    oscSub.type = 'sine';
    oscSub.frequency.setValueAtTime(90, this.ctx.currentTime);
    oscSub.frequency.setValueAtTime(40, this.ctx.currentTime + 0.8);

    gain.gain.setValueAtTime(0.6, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.80);

    oscMajor.connect(gain);
    oscSub.connect(gain);
    gain.connect(this.sfxGain!);

    oscMajor.start();
    oscSub.start();
    oscMajor.stop(this.ctx.currentTime + 0.8);
    oscSub.stop(this.ctx.currentTime + 0.8);
  }

  public playSpecialUltimate() {
    this.playUltimate();
    if (!this.foreground || !this.ctx || this.isMuted) return;

    const playTone = (freq: number, delay: number) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, this.ctx!.currentTime + delay);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.8, this.ctx!.currentTime + delay + 0.45);

      gain.gain.setValueAtTime(0.001, this.ctx!.currentTime + delay);
      gain.gain.linearRampToValueAtTime(0.22, this.ctx!.currentTime + delay + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx!.currentTime + delay + 0.5);

      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(this.ctx!.currentTime + delay);
      osc.stop(this.ctx!.currentTime + delay + 0.52);
    };

    playTone(220, 0.08);
    playTone(330, 0.18);
    playTone(495, 0.28);
  }

  public playFinalHit(element: string = 'neutral') {
    this.resume();
    if (!this.foreground || !this.ctx || this.isMuted || !this.sfxGain) return;

    const frequencies: Record<string, number> = {
      Pyro: 165,
      Hydro: 196,
      Electro: 220,
      Cryo: 247,
      Dendro: 174,
      Anemo: 208,
      Geo: 147,
      neutral: 185,
    };
    const now = this.ctx.currentTime;
    const base = frequencies[element] ?? frequencies.neutral;
    const impact = this.ctx.createOscillator();
    const accent = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    impact.type = 'triangle';
    accent.type = 'sine';
    impact.frequency.setValueAtTime(base * 1.8, now);
    impact.frequency.exponentialRampToValueAtTime(base * 0.72, now + 0.13);
    accent.frequency.setValueAtTime(base * 3, now);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    impact.connect(gain);
    accent.connect(gain);
    gain.connect(this.sfxGain);
    impact.start(now);
    accent.start(now);
    impact.stop(now + 0.18);
    accent.stop(now + 0.11);
  }

  public playArtifactResonance(tier: 2 | 4) {
    this.resume();
    if (!this.foreground || !this.ctx || this.isMuted || !this.sfxGain) return;

    const now = this.ctx.currentTime;
    const notes = tier === 4 ? [392, 523.25, 659.25] : [392, 523.25];
    notes.forEach((frequency, index) => {
      const oscillator = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      const start = now + index * 0.055;
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(frequency, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(tier === 4 ? 0.13 : 0.09, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
      oscillator.connect(gain);
      gain.connect(this.sfxGain!);
      oscillator.start(start);
      oscillator.stop(start + 0.24);
    });
  }

  public playWaveClear() {
    this.resume();
    if (!this.foreground || !this.ctx || this.isMuted) return;

    // Positive major triad arpeggio
    const playNote = (freq: number, delay: number, dur: number) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, this.ctx!.currentTime + delay);
      
      gain.gain.setValueAtTime(0, this.ctx!.currentTime + delay);
      gain.gain.linearRampToValueAtTime(0.15, this.ctx!.currentTime + delay + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx!.currentTime + delay + dur);

      osc.connect(gain);
      gain.connect(this.sfxGain!);
      
      osc.start(this.ctx!.currentTime + delay);
      osc.stop(this.ctx!.currentTime + delay + dur);
    };

    // Notes: C5 (523Hz), E5 (659Hz), G5 (784Hz), C6 (1046Hz)
    playNote(523.25, 0.0, 0.3);
    playNote(659.25, 0.1, 0.3);
    playNote(783.99, 0.2, 0.3);
    playNote(1046.50, 0.3, 0.6);
  }

  public playLevelUp() {
    this.resume();
    if (!this.foreground || !this.ctx || this.isMuted) return;

    // Upward pentatonic scale: C5, D5, E5, G5, A5, C6, E6
    const playNote = (freq: number, delay: number, dur: number) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, this.ctx.currentTime + delay);
      
      gain.gain.setValueAtTime(0, this.ctx.currentTime + delay);
      gain.gain.linearRampToValueAtTime(0.25, this.ctx.currentTime + delay + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + delay + dur);

      osc.connect(gain);
      gain.connect(this.sfxGain!);
      
      osc.start(this.ctx.currentTime + delay);
      osc.stop(this.ctx.currentTime + delay + dur);
    };

    const freqs = [523.25, 587.33, 659.25, 783.99, 880.00, 1046.50, 1318.51];
    freqs.forEach((f, idx) => {
      playNote(f, idx * 0.08, 0.4);
    });
  }

  public playGameOver() {
    this.resume();
    if (!this.foreground || !this.ctx || this.isMuted) return;

    // Unfortunate sad minor sound
    const playNote = (freq: number, delay: number, dur: number) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, this.ctx!.currentTime + delay);
      
      gain.gain.setValueAtTime(0.2, this.ctx!.currentTime + delay);
      gain.gain.exponentialRampToValueAtTime(0.0001, this.ctx!.currentTime + delay + dur);

      osc.connect(gain);
      gain.connect(this.sfxGain!);
      
      osc.start(this.ctx!.currentTime + delay);
      osc.stop(this.ctx!.currentTime + delay + dur);
    };

    // Notes: A4 (440Hz), F4 (349Hz), C#4 (277Hz)
    playNote(440, 0.0, 0.3);
    playNote(349.23, 0.15, 0.3);
    playNote(277.18, 0.3, 0.8);
  }

  // --- LOOPING BACKGROUND MUSIC SYNTHESIZER ---

  public toggleMusic() {
    this.isMusicPlaying = !this.isMusicPlaying;
    if (this.isMusicPlaying) {
      this.resume();
      AetheriaBgmPlayer.start();
    } else {
      AetheriaSpecialUltimateBgmPlayer.stop();
      this.stopBgmLoop();
      AetheriaBgmPlayer.duck(1, 0);
    }
    this.audioListeners.forEach(listener => listener());
    return this.isMusicPlaying;
  }

  /** Call this on the very first user interaction to auto-start BGM */
  public startMusic() {
    this.isMusicPlaying = true;
    this.resume();
    // Retried on every interaction so mobile autoplay rejection can recover.
    AetheriaBgmPlayer.start();
    this.audioListeners.forEach(listener => listener());
  }

  private stopBgmLoop() {
    AetheriaBgmPlayer.stop();
  }

}

export const AetheriaAudioEngine = new AudioEngine();
