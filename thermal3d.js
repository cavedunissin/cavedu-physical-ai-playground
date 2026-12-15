const $ = x => document.getElementById(x);
const NX = 64;
const NY = 40;
const NZ = 24;
const N = NX * NY * NZ;
const CELL = 0.1; // 1 grid cell = 0.1 world units -> chamber 6.4 x 2.4 x 4.0
const canvas = $('view');

let device;
let buffers;
let groups;
let pipeline;
let params;
let read;
let step = 0;
let running = true;
let busy = false;
let lastField = null;

// --- Scientific Thermal Colormap LUT (matches CSS colorbar-gradient) ---
const COLOR_STOPS = [
  [0.00, [11, 22, 48]],
  [0.22, [29, 78, 216]],
  [0.44, [6, 182, 212]],
  [0.64, [169, 236, 112]],
  [0.80, [245, 158, 11]],
  [0.92, [239, 68, 68]],
  [1.00, [254, 243, 199]]
];
const LUT_R = new Uint8Array(256);
const LUT_G = new Uint8Array(256);
const LUT_B = new Uint8Array(256);

for (let i = 0; i < 256; i++) {
  const t = i / 255;
  let a = COLOR_STOPS[0];
  let b = COLOR_STOPS[COLOR_STOPS.length - 1];
  for (let s = 0; s < COLOR_STOPS.length - 1; s++) {
    if (t >= COLOR_STOPS[s][0] && t <= COLOR_STOPS[s + 1][0]) {
      a = COLOR_STOPS[s];
      b = COLOR_STOPS[s + 1];
      break;
    }
  }
  const u = b[0] > a[0] ? (t - a[0]) / (b[0] - a[0]) : 0;
  LUT_R[i] = Math.round(a[1][0] + (b[1][0] - a[1][0]) * u);
  LUT_G[i] = Math.round(a[1][1] + (b[1][1] - a[1][1]) * u);
  LUT_B[i] = Math.round(a[1][2] + (b[1][2] - a[1][2]) * u);
}

// Offscreen 64x40 buffer for the crisp slice texture (also usable in 2D fallback)
const sliceCanvas = document.createElement('canvas');
sliceCanvas.width = NX;
sliceCanvas.height = NY;
const sliceCtx = sliceCanvas.getContext('2d');
const sliceImg = sliceCtx.createImageData(NX, NY);

// --- Three.js 3D Studio Scene State ---
let THREE = null;
let threeReady = false;
let fallback2dCtx = null;
let renderer = null;
let scene = null;
let camera = null;
let orbit = null;
let envRT = null;
let sliceTex = null;
let sliceGroup = null;
let heaterMats = [];
let windGroup = null;
let plumeMesh = null;
let dummyObj = null;
let tmpColor = null;
let camAnim = null;
let lastFrameT = 0;

const CAMERA_VIEWS = {
  iso:   { pos: [6.2, 4.8, 6.2],  target: [0, 1.0, 0] },
  top:   { pos: [0.0, 8.8, 0.01], target: [0, 1.0, 0] },
  side:  { pos: [0.0, 1.6, 7.6],  target: [0, 1.1, 0] },
  front: { pos: [8.4, 2.0, 0.0],  target: [0, 1.1, 0] }
};

function updateSliderOutputs() {
  const z = +$('slice').value;
  const h = +$('heat').value;
  const w = +$('wind').value;
  if ($('sliceVal')) $('sliceVal').textContent = `Z = ${z}`;
  if ($('heatVal')) $('heatVal').textContent = `${h}`;
  if ($('windVal')) $('windVal').textContent = w.toFixed(2);
  if (threeReady) {
    if (sliceGroup) sliceGroup.position.y = (z + 0.5) * CELL;
    const glow = 0.15 + (h / 10) * 1.45;
    for (const m of heaterMats) m.emissiveIntensity = glow;
    if (windGroup) {
      const s = 0.45 + (w / 0.3) * 0.9;
      windGroup.scale.set(s, 1, 1);
      windGroup.visible = w > 0.001;
    }
  }
}

function updateHud() {
  const dot = $('sim-dot');
  const hud = $('sim-hud');
  const pill = $('mode-pill');
  const z = +$('slice').value;
  if (!device) {
    if (dot) { dot.classList.remove('live', 'paused'); }
    if (hud) hud.textContent = `STANDBY · WEBGPU 3D · Z=${z}`;
    if (pill) {
      pill.textContent = 'WebGPU 待機';
      pill.classList.remove('live', 'paused');
    }
    return;
  }
  if (running) {
    if (dot) { dot.classList.add('live'); dot.classList.remove('paused'); }
    if (hud) hud.textContent = `LIVE · STEP ${step} · Z=${z}`;
    if (pill) {
      pill.textContent = 'GPU 運算中';
      pill.classList.add('live');
      pill.classList.remove('paused');
    }
  } else {
    if (dot) { dot.classList.remove('live'); dot.classList.add('paused'); }
    if (hud) hud.textContent = `PAUSED · STEP ${step} · Z=${z}`;
    if (pill) {
      pill.textContent = '已暫停';
      pill.classList.remove('live');
      pill.classList.add('paused');
    }
  }
}

function animateCameraTo(viewKey) {
  if (!threeReady || !CAMERA_VIEWS[viewKey]) return;
  const view = CAMERA_VIEWS[viewKey];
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

async function initThree() {
  try {
    THREE = await import('three');
    const { OrbitControls } = await import('three/addons/controls/OrbitControls.js');
    const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b121b);
    scene.fog = new THREE.FogExp2(0x0b121b, 0.032);

    camera = new THREE.PerspectiveCamera(40, 800 / 540, 0.1, 60);
    camera.position.set(...CAMERA_VIEWS.iso.pos);

    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;

    // Studio IBL environment
    const pmrem = new THREE.PMREMGenerator(renderer);
    envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.6;
    pmrem.dispose();

    orbit = new OrbitControls(camera, renderer.domElement);
    orbit.enableDamping = true;
    orbit.dampingFactor = 0.075;
    orbit.target.set(...CAMERA_VIEWS.iso.target);
    orbit.minDistance = 3.2;
    orbit.maxDistance = 18;
    orbit.maxPolarAngle = Math.PI * 0.492;
    orbit.addEventListener('start', () => { camAnim = null; });
    orbit.update();

    // 3-point studio lighting
    scene.add(new THREE.HemisphereLight(0xe0f2fe, 0x162230, 0.72));

    const key = new THREE.DirectionalLight(0xfff7ed, 1.9);
    key.position.set(6, 10, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -6; key.shadow.camera.right = 6;
    key.shadow.camera.top = 6; key.shadow.camera.bottom = -6;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    scene.add(key);

    const rim = new THREE.DirectionalLight(0x38bdf8, 0.9);
    rim.position.set(-7, 5, -6);
    scene.add(rim);

    const fill = new THREE.DirectionalLight(0xcbd5e1, 0.4);
    fill.position.set(-4, 4, 6);
    scene.add(fill);

    // Matte studio workbench floor
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(36, 36),
      new THREE.MeshStandardMaterial({ color: 0x0d1620, roughness: 0.9, metalness: 0.12 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.02;
    floor.receiveShadow = true;
    scene.add(floor);

    const grid = new THREE.GridHelper(16, 32, 0x2c465c, 0x162634);
    grid.position.y = -0.01;
    grid.material.transparent = true;
    grid.material.opacity = 0.5;
    scene.add(grid);

    // 3D Thermal Chamber (6.4 x 2.4 x 4.0)
    const W = NX * CELL;
    const H = NZ * CELL;
    const D = NY * CELL;

    const basePlate = new THREE.Mesh(
      new THREE.BoxGeometry(W + 0.16, 0.04, D + 0.16),
      new THREE.MeshStandardMaterial({ color: 0x152230, roughness: 0.55, metalness: 0.45 })
    );
    basePlate.position.set(0, -0.02, 0);
    basePlate.receiveShadow = true;
    scene.add(basePlate);

    const chamberEdges = new THREE.EdgesGeometry(new THREE.BoxGeometry(W, H, D));
    const chamberWire = new THREE.LineSegments(
      chamberEdges,
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.34 })
    );
    chamberWire.position.set(0, H / 2, 0);
    scene.add(chamberWire);

    // Two physical heat-source racks matching WGSL: (abs(x-20)<4 || abs(x-40)<4) && abs(y-20)<6 && z<10
    const heaterGeo = new THREE.BoxGeometry(7 * CELL, 10 * CELL, 11 * CELL);
    heaterMats = [20, 40].map(hx => {
      const m = new THREE.MeshStandardMaterial({
        color: 0x2a1a1d,
        emissive: 0xf97316,
        emissiveIntensity: 0.85,
        roughness: 0.38,
        metalness: 0.55
      });
      const mesh = new THREE.Mesh(heaterGeo, m);
      mesh.position.set((hx - (NX - 1) / 2) * CELL, 5 * CELL, (20 - (NY - 1) / 2) * CELL);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      scene.add(mesh);

      const capWire = new THREE.LineSegments(
        new THREE.EdgesGeometry(heaterGeo),
        new THREE.LineBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.65 })
      );
      mesh.add(capWire);
      return m;
    });

    // Inlet airflow arrows on x = 0 face (X = -W/2)
    windGroup = new THREE.Group();
    windGroup.position.set(-W / 2 - 0.18, 0, 0);
    const arrowDir = new THREE.Vector3(1, 0, 0);
    for (const ay of [0.55, 1.25, 1.9]) {
      for (const az of [-1.1, 0, 1.1]) {
        const arrow = new THREE.ArrowHelper(arrowDir, new THREE.Vector3(-0.55, ay, az), 0.52, 0x38bdf8, 0.16, 0.1);
        windGroup.add(arrow);
      }
    }
    scene.add(windGroup);

    // Interactive horizontal height slice plane
    sliceTex = new THREE.CanvasTexture(sliceCanvas);
    sliceTex.colorSpace = THREE.SRGBColorSpace;
    sliceTex.minFilter = THREE.LinearFilter;
    sliceTex.magFilter = THREE.LinearFilter;

    sliceGroup = new THREE.Group();
    const slicePlane = new THREE.Mesh(
      new THREE.PlaneGeometry(W, D),
      new THREE.MeshBasicMaterial({
        map: sliceTex,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    slicePlane.rotation.x = -Math.PI / 2;
    sliceGroup.add(slicePlane);

    // Crisp glowing slice perimeter border
    const borderPts = [
      new THREE.Vector3(-W / 2, 0.004, -D / 2),
      new THREE.Vector3(W / 2, 0.004, -D / 2),
      new THREE.Vector3(W / 2, 0.004, D / 2),
      new THREE.Vector3(-W / 2, 0.004, D / 2),
      new THREE.Vector3(-W / 2, 0.004, -D / 2)
    ];
    const borderGeo = new THREE.BufferGeometry().setFromPoints(borderPts);
    const borderLine = new THREE.Line(
      borderGeo,
      new THREE.LineBasicMaterial({ color: 0xa9ec70, transparent: true, opacity: 0.9 })
    );
    sliceGroup.add(borderLine);
    sliceGroup.position.y = (+$('slice').value + 0.5) * CELL;
    scene.add(sliceGroup);

    // 3D Volumetric Thermal Plume (subsampled 32 x 20 x 12 = 7680 max instances)
    const maxVoxels = (NX / 2) * (NY / 2) * (NZ / 2);
    const voxelGeo = new THREE.BoxGeometry(CELL * 1.65, CELL * 1.65, CELL * 1.65);
    const voxelMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    plumeMesh = new THREE.InstancedMesh(voxelGeo, voxelMat, maxVoxels);
    plumeMesh.count = 0;
    plumeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(plumeMesh);

    dummyObj = new THREE.Object3D();
    tmpColor = new THREE.Color();

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const w = Math.max(1, parent.clientWidth);
      const h = Math.max(1, parent.clientHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    new ResizeObserver(resize).observe(canvas.parentElement);
    window.addEventListener('resize', resize);
    resize();

    threeReady = true;
    renderStandbySlice();
    updateSliderOutputs();
    requestAnimationFrame(renderThreeLoop);
  } catch {
    // Graceful 2D fallback if WebGL / Three.js CDN is unavailable
    threeReady = false;
    fallback2dCtx = canvas.getContext('2d');
    if (fallback2dCtx) {
      fallback2dCtx.fillStyle = '#0b1630';
      fallback2dCtx.fillRect(0, 0, canvas.width, canvas.height);
    }
  }
}

function renderStandbySlice() {
  const data = sliceImg.data;
  for (let y = 0; y < NY; y++) {
    for (let x = 0; x < NX; x++) {
      // Subtle ambient baseline showing the two heater footprints
      const d1 = Math.hypot((x - 20) / 5, (y - 20) / 7);
      const d2 = Math.hypot((x - 40) / 5, (y - 20) / 7);
      const glow = Math.max(Math.exp(-d1 * d1 * 0.7), Math.exp(-d2 * d2 * 0.7)) * 0.22;
      const idx = Math.min(255, Math.max(0, Math.round(glow * 255)));
      const p = (y * NX + x) * 4;
      data[p] = LUT_R[idx];
      data[p + 1] = LUT_G[idx];
      data[p + 2] = LUT_B[idx];
      data[p + 3] = 255;
    }
  }
  sliceCtx.putImageData(sliceImg, 0, 0);
  if (sliceTex) sliceTex.needsUpdate = true;
}

function renderThreeLoop(now) {
  requestAnimationFrame(renderThreeLoop);
  if (!threeReady) return;
  const dt = lastFrameT ? Math.min(0.05, (now - lastFrameT) / 1000) : 0.016;
  lastFrameT = now;

  if (camAnim) {
    camAnim.t = Math.min(1, camAnim.t + dt * 3.0);
    const ease = 1 - Math.pow(1 - camAnim.t, 3);
    camera.position.lerpVectors(camAnim.startPos, camAnim.endPos, ease);
    orbit.target.lerpVectors(camAnim.startTarget, camAnim.endTarget, ease);
    if (camAnim.t >= 1) camAnim = null;
  }

  orbit.update();
  renderer.render(scene, camera);
}

// --- WebGPU Compute Shader ---
const shader = `
struct P { heat: f32, wind: f32, pad: vec2f };
@group(0) @binding(0) var<storage, read> a: array<f32>;
@group(0) @binding(1) var<storage, read_write> b: array<f32>;
@group(0) @binding(2) var<uniform> p: P;

fn at(x: i32, y: i32, z: i32) -> f32 {
  return a[u32(clamp(x, 0, 63) + 64 * clamp(y, 0, 39) + 2560 * clamp(z, 0, 23))];
}

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x;
  if (i >= 61440u) { return; }
  let x = i32(i % 64u);
  let y = i32((i / 64u) % 40u);
  let z = i32(i / 2560u);
  let t = a[i];
  let l = at(x - 1, y, z);
  let d = at(x + 1, y, z) + l + at(x, y - 1, z) + at(x, y + 1, z) + at(x, y, z - 1) + at(x, y, z + 1) - 6.0 * t;
  let hot = select(0.0, p.heat * 0.002, (abs(x - 20) < 4 || abs(x - 40) < 4) && abs(y - 20) < 6 && z < 10);
  b[i] = select(t + 0.04 * d - p.wind * (t - l) + hot, 0.0, x == 0);
}`;

function updatePlumeVoxels() {
  if (!threeReady || !plumeMesh || !lastField) return;
  let count = 0;
  for (let z = 0; z < NZ; z += 2) {
    const wy = (z + 0.5) * CELL;
    const zOff = z * NX * NY;
    for (let y = 0; y < NY; y += 2) {
      const wz = (y - (NY - 1) / 2) * CELL;
      const yOff = zOff + y * NX;
      for (let x = 0; x < NX; x += 2) {
        const val = lastField[yOff + x];
        const t = Math.min(1, Math.max(0, val / 3));
        if (t < 0.09) continue;
        const wx = (x - (NX - 1) / 2) * CELL;
        const s = 0.45 + t * 0.75;
        dummyObj.position.set(wx, wy, wz);
        dummyObj.scale.set(s, s, s);
        dummyObj.updateMatrix();
        plumeMesh.setMatrixAt(count, dummyObj.matrix);
        const lut = Math.min(255, Math.round(t * 255));
        tmpColor.setRGB(LUT_R[lut] / 255, LUT_G[lut] / 255, LUT_B[lut] / 255);
        plumeMesh.setColorAt(count, tmpColor);
        count++;
      }
    }
  }
  plumeMesh.count = count;
  plumeMesh.instanceMatrix.needsUpdate = true;
  if (plumeMesh.instanceColor) plumeMesh.instanceColor.needsUpdate = true;
}

function drawSlice() {
  const z = +$('slice').value;
  updateSliderOutputs();
  if (!lastField) {
    updateHud();
    return;
  }

  const data = sliceImg.data;
  const zOff = NX * NY * z;
  let peak = 0;
  let sum = 0;

  for (let y = 0; y < NY; y++) {
    const rowOff = zOff + NX * y;
    for (let x = 0; x < NX; x++) {
      const val = lastField[rowOff + x];
      if (val > peak) peak = val;
      sum += val;
      const t = Math.min(1, Math.max(0, val / 3));
      const lut = Math.min(255, Math.round(t * 255));
      const p = (y * NX + x) * 4;
      data[p] = LUT_R[lut];
      data[p + 1] = LUT_G[lut];
      data[p + 2] = LUT_B[lut];
      data[p + 3] = 255;
    }
  }
  sliceCtx.putImageData(sliceImg, 0, 0);

  if (threeReady && sliceTex) {
    sliceTex.needsUpdate = true;
    updatePlumeVoxels();
  } else if (fallback2dCtx) {
    fallback2dCtx.imageSmoothingEnabled = true;
    fallback2dCtx.drawImage(sliceCanvas, 0, 0, canvas.width, canvas.height);
  }

  const mean = sum / (NX * NY);
  if ($('stat-peak')) $('stat-peak').textContent = peak.toFixed(2);
  if ($('stat-mean')) $('stat-mean').textContent = mean.toFixed(2);
  $('status').textContent = `GPU 計算步數 ${step} ｜ 高度切片 Z = ${z}${running ? '' : '（已暫停）'}`;
  updateHud();
}

async function init() {
  if (busy) return;
  busy = true;
  try {
    if (!navigator.gpu) throw Error('此瀏覽器不支援 WebGPU');
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) throw Error('找不到可用的 GPU 配接器');
    device = await adapter.requestDevice();
    device.lost.then(x => {
      $('status').textContent = 'GPU 連線中斷：' + x.message;
      running = false;
      updateHud();
    });
    buffers = [0, 1].map(() =>
      device.createBuffer({
        size: N * 4,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST
      })
    );
    params = device.createBuffer({
      size: 16,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
    });
    read = device.createBuffer({
      size: N * 4,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ
    });
    const mod = device.createShaderModule({ code: shader });
    pipeline = await device.createComputePipelineAsync({
      layout: 'auto',
      compute: { module: mod, entryPoint: 'main' }
    });
    groups = [0, 1].map(i =>
      device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: buffers[i] } },
          { binding: 1, resource: { buffer: buffers[1 - i] } },
          { binding: 2, resource: { buffer: params } }
        ]
      })
    );
    $('status').textContent = 'GPU 已初始化，開始三維熱傳運算';
    $('start').disabled = true;
    $('start').textContent = 'GPU 運算中';
    updateHud();
    requestAnimationFrame(frame);
  } catch (e) {
    $('status').textContent = e.message;
    busy = false;
    updateHud();
  }
}

$('start').onclick = init;
$('pause').onclick = () => {
  running = !running;
  drawSlice();
};
$('reset').onclick = () => {
  if (!device || !buffers) {
    if (threeReady) {
      if (plumeMesh) plumeMesh.count = 0;
      renderStandbySlice();
    }
    if ($('stat-peak')) $('stat-peak').textContent = '0.00';
    if ($('stat-mean')) $('stat-mean').textContent = '0.00';
    return;
  }
  const zeros = new Float32Array(N);
  device.queue.writeBuffer(buffers[0], 0, zeros);
  device.queue.writeBuffer(buffers[1], 0, zeros);
  step = 0;
  lastField = zeros;
  drawSlice();
};
$('slice').oninput = drawSlice;
$('heat').oninput = updateSliderOutputs;
$('wind').oninput = updateSliderOutputs;

async function frame() {
  try {
    if (running && device) {
      device.queue.writeBuffer(params, 0, new Float32Array([+$('heat').value, +$('wind').value, 0, 0]));
      const enc = device.createCommandEncoder();
      const pass = enc.beginComputePass();
      pass.setPipeline(pipeline);
      for (let i = 0; i < 8; i++) {
        pass.setBindGroup(0, groups[step % 2]);
        pass.dispatchWorkgroups(Math.ceil(N / 64));
        step++;
      }
      pass.end();
      enc.copyBufferToBuffer(buffers[step % 2], 0, read, 0, N * 4);
      device.queue.submit([enc.finish()]);
      await read.mapAsync(GPUMapMode.READ);
      lastField = new Float32Array(read.getMappedRange()).slice();
      read.unmap();
      drawSlice();
    }
    requestAnimationFrame(frame);
  } catch (e) {
    $('status').textContent = 'GPU 運算失敗：' + e.message;
  }
}

addEventListener('pagehide', () => {
  envRT?.dispose();
  sliceTex?.dispose();
  renderer?.dispose();
});

updateSliderOutputs();
updateHud();
initThree();
