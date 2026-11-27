// === ENEMIES.JS — Enemy spawning, AI, wave system, projectiles ===
import * as THREE from 'three';
import { randomRange, clamp } from './utils.js';
import { settings } from './settings.js';
import { audio } from './audio.js';

// Enemy type definitions
const ENEMY_TYPES = {
    scout: {
        name: 'Разведчик',
        health: 20, speed: 350, size: 1.2, color: 0x55ff55,
        weapons: ['laser'],
        fireRate: 1.5, damage: 5, score: 100,
        behavior: 'chase',
    },
    fighter: {
        name: 'Истребитель',
        health: 40, speed: 280, size: 1.8, color: 0xff5555,
        weapons: ['laser', 'laser'],
        fireRate: 1.0, damage: 8, score: 200,
        behavior: 'strafe',
    },
    bomber: {
        name: 'Бомбардировщик',
        health: 80, speed: 180, size: 3.0, color: 0xffaa33,
        weapons: ['rocket'],
        fireRate: 2.5, damage: 25, score: 350,
        behavior: 'approach',
    },
    cruiser: {
        name: 'Крейсер',
        health: 200, speed: 150, size: 5.0, color: 0xaa44ff,
        weapons: ['laser', 'laser', 'cannon'],
        fireRate: 0.8, damage: 12, score: 600,
        behavior: 'orbit',
    },
    battleship: {
        name: 'Линкор',
        health: 500, speed: 100, size: 8.0, color: 0xff2222,
        weapons: ['cannon', 'cannon', 'rocket', 'jammer'],
        fireRate: 0.6, damage: 15, score: 1200,
        behavior: 'orbit',
    },
};

// Wave definitions
function getWaveConfig(waveNumber) {
    const diff = settings.getDifficulty();
    const base = Math.floor(waveNumber / 3);
    const configs = [];

    // Add scouts (always)
    configs.push({
        type: 'scout',
        count: Math.floor((2 + waveNumber * 0.5) * diff.enemyCountMult),
    });

    // Add fighters from wave 2
    if (waveNumber >= 2) {
        configs.push({
            type: 'fighter',
            count: Math.floor((1 + (waveNumber - 1) * 0.4) * diff.enemyCountMult),
        });
    }

    // Add bombers from wave 4
    if (waveNumber >= 4) {
        configs.push({
            type: 'bomber',
            count: Math.floor((1 + (waveNumber - 3) * 0.3) * diff.enemyCountMult),
        });
    }

    // Add cruisers from wave 7
    if (waveNumber >= 7) {
        configs.push({
            type: 'cruiser',
            count: Math.floor((1 + (waveNumber - 6) * 0.2) * diff.enemyCountMult),
        });
    }

    // Boss wave every 5 waves
    if (waveNumber % 5 === 0 && waveNumber > 0) {
        configs.push({
            type: 'battleship',
            count: Math.max(1, Math.floor(waveNumber / 10)),
        });
    }

    return configs;
}

class EnemySystem {
    constructor() {
        this.scene = null;
        this.enemies = [];
        this.projectiles = [];
        this.waveNumber = 0;
        this.waveTimer = 0;
        this.waveDelay = 15; // seconds between waves
        this.waveActive = false;
        this.totalScore = 0;
        this._projectileMat = null;
        this._rocketMat = null;
        this._empDisabledTimer = 0;
        this._jammerActive = false;
        this._onWaveCallback = null;
        this._onJammerCallback = null;
    }

    init(scene) {
        this.scene = scene;
        this.enemies = [];
        this.projectiles = [];
        this.waveNumber = 0;
        this.waveTimer = 8; // first wave after 8 sec
        this.totalScore = 0;
        this._empDisabledTimer = 0;
        this._jammerActive = false;

        this._projectileMat = new THREE.MeshBasicMaterial({
            color: 0xff0000,
            transparent: true,
            opacity: 0.9,
            blending: THREE.AdditiveBlending,
        });
        this._rocketMat = new THREE.MeshBasicMaterial({
            color: 0xff6600,
            transparent: true,
            opacity: 0.9,
        });
    }

    onWave(fn) { this._onWaveCallback = fn; }
    onJammer(fn) { this._onJammerCallback = fn; }

    update(dt, playerPos, playerCloaked) {
        const diff = settings.getDifficulty();

        // EMP disable timer
        if (this._empDisabledTimer > 0) {
            this._empDisabledTimer -= dt;
        }

        // Wave timer
        this.waveTimer -= dt;
        if (this.waveTimer <= 0 && !this.waveActive) {
            this.waveNumber++;
            this._spawnWave(playerPos);
            this.waveTimer = this.waveDelay * diff.waveDelayMult;
        }

        // Check if wave is cleared
        if (this.waveActive && this.enemies.length === 0) {
            this.waveActive = false;
        }

        // Update enemies
        this._jammerActive = false;
        for (let i = this.enemies.length - 1; i >= 0; i--) {
            const enemy = this.enemies[i];

            // Skip if EMP disabled
            if (this._empDisabledTimer > 0) {
                // Just float, no action
                enemy.mesh.rotation.z += dt;
                continue;
            }

            this._updateEnemy(enemy, dt, playerPos, playerCloaked, diff);

            // Remove dead enemies
            if (enemy.health <= 0) {
                this._destroyEnemy(enemy, i);
            }

            // Remove far away enemies
            if (enemy.mesh.position.distanceTo(playerPos) > 1000) {
                this.scene.remove(enemy.mesh);
                this.enemies.splice(i, 1);
            }
        }

        // Update projectiles
        for (let i = this.projectiles.length - 1; i >= 0; i--) {
            const p = this.projectiles[i];
            p.mesh.position.addScaledVector(p.velocity, dt);
            p.life -= dt;

            if (p.life <= 0) {
                this.scene.remove(p.mesh);
                this.projectiles.splice(i, 1);
            }
        }

        // Jammer notification
        if (this._onJammerCallback) {
            this._onJammerCallback(this._jammerActive);
        }
    }

    _spawnWave(playerPos) {
        const configs = getWaveConfig(this.waveNumber);
        this.waveActive = true;

        audio.playSound('wave');
        if (this._onWaveCallback) this._onWaveCallback(this.waveNumber);

        for (const config of configs) {
            const type = ENEMY_TYPES[config.type];
            for (let i = 0; i < config.count; i++) {
                this._spawnEnemy(config.type, type, playerPos);
            }
        }
    }

    _spawnEnemy(typeName, type, playerPos) {
        const diff = settings.getDifficulty();

        // Create mesh
        const geo = this._createEnemyGeo(typeName, type.size);
        const mat = new THREE.MeshStandardMaterial({
            color: type.color,
            emissive: type.color,
            emissiveIntensity: 0.3,
            metalness: 0.7,
            roughness: 0.3,
            flatShading: true,
        });
        const mesh = new THREE.Mesh(geo, mat);

        // Spawn position: behind and around player
        const angle = randomRange(0, Math.PI * 2);
        const dist = randomRange(200, 400);
        mesh.position.set(
            playerPos.x + Math.cos(angle) * dist * 0.5,
            playerPos.y + randomRange(-50, 50),
            playerPos.z + dist
        );

        // Add engine glow
        const glowGeo = new THREE.SphereGeometry(type.size * 0.2, 6, 6);
        const glowMat = new THREE.MeshBasicMaterial({
            color: type.color,
            transparent: true,
            opacity: 0.6,
            blending: THREE.AdditiveBlending,
        });
        const glow = new THREE.Mesh(glowGeo, glowMat);
        glow.position.z = type.size * 0.5;
        mesh.add(glow);

        const enemy = {
            mesh,
            type: typeName,
            typeData: type,
            health: type.health,
            maxHealth: type.health,
            speed: type.speed * diff.enemySpeedMult,
            fireTimer: randomRange(0, type.fireRate),
            behavior: type.behavior,
            orbitAngle: randomRange(0, Math.PI * 2),
            strafeDir: Math.random() > 0.5 ? 1 : -1,
            weapons: type.weapons,
        };

        mesh.name = 'enemy_' + typeName;
        this.scene.add(mesh);
        this.enemies.push(enemy);
    }

    _createEnemyGeo(type, size) {
        switch (type) {
            case 'scout':
                return new THREE.ConeGeometry(size * 0.4, size, 4);
            case 'fighter': {
                const g = new THREE.ConeGeometry(size * 0.5, size * 1.2, 5);
                g.rotateX(Math.PI / 2);
                return g;
            }
            case 'bomber': {
                const g = new THREE.BoxGeometry(size * 0.8, size * 0.5, size * 1.2);
                return g;
            }
            case 'cruiser': {
                const g = new THREE.CylinderGeometry(size * 0.3, size * 0.5, size * 1.5, 6);
                g.rotateX(Math.PI / 2);
                return g;
            }
            case 'battleship': {
                const g = new THREE.BoxGeometry(size * 0.6, size * 0.4, size * 2);
                return g;
            }
            default:
                return new THREE.SphereGeometry(size * 0.5, 8, 6);
        }
    }

    _updateEnemy(enemy, dt, playerPos, playerCloaked, diff) {
        const mesh = enemy.mesh;
        const toPlayer = new THREE.Vector3().subVectors(playerPos, mesh.position);
        const distToPlayer = toPlayer.length();
        const dirToPlayer = toPlayer.normalize();

        // Don't target if player is cloaked
        const hasTarget = !playerCloaked;

        // Look at player
        if (hasTarget) {
            const targetQ = new THREE.Quaternion();
            const lookMat = new THREE.Matrix4().lookAt(mesh.position, playerPos, new THREE.Vector3(0, 1, 0));
            targetQ.setFromRotationMatrix(lookMat);
            mesh.quaternion.slerp(targetQ, dt * 2);
        }

        // Movement behavior
        switch (enemy.behavior) {
            case 'chase':
                if (hasTarget && distToPlayer > 30) {
                    mesh.position.addScaledVector(dirToPlayer, enemy.speed * dt);
                }
                break;
            case 'strafe':
                if (hasTarget) {
                    if (distToPlayer > 60) {
                        mesh.position.addScaledVector(dirToPlayer, enemy.speed * dt);
                    }
                    // Strafe
                    const strafeDir = new THREE.Vector3(-dirToPlayer.z, 0, dirToPlayer.x).multiplyScalar(enemy.strafeDir);
                    mesh.position.addScaledVector(strafeDir, enemy.speed * 0.5 * dt);
                    // Flip strafe periodically
                    if (Math.random() < dt * 0.3) enemy.strafeDir *= -1;
                }
                break;
            case 'approach':
                if (hasTarget && distToPlayer > 80) {
                    mesh.position.addScaledVector(dirToPlayer, enemy.speed * dt);
                } else if (hasTarget) {
                    // Slow approach
                    mesh.position.addScaledVector(dirToPlayer, enemy.speed * 0.2 * dt);
                }
                break;
            case 'orbit':
                if (hasTarget) {
                    enemy.orbitAngle += dt * 0.5;
                    const orbitDist = 100 + enemy.typeData.size * 5;
                    const target = new THREE.Vector3(
                        playerPos.x + Math.cos(enemy.orbitAngle) * orbitDist,
                        playerPos.y + Math.sin(enemy.orbitAngle * 0.5) * 30,
                        playerPos.z + Math.sin(enemy.orbitAngle) * orbitDist
                    );
                    const toTarget = target.sub(mesh.position).normalize();
                    mesh.position.addScaledVector(toTarget, enemy.speed * dt);
                }
                break;
        }

        // Fire weapons
        if (hasTarget && distToPlayer < 300) {
            enemy.fireTimer -= dt;
            if (enemy.fireTimer <= 0) {
                enemy.fireTimer = enemy.typeData.fireRate;
                this._fireWeapon(enemy, dirToPlayer, diff);
            }
        }

        // Jammer
        if (enemy.weapons.includes('jammer') && distToPlayer < 200) {
            this._jammerActive = true;
        }
    }

    _fireWeapon(enemy, direction, diff) {
        const weaponType = enemy.weapons[Math.floor(Math.random() * enemy.weapons.length)];
        if (weaponType === 'jammer') return; // Jammer is passive

        const damage = enemy.typeData.damage * diff.enemyDamageMult;
        const pos = enemy.mesh.position.clone();

        switch (weaponType) {
            case 'laser':
                this._fireLaser(pos, direction, damage);
                break;
            case 'rocket':
                this._fireRocket(pos, direction, damage);
                break;
            case 'cannon':
                this._fireCannon(pos, direction, damage);
                break;
        }
    }

    _fireLaser(pos, dir, damage) {
        const geo = new THREE.CylinderGeometry(0.1, 0.1, 3, 4);
        geo.rotateX(Math.PI / 2);
        const mesh = new THREE.Mesh(geo, this._projectileMat);
        mesh.position.copy(pos);
        mesh.lookAt(pos.clone().add(dir));
        this.scene.add(mesh);
        this.projectiles.push({
            mesh, velocity: dir.clone().multiplyScalar(500),
            damage, life: 3, type: 'laser', radius: 0.5
        });
    }

    _fireRocket(pos, dir, damage) {
        const geo = new THREE.ConeGeometry(0.3, 1.5, 6);
        geo.rotateX(Math.PI / 2);
        const mesh = new THREE.Mesh(geo, this._rocketMat);
        mesh.position.copy(pos);
        mesh.lookAt(pos.clone().add(dir));

        // Add rocket trail light
        const light = new THREE.PointLight(0xff4400, 1, 10);
        mesh.add(light);

        this.scene.add(mesh);
        this.projectiles.push({
            mesh, velocity: dir.clone().multiplyScalar(300),
            damage: damage * 2, life: 5, type: 'rocket', radius: 1.5
        });
    }

    _fireCannon(pos, dir, damage) {
        const geo = new THREE.SphereGeometry(0.5, 6, 6);
        const mat = new THREE.MeshBasicMaterial({
            color: 0xaa44ff,
            transparent: true,
            opacity: 0.9,
            blending: THREE.AdditiveBlending,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.copy(pos);
        this.scene.add(mesh);
        this.projectiles.push({
            mesh, velocity: dir.clone().multiplyScalar(400),
            damage: damage * 1.5, life: 4, type: 'cannon', radius: 1.0
        });
    }

    checkPlayerCollisions(playerPos, playerRadius) {
        const hits = [];
        for (let i = this.projectiles.length - 1; i >= 0; i--) {
            const p = this.projectiles[i];
            const dist = p.mesh.position.distanceTo(playerPos);
            if (dist < playerRadius + p.radius) {
                hits.push(p);
                this.scene.remove(p.mesh);
                this.projectiles.splice(i, 1);
            }
        }
        return hits;
    }

    damageEnemy(enemyMesh, damage) {
        const enemy = this.enemies.find(e => e.mesh === enemyMesh);
        if (enemy) {
            enemy.health -= damage;
            // Flash
            enemy.mesh.material.emissiveIntensity = 1.0;
            setTimeout(() => { if (enemy.mesh.material) enemy.mesh.material.emissiveIntensity = 0.3; }, 100);
        }
    }

    _destroyEnemy(enemy, index) {
        this.totalScore += enemy.typeData.score;
        this._createExplosion(enemy.mesh.position, enemy.typeData.size);
        this.scene.remove(enemy.mesh);
        this.enemies.splice(index, 1);
        audio.playSound('explosion');
    }

    _createExplosion(pos, size) {
        const count = Math.floor(15 * size * settings.get('particleDensity'));
        const positions = new Float32Array(count * 3);
        const velocities = [];

        for (let i = 0; i < count; i++) {
            positions[i * 3] = pos.x;
            positions[i * 3 + 1] = pos.y;
            positions[i * 3 + 2] = pos.z;
            velocities.push(new THREE.Vector3(
                randomRange(-1, 1), randomRange(-1, 1), randomRange(-1, 1)
            ).normalize().multiplyScalar(randomRange(10, 50)));
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        const mat = new THREE.PointsMaterial({
            color: 0xff6600,
            size: 2,
            transparent: true,
            opacity: 1,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            sizeAttenuation: true,
        });
        const particles = new THREE.Points(geo, mat);
        this.scene.add(particles);

        // Animate explosion
        let life = 1.0;
        const animate = () => {
            life -= 0.016;
            if (life <= 0) {
                this.scene.remove(particles);
                return;
            }
            const posAttr = particles.geometry.attributes.position;
            for (let i = 0; i < count; i++) {
                posAttr.array[i * 3] += velocities[i].x * 0.016;
                posAttr.array[i * 3 + 1] += velocities[i].y * 0.016;
                posAttr.array[i * 3 + 2] += velocities[i].z * 0.016;
            }
            posAttr.needsUpdate = true;
            mat.opacity = life;
            requestAnimationFrame(animate);
        };
        requestAnimationFrame(animate);
    }

    applyEMP(playerPos, radius) {
        this._empDisabledTimer = 6;
        // Visual EMP wave
        const geo = new THREE.SphereGeometry(1, 16, 12);
        const mat = new THREE.MeshBasicMaterial({
            color: 0x00aaff,
            transparent: true,
            opacity: 0.3,
            wireframe: true,
            blending: THREE.AdditiveBlending,
        });
        const wave = new THREE.Mesh(geo, mat);
        wave.position.copy(playerPos);
        this.scene.add(wave);

        let scale = 1;
        const expand = () => {
            scale += 10;
            wave.scale.setScalar(scale);
            mat.opacity -= 0.005;
            if (scale < radius && mat.opacity > 0) {
                requestAnimationFrame(expand);
            } else {
                this.scene.remove(wave);
            }
        };
        requestAnimationFrame(expand);
    }

    getEnemiesInRadius(pos, radius) {
        return this.enemies.filter(e => e.mesh.position.distanceTo(pos) < radius);
    }

    isJammerActive() { return this._jammerActive; }

    reset() {
        for (const e of this.enemies) this.scene.remove(e.mesh);
        for (const p of this.projectiles) this.scene.remove(p.mesh);
        this.enemies = [];
        this.projectiles = [];
        this.waveNumber = 0;
        this.waveTimer = 8;
        this.totalScore = 0;
        this._empDisabledTimer = 0;
        this._jammerActive = false;
    }

    destroy() { this.reset(); }
}

export const enemySystem = new EnemySystem();
