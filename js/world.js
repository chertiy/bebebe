// === WORLD.JS — Space environment: stars, nebulae, asteroids ===
import * as THREE from 'three';
import { randomRange, PRNG } from './utils.js';
import { settings } from './settings.js';

class World {
    constructor() {
        this.scene = null;
        this.starField = null;
        this.nebulae = [];
        this.asteroids = [];
        this.asteroidPool = [];
        this.obstacles = [];
        this.prng = new PRNG(42);
        this._asteroidGeos = [];
        this._asteroidMat = null;
        this._lastSpawnZ = 0;
    }

    init(scene) {
        this.scene = scene;
        this._createStarField();
        this._createNebulae();
        this._prepareAsteroidPool();
        this._lastSpawnZ = 0;
    }

    _createStarField() {
        const density = settings.get('starDensity');
        const count = Math.floor(5000 * density);
        const positions = new Float32Array(count * 3);
        const colors = new Float32Array(count * 3);
        const sizes = new Float32Array(count);

        const starColors = [
            [1.0, 0.95, 0.8],   // Warm white
            [0.8, 0.85, 1.0],   // Cool blue
            [1.0, 0.8, 0.6],    // Orange
            [0.9, 0.9, 1.0],    // White
            [1.0, 0.7, 0.7],    // Red
        ];

        for (let i = 0; i < count; i++) {
            const i3 = i * 3;
            const theta = Math.random() * Math.PI * 2;
            const phi = Math.acos(2 * Math.random() - 1);
            const r = 2000 + Math.random() * 3000;
            positions[i3] = r * Math.sin(phi) * Math.cos(theta);
            positions[i3 + 1] = r * Math.sin(phi) * Math.sin(theta);
            positions[i3 + 2] = r * Math.cos(phi);

            const col = starColors[Math.floor(Math.random() * starColors.length)];
            const brightness = 0.5 + Math.random() * 0.5;
            colors[i3] = col[0] * brightness;
            colors[i3 + 1] = col[1] * brightness;
            colors[i3 + 2] = col[2] * brightness;

            sizes[i] = 1.0 + Math.random() * 3.0;
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        geo.setAttribute('size', new THREE.BufferAttribute(sizes, 1));

        const mat = new THREE.PointsMaterial({
            size: 2,
            vertexColors: true,
            sizeAttenuation: false,
            transparent: true,
            opacity: 0.9,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });

        this.starField = new THREE.Points(geo, mat);
        this.starField.name = 'starField';
        this.scene.add(this.starField);
    }

    _createNebulae() {
        // Large colored nebula clouds using sprite particles
        const nebulaColors = [
            new THREE.Color(0x1a0033),
            new THREE.Color(0x003366),
            new THREE.Color(0x330011),
            new THREE.Color(0x002244),
            new THREE.Color(0x110033),
        ];

        for (let n = 0; n < 8; n++) {
            const count = 50;
            const positions = new Float32Array(count * 3);
            const color = nebulaColors[n % nebulaColors.length];
            const centerX = randomRange(-500, 500);
            const centerY = randomRange(-200, 200);
            const centerZ = randomRange(-2000, -500);

            for (let i = 0; i < count; i++) {
                positions[i * 3] = centerX + randomRange(-200, 200);
                positions[i * 3 + 1] = centerY + randomRange(-100, 100);
                positions[i * 3 + 2] = centerZ + randomRange(-200, 200);
            }

            const geo = new THREE.BufferGeometry();
            geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

            const mat = new THREE.PointsMaterial({
                size: 150,
                color: color,
                transparent: true,
                opacity: 0.08,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
                sizeAttenuation: true,
            });

            const nebula = new THREE.Points(geo, mat);
            nebula.name = 'nebula';
            this.scene.add(nebula);
            this.nebulae.push(nebula);
        }
    }

    _prepareAsteroidPool() {
        // Create several asteroid geometries for variety
        this._asteroidGeos = [];
        for (let i = 0; i < 5; i++) {
            const geo = new THREE.IcosahedronGeometry(1, 1);
            const pos = geo.attributes.position;
            for (let j = 0; j < pos.count; j++) {
                pos.setXYZ(j,
                    pos.getX(j) * (0.6 + Math.random() * 0.8),
                    pos.getY(j) * (0.6 + Math.random() * 0.8),
                    pos.getZ(j) * (0.6 + Math.random() * 0.8)
                );
            }
            pos.needsUpdate = true;
            geo.computeVertexNormals();
            this._asteroidGeos.push(geo);
        }

        this._asteroidMat = new THREE.MeshStandardMaterial({
            color: 0x665544,
            roughness: 0.9,
            metalness: 0.1,
            flatShading: true,
        });
    }

    _spawnAsteroid(playerZ) {
        const geo = this._asteroidGeos[Math.floor(Math.random() * this._asteroidGeos.length)];
        const scale = 2 + Math.random() * 12;
        const mesh = new THREE.Mesh(geo, this._asteroidMat);
        mesh.scale.setScalar(scale);
        mesh.position.set(
            randomRange(-150, 150),
            randomRange(-80, 80),
            playerZ - randomRange(300, 800)
        );
        mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
        mesh.userData = {
            rotSpeed: new THREE.Vector3(
                randomRange(-0.3, 0.3),
                randomRange(-0.3, 0.3),
                randomRange(-0.3, 0.3)
            ),
            radius: scale,
        };
        mesh.name = 'asteroid';
        this.scene.add(mesh);
        this.asteroids.push(mesh);
    }

    update(dt, playerPos) {
        // Scroll star field with player (wrap)
        if (this.starField) {
            this.starField.position.z = playerPos.z;
        }

        // Scroll nebulae
        for (const nebula of this.nebulae) {
            nebula.position.z = playerPos.z;
        }

        // Rotate asteroids
        for (let i = this.asteroids.length - 1; i >= 0; i--) {
            const a = this.asteroids[i];
            a.rotation.x += a.userData.rotSpeed.x * dt;
            a.rotation.y += a.userData.rotSpeed.y * dt;

            // Remove far behind asteroids
            if (a.position.z - playerPos.z > 200) {
                this.scene.remove(a);
                this.asteroids.splice(i, 1);
            }
        }

        // Spawn new asteroids ahead
        const density = settings.get('particleDensity');
        const spawnInterval = 50 / density;
        while (this._lastSpawnZ > playerPos.z - 800) {
            this._lastSpawnZ -= spawnInterval;
            if (Math.random() < 0.4 * density) {
                this._spawnAsteroid(this._lastSpawnZ);
            }
        }
    }

    // Check collision with asteroids
    checkCollision(pos, radius) {
        for (const a of this.asteroids) {
            const dist = pos.distanceTo(a.position);
            if (dist < radius + a.userData.radius) {
                return a;
            }
        }
        return null;
    }

    reset() {
        for (const a of this.asteroids) this.scene.remove(a);
        this.asteroids = [];
        this._lastSpawnZ = 0;
    }

    destroy() {
        this.reset();
        if (this.starField) this.scene.remove(this.starField);
        for (const n of this.nebulae) this.scene.remove(n);
    }
}

export const world = new World();
