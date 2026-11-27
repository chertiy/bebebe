// === AIRCRAFT.JS — Aircraft definitions and mesh generation ===
import * as THREE from 'three';

export const AIRCRAFT_TYPES = [
    {
        id: 'falcon',
        name: 'Сокол',
        description: 'Сбалансированный истребитель. Щит поглощает урон.',
        stats: { speed: 7, agility: 7, armor: 7, special: 7 },
        color: 0x3498db,
        accentColor: 0x2980b9,
        ability: {
            name: 'Энергощит',
            description: 'Активирует щит, поглощающий урон 5 сек.',
            icon: '🛡️',
            cooldown: 12,
            duration: 5,
            type: 'shield'
        },
        maxHealth: 100,
        maxShield: 50,
        baseSpeed: 300,
        boostSpeed: 600,
        rollRate: 3.5,
        pitchRate: 2.5,
        yawRate: 2.0,
    },
    {
        id: 'viper',
        name: 'Гадюка',
        description: 'Скоростной перехватчик. Супер-буст для рывков.',
        stats: { speed: 10, agility: 8, armor: 4, special: 8 },
        color: 0xe74c3c,
        accentColor: 0xc0392b,
        ability: {
            name: 'Супер-буст',
            description: 'Мгновенное ускорение и неуязвимость на 3 сек.',
            icon: '🚀',
            cooldown: 10,
            duration: 3,
            type: 'boost'
        },
        maxHealth: 70,
        maxShield: 30,
        baseSpeed: 400,
        boostSpeed: 900,
        rollRate: 4.5,
        pitchRate: 3.0,
        yawRate: 2.5,
    },
    {
        id: 'titan',
        name: 'Титан',
        description: 'Тяжёлый штурмовик. ЭМИ отключает вражеское оружие.',
        stats: { speed: 4, agility: 4, armor: 10, special: 9 },
        color: 0x27ae60,
        accentColor: 0x229954,
        ability: {
            name: 'ЭМИ-взрыв',
            description: 'Отключает врагов в радиусе 300м на 6 сек.',
            icon: '⚡',
            cooldown: 18,
            duration: 6,
            type: 'emp'
        },
        maxHealth: 150,
        maxShield: 70,
        baseSpeed: 220,
        boostSpeed: 400,
        rollRate: 2.0,
        pitchRate: 1.8,
        yawRate: 1.5,
    },
    {
        id: 'phantom',
        name: 'Фантом',
        description: 'Невидимка. Маскировка скрывает от врагов.',
        stats: { speed: 8, agility: 10, armor: 3, special: 10 },
        color: 0x9b59b6,
        accentColor: 0x8e44ad,
        ability: {
            name: 'Маскировка',
            description: 'Невидимость на 4 сек. Враги теряют цель.',
            icon: '👻',
            cooldown: 15,
            duration: 4,
            type: 'cloak'
        },
        maxHealth: 60,
        maxShield: 25,
        baseSpeed: 350,
        boostSpeed: 700,
        rollRate: 5.0,
        pitchRate: 3.5,
        yawRate: 3.0,
    }
];

export function createAircraftMesh(type) {
    const aircraft = AIRCRAFT_TYPES.find(a => a.id === type) || AIRCRAFT_TYPES[0];
    const group = new THREE.Group();

    const bodyMat = new THREE.MeshStandardMaterial({
        color: aircraft.color, metalness: 0.6, roughness: 0.3,
        emissive: aircraft.color, emissiveIntensity: 0.1
    });
    const accentMat = new THREE.MeshStandardMaterial({
        color: aircraft.accentColor, metalness: 0.8, roughness: 0.2,
        emissive: aircraft.accentColor, emissiveIntensity: 0.15
    });
    const glassMat = new THREE.MeshStandardMaterial({
        color: 0x87ceeb, metalness: 0.9, roughness: 0.1,
        transparent: true, opacity: 0.6
    });
    const engineMat = new THREE.MeshStandardMaterial({
        color: 0xff6600, emissive: 0xff4400, emissiveIntensity: 1.5,
        metalness: 0.1, roughness: 0.9
    });

    // Fuselage
    const fuselageGeo = new THREE.ConeGeometry(0.4, 3.0, 6);
    fuselageGeo.rotateX(Math.PI / 2);
    const fuselage = new THREE.Mesh(fuselageGeo, bodyMat);
    group.add(fuselage);

    // Cockpit
    const cockpitGeo = new THREE.SphereGeometry(0.3, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    const cockpit = new THREE.Mesh(cockpitGeo, glassMat);
    cockpit.position.set(0, 0.25, -0.3);
    cockpit.rotation.x = -Math.PI / 2;
    group.add(cockpit);

    // Wings
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0);
    wingShape.lineTo(2.0, -0.3);
    wingShape.lineTo(1.5, 0.5);
    wingShape.lineTo(0, 0.2);
    const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.06, bevelEnabled: false });

    const leftWing = new THREE.Mesh(wingGeo, accentMat);
    leftWing.position.set(0.1, -0.05, 0);
    leftWing.rotation.y = -Math.PI / 2;
    leftWing.rotation.z = -0.1;
    group.add(leftWing);

    const rightWing = new THREE.Mesh(wingGeo, accentMat);
    rightWing.position.set(-0.1, -0.05, 0);
    rightWing.rotation.y = Math.PI / 2;
    rightWing.rotation.z = 0.1;
    rightWing.scale.x = -1;
    group.add(rightWing);

    // Tail fins
    const tailGeo = new THREE.BoxGeometry(0.05, 0.6, 0.4);
    const tail = new THREE.Mesh(tailGeo, accentMat);
    tail.position.set(0, 0.3, 1.2);
    group.add(tail);

    // Engine glow
    const engineGeo = new THREE.CylinderGeometry(0.15, 0.2, 0.3, 8);
    engineGeo.rotateX(Math.PI / 2);
    const engine = new THREE.Mesh(engineGeo, engineMat);
    engine.position.set(0, 0, 1.5);
    engine.name = 'engine';
    group.add(engine);

    // Engine light
    const engineLight = new THREE.PointLight(0xff4400, 2, 8);
    engineLight.position.set(0, 0, 1.8);
    engineLight.name = 'engineLight';
    group.add(engineLight);

    group.userData = { aircraftType: aircraft };
    group.name = 'playerAircraft';

    // Compute for shadows
    group.traverse(child => {
        if (child.isMesh) {
            child.castShadow = true;
            child.receiveShadow = true;
        }
    });

    return group;
}

export function getAircraftById(id) {
    return AIRCRAFT_TYPES.find(a => a.id === id) || AIRCRAFT_TYPES[0];
}
