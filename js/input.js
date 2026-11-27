// === INPUT.JS — Unified input handling for keyboard/mouse + touch ===
import { isMobile, clamp } from './utils.js';
import { settings } from './settings.js';

class InputManager {
    constructor() {
        this.keys = {};
        this.mouse = { x: 0, y: 0, dx: 0, dy: 0, locked: false };
        this.touch = { active: false, stickX: 0, stickY: 0, boostActive: false, abilityActive: false, fireActive: false };
        this.state = { pitch: 0, yaw: 0, roll: 0, boost: false, ability: false, fire: false, pause: false, barrelRoll: 0 };
        this.touchElements = {};
        this.element = null;
        this.isMobileDevice = isMobile();
        this._pointerLocked = false;
        this._prevState = {};
        this._barrelRollTimer = 0;
        this._lastDoubleTapTime = 0;
        this._doubleTapSide = 0;
    }

    init(element) {
        this.element = element;

        // Keyboard
        window.addEventListener('keydown', e => { this.keys[e.code] = true; e.preventDefault(); }, { passive: false });
        window.addEventListener('keyup', e => { this.keys[e.code] = false; }, { passive: false });

        // Mouse
        element.addEventListener('click', () => {
            if (!this.isMobileDevice && !this._pointerLocked) {
                element.requestPointerLock?.();
            }
        });
        document.addEventListener('pointerlockchange', () => {
            this._pointerLocked = document.pointerLockElement === element;
        });
        document.addEventListener('mousemove', e => {
            if (this._pointerLocked) {
                this.mouse.dx += e.movementX;
                this.mouse.dy += e.movementY;
            }
        });
        document.addEventListener('mousedown', e => {
            if (this._pointerLocked) {
                if (e.button === 0) this.keys['MouseLeft'] = true;
                if (e.button === 2) this.keys['MouseRight'] = true;
            }
        });
        document.addEventListener('mouseup', e => {
            if (e.button === 0) this.keys['MouseLeft'] = false;
            if (e.button === 2) this.keys['MouseRight'] = false;
        });
        element.addEventListener('contextmenu', e => e.preventDefault());

        // Touch
        if (this.isMobileDevice) {
            this._setupTouchControls();
        }
    }

    _setupTouchControls() {
        // Create virtual joystick + buttons
        const overlay = document.getElementById('touch-controls');
        if (!overlay) return;
        overlay.style.display = 'block';

        // Left side — joystick
        const joystick = document.getElementById('joystick-area');
        const joystickKnob = document.getElementById('joystick-knob');
        let joystickCenter = { x: 0, y: 0 };
        let joystickTouchId = null;

        joystick.addEventListener('touchstart', e => {
            const t = e.changedTouches[0];
            joystickTouchId = t.identifier;
            const rect = joystick.getBoundingClientRect();
            joystickCenter = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
            this.touch.active = true;
            e.preventDefault();
        }, { passive: false });

        const updateJoystick = (e) => {
            for (const t of e.changedTouches) {
                if (t.identifier === joystickTouchId) {
                    const dx = t.clientX - joystickCenter.x;
                    const dy = t.clientY - joystickCenter.y;
                    const maxR = 50;
                    const dist = Math.sqrt(dx * dx + dy * dy);
                    const clamped = Math.min(dist, maxR);
                    const angle = Math.atan2(dy, dx);
                    const nx = (clamped / maxR) * Math.cos(angle);
                    const ny = (clamped / maxR) * Math.sin(angle);
                    this.touch.stickX = nx;
                    this.touch.stickY = ny;
                    joystickKnob.style.transform = `translate(${nx * maxR}px, ${ny * maxR}px)`;
                }
            }
        };
        joystick.addEventListener('touchmove', e => { updateJoystick(e); e.preventDefault(); }, { passive: false });
        joystick.addEventListener('touchend', e => {
            for (const t of e.changedTouches) {
                if (t.identifier === joystickTouchId) {
                    joystickTouchId = null;
                    this.touch.stickX = 0;
                    this.touch.stickY = 0;
                    this.touch.active = false;
                    joystickKnob.style.transform = 'translate(0, 0)';
                }
            }
            e.preventDefault();
        }, { passive: false });

        // Right side — action buttons
        const addBtnListener = (id, stateKey) => {
            const btn = document.getElementById(id);
            if (!btn) return;
            btn.addEventListener('touchstart', e => { this.touch[stateKey] = true; e.preventDefault(); }, { passive: false });
            btn.addEventListener('touchend', e => { this.touch[stateKey] = false; e.preventDefault(); }, { passive: false });
            btn.addEventListener('touchcancel', e => { this.touch[stateKey] = false; }, { passive: false });
        };
        addBtnListener('btn-boost', 'boostActive');
        addBtnListener('btn-ability', 'abilityActive');
        addBtnListener('btn-fire', 'fireActive');

        // Double tap for barrel roll
        const rollArea = document.getElementById('roll-area');
        if (rollArea) {
            let lastTapTime = 0;
            let lastTapX = 0;
            rollArea.addEventListener('touchstart', e => {
                const now = Date.now();
                const t = e.changedTouches[0];
                if (now - lastTapTime < 300) {
                    const halfW = window.innerWidth / 2;
                    this._doubleTapSide = t.clientX < halfW ? -1 : 1;
                    this._barrelRollTimer = 1.0;
                }
                lastTapTime = now;
                lastTapX = t.clientX;
                e.preventDefault();
            }, { passive: false });
        }
    }

    update(dt) {
        const sens = settings.get('sensitivity');
        const invertY = settings.get('invertY') ? -1 : 1;

        // Reset
        this.state.pitch = 0;
        this.state.yaw = 0;
        this.state.roll = 0;
        this.state.boost = false;
        this.state.ability = false;
        this.state.fire = false;
        this.state.pause = false;
        this.state.barrelRoll = 0;

        if (this.isMobileDevice) {
            // Touch controls
            this.state.yaw = -this.touch.stickX * sens;
            this.state.pitch = -this.touch.stickY * sens * invertY;
            this.state.boost = this.touch.boostActive;
            this.state.ability = this.touch.abilityActive;
            this.state.fire = this.touch.fireActive;
        } else {
            // Keyboard + Mouse
            // Pitch
            if (this.keys['KeyW'] || this.keys['ArrowUp']) this.state.pitch = sens * invertY;
            if (this.keys['KeyS'] || this.keys['ArrowDown']) this.state.pitch = -sens * invertY;
            // Yaw
            if (this.keys['KeyA'] || this.keys['ArrowLeft']) this.state.yaw = sens;
            if (this.keys['KeyD'] || this.keys['ArrowRight']) this.state.yaw = -sens;
            // Roll
            if (this.keys['KeyQ']) this.state.roll = sens;
            if (this.keys['KeyE']) this.state.roll = -sens;
            // Mouse aiming
            if (this._pointerLocked) {
                this.state.yaw -= this.mouse.dx * 0.002 * sens;
                this.state.pitch -= this.mouse.dy * 0.002 * sens * invertY;
            }
            // Actions
            this.state.boost = !!this.keys['ShiftLeft'] || !!this.keys['ShiftRight'];
            this.state.ability = !!this.keys['Space'];
            this.state.fire = !!this.keys['MouseLeft'] || !!this.keys['KeyF'];
            this.state.pause = !!this.keys['Escape'];

            // Barrel roll: double-tap Q or E
            if (this.keys['KeyQ'] && !this._prevState.q) {
                const now = Date.now();
                if (now - (this._lastDoubleTapQ || 0) < 300) this._barrelRollTimer = 1.0;
                this._lastDoubleTapQ = now;
                this._doubleTapSide = 1;
            }
            if (this.keys['KeyE'] && !this._prevState.e) {
                const now = Date.now();
                if (now - (this._lastDoubleTapE || 0) < 300) this._barrelRollTimer = 1.0;
                this._lastDoubleTapE = now;
                this._doubleTapSide = -1;
            }
            this._prevState.q = this.keys['KeyQ'];
            this._prevState.e = this.keys['KeyE'];
        }

        // Barrel roll animation
        if (this._barrelRollTimer > 0) {
            this._barrelRollTimer -= dt * 2;
            this.state.barrelRoll = this._doubleTapSide;
            if (this._barrelRollTimer <= 0) this._barrelRollTimer = 0;
        }

        // Clamp
        this.state.pitch = clamp(this.state.pitch, -1, 1);
        this.state.yaw = clamp(this.state.yaw, -1, 1);
        this.state.roll = clamp(this.state.roll, -1, 1);

        // Reset mouse deltas
        this.mouse.dx = 0;
        this.mouse.dy = 0;
    }

    getState() { return this.state; }

    destroy() {
        // Cleanup if needed
    }
}

export const input = new InputManager();
