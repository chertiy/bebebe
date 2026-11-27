// === MENU.JS — Menu system with aircraft selection, settings, intro ===
import { AIRCRAFT_TYPES } from './aircraft.js';
import { settings, DIFFICULTY_PRESETS, QUALITY_PRESETS } from './settings.js';
import { audio } from './audio.js';
import { isMobile } from './utils.js';

class MenuSystem {
    constructor() {
        this.container = null;
        this._onStart = null;
        this._selectedAircraft = 'falcon';
        this._currentPage = 'intro';
    }

    init() {
        this.container = document.getElementById('menu');
        if (!this.container) return;
    }

    onStart(fn) { this._onStart = fn; }

    showIntro() {
        this._currentPage = 'intro';
        this.container.style.display = 'flex';
        this.container.innerHTML = `
            <div class="intro-screen" id="intro-screen">
                <canvas id="intro-canvas"></canvas>
                <div class="intro-overlay">
                    <h1 class="game-title">COSMIC CARGO</h1>
                    <p class="game-subtitle">Доставка сквозь звёзды</p>
                    <div class="intro-text">
                        <p>2187 год. Пришельцы вторглись в Солнечную систему.</p>
                        <p>Вы — контрабандист, укравший секретный груз.</p>
                        <p>Доставьте его в точку рандеву — через астероидные поля,</p>
                        <p>мимо вражеских эскадр и боевых крейсеров.</p>
                    </div>
                    <button class="btn btn-primary btn-glow" id="btn-start-intro">НАЧАТЬ</button>
                    <button class="btn btn-secondary" id="btn-skip-intro">Пропустить заставку →</button>
                </div>
            </div>
        `;

        // Animate intro canvas (starfield)
        this._animateIntroStars();

        document.getElementById('btn-start-intro').addEventListener('click', () => {
            audio.init();
            audio.playSound('click');
            this.showMainMenu();
        });
        document.getElementById('btn-skip-intro').addEventListener('click', () => {
            audio.init();
            audio.playSound('click');
            this.showMainMenu();
        });
    }

    _animateIntroStars() {
        const canvas = document.getElementById('intro-canvas');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;

        const stars = [];
        for (let i = 0; i < 300; i++) {
            stars.push({
                x: Math.random() * canvas.width,
                y: Math.random() * canvas.height,
                z: Math.random() * 3,
                speed: 0.5 + Math.random() * 2,
            });
        }

        let running = true;
        const draw = () => {
            if (!running || this._currentPage !== 'intro') return;
            ctx.fillStyle = 'rgba(0, 2, 15, 0.3)';
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            for (const s of stars) {
                s.y += s.speed;
                if (s.y > canvas.height) { s.y = 0; s.x = Math.random() * canvas.width; }
                const brightness = 100 + s.z * 50;
                ctx.fillStyle = `rgba(${brightness}, ${brightness + 30}, ${brightness + 60}, ${0.5 + s.z * 0.15})`;
                ctx.fillRect(s.x, s.y, s.z, s.z);
            }
            requestAnimationFrame(draw);
        };
        draw();
    }

    showMainMenu() {
        this._currentPage = 'main';
        this.container.style.display = 'flex';
        this.container.innerHTML = `
            <div class="menu-panel">
                <h1 class="menu-title">COSMIC CARGO</h1>
                <div class="menu-buttons">
                    <button class="btn btn-primary btn-glow" id="btn-play">🚀 ИГРАТЬ</button>
                    <button class="btn btn-secondary" id="btn-aircraft">✈️ ВЫБОР КОРАБЛЯ</button>
                    <button class="btn btn-secondary" id="btn-settings">⚙️ НАСТРОЙКИ</button>
                    <button class="btn btn-secondary" id="btn-howto">❓ КАК ИГРАТЬ</button>
                </div>
                <div class="menu-info">
                    <span class="selected-ship">Корабль: ${this._getSelectedAircraftName()}</span>
                    <span class="selected-diff">Сложность: ${DIFFICULTY_PRESETS[settings.get('difficulty')].label}</span>
                </div>
            </div>
        `;

        document.getElementById('btn-play').addEventListener('click', () => {
            audio.playSound('click');
            if (this._onStart) this._onStart(this._selectedAircraft);
            this.hide();
        });
        document.getElementById('btn-aircraft').addEventListener('click', () => {
            audio.playSound('click');
            this.showAircraftSelect();
        });
        document.getElementById('btn-settings').addEventListener('click', () => {
            audio.playSound('click');
            this.showSettings();
        });
        document.getElementById('btn-howto').addEventListener('click', () => {
            audio.playSound('click');
            this.showHowTo();
        });
    }

    showAircraftSelect() {
        this._currentPage = 'aircraft';
        this.container.innerHTML = `
            <div class="menu-panel menu-wide">
                <h2 class="menu-title">ВЫБОР КОРАБЛЯ</h2>
                <div class="aircraft-grid">
                    ${AIRCRAFT_TYPES.map(a => `
                        <div class="aircraft-card ${this._selectedAircraft === a.id ? 'selected' : ''}" data-id="${a.id}">
                            <div class="aircraft-icon" style="color: #${a.color.toString(16).padStart(6, '0')}">✈</div>
                            <h3>${a.name}</h3>
                            <p class="aircraft-desc">${a.description}</p>
                            <div class="aircraft-stats">
                                <div class="stat"><span>Скорость</span><div class="stat-bar"><div class="stat-fill" style="width:${a.stats.speed * 10}%; background:#3498db"></div></div></div>
                                <div class="stat"><span>Манёвр</span><div class="stat-bar"><div class="stat-fill" style="width:${a.stats.agility * 10}%; background:#2ecc71"></div></div></div>
                                <div class="stat"><span>Броня</span><div class="stat-bar"><div class="stat-fill" style="width:${a.stats.armor * 10}%; background:#e67e22"></div></div></div>
                                <div class="stat"><span>Способность</span><div class="stat-bar"><div class="stat-fill" style="width:${a.stats.special * 10}%; background:#9b59b6"></div></div></div>
                            </div>
                            <div class="ability-info">
                                <span class="ability-icon">${a.ability.icon}</span>
                                <span class="ability-name">${a.ability.name}</span>
                                <p class="ability-desc">${a.ability.description}</p>
                            </div>
                        </div>
                    `).join('')}
                </div>
                <button class="btn btn-primary" id="btn-back-aircraft">← Назад</button>
            </div>
        `;

        this.container.querySelectorAll('.aircraft-card').forEach(card => {
            card.addEventListener('click', () => {
                audio.playSound('click');
                this._selectedAircraft = card.dataset.id;
                this.container.querySelectorAll('.aircraft-card').forEach(c => c.classList.remove('selected'));
                card.classList.add('selected');
            });
        });

        document.getElementById('btn-back-aircraft').addEventListener('click', () => {
            audio.playSound('click');
            this.showMainMenu();
        });
    }

    showSettings() {
        this._currentPage = 'settings';
        const s = settings.getAll();
        this.container.innerHTML = `
            <div class="menu-panel menu-wide settings-panel">
                <h2 class="menu-title">⚙️ НАСТРОЙКИ</h2>
                <div class="settings-grid">
                    <div class="settings-section">
                        <h3>Геймплей</h3>
                        <div class="setting-row">
                            <label>Сложность</label>
                            <select id="set-difficulty">
                                ${Object.entries(DIFFICULTY_PRESETS).map(([k, v]) =>
                                    `<option value="${k}" ${s.difficulty === k ? 'selected' : ''}>${v.label}</option>`
                                ).join('')}
                            </select>
                        </div>
                        <div class="setting-desc" id="diff-desc">${DIFFICULTY_PRESETS[s.difficulty].description}</div>
                        <div class="setting-row">
                            <label>Чувствительность</label>
                            <input type="range" id="set-sensitivity" min="0.2" max="3" step="0.1" value="${s.sensitivity}">
                            <span id="sens-val">${s.sensitivity.toFixed(1)}</span>
                        </div>
                        <div class="setting-row">
                            <label>Инверсия Y</label>
                            <input type="checkbox" id="set-invertY" ${s.invertY ? 'checked' : ''}>
                        </div>
                        <div class="setting-row">
                            <label>Тряска камеры</label>
                            <input type="checkbox" id="set-cameraShake" ${s.cameraShake ? 'checked' : ''}>
                        </div>
                    </div>
                    <div class="settings-section">
                        <h3>Графика</h3>
                        <div class="setting-row">
                            <label>Качество</label>
                            <select id="set-quality">
                                <option value="low" ${s.graphicsQuality === 'low' ? 'selected' : ''}>Низкое</option>
                                <option value="medium" ${s.graphicsQuality === 'medium' ? 'selected' : ''}>Среднее</option>
                                <option value="high" ${s.graphicsQuality === 'high' ? 'selected' : ''}>Высокое</option>
                                <option value="ultra" ${s.graphicsQuality === 'ultra' ? 'selected' : ''}>Ультра</option>
                            </select>
                        </div>
                        <div class="setting-row">
                            <label>Эффект масляных красок</label>
                            <input type="checkbox" id="set-oilPaint" ${s.oilPaintEffect ? 'checked' : ''}>
                        </div>
                        <div class="setting-row">
                            <label>Bloom (свечение)</label>
                            <input type="checkbox" id="set-bloom" ${s.bloomEnabled ? 'checked' : ''}>
                        </div>
                        <div class="setting-row">
                            <label>Показать FPS</label>
                            <input type="checkbox" id="set-fps" ${s.showFPS ? 'checked' : ''}>
                        </div>
                    </div>
                    <div class="settings-section">
                        <h3>Звук</h3>
                        <div class="setting-row">
                            <label>Общая громкость</label>
                            <input type="range" id="set-masterVol" min="0" max="1" step="0.05" value="${s.masterVolume}">
                            <span id="master-val">${Math.round(s.masterVolume * 100)}%</span>
                        </div>
                        <div class="setting-row">
                            <label>Музыка</label>
                            <input type="range" id="set-musicVol" min="0" max="1" step="0.05" value="${s.musicVolume}">
                            <span id="music-val">${Math.round(s.musicVolume * 100)}%</span>
                        </div>
                        <div class="setting-row">
                            <label>Эффекты</label>
                            <input type="range" id="set-sfxVol" min="0" max="1" step="0.05" value="${s.sfxVolume}">
                            <span id="sfx-val">${Math.round(s.sfxVolume * 100)}%</span>
                        </div>
                    </div>
                    <div class="settings-section">
                        <h3>Интерфейс</h3>
                        <div class="setting-row">
                            <label>Мини-карта</label>
                            <input type="checkbox" id="set-minimap" ${s.showMinimap ? 'checked' : ''}>
                        </div>
                        <div class="setting-row">
                            <label>Индикатор урона</label>
                            <input type="checkbox" id="set-damageInd" ${s.showDamageIndicator ? 'checked' : ''}>
                        </div>
                        <div class="setting-row">
                            <label>Прозрачность HUD</label>
                            <input type="range" id="set-hudOpacity" min="0.3" max="1" step="0.05" value="${s.hudOpacity}">
                            <span id="hud-opacity-val">${Math.round(s.hudOpacity * 100)}%</span>
                        </div>
                        <div class="setting-row">
                            <label>Масштаб HUD</label>
                            <input type="range" id="set-hudScale" min="0.7" max="1.5" step="0.1" value="${s.hudScale}">
                            <span id="hud-scale-val">${s.hudScale.toFixed(1)}</span>
                        </div>
                    </div>
                </div>
                <button class="btn btn-primary" id="btn-back-settings">← Назад</button>
            </div>
        `;

        // Bind settings listeners
        this._bindSettingsListeners();

        document.getElementById('btn-back-settings').addEventListener('click', () => {
            audio.playSound('click');
            this.showMainMenu();
        });
    }

    _bindSettingsListeners() {
        const bind = (id, key, transform = v => v) => {
            const el = document.getElementById(id);
            if (!el) return;
            el.addEventListener('change', () => {
                const val = el.type === 'checkbox' ? el.checked :
                    el.type === 'range' ? parseFloat(el.value) : el.value;
                settings.set(key, transform(val));
            });
            if (el.type === 'range') {
                el.addEventListener('input', () => {
                    const val = parseFloat(el.value);
                    // Update display
                    const display = el.nextElementSibling;
                    if (display) {
                        if (key.includes('Volume') || key.includes('Opacity') || key === 'hudOpacity') {
                            display.textContent = Math.round(val * 100) + '%';
                        } else {
                            display.textContent = val.toFixed(1);
                        }
                    }
                });
            }
        };

        bind('set-sensitivity', 'sensitivity');
        bind('set-invertY', 'invertY');
        bind('set-cameraShake', 'cameraShake');
        bind('set-oilPaint', 'oilPaintEffect');
        bind('set-bloom', 'bloomEnabled');
        bind('set-fps', 'showFPS');
        bind('set-masterVol', 'masterVolume');
        bind('set-musicVol', 'musicVolume');
        bind('set-sfxVol', 'sfxVolume');
        bind('set-minimap', 'showMinimap');
        bind('set-damageInd', 'showDamageIndicator');
        bind('set-hudOpacity', 'hudOpacity');
        bind('set-hudScale', 'hudScale');

        // Difficulty
        const diffSel = document.getElementById('set-difficulty');
        const diffDesc = document.getElementById('diff-desc');
        if (diffSel) {
            diffSel.addEventListener('change', () => {
                settings.set('difficulty', diffSel.value);
                if (diffDesc) diffDesc.textContent = DIFFICULTY_PRESETS[diffSel.value].description;
            });
        }

        // Quality preset
        const qualSel = document.getElementById('set-quality');
        if (qualSel) {
            qualSel.addEventListener('change', () => {
                settings.applyQualityPreset(qualSel.value);
                // Update checkboxes
                const oilCheck = document.getElementById('set-oilPaint');
                const bloomCheck = document.getElementById('set-bloom');
                if (oilCheck) oilCheck.checked = settings.get('oilPaintEffect');
                if (bloomCheck) bloomCheck.checked = settings.get('bloomEnabled');
            });
        }
    }

    showHowTo() {
        this._currentPage = 'howto';
        const mobile = isMobile();
        this.container.innerHTML = `
            <div class="menu-panel menu-wide">
                <h2 class="menu-title">❓ КАК ИГРАТЬ</h2>
                <div class="howto-content">
                    <div class="howto-section">
                        <h3>🎯 Цель</h3>
                        <p>Доставьте украденный груз до точки рандеву, пролетев 10 000 000 км через космос, полный врагов и астероидов.</p>
                    </div>
                    <div class="howto-section">
                        <h3>${mobile ? '📱 Управление (телефон)' : '⌨️ Управление (ПК)'}</h3>
                        ${mobile ? `
                            <p>🕹️ Левый джойстик — управление кораблём</p>
                            <p>🔵 Кнопка БУСТ — ускорение</p>
                            <p>⭐ Кнопка СПОСОБНОСТЬ — активировать способность</p>
                            <p>🔴 Кнопка ОГОНЬ — стрелять</p>
                        ` : `
                            <p><b>WASD / Стрелки</b> — управление</p>
                            <p><b>Q / E</b> — вращение (двойное нажатие = бочка)</p>
                            <p><b>Мышь</b> — точное прицеливание</p>
                            <p><b>Shift</b> — ускорение</p>
                            <p><b>Пробел</b> — способность</p>
                            <p><b>ЛКМ / F</b> — стрелять</p>
                            <p><b>Esc</b> — пауза</p>
                        `}
                    </div>
                    <div class="howto-section">
                        <h3>⚔️ Враги</h3>
                        <p>🟢 Разведчики — быстрые, слабые</p>
                        <p>🔴 Истребители — средние, стрейфят</p>
                        <p>🟠 Бомбардировщики — ракеты, медленные</p>
                        <p>🟣 Крейсеры — мощное оружие, орбитальный полёт</p>
                        <p>🔴 Линкоры — БОСС, глушилки, множество орудий</p>
                    </div>
                    <div class="howto-section">
                        <h3>⚠️ Опасности</h3>
                        <p>🪨 Астероиды наносят урон при столкновении</p>
                        <p>📡 Глушилки от линкоров искажают ваш экран</p>
                        <p>🚀 Ракеты наносят двойной урон</p>
                    </div>
                </div>
                <button class="btn btn-primary" id="btn-back-howto">← Назад</button>
            </div>
        `;

        document.getElementById('btn-back-howto').addEventListener('click', () => {
            audio.playSound('click');
            this.showMainMenu();
        });
    }

    showPause(onResume, onQuit) {
        this._currentPage = 'pause';
        this.container.style.display = 'flex';
        this.container.innerHTML = `
            <div class="menu-panel pause-panel">
                <h2 class="menu-title">⏸️ ПАУЗА</h2>
                <div class="menu-buttons">
                    <button class="btn btn-primary" id="btn-resume">▶ Продолжить</button>
                    <button class="btn btn-secondary" id="btn-quit">🏠 Выйти в меню</button>
                </div>
            </div>
        `;

        document.getElementById('btn-resume').addEventListener('click', () => {
            audio.playSound('click');
            this.hide();
            if (onResume) onResume();
        });
        document.getElementById('btn-quit').addEventListener('click', () => {
            audio.playSound('click');
            if (onQuit) onQuit();
        });
    }

    showGameOver(state, onRestart, onQuit) {
        this._currentPage = 'gameover';
        this.container.style.display = 'flex';
        const won = state.won;
        this.container.innerHTML = `
            <div class="menu-panel gameover-panel ${won ? 'victory' : 'defeat'}">
                <h2 class="menu-title">${won ? '🏆 МИССИЯ ВЫПОЛНЕНА!' : '💀 МИССИЯ ПРОВАЛЕНА'}</h2>
                <div class="gameover-stats">
                    <div class="go-stat"><span>Дистанция</span><span>${((state.distanceTraveled / state.totalDistance) * 100).toFixed(1)}%</span></div>
                    <div class="go-stat"><span>Очки</span><span>${state.score}</span></div>
                    <div class="go-stat"><span>Волн пережито</span><span>${state.wave}</span></div>
                    <div class="go-stat"><span>Время</span><span>${Math.floor(state.time / 60)}:${Math.floor(state.time % 60).toString().padStart(2, '0')}</span></div>
                </div>
                <div class="menu-buttons">
                    <button class="btn btn-primary btn-glow" id="btn-restart">🔄 Ещё раз</button>
                    <button class="btn btn-secondary" id="btn-menu">🏠 В меню</button>
                </div>
            </div>
        `;

        document.getElementById('btn-restart').addEventListener('click', () => {
            audio.playSound('click');
            if (onRestart) onRestart();
            this.hide();
        });
        document.getElementById('btn-menu').addEventListener('click', () => {
            audio.playSound('click');
            if (onQuit) onQuit();
        });
    }

    _getSelectedAircraftName() {
        const a = AIRCRAFT_TYPES.find(a => a.id === this._selectedAircraft);
        return a ? a.name : 'Сокол';
    }

    getSelectedAircraft() { return this._selectedAircraft; }

    show() { if (this.container) this.container.style.display = 'flex'; }
    hide() { if (this.container) this.container.style.display = 'none'; }

    destroy() {
        if (this.container) this.container.innerHTML = '';
    }
}

export const menu = new MenuSystem();
