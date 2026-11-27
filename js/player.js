// === PLAYER.JS — Player aircraft controller ===
import * as THREE from 'three';
import { lerp, clamp } from './utils.js';
import { settings } from './settings.js';
import { createAircraftMesh, getAircraftById } from './aircraft.js';
import { audio } from './audio.js';

class Player {
    constructor() {
        this.mesh = null;
        this.aircraft = null;
        this.position = new THREE.Vector3(0, 0, 0);
        this.velocity = new THREE.Vector3(0, 0, 0);
        this.rotation = new THREE.Euler(0, 0, 0, 'YXZ');
        this.quaternion = new THREE.Quaternion();
        this.health = 100;
        this.maxHealth = 100;
        this.shield = 0;
        this.maxShield = 50;
        this.speed = 0;
        this.baseSpeed = 300;
        this.boostSpeed = 600;
        this.isBoosting = false;
        this.isAlive = true;
        this.distanceTraveled = 0;

        // Ability
        this.abilityCooldown = 0;
        this.abilityActive = false;
        this.abilityTimer = 0;
        this.abilityType = 'shield';

        // Visual state
        this._targetPitch = 0;
        this._targetYaw = 0;
        this._targetRoll = 0;
        this._currentPitch = 0;
        this._currentYaw = 0;
        this._currentRoll = 0;
        this._barrelRollAngle = 0;
        this._trailParticles = [];
        this._invulnerable = false;
        this._cloaked = false;

        // Camera
        this._camOffset = new THREE.Vector3(0, 3, 10);
        this._camLookAhead = new THREE.Vector3(0, 0, -20);
        this._camPos = new THREE.Vector3();
        this._camTarget = new THREE.Vector3();

        // Shake
        this._shakeIntensity = 0;
        this._shakeDecay = 5;
    }

    init(scene, aircraftId, camera) {
        this.scene = scene;
        this.camera = camera;
        this.aircraft = getAircraftById(aircraftId);

        const diff = settings.getDifficulty();
        this.maxHealth = this.aircraft.maxHealth * diff.playerHealthMult;
        this.maxShield = this.aircraft.maxShield;
        this.health = this.maxHealth;
        this.shield = this.maxShield;
        this.baseSpeed = this.aircraft.baseSpeed;
        this.boostSpeed = this.aircraft.boostSpeed;
        this.speed = this.baseSpeed;
        this.abilityType = this.aircraft.ability.type;
        this.abilityCooldown = 0;
        this.abilityActive = false;
        this.isAlive = true;
        this.distanceTraveled = 0;
        this._invulnerable = false;
        this._cloaked = false;

        // Create mesh
        if (this.mesh) scene.remove(this.mesh);
        this.mesh = createAircraftMesh(aircraftId);
        this.position.set(0, 0, 0);
        this.mesh.position.copy(this.position);
        scene.add(this.mesh);

        // Engine trail
        this._createTrail();
    }

    _createTrail() {
        // Simple particle trail behind engines
        const trailGeo = new THREE.BufferGeometry();
        const trailCount = 60;
        const positions = new Float32Array(trailCount * 3);
        const alphas = new Float32Array(trailCount);
        trailGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        trailGeo.setAttribute('alpha', new THREE.BufferAttribute(alphas, 1));

        const trailMat = new THREE.PointsMaterial({
            color: this.isBoosting ? 0x00ccff : 0xff6600,
            size: 1.5,
            transparent: true,
            opacity: 0.6,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            sizeAttenuation: true,
        });

        this._trail = new THREE.Points(trailGeo, trailMat);
        this._trail.name = 'trail';
        this.scene.add(this._trail);
        this._trailPositions = [];
        for (let i = 0; i < trailCount; i++) {
            this._trailPositions.push(new THREE.Vector3());
        }
        this._trailHead = 0;
    }

    update(dt, inputState) {
        if (!this.isAlive) return;

        const aircraft = this.aircraft;
        const rollRate = aircraft.rollRate;
        const pitchRate = aircraft.pitchRate;
        const yawRate = aircraft.yawRate;

        // Boost
        this.isBoosting = inputState.boost;
        const targetSpeed = this.isBoosting ? this.boostSpeed : this.baseSpeed;
        this.speed = lerp(this.speed, targetSpeed, dt * 3);

        // Input -> target rotation rates
        this._targetPitch = inputState.pitch * pitchRate;
        this._targetYaw = inputState.yaw * yawRate;
        this._targetRoll = inputState.roll * rollRate;

        // Auto-roll on yaw
        this._targetRoll += -inputState.yaw * rollRate * 0.4;

        // Smooth rotation
        this._currentPitch = lerp(this._currentPitch, this._targetPitch, dt * 5);
        this._currentYaw = lerp(this._currentYaw, this._targetYaw, dt * 5);
        this._currentRoll = lerp(this._currentRoll, this._targetRoll, dt * 4);

        // Apply rotation
        const qPitch = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), this._currentPitch * dt);
        const qYaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this._currentYaw * dt);
        const qRoll = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), this._currentRoll * dt);

        this.quaternion.multiply(qYaw).multiply(qPitch).multiply(qRoll);
        this.quaternion.normalize();

        // Barrel roll
        if (inputState.barrelRoll !== 0) {
            this._barrelRollAngle += inputState.barrelRoll * dt * Math.PI * 4;
        } else {
            this._barrelRollAngle = lerp(this._barrelRollAngle, 0, dt * 8);
        }

        // Forward movement
        const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(this.quaternion);
        this.velocity.copy(forward).multiplyScalar(this.speed);
        this.position.addScaledVector(this.velocity, dt);
        this.distanceTraveled += this.speed * dt;

        // Clamp position (prevent going too far off-screen)
        this.position.x = clamp(this.position.x, -200, 200);
        this.position.y = clamp(this.position.y, -100, 100);

        // Update mesh
        this.mesh.position.copy(this.position);
        this.mesh.quaternion.copy(this.quaternion);

        // Visual tilt based on input
        const visualRoll = this._currentRoll * 0.3 + this._barrelRollAngle;
        const visualPitch = this._currentPitch * 0.1;
        const tiltQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(visualPitch, 0, visualRoll));
        this.mesh.quaternion.multiply(tiltQ);

        // Engine glow
        const engineLight = this.mesh.getObjectByName('engineLight');
        if (engineLight) {
            engineLight.intensity = this.isBoosting ? 5 : 2;
            engineLight.color.setHex(this.isBoosting ? 0x00ccff : 0xff4400);
        }
        const engineMesh = this.mesh.getObjectByName('engine');
        if (engineMesh) {
            engineMesh.material.emissiveIntensity = this.isBoosting ? 3.0 : 1.5;
            engineMesh.material.color.setHex(this.isBoosting ? 0x00ccff : 0xff6600);
            engineMesh.material.emissive.setHex(this.isBoosting ? 0x0088ff : 0xff4400);
        }

        // Trail
        if (this._trail) {
            this._trail.material.color.setHex(this.isBoosting ? 0x00ccff : 0xff6600);
        }

        // Update trail particles
        this._updateTrail(dt);

        // Ability
        this._updateAbility(dt, inputState);

        // Camera
        this._updateCamera(dt);

        // Shield regen
        if (this.shield < this.maxShield && !this.abilityActive) {
            this.shield = Math.min(this.maxShield, this.shield + 2 * dt);
        }

        // Shake decay
        if (this._shakeIntensity > 0) {
            this._shakeIntensity -= this._shakeDecay * dt;
            if (this._shakeIntensity < 0) this._shakeIntensity = 0;
        }

        // Cloak visual
        if (this._cloaked) {
            this.mesh.traverse(c => { if (c.isMesh) { c.material.opacity = 0.2; c.material.transparent = true; }});
        } else if (this.mesh) {
            this.mesh.traverse(c => { if (c.isMesh && c.material.name !== 'glassMat') { c.material.opacity = 1.0; c.material.transparent = false; }});
        }
    }

    _updateTrail(dt) {
        if (!this._trail) return;
        const pos = this._trail.geometry.attributes.position;
        const engineWorld = new THREE.Vector3(0, 0, 1.8).applyQuaternion(this.quaternion).add(this.position);

        this._trailPositions[this._trailHead].copy(engineWorld);
        this._trailHead = (this._trailHead + 1) % this._trailPositions.length;

        for (let i = 0; i < this._trailPositions.length; i++) {
            const idx = (this._trailHead + i) % this._trailPositions.length;
            const p = this._trailPositions[idx];
            pos.setXYZ(i, p.x, p.y, p.z);
        }
        pos.needsUpdate = true;
    }

    _updateAbility(dt, inputState) {
        if (this.abilityCooldown > 0) this.abilityCooldown -= dt;

        if (this.abilityActive) {
            this.abilityTimer -= dt;
            if (this.abilityTimer <= 0) {
                this.abilityActive = false;
                this._deactivateAbility();
            }
        }

        // Activate ability
        if (inputState.ability && this.abilityCooldown <= 0 && !this.abilityActive) {
            this.abilityActive = true;
            this.abilityTimer = this.aircraft.ability.duration;
            this.abilityCooldown = this.aircraft.ability.cooldown;
            this._activateAbility();
        }
    }

    _activateAbility() {
        const type = this.abilityType;
        switch (type) {
            case 'shield':
                this._invulnerable = true;
                this._createShieldEffect();
                audio.playSound('shield');
                break;
            case 'boost':
                this._invulnerable = true;
                this.speed = this.boostSpeed * 1.5;
                audio.playSound('boost');
                break;
            case 'emp':
                audio.playSound('emp');
                // EMP effect handled in main.js
                break;
            case 'cloak':
                this._cloaked = true;
                audio.playSound('cloak');
                break;
        }
    }

    _deactivateAbility() {
        this._invulnerable = false;
        this._cloaked = false;
        // Remove shield effect
        const shield = this.mesh?.getObjectByName('shieldEffect');
        if (shield) this.mesh.remove(shield);
    }

    _createShieldEffect() {
        const geo = new THREE.SphereGeometry(2.5, 16, 12);
        const mat = new THREE.MeshBasicMaterial({
            color: 0x3498db,
            transparent: true,
            opacity: 0.2,
            wireframe: true,
            blending: THREE.AdditiveBlending,
        });
        const shieldMesh = new THREE.Mesh(geo, mat);
        shieldMesh.name = 'shieldEffect';
        this.mesh.add(shieldMesh);
    }

    _updateCamera(dt) {
        if (!this.camera) return;

        // Camera follows behind player
        const behindOffset = new THREE.Vector3(0, 3, 10).applyQuaternion(this.quaternion);
        const targetCamPos = this.position.clone().add(behindOffset);
        this._camPos.lerp(targetCamPos, dt * 5);

        // Look ahead
        const lookAhead = new THREE.Vector3(0, 0.5, -20).applyQuaternion(this.quaternion);
        const targetLook = this.position.clone().add(lookAhead);
        this._camTarget.lerp(targetLook, dt * 5);

        // Camera shake
        if (this._shakeIntensity > 0 && settings.get('cameraShake')) {
            const shake = this._shakeIntensity;
            this._camPos.x += (Math.random() - 0.5) * shake;
            this._camPos.y += (Math.random() - 0.5) * shake;
        }

        this.camera.position.copy(this._camPos);
        this.camera.lookAt(this._camTarget);
    }

    takeDamage(amount) {
        if (this._invulnerable || this._cloaked) return;

        const diff = settings.getDifficulty();
        amount *= diff.enemyDamageMult;

        // Shield absorbs first
        if (this.shield > 0) {
            const absorbed = Math.min(this.shield, amount);
            this.shield -= absorbed;
            amount -= absorbed;
        }

        this.health -= amount;
        this._shakeIntensity = Math.min(amount * 0.3, 3);
        audio.playSound('hit');

        if (this.health <= 0) {
            this.health = 0;
            this.isAlive = false;
            this._onDeath();
        }
    }

    _onDeath() {
        audio.playSound('explosion');
        // Death handled in main.js
    }

    addShake(intensity) {
        this._shakeIntensity = Math.min(this._shakeIntensity + intensity, 5);
    }

    getPosition() { return this.position.clone(); }
    getForward() { return new THREE.Vector3(0, 0, -1).applyQuaternion(this.quaternion); }
    isInvulnerable() { return this._invulnerable; }
    isCloaked() { return this._cloaked; }
    getRadius() { return 2.0; }

    reset() {
        this.position.set(0, 0, 0);
        this.velocity.set(0, 0, 0);
        this.quaternion.identity();
        this._currentPitch = 0;
        this._currentYaw = 0;
        this._currentRoll = 0;
        this._barrelRollAngle = 0;
        this.distanceTraveled = 0;
        this._camPos.set(0, 3, 10);
        this._camTarget.set(0, 0, -20);
    }

    destroy() {
        if (this.mesh) this.scene?.remove(this.mesh);
        if (this._trail) this.scene?.remove(this._trail);
    }
}

export const player = new Player();
