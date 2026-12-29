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

// --- Animation Loop ---
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const elapsed = clock.getElapsedTime();

  for (const c of clouds) {
    c.group.position.x += c.speed;
    if (c.group.position.x > 42) c.group.position.x = -42;
  }

  water.position.y = -0.45 + Math.sin(elapsed * 1.4) * 0.05;

  controls.update();
  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

animate();
