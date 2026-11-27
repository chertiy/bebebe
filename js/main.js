// === MAIN.JS — Game entry point, state management, main loop ===
import * as THREE from 'three';
import { engine } from './engine.js';
import { player } from './player.js';
import { input } from './input.js';
import { world } from './world.js';
import { enemySystem } from './enemies.js';
import { hud } from './hud.js';
import { menu } from './menu.js';
import { audio } from './audio.js';
import { settings } from './settings.js';
import { isMobile } from './utils.js';

// Game state
const TOTAL_DISTANCE = 10000000; // 10,000,000 km
const GAME_DURATION = 25 * 60;   // 25 minutes in seconds

let gameState = 'menu'; // menu, playing, paused, gameover
let gameTime = 0;
let distanceTraveled = 0;
let fpsCounter = 0;
let fpsTimer = 0;
let currentFPS = 0;
let _pauseKeyReleased = true;

// Player weapons
let playerProjectiles = [];
let fireTimer = 0;
const FIRE_RATE = 0.15; // seconds between shots

function init() {
    const canvas = document.getElementById('game-canvas');
    engine.init(canvas);
    input.init(canvas);

    menu.init();
    hud.init();

    // Set difficulty tint
    const diff = settings.getDifficulty();
    engine.setDifficultyTint(diff.ambientTint);

    // Settings listener for difficulty tint
    settings.onChange((key) => {
        if (key === 'difficulty' || key === '*') {
            const d = settings.getDifficulty();
            engine.setDifficultyTint(d.ambientTint);
            // Update ambient light for hardcore
            const ambient = engine.getScene().getObjectByName('ambientLight');
            if (ambient && d.ambientTint) {
                ambient.color.setRGB(d.ambientTint[0] * 2, d.ambientTint[1] * 2, d.ambientTint[2] * 2);
            } else if (ambient) {
                ambient.color.setHex(0x334466);
            }
        }
    });

    // Menu callbacks
    menu.onStart((aircraftId) => {
        startGame(aircraftId);
    });

    // Show intro
    menu.showIntro();

    // Start render loop (always running for menu background)
    engine.startLoop((dt) => {
        if (gameState === 'playing') {
            gameUpdate(dt);
        }
    });
}

function startGame(aircraftId) {
    gameState = 'playing';
    gameTime = 0;
    distanceTraveled = 0;
    fireTimer = 0;
    playerProjectiles = [];

    // Init systems
    const scene = engine.getScene();
    const camera = engine.getCamera();

    world.init(scene);
    player.init(scene, aircraftId, camera);
    enemySystem.init(scene);

    // Enemy wave callback
    enemySystem.onWave((waveNum) => {
        hud.showNotification(`⚔️ ВОЛНА ${waveNum}`, 'warning', 3);
    });

    enemySystem.onJammer((active) => {
        // Jammer distortion effect
        if (engine.vignettePass) {
            if (active) {
                engine.vignettePass.uniforms.vignetteStrength.value = 0.8;
            } else {
                const diff = settings.getDifficulty();
                engine.vignettePass.uniforms.vignetteStrength.value = 0.4;
            }
        }
    });

    // Start music
    audio.startMusic();

    // Show HUD
    hud.show();
    hud.showNotification('🚀 Миссия начата! Доставьте груз!', 'info', 4);

    // Difficulty tint
    const diff = settings.getDifficulty();
    engine.setDifficultyTint(diff.ambientTint);
}

function gameUpdate(dt) {
    if (gameState !== 'playing') return;

    gameTime += dt;

    // FPS counter
    fpsCounter++;
    fpsTimer += dt;
    if (fpsTimer >= 1) {
        currentFPS = fpsCounter;
        fpsCounter = 0;
        fpsTimer = 0;
    }

    // Update input
    input.update(dt);
    const inputState = input.getState();

    // Pause
    if (inputState.pause && _pauseKeyReleased) {
        _pauseKeyReleased = false;
        pauseGame();
        return;
    }
    if (!inputState.pause) _pauseKeyReleased = true;

    // Update player
    player.update(dt, inputState);

    // Calculate distance (map game distance to 10M km over 25 minutes)
    const speedKm = (player.speed / player.baseSpeed) * (TOTAL_DISTANCE / GAME_DURATION);
    distanceTraveled += speedKm * dt;

    // Player fire
    if (inputState.fire) {
        fireTimer -= dt;
        if (fireTimer <= 0) {
            fireTimer = FIRE_RATE;
            firePlayerWeapon();
        }
    }

    // Update player projectiles
    updatePlayerProjectiles(dt);

    // Update world
    world.update(dt, player.position);

    // Update enemies
    enemySystem.update(dt, player.position, player.isCloaked());

    // EMP ability
    if (player.abilityActive && player.abilityType === 'emp' && player.abilityTimer >= player.aircraft.ability.duration - 0.1) {
        enemySystem.applyEMP(player.position, 300);
    }

    // Collision: enemy projectiles vs player
    const hits = enemySystem.checkPlayerCollisions(player.position, player.getRadius());
    for (const hit of hits) {
        player.takeDamage(hit.damage);
        if (settings.get('showDamageIndicator')) {
            showDamageFlash();
        }
    }

    // Collision: player vs asteroids
    const asteroidHit = world.checkCollision(player.position, player.getRadius());
    if (asteroidHit) {
        player.takeDamage(15);
        player.addShake(2);
        if (settings.get('showDamageIndicator')) showDamageFlash();
    }

    // Check win/lose
    if (!player.isAlive) {
        endGame(false);
        return;
    }
    if (distanceTraveled >= TOTAL_DISTANCE) {
        endGame(true);
        return;
    }

    // Update HUD
    const distRemaining = Math.max(0, TOTAL_DISTANCE - distanceTraveled);
    hud.update({
        wave: enemySystem.waveNumber,
        distanceRemaining: distRemaining,
        distanceTraveled: distanceTraveled,
        totalDistance: TOTAL_DISTANCE,
        score: enemySystem.totalScore,
        health: player.health,
        maxHealth: player.maxHealth,
        shield: player.shield,
        maxShield: player.maxShield,
        speed: speedKm / 1000, // display in K km/s
        abilityIcon: player.aircraft.ability.icon,
        abilityName: player.aircraft.ability.name,
        abilityCooldown: player.abilityCooldown,
        jammerActive: enemySystem.isJammerActive(),
        fps: currentFPS,
        playerX: player.position.x,
        playerZ: player.position.z,
        enemyPositions: enemySystem.enemies.map(e => ({
            x: e.mesh.position.x,
            z: e.mesh.position.z
        })),
    });
}

function firePlayerWeapon() {
    const scene = engine.getScene();
    const pos = player.position.clone();
    const forward = player.getForward();

    const geo = new THREE.CylinderGeometry(0.08, 0.08, 2.5, 4);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
        color: 0x00ff88,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
    });

    // Twin guns
    for (let side = -1; side <= 1; side += 2) {
        const offset = new THREE.Vector3(side * 0.8, 0, -2).applyQuaternion(player.quaternion);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.copy(pos).add(offset);
        mesh.lookAt(mesh.position.clone().add(forward));
        scene.add(mesh);
        playerProjectiles.push({
            mesh,
            velocity: forward.clone().multiplyScalar(800),
            life: 2,
            damage: 10,
            radius: 0.5,
        });
    }

    audio.playSound('laser');
}

function updatePlayerProjectiles(dt) {
    const scene = engine.getScene();
    for (let i = playerProjectiles.length - 1; i >= 0; i--) {
        const p = playerProjectiles[i];
        p.mesh.position.addScaledVector(p.velocity, dt);
        p.life -= dt;

        // Check collision with enemies
        for (const enemy of enemySystem.enemies) {
            const dist = p.mesh.position.distanceTo(enemy.mesh.position);
            if (dist < p.radius + enemy.typeData.size) {
                enemySystem.damageEnemy(enemy.mesh, p.damage);
                scene.remove(p.mesh);
                playerProjectiles.splice(i, 1);
                break;
            }
        }

        if (p.life <= 0) {
            scene.remove(p.mesh);
            playerProjectiles.splice(i, 1);
        }
    }
}

function showDamageFlash() {
    const overlay = document.getElementById('damage-flash');
    if (overlay) {
        overlay.style.opacity = '0.4';
        setTimeout(() => overlay.style.opacity = '0', 200);
    }
}

function pauseGame() {
    gameState = 'paused';
    menu.showPause(
        () => { gameState = 'playing'; },
        () => {
            cleanup();
            menu.showMainMenu();
        }
    );
}

function endGame(won) {
    gameState = 'gameover';
    audio.stopMusic();

    const state = {
        won,
        distanceTraveled,
        totalDistance: TOTAL_DISTANCE,
        score: enemySystem.totalScore + (won ? 10000 : 0),
        wave: enemySystem.waveNumber,
        time: gameTime,
    };

    hud.hide();
    menu.showGameOver(state,
        () => { // Restart
            cleanup();
            startGame(menu.getSelectedAircraft());
        },
        () => { // Quit
            cleanup();
            menu.showMainMenu();
        }
    );
}

function cleanup() {
    const scene = engine.getScene();
    // Remove player projectiles
    for (const p of playerProjectiles) scene.remove(p.mesh);
    playerProjectiles = [];

    player.destroy();
    world.destroy();
    enemySystem.destroy();
    audio.stopMusic();
    hud.hide();
    gameState = 'menu';
}

// Initialize on load
window.addEventListener('DOMContentLoaded', init);

// Prevent scrolling on mobile
document.addEventListener('touchmove', e => {
    if (gameState === 'playing') e.preventDefault();
}, { passive: false });
