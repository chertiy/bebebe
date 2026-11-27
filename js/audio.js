// === AUDIO.JS — Procedural audio system using Web Audio API ===
import { settings } from './settings.js';

class AudioManager {
    constructor() {
        this.ctx = null;
        this.masterGain = null;
        this.musicGain = null;
        this.sfxGain = null;
        this.initialized = false;
        this.musicPlaying = false;
        this._musicOsc = null;
        this._musicInterval = null;
    }

    init() {
        if (this.initialized) return;
        try {
            this.ctx = new (window.AudioContext || window.webkitAudioContext)();
            this.masterGain = this.ctx.createGain();
            this.masterGain.connect(this.ctx.destination);
            this.musicGain = this.ctx.createGain();
            this.musicGain.connect(this.masterGain);
            this.sfxGain = this.ctx.createGain();
            this.sfxGain.connect(this.masterGain);
            this.updateVolumes();
            this.initialized = true;
        } catch (e) { console.warn('Audio init failed:', e); }
    }

    resume() {
        if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    }

    updateVolumes() {
        if (!this.masterGain) return;
        this.masterGain.gain.value = settings.get('masterVolume');
        this.musicGain.gain.value = settings.get('musicVolume');
        this.sfxGain.gain.value = settings.get('sfxVolume');
    }

    // Procedural sound effects
    playSound(name) {
        if (!this.initialized) return;
        this.resume();
        const now = this.ctx.currentTime;
        switch (name) {
            case 'laser': this._playLaser(now); break;
            case 'explosion': this._playExplosion(now); break;
            case 'hit': this._playHit(now); break;
            case 'boost': this._playBoost(now); break;
            case 'shield': this._playShield(now); break;
            case 'emp': this._playEMP(now); break;
            case 'cloak': this._playCloak(now); break;
            case 'warning': this._playWarning(now); break;
            case 'pickup': this._playPickup(now); break;
            case 'wave': this._playWaveAlert(now); break;
            case 'click': this._playClick(now); break;
            case 'hover': this._playHover(now); break;
        }
    }

    _playLaser(t) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(800, t);
        osc.frequency.exponentialRampToValueAtTime(200, t + 0.15);
        gain.gain.setValueAtTime(0.15, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
        osc.connect(gain).connect(this.sfxGain);
        osc.start(t); osc.stop(t + 0.15);
    }

    _playExplosion(t) {
        const bufferSize = this.ctx.sampleRate * 0.5;
        const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.1));
        const src = this.ctx.createBufferSource();
        const gain = this.ctx.createGain();
        const filter = this.ctx.createBiquadFilter();
        src.buffer = buffer;
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1000, t);
        filter.frequency.exponentialRampToValueAtTime(100, t + 0.5);
        gain.gain.setValueAtTime(0.4, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
        src.connect(filter).connect(gain).connect(this.sfxGain);
        src.start(t);
    }

    _playHit(t) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(200, t);
        osc.frequency.exponentialRampToValueAtTime(80, t + 0.1);
        gain.gain.setValueAtTime(0.2, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
        osc.connect(gain).connect(this.sfxGain);
        osc.start(t); osc.stop(t + 0.1);
    }

    _playBoost(t) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(100, t);
        osc.frequency.exponentialRampToValueAtTime(400, t + 0.3);
        gain.gain.setValueAtTime(0.1, t);
        gain.gain.setValueAtTime(0.15, t + 0.1);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
        osc.connect(gain).connect(this.sfxGain);
        osc.start(t); osc.stop(t + 0.5);
    }

    _playShield(t) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(300, t);
        osc.frequency.setValueAtTime(600, t + 0.1);
        osc.frequency.setValueAtTime(300, t + 0.2);
        gain.gain.setValueAtTime(0.15, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
        osc.connect(gain).connect(this.sfxGain);
        osc.start(t); osc.stop(t + 0.4);
    }

    _playEMP(t) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(2000, t);
        osc.frequency.exponentialRampToValueAtTime(50, t + 0.6);
        gain.gain.setValueAtTime(0.25, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
        osc.connect(gain).connect(this.sfxGain);
        osc.start(t); osc.stop(t + 0.6);
    }

    _playCloak(t) {
        for (let i = 0; i < 3; i++) {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(400 + i * 200, t + i * 0.05);
            gain.gain.setValueAtTime(0.08, t + i * 0.05);
            gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3 + i * 0.05);
            osc.connect(gain).connect(this.sfxGain);
            osc.start(t + i * 0.05); osc.stop(t + 0.3 + i * 0.05);
        }
    }

    _playWarning(t) {
        for (let i = 0; i < 3; i++) {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'square';
            osc.frequency.value = 800;
            gain.gain.setValueAtTime(0.15, t + i * 0.2);
            gain.gain.setValueAtTime(0, t + 0.1 + i * 0.2);
            osc.connect(gain).connect(this.sfxGain);
            osc.start(t + i * 0.2); osc.stop(t + 0.1 + i * 0.2);
        }
    }

    _playPickup(t) {
        const notes = [523, 659, 784];
        notes.forEach((freq, i) => {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.value = freq;
            gain.gain.setValueAtTime(0.12, t + i * 0.08);
            gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2 + i * 0.08);
            osc.connect(gain).connect(this.sfxGain);
            osc.start(t + i * 0.08); osc.stop(t + 0.2 + i * 0.08);
        });
    }

    _playWaveAlert(t) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(150, t);
        osc.frequency.linearRampToValueAtTime(300, t + 0.3);
        osc.frequency.linearRampToValueAtTime(150, t + 0.6);
        gain.gain.setValueAtTime(0.2, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.8);
        osc.connect(gain).connect(this.sfxGain);
        osc.start(t); osc.stop(t + 0.8);
    }

    _playClick(t) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = 600;
        gain.gain.setValueAtTime(0.1, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
        osc.connect(gain).connect(this.sfxGain);
        osc.start(t); osc.stop(t + 0.05);
    }

    _playHover(t) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = 440;
        gain.gain.setValueAtTime(0.03, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
        osc.connect(gain).connect(this.sfxGain);
        osc.start(t); osc.stop(t + 0.03);
    }

    // Ambient space music — procedural
    startMusic() {
        if (!this.initialized || this.musicPlaying) return;
        this.musicPlaying = true;
        this._playAmbientChord();
        this._musicInterval = setInterval(() => {
            if (this.musicPlaying) this._playAmbientChord();
        }, 4000);
    }

    _playAmbientChord() {
        if (!this.ctx) return;
        const t = this.ctx.currentTime;
        const baseFreqs = [65.41, 82.41, 98.00, 110.00];
        const base = baseFreqs[Math.floor(Math.random() * baseFreqs.length)];
        const harmonics = [1, 1.5, 2, 2.5, 3];

        harmonics.forEach(h => {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            const filter = this.ctx.createBiquadFilter();
            osc.type = 'sine';
            osc.frequency.value = base * h;
            filter.type = 'lowpass';
            filter.frequency.value = 300;
            filter.Q.value = 2;
            gain.gain.setValueAtTime(0, t);
            gain.gain.linearRampToValueAtTime(0.03 / h, t + 1.5);
            gain.gain.linearRampToValueAtTime(0, t + 4);
            osc.connect(filter).connect(gain).connect(this.musicGain);
            osc.start(t); osc.stop(t + 4.5);
        });
    }

    stopMusic() {
        this.musicPlaying = false;
        if (this._musicInterval) { clearInterval(this._musicInterval); this._musicInterval = null; }
    }

    destroy() {
        this.stopMusic();
        if (this.ctx) this.ctx.close();
    }
}

export const audio = new AudioManager();
