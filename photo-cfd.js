import * as THREE from 'three';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { STLExporter } from 'three/addons/exporters/STLExporter.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const $ = x => document.getElementById(x);
const c = $('field');
const ctx = c.getContext('2d');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0c1520);

const cam = new THREE.PerspectiveCamera(40, 768 / 300, 0.01, 100);
cam.position.set(3, 2.35, 3);

let object;
let sim;
let running = true;
let photo = null;
let photoMaskGrid = null; // { w, h, data: Uint8Array } for fast 2D rotated projection
let token = 0;
let compareToken = 0;
let statusUntil = 0;
let webglAvailable = false;
const setStatus = (msg, holdMs = 8000) => { $('status').textContent = msg; statusUntil = Date.now() + holdMs; };

let renderer = null;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(768, 300);
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = 'auto';
  $('model').append(renderer.domElement);
  new OrbitControls(cam, renderer.domElement);
  webglAvailable = true;
} catch (e) {
  if (renderer) {
    try {
      renderer.domElement?.remove();
      renderer.dispose?.();
    } catch {}
    renderer = null;
  }
  webglAvailable = false;
  const fallbackNote = document.createElement('div');
  fallbackNote.id = 'webgl-fallback-banner';
  fallbackNote.style.cssText = 'padding:18px;text-align:center;font-family:var(--font-mono);font-size:12.5px;color:#ffd18c;background:rgba(16,36,45,.88);border-radius:12px;margin:12px;';
  fallbackNote.textContent = '3D 預覽停用（未偵測到 WebGL）；已切換 CPU 投影、2D 格點計算與 CSV 匯出';
  $('model')?.append(fallbackNote);
  setStatus('3D 預覽停用（無 WebGL），仍可計算二維流場與匯出 CSV', 1500);
}

// Studio lighting & reference floor grid
scene.add(new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 1.8));
const light = new THREE.DirectionalLight(0xffffff, 2.1);
light.position.set(3, 4.5, 2.5);
scene.add(light);
const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.9);
rimLight.position.set(-3, 2, -2.5);
scene.add(rimLight);

const grid = new THREE.GridHelper(6, 18, 0x2b455d, 0x162433);
grid.position.y = -0.85;
scene.add(grid);

function syncHud() {
  const dot = $('sim-dot');
  const hud = $('sim-hud');
  const angleHud = $('angle-hud');
  const stepHud = $('step-hud');
  if (dot) {
    dot.classList.toggle('live', running);
    dot.classList.toggle('paused', !running);
  }
  if (hud) {
    hud.textContent = (running ? 'LIVE' : 'PAUSED') + ' · 2D WIND TUNNEL 96×56';
  }
  if (angleHud) {
    angleHud.textContent = 'YAW ' + $('angle').value + '°';
  }
  if (stepHud && sim) {
    stepHud.textContent = 'STEP ' + sim.stepCount;
  }
}

const material = new THREE.MeshStandardMaterial({
  color: 0x8bd9ad,
  roughness: 0.36,
  metalness: 0.22
});

// Offscreen ImageData buffer for 96x56 LBM field
const offscreen = document.createElement('canvas');
offscreen.width = 96;
offscreen.height = 56;
const offCtx = offscreen.getContext('2d');
const imgData = offCtx.createImageData(96, 56);

const makePreset = id => {
  const g = new THREE.Group();
  const add = (geo, pos = [0, 0, 0], scale = [1, 1, 1], rot = [0, 0, 0]) => {
    const m = new THREE.Mesh(geo, material);
    m.position.set(...pos);
    m.scale.set(...scale);
    m.rotation.set(...rot);
    g.add(m);
    return m;
  };
  if (id === 'sphere') {
    add(new THREE.SphereGeometry(0.62, 32, 24));
  } else if (id === 'cube') {
    add(new THREE.BoxGeometry(1, 1, 1));
  } else if (id === 'cylinder') {
    add(new THREE.CylinderGeometry(0.5, 0.5, 1, 32));
  } else if (id === 'airfoil' || id === 'streamlined') {
    const s = new THREE.Shape();
    const pts = [];
    for (let i = 0; i <= 40; i++) {
      const x = -1 + (2 * i) / 40;
      const w = (id === 'airfoil' ? 0.24 : 0.34) * Math.pow(Math.max(0, Math.sin((Math.PI * i) / 40)), id === 'airfoil' ? 0.7 : 0.55);
      pts.push([x, w]);
    }
    for (let i = 0; i < pts.length; i++) i ? s.lineTo(...pts[i]) : s.moveTo(...pts[i]);
    for (let i = pts.length - 1; i >= 0; i--) s.lineTo(pts[i][0], -pts[i][1]);
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: false });
    geo.translate(0, 0, -0.08);
    geo.rotateX(Math.PI / 2);
    add(geo);
  } else if (id === 'vehicle') {
    add(new THREE.BoxGeometry(1.25, 0.28, 0.58), [0, 0, 0]);
    add(new THREE.BoxGeometry(0.52, 0.28, 0.46), [-0.1, 0.24, 0]);
    for (const x of [-0.42, 0.42]) {
      for (const z of [-0.34, 0.34]) {
        // Rotate cylinder around X so wheel axis aligns with Z (upright rolling wheel)
        add(new THREE.CylinderGeometry(0.14, 0.14, 0.1, 20), [x, -0.08, z], [1, 1, 1], [Math.PI / 2, 0, 0]);
      }
    }
  }
  return g;
};

function setObject(o, customPhotoMask = null) {
  if (object) scene.remove(object);
  photoMaskGrid = customPhotoMask;
  const b = new THREE.Box3().setFromObject(o);
  const s = b.getSize(new THREE.Vector3());
  const center = b.getCenter(new THREE.Vector3());
  const m = Math.max(s.x, s.y, s.z);
  if (!Number.isFinite(m) || m <= 0) throw Error('模型尺寸無效');
  const wrap = new THREE.Group();
  o.position.sub(center);
  wrap.add(o);
  wrap.scale.setScalar(1.5 / m);
  object = wrap;
  scene.add(object);
  reset();
}

function maskFromPhoto(angle) {
  const { w, h, data } = photoMaskGrid;
  const nx = 96;
  const ny = 56;
  const out = new Uint8Array(nx * ny);
  const rad = (-angle * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const scale = 1.5 / Math.max(1, h / w);
  for (let y = 1; y < ny - 1; y++) {
    for (let x = 1; x < nx - 1; x++) {
      const wx = (x - 35) / 22;
      const wz = (y - 28) / 22;
      const lx = (wx * cos - wz * sin) / scale;
      const lz = (wx * sin + wz * cos) / scale;
      const gx = Math.floor(lx * w + w / 2);
      const gy = Math.floor(lz * w + h / 2);
      if (gx >= 0 && gx < w && gy >= 0 && gy < h && data[gy * w + gx]) {
        out[y * nx + x] = 1;
      }
    }
  }
  if (!out.some(Boolean)) throw Error('投影沒有有效固體格點');
  return out;
}

function mask(angle) {
  if (photoMaskGrid) return maskFromPhoto(angle);
  object.rotation.y = (angle * Math.PI) / 180;
  object.updateMatrixWorld(true);
  const nx = 96;
  const ny = 56;
  const out = new Uint8Array(nx * ny);
  const ray = new THREE.Raycaster();
  const down = new THREE.Vector3(0, -1, 0);
  object.traverse(o => {
    if (o.isMesh) {
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        m.side = THREE.DoubleSide;
      }
    }
  });
  for (let y = 1; y < ny - 1; y++) {
    for (let x = 1; x < nx - 1; x++) {
      ray.set(new THREE.Vector3((x - 35) / 22, 4, (y - 28) / 22), down);
      if (ray.intersectObject(object, true).length) out[y * nx + x] = 1;
    }
  }
  if (!out.some(Boolean)) throw Error('投影沒有有效固體格點');
  return out;
}

function make(angle) {
  const f = new Flow(96, 56, 'wind', { inlet: +$('speed').value, heat: 0 });
  const m = mask(angle);
  f.solid.fill(0);
  for (let i = 0; i < f.n; i++) {
    f.solid[i] = m[i] || i < f.nx || i >= f.n - f.nx ? 1 : 0;
  }
  return f;
}

function reset() {
  compareToken++;
  sim = make(+$('angle').value);
  running = true;
  $('results').textContent = '';
  syncHud();
}

$('angle').oninput = () => {
  $('av').value = $('angle').value;
  if (object) object.rotation.y = (+$('angle').value * Math.PI) / 180;
  syncHud();
};
$('run').onclick = () => {
  try {
    reset();
  } catch (e) {
    setStatus(e.message);
  }
};
$('pause').onclick = () => {
  running = !running;
  syncHud();
};

$('photo').onchange = async () => {
  const f = $('photo').files[0];
  if (!f) return;
  try {
    photo = await createImageBitmap(f);
    const url = URL.createObjectURL(f);
    $('preview').src = url;
    $('preview').hidden = false;
    $('preview').onload = () => URL.revokeObjectURL(url);
  } catch (e) {
    setStatus(e.message);
  }
};

$('extrude').onclick = () => {
  try {
    if (!photo) throw Error('請先選擇照片');
    const cv = document.createElement('canvas');
    let w = 48;
    let h = Math.max(1, Math.round((48 * photo.height) / photo.width));
    if (h > 96) {
      h = 96;
      w = Math.max(1, Math.round((h * photo.width) / photo.height));
    }
    cv.width = w;
    cv.height = h;
    const g = cv.getContext('2d');
    g.drawImage(photo, 0, 0, w, h);
    const a = g.getImageData(0, 0, w, h).data;
    const bg = [0, 1, 2].map(
      k => (a[k] + a[(w - 1) * 4 + k] + a[(h - 1) * w * 4 + k] + a[(w * h - 1) * 4 + k]) / 4
    );

    const gridData = new Uint8Array(w * h);
    const positions = [];
    const thresh = +$('threshold').value;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (a[i + 3] > 100 && Math.hypot(a[i] - bg[0], a[i + 1] - bg[1], a[i + 2] - bg[2]) > thresh) {
          gridData[y * w + x] = 1;
          positions.push([(x - w / 2) / w, 0, (y - h / 2) / w]);
        }
      }
    }
    if (!positions.length) throw Error('未辨識到輪廓，請降低門檻或換純色背景照片');

    // Use a single InstancedMesh instead of thousands of individual Mesh objects
    const d = +$('depth').value;
    const geo = new THREE.BoxGeometry(1 / w, d, 1 / w);
    const inst = new THREE.InstancedMesh(geo, material, positions.length);
    const dummy = new THREE.Object3D();
    positions.forEach((pos, idx) => {
      dummy.position.set(pos[0], pos[1], pos[2]);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingBox();

    const group = new THREE.Group();
    group.add(inst);
    $('preset').value = 'custom';
    setObject(group, { w, h, data: gridData });
  } catch (e) {
    setStatus(e.message);
  }
};

$('mesh').onchange = async () => {
  const f = $('mesh').files[0];
  const t = ++token;
  if (!f) return;
  try {
    if (f.size > 30e6) throw Error('模型上限 30 MB');
    const ext = f.name.split('.').pop().toLowerCase();
    let o;
    if (ext === 'stl') o = new THREE.Mesh(new STLLoader().parse(await f.arrayBuffer()), material);
    else if (ext === 'obj') o = new OBJLoader().parse(await f.text());
    else if (ext === 'glb') o = (await new GLTFLoader().parseAsync(await f.arrayBuffer(), '')).scene;
    else throw Error('不支援格式');
    if (t === token) {
      $('preset').value = 'custom';
      setObject(o, null);
    }
  } catch (e) {
    setStatus(e.message);
  }
};

function save(name, data, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

$('export').onclick = () => save('cavedu-model.stl', new STLExporter().parse(object), 'text/plain');
$('csv').onclick = () => {
  const rows = ['x,y,solid,u_lattice,v_lattice,rho'];
  for (let i = 0; i < sim.n; i++) {
    rows.push([i % sim.nx, Math.floor(i / sim.nx), sim.solid[i], sim.u[i], sim.v[i], sim.rho[i]].join(','));
  }
  save('flow.csv', rows.join('\n'), 'text/csv');
};

$('compare').onclick = () => {
  const t = ++compareToken;
  const angles = [-30, 0, 30];
  let cases;
  try {
    cases = angles.map(make);
    object.rotation.y = (+$('angle').value * Math.PI) / 180;
  } catch (e) {
    setStatus(e.message);
    return;
  }
  let k = 0;
  running = false;
  syncHud();
  function batch() {
    if (t !== compareToken) return;
    try {
      for (let j = 0; j < 5; j++) {
        cases.forEach(f => f.step());
        k++;
      }
      if (k < 400) {
        $('results').textContent = '比較 ' + k + '/400';
        requestAnimationFrame(batch);
      } else {
        const values = cases
          .map((f, i) => {
            let s = 0;
            let n = 0;
            for (let y = 18; y < 38; y++) {
              for (let x = 55; x < 75; x++) {
                const j = y * f.nx + x;
                if (!f.solid[j]) {
                  s += Math.max(0, f.inlet - f.u[j]);
                  n++;
                }
              }
            }
            return { angle: angles[i], loss: s / n };
          })
          .sort((a, b) => a.loss - b.loss);
        $('results').textContent =
          values.map(v => v.angle + '°：尾流速度虧損 ' + v.loss.toFixed(5)).join('\n') +
          '\n最低代理值角度：' + values[0].angle + '°（非工程最佳化）';
      }
    } catch (e) {
      $('results').textContent = e.message;
    }
  }
  batch();
};

function drawFieldOverlay() {
  const { nx, ny, solid, u, v } = sim;
  const cw = c.width / nx;
  const ch = c.height / ny;

  // Subtle wind-tunnel reference grid
  ctx.strokeStyle = 'rgba(226, 238, 248, 0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let gx = 16; gx < nx; gx += 16) {
    const X = Math.round(gx * cw) + 0.5;
    ctx.moveTo(X, 0);
    ctx.lineTo(X, c.height);
  }
  for (let gy = 14; gy < ny; gy += 14) {
    const Y = Math.round(gy * ch) + 0.5;
    ctx.moveTo(0, Y);
    ctx.lineTo(c.width, Y);
  }
  ctx.stroke();

  // Inlet accent strip on left boundary
  ctx.fillStyle = 'rgba(56, 189, 248, 0.85)';
  ctx.fillRect(0, ch, 4, c.height - 2 * ch);

  // Solid obstacle outline highlight
  ctx.strokeStyle = 'rgba(169, 236, 112, 0.72)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let y = 1; y < ny - 1; y++) {
    for (let x = 1; x < nx - 1; x++) {
      const i = y * nx + x;
      if (!solid[i]) continue;
      if (!solid[i - 1]) { ctx.moveTo(x * cw, y * ch); ctx.lineTo(x * cw, (y + 1) * ch); }
      if (!solid[i + 1]) { ctx.moveTo((x + 1) * cw, y * ch); ctx.lineTo((x + 1) * cw, (y + 1) * ch); }
      if (!solid[i - nx]) { ctx.moveTo(x * cw, y * ch); ctx.lineTo((x + 1) * cw, y * ch); }
      if (!solid[i + nx]) { ctx.moveTo(x * cw, (y + 1) * ch); ctx.lineTo((x + 1) * cw, (y + 1) * ch); }
    }
  }
  ctx.stroke();

  // Sampled velocity vectors
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.58)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let y = 4; y < ny - 3; y += 6) {
    for (let x = 4; x < nx - 3; x += 6) {
      const i = y * nx + x;
      if (solid[i]) continue;
      const X = (x + 0.5) * cw;
      const Y = (y + 0.5) * ch;
      const vx = u[i] * 165;
      const vy = v[i] * 165;
      const mag = Math.hypot(vx, vy);
      if (mag < 0.8) continue;
      ctx.moveTo(X, Y);
      ctx.lineTo(X + vx, Y + vy);
    }
  }
  ctx.stroke();

  // Wake deficit probe box (matches compare() region x: 55..75, y: 18..38)
  const wx = 55 * cw;
  const wy = 18 * ch;
  const ww = 20 * cw;
  const wh = 20 * ch;
  ctx.save();
  ctx.strokeStyle = 'rgba(169, 236, 112, 0.65)';
  ctx.setLineDash([5, 4]);
  ctx.lineWidth = 1.25;
  ctx.strokeRect(wx, wy, ww, wh);
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(8, 14, 22, 0.72)';
  ctx.fillRect(wx + 4, wy + 4, 86, 16);
  ctx.fillStyle = '#a9ec70';
  ctx.font = '600 10px monospace';
  ctx.fillText('WAKE PROBE', wx + 10, wy + 15);
  ctx.restore();
}

function frame() {
  try {
    if (running) {
      for (let i = 0; i < 2; i++) sim.step();
    }
    const buf = imgData.data;
    for (let i = 0; i < sim.n; i++) {
      const p = i * 4;
      if (sim.solid[i]) {
        buf[p] = 30;
        buf[p + 1] = 43;
        buf[p + 2] = 58;
        buf[p + 3] = 255;
      } else {
        const v = Math.min(1, Math.hypot(sim.u[i], sim.v[i]) / 0.1);
        buf[p] = Math.round(v * 255);
        buf[p + 1] = Math.round(200 * Math.sin(v * Math.PI));
        buf[p + 2] = Math.round(220 * (1 - v));
        buf[p + 3] = 255;
      }
    }
    offCtx.putImageData(imgData, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(offscreen, 0, 0, c.width, c.height);
    drawFieldOverlay();

    if (renderer) renderer.render(scene, cam);
    if (Date.now() > statusUntil) {
      $('status').textContent = (webglAvailable ? '' : '3D 預覽停用 · ') + '二維 LBM 步數 ' + sim.stepCount + '；模型投影與格點速度（未校正）';
    }
    syncHud();
  } catch (e) {
    running = false;
    syncHud();
    setStatus(e.message);
  }
  requestAnimationFrame(frame);
}

$('preset').value = 'sphere';
setObject(makePreset('sphere'), null);
$('preset').onchange = () => {
  const id = $('preset').value;
  if (id === 'custom') return;
  try {
    setObject(makePreset(id), null);
    setStatus('已切換預設模型；三維預覽與 CFD 流場已更新', 4000);
  } catch (e) {
    setStatus(e.message);
  }
};
requestAnimationFrame(frame);
