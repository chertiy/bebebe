// === SETTINGS.JS — Game settings manager ===

const DEFAULTS = {
    // Graphics
    graphicsQuality: 'medium',   // low, medium, high, ultra
    postProcessing: true,
    bloomEnabled: true,
    oilPaintEffect: true,
    particleDensity: 1.0,
    starDensity: 1.0,
    showFPS: false,
    resolution: 1.0,

    // Gameplay
    difficulty: 'normal',         // easy, normal, hard, hardcore
    sensitivity: 1.0,
    invertY: false,
    cameraShake: true,
    autoFire: false,

    // Audio
    masterVolume: 0.7,
    musicVolume: 0.5,
    sfxVolume: 0.8,

    // Controls
    controlScheme: 'auto',       // auto, touch, keyboard

    // Interface
    showMinimap: true,
    showDamageIndicator: true,
    hudOpacity: 0.9,
    hudScale: 1.0,

    // Language
    language: 'ru',
};

const DIFFICULTY_PRESETS = {
    easy: {
        playerHealthMult: 1.5,
        enemyDamageMult: 0.6,
        enemySpeedMult: 0.8,
        waveDelayMult: 1.5,
        enemyCountMult: 0.7,
        ambientTint: null,
        label: 'Лёгкая',
        description: 'Расслабленный полёт — враги слабее, урон меньше'
    },
    normal: {
        playerHealthMult: 1.0,
        enemyDamageMult: 1.0,
        enemySpeedMult: 1.0,
        waveDelayMult: 1.0,
        enemyCountMult: 1.0,
        ambientTint: null,
        label: 'Нормальная',
        description: 'Стандартный баланс для приятной игры'
    },
    hard: {
        playerHealthMult: 0.75,
        enemyDamageMult: 1.4,
        enemySpeedMult: 1.2,
        waveDelayMult: 0.7,
        enemyCountMult: 1.4,
        ambientTint: null,
        label: 'Сложная',
        description: 'Враги быстрее и агрессивнее'
    },
    hardcore: {
        playerHealthMult: 0.5,
        enemyDamageMult: 2.0,
        enemySpeedMult: 1.5,
        waveDelayMult: 0.4,
        enemyCountMult: 2.0,
        ambientTint: [0.4, 0.05, 0.05],  // Red ambient
        label: 'ХАРДКОР',
        description: 'Почти невозможно — красный эмбиент, максимальный хаос'
    }
};

const QUALITY_PRESETS = {
    low: { resolution: 0.5, postProcessing: false, bloomEnabled: false, oilPaintEffect: false, particleDensity: 0.3, starDensity: 0.3 },
    medium: { resolution: 0.75, postProcessing: true, bloomEnabled: true, oilPaintEffect: true, particleDensity: 0.7, starDensity: 0.7 },
    high: { resolution: 1.0, postProcessing: true, bloomEnabled: true, oilPaintEffect: true, particleDensity: 1.0, starDensity: 1.0 },
    ultra: { resolution: 1.25, postProcessing: true, bloomEnabled: true, oilPaintEffect: true, particleDensity: 1.5, starDensity: 1.5 },
};

class Settings {
    constructor() {
        this.values = { ...DEFAULTS };
        this.listeners = [];
        this.load();
    }

    load() {
        try {
            const saved = localStorage.getItem('cosmicCargo_settings');
            if (saved) {
                const parsed = JSON.parse(saved);
                Object.assign(this.values, parsed);
            }
        } catch (e) { /* ignore */ }
    }

    save() {
        try {
            localStorage.setItem('cosmicCargo_settings', JSON.stringify(this.values));
        } catch (e) { /* ignore */ }
    }

    get(key) { return this.values[key]; }

    set(key, value) {
        const old = this.values[key];
        this.values[key] = value;
        this.save();
        if (old !== value) this.notify(key, value, old);
    }

    getAll() { return { ...this.values }; }

    setMultiple(obj) {
        for (const [k, v] of Object.entries(obj)) {
            this.values[k] = v;
        }
        this.save();
        this.notify('*', this.values);
    }

    getDifficulty() {
        return DIFFICULTY_PRESETS[this.values.difficulty] || DIFFICULTY_PRESETS.normal;
    }

    applyQualityPreset(quality) {
        const preset = QUALITY_PRESETS[quality];
        if (preset) {
            this.values.graphicsQuality = quality;
            Object.assign(this.values, preset);
            this.save();
            this.notify('*', this.values);
        }
    }

    onChange(fn) { this.listeners.push(fn); }
    offChange(fn) { this.listeners = this.listeners.filter(f => f !== fn); }
    notify(key, value, old) {
        this.listeners.forEach(fn => fn(key, value, old));
    }
}

export const settings = new Settings();
export { DIFFICULTY_PRESETS, QUALITY_PRESETS, DEFAULTS };
