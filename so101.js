import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const $ = id => document.getElementById(id);
const canvas = $('scene');
const video = $('video');
const camWrap = $('cam-wrap');
const handCanvas = $('hand-overlay');
const handCtx = handCanvas.getContext('2d');
const camBadge = $('cam-badge');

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

for (let i = 0; i < 6; i++) {
  const l = document.createElement('label');
  const head = document.createElement('span');
  head.className = 'slider-head';
  const title = document.createElement('span');
  title.textContent = names[i];
  const s = document.createElement('input');
  const o = document.createElement('output');
  s.type = 'range';
  s.min = limits[i][0];
  s.max = limits[i][1];
  s.step = 0.01;
  s.value = targets[i];
  s.style.width = '100%';
  o.value = targets[i].toFixed(2);
  head.append(title, o);
  l.append(head, s);
  s.oninput = () => {
    targets[i] = +s.value;
    o.value = Number(s.value).toFixed(2);
  };
  $('controls').append(l);
  controls.push([s, o]);
}

// --- Three.js Studio 3D Scene ---
const threeScene = new THREE.Scene();
threeScene.background = new THREE.Color(0x0c141d);
threeScene.fog = new THREE.Fog(0x0c141d, 1.4, 3.6);

const camera = new THREE.PerspectiveCamera(40, 800 / 480, 0.01, 20);
camera.position.set(0.52, 0.40, 0.54);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;

const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enableDamping = true;
orbit.dampingFactor = 0.08;
orbit.target.set(0.05, 0.18, 0.0);
orbit.minDistance = 0.18;
orbit.maxDistance = 1.8;
orbit.maxPolarAngle = Math.PI * 0.495;
orbit.update();

// Studio 3-point + hemisphere lighting
threeScene.add(new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 1.05));

const keyLight = new THREE.DirectionalLight(0xfffbeb, 2.25);
keyLight.position.set(0.75, 1.25, 0.85);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 0.2;
keyLight.shadow.camera.far = 3.5;
const shadowBound = 0.55;
keyLight.shadow.camera.left = -shadowBound;
keyLight.shadow.camera.right = shadowBound;
keyLight.shadow.camera.top = shadowBound;
keyLight.shadow.camera.bottom = -shadowBound;
keyLight.shadow.bias = -0.0005;
keyLight.shadow.normalBias = 0.004;
threeScene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.85);
rimLight.position.set(-0.8, 0.65, -0.75);
threeScene.add(rimLight);

const fillLight = new THREE.DirectionalLight(0xe2e8f0, 0.45);
fillLight.position.set(-0.5, 0.4, 0.65);
threeScene.add(fillLight);

// Ground workbench & metric grid
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(4, 4),
  new THREE.MeshStandardMaterial({ color: 0x0f1a24, roughness: 0.88, metalness: 0.1 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.0006;
floor.receiveShadow = true;
threeScene.add(floor);

const grid = new THREE.GridHelper(1.2, 24, 0x385870, 0x1b2d3c);
grid.position.y = 0.0002;
threeScene.add(grid);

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
    // Lift near-black servos slightly to sleek anodized charcoal so bevels catch light
    color.setRGB(0.15, 0.17, 0.21, THREE.SRGBColorSpace);
  } else {
    color.setRGB(r, g, b, THREE.SRGBColorSpace);
  }

  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: isServoDark ? 0.36 : 0.42,
    metalness: isServoDark ? 0.32 : 0.08,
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
    // Skip collision-only groups (3, 4) so only visual SO-101 parts & target cube render
    if (group > 2) continue;

    const type = model.geom_type[i];
    if (type === 0) continue; // plane already rendered as studio workbench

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
  if (overlayDesc) overlayDesc.textContent = '並行下載官方物理引擎與 SO-101 原始 STL 網格資產中，請稍候…';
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

$('load').onclick = load;
if ($('overlay-load')) $('overlay-load').onclick = load;
$('reset').onclick = () => {
  if (model) {
    mj.mj_resetData(model, data);
    targets.fill(0);
    targets[5] = 0.8;
    controls.forEach(([s, o], i) => {
      s.value = targets[i];
      o.value = targets[i].toFixed(2);
    });
    mj.mj_forward(model, data);
    syncScene();
  }
  camera.position.set(0.52, 0.40, 0.54);
  orbit.target.set(0.05, 0.18, 0.0);
  orbit.update();
};

// --- Hand Tracking & 21-Keypoint Overlay ---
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

  // Mirror X to match the flipped <video> element
  const px = i => (1 - landmarks[i].x) * vw;
  const py = i => landmarks[i].y * vh;
  const scale = Math.max(1, vw / 320);

  // 1. Skeleton connections
  handCtx.save();
  handCtx.lineCap = 'round';
  handCtx.lineJoin = 'round';
  handCtx.strokeStyle = 'rgba(56, 189, 248, 0.88)';
  handCtx.lineWidth = 2.4 * scale;
  handCtx.beginPath();
  for (const [a, b] of HAND_CONNECTIONS) {
    handCtx.moveTo(px(a), py(a));
    handCtx.lineTo(px(b), py(b));
  }
  handCtx.stroke();

  // 2. Pinch line between thumb tip (4) and index tip (8)
  const pinched = pinchRatio < 0.35;
  handCtx.strokeStyle = pinched ? '#a9ec70' : '#f59e0b';
  handCtx.lineWidth = 2.8 * scale;
  handCtx.setLineDash([4 * scale, 3 * scale]);
  handCtx.beginPath();
  handCtx.moveTo(px(4), py(4));
  handCtx.lineTo(px(8), py(8));
  handCtx.stroke();
  handCtx.setLineDash([]);

  // 3. Palm control anchor ring (landmark 9)
  handCtx.strokeStyle = '#38bdf8';
  handCtx.lineWidth = 1.8 * scale;
  handCtx.beginPath();
  handCtx.arc(px(9), py(9), 9 * scale, 0, Math.PI * 2);
  handCtx.stroke();

  // 4. All 21 landmark keypoints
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

function stop() {
  epoch++;
  stream?.getTracks().forEach(t => t.stop());
  stream = null;
  video.srcObject = null;
  detector?.close();
  detector = null;
  clearHandOverlay();
  if (camWrap) camWrap.hidden = true;
  if (camBadge) {
    camBadge.textContent = '等待手部進入畫面…';
    camBadge.classList.remove('active');
  }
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
      ? '手勢追蹤已啟用：請將手放入攝影機畫面中'
      : '手勢追蹤已啟用（請點「載入 SO-101」啟動 3D 模擬）';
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
    if (camBadge) {
      camBadge.textContent = '等待手部進入畫面…';
      camBadge.classList.remove('active');
    }
    return;
  }
  const dist = (a, b) => Math.hypot(p[a].x - p[b].x, p[a].y - p[b].y, p[a].z - p[b].z);
  const pinchRatio = dist(4, 8) / Math.max(0.001, dist(0, 9));
  drawHandOverlay(p, pinchRatio);
  if (camBadge) {
    camBadge.textContent = '手部追蹤中 · 21 關鍵點';
    camBadge.classList.add('active');
  }
  const values = [
    (0.5 - p[9].x) * 3,
    (0.5 - p[9].y) * 3,
    (0.5 - p[9].y) * -2,
    0,
    Math.atan2(p[17].y - p[5].y, p[17].x - p[5].x),
    clamp((pinchRatio - 0.15) * 2, 0, 1.5)
  ];
  values.forEach((v, i) => {
    targets[i] = targets[i] * 0.8 + clamp(v, ...limits[i]) * 0.2;
    controls[i][0].value = targets[i];
    controls[i][1].value = targets[i].toFixed(2);
  });
}

function frame(now) {
  try {
    track(now);
    if (model) {
      const dt = model.opt?.timestep || 0.005;
      acc += Math.min(0.05, (now - prev) / 1000);
      while (acc >= dt) {
        for (let i = 0; i < 6; i++) data.ctrl[i] = targets[i];
        mj.mj_step(model, data);
        acc -= dt;
      }
      syncScene();
    }
    orbit.update();
    renderer.render(threeScene, camera);
  } catch (e) {
    $('status').textContent = '執行錯誤：' + e.message;
    clearRobotMeshes();
    data?.delete();
    model?.delete();
    data = model = null;
  }
  prev = now;
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
addEventListener('pagehide', () => {
  stop();
  clearRobotMeshes();
  renderer.dispose();
  data?.delete();
  model?.delete();
});
