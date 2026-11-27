// === HUD.JS — Heads-Up Display ===
import { formatDistance, formatTime, isMobile } from './utils.js';
import { settings } from './settings.js';

class HUD {
    constructor() {
        this.container = null;
        this.elements = {};
        this.notifications = [];
        this._notifTimer = 0;
    }

    init() {
        this.container = document.getElementById('hud');
        if (!this.container) return;

        const scale = settings.get('hudScale');
        const opacity = settings.get('hudOpacity');
        this.container.style.opacity = opacity;
        this.container.style.fontSize = (14 * scale) + 'px';

        this.container.innerHTML = `
            <div id="hud-top">
                <div id="hud-wave" class="hud-label">ВОЛНА: 0</div>
                <div id="hud-distance" class="hud-label">0 km</div>
                <div id="hud-score" class="hud-label">ОЧКИ: 0</div>
            </div>
            <div id="hud-bottom">
                <div id="hud-health-bar" class="hud-bar">
                    <div id="hud-health-fill" class="hud-bar-fill health-fill"></div>
                    <span id="hud-health-text" class="hud-bar-text">100</span>
                </div>
                <div id="hud-shield-bar" class="hud-bar">
                    <div id="hud-shield-fill" class="hud-bar-fill shield-fill"></div>
                    <span id="hud-shield-text" class="hud-bar-text">50</span>
                </div>
                <div id="hud-speed" class="hud-label">🚀 300 km/s</div>
                <div id="hud-ability" class="hud-ability">
                    <div id="hud-ability-icon" class="ability-icon">🛡️</div>
                    <div id="hud-ability-cooldown" class="ability-cd"></div>
                    <div id="hud-ability-name" class="ability-label">Щит</div>
                </div>
            </div>
            <div id="hud-center">
                <div id="hud-crosshair" class="crosshair">+</div>
            </div>
            <div id="hud-notifications"></div>
            <div id="hud-warning" class="hidden">
                <div class="warning-text">⚠️ ГЛУШИЛКА АКТИВНА ⚠️</div>
            </div>
            <div id="hud-fps" class="hud-fps hidden"></div>
            <div id="hud-minimap" class="hud-minimap">
                <canvas id="minimap-canvas" width="120" height="120"></canvas>
            </div>
            <div id="hud-progress">
                <div id="hud-progress-fill" class="progress-fill"></div>
                <div id="hud-progress-text" class="progress-text">0%</div>
            </div>
        `;

        this.elements = {
            wave: document.getElementById('hud-wave'),
            distance: document.getElementById('hud-distance'),
            score: document.getElementById('hud-score'),
            healthFill: document.getElementById('hud-health-fill'),
            healthText: document.getElementById('hud-health-text'),
            shieldFill: document.getElementById('hud-shield-fill'),
            shieldText: document.getElementById('hud-shield-text'),
            speed: document.getElementById('hud-speed'),
            abilityIcon: document.getElementById('hud-ability-icon'),
            abilityCd: document.getElementById('hud-ability-cooldown'),
            abilityName: document.getElementById('hud-ability-name'),
            crosshair: document.getElementById('hud-crosshair'),
            notifications: document.getElementById('hud-notifications'),
            warning: document.getElementById('hud-warning'),
            fps: document.getElementById('hud-fps'),
            minimap: document.getElementById('minimap-canvas'),
            progressFill: document.getElementById('hud-progress-fill'),
            progressText: document.getElementById('hud-progress-text'),
        };

        // Hide crosshair on mobile
        if (isMobile() && this.elements.crosshair) {
            this.elements.crosshair.style.display = 'none';
        }

        // FPS display
        if (settings.get('showFPS')) {
            this.elements.fps.classList.remove('hidden');
        }
    }

    update(state) {
        if (!this.elements.wave) return;

        this.elements.wave.textContent = `ВОЛНА: ${state.wave}`;
        this.elements.distance.textContent = formatDistance(state.distanceRemaining);
        this.elements.score.textContent = `ОЧКИ: ${state.score}`;

        // Health
        const healthPct = (state.health / state.maxHealth) * 100;
        this.elements.healthFill.style.width = healthPct + '%';
        this.elements.healthFill.style.backgroundColor = healthPct > 50 ? '#27ae60' : healthPct > 25 ? '#f39c12' : '#e74c3c';
        this.elements.healthText.textContent = Math.ceil(state.health);

        // Shield
        const shieldPct = state.maxShield > 0 ? (state.shield / state.maxShield) * 100 : 0;
        this.elements.shieldFill.style.width = shieldPct + '%';
        this.elements.shieldText.textContent = Math.ceil(state.shield);

        // Speed
        this.elements.speed.textContent = `🚀 ${Math.floor(state.speed)} km/s`;

        // Ability
        if (state.abilityIcon) this.elements.abilityIcon.textContent = state.abilityIcon;
        if (state.abilityName) this.elements.abilityName.textContent = state.abilityName;
        if (state.abilityCooldown > 0) {
            this.elements.abilityCd.textContent = state.abilityCooldown.toFixed(1);
            this.elements.abilityCd.style.opacity = '1';
        } else {
            this.elements.abilityCd.textContent = 'ГОТОВО';
            this.elements.abilityCd.style.opacity = '0.6';
        }

        // Progress
        const progress = Math.min(100, (state.distanceTraveled / state.totalDistance) * 100);
        this.elements.progressFill.style.width = progress + '%';
        this.elements.progressText.textContent = progress.toFixed(1) + '%';

        // Warning
        if (state.jammerActive) {
            this.elements.warning.classList.remove('hidden');
        } else {
            this.elements.warning.classList.add('hidden');
        }

        // FPS
        if (settings.get('showFPS') && state.fps !== undefined) {
            this.elements.fps.textContent = `FPS: ${state.fps}`;
            this.elements.fps.classList.remove('hidden');
        }

        // Minimap
        if (settings.get('showMinimap')) {
            this._drawMinimap(state);
        }
    }

    _drawMinimap(state) {
        const canvas = this.elements.minimap;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const w = canvas.width;
        const h = canvas.height;
        const cx = w / 2;
        const cy = h / 2;

        ctx.clearRect(0, 0, w, h);

        // Background
        ctx.fillStyle = 'rgba(0, 10, 30, 0.7)';
        ctx.beginPath();
        ctx.arc(cx, cy, 55, 0, Math.PI * 2);
        ctx.fill();

        // Border
        ctx.strokeStyle = 'rgba(100, 180, 255, 0.4)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(cx, cy, 55, 0, Math.PI * 2);
        ctx.stroke();

        // Player
        ctx.fillStyle = '#3498db';
        ctx.beginPath();
        ctx.arc(cx, cy, 3, 0, Math.PI * 2);
        ctx.fill();

        // Enemies
        if (state.enemyPositions) {
            for (const ep of state.enemyPositions) {
                const dx = (ep.x - state.playerX) * 0.15;
                const dy = (ep.z - state.playerZ) * 0.15;
                const dist = Math.sqrt(dx * dx + dy * dy);
                if (dist < 50) {
                    ctx.fillStyle = '#e74c3c';
                    ctx.beginPath();
                    ctx.arc(cx + dx, cy + dy, 2, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
        }

        // Direction indicator
        ctx.strokeStyle = '#27ae60';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 5);
        ctx.lineTo(cx, cy - 15);
        ctx.stroke();
    }

    showNotification(text, type = 'info', duration = 3) {
        const container = this.elements.notifications;
        if (!container) return;

        const div = document.createElement('div');
        div.className = `hud-notification notif-${type}`;
        div.textContent = text;
        container.appendChild(div);

        // Animate in
        requestAnimationFrame(() => div.classList.add('show'));

        // Remove after duration
        setTimeout(() => {
            div.classList.remove('show');
            setTimeout(() => div.remove(), 500);
        }, duration * 1000);
    }

    show() { if (this.container) this.container.style.display = 'block'; }
    hide() { if (this.container) this.container.style.display = 'none'; }

    destroy() {
        if (this.container) this.container.innerHTML = '';
    }
}

export const hud = new HUD();
