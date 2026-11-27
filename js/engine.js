// === ENGINE.JS — Three.js scene, renderer, oil-painting post-processing ===
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { settings } from './settings.js';

// Oil painting Kuwahara-like filter shader
const OilPaintShader = {
    uniforms: {
        tDiffuse: { value: null },
        resolution: { value: new THREE.Vector2(1, 1) },
        radius: { value: 3.0 },
    },
    vertexShader: `
        varying vec2 vUv;
        void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
    `,
    fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform vec2 resolution;
        uniform float radius;
        varying vec2 vUv;

        void main() {
            vec2 texel = 1.0 / resolution;
            int r = int(radius);

            // Simplified Kuwahara filter — 4 quadrant sectors
            vec3 meanColor[4];
            float meanVar[4];

            for (int q = 0; q < 4; q++) {
                meanColor[q] = vec3(0.0);
                meanVar[q] = 0.0;
            }

            float count = 0.0;
            vec3 sumColor[4];
            vec3 sumSqColor[4];
            float counts[4];
            for (int q = 0; q < 4; q++) {
                sumColor[q] = vec3(0.0);
                sumSqColor[q] = vec3(0.0);
                counts[q] = 0.0;
            }

            for (int x = -3; x <= 3; x++) {
                for (int y = -3; y <= 3; y++) {
                    vec2 offset = vec2(float(x), float(y)) * texel;
                    vec3 col = texture2D(tDiffuse, vUv + offset).rgb;

                    int qx = x >= 0 ? 1 : 0;
                    int qy = y >= 0 ? 1 : 0;
                    int q = qx + qy * 2;

                    sumColor[q] += col;
                    sumSqColor[q] += col * col;
                    counts[q] += 1.0;
                }
            }

            float minVar = 1e10;
            vec3 result = vec3(0.0);
            for (int q = 0; q < 4; q++) {
                vec3 m = sumColor[q] / counts[q];
                vec3 v = sumSqColor[q] / counts[q] - m * m;
                float variance = v.r + v.g + v.b;
                if (variance < minVar) {
                    minVar = variance;
                    result = m;
                }
            }

            // Slight saturation boost for painterly feel
            float lum = dot(result, vec3(0.299, 0.587, 0.114));
            result = mix(vec3(lum), result, 1.15);

            gl_FragColor = vec4(result, 1.0);
        }
    `
};

// Vignette + tint shader
const VignetteShader = {
    uniforms: {
        tDiffuse: { value: null },
        tintColor: { value: new THREE.Vector3(0, 0, 0) },
        tintStrength: { value: 0.0 },
        vignetteStrength: { value: 0.4 },
    },
    vertexShader: `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform vec3 tintColor;
        uniform float tintStrength;
        uniform float vignetteStrength;
        varying vec2 vUv;
        void main() {
            vec4 col = texture2D(tDiffuse, vUv);
            // Vignette
            vec2 center = vUv - 0.5;
            float dist = length(center);
            float vig = 1.0 - smoothstep(0.3, 0.9, dist) * vignetteStrength;
            col.rgb *= vig;
            // Tint
            col.rgb = mix(col.rgb, tintColor, tintStrength);
            gl_FragColor = col;
        }
    `
};

class Engine {
    constructor() {
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.composer = null;
        this.bloomPass = null;
        this.oilPass = null;
        this.vignettePass = null;
        this.clock = new THREE.Clock();
        this.renderCallbacks = [];
        this._animId = null;
        this._lastTime = 0;
    }

    init(canvas) {
        // Scene
        this.scene = new THREE.Scene();
        this.scene.fog = new THREE.FogExp2(0x000011, 0.0003);

        // Camera
        this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 10000);
        this.camera.position.set(0, 2, 8);

        // Renderer
        this.renderer = new THREE.WebGLRenderer({
            canvas,
            antialias: settings.get('graphicsQuality') !== 'low',
            powerPreference: 'high-performance',
            alpha: false,
        });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2) * settings.get('resolution'));
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.0;
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;

        // Lights
        const ambient = new THREE.AmbientLight(0x334466, 0.4);
        ambient.name = 'ambientLight';
        this.scene.add(ambient);

        const sun = new THREE.DirectionalLight(0xffeedd, 1.0);
        sun.position.set(100, 50, -100);
        sun.name = 'sunLight';
        this.scene.add(sun);

        const fill = new THREE.DirectionalLight(0x446688, 0.3);
        fill.position.set(-50, -20, 50);
        this.scene.add(fill);

        // Post-processing
        this._setupPostProcessing();

        // Resize
        window.addEventListener('resize', () => this._onResize());
        this._onResize();

        // Settings listener
        settings.onChange((key) => {
            if (key === '*' || key === 'graphicsQuality' || key === 'resolution' || key === 'postProcessing' || key === 'bloomEnabled' || key === 'oilPaintEffect') {
                this._updateQuality();
            }
        });
    }

    _setupPostProcessing() {
        const size = new THREE.Vector2(window.innerWidth, window.innerHeight);
        this.composer = new EffectComposer(this.renderer);

        const renderPass = new RenderPass(this.scene, this.camera);
        this.composer.addPass(renderPass);

        // Bloom
        this.bloomPass = new UnrealBloomPass(size, 0.5, 0.4, 0.85);
        this.composer.addPass(this.bloomPass);

        // Oil paint
        this.oilPass = new ShaderPass(OilPaintShader);
        this.oilPass.uniforms.resolution.value.set(window.innerWidth, window.innerHeight);
        this.composer.addPass(this.oilPass);

        // Vignette + tint
        this.vignettePass = new ShaderPass(VignetteShader);
        this.composer.addPass(this.vignettePass);

        this._updateQuality();
    }

    _updateQuality() {
        const pp = settings.get('postProcessing');
        const bloom = settings.get('bloomEnabled');
        const oil = settings.get('oilPaintEffect');
        const res = settings.get('resolution');

        this.bloomPass.enabled = pp && bloom;
        this.oilPass.enabled = pp && oil;
        this.vignettePass.enabled = pp;

        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2) * res);
    }

    setDifficultyTint(tint) {
        if (this.vignettePass && tint) {
            this.vignettePass.uniforms.tintColor.value.set(tint[0], tint[1], tint[2]);
            this.vignettePass.uniforms.tintStrength.value = 0.15;
        } else if (this.vignettePass) {
            this.vignettePass.uniforms.tintStrength.value = 0.0;
        }
    }

    _onResize() {
        const w = window.innerWidth;
        const h = window.innerHeight;
        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(w, h);
        if (this.composer) this.composer.setSize(w, h);
        if (this.oilPass) this.oilPass.uniforms.resolution.value.set(w, h);
    }

    startLoop(callback) {
        this.renderCallbacks.push(callback);
        if (!this._animId) {
            this._lastTime = performance.now();
            this._loop();
        }
    }

    _loop() {
        this._animId = requestAnimationFrame(() => this._loop());
        const now = performance.now();
        const dt = Math.min((now - this._lastTime) / 1000, 0.1); // cap at 100ms
        this._lastTime = now;

        for (const cb of this.renderCallbacks) cb(dt);

        if (settings.get('postProcessing') && this.composer) {
            this.composer.render();
        } else {
            this.renderer.render(this.scene, this.camera);
        }
    }

    stopLoop() {
        if (this._animId) { cancelAnimationFrame(this._animId); this._animId = null; }
        this.renderCallbacks = [];
    }

    getScene() { return this.scene; }
    getCamera() { return this.camera; }
    getRenderer() { return this.renderer; }
}

export const engine = new Engine();
