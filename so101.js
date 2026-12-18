import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const $ = id => document.getElementById(id);
const canvas = $('scene');
const video = $('video');
const camWrap = $('cam-wrap');
const handCanvas = $('hand-overlay');
const handCtx = handCanvas.getContext('2d');
const camBadge = $('cam-badge');
const pinchFill = $('pinch-fill');
const simDot = $('sim-dot');
const simHud = $('sim-hud');
const modePill = $('mode-pill');

const cdn = 'https://cdn.jsdelivr.net/npm/@mujoco/mujoco@3.17.0/';
const root = 'https://raw.githubusercontent.com/google-deepmind/mujoco_menagerie/main/robotstudio_so101/';

const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17]
];
const FINGERTIPS = new Set([4, 8, 12, 16, 20]);

const CAMERA_VIEWS = {
  iso: { pos: [0.58, 0.42, 0.58], target: [0.02, 0.16, 0.0] },
  front: { pos: [0.62, 0.24, 0.0], target: [0.02, 0.16, 0.0] },
  side: { pos: [0.06, 0.24, 0.62], target: [0.06, 0.16, 0.0] },
  top: { pos: [0.08, 0.72, 0.12], target: [0.08, 0.06, 0.0] }
};

const POSE_PRESETS = {
  home: [0, 0, 0, 0, 0, 0.8],
  ready: [0.18, -0.35, 0.65, 0.85, 0, 0.95],
  reach: [0.32, 0.45, -0.25, 0.75, 0, 1.15],
  inspect: [-0.55, -0.2, 0.35, -0.35, 0.85, 0.25]
};

let mj;
let model;
let data;
let busy = false;
let detector;
let stream;
let epoch = 0;
let lastVideo = -1;
const controls = [];
let prev = 0;
let acc = 0;
let fpsFrames = 0;
let fpsTimer = 0;
let fpsValue = 60;

// Smooth camera & pose animation state
let camAnim = null;
let poseAnim = null;

const names = ['底座旋轉', '肩部抬升', '肘部彎曲', '腕部彎曲', '腕部旋轉', '夾爪'];
const limits = [
  [-1.91986, 1.91986],
  [-1.74533, 1.74533],
  [-1.69, 1.69],
  [-1.65806, 1.65806],
  [-2.74385, 2.84121],
  [-0.17453, 1.74533]
];
const targets = [0, 0, 0, 0, 0, 0.8];
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const radToDeg = r => Math.round((r * 180) / Math.PI);
const formatAngle = r => `${radToDeg(r) >= 0 ? '+' : ''}${radToDeg(r)}°`;

function syncSliderUI(i) {
  controls[i][0].value = targets[i];
  controls[i][1].value = formatAngle(targets[i]);
}

for (let i = 0; i < 6; i++) {
  const l = document.createElement('label');
  l.className = 'joint-row';
  const head = document.createElement('span');
  head.className = 'slider-head';
  const title = document.createElement('span');
  title.className = 'joint-title';
  const tag = document.createElement('span');
  tag.className = 'joint-tag';
  tag.textContent = `J${i + 1}`;
  title.append(tag, document.createTextNode(names[i]));
  const s = document.createElement('input');
  const o = document.createElement('output');
  s.type = 'range';
  s.min = limits[i][0];
  s.max = limits[i][1];
  s.step = 0.01;
  s.value = targets[i];
  s.style.width = '100%';
  o.value = formatAngle(targets[i]);
  head.append(title, o);
  l.append(head, s);
  s.oninput = () => {
    poseAnim = null;
    targets[i] = +s.value;
    o.value = formatAngle(targets[i]);
  };
  $('controls').append(l);
  controls.push([s, o]);
}

// --- Three.js Studio 3D Scene ---
const threeScene = new THREE.Scene();
threeScene.background = new THREE.Color(0x0b121b);
threeScene.fog = new THREE.FogExp2(0x0b121b, 0.42);

const camera = new THREE.PerspectiveCamera(38, 800 / 540, 0.01, 20);
camera.position.set(...CAMERA_VIEWS.iso.pos);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

// Studio IBL environment map (gives realistic reflections on PLA & anodized servos)
const pmrem = new THREE.PMREMGenerator(renderer);
const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
threeScene.environment = envRT.texture;
threeScene.environmentIntensity = 0.65;
pmrem.dispose();

const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enableDamping = true;
orbit.dampingFactor = 0.075;
orbit.target.set(...CAMERA_VIEWS.iso.target);
orbit.minDistance = 0.2;
orbit.maxDistance = 1.75;
orbit.maxPolarAngle = Math.PI * 0.492;
orbit.addEventListener('start', () => {
  camAnim = null;
});
orbit.update();

// Studio 3-point lighting
threeScene.add(new THREE.HemisphereLight(0xe0f2fe, 0x162230, 0.75));

const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.1);
keyLight.position.set(0.85, 1.35, 0.9);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 0.2;
keyLight.shadow.camera.far = 3.6;
const shadowBound = 0.55;
keyLight.shadow.camera.left = -shadowBound;
keyLight.shadow.camera.right = shadowBound;
keyLight.shadow.camera.top = shadowBound;
keyLight.shadow.camera.bottom = -shadowBound;
keyLight.shadow.bias = -0.0004;
keyLight.shadow.normalBias = 0.0035;
threeScene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.0);
rimLight.position.set(-0.9, 0.7, -0.8);
threeScene.add(rimLight);

const fillLight = new THREE.DirectionalLight(0xcbd5e1, 0.4);
fillLight.position.set(-0.55, 0.45, 0.7);
threeScene.add(fillLight);

// Matte workbench floor
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(5, 5),
  new THREE.MeshStandardMaterial({ color: 0x0d1620, roughness: 0.9, metalness: 0.12 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.0012;
floor.receiveShadow = true;
threeScene.add(floor);

// Subtle metric workbench grid
const grid = new THREE.GridHelper(1.6, 32, 0x2c465c, 0x162634);
grid.position.y = 0.0;
grid.material.transparent = true;
grid.material.opacity = 0.55;
threeScene.add(grid);

// Precision circular robotics turntable mat under SO-101 base
const basePad = new THREE.Mesh(
  new THREE.CylinderGeometry(0.115, 0.122, 0.004, 64),
  new THREE.MeshStandardMaterial({ color: 0x162230, roughness: 0.45, metalness: 0.55 })
);
basePad.position.set(0.015, -0.0022, 0);
basePad.receiveShadow = true;
threeScene.add(basePad);

const baseRing = new THREE.Mesh(
  new THREE.RingGeometry(0.118, 0.123, 64),
  new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.35, side: THREE.DoubleSide })
);
baseRing.rotation.x = -Math.PI / 2;
baseRing.position.set(0.015, 0.0004, 0);
threeScene.add(baseRing);

// Subtle target pick-up zone ring on workbench (matches cube spawn at MuJoCo x=0.20, y=0.06 -> Three x=0.20, z=-0.06)
const targetRing = new THREE.Mesh(
  new THREE.RingGeometry(0.036, 0.041, 48),
  new THREE.MeshBasicMaterial({ color: 0xa9ec70, transparent: true, opacity: 0.48, side: THREE.DoubleSide })
);
targetRing.rotation.x = -Math.PI / 2;
targetRing.position.set(0.20, 0.0006, -0.06);
threeScene.add(targetRing);

// MuJoCo Z-up -> Three.js Y-up root container
const worldGroup = new THREE.Group();
worldGroup.rotation.x = -Math.PI / 2;
threeScene.add(worldGroup);

let geomMeshes = [];
let ownedGeometries = [];
let ownedMaterials = [];
const tmpMat4 = new THREE.Matrix4();

function clearRobotMeshes() {
  for (const { mesh } of geomMeshes) worldGroup.remove(mesh);
  for (const geo of ownedGeometries) geo.dispose();
  for (const mat of ownedMaterials) mat.dispose();
  geomMeshes = [];
  ownedGeometries = [];
  ownedMaterials = [];
}

function buildMeshGeometry(meshId, cache) {
  if (cache.has(meshId)) return cache.get(meshId);

  const vertAdr = model.mesh_vertadr[meshId];
  const vertNum = model.mesh_vertnum[meshId];
  const faceAdr = model.mesh_faceadr[meshId];
  const faceNum = model.mesh_facenum[meshId];
  const mVert = model.mesh_vert;
  const mFace = model.mesh_face;
  const mNorm = model.mesh_normal;
  const mFaceNorm = model.mesh_facenormal;
  const normAdr = model.mesh_normaladr ? model.mesh_normaladr[meshId] : -1;
  const normNum = model.mesh_normalnum ? model.mesh_normalnum[meshId] : 0;

  const geo = new THREE.BufferGeometry();

  if (mNorm && mFaceNorm && normAdr >= 0 && normNum > 0) {
    const positions = new Float32Array(faceNum * 9);
    const normals = new Float32Array(faceNum * 9);
    for (let f = 0; f < faceNum; f++) {
      const fBase = (faceAdr + f) * 3;
      for (let k = 0; k < 3; k++) {
        const out = (f * 3 + k) * 3;
        const vi = (vertAdr + mFace[fBase + k]) * 3;
        const ni = (normAdr + mFaceNorm[fBase + k]) * 3;
        positions[out] = mVert[vi];
        positions[out + 1] = mVert[vi + 1];
        positions[out + 2] = mVert[vi + 2];
        normals[out] = mNorm[ni];
        normals[out + 1] = mNorm[ni + 1];
        normals[out + 2] = mNorm[ni + 2];
      }
    }
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  } else {
    const positions = new Float32Array(mVert.subarray(vertAdr * 3, (vertAdr + vertNum) * 3));
    const indices = new Uint32Array(mFace.subarray(faceAdr * 3, (faceAdr + faceNum) * 3));
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setIndex(new THREE.BufferAttribute(indices, 1));
    geo.computeVertexNormals();
  }

  cache.set(meshId, geo);
  ownedGeometries.push(geo);
  return geo;
}

function getGeomMaterial(geomIdx, matCache) {
  const matId = model.geom_matid ? model.geom_matid[geomIdx] : -1;
  let r = 0.85, g = 0.85, b = 0.85, a = 1;
  if (matId >= 0 && model.mat_rgba) {
    r = model.mat_rgba[matId * 4];
    g = model.mat_rgba[matId * 4 + 1];
    b = model.mat_rgba[matId * 4 + 2];
    a = model.mat_rgba[matId * 4 + 3];
  } else if (model.geom_rgba) {
    r = model.geom_rgba[geomIdx * 4];
    g = model.geom_rgba[geomIdx * 4 + 1];
    b = model.geom_rgba[geomIdx * 4 + 2];
    a = model.geom_rgba[geomIdx * 4 + 3];
  }

  const key = `${r.toFixed(2)},${g.toFixed(2)},${b.toFixed(2)},${a.toFixed(2)}`;
  if (matCache.has(key)) return matCache.get(key);

  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  const isServoDark = lum < 0.2;
  const color = new THREE.Color();
  if (isServoDark) {
    // Sleek anodized dark charcoal for STS3215 servos & wrist camera
    color.setRGB(0.14, 0.16, 0.20, THREE.SRGBColorSpace);
  } else {
    color.setRGB(r, g, b, THREE.SRGBColorSpace);
  }

  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: isServoDark ? 0.32 : 0.38,
    metalness: isServoDark ? 0.42 : 0.08,
    transparent: a < 0.99,
    opacity: a
  });

  matCache.set(key, mat);
  ownedMaterials.push(mat);
  return mat;
}

function buildSceneFromModel() {
  clearRobotMeshes();
  if (!model) return;

  const meshCache = new Map();
  const matCache = new Map();

  for (let i = 0; i < model.ngeom; i++) {
    const group = model.geom_group ? model.geom_group[i] : 0;
    if (group > 2) continue;

    const type = model.geom_type[i];
    if (type === 0) continue;

    const sx = model.geom_size[i * 3];
    const sy = model.geom_size[i * 3 + 1];
    const sz = model.geom_size[i * 3 + 2];

    let geo = null;
    if (type === 7) {
      const meshId = model.geom_dataid[i];
      if (meshId >= 0) geo = buildMeshGeometry(meshId, meshCache);
    } else if (type === 6) {
      geo = new THREE.BoxGeometry(sx * 2, sy * 2, sz * 2);
      ownedGeometries.push(geo);
    } else if (type === 5) {
      geo = new THREE.CylinderGeometry(sx, sx, sy * 2, 24);
      geo.rotateX(Math.PI / 2);
      ownedGeometries.push(geo);
    } else if (type === 2) {
      geo = new THREE.SphereGeometry(sx, 24, 16);
      ownedGeometries.push(geo);
    } else if (type === 3) {
      geo = new THREE.CapsuleGeometry(sx, sy * 2, 12, 20);
      geo.rotateX(Math.PI / 2);
      ownedGeometries.push(geo);
    }

    if (!geo) continue;

    const mat = getGeomMaterial(i, matCache);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    worldGroup.add(mesh);
    geomMeshes.push({ index: i, mesh });
  }

  syncScene();
}

function syncScene() {
  if (!model || !data) return;
  const pos = data.geom_xpos;
  const mat = data.geom_xmat;
  for (let k = 0; k < geomMeshes.length; k++) {
    const { index, mesh } = geomMeshes[k];
    const p = index * 3;
    mesh.position.set(pos[p], pos[p + 1], pos[p + 2]);
    const m = index * 9;
    tmpMat4.set(
      mat[m], mat[m + 1], mat[m + 2], 0,
      mat[m + 3], mat[m + 4], mat[m + 5], 0,
      mat[m + 6], mat[m + 7], mat[m + 8], 0,
      0, 0, 0, 1
    );
    mesh.quaternion.setFromRotationMatrix(tmpMat4);
  }
}

function animateCameraTo(viewKey) {
  const view = CAMERA_VIEWS[viewKey];
  if (!view) return;
  camAnim = {
    startPos: camera.position.clone(),
    endPos: new THREE.Vector3(...view.pos),
    startTarget: orbit.target.clone(),
    endTarget: new THREE.Vector3(...view.target),
    t: 0
  };
  document.querySelectorAll('.cam-preset').forEach(btn => {
    btn.classList.toggle('is-active', btn.dataset.view === viewKey);
  });
}

document.querySelectorAll('.cam-preset').forEach(btn => {
  btn.addEventListener('click', () => animateCameraTo(btn.dataset.view));
});

document.querySelectorAll('.pose-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const goal = POSE_PRESETS[btn.dataset.pose];
    if (!goal) return;
    poseAnim = { from: targets.slice(), to: goal.slice(), t: 0 };
  });
});

function resize() {
  const parent = canvas.parentElement;
  if (!parent) return;
  const w = Math.max(1, parent.clientWidth);
  const h = Math.max(1, parent.clientHeight);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

window.addEventListener('resize', resize);
resize();

// --- Asset & MuJoCo WASM Loading ---
async function get(url) {
  const r = await fetch(url);
  if (!r.ok) throw Error('資源下載失敗 ' + r.status + ' ' + url);
  return r;
}

async function load() {
  if (busy || model) return;
  busy = true;
  const loadBtn = $('load');
  const overlayLoad = $('overlay-load');
  const spinner = $('load-spinner');
  const overlay = $('scene-overlay');
  const overlayTitle = $('overlay-title');
  const overlayDesc = $('overlay-desc');
  if (loadBtn) loadBtn.disabled = true;
  if (overlayLoad) overlayLoad.hidden = true;
  if (spinner) spinner.hidden = false;
  if (overlayTitle) overlayTitle.textContent = '正在載入 MuJoCo WASM…';
  if (overlayDesc) overlayDesc.textContent = '並行下載原廠物理引擎與 SO-101 原始 STL 網格資產中，請稍候…';
  let vfs;
  try {
    $('status').textContent = '並行下載 MuJoCo WASM 與 SO-101 原始資產…';
    const [mod, xml] = await Promise.all([
      import(cdn + 'mujoco.js'),
      get(root + 'so101.xml').then(r => r.text())
    ]);
    mj = await mod.default({ locateFile: p => cdn + p });
    const files = [...new Set([...xml.matchAll(/<mesh\b[^>]*\bfile="([^"]+)"/g)].map(m => m[1]))];
    vfs = new mj.MjVFS();

    const buffers = await Promise.all(
      files.map(async file => [file, new Uint8Array(await (await get(root + 'assets/' + file)).arrayBuffer())])
    );
    for (const [file, buf] of buffers) {
      vfs.addBuffer('assets/' + file, buf);
    }

    const patchedXml = xml.replace(
      '<worldbody>',
      '<worldbody><geom name="floor" type="plane" size="1 1 .01" rgba=".3 .4 .5 1"/><body name="cube" pos=".20 .06 .025"><freejoint/><geom type="box" size=".022 .022 .022" mass=".03" rgba="0.98 0.45 0.09 1"/></body>'
    );
    vfs.addBuffer('so101.xml', new TextEncoder().encode(patchedXml));
    model = mj.MjModel.mj_loadXML('so101.xml', vfs);
    data = new mj.MjData(model);
    if (model.nu !== 6) throw Error('致動器數量不符');
    mj.mj_forward(model, data);
    buildSceneFromModel();
    $('status').textContent = `MuJoCo WASM 已載入：${model.nbody} 個本體，${model.nu} 個致動器，${geomMeshes.length} 個 3D 視覺零件`;
    if (simDot) simDot.classList.add('live');
    if (simHud) simHud.textContent = 'LIVE · 60 FPS · 6-DOF';
    if (overlay) overlay.hidden = true;
    if (loadBtn) loadBtn.textContent = '已載入 SO-101';
  } catch (e) {
    clearRobotMeshes();
    data?.delete();
    model?.delete();
    data = model = null;
    $('status').textContent = '載入失敗：' + e.message;
    if (loadBtn) loadBtn.disabled = false;
    if (overlayLoad) overlayLoad.hidden = false;
    if (spinner) spinner.hidden = true;
    if (overlayTitle) overlayTitle.textContent = '載入失敗';
    if (overlayDesc) overlayDesc.textContent = e.message;
  } finally {
    vfs?.delete();
    busy = false;
  }
}

if ($('load')) $('load').onclick = load;
if ($('overlay-load')) $('overlay-load').onclick = load;
$('reset').onclick = () => {
  poseAnim = null;
  if (model) {
    mj.mj_resetData(model, data);
    targets.fill(0);
    targets[5] = 0.8;
    for (let i = 0; i < 6; i++) syncSliderUI(i);
    mj.mj_forward(model, data);
    syncScene();
  }
  animateCameraTo('iso');
};

// --- Hand Tracking & 21-Keypoint PiP Overlay ---
function clearHandOverlay() {
  handCtx.clearRect(0, 0, handCanvas.width, handCanvas.height);
}

function drawHandOverlay(landmarks, pinchRatio) {
  const vw = video.videoWidth || 320;
  const vh = video.videoHeight || 240;
  if (handCanvas.width !== vw || handCanvas.height !== vh) {
    handCanvas.width = vw;
    handCanvas.height = vh;
  }
  handCtx.clearRect(0, 0, vw, vh);
  if (!landmarks) return;

  const px = i => (1 - landmarks[i].x) * vw;
  const py = i => landmarks[i].y * vh;
  const scale = Math.max(1, vw / 320);

  handCtx.save();
  handCtx.lineCap = 'round';
  handCtx.lineJoin = 'round';

  // Soft outer glow for skeleton
  handCtx.shadowColor = 'rgba(56, 189, 248, 0.7)';
  handCtx.shadowBlur = 6 * scale;
  handCtx.strokeStyle = 'rgba(56, 189, 248, 0.92)';
  handCtx.lineWidth = 2.4 * scale;
  handCtx.beginPath();
  for (const [a, b] of HAND_CONNECTIONS) {
    handCtx.moveTo(px(a), py(a));
    handCtx.lineTo(px(b), py(b));
  }
  handCtx.stroke();
  handCtx.shadowBlur = 0;

  // Pinch line between thumb tip (4) and index tip (8)
  const pinched = pinchRatio < 0.35;
  handCtx.strokeStyle = pinched ? '#a9ec70' : '#f59e0b';
  handCtx.lineWidth = 2.8 * scale;
  handCtx.setLineDash([4 * scale, 3 * scale]);
  handCtx.beginPath();
  handCtx.moveTo(px(4), py(4));
  handCtx.lineTo(px(8), py(8));
  handCtx.stroke();
  handCtx.setLineDash([]);

  // Palm control anchor ring (landmark 9)
  handCtx.strokeStyle = '#38bdf8';
  handCtx.lineWidth = 1.8 * scale;
  handCtx.beginPath();
  handCtx.arc(px(9), py(9), 9.5 * scale, 0, Math.PI * 2);
  handCtx.stroke();

  // All 21 landmark keypoints
  for (let i = 0; i < landmarks.length; i++) {
    const x = px(i);
    const y = py(i);
    const isTip = FINGERTIPS.has(i);
    const isWrist = i === 0;
    const r = (isTip ? 4.8 : isWrist ? 5.2 : 3.4) * scale;

    handCtx.beginPath();
    handCtx.arc(x, y, r, 0, Math.PI * 2);
    handCtx.fillStyle = isTip ? '#a9ec70' : isWrist ? '#38bdf8' : '#eef4f8';
    handCtx.fill();
    handCtx.lineWidth = 1.4 * scale;
    handCtx.strokeStyle = '#070b10';
    handCtx.stroke();
  }
  handCtx.restore();
}

function setHandModeUI(active) {
  if (modePill) {
    modePill.textContent = active ? '手勢遙操作中' : '滑桿控制';
    modePill.classList.toggle('hand', active);
  }
  if (camWrap) camWrap.classList.toggle('tracking', active);
}

function stop() {
  epoch++;
  stream?.getTracks().forEach(t => t.stop());
  stream = null;
  video.srcObject = null;
  detector?.close();
  detector = null;
  clearHandOverlay();
  setHandModeUI(false);
  if (camWrap) camWrap.hidden = true;
  if (camBadge) {
    camBadge.textContent = '等待手部進入畫面…';
    camBadge.classList.remove('active');
  }
  if (pinchFill) pinchFill.style.width = '50%';
}

$('stop').onclick = stop;
$('camera').onclick = async () => {
  stop();
  const token = epoch;
  try {
    $('status').textContent = '正在載入 MediaPipe 手部辨識模型…';
    const lib = await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/+esm');
    const f = await lib.FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm');
    const d = await lib.HandLandmarker.createFromOptions(f, {
      baseOptions: {
        modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'
      },
      runningMode: 'VIDEO',
      numHands: 1
    });
    if (token !== epoch) {
      d.close();
      return;
    }
    detector = d;
    const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
    if (token !== epoch) {
      s.getTracks().forEach(t => t.stop());
      return;
    }
    stream = s;
    video.srcObject = s;
    if (camWrap) camWrap.hidden = false;
    await video.play();
    $('status').textContent = model
      ? '手勢追蹤已啟用：請將手放入右下角預覽畫面'
      : '手勢追蹤已啟用（請點畫面上的「載入 SO-101 引擎」啟動 3D 模擬）';
  } catch (e) {
    stop();
    $('status').textContent = '手勢啟用失敗：' + e.message;
  }
};

function track(now) {
  if (!detector || video.readyState < 2 || video.currentTime === lastVideo) return;
  lastVideo = video.currentTime;
  const p = detector.detectForVideo(video, now).landmarks[0];
  if (!p) {
    clearHandOverlay();
    setHandModeUI(false);
    if (camBadge) {
      camBadge.textContent = '等待手部進入畫面…';
      camBadge.classList.remove('active');
    }
    return;
  }
  poseAnim = null;
  setHandModeUI(true);
  const dist = (a, b) => Math.hypot(p[a].x - p[b].x, p[a].y - p[b].y, p[a].z - p[b].z);
  const pinchRatio = dist(4, 8) / Math.max(0.001, dist(0, 9));
  drawHandOverlay(p, pinchRatio);
  const gripTarget = clamp((pinchRatio - 0.15) * 2, 0, 1.5);
  if (pinchFill) {
    pinchFill.style.width = `${Math.round((gripTarget / 1.5) * 100)}%`;
  }
  if (camBadge) {
    camBadge.textContent = '21 關鍵點追蹤中';
    camBadge.classList.add('active');
  }
  const values = [
    (0.5 - p[9].x) * 3,
    (0.5 - p[9].y) * 3,
    (0.5 - p[9].y) * -2,
    0,
    Math.atan2(p[17].y - p[5].y, p[17].x - p[5].x),
    gripTarget
  ];
  values.forEach((v, i) => {
    targets[i] = targets[i] * 0.8 + clamp(v, ...limits[i]) * 0.2;
    syncSliderUI(i);
  });
}

function frame(now) {
  const dtFrame = prev ? Math.min(0.05, (now - prev) / 1000) : 0.016;
  try {
    track(now);

    if (poseAnim) {
      poseAnim.t = Math.min(1, poseAnim.t + dtFrame * 2.4);
      const ease = 1 - Math.pow(1 - poseAnim.t, 3);
      for (let i = 0; i < 6; i++) {
        targets[i] = poseAnim.from[i] + (poseAnim.to[i] - poseAnim.from[i]) * ease;
        syncSliderUI(i);
      }
      if (poseAnim.t >= 1) poseAnim = null;
    }

    if (camAnim) {
      camAnim.t = Math.min(1, camAnim.t + dtFrame * 3.0);
      const ease = 1 - Math.pow(1 - camAnim.t, 3);
      camera.position.lerpVectors(camAnim.startPos, camAnim.endPos, ease);
      orbit.target.lerpVectors(camAnim.startTarget, camAnim.endTarget, ease);
      if (camAnim.t >= 1) camAnim = null;
    }

    if (model) {
      const dt = model.opt?.timestep || 0.005;
      acc += dtFrame;
      while (acc >= dt) {
        for (let i = 0; i < 6; i++) data.ctrl[i] = targets[i];
        mj.mj_step(model, data);
        acc -= dt;
      }
      syncScene();

      fpsFrames++;
      fpsTimer += dtFrame;
      if (fpsTimer >= 0.5) {
        fpsValue = Math.round(fpsFrames / fpsTimer);
        fpsFrames = 0;
        fpsTimer = 0;
        if (simHud) simHud.textContent = `LIVE · ${fpsValue} FPS · 6-DOF`;
      }
    }

    orbit.update();
    renderer.render(threeScene, camera);
  } catch (e) {
    $('status').textContent = '執行錯誤：' + e.message;
    clearRobotMeshes();
    data?.delete();
    model?.delete();
    data = model = null;
    if (simDot) simDot.classList.remove('live');
    if (simHud) simHud.textContent = 'ERROR · SO-101';
  }
  prev = now;
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

// --- Fun Easter Egg Hook: Iron Man red/gold armor skin ---
(() => {
  let armorOn = false;
  const savedMats = new Map();
  let starGroup = null;
  const armorColors = [0xb91c1c, 0xf5c542, 0x991b1b, 0xfbbf24, 0x7f1d1d];
  window.__CAVEDU_FUN_HOOK__ = (active) => {
    armorOn = typeof active === 'boolean' ? active : !armorOn;
    let idx = 0;
    threeScene.traverse((obj) => {
      if (!obj.isMesh || obj.geometry?.type === 'PlaneGeometry' || obj.geometry?.type === 'CylinderGeometry' && obj.position.y < 0) return;
      if (obj === floor || obj === basePad || obj === baseRing) return;
      if (!savedMats.has(obj)) savedMats.set(obj, obj.material);
      if (armorOn) {
        const col = armorColors[idx++ % armorColors.length];
        obj.material = new THREE.MeshPhysicalMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: col === 0xf5c542 ? 0.35 : 0.14,
          roughness: 0.25,
          metalness: 0.85,
          clearcoat: 0.8
        });
      } else {
        obj.material = savedMats.get(obj);
      }
    });
    if (armorOn && !starGroup) {
      starGroup = new THREE.Mesh(
        new THREE.CylinderGeometry(0.034, 0.034, 0.012, 24),
        new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0x38bdf8, emissiveIntensity: 2.2 })
      );
      starGroup.position.set(0, 0.42, 0);
      threeScene.add(starGroup);
    }
    if (starGroup) starGroup.visible = armorOn;
    return armorOn;
  };
})();

addEventListener('pagehide', () => {
  stop();
  clearRobotMeshes();
  envRT.dispose();
  renderer.dispose();
  data?.delete();
  model?.delete();
});
