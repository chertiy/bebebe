// === UTILS.JS — Utility functions ===

export function lerp(a, b, t) { return a + (b - a) * t; }
export function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
export function randomRange(min, max) { return Math.random() * (max - min) + min; }
export function randomInt(min, max) { return Math.floor(randomRange(min, max + 1)); }
export function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
}
export function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
export function easeInOutQuad(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }

export function formatDistance(km) {
    if (km >= 1000000) return (km / 1000000).toFixed(1) + 'M km';
    if (km >= 1000) return (km / 1000).toFixed(1) + 'K km';
    return km.toFixed(0) + ' km';
}

export function formatTime(seconds) {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
}

// Simple seedable PRNG (xoshiro128**)
export class PRNG {
    constructor(seed = Date.now()) {
        this.s = new Uint32Array(4);
        this.s[0] = seed | 0;
        this.s[1] = (seed >> 16) | 0;
        this.s[2] = (seed * 1664525 + 1013904223) | 0;
        this.s[3] = (seed * 214013 + 2531011) | 0;
        for (let i = 0; i < 20; i++) this.next();
    }
    next() {
        const s = this.s;
        const result = (s[1] * 5) | 0;
        const t = s[1] << 9;
        s[2] ^= s[0]; s[3] ^= s[1]; s[1] ^= s[2]; s[0] ^= s[3];
        s[2] ^= t; s[3] = (s[3] << 11) | (s[3] >>> 21);
        return (result >>> 0) / 4294967296;
    }
    range(min, max) { return this.next() * (max - min) + min; }
}

// Object pool for performance
export class ObjectPool {
    constructor(factory, reset, initialSize = 50) {
        this.factory = factory;
        this.reset = reset;
        this.pool = [];
        for (let i = 0; i < initialSize; i++) this.pool.push(factory());
    }
    get() {
        const obj = this.pool.length > 0 ? this.pool.pop() : this.factory();
        this.reset(obj);
        return obj;
    }
    release(obj) { this.pool.push(obj); }
}

// Throttle helper
export function throttle(fn, ms) {
    let last = 0;
    return (...args) => {
        const now = performance.now();
        if (now - last >= ms) { last = now; fn(...args); }
    };
}

// Detect mobile
export function isMobile() {
    return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent)
        || ('ontouchstart' in window && window.innerWidth < 1024);
}

// Simple event emitter
export class EventEmitter {
    constructor() { this._events = {}; }
    on(event, fn) { (this._events[event] = this._events[event] || []).push(fn); return this; }
    off(event, fn) {
        const fns = this._events[event];
        if (fns) this._events[event] = fns.filter(f => f !== fn);
        return this;
    }
    emit(event, ...args) {
        (this._events[event] || []).forEach(fn => fn(...args));
    }
}
