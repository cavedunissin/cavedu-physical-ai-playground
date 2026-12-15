const $ = id => document.getElementById(id);
const g = $('scene').getContext('2d');
const video = $('video');
const cdn = 'https://cdn.jsdelivr.net/npm/@mujoco/mujoco@3.17.0/';
const root = 'https://raw.githubusercontent.com/google-deepmind/mujoco_menagerie/main/robotstudio_so101/';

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
  if (overlayDesc) overlayDesc.textContent = '並行下載官方物理引擎與 SO-101 原始資產中，請稍候…';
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
      '<worldbody><geom name="floor" type="plane" size="1 1 .01" rgba=".3 .4 .5 1"/><body name="cube" pos=".18 .08 .025"><freejoint/><geom type="box" size=".025 .025 .025" mass=".03" rgba="1 .5 .1 1"/></body>'
    );
    vfs.addBuffer('so101.xml', new TextEncoder().encode(patchedXml));
    model = mj.MjModel.mj_loadXML('so101.xml', vfs);
    data = new mj.MjData(model);
    if (model.nu !== 6) throw Error('致動器數量不符');
    mj.mj_forward(model, data);
    $('status').textContent = 'MuJoCo WASM 已載入：' + model.nbody + ' 個本體，' + model.nu + ' 個致動器';
    if (overlay) overlay.hidden = true;
    if (loadBtn) loadBtn.textContent = '已載入 SO-101';
  } catch (e) {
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
  }
};

function stop() {
  epoch++;
  stream?.getTracks().forEach(t => t.stop());
  stream = null;
  video.srcObject = null;
  detector?.close();
  detector = null;
}

$('stop').onclick = stop;
$('camera').onclick = async () => {
  stop();
  const token = epoch;
  try {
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
    const s = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    if (token !== epoch) {
      s.getTracks().forEach(t => t.stop());
      return;
    }
    stream = s;
    video.srcObject = s;
    await video.play();
  } catch (e) {
    stop();
    $('status').textContent = '手勢啟用失敗：' + e.message;
  }
};

function track(now) {
  if (!detector || video.readyState < 2 || video.currentTime === lastVideo) return;
  lastVideo = video.currentTime;
  const p = detector.detectForVideo(video, now).landmarks[0];
  if (!p) return;
  const dist = (a, b) => Math.hypot(p[a].x - p[b].x, p[a].y - p[b].y, p[a].z - p[b].z);
  const values = [
    (0.5 - p[9].x) * 3,
    (0.5 - p[9].y) * 3,
    (0.5 - p[9].y) * -2,
    0,
    Math.atan2(p[17].y - p[5].y, p[17].x - p[5].x),
    clamp((dist(4, 8) / Math.max(0.001, dist(0, 9)) - 0.15) * 2, 0, 1.5)
  ];
  values.forEach((v, i) => {
    targets[i] = targets[i] * 0.8 + clamp(v, ...limits[i]) * 0.2;
    controls[i][0].value = targets[i];
    controls[i][1].value = targets[i].toFixed(2);
  });
}

function draw() {
  g.fillStyle = '#101c27';
  g.fillRect(0, 0, 800, 480);
  if (!model) return;
  const pos = data.xpos;
  const project = i => [400 + 700 * (pos[3 * i] - pos[3 * i + 1] * 0.55), 400 - 700 * (pos[3 * i + 2] + pos[3 * i + 1] * 0.25)];
  for (let i = 1; i < model.nbody; i++) {
    const a = project(i);
    const parent = model.body_parentid[i];
    if (parent > 0) {
      const b = project(parent);
      g.strokeStyle = '#a3d7ad';
      g.lineWidth = 12;
      g.beginPath();
      g.moveTo(...a);
      g.lineTo(...b);
      g.stroke();
    }
    g.fillStyle = parent === 0 ? '#f59e0b' : '#e3edf4';
    g.beginPath();
    g.arc(...a, 6, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = '#fff';
  g.font = '15px system-ui';
  g.fillText('模擬本體位置投影（非網格渲染）', 15, 25);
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
    }
    draw();
  } catch (e) {
    $('status').textContent = '執行錯誤：' + e.message;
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
  data?.delete();
  model?.delete();
});
