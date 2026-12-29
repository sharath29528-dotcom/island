import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const container = document.getElementById('scene-container');
const toggleOrbitBtn = document.getElementById('toggle-orbit');

// --- Scene, Camera, Renderer ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x88d4ff);
scene.fog = new THREE.FogExp2(0xa8e6ff, 0.0085);

const camera = new THREE.PerspectiveCamera(
  50,
  window.innerWidth / window.innerHeight,
  0.1,
  300
);
camera.position.set(28, 19, 32);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
container.appendChild(renderer.domElement);

// --- Smooth Camera Controls ---
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.maxPolarAngle = Math.PI * 0.46;
controls.minDistance = 12;
controls.maxDistance = 68;
controls.autoRotate = true;
controls.autoRotateSpeed = 0.55;
controls.target.set(0, 2, 0);

toggleOrbitBtn.addEventListener('click', () => {
  controls.autoRotate = !controls.autoRotate;
  toggleOrbitBtn.textContent = `Auto-Orbit: ${controls.autoRotate ? 'ON' : 'OFF'}`;
});

// --- Lighting & Shadows ---
const hemiLight = new THREE.HemisphereLight(0xdff6ff, 0x56a847, 0.85);
hemiLight.position.set(0, 40, 0);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff5d6, 1.85);
sunLight.position.set(26, 34, 20);
sunLight.castShadow = true;
sunLight.shadow.mapSize.width = 2048;
sunLight.shadow.mapSize.height = 2048;
sunLight.shadow.camera.near = 5;
sunLight.shadow.camera.far = 110;
const d = 32;
sunLight.shadow.camera.left = -d;
sunLight.shadow.camera.right = d;
sunLight.shadow.camera.top = d;
sunLight.shadow.camera.bottom = -d;
sunLight.shadow.bias = -0.0005;
scene.add(sunLight);

// --- Sky Dome ---
const skyGeo = new THREE.SphereGeometry(140, 32, 20);
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  uniforms: {
    topColor: { value: new THREE.Color(0x3ba6ff) },
    bottomColor: { value: new THREE.Color(0xc9f2ff) },
  },
  vertexShader: `
    varying vec3 vWorldPos;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: `
    uniform vec3 topColor;
    uniform vec3 bottomColor;
    varying vec3 vWorldPos;
    void main() {
      float h = normalize(vWorldPos).y;
      gl_FragColor = vec4(mix(bottomColor, topColor, pow(max(h, 0.0), 0.65)), 1.0);
    }
  `,
});
scene.add(new THREE.Mesh(skyGeo, skyMat));

// --- Ocean Water ---
const waterGeo = new THREE.CircleGeometry(130, 64);
waterGeo.rotateX(-Math.PI / 2);
const waterMat = new THREE.MeshStandardMaterial({
  color: 0x1fc4e8,
  roughness: 0.18,
  metalness: 0.15,
  transparent: true,
  opacity: 0.92,
});
const water = new THREE.Mesh(waterGeo, waterMat);
water.position.y = -0.45;
water.receiveShadow = true;
scene.add(water);

// --- Island Terrain (Sand + Rolling Green Grass) ---
function terrainHeight(x, z) {
  const dist = Math.sqrt(x * x + z * z);
  const base = Math.max(0, 1 - dist / 24);
  const hill =
    Math.sin(x * 0.18) * Math.cos(z * 0.18) * 1.4 +
    Math.sin(x * 0.09 + 1.2) * 0.9;
  return base * 4.2 + hill * base * 0.85 - 0.6;
}

const sandGeo = new THREE.CylinderGeometry(24.5, 26.5, 1.4, 48);
const sandMat = new THREE.MeshStandardMaterial({
  color: 0xf7df9c,
  roughness: 0.92,
  flatShading: true,
});
const sandBase = new THREE.Mesh(sandGeo, sandMat);
sandBase.position.y = -0.7;
sandBase.receiveShadow = true;
scene.add(sandBase);

const grassGeo = new THREE.PlaneGeometry(46, 46, 56, 56);
grassGeo.rotateX(-Math.PI / 2);
const pos = grassGeo.attributes.position;
const colors = [];
const cLush = new THREE.Color(0x52c44b);
const cBright = new THREE.Color(0x7be055);
const cSand = new THREE.Color(0xf3d88c);

for (let i = 0; i < pos.count; i++) {
  const x = pos.getX(i);
  const z = pos.getZ(i);
  const h = terrainHeight(x, z);
  pos.setY(i, h);

  const dist = Math.sqrt(x * x + z * z);
  const col = new THREE.Color();
  if (dist > 20.5) {
    col.copy(cSand);
  } else {
    const t = (Math.sin(x * 0.25) * Math.cos(z * 0.25) + 1) * 0.5;
    col.copy(cLush).lerp(cBright, t);
  }
  colors.push(col.r, col.g, col.b);
}
grassGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
grassGeo.computeVertexNormals();

const grassMat = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.88,
  flatShading: true,
});
const terrain = new THREE.Mesh(grassGeo, grassMat);
terrain.receiveShadow = true;
terrain.castShadow = true;
scene.add(terrain);

// --- Clouds ---
const clouds = [];
const cloudMat = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  roughness: 0.95,
  flatShading: true,
});

function createCloud(x, y, z, scale = 1) {
  const group = new THREE.Group();
  const puffs = [
    [0, 0, 0, 2.2],
    [1.8, -0.3, 0.2, 1.6],
    [-1.7, -0.2, -0.2, 1.7],
    [0.6, 0.9, -0.3, 1.5],
  ];
  for (const [px, py, pz, r] of puffs) {
    const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), cloudMat);
    mesh.position.set(px, py, pz);
    group.add(mesh);
  }
  group.position.set(x, y, z);
  group.scale.setScalar(scale);
  scene.add(group);
  clouds.push({ group, speed: 0.008 + Math.random() * 0.008 });
}

createCloud(-18, 18, -14, 1.2);
createCloud(14, 21, -20, 1.45);
createCloud(22, 17, 12, 1.1);
createCloud(-12, 20, 20, 1.3);
createCloud(0, 23, -4, 1.0);

// --- Colourful Cartoon Trees ---
const trunkMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.9, flatShading: true });
const foliagePalette = [0x3eb449, 0x5fd154, 0xff8fb1, 0xffb347, 0x2fa463];

function createTree(x, z, scale = 1, colorHex = 0x3eb449) {
  const y = terrainHeight(x, z);
  if (y < 0.2) return;

  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.38, 2.0, 7), trunkMat);
  trunk.position.y = 1.0;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  tree.add(trunk);

  const leafMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.8,
    flatShading: true,
  });

  const c1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.35, 1), leafMat);
  c1.position.y = 2.5;
  c1.castShadow = true;
  tree.add(c1);

  const c2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 1), leafMat);
  c2.position.set(0.55, 3.25, 0.3);
  c2.castShadow = true;
  tree.add(c2);

  tree.position.set(x, y, z);
  tree.scale.setScalar(scale);
  scene.add(tree);
}

const treeSpots = [
  [-9, -7, 1.15, 0],
  [-12, 3, 0.95, 2],
  [-6, 10, 1.2, 1],
  [8, -9, 1.1, 4],
  [12, -3, 1.0, 2],
  [10, 8, 1.25, 0],
  [3, 13, 0.9, 3],
  [-14, -1, 1.05, 1],
  [1, -13, 1.15, 0],
  [-3, -11, 0.85, 2],
];
for (const [tx, tz, sc, ci] of treeSpots) {
  createTree(tx, tz, sc, foliagePalette[ci]);
}

// --- Colourful Flowers ---
const flowerColors = [0xff5e7e, 0xffd166, 0xb388ff, 0xffffff, 0xff9f1c];
const stemMat = new THREE.MeshStandardMaterial({ color: 0x3b9c3b, roughness: 0.9 });

function createFlower(x, z, colorHex) {
  const y = terrainHeight(x, z);
  if (y < 0.25) return;

  const flower = new THREE.Group();
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.4, 5), stemMat);
  stem.position.y = 0.2;
  flower.add(stem);

  const petalMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.7, flatShading: true });
  const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), petalMat);
  head.position.y = 0.42;
  head.castShadow = true;
  flower.add(head);

  flower.position.set(x, y, z);
  scene.add(flower);
}

for (let i = 0; i < 65; i++) {
  const angle = Math.random() * Math.PI * 2;
  const radius = 3 + Math.random() * 15;
  const fx = Math.cos(angle) * radius;
  const fz = Math.sin(angle) * radius;
  createFlower(fx, fz, flowerColors[i % flowerColors.length]);
}

// --- Small Cartoon Houses ---
function createHouse(x, z, rotY = 0, roofColor = 0xe85d75) {
  const y = terrainHeight(x, z);
  const house = new THREE.Group();

  const wallMat = new THREE.MeshStandardMaterial({ color: 0xfff3d6, roughness: 0.85, flatShading: true });
  const roofMat = new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.75, flatShading: true });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x7a4924, roughness: 0.9 });
  const windowMat = new THREE.MeshStandardMaterial({
    color: 0xffe484,
    emissive: 0xffb703,
    emissiveIntensity: 0.45,
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.9, 2.4), wallMat);
  body.position.y = 0.95;
  body.castShadow = true;
  body.receiveShadow = true;
  house.add(body);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.25, 1.6, 4), roofMat);
  roof.position.y = 2.65;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  house.add(roof);

  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.9, 0.4), roofMat);
  chimney.position.set(0.7, 2.6, -0.5);
  chimney.castShadow = true;
  house.add(chimney);

  const door = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.05, 0.1), doorMat);
  door.position.set(0, 0.52, 1.22);
  house.add(door);

  const winL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 0.1), windowMat);
  winL.position.set(-0.75, 1.05, 1.22);
  house.add(winL);

  const winR = winL.clone();
  winR.position.x = 0.75;
  house.add(winR);

  house.position.set(x, y, z);
  house.rotation.y = rotY;
  scene.add(house);
}

createHouse(-2.8, -1.5, 0.45, 0xe85d75);
createHouse(3.8, 1.2, -0.65, 0x4ea8de);

// --- Decorative Objects (Wooden Dock, Rocks, Lanterns) ---
const rockMat = new THREE.MeshStandardMaterial({ color: 0x8d99ae, roughness: 0.9, flatShading: true });
const rockCoords = [
  [16, 10, 0.9],
  [17.5, 8.8, 0.6],
  [-17, 7, 1.1],
  [-15, -12, 0.85],
];
for (const [rx, rz, rs] of rockCoords) {
  const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rs, 0), rockMat);
  rock.position.set(rx, terrainHeight(rx, rz) + rs * 0.35, rz);
  rock.castShadow = true;
  rock.receiveShadow = true;
  scene.add(rock);
}

// Wooden Pier
const pier = new THREE.Group();
const woodMat = new THREE.MeshStandardMaterial({ color: 0x9c6644, roughness: 0.9 });
for (let i = 0; i < 6; i++) {
  const plank = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.14, 0.65), woodMat);
  plank.position.set(0, 0.25, i * 0.78);
  plank.castShadow = true;
  plank.receiveShadow = true;
  pier.add(plank);
}
pier.position.set(0, -0.1, 21.5);
scene.add(pier);

// --- Cute Stylized 3D Cartoon Boy Character ---
function createCartoonBoy() {
  const boy = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xffd5b8, roughness: 0.75 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x4a2c1d, roughness: 0.85, flatShading: true });
  const blueMat = new THREE.MeshStandardMaterial({ color: 0x2b82f6, roughness: 0.65 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.6 });
  const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
  const eyePupilMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.2 });
  const blushMat = new THREE.MeshStandardMaterial({ color: 0xff8fa3, roughness: 0.8 });

  // Torso (Blue & White Outfit)
  const torsoGroup = new THREE.Group();
  torsoGroup.position.y = 1.05;

  const shirt = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.68, 12), blueMat);
  shirt.castShadow = true;
  shirt.receiveShadow = true;
  torsoGroup.add(shirt);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.055, 8, 16), whiteMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.32;
  torsoGroup.add(collar);

  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.365, 0.365, 0.1, 12), whiteMat);
  stripe.position.y = -0.26;
  torsoGroup.add(stripe);

  boy.add(torsoGroup);

  // Head & Expressive Face
  const headGroup = new THREE.Group();
  headGroup.position.y = 1.72;

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 18), skinMat);
  head.castShadow = true;
  head.receiveShadow = true;
  headGroup.add(head);

  // Hair (Layered cartoon style)
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.445, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat
  );
  hairCap.position.y = 0.04;
  hairCap.rotation.x = -0.15;
  hairCap.castShadow = true;
  headGroup.add(hairCap);

  const tuft1 = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.32, 7), hairMat);
  tuft1.position.set(-0.08, 0.38, 0.32);
  tuft1.rotation.set(0.65, 0, 0.25);
  headGroup.add(tuft1);

  const tuft2 = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.26, 7), hairMat);
  tuft2.position.set(0.12, 0.36, 0.34);
  tuft2.rotation.set(0.75, 0, -0.2);
  headGroup.add(tuft2);

  // Expressive Eyes
  function makeEye(xOffset) {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(xOffset, 0.03, 0.36);

    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 12), eyeWhiteMat);
    sclera.scale.set(0.95, 1.15, 0.55);
    eyeGroup.add(sclera);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 10), eyePupilMat);
    pupil.position.set(0, -0.005, 0.035);
    pupil.scale.set(0.95, 1.1, 0.6);
    eyeGroup.add(pupil);

    const catchlight = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), eyeWhiteMat);
    catchlight.position.set(0.02, 0.025, 0.062);
    eyeGroup.add(catchlight);

    return eyeGroup;
  }

  const leftEye = makeEye(-0.14);
  const rightEye = makeEye(0.14);
  headGroup.add(leftEye, rightEye);

  // Blush & Smile
  const blushL = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), blushMat);
  blushL.scale.set(1.2, 0.6, 0.3);
  blushL.position.set(-0.23, -0.07, 0.34);
  const blushR = blushL.clone();
  blushR.position.x = 0.23;
  headGroup.add(blushL, blushR);

  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.07, 0.016, 6, 12, Math.PI),
    eyePupilMat
  );
  smile.position.set(0, -0.1, 0.39);
  smile.rotation.z = Math.PI;
  headGroup.add(smile);

  boy.add(headGroup);

  // Arms (Pivoted at shoulders)
  function makeArm(side) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.42, 1.32, 0);

    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.085, 0.42, 10), blueMat);
    sleeve.position.y = -0.2;
    sleeve.castShadow = true;
    pivot.add(sleeve);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), skinMat);
    hand.position.y = -0.44;
    hand.castShadow = true;
    pivot.add(hand);

    return pivot;
  }

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  boy.add(leftArm, rightArm);

  // Legs (Pivoted at hips, white pants + blue/white shoes)
  function makeLeg(side) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.16, 0.72, 0);

    const pant = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.095, 0.48, 10), whiteMat);
    pant.position.y = -0.24;
    pant.castShadow = true;
    pivot.add(pant);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.14, 0.3), shoeMat);
    shoe.position.set(0, -0.54, 0.05);
    shoe.castShadow = true;
    pivot.add(shoe);

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.04, 0.31), whiteMat);
    sole.position.set(0, -0.61, 0.05);
    pivot.add(sole);

    return pivot;
  }

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  boy.add(leftLeg, rightLeg);

  return {
    root: boy,
    headGroup,
    torsoGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    leftEye,
    rightEye,
  };
}

const boy = createCartoonBoy();
boy.root.position.set(-1.2, terrainHeight(-1.2, 3), 3);
scene.add(boy.root);

// --- Cute Stylized 3D Cartoon Girl Character ---
function createCartoonGirl() {
  const girl = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xffe0c8, roughness: 0.75 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.82, flatShading: true });
  const purpleMat = new THREE.MeshStandardMaterial({ color: 0x9333ea, roughness: 0.65 });
  const pinkMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.68 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xfdf2f8, roughness: 0.7 });
  const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
  const eyePupilMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.2 });
  const blushMat = new THREE.MeshStandardMaterial({ color: 0xff7597, roughness: 0.8 });

  // Torso (Purple top + Pink flared skirt)
  const torsoGroup = new THREE.Group();
  torsoGroup.position.y = 1.04;

  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.31, 0.44, 12), purpleMat);
  top.position.y = 0.12;
  top.castShadow = true;
  top.receiveShadow = true;
  torsoGroup.add(top);

  const skirt = new THREE.Mesh(new THREE.ConeGeometry(0.44, 0.44, 14), pinkMat);
  skirt.position.y = -0.22;
  skirt.castShadow = true;
  skirt.receiveShadow = true;
  torsoGroup.add(skirt);

  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.04, 8, 16), whiteMat);
  belt.rotation.x = Math.PI / 2;
  belt.position.y = -0.06;
  torsoGroup.add(belt);

  girl.add(torsoGroup);

  // Head & Expressive Face
  const headGroup = new THREE.Group();
  headGroup.position.y = 1.68;

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.4, 20, 18), skinMat);
  head.castShadow = true;
  head.receiveShadow = true;
  headGroup.add(head);

  // Hair (Warm golden-amber with side ponytails & pink bow)
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.425, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.6),
    hairMat
  );
  hairCap.position.y = 0.04;
  hairCap.rotation.x = -0.12;
  hairCap.castShadow = true;
  headGroup.add(hairCap);

  function makePonytail(side) {
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.48, 8), hairMat);
    tail.position.set(side * 0.44, 0.04, -0.08);
    tail.rotation.z = side * 0.45;
    tail.castShadow = true;
    return tail;
  }
  headGroup.add(makePonytail(-1), makePonytail(1));

  // Pink Hair Bow
  const bowL = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.16, 6), pinkMat);
  bowL.position.set(-0.08, 0.43, 0.1);
  bowL.rotation.z = Math.PI / 2;
  const bowR = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.16, 6), pinkMat);
  bowR.position.set(0.08, 0.43, 0.1);
  bowR.rotation.z = -Math.PI / 2;
  headGroup.add(bowL, bowR);

  // Expressive Eyes
  function makeEye(xOffset) {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(xOffset, 0.02, 0.34);

    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 12), eyeWhiteMat);
    sclera.scale.set(0.95, 1.18, 0.55);
    eyeGroup.add(sclera);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 10), eyePupilMat);
    pupil.position.set(0, -0.005, 0.035);
    pupil.scale.set(0.95, 1.12, 0.6);
    eyeGroup.add(pupil);

    const catchlight = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), eyeWhiteMat);
    catchlight.position.set(0.02, 0.028, 0.062);
    eyeGroup.add(catchlight);

    return eyeGroup;
  }

  const leftEye = makeEye(-0.13);
  const rightEye = makeEye(0.13);
  headGroup.add(leftEye, rightEye);

  // Blush & Smile
  const blushL = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), blushMat);
  blushL.scale.set(1.2, 0.6, 0.3);
  blushL.position.set(-0.22, -0.07, 0.32);
  const blushR = blushL.clone();
  blushR.position.x = 0.22;
  headGroup.add(blushL, blushR);

  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.065, 0.015, 6, 12, Math.PI),
    eyePupilMat
  );
  smile.position.set(0, -0.09, 0.37);
  smile.rotation.z = Math.PI;
  headGroup.add(smile);

  girl.add(headGroup);

  // Arms
  function makeArm(side) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.38, 1.28, 0);

    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.38, 10), purpleMat);
    sleeve.position.y = -0.18;
    sleeve.castShadow = true;
    pivot.add(sleeve);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 10), skinMat);
    hand.position.y = -0.4;
    hand.castShadow = true;
    pivot.add(hand);

    return pivot;
  }

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  girl.add(leftArm, rightArm);

  // Legs
  function makeLeg(side) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.14, 0.68, 0);

    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.44, 10), skinMat);
    leg.position.y = -0.22;
    leg.castShadow = true;
    pivot.add(leg);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.13, 0.27), pinkMat);
    shoe.position.set(0, -0.5, 0.04);
    shoe.castShadow = true;
    pivot.add(shoe);

    return pivot;
  }

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  girl.add(leftLeg, rightLeg);

  return {
    root: girl,
    headGroup,
    torsoGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    leftEye,
    rightEye,
  };
}

const girl = createCartoonGirl();
girl.root.position.set(1.2, terrainHeight(1.2, 3), 3);
scene.add(girl.root);

// --- Independent Keyboard Controls (Boy: WASD + Space, Girl: Arrows + Enter) ---
const boyKeys = { w: false, a: false, s: false, d: false, jump: false };
const girlKeys = { up: false, down: false, left: false, right: false, jump: false };

const boyState = { vy: 0, isGrounded: true, baseY: terrainHeight(-1.2, 3) };
const girlState = { vy: 0, isGrounded: true, baseY: terrainHeight(1.2, 3) };

// Obstacles for collision detection (houses & rocks)
const obstacles = [
  { x: -2.8, z: -1.5, r: 2.0 },
  { x: 3.8, z: 1.2, r: 2.0 },
  { x: 16, z: 10, r: 1.1 },
  { x: 17.5, z: 8.8, r: 0.8 },
  { x: -17, z: 7, r: 1.3 },
  { x: -15, z: -12, r: 1.0 },
];

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'w') boyKeys.w = true;
  if (k === 's') boyKeys.s = true;
  if (k === 'a') boyKeys.a = true;
  if (k === 'd') boyKeys.d = true;
  if (e.code === 'Space') {
    e.preventDefault();
    boyKeys.jump = true;
  }

  if (e.key === 'ArrowUp') { e.preventDefault(); girlKeys.up = true; }
  if (e.key === 'ArrowDown') { e.preventDefault(); girlKeys.down = true; }
  if (e.key === 'ArrowLeft') { e.preventDefault(); girlKeys.left = true; }
  if (e.key === 'ArrowRight') { e.preventDefault(); girlKeys.right = true; }
  if (e.key === 'Enter') {
    e.preventDefault();
    girlKeys.jump = true;
  }
});

window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'w') boyKeys.w = false;
  if (k === 's') boyKeys.s = false;
  if (k === 'a') boyKeys.a = false;
  if (k === 'd') boyKeys.d = false;
  if (e.code === 'Space') boyKeys.jump = false;

  if (e.key === 'ArrowUp') girlKeys.up = false;
  if (e.key === 'ArrowDown') girlKeys.down = false;
  if (e.key === 'ArrowLeft') girlKeys.left = false;
  if (e.key === 'ArrowRight') girlKeys.right = false;
  if (e.key === 'Enter') girlKeys.jump = false;
});

function lerpAngle(current, target, t) {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * t;
}

function resolveCollisions(pos, radius = 0.45) {
  // Playable island boundary
  const dist = Math.hypot(pos.x, pos.z);
  const maxR = 19.5;
  if (dist > maxR) {
    pos.x = (pos.x / dist) * maxR;
    pos.z = (pos.z / dist) * maxR;
  }

  // Static obstacles (houses & rocks)
  for (const obs of obstacles) {
    const dx = pos.x - obs.x;
    const dz = pos.z - obs.z;
    const d = Math.hypot(dx, dz);
    const minD = obs.r + radius;
    if (d < minD && d > 0.0001) {
      pos.x = obs.x + (dx / d) * minD;
      pos.z = obs.z + (dz / d) * minD;
    }
  }
}

function resolveCharacterPairCollision() {
  const dx = girl.root.position.x - boy.root.position.x;
  const dz = girl.root.position.z - boy.root.position.z;
  const d = Math.hypot(dx, dz);
  const minD = 0.9;
  if (d < minD && d > 0.0001) {
    const push = (minD - d) * 0.5;
    const nx = dx / d;
    const nz = dz / d;
    boy.root.position.x -= nx * push;
    boy.root.position.z -= nz * push;
    girl.root.position.x += nx * push;
    girl.root.position.z += nz * push;
  }
}

function updateCharacter(char, charState, input, elapsed, delta, phaseOffset = 0) {
  let moveX = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let moveZ = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  const isMoving = moveX !== 0 || moveZ !== 0;

  if (isMoving) {
    const len = Math.hypot(moveX, moveZ);
    moveX /= len;
    moveZ /= len;

    const speed = 5.5;
    char.root.position.x += moveX * speed * delta;
    char.root.position.z += moveZ * speed * delta;

    resolveCollisions(char.root.position);

    const targetAngle = Math.atan2(moveX, moveZ);
    char.root.rotation.y = lerpAngle(char.root.rotation.y, targetAngle, Math.min(1, delta * 12));
  }

  // Jump & Gravity
  if (input.jump && charState.isGrounded) {
    charState.vy = 7.4;
    charState.isGrounded = false;
  }

  const groundY = terrainHeight(char.root.position.x, char.root.position.z);
  charState.vy -= 18.5 * delta;
  char.root.position.y += charState.vy * delta;

  if (char.root.position.y <= groundY) {
    char.root.position.y = groundY;
    charState.vy = 0;
    charState.isGrounded = true;
  }

  // Animations (Jump / Walk / Idle)
  if (!charState.isGrounded) {
    char.leftArm.rotation.x = -0.6;
    char.rightArm.rotation.x = -0.6;
    char.leftLeg.rotation.x = 0.35;
    char.rightLeg.rotation.x = -0.25;
  } else if (isMoving) {
    const walkCycle = elapsed * 10.5 + phaseOffset;
    char.leftLeg.rotation.x = Math.sin(walkCycle) * 0.65;
    char.rightLeg.rotation.x = -Math.sin(walkCycle) * 0.65;
    char.leftArm.rotation.x = -Math.sin(walkCycle) * 0.55;
    char.rightArm.rotation.x = Math.sin(walkCycle) * 0.55;
    char.torsoGroup.position.y = 1.04 + Math.abs(Math.sin(walkCycle)) * 0.06;
    char.headGroup.position.y = 1.68 + Math.abs(Math.sin(walkCycle)) * 0.06;
  } else {
    const breathe = Math.sin(elapsed * 2.5 + phaseOffset);
    char.leftLeg.rotation.x *= 0.85;
    char.rightLeg.rotation.x *= 0.85;
    char.leftArm.rotation.x = breathe * 0.06;
    char.rightArm.rotation.x = -breathe * 0.06;
    char.torsoGroup.position.y = 1.04 + breathe * 0.02;
    char.headGroup.position.y = 1.68 + breathe * 0.025;
  }

  // Periodic cute eye blink
  const blinkPhase = (elapsed + phaseOffset) % 4.3;
  const eyeScaleY = blinkPhase > 4.15 ? 0.15 : 1;
  char.leftEye.scale.y = eyeScaleY;
  char.rightEye.scale.y = eyeScaleY;
}

// --- Animation Loop ---
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const delta = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;

  for (const c of clouds) {
    c.group.position.x += c.speed;
    if (c.group.position.x > 42) c.group.position.x = -42;
  }

  water.position.y = -0.45 + Math.sin(elapsed * 1.4) * 0.05;

  updateCharacter(
    boy,
    boyState,
    { up: boyKeys.w, down: boyKeys.s, left: boyKeys.a, right: boyKeys.d, jump: boyKeys.jump },
    elapsed,
    delta,
    0
  );
  updateCharacter(girl, girlState, girlKeys, elapsed, delta, 1.5);
  resolveCharacterPairCollision();

  controls.update();
  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

animate();
