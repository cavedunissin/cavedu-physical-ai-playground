const id = new URLSearchParams(location.search).get('id') || 'arm';
const lab = LABS.find(l => l.id === id) || LABS[2];
const $ = s => document.getElementById(s);
const c = $('view');
const g = c.getContext('2d');
const W = 800;
const H = 480;

// HiDPI rendering: backing store matches displayed size × devicePixelRatio
// (logical coordinates stay 800×480), so lines/text stay crisp instead of
// upscaling a fixed 800×480 bitmap on wide screens.
let viewScale = 1;
function fitCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const cssW = c.clientWidth || W;
  viewScale = Math.max(1, (cssW / W) * dpr);
  const bw = Math.round(W * viewScale), bh = Math.round(H * viewScale);
  if (c.width !== bw || c.height !== bh) { c.width = bw; c.height = bh; }
}
fitCanvas();
addEventListener('resize', fitCanvas);

$('title').textContent = lab.name;
$('category').textContent = `${lab.category} · ${lab.id.toUpperCase()}`;
$('desc').textContent = lab.desc;
document.title = `${lab.name} | CAVEDU Physical AI`;

let p = {};
let s = {};
let running = true;
let t = 0;
let metrics = {};
let last = performance.now();
const sliders = {};

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const rand = (a, b) => a + Math.random() * (b - a);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function updateHudState() {
  const dotEl = $('sim-dot');
  const hudEl = $('sim-hud');
  const pillEl = $('mode-pill');
  if (dotEl) dotEl.classList.toggle('live', running);
  if (hudEl) hudEl.textContent = `${running ? 'LIVE' : 'PAUSED'} · ${lab.id.toUpperCase()}`;
  if (pillEl) {
    pillEl.textContent = running ? 'RUNNING' : 'PAUSED';
    pillEl.classList.toggle('paused', !running);
  }
}

function setSlider(k, v) {
  p[k] = v;
  const ref = sliders[k];
  if (ref) {
    ref.input.value = v;
    ref.out.textContent = v;
  }
}

function slider(k, label, min, max, step, v) {
  p[k] = v;
  const l = document.createElement('label');
  const head = document.createElement('span');
  head.className = 'slider-head';
  const name = document.createElement('span');
  name.textContent = label;
  const out = document.createElement('output');
  out.textContent = v;
  head.append(name, out);

  const i = document.createElement('input');
  Object.assign(i, { type: 'range', min, max, step, value: v });
  i.oninput = () => {
    p[k] = +i.value;
    out.textContent = i.value;
  };
  l.append(head, i);
  $('params').append(l);
  sliders[k] = { input: i, out };
}

function action(name, fn) {
  $('action').textContent = name;
  $('action').onclick = fn;
}

function note(txt) {
  $('note').textContent = txt;
}

function line(x, y, X, Y, col = '#a9ec70', width = 2) {
  g.strokeStyle = col;
  g.lineWidth = width;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(X, Y);
  g.stroke();
}

function dot(x, y, r, col = '#a9ec70') {
  g.fillStyle = col;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}

function ring(x, y, r, col = '#a9ec70', width = 1.5) {
  g.strokeStyle = col;
  g.lineWidth = width;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.stroke();
}

function rect(x, y, w, h, col = '#375568') {
  g.fillStyle = col;
  g.fillRect(x, y, w, h);
}

function roundRect(x, y, w, h, r, fill, stroke, lineWidth = 1) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  if (fill) {
    g.fillStyle = fill;
    g.fill();
  }
  if (stroke) {
    g.strokeStyle = stroke;
    g.lineWidth = lineWidth;
    g.stroke();
  }
}

function text(x, y, v, col = '#c8d9e6', font = '13px "Noto Sans TC", system-ui, sans-serif', align = 'left') {
  g.fillStyle = col;
  g.font = font;
  g.textAlign = align;
  g.fillText(v, x, y);
  g.textAlign = 'left';
}

function grid() {
  g.setTransform(viewScale, 0, 0, viewScale, 0, 0);
  const bg = g.createRadialGradient(W * 0.5, H * 0.35, 30, W * 0.5, H * 0.5, W * 0.72);
  bg.addColorStop(0, '#132131');
  bg.addColorStop(1, '#080f17');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);

  // Subtle minor & major studio metric grid
  for (let x = 0; x <= W; x += 40) {
    line(x, 0, x, H, x % 80 === 0 ? 'rgba(148,184,209,0.11)' : 'rgba(148,184,209,0.045)', 1);
  }
  for (let y = 0; y <= H; y += 40) {
    line(0, y, W, y, y % 80 === 0 ? 'rgba(148,184,209,0.11)' : 'rgba(148,184,209,0.045)', 1);
  }

  // Subtle corner framing brackets
  g.strokeStyle = 'rgba(148,184,209,0.18)';
  g.lineWidth = 1;
  g.strokeRect(0.5, 0.5, W - 1, H - 1);
}

function download(name, blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function pos(e) {
  const r = c.getBoundingClientRect();
  return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
}

function config() {
  switch (id) {
    case 'arm':
      slider('l1', '上臂長度（px）', 60, 200, 5, 145);
      slider('l2', '前臂長度（px）', 60, 200, 5, 135);
      action('切換肘部方向', () => { s.sign *= -1; });
      note('點選畫布設定目標位置。此實驗為平面雙連桿解析逆向運動學（2-Link IK），非六軸抓取規劃。');
      c.onpointerdown = e => { s.target = pos(e); };
      break;
    case 'slam': {
      slider('speed', '移動速度', 20, 120, 5, 70);
      slider('range', 'LiDAR 最大距離', 50, 250, 10, 170);
      slider('beams', 'LiDAR 束數（每圈）', 36, 360, 12, 144);
      slider('rings', 'LiDAR 線數（高度層）', 1, 16, 1, 8);
      slider('noise', '測距噪聲 σ（cm）', 0, 20, 1, 3);
      p.mapMode = 'cloud'; // 'cloud' | 'grid' | 'esdf'
      p.colorBy = 'dist'; // 'dist' | 'height'
      const modeLabel = () => '地圖模式：' + (p.mapMode === 'cloud' ? 'LiDAR 點雲' : p.mapMode === 'grid' ? '佔據網格' : 'nvblox ESDF') + '（點我切換）';
      action(modeLabel(), () => {
        p.mapMode = p.mapMode === 'cloud' ? 'grid' : p.mapMode === 'grid' ? 'esdf' : 'cloud';
        $('action').textContent = modeLabel();
      });
      const ctrls = document.querySelector('.stage-toolbar .controls');
      if (ctrls && !$('btn-cloud-color')) {
        const colorBtn = document.createElement('button');
        colorBtn.id = 'btn-cloud-color';
        colorBtn.className = 'secondary';
        colorBtn.textContent = '點雲著色：距離';
        colorBtn.onclick = () => {
          p.colorBy = p.colorBy === 'dist' ? 'height' : 'dist';
          colorBtn.textContent = p.colorBy === 'dist' ? '點雲著色：距離' : '點雲著色：高度';
        };
        const clearBtn = document.createElement('button');
        clearBtn.id = 'btn-cloud-clear';
        clearBtn.className = 'ghost';
        clearBtn.textContent = '清除點雲';
        clearBtn.onclick = () => { if (s.cloud) s.cloud.clear(); };
        ctrls.append(colorBtn, clearBtn);
      }
      note('模擬 LiDAR 點雲（概念模擬，非真實感測器數據）：機器人每圈發射多束射線、打到牆面產生回波點，累積成點雲地圖；線數模擬多線 LiDAR 的高度層，測距噪聲會讓牆面點雲變厚。點雲可依距離（近紅遠藍）或高度（低藍高紅）著色，也可切換佔據網格／nvblox ESDF。點選目的地：先用 A* 規劃繞牆路徑（綠色路徑線）再移動，探索中發現牆擋路自動重新規劃；也可用方向鍵。此處姿態已知、無定位漂移，真正 SLAM 還要同時估計姿態。');
      c.onpointerdown = e => { s.goal = pos(e); };
      break;
    }
    case 'fleet':
      slider('speed', '機器人速度', 15, 100, 5, 55);
      slider('sep', '避讓半徑', 15, 85, 5, 42);
      action('新增機器人', () => { if (s.robots.length < 40) s.robots.push(makeRobot()); });
      note('局部控制結合目標吸引與勢場避讓，可觀察多機壅塞與避讓半徑的權衡。');
      break;
    case 'learn':
      slider('alpha', '學習率', 0.05, 1, 0.05, 0.3);
      slider('eps', '探索率', 0, 1, 0.05, 0.25);
      slider('rate', '每影格訓練步數', 1, 60, 1, 12);
      action('貪婪策略', () => {
        s.greedy = !s.greedy;
        $('action').textContent = s.greedy ? '恢復探索' : '貪婪策略';
      });
      note('在 10×10 離散網格 MDP 執行表格式 Q-learning；綠色箭頭表示目前學得的最佳貪婪動作。');
      break;
    case 'data':
      slider('count', '物件數', 1, 14, 1, 6);
      slider('seed', '隨機種子', 1, 1000, 1, 42);
      action('隨機變更種子', () => setSlider('seed', Math.floor(rand(1, 1000))));
      note('匯出 PNG 影像與可見邊界框（BBox）JSON 標註。屬於二維合成資料生成管線示範。');
      break;
    case 'drive':
      slider('speed', '目標速度', 30, 170, 5, 110);
      slider('gain', '轉向增益', 0.2, 4, 0.1, 1.5);
      action('移動障礙物', () => { s.obstacle = rand(300, 690); });
      note('Bicycle（Ackermann）車輛模型＋pure-pursuit 轉向追蹤彎道：藍圈是前視目標點，前輪真的轉、車頭跟著轉向；前方障礙距離自動煞車（AEB）。非正式自駕系統。');
      break;
    case 'human':
      slider('lean', '軀幹傾角（度）', -45, 45, 1, 0);
      slider('knee', '膝關節彎曲（度）', 0, 65, 1, 15);
      slider('arm', '手臂抬升（度）', -70, 70, 1, 0);
      slider('pushMag', '推力擾動（N）', 40, 260, 10, 130);
      action('施加推力擾動', () => {
        const dir = s.hPushDir || 1;
        s.hPushDir = -dir;
        const F = (p.pushMag || 130) * dir;
        s.hPushForce = F;
        s.hPushTimer = 0.55;
        const imp = F / 35;
        s.hDynAnkleVel += imp * 0.145;
        s.hDynHipVel += imp * 0.24;
        s.hDynArmVel -= imp * 0.52;
      });
      note('Unitree G1／H2 矢狀面人形平衡實驗室：即時計算各肢段質心、整體 CoM 投影、足跟／足尖地面反力（GRF）與踝關節力矩。點按「施加推力擾動」或點擊畫布兩側施加衝擊；也可切換至 3D Unitree G1 / H1 展示館體驗全身運動學。');
      {
        const ctrls = document.querySelector('.stage-toolbar .controls');
        if (ctrls && !document.getElementById('btn-g1-3d')) {
          const link = document.createElement('a');
          link.id = 'btn-g1-3d';
          link.className = 'btn secondary';
          link.href = 'humanoid-arena.html';
          link.textContent = '🤖 切換 3D Unitree G1 / H1 模型 ↗';
          ctrls.append(link);
        }
      }
      c.onpointerdown = e => {
        const pt = pos(e);
        const dir = pt.x < 400 ? 1 : -1;
        const F = (p.pushMag || 130) * dir;
        s.hPushForce = F;
        s.hPushTimer = 0.55;
        const imp = F / 35;
        s.hDynAnkleVel += imp * 0.145;
        s.hDynHipVel += imp * 0.24;
        s.hDynArmVel -= imp * 0.52;
      };
      break;
    case 'drone':
    case 'gap':
      slider('kp', '比例增益 Kp', 0, 15, 0.2, 4);
      slider('kd', '微分增益 Kd', 0, 10, 0.2, 2);
      slider('target', '目標高度（m）', 1, 8, 0.5, 5);
      slider('mass', '質量倍率', 0.5, 3, 0.1, 1.6);
      action('施加擾動', () => {
        if (id === 'gap' && (s.gapSteps >= 1440 || s.gapSealed)) {
          return;
        }
        s.v += 3;
        s.v2 -= 3;
        s.gapPerturbCount = (s.gapPerturbCount || 0) + 1;
        s.gapLastPerturbMass = p.mass;
        s.gapLastPerturbT = (s.gapSteps || 0) / 120;
        s.gapPerturbStep = s.gapSteps || 0;
        s.gapPerturbPending = true;
      });
      note('固定步長 1/120 s（12 秒 = 1440 步）垂直質點數值模擬，含 PD 回饋、推力上限 0–35 與空氣阻力。');
      if (id === 'gap') {
        const extra = document.createElement('div');
        extra.style.cssText = 'display:grid;gap:8px;margin-top:8px';
        extra.innerHTML =
          '<label style="font-size:12px">阻力模式<select id="gap-drag-mode" style="width:100%;margin-top:4px">' +
            '<option value="offset">質量＋阻力偏移 (A=0.25, B=1.00)</option>' +
            '<option value="equal">只改質量・等阻力 (A=0.25, B=0.25)</option>' +
          '</select></label>' +
          '<label style="font-size:12px">先預測：B 在 12s 會如何？<select id="gap-pred" style="width:100%;margin-top:4px">' +
            '<option value="">請先選擇預測…</option>' +
            '<option value="below">低於目標 5 m</option>' +
            '<option value="equal">等於目標 5 m</option>' +
            '<option value="above">高於目標 5 m</option>' +
          '</select></label>' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
            '<button type="button" id="gap-save-overlay" class="secondary" style="flex:1;font-size:12px;padding:6px 8px">📌 儲存疊圖對照</button>' +
            '<button type="button" id="gap-clear-overlay" class="ghost" style="font-size:12px;padding:6px 8px">清除疊圖</button>' +
          '</div>';
        $('params').append(extra);
        $('gap-drag-mode').onchange = e => { p.dragMode = e.target.value; };
        $('gap-pred').onchange = e => { p.prediction = e.target.value; };
        $('gap-save-overlay').onclick = () => { s.gapOverlay = s.history.slice(); };
        $('gap-clear-overlay').onclick = () => { s.gapOverlay = null; };
        p.dragMode = 'offset';
        p.prediction = '';

        window.__caveduGapState = {
          get params() { return { kp: p.kp, kd: p.kd, target: p.target, mass: p.mass, dragMode: p.dragMode || 'offset', prediction: p.prediction || '' }; },
          get metrics() { return { ...metrics }; },
          get simTime() { return (s.gapSteps || 0) / 120; },
          get steps() { return s.gapSteps || 0; },
          get perturbCount() { return s.gapPerturbVerified || 0; },
          get perturbMass() { return s.gapLastPerturbMass ?? null; },
          get envDiff() { return Math.abs(s.z - s.z2); },
          get dragA() { return 0.25; },
          get dragB() { return ((s.gapSealedParams?.dragMode || p.dragMode || 'offset') === 'equal') ? 0.25 : 1.0; },
          get settled() { return (s.gapSteps || 0) >= 300; },
          get sealed() { return Boolean(s.gapSealed); },
          buildExport() {
            const sp = s.gapSealedParams || p;
            const dm = sp.dragMode || 'offset';
            const dragB = dm === 'equal' ? 0.25 : 1.0;
            return {
              schema: 'cavedu.gap.v1',
              build: '2026.12.31',
              mode: dm,
              dt: 1 / 120,
              steps: s.gapSteps || 0,
              kp: sp.kp,
              kd: sp.kd,
              target: sp.target,
              dragA: 0.25,
              dragB,
              mass: sp.mass,
              perturbStep: s.gapPerturbStep ?? null,
              zA: Number(s.z.toFixed(4)),
              zB: Number(s.z2.toFixed(4)),
              targetMinusB: Number((sp.target - s.z2).toFixed(4)),
              envDiff: Number(Math.abs(s.z - s.z2).toFixed(4)),
              prediction: sp.prediction || '',
              stopReason: s.gapStopReason || ((s.gapSteps || 0) >= 1440 ? 'finished_12s' : 'in_progress')
            };
          }
        };
      }
      break;
    case 'factory':
      slider('beltSpeed', '輸送帶速度（px/s）', 40, 220, 5, 95);
      slider('defectRate', '來料瑕疵率（%）', 0, 60, 1, 22);
      slider('strict', '檢測門檻嚴格度', 0, 100, 1, 60);
      slider('armSpeed', '手臂速度（px/s）', 180, 800, 10, 430);
      slider('armDelay', '手臂反應延遲（ms）', 0, 1500, 50, 150);
      slider('gripRate', '抓取成功率（%）', 50, 100, 1, 96);
      action('🦆 鴨子混入產線', () => { if (s.fac) s.fac.duckPending = true; });
      p.facView = 'side'; // 'side' | 'top' | 'iso'
      const ctrls = document.querySelector('.stage-toolbar .controls');
      if (ctrls && !$('btn-fac-view')) {
        const viewBtn = document.createElement('button');
        viewBtn.id = 'btn-fac-view';
        viewBtn.className = 'secondary';
        const viewLabel = () => '📷 視角：' + (p.facView === 'side' ? '側面' : p.facView === 'top' ? '俯視 Top-down' : '等角 Iso');
        viewBtn.textContent = viewLabel();
        viewBtn.onclick = () => {
          p.facView = p.facView === 'side' ? 'top' : p.facView === 'top' ? 'iso' : 'side';
          viewBtn.textContent = viewLabel();
        };
        ctrls.append(viewBtn);
        const armBtn = document.createElement('button');
        armBtn.id = 'btn-fac-arm2';
        armBtn.className = 'secondary';
        p.secondArm = false;
        armBtn.textContent = '🦾 加裝第二支手臂：關';
        armBtn.onclick = () => {
          p.secondArm = !p.secondArm;
          armBtn.textContent = '🦾 加裝第二支手臂：' + (p.secondArm ? '開' : '關');
        };
        ctrls.append(armBtn);
      }
      if (!$('fac-advice')) {
        const adv = document.createElement('div');
        adv.id = 'fac-advice';
        adv.className = 'stage-note';
        // Explicit alert contrast (light text on dark amber) in both themes;
        // inherited --muted was dark-on-dark and unreadable.
        adv.style.cssText = 'background:#451a03;color:#fef3c7;border:1px solid #f59e0b;font-weight:600';
        adv.setAttribute('role', 'status');
        $('note').after(adv);
      }
      note('一條產線看懂智慧工廠：工件入料 → AI 相機檢測判 OK／NG → 機械手臂抓走 NG 丟進紅箱 → OK 進出貨箱。帶速太快檢測會漏、手臂會追不上；門檻太嚴會誤殺好工件。找找看最佳平衡點！視角可切換側面／俯視 Top-down（由上往下看產線佈局）／等角。把反應延遲拉高或抓取成功率拉低，手臂會漏抓 NG（紅閃「⚠ 漏檢」流向下游）；下方「漏檢對策」即時給建議，也可加裝第二支手臂分工。');
      break;
  }
}

function makeRobot() {
  return { x: rand(40, 760), y: rand(40, 440), gx: rand(40, 760), gy: rand(40, 440) };
}

// heightM: pseudo wall height for multi-line LiDAR point-cloud coloring
const walls = [
  { x: 190, y: 80, w: 40, h: 300, heightM: 1.2 },
  { x: 380, y: 0, w: 40, h: 210, heightM: 2.0 },
  { x: 570, y: 240, w: 40, h: 240, heightM: 1.6 }
];
const wallHeightAt = (x, y) => {
  const w = walls.find(a => x > a.x && x < a.x + a.w && y > a.y && y < a.y + a.h);
  return w ? w.heightM : 2.4; // room boundary
};

const hit = (x, y, r = 0) =>
  x < r || x > W - r || y < r || y > H - r ||
  walls.some(a => x > a.x - r && x < a.x + a.w + r && y > a.y - r && y < a.y + a.h + r);


// A* path planning on the SLAM occupancy grid (40x24, 20px cells).
// Known occupied cells (map==2) are blocked; unknown cells are assumed
// passable (optimistic planning), so a wall discovered while exploring
// invalidates the remaining path and triggers a replan.
function planAStar(map, sx, sy, gx, gy) {
  const COLS = 40, ROWS = 24, CELL = 20;
  const cellOf = (x, y) => [Math.max(0, Math.min(COLS - 1, Math.floor(x / CELL))),
                            Math.max(0, Math.min(ROWS - 1, Math.floor(y / CELL)))];
  const rawBlocked = (cx, cy) => cx < 0 || cy < 0 || cx >= COLS || cy >= ROWS || map[cy * COLS + cx] === 2;
  // Inflate known occupied cells by one cell so the planned path keeps
  // robot-radius clearance instead of clipping wall corners.
  const nearWall = (cx, cy) => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++)
      if ((dx || dy) && rawBlocked(cx + dx, cy + dy)) return true;
    return false;
  };
  const blocked = (cx, cy) => rawBlocked(cx, cy) || nearWall(cx, cy);
  const nearestFree = (cx, cy) => {
    if (!blocked(cx, cy)) return [cx, cy];
    for (let r = 1; r < 12; r++)
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        if (!blocked(cx + dx, cy + dy)) return [cx + dx, cy + dy];
      }
    return null;
  };
  const start = nearestFree(...cellOf(sx, sy));
  const goal = nearestFree(...cellOf(gx, gy));
  if (!start || !goal) return null;
  const key = (cx, cy) => cy * COLS + cx;
  const open = [{ cx: start[0], cy: start[1], g: 0, f: 0, parent: null }];
  const best = new Map([[key(start[0], start[1]), 0]]);
  const closed = new Set();
  const heur = (cx, cy) => Math.hypot(goal[0] - cx, goal[1] - cy);
  let found = null;
  while (open.length) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (open[i].f < open[bi].f) bi = i;
    const cur = open.splice(bi, 1)[0];
    const ck = key(cur.cx, cur.cy);
    if (closed.has(ck)) continue;
    closed.add(ck);
    if (cur.cx === goal[0] && cur.cy === goal[1]) { found = cur; break; }
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = cur.cx + dx, ny = cur.cy + dy;
      if (blocked(nx, ny)) continue;
      if (dx && dy && (blocked(cur.cx + dx, cur.cy) || blocked(cur.cx, cur.cy + dy))) continue;
      const step = Math.hypot(dx, dy) + (nearWall(nx, ny) ? 0.6 : 0);
      const ng = cur.g + step;
      const nk = key(nx, ny);
      if (best.has(nk) && best.get(nk) <= ng) continue;
      best.set(nk, ng);
      open.push({ cx: nx, cy: ny, g: ng, f: ng + heur(nx, ny), parent: cur });
    }
  }
  if (!found) return null;
  const cells = [];
  for (let n = found; n; n = n.parent) cells.push([n.cx, n.cy]);
  cells.reverse();
  let pts = cells.map(([cx, cy]) => ({ x: cx * CELL + CELL / 2, y: cy * CELL + CELL / 2 }));
  // Exact goal as final point when the clicked cell itself is passable
  if (!blocked(...cellOf(gx, gy))) pts.push({ x: gx, y: gy });
  // Line-of-sight shortcut on the known map (unknown = passable)
  const losClear = (a, b) => {
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    const steps = Math.max(1, Math.ceil(d / 5));
    for (let i = 1; i < steps; i++) {
      const x = a.x + (b.x - a.x) * i / steps, y = a.y + (b.y - a.y) * i / steps;
      const [cx, cy] = cellOf(x, y);
      if (blocked(cx, cy)) return false;
    }
    return true;
  };
  const smooth = [pts[0]];
  let anchor = 0;
  for (let i = 2; i < pts.length; i++) {
    if (!losClear(pts[anchor], pts[i])) { smooth.push(pts[i - 1]); anchor = i - 1; }
  }
  if (pts.length > 1) smooth.push(pts[pts.length - 1]);
  return smooth;
}

function reset() {
  t = 0;
  metrics = {};
  s = {
    sign: 1,
    target: { x: 570, y: 180 },
    x: 80,
    y: 240,
    goal: { x: 80, y: 240 },
    path: [],
    pathI: 0,
    planGoal: null,
    replans: 0,
    noPath: false,
    map: new Uint8Array(40 * 24),
    cloud: new Map(),
    scanPhase: 0,
    lastReturns: 0,
    robots: Array.from({ length: 10 }, makeRobot),
    tasks: 0,
    contacts: 0,
    Q: new Float32Array(100 * 4),
    cell: 0,
    episodes: 0,
    steps: 0,
    reward: 0,
    greedy: false,
    carx: 25,
    cary: 250,
    heading: 0,
    steer: 0,
    vel: 0,
    obstacle: 580,
    z: 0,
    v: 0,
    z2: 0,
    v2: 0,
    gapSteps: 0,
    gapAccum: 0,
    gapStopReason: '',
    gapPerturbCount: 0,
    gapLastPerturbMass: null,
    gapLastPerturbT: null,
    gapPerturbStep: null,
    history: [],
    queue: [0, 0, 0],
    work: [0, 0, 0],
    arr: 0,
    done: 0,
    fail: false,
    rr: 0,
    hDynAnkle: 0,
    hDynAnkleVel: 0,
    hDynHip: 0,
    hDynHipVel: 0,
    hDynArm: 0,
    hDynArmVel: 0,
    hPushTimer: 0,
    hPushForce: 0,
    hPushDir: 1,
    hTrail: []
  };
  running = true;
  $('toggle').textContent = '暫停';
  if (id === 'learn') $('action').textContent = '貪婪策略';
  updateHudState();
}

const blocked = new Set([12, 22, 32, 42, 44, 45, 46, 56, 66, 76]);
const delta = [-10, 1, 10, -1];

function next(cell, a) {
  const n = cell + delta[a];
  return n < 0 || n >= 100 || (a === 1 && cell % 10 === 9) || (a === 3 && cell % 10 === 0) || blocked.has(n) ? cell : n;
}

function best(cell) {
  let a = 0;
  for (let i = 1; i < 4; i++) {
    if (s.Q[cell * 4 + i] > s.Q[cell * 4 + a]) a = i;
  }
  return a;
}

function sceneData(drawBoxes = true) {
  let seed = p.seed | 0;
  const r = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const hue = Math.floor(r() * 360);
  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, `hsl(${hue} 24% 16%)`);
  bg.addColorStop(1, `hsl(${(hue + 25) % 360} 26% 11%)`);
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);

  const boxes = [];
  for (let i = 0; i < p.count; i++) {
    const x = 25 + (i % 5) * 155 + r() * 35;
    const y = 35 + Math.floor(i / 5) * 140 + r() * 28;
    const w = 45 + r() * 65;
    const h = 35 + r() * 65;
    const cls = i % 3;
    g.fillStyle = `hsl(${r() * 360} 68% 62%)`;
    if (cls === 1) {
      g.beginPath();
      g.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      g.fill();
    } else if (cls === 2) {
      g.beginPath();
      g.moveTo(x + w / 2, y);
      g.lineTo(x + w, y + h);
      g.lineTo(x, y + h);
      g.closePath();
      g.fill();
    } else {
      g.fillRect(x, y, w, h);
    }
    boxes.push({ class: ['box', 'ellipse', 'triangle'][cls], bbox: [x, y, w, h] });
  }
  if (drawBoxes) {
    for (const b of boxes) {
      const [bx, by, bw, bh] = b.bbox;
      g.strokeStyle = 'rgba(169, 236, 112, 0.92)';
      g.lineWidth = 1.5;
      g.strokeRect(bx, by, bw, bh);
      roundRect(bx, by - 18, 62, 16, 4, 'rgba(8, 14, 22, 0.82)', 'rgba(169, 236, 112, 0.45)', 1);
      text(bx + 5, by - 6, b.class, '#eef4f8', '11px "JetBrains Mono", ui-monospace, monospace');
    }
  }
  return boxes;
}

const METRIC_LABELS = {
  Robots: '機器人數',
  Steps: '訓練步數',
  Episodes: '回合數',
  Objects: '物件數',
  Seed: '隨機種子',
  Annotations: '標註數'
};

function drawHumanLab(dt) {
  const rad = Math.PI / 180;
  const MASS = 35.0; // Unitree G1-class humanoid mass (kg)
  const WEIGHT = MASS * 9.81; // 343.35 N
  const PX_TO_M = 0.0025; // 1 px = 2.5 mm (96 px foot = 24 cm)

  // Spring-damper sagittal balance dynamics (ankle + hip + arm counterbalance)
  if (dt > 0) {
    const kpA = 26, kdA = 5.0;
    const kpH = 38, kdH = 6.6;
    const kpR = 18, kdR = 3.5;

    s.hDynAnkleVel += (-kpA * s.hDynAnkle - kdA * s.hDynAnkleVel) * dt;
    s.hDynAnkle = clamp(s.hDynAnkle + s.hDynAnkleVel * dt, -0.52, 0.52);

    s.hDynHipVel += (-kpH * s.hDynHip - kdH * s.hDynHipVel) * dt;
    s.hDynHip = clamp(s.hDynHip + s.hDynHipVel * dt, -0.62, 0.62);

    s.hDynArmVel += (-kpR * s.hDynArm - kdR * s.hDynArmVel) * dt;
    s.hDynArm = clamp(s.hDynArm + s.hDynArmVel * dt, -1.05, 1.05);

    if (s.hPushTimer > 0) {
      s.hPushTimer = Math.max(0, s.hPushTimer - dt);
    }
  }

  // Subtle idle servo micro-stabilization
  const idleSway = Math.sin(t * 2.1) * 0.0045;
  const k = p.knee * rad;
  const leanCmd = p.lean * rad;
  const armCmd = p.arm * rad;

  // Foot geometry & support polygon on force plate
  const groundY = 396;
  const ank = { x: 400, y: 378 };
  const heelEdge = 360;
  const toeEdge = 456;
  const heelPadX = 368;
  const toePadX = 448;
  const supCenter = (heelEdge + toeEdge) * 0.5; // 408
  const supHalf = (toeEdge - heelEdge) * 0.5; // 48

  // Sagittal kinematics (shin, thigh, torso, head, arms)
  const L_SHIN = 74;
  const L_THIGH = 76;
  const L_TORSO = 86;
  const L_NECK = 16;
  const L_UARM = 52;
  const L_FARM = 46;

  const dynAnk = s.hDynAnkle + idleSway;
  const shinAngle = k * 0.58 + dynAnk;
  const thighAngle = -k * 0.54 + dynAnk;
  const torsoAngle = leanCmd + dynAnk * 0.78 + s.hDynHip;
  const headAngle = torsoAngle * 0.62 - dynAnk * 0.25;

  const knee = {
    x: ank.x + L_SHIN * Math.sin(shinAngle),
    y: ank.y - L_SHIN * Math.cos(shinAngle)
  };
  const hip = {
    x: knee.x + L_THIGH * Math.sin(thighAngle),
    y: knee.y - L_THIGH * Math.cos(thighAngle)
  };
  const shoulder = {
    x: hip.x + L_TORSO * Math.sin(torsoAngle),
    y: hip.y - L_TORSO * Math.cos(torsoAngle)
  };
  const neck = {
    x: shoulder.x + L_NECK * Math.sin(torsoAngle),
    y: shoulder.y - L_NECK * Math.cos(torsoAngle)
  };
  const head = {
    x: neck.x + 17 * Math.sin(headAngle),
    y: neck.y - 17 * Math.cos(headAngle)
  };

  // Counterbalance arm kinematics (upper arm + elbow + forearm)
  const upperArmAngle = armCmd + s.hDynArm - torsoAngle * 0.22;
  const elbowBend = 0.32 + Math.max(0, armCmd * 0.25) + Math.abs(s.hDynArm) * 0.22;
  const elbow = {
    x: shoulder.x + L_UARM * Math.sin(upperArmAngle),
    y: shoulder.y + L_UARM * Math.cos(upperArmAngle)
  };
  const foreArmAngle = upperArmAngle + elbowBend;
  const wrist = {
    x: elbow.x + L_FARM * Math.sin(foreArmAngle),
    y: elbow.y + L_FARM * Math.cos(foreArmAngle)
  };

  // Far-side arm & leg (slight 3D depth offset + subtle phase)
  const farShiftX = -11;
  const farShiftY = -3;
  const farAnk = { x: ank.x + farShiftX, y: ank.y + farShiftY };
  const farKnee = { x: knee.x + farShiftX + 3, y: knee.y + farShiftY };
  const farHip = { x: hip.x + farShiftX * 0.55, y: hip.y + farShiftY * 0.7 };
  const farShoulder = { x: shoulder.x + farShiftX * 0.65, y: shoulder.y + farShiftY * 0.7 };
  const farUArmA = upperArmAngle - 0.14 - s.hDynArm * 0.35;
  const farElbow = {
    x: farShoulder.x + L_UARM * Math.sin(farUArmA),
    y: farShoulder.y + L_UARM * Math.cos(farUArmA)
  };
  const farWrist = {
    x: farElbow.x + L_FARM * Math.sin(farUArmA + elbowBend + 0.08),
    y: farElbow.y + L_FARM * Math.cos(farUArmA + elbowBend + 0.08)
  };

  // Segment-by-segment mass centroids (sums to 1.00)
  const torsoMid = {
    x: (hip.x + shoulder.x) * 0.5 - 3 * Math.cos(torsoAngle),
    y: (hip.y + shoulder.y) * 0.5 - 3 * Math.sin(torsoAngle)
  };
  const armsMid = {
    x: (shoulder.x * 0.3 + elbow.x * 0.45 + wrist.x * 0.25),
    y: (shoulder.y * 0.3 + elbow.y * 0.45 + wrist.y * 0.25)
  };
  const thighMid = { x: (hip.x + knee.x) * 0.5, y: (hip.y + knee.y) * 0.5 };
  const shinMid = { x: (knee.x + ank.x) * 0.5, y: (knee.y + ank.y) * 0.5 };

  const segments = [
    { name: 'HEAD', w: 0.07, x: head.x, y: head.y },
    { name: 'TORSO', w: 0.43, x: torsoMid.x, y: torsoMid.y },
    { name: 'PELVIS', w: 0.14, x: hip.x, y: hip.y },
    { name: 'ARMS', w: 0.12, x: armsMid.x, y: armsMid.y },
    { name: 'THIGHS', w: 0.14, x: thighMid.x, y: thighMid.y },
    { name: 'SHINS', w: 0.10, x: shinMid.x, y: shinMid.y }
  ];

  let comX = 0;
  let comY = 0;
  for (const seg of segments) {
    comX += seg.x * seg.w;
    comY += seg.y * seg.w;
  }

  // Record CoM sway trail
  if (dt > 0) {
    s.hTrail.push([comX, comY]);
    if (s.hTrail.length > 26) s.hTrail.shift();
  }

  // Balance, stability margin, ankle torque, and Heel/Toe GRF
  const marginPx = supHalf - Math.abs(comX - supCenter);
  const marginCm = marginPx * PX_TO_M * 100;
  const balanced = marginPx >= 0;
  const caution = balanced && marginPx < 13;
  const recovering = balanced && (Math.abs(s.hDynAnkleVel) > 0.08 || Math.abs(s.hDynAnkle) > 0.03 || s.hPushTimer > 0);

  const toeFrac = clamp((comX - heelPadX) / (toePadX - heelPadX), 0, 1);
  const heelFrac = 1 - toeFrac;
  const grfScale = 1 + clamp(s.hDynAnkleVel * 0.06, -0.12, 0.12);
  const fToe = WEIGHT * toeFrac * grfScale;
  const fHeel = WEIGHT * heelFrac * grfScale;

  // Ankle restorative torque (N·m) around ankle pivot x = 400
  const dxMeters = (comX - ank.x) * PX_TO_M;
  const ankleTorque = WEIGHT * dxMeters + s.hDynAnkleVel * 8.5;
  const maxTorque = 55;
  const torqueRatio = clamp(ankleTorque / maxTorque, -1, 1);

  // Subtle foot tip-off lift angle when CoM exits support polygon
  let tipAngle = 0;
  if (comX > toeEdge) tipAngle = clamp((comX - toeEdge) * 0.008, 0, 0.22);
  else if (comX < heelEdge) tipAngle = -clamp((heelEdge - comX) * 0.008, 0, 0.22);

  const accentCol = !balanced ? '#f87171' : caution ? '#f59e0b' : '#38bdf8';
  const statusCol = !balanced ? '#f87171' : caution ? '#f59e0b' : '#a9ec70';

  // --- Helper drawing routines (industrial metallic Unitree G1 / Atlas style) ---
  function drawServoJoint(x, y, r, isFar) {
    const ringCol = isFar ? 'rgba(56, 189, 248, 0.35)' : accentCol;
    g.save();
    // Outer machined bezel
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    const bezel = g.createLinearGradient(x - r, y - r, x + r, y + r);
    bezel.addColorStop(0, isFar ? '#334155' : '#64748b');
    bezel.addColorStop(1, isFar ? '#0f172a' : '#1e293b');
    g.fillStyle = bezel;
    g.fill();
    g.strokeStyle = isFar ? 'rgba(148,184,209,0.22)' : 'rgba(203,213,225,0.55)';
    g.lineWidth = 1.2;
    g.stroke();

    // Inner recessed housing
    dot(x, y, r * 0.72, '#0b121c');

    // Glowing cyan/status servo LED ring
    if (!isFar) {
      g.shadowColor = ringCol;
      g.shadowBlur = 7;
    }
    ring(x, y, r * 0.56, ringCol, isFar ? 1.4 : 2.1);
    g.shadowBlur = 0;

    // Central bolt cap
    dot(x, y, r * 0.25, isFar ? '#334155' : '#94a3b8');
    dot(x - r * 0.07, y - r * 0.07, r * 0.09, 'rgba(255,255,255,0.65)');
    g.restore();
  }

  function drawActuatorLimb(x1, y1, x2, y2, w1, w2, isFar, showPiston) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const ang = Math.atan2(dy, dx);

    g.save();
    g.translate(x1, y1);
    g.rotate(ang);

    // Inner linear actuator / piston rod along posterior edge
    if (showPiston) {
      const pY = -Math.max(w1, w2) * 0.44;
      g.strokeStyle = isFar ? '#334155' : '#64748b';
      g.lineWidth = 3.5;
      g.beginPath();
      g.moveTo(len * 0.14, pY);
      g.lineTo(len * 0.86, pY);
      g.stroke();

      g.strokeStyle = isFar ? '#475569' : '#cbd5e1';
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(len * 0.24, pY);
      g.lineTo(len * 0.78, pY);
      g.stroke();
    }

    // Tapered metallic-charcoal armor shell
    const h1 = w1 * 0.5;
    const h2 = w2 * 0.5;
    g.beginPath();
    g.moveTo(0, -h1 * 0.82);
    g.lineTo(len * 0.14, -h1);
    g.lineTo(len * 0.86, -h2);
    g.lineTo(len, -h2 * 0.78);
    g.lineTo(len, h2 * 0.78);
    g.lineTo(len * 0.86, h2);
    g.lineTo(len * 0.14, h1);
    g.lineTo(0, h1 * 0.82);
    g.closePath();

    const grad = g.createLinearGradient(0, -h1, 0, h1);
    if (isFar) {
      grad.addColorStop(0, '#1e293b');
      grad.addColorStop(0.5, '#131c27');
      grad.addColorStop(1, '#0c121a');
    } else {
      grad.addColorStop(0, '#364759');
      grad.addColorStop(0.45, '#1e2b38');
      grad.addColorStop(1, '#111923');
    }
    g.fillStyle = grad;
    g.fill();
    g.strokeStyle = isFar ? 'rgba(148,184,209,0.2)' : 'rgba(148,197,230,0.45)';
    g.lineWidth = 1.1;
    g.stroke();

    // Sleek cyan telemetry accent stripe on near limb
    if (!isFar) {
      g.strokeStyle = !balanced ? 'rgba(248,113,113,0.75)' : 'rgba(56,189,248,0.72)';
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(len * 0.22, h1 * 0.22);
      g.lineTo(len * 0.78, h2 * 0.22);
      g.stroke();
    }

    g.restore();
  }

  function drawFoot(ax, ay, isFar) {
    const fHeel = isFar ? heelEdge + farShiftX : heelEdge;
    const fToe = isFar ? toeEdge + farShiftX : toeEdge;
    const fGround = isFar ? groundY + farShiftY : groundY;
    const pivotX = tipAngle > 0 ? fToe : tipAngle < 0 ? fHeel : ax;

    g.save();
    g.translate(pivotX, fGround);
    g.rotate(tipAngle);
    g.translate(-pivotX, -fGround);

    // Ankle clevis struts
    g.strokeStyle = isFar ? '#334155' : '#94a3b8';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(ax - 6, ay);
    g.lineTo(ax - 12, fGround - 8);
    g.moveTo(ax + 6, ay);
    g.lineTo(ax + 18, fGround - 8);
    g.stroke();

    // Sculpted aluminum foot chassis
    g.beginPath();
    g.moveTo(fHeel + 3, fGround - 4);
    g.lineTo(fHeel + 6, fGround - 12);
    g.lineTo(ax - 8, fGround - 17);
    g.lineTo(ax + 12, fGround - 17);
    g.lineTo(fToe - 14, fGround - 11);
    g.lineTo(fToe - 2, fGround - 6);
    g.lineTo(fToe, fGround - 3);
    g.lineTo(fHeel, fGround - 3);
    g.closePath();

    const fGrad = g.createLinearGradient(0, fGround - 17, 0, fGround);
    fGrad.addColorStop(0, isFar ? '#263342' : '#475569');
    fGrad.addColorStop(1, isFar ? '#121a24' : '#1e293b');
    g.fillStyle = fGrad;
    g.fill();
    g.strokeStyle = isFar ? 'rgba(148,184,209,0.22)' : 'rgba(203,213,225,0.5)';
    g.lineWidth = 1.1;
    g.stroke();

    // Rubberized Heel & Toe Contact Pads
    const heelGlow = !isFar ? `rgba(56, 189, 248, ${(0.25 + heelFrac * 0.75).toFixed(2)})` : '#0f172a';
    const toeGlow = !isFar ? `rgba(169, 236, 112, ${(0.25 + toeFrac * 0.75).toFixed(2)})` : '#0f172a';
    roundRect(fHeel, fGround - 4, 24, 4.5, 2, '#0b1118', heelGlow, 1.2);
    roundRect(fToe - 26, fGround - 4, 26, 4.5, 2, '#0b1118', toeGlow, 1.2);

    g.restore();
  }

  function drawArm(sh, el, wr, isFar) {
    drawActuatorLimb(sh.x, sh.y, el.x, el.y, 15, 11, isFar, false);
    drawActuatorLimb(el.x, el.y, wr.x, wr.y, 11, 8, isFar, true);
    drawServoJoint(el.x, el.y, 6.2, isFar);

    // Articulated 2-finger mechanical gripper at wrist
    const ang = Math.atan2(wr.y - el.y, wr.x - el.x);
    g.save();
    g.translate(wr.x, wr.y);
    g.rotate(ang);
    roundRect(-3, -4.5, 9, 9, 2.5, isFar ? '#1e293b' : '#334155', isFar ? 'rgba(148,184,209,0.25)' : 'rgba(203,213,225,0.55)', 1);
    g.strokeStyle = isFar ? '#475569' : '#94a3b8';
    g.lineWidth = 2.2;
    g.beginPath();
    g.moveTo(6, -3);
    g.lineTo(13, -5);
    g.lineTo(16, -2);
    g.moveTo(6, 3);
    g.lineTo(13, 5);
    g.lineTo(16, 2);
    g.stroke();
    g.restore();
  }

  function drawTorsoAndBackpack() {
    const ang = torsoAngle;
    g.save();
    g.translate(hip.x, hip.y);
    g.rotate(ang);

    // 1. Backpack Battery Module (rear of torso, negative X)
    roundRect(-30, -80, 21, 56, 5, '#131c27', 'rgba(148,184,209,0.38)', 1.2);
    // Cooling louver vents
    for (let i = 0; i < 3; i++) {
      roundRect(-27, -72 + i * 7, 13, 3, 1.5, '#090e14');
    }
    // Glowing battery telemetry bars
    for (let i = 0; i < 4; i++) {
      roundRect(-26, -44 + i * 4.5, 11, 2.4, 1, i === 0 ? '#38bdf8' : '#a9ec70');
    }

    // 2. Spine / Waist Actuator Core
    roundRect(-10, -24, 22, 24, 5, '#1a2533', 'rgba(148,184,209,0.35)', 1.1);
    line(-9, -12, 11, -12, '#64748b', 2.2);

    // 3. Sculpted Armored Chest (Unitree G1 / Atlas profile)
    g.beginPath();
    g.moveTo(-13, -22);
    g.lineTo(-15, -82);
    g.lineTo(-4, -92);
    g.lineTo(16, -88);
    g.lineTo(23, -64);
    g.lineTo(18, -32);
    g.lineTo(11, -20);
    g.closePath();

    const chestGrad = g.createLinearGradient(-16, -90, 24, -22);
    chestGrad.addColorStop(0, '#3b4d61');
    chestGrad.addColorStop(0.5, '#1e2b38');
    chestGrad.addColorStop(1, '#101822');
    g.fillStyle = chestGrad;
    g.fill();
    g.strokeStyle = 'rgba(186,214,235,0.52)';
    g.lineWidth = 1.3;
    g.stroke();

    // Chest armor seam & glowing front light strip
    g.strokeStyle = 'rgba(148,184,209,0.28)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(-6, -80);
    g.lineTo(14, -74);
    g.lineTo(16, -42);
    g.stroke();

    g.save();
    g.shadowColor = accentCol;
    g.shadowBlur = 9;
    line(17, -74, 20, -56, accentCol, 3);
    g.restore();

    // Neck dual-strut collar
    g.strokeStyle = '#64748b';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(-3, -90);
    g.lineTo(-2, -104);
    g.moveTo(5, -90);
    g.lineTo(6, -104);
    g.stroke();

    g.restore();
  }

  function drawHead() {
    g.save();
    g.translate(neck.x, neck.y);
    g.rotate(headAngle);

    // Angular robotic helmet silhouette facing right
    g.beginPath();
    g.moveTo(-14, -4);
    g.lineTo(-16, -22);
    g.lineTo(-7, -32);
    g.lineTo(11, -31);
    g.lineTo(20, -21);
    g.lineTo(18, -7);
    g.lineTo(8, -2);
    g.closePath();

    const hGrad = g.createLinearGradient(-16, -32, 20, -2);
    hGrad.addColorStop(0, '#475569');
    hGrad.addColorStop(0.5, '#1f2d3d');
    hGrad.addColorStop(1, '#0f1722');
    g.fillStyle = hGrad;
    g.fill();
    g.strokeStyle = 'rgba(186,214,235,0.55)';
    g.lineWidth = 1.25;
    g.stroke();

    // Curved dark-glass optical visor
    g.beginPath();
    g.moveTo(4, -26);
    g.lineTo(18, -22);
    g.lineTo(17, -11);
    g.lineTo(5, -11);
    g.closePath();
    g.fillStyle = '#060c14';
    g.fill();

    // Glowing cyan LiDAR/camera visor slit
    g.save();
    g.shadowColor = accentCol;
    g.shadowBlur = 8;
    line(7, -18, 17, -17, accentCol, 2.4);
    g.restore();

    // Side IMU pod with pulsing status LED
    roundRect(-10, -20, 10, 9, 2.5, '#0f172a', 'rgba(148,184,209,0.45)', 1);
    const imuPulse = 0.55 + 0.45 * Math.sin(t * 6);
    dot(-5, -15.5, 2.2, `rgba(245, 158, 11, ${imuPulse.toFixed(2)})`);

    g.restore();
  }

  // =========================================================================
  // 1. FORCE PLATE & FOOT SUPPORT POLYGON
  // =========================================================================
  // Studio floor line
  line(36, groundY, W - 36, groundY, 'rgba(148, 184, 209, 0.25)', 1.5);

  // Machined Force Plate Deck
  roundRect(272, groundY, 272, 18, 4, '#111c28', 'rgba(148, 184, 209, 0.32)', 1.2);
  for (let gx = 296; gx <= 520; gx += 16) {
    const major = (gx - 408) % 32 === 0;
    line(gx, groundY + 1, gx, groundY + (major ? 7 : 4), 'rgba(148, 184, 209, 0.28)', 1);
  }
  text(282, groundY + 13, 'FORCE PLATE', '#64748b', '600 9px "JetBrains Mono", monospace');

  // Active Foot Support Polygon Bar
  g.save();
  g.shadowColor = statusCol;
  g.shadowBlur = balanced ? 8 : 14;
  roundRect(heelEdge, groundY - 2, toeEdge - heelEdge, 6, 3, statusCol);
  g.restore();

  // Support boundary vertical dashed guides
  g.save();
  g.setLineDash([3, 4]);
  line(heelEdge, groundY - 26, heelEdge, groundY + 20, 'rgba(148, 184, 209, 0.35)', 1);
  line(toeEdge, groundY - 26, toeEdge, groundY + 20, 'rgba(148, 184, 209, 0.35)', 1);
  g.restore();

  // =========================================================================
  // 2. ARTICULATED MECHANICAL HUMANOID (Back-to-Front Depth Order)
  // =========================================================================
  // Far-side arm & leg (darker shading for 3D industrial depth)
  drawArm(farShoulder, farElbow, farWrist, true);
  drawFoot(farAnk.x, farAnk.y, true);
  drawActuatorLimb(farAnk.x, farAnk.y, farKnee.x, farKnee.y, 17, 19, true, true);
  drawActuatorLimb(farKnee.x, farKnee.y, farHip.x, farHip.y, 19, 24, true, true);
  drawServoJoint(farAnk.x, farAnk.y, 7.5, true);
  drawServoJoint(farKnee.x, farKnee.y, 8.5, true);

  // Torso, Backpack Battery, and Sculpted Head
  drawTorsoAndBackpack();
  drawHead();
  text(42, 42, 'UNITREE G1 / H2 CLASS · 35 KG', '#7dd3fc', '700 11px "JetBrains Mono", monospace', 'left');

  // Near-side leg (bright metallic-charcoal + cyan accents)
  drawFoot(ank.x, ank.y, false);
  drawActuatorLimb(ank.x, ank.y, knee.x, knee.y, 18, 21, false, true);
  drawActuatorLimb(knee.x, knee.y, hip.x, hip.y, 21, 26, false, true);
  drawServoJoint(ank.x, ank.y, 8.2, false);
  drawServoJoint(knee.x, knee.y, 9.5, false);
  drawServoJoint(hip.x, hip.y, 10.5, false);

  // Near-side shoulder pauldron & counterbalance arm
  drawArm(shoulder, elbow, wrist, false);
  drawServoJoint(shoulder.x, shoulder.y, 8.5, false);

  // =========================================================================
  // 3. HEEL vs TOE GROUND REACTION FORCE (GRF) ARROWS
  // =========================================================================
  function drawGrfArrow(xPos, padX, forceN, label, col) {
    const h = clamp((forceN / WEIGHT) * 86, 4, 96);
    const baseY = groundY - 2;
    const tipY = baseY - h;

    // Leader tick from contact pad to force vector
    g.save();
    g.setLineDash([2, 3]);
    line(padX, baseY - 2, xPos, baseY - 2, 'rgba(148,184,209,0.4)', 1);
    g.restore();

    if (forceN > 4) {
      g.save();
      g.shadowColor = col;
      g.shadowBlur = 7;
      line(xPos, baseY, xPos, tipY + 6, col, 3.2);
      g.beginPath();
      g.moveTo(xPos, tipY);
      g.lineTo(xPos - 6, tipY + 10);
      g.lineTo(xPos + 6, tipY + 10);
      g.closePath();
      g.fillStyle = col;
      g.fill();
      g.restore();
    }
    text(xPos, tipY - 16, label, col, '600 10px "JetBrains Mono", monospace', 'center');
    text(xPos, tipY - 4, `${forceN.toFixed(0)} N`, '#eef4f8', '600 11px "JetBrains Mono", monospace', 'center');
  }

  drawGrfArrow(330, heelPadX, fHeel, 'GRF HEEL', '#38bdf8');
  drawGrfArrow(486, toePadX, fToe, 'GRF TOE', '#a9ec70');

  // =========================================================================
  // 4. SEGMENT MASS CENTROIDS & WHOLE-BODY CoM PLUMB LINE
  // =========================================================================
  // Subtle CoM sway trail
  if (s.hTrail.length > 2) {
    g.beginPath();
    s.hTrail.forEach(([tx, ty], idx) => (idx ? g.lineTo(tx, ty) : g.moveTo(tx, ty)));
    g.strokeStyle = 'rgba(245, 158, 11, 0.32)';
    g.lineWidth = 1.6;
    g.stroke();
  }

  // Segment mass centroids (amber dots)
  for (const seg of segments) {
    dot(seg.x, seg.y, 4.2, 'rgba(245, 158, 11, 0.92)');
    ring(seg.x, seg.y, 6.2, 'rgba(245, 158, 11, 0.38)', 1);
  }

  // Vertical CoM plumb line to foot support polygon
  const comCol = balanced ? '#f59e0b' : '#f87171';
  g.save();
  g.setLineDash([5, 4]);
  line(comX, comY + 12, comX, groundY, comCol, 2);
  g.restore();

  // Plumb projection marker on force plate
  g.save();
  g.shadowColor = comCol;
  g.shadowBlur = 8;
  g.beginPath();
  g.moveTo(comX, groundY - 1);
  g.lineTo(comX - 5.5, groundY - 9);
  g.lineTo(comX + 5.5, groundY - 9);
  g.closePath();
  g.fillStyle = comCol;
  g.fill();
  g.restore();

  // Aerospace-style Whole-Body CoM Crosshair
  g.save();
  g.shadowColor = comCol;
  g.shadowBlur = 12;
  dot(comX, comY, 9.5, '#0b121c');
  ring(comX, comY, 9.5, comCol, 2.2);
  // Two opposing filled quadrants
  g.fillStyle = comCol;
  g.beginPath();
  g.moveTo(comX, comY);
  g.arc(comX, comY, 8.5, 0, Math.PI * 0.5);
  g.closePath();
  g.fill();
  g.beginPath();
  g.moveTo(comX, comY);
  g.arc(comX, comY, 8.5, Math.PI, Math.PI * 1.5);
  g.closePath();
  g.fill();
  g.shadowBlur = 0;
  line(comX - 15, comY, comX + 15, comY, comCol, 1.3);
  line(comX, comY - 15, comX, comY + 15, comCol, 1.3);
  g.restore();

  // CoM floating callout tag
  roundRect(comX + 14, comY - 11, 56, 18, 4, 'rgba(8, 14, 22, 0.84)', comCol, 1);
  text(comX + 42, comY + 2, 'CoM', comCol, '700 10.5px "JetBrains Mono", monospace', 'center');

  // =========================================================================
  // 5. ACTIVE PUSH DISTURBANCE FORCE ARROW
  // =========================================================================
  if (s.hPushTimer > 0) {
    const alpha = clamp(s.hPushTimer / 0.55, 0, 1);
    const dir = s.hPushForce >= 0 ? 1 : -1;
    const impactX = shoulder.x - dir * 24;
    const impactY = shoulder.y + 24;
    const arrowLen = 48 + Math.abs(s.hPushForce) * 0.28;
    const startX = impactX - dir * arrowLen;

    g.save();
    g.globalAlpha = alpha;
    g.shadowColor = '#fb7185';
    g.shadowBlur = 12;

    // Expanding impact ring
    ring(impactX, impactY, 8 + (1 - alpha) * 22, '#fb7185', 2);

    // Bold horizontal impulse arrow
    line(startX, impactY, impactX - dir * 10, impactY, '#fb7185', 4.5);
    g.beginPath();
    g.moveTo(impactX, impactY);
    g.lineTo(impactX - dir * 14, impactY - 8);
    g.lineTo(impactX - dir * 14, impactY + 8);
    g.closePath();
    g.fillStyle = '#fb7185';
    g.fill();
    g.shadowBlur = 0;

    // Force readout badge
    const badgeX = dir > 0 ? startX - 6 : impactX + 10;
    roundRect(badgeX, impactY - 30, 86, 20, 5, 'rgba(28, 10, 18, 0.9)', '#fb7185', 1.2);
    text(badgeX + 43, impactY - 16, `F_ext ${Math.abs(s.hPushForce).toFixed(0)} N`, '#fecdd3', '700 10.5px "JetBrains Mono", monospace', 'center');
    g.restore();
  }

  // =========================================================================
  // 6. STUDIO HUD PANELS & BOTTOM GAUGE BAR
  // =========================================================================
  // Top-center balance status badge (clear of HTML top-left/top-right HUD pills)
  const badgeText = !balanced
    ? '⚠ TIP-OVER WARNING · 超出支撐面'
    : recovering
      ? '⚡ ACTIVE RECOVERY · 主動平衡回正'
      : caution
        ? '▲ MARGIN CAUTION · 接近支撐邊緣'
        : '● BALANCED · 穩定站立';
  const badgeBg = !balanced ? 'rgba(127, 29, 29, 0.85)' : caution ? 'rgba(120, 53, 15, 0.8)' : 'rgba(10, 22, 34, 0.82)';
  roundRect(265, 14, 270, 24, 12, badgeBg, statusCol, 1.2);
  text(400, 30, badgeText, statusCol, '600 11px "Noto Sans TC", sans-serif', 'center');

  // Left Telemetry Card: Segment Mass Legend
  roundRect(18, 60, 168, 126, 8, 'rgba(9, 16, 25, 0.78)', 'rgba(148, 184, 209, 0.22)', 1);
  text(28, 78, 'BIOMECHANICS · 35 kg', '#94a3b8', '700 10px "JetBrains Mono", monospace');
  const legendRows = [
    ['Torso + Batt', '43% · 15.1 kg'],
    ['Pelvis / Hip', '14% ·  4.9 kg'],
    ['Thighs (×2)', '14% ·  4.9 kg'],
    ['Arms (×2)', '12% ·  4.2 kg'],
    ['Shins + Feet', '10% ·  3.5 kg'],
    ['Head + IMU', ' 7% ·  2.5 kg']
  ];
  legendRows.forEach(([lbl, val], idx) => {
    const ry = 95 + idx * 15;
    dot(31, ry - 3.5, 2.8, '#f59e0b');
    text(39, ry, lbl, '#cbd5e1', '10px "JetBrains Mono", monospace');
    text(177, ry, val, '#94a3b8', '10px "JetBrains Mono", monospace', 'right');
  });

  // Right Telemetry Card: Live Balance Dynamics
  roundRect(W - 186, 60, 168, 108, 8, 'rgba(9, 16, 25, 0.78)', 'rgba(148, 184, 209, 0.22)', 1);
  text(W - 176, 78, 'LIVE TELEMETRY', '#94a3b8', '700 10px "JetBrains Mono", monospace');
  const imuPitchDeg = (torsoAngle * 180 / Math.PI).toFixed(1);
  const comOffsetVal = (comX - supCenter) * PX_TO_M * 100;
  const comOffsetStr = `${comOffsetVal >= 0 ? '+' : ''}${comOffsetVal.toFixed(1)} cm`;
  const telRows = [
    ['IMU Pitch', `${imuPitchDeg}°`, '#38bdf8'],
    ['CoM Offset', comOffsetStr, comCol],
    ['Ankle τ', `${ankleTorque >= 0 ? '+' : ''}${ankleTorque.toFixed(1)} N·m`, Math.abs(torqueRatio) > 0.78 ? '#f87171' : '#a9ec70'],
    ['Heel / Toe', `${(heelFrac * 100).toFixed(0)}% / ${(toeFrac * 100).toFixed(0)}%`, '#cbd5e1']
  ];
  telRows.forEach(([lbl, val, col], idx) => {
    const ry = 98 + idx * 17;
    text(W - 176, ry, lbl, '#94a3b8', '10.5px "JetBrains Mono", monospace');
    text(W - 27, ry, val, col, '700 10.5px "JetBrains Mono", monospace', 'right');
  });

  // Bottom Dual Gauge Bar (y = 424..468)
  roundRect(18, 424, W - 36, 44, 8, 'rgba(9, 16, 25, 0.88)', 'rgba(148, 184, 209, 0.24)', 1);

  // Gauge 1 (Left): Stability Margin & CoM Support Bar
  const g1x = 32, g1w = 344, g1y = 447;
  text(g1x, 439, 'STABILITY MARGIN / SUPPORT POLYGON', '#94a3b8', '600 9.5px "JetBrains Mono", monospace');
  text(g1x + g1w, 439, `${marginCm >= 0 ? '+' : ''}${marginCm.toFixed(1)} cm`, statusCol, '700 10px "JetBrains Mono", monospace', 'right');

  // Track zones: red tip-over flanks, amber caution shoulders, green safe core
  roundRect(g1x, g1y, g1w, 10, 5, 'rgba(248, 113, 113, 0.28)');
  roundRect(g1x + g1w * 0.18, g1y, g1w * 0.64, 10, 3, 'rgba(245, 158, 11, 0.28)');
  roundRect(g1x + g1w * 0.28, g1y, g1w * 0.44, 10, 3, 'rgba(169, 236, 112, 0.28)');
  line(g1x + g1w * 0.5, g1y - 2, g1x + g1w * 0.5, g1y + 12, 'rgba(238,244,248,0.45)', 1.2);

  // Live CoM needle on support bar (normalized: ±supHalf maps to ±32% of bar width)
  const normCom = clamp((comX - supCenter) / supHalf, -1.55, 1.55);
  const needleX = g1x + g1w * (0.5 + normCom * 0.32);
  roundRect(needleX - 3, g1y - 3, 6, 16, 2, comCol, '#eef4f8', 1);

  // Gauge 2 (Right): Ankle Torque Gauge
  const g2x = 424, g2w = 344, g2y = 447;
  const torqCol = Math.abs(torqueRatio) > 0.8 ? '#f87171' : Math.abs(torqueRatio) > 0.55 ? '#f59e0b' : '#38bdf8';
  text(g2x, 439, 'ANKLE TORQUE τ (±55 N·m)', '#94a3b8', '600 9.5px "JetBrains Mono", monospace');
  text(g2x + g2w, 439, `${ankleTorque >= 0 ? '+' : ''}${ankleTorque.toFixed(1)} N·m`, torqCol, '700 10px "JetBrains Mono", monospace', 'right');

  roundRect(g2x, g2y, g2w, 10, 5, 'rgba(255, 255, 255, 0.08)');
  const mid2 = g2x + g2w * 0.5;
  const barLen = torqueRatio * (g2w * 0.48);
  if (Math.abs(barLen) > 1) {
    roundRect(barLen >= 0 ? mid2 : mid2 + barLen, g2y + 1, Math.abs(barLen), 8, 3, torqCol);
  }
  line(mid2, g2y - 2, mid2, g2y + 12, 'rgba(238,244,248,0.45)', 1.2);

  // Update side-panel metrics for lab.html & tests/smoke.py
  metrics = {
    '重心偏移': comOffsetStr,
    '支撐裕度': `${marginCm >= 0 ? '+' : ''}${marginCm.toFixed(1)} cm`,
    '踝關節力矩': `${ankleTorque >= 0 ? '+' : ''}${ankleTorque.toFixed(1)} N·m`,
    '足底反力': `${fHeel.toFixed(0)} / ${fToe.toFixed(0)} N`,
    '平衡狀態': !balanced ? '傾倒警告' : recovering ? '主動回正' : '穩定平衡'
  };
}


// ===== AI 智慧工廠：輸送帶 + 視覺檢測 + 手臂剔除 NG =====
function factoryInit() {
  const mk = (x) => ({ x, defect: Math.random() * 100 < (p.defectRate ?? 22), verdict: null, hue: [205, 168, 28, 265][Math.floor(Math.random() * 4)], duck: false, missed: false });
  return {
    parts: [mk(50), mk(168), mk(286)],
    falling: [], particles: [], beltDist: 0, duckPending: false,
    arm: { gx: 470, gy: 168, state: 'idle', target: null, carry: null },
    okPacked: 0, ngRejected: 0, falseRejected: 0, escaped: 0, inspected: 0, ducks: 0,
    packedAt: [], flash: 0, alarm: 0, crateBounce: 0, quack: 0
  };
}


// Live countermeasure advice: reacts to current parameters + observed misses.
function factoryAdvice(F) {
  const el = $('fac-advice');
  if (!el) return;
  if (!el.style.background) el.style.cssText = 'background:#451a03;color:#fef3c7;border:1px solid #f59e0b;font-weight:600';
  const speed = p.beltSpeed ?? 95, defect = p.defectRate ?? 22, strict = p.strict ?? 60;
  const armSpeed = p.armSpeed ?? 430, delay = p.armDelay ?? 150, grip = p.gripRate ?? 96;
  const items = [];
  if (speed > 150) items.push(`⚠ 輸送帶太快（${speed} px/s）：檢測與手臂都追不上，建議降到 80–130 px/s`);
  if (armSpeed < 320) items.push(`⚠ 手臂太慢（${armSpeed} px/s）：建議提高到 400–600 px/s，或加裝第二支手臂分工`);
  if (delay > 600) items.push(`⚠ 反應延遲太高（${delay} ms）：NG 會滑出抓取區，建議 ≤300 ms`);
  if (grip < 92) items.push(`⚠ 抓取成功率偏低（${grip}%）：夾爪打滑漏抓，建議 ≥95%（保養夾爪／加大夾持力）`);
  if (defect > 35) items.push(`⚠ 來料瑕疵率太高（${defect}%）：單手臂排隊溢出，建議源頭改善到 ≤25%，或加裝第二支手臂`);
  if (strict > 85) items.push(`⚠ 檢測門檻太嚴（${strict}）：誤殺好工件增加，建議 50–75`);
  if (strict < 35) items.push(`⚠ 檢測門檻太鬆（${strict}）：NG 被判 OK 漏檢，建議 50–75`);
  const missed = F.missedNg || 0;
  if (missed > 0 && !p.secondArm) items.push(`🔴 已漏檢 ${missed} 件：試試「加裝第二支手臂」或降低帶速，漏檢應明顯下降`);
  if (p.secondArm) items.push(`✅ 第二支手臂已上線分工抓 NG（目前漏檢 ${missed} 件）`);
  const html = '<b>漏檢對策（即時）</b><br>' + (items.length ? items.join('<br>') : '✅ 參數在建議範圍內：帶速 80–130、手臂 400–600、延遲 ≤300ms、抓取 ≥95%、瑕疵率 ≤25%');
  if (el.dataset.html !== html) { el.dataset.html = html; el.innerHTML = html; }
}

function factoryMetrics(F) {
  const rate = t < 20 ? F.okPacked / Math.max(1, t) * 60 : F.packedAt.length * 3;
  const shipped = F.okPacked + F.escaped;
  const ngTotal = F.ngRejected + F.escaped;
  metrics = {
    'OK 產量（件/分鐘）': rate.toFixed(1),
    'OK 入箱': F.okPacked,
    'NG 剔除': F.ngRejected,
    '手臂漏抓（漏檢）': F.missedNg || 0,
    '漏檢逃逸': F.escaped,
    '誤判好工件': F.falseRejected,
    '出貨良率': shipped ? (F.okPacked / shipped * 100).toFixed(1) + '%' : '—',
    'NG 攔截率': ngTotal ? (F.ngRejected / ngTotal * 100).toFixed(0) + '%' : '—'
  };
}

// Top-down (and oblique-iso) floor-plan view of the same factory state.
function drawFactoryTop(F, iso) {
  const BELT_Y = 308, CAM_X = 320, PART_W = 46, PART_H = 38;
  const P = (x, y, h = 0) => iso ? [x - h * 0.32, y - h * 0.85] : [x, y];
  const box = (x, y, w, d, h, fill, stroke) => {
    if (iso && h > 0) {
      const [tx, ty] = P(x, y, h);
      g.fillStyle = 'rgba(10,18,28,0.55)';
      g.beginPath(); g.moveTo(x, y + d); g.lineTo(x + w, y + d); g.lineTo(tx + w, ty + d); g.lineTo(tx, ty + d); g.closePath(); g.fill();
      g.fillStyle = 'rgba(10,18,28,0.35)';
      g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + d); g.lineTo(tx, ty + d); g.lineTo(tx, ty); g.closePath(); g.fill();
      roundRect(tx, ty, w, d, 5, fill, stroke, 1.2);
      return [tx, ty];
    }
    roundRect(x, y, w, d, 5, fill, stroke, 1.2);
    return [x, y];
  };
  // header steps
  const steps = ['① 入料', '② AI 視覺檢測', '③ 手臂剔除 NG', '④ OK 入箱'];
  steps.forEach((label, i) => {
    const x = 46 + i * 196;
    roundRect(x, 18, 168, 32, 16, i === 1 ? 'rgba(56,189,248,0.16)' : 'rgba(169,236,112,0.10)', i === 1 ? 'rgba(56,189,248,0.55)' : 'rgba(169,236,112,0.4)', 1.2);
    text(x + 84, 39, label, '#eef4f8', '600 14px "Noto Sans TC", sans-serif', 'center');
    if (i < 3) text(x + 182, 39, '→', '#93a7b8', '16px sans-serif', 'center');
  });
  text(400, 70, iso ? '等角視角 Iso — 工廠佈局' : '俯視 Top-down — 由上往下看工廠佈局', '#93a7b8', '600 12px "Noto Sans TC", sans-serif', 'center');
  // floor
  roundRect(24, 82, 752, 356, 12, 'rgba(18,30,44,0.85)', 'rgba(148,184,209,0.3)', 1.2);
  for (let x = 64; x < 776; x += 40) line(x, 82, x, 438, 'rgba(148,184,209,0.07)', 1);
  for (let y = 122; y < 438; y += 40) line(24, y, 776, y, 'rgba(148,184,209,0.07)', 1);
  // zones
  [['入料區', 120], ['檢測區', 320], ['剔除區', 545], ['出貨區', 716]].forEach(([z, x]) =>
    text(x, 104, z, 'rgba(147,167,184,0.8)', '600 12px "Noto Sans TC", sans-serif', 'center'));
  // belt (top view: band with rollers + direction chevrons)
  box(28, 218, 700, 64, 14, '#16232f', 'rgba(148,184,209,0.45)');
  const beltTopY = iso ? 218 - 14 * 0.85 : 218;
  for (let x = 44 - (F.beltDist % 36); x < 724; x += 36) line(x, beltTopY + 4, x, beltTopY + 60, 'rgba(148,184,209,0.25)', 3);
  for (let x = 90 - (F.beltDist % 120); x < 720; x += 120) text(x, beltTopY + 38, '›', 'rgba(169,236,112,0.55)', '700 22px sans-serif', 'center');
  line(28, beltTopY, 728, beltTopY, 'rgba(148,184,209,0.5)', 2);
  line(28, beltTopY + 64, 728, beltTopY + 64, 'rgba(148,184,209,0.5)', 2);
  // camera gantry footprint + FOV
  g.fillStyle = F.flash > 0 ? `rgba(56,189,248,${0.10 + 0.18 * F.flash})` : 'rgba(56,189,248,0.10)';
  g.fillRect(CAM_X - 58, beltTopY, 116, 64);
  const sweep = CAM_X - 52 + ((t * 90) % 104);
  line(sweep, beltTopY + 2, sweep, beltTopY + 62, 'rgba(56,189,248,0.5)', 2);
  box(CAM_X - 72, 196, 144, 18, 46, '#1d3145', '#38bdf8');
  const [camTx, camTy] = P(CAM_X, 205, 46);
  dot(camTx, camTy, 8, '#38bdf8'); dot(camTx, camTy, 3.5, '#e0f2fe');
  text(camTx, camTy - 14, '📷 AI CAMERA', '#7dd3fc', '700 12px "JetBrains Mono", monospace', 'center');
  const alarmCol = F.alarm > 0.9 ? '#f87171' : F.alarm > 0 ? '#fbbf24' : '#a9ec70';
  dot(CAM_X + 92, 205, 9, alarmCol); ring(CAM_X + 92, 205, 13, alarmCol, 1.5);
  // parts (top view)
  const drawPartTop = (q, cx, cy, rot = 0) => {
    g.save(); g.translate(cx, cy); g.rotate(rot);
    if (q.duck) {
      g.fillStyle = '#fde047'; g.beginPath(); g.ellipse(0, 0, 21, 15, 0, 0, Math.PI * 2); g.fill();
      dot(14, -4, 9, '#fde047'); dot(17, -6, 2, '#111827');
      g.fillStyle = '#fb923c'; g.beginPath(); g.moveTo(21, -4); g.lineTo(31, 0); g.lineTo(21, 3); g.closePath(); g.fill();
    } else {
      const [bx, by] = iso ? [-PART_W / 2 - 6, -20 - 15] : [-PART_W / 2, -20];
      if (iso) { g.fillStyle = 'rgba(10,18,28,0.5)'; g.fillRect(-PART_W / 2, 6, PART_W, 14); }
      roundRect(bx, by, PART_W, 40, 6, `hsl(${q.hue} 55% 46%)`, 'rgba(238,244,248,0.55)', 1.2);
      rect(bx + 5, by + 14, PART_W - 10, 12, 'rgba(255,255,255,0.85)');
      text(bx + PART_W / 2, by + 23.5, 'CAVEDU', '#334155', '700 8px "JetBrains Mono", monospace', 'center');
      if (q.defect) {
        g.strokeStyle = '#1f2937'; g.lineWidth = 2.4; g.beginPath();
        g.moveTo(bx + 8, by); g.lineTo(bx + 16, by + 14); g.lineTo(bx + 10, by + 26); g.lineTo(bx + 18, by + 40); g.stroke();
      }
    }
    g.restore();
    if (q.missed && q.verdict === 'NG') {
      const pulse = 0.55 + 0.45 * Math.sin(t * 10);
      g.strokeStyle = `rgba(248,113,113,${pulse})`; g.lineWidth = 3;
      g.strokeRect(cx - PART_W / 2 - 7, cy - 27, PART_W + 14, 54);
      roundRect(cx - 30, cy - 52, 60, 19, 5, '#f87171');
      text(cx, cy - 38, '⚠ 漏檢', '#0b1220', '800 12px "Noto Sans TC", sans-serif', 'center');
    } else if (q.verdict && !rot) {
      const col = q.verdict === 'OK' ? '#a9ec70' : q.verdict === 'NG' ? '#f87171' : '#c084fc';
      g.strokeStyle = col; g.lineWidth = 2; g.setLineDash([5, 4]);
      g.strokeRect(cx - PART_W / 2 - 5, cy - 25, PART_W + 10, 50); g.setLineDash([]);
      roundRect(cx - 17, cy - 50, 34, 18, 5, col);
      text(cx, cy - 37, q.verdict === 'DUCK' ? '???' : q.verdict, '#0b1220', '800 11px "JetBrains Mono", monospace', 'center');
    }
  };
  for (const q of F.parts) drawPartTop(q, q.x, beltTopY + 32);
  for (const q of F.falling) drawPartTop(q, q.x, 250 + (q.y - BELT_Y) * 0.55, q.rot);
  for (const q of F.particles) dot(q.x, 240 + (q.y - 200) * 0.4, 3, 'rgba(253,224,71,0.9)');
  if (F.quack > 0) text(600, 130, '呱！！廠長鴨巡廠完畢 🦆', '#fde047', '800 17px "Noto Sans TC", sans-serif', 'center');
  // robot arm(s): base behind belt, gripper projected onto floor plan
  const drawArmTop = (A, baseX, label) => {
    const baseY = 152;
    const [bx2, by2] = P(baseX, baseY, iso ? 56 : 0);
    if (iso) line(baseX, baseY, bx2, by2, '#33506b', 20);
    dot(baseX, baseY, 30, 'rgba(43,66,86,0.9)'); ring(baseX, baseY, 30, 'rgba(245,158,11,0.6)', 2);
    dot(bx2, by2, 17, '#92400e'); dot(bx2, by2, 10, '#f59e0b');
    const lift = clamp(BELT_Y - PART_H - A.gy, 0, 170);
    const gx = A.gx, gy = beltTopY + 32 - lift * 0.42;
    const [px, py] = P(gx, gy, iso ? 30 + lift * 0.35 : 0);
    const mx = (bx2 + px) / 2, my = Math.min(by2, py) - 34;
    line(bx2, by2, mx, my, '#f59e0b', 15); line(mx, my, px, py, '#fbbf24', 11);
    dot(mx, my, 10, '#92400e'); dot(mx, my, 5.5, '#fde68a');
    const grip = A.carry ? 7 : 13;
    line(px, py, px - grip, py + 16, '#e5e7eb', 4); line(px, py, px + grip, py + 16, '#e5e7eb', 4);
    if (A.carry) drawPartTop(A.carry, px, py + 34);
    text(baseX, baseY - 42, label, '#fcd34d', '700 12px "Noto Sans TC", sans-serif', 'center');
  };
  drawArmTop(F.arm, 545, '🦾 剔除手臂');
  if (p.secondArm && F.arm2) drawArmTop(F.arm2, 645, '🦾 手臂 2');
  // bins
  box(498, 336, 96, 62, 30, 'rgba(248,113,113,0.16)', '#f87171');
  const [ngTx, ngTy] = P(546, 367, iso ? 30 : 0);
  text(ngTx, ngTy - 4, 'NG 紅箱', '#fca5a5', '700 14px "Noto Sans TC", sans-serif', 'center');
  text(ngTx, ngTy + 17, `${F.ngRejected + F.falseRejected} 件`, '#eef4f8', '700 15px "JetBrains Mono", monospace', 'center');
  const bounce = Math.sin(F.crateBounce * Math.PI) * 4;
  box(688, 330 - bounce, 92, 72, 34, 'rgba(169,236,112,0.14)', '#a9ec70');
  const [okTx, okTy] = P(734, 366 - bounce, iso ? 34 : 0);
  text(okTx, okTy - 6, 'OK 出貨箱', '#bef264', '700 14px "Noto Sans TC", sans-serif', 'center');
  text(okTx, okTy + 16, `${F.okPacked} 件`, '#eef4f8', '700 15px "JetBrains Mono", monospace', 'center');
  if (F.escaped) text(734, 428, `⚠ 漏檢混入 ${F.escaped} 件`, '#fca5a5', '700 12px "Noto Sans TC", sans-serif', 'center');
  if (F.missedNg) text(120, 428, `🔴 手臂漏抓 ${F.missedNg} 件（紅閃＝漏檢流向下游）`, '#fca5a5', '700 12.5px "Noto Sans TC", sans-serif');
}

function drawFactoryLab(dt) {
  if (!s.fac) s.fac = factoryInit();
  const F = s.fac;
  const BELT_Y = 308, CAM_X = 320, PART_W = 46, PART_H = 38;
  const speed = p.beltSpeed ?? 95, strict = p.strict ?? 60;

  // ---- simulation ----
  if (dt > 0) {
    F.beltDist += speed * dt;
    F.flash = Math.max(0, F.flash - dt * 3);
    F.alarm = Math.max(0, F.alarm - dt);
    F.crateBounce = Math.max(0, F.crateBounce - dt * 4);
    F.quack = Math.max(0, F.quack - dt);
    // spawn
    const lastX = F.parts.length ? Math.min(...F.parts.map(q => q.x)) : 999;
    if (lastX > 150) {
      const part = { x: 36, defect: Math.random() * 100 < (p.defectRate ?? 22), verdict: null, hue: [205, 168, 28, 265][Math.floor(Math.random() * 4)], duck: F.duckPending, missed: false };
      if (F.duckPending) { part.defect = false; F.duckPending = false; }
      F.parts.push(part);
    }
    // move + inspect + pack
    const speedPenalty = clamp((speed - 60) / 160, 0, 1);
    for (const q of F.parts) {
      q.x += speed * dt;
      if (!q.verdict && q.x >= CAM_X) {
        F.inspected++; F.flash = 1;
        if (q.duck) q.verdict = 'DUCK';
        else if (q.defect) {
          const catchP = clamp(0.62 + strict * 0.0038 - speedPenalty * 0.35, 0.05, 0.99);
          q.verdict = Math.random() < catchP ? 'NG' : 'OK'; // 漏檢：NG 被判 OK
        } else {
          const falseP = Math.pow(clamp((strict - 35) / 65, 0, 1), 2) * 0.22 + speedPenalty * 0.03;
          q.verdict = Math.random() < falseP ? 'NG' : 'OK'; // 誤判：好工件被判 NG
        }
        if (q.verdict === 'NG') F.alarm = Math.max(F.alarm, 0.6);
      }
    }
    // arm state machine(s): optional second arm shares the NG queue,
    // so queued defects overflow far less often.
    if (!F.arm2) F.arm2 = { gx: 645, gy: 166, state: 'idle', target: null, carry: null, wait: 0 };
    const BIN = { x: 545, y: 372 };
    const arms = p.secondArm ? [F.arm, F.arm2] : [F.arm];
    const stepArm = (A, HOME) => {
      if (A.state === 'idle') {
        const taken = new Set(arms.map(a => a.target).filter(Boolean));
        const cand = F.parts.find(q => (q.verdict === 'NG' || q.verdict === 'DUCK') && !q.missed && !taken.has(q) && q.x > CAM_X + 30 && q.x < 668);
        if (cand) {
          A.wait = (A.wait || 0) + dt;
          if (A.wait >= (p.armDelay ?? 150) / 1000) { A.state = 'approach'; A.target = cand; A.wait = 0; }
        } else A.wait = 0;
      }
      let tx = HOME.x, ty = HOME.y;
      if (A.state === 'approach' && A.target) {
        // Reaction delay beyond ~250ms: the arm aims at where the part
        // *was*, lagging behind by belt travel during the excess delay.
        // At 150ms default lag is 0 (no misses); at 1500ms the gripper
        // closes ~119px behind the NG, outside the grab window -> miss.
        const lagPx = speed * Math.max(0, (p.armDelay ?? 150) / 1000 - 0.25);
        tx = A.target.x + speed * 0.12 - lagPx; ty = BELT_Y - PART_H - 4;
        if (A.target.x > 672) { if (!A.target.missed && A.target.verdict === 'NG') { F.missedNg = (F.missedNg || 0) + 1; F.alarm = Math.max(F.alarm, 1.2); } A.target.missed = true; A.state = 'idle'; A.target = null; }
        else if (Math.hypot(A.gx - tx, A.gy - ty) < 16) {
          const q = A.target;
          if (!q.duck && Math.abs(q.x - A.gx) > 24) {
            // Gripper closed behind the part: NG slipped out of grab window.
            q.missed = true; if (q.verdict === 'NG') F.missedNg = (F.missedNg || 0) + 1;
            F.alarm = Math.max(F.alarm, 1.2);
            A.state = 'idle'; A.target = null;
          } else
          if (!q.duck && Math.random() * 100 >= (p.gripRate ?? 96)) {
            q.missed = true; F.missedNg = (F.missedNg || 0) + 1; F.alarm = Math.max(F.alarm, 1.2);
            A.state = 'idle'; A.target = null;
          } else {
            F.parts = F.parts.filter(z => z !== q);
            if (q.duck) {
              F.ducks++; F.quack = 1.4;
              F.falling.push({ ...q, x: A.gx, y: A.gy + 16, vx: 130, vy: -260, fly: true, rot: 0 });
              for (let i = 0; i < 14; i++) F.particles.push({ x: A.gx, y: A.gy + 10, vx: rand(-90, 90), vy: rand(-130, 10), life: rand(0.5, 1.1) });
              A.state = 'idle'; A.target = null;
            } else { A.carry = q; A.state = 'lift'; A.target = null; }
          }
        }
      } else if (A.state === 'lift') { tx = A.gx; ty = 196; if (Math.abs(A.gy - ty) < 12) A.state = 'toBin'; }
      else if (A.state === 'toBin') {
        tx = BIN.x; ty = BIN.y;
        if (Math.hypot(A.gx - tx, A.gy - ty) < 14) {
          const q = A.carry; A.carry = null; A.state = 'idle';
          if (q.defect) F.ngRejected++; else F.falseRejected++;
          F.falling.push({ ...q, x: BIN.x, y: BIN.y + 20, vx: 0, vy: 40, bin: true, rot: 0 });
        }
      }
      const ad = Math.hypot(tx - A.gx, ty - A.gy), step = (p.armSpeed ?? 430) * dt;
      if (ad > 1) { A.gx += (tx - A.gx) / ad * Math.min(step, ad); A.gy += (ty - A.gy) / ad * Math.min(step, ad); }
    };
    stepArm(F.arm, { x: 468, y: 166 });
    if (p.secondArm) stepArm(F.arm2, { x: 645, y: 166 });
    for (const q of F.parts) {
      if (q.verdict === 'NG' && !q.missed && q.x >= 672) {
        q.missed = true; F.missedNg = (F.missedNg || 0) + 1; F.alarm = Math.max(F.alarm, 1.2);
      }
    }
    // packed / escaped at belt end
    for (const q of [...F.parts]) {
      if (q.x >= 716) {
        F.parts = F.parts.filter(z => z !== q);
        if (q.duck) { F.ducks++; F.falling.push({ ...q, x: q.x, y: BELT_Y - 20, vx: 60, vy: -200, fly: true, rot: 0 }); F.quack = 1.2; }
        else if (q.defect) { F.escaped++; F.alarm = 1.6; F.falling.push({ ...q, x: q.x, y: BELT_Y - 20, vx: 30, vy: 30, crate: true, rot: 0 }); }
        else { F.okPacked++; F.packedAt.push(t); F.crateBounce = 1; F.falling.push({ ...q, x: q.x, y: BELT_Y - 20, vx: 30, vy: 30, crate: true, rot: 0 }); }
      }
    }
    F.packedAt = F.packedAt.filter(z => t - z < 20);
    for (const q of F.falling) { q.vy += (q.fly ? 260 : 900) * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.rot += dt * (q.fly ? 3 : 1.2); }
    F.falling = F.falling.filter(q => q.y < 470 && q.x < 830);
    for (const q of F.particles) { q.life -= dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 300 * dt; }
    F.particles = F.particles.filter(q => q.life > 0);
  }

  factoryAdvice(F);
  if (p.facView === 'top' || p.facView === 'iso') {
    drawFactoryTop(F, p.facView === 'iso');
    factoryMetrics(F);
    return;
  }

  // ---- drawing ----
  const steps = ['① 入料', '② AI 視覺檢測', '③ 手臂剔除 NG', '④ OK 入箱'];
  steps.forEach((label, i) => {
    const x = 46 + i * 196;
    roundRect(x, 26, 168, 34, 17, i === 1 ? 'rgba(56,189,248,0.16)' : 'rgba(169,236,112,0.10)', i === 1 ? 'rgba(56,189,248,0.55)' : 'rgba(169,236,112,0.4)', 1.2);
    text(x + 84, 48, label, '#eef4f8', '600 14px "Noto Sans TC", sans-serif', 'center');
    if (i < 3) text(x + 182, 48, '→', '#93a7b8', '16px sans-serif', 'center');
  });

  // camera arch + cone
  g.fillStyle = 'rgba(56,189,248,0.07)';
  g.beginPath(); g.moveTo(CAM_X - 14, 158); g.lineTo(CAM_X + 14, 158); g.lineTo(CAM_X + 58, BELT_Y); g.lineTo(CAM_X - 58, BELT_Y); g.closePath(); g.fill();
  if (F.flash > 0) { g.fillStyle = `rgba(56,189,248,${0.20 * F.flash})`; g.fillRect(CAM_X - 58, 158, 116, BELT_Y - 158); }
  rect(CAM_X - 62, 148, 10, BELT_Y - 148, '#2b4256'); rect(CAM_X + 52, 148, 10, BELT_Y - 148, '#2b4256');
  roundRect(CAM_X - 72, 132, 144, 20, 6, '#1d3145', '#38bdf8', 1.4);
  roundRect(CAM_X - 17, 150, 34, 24, 5, '#0e1a28', '#38bdf8', 1.6);
  dot(CAM_X, 162, 7, '#38bdf8'); dot(CAM_X, 162, 3, '#e0f2fe');
  text(CAM_X, 122, '📷 AI CAMERA', '#7dd3fc', '700 12px "JetBrains Mono", monospace', 'center');
  // scan sweep line
  const sweep = CAM_X - 52 + ((t * 90) % 104);
  line(sweep, 176, sweep, BELT_Y - 2, 'rgba(56,189,248,0.35)', 2);
  // alarm tower
  const alarmCol = F.alarm > 0.9 ? '#f87171' : F.alarm > 0 ? '#fbbf24' : '#a9ec70';
  rect(CAM_X + 66, 176, 5, 60, '#2b4256');
  dot(CAM_X + 68, 168, 9, alarmCol); ring(CAM_X + 68, 168, 13, alarmCol, 1.5);

  // conveyor
  roundRect(28, BELT_Y, 700, 30, 8, '#16232f', 'rgba(148,184,209,0.4)', 1.4);
  for (let x = 44 - (F.beltDist % 36); x < 724; x += 36) line(x, BELT_Y + 4, x + 14, BELT_Y + 26, 'rgba(148,184,209,0.28)', 4);
  for (const lx of [70, 250, 430, 610]) rect(lx, BELT_Y + 30, 10, 52, '#22364a');
  text(52, BELT_Y - 52, '入料 →', '#93a7b8', '12px "Noto Sans TC", sans-serif');

  const drawPart = (q, cx, cy, rot = 0) => {
    g.save(); g.translate(cx, cy); g.rotate(rot);
    if (q.duck) {
      g.fillStyle = '#fde047'; g.beginPath(); g.ellipse(0, 4, 21, 14, 0, 0, Math.PI * 2); g.fill();
      dot(15, -9, 10, '#fde047'); dot(18, -11, 2.2, '#111827');
      g.fillStyle = '#fb923c'; g.beginPath(); g.moveTo(23, -9); g.lineTo(33, -5); g.lineTo(23, -2); g.closePath(); g.fill();
      g.fillStyle = '#facc15'; g.beginPath(); g.ellipse(-3, 3, 11, 7, -0.4, 0, Math.PI * 2); g.fill();
    } else {
      roundRect(-PART_W / 2, -PART_H / 2, PART_W, PART_H, 6, `hsl(${q.hue} 55% 46%)`, 'rgba(238,244,248,0.5)', 1.2);
      rect(-PART_W / 2 + 5, -6, PART_W - 10, 12, 'rgba(255,255,255,0.85)');
      text(0, 3.5, 'CAVEDU', '#334155', '700 8px "JetBrains Mono", monospace', 'center');
      if (q.defect) { // 裂痕
        g.strokeStyle = '#1f2937'; g.lineWidth = 2.4; g.beginPath();
        g.moveTo(-16, -PART_H / 2); g.lineTo(-7, -6); g.lineTo(-13, 3); g.lineTo(-4, PART_H / 2); g.stroke();
        g.strokeStyle = 'rgba(248,113,113,0.9)'; g.lineWidth = 1.2; g.beginPath();
        g.moveTo(-7, -6); g.lineTo(3, -1); g.stroke();
      }
    }
    g.restore();
    if (q.missed && q.verdict === 'NG' && !rot) {
      const pulse = 0.55 + 0.45 * Math.sin(t * 10);
      g.strokeStyle = `rgba(248,113,113,${pulse})`; g.lineWidth = 3;
      g.strokeRect(cx - PART_W / 2 - 7, cy - PART_H / 2 - 7, PART_W + 14, PART_H + 14);
      roundRect(cx - 30, cy - PART_H / 2 - 32, 60, 19, 5, '#f87171');
      text(cx, cy - PART_H / 2 - 18, '⚠ 漏檢', '#0b1220', '800 12px "Noto Sans TC", sans-serif', 'center');
    } else if (q.verdict && !rot) {
      const col = q.verdict === 'OK' ? '#a9ec70' : q.verdict === 'NG' ? '#f87171' : '#c084fc';
      g.strokeStyle = col; g.lineWidth = 2; g.setLineDash([5, 4]);
      g.strokeRect(cx - PART_W / 2 - 5, cy - PART_H / 2 - 5, PART_W + 10, PART_H + 10); g.setLineDash([]);
      roundRect(cx - 17, cy - PART_H / 2 - 28, 34, 18, 5, col);
      text(cx, cy - PART_H / 2 - 15, q.verdict === 'DUCK' ? '???' : q.verdict, '#0b1220', '800 11px "JetBrains Mono", monospace', 'center');
    }
  };
  for (const q of F.parts) drawPart(q, q.x, BELT_Y - PART_H / 2);
  for (const q of F.falling) drawPart(q, q.x, q.y, q.rot);
  for (const q of F.particles) dot(q.x, q.y, 3, 'rgba(253,224,71,0.9)');
  if (F.quack > 0) text(600, 130, '呱！！廠長鴨巡廠完畢 🦆', '#fde047', '800 17px "Noto Sans TC", sans-serif', 'center');

  // robot arm (2-link IK, elbow-up)
  const A = F.arm, SX = 545, SY = 238, L1 = 152, L2 = 142;
  rect(SX - 26, BELT_Y - 6, 52, 14, '#2b4256'); rect(SX - 11, SY, 22, BELT_Y - SY - 4, '#33506b');
  const dx = A.gx - SX, dy = A.gy - SY;
  const d = clamp(Math.hypot(dx, dy), 30, L1 + L2 - 2);
  const cosE = clamp((d * d - L1 * L1 - L2 * L2) / (2 * L1 * L2), -1, 1);
  const elbow = -Math.acos(cosE);
  const shoulder = Math.atan2(dy, dx) - Math.atan2(L2 * Math.sin(elbow), L1 + L2 * Math.cos(elbow));
  const ex = SX + L1 * Math.cos(shoulder), ey = SY + L1 * Math.sin(shoulder);
  const wx = ex + L2 * Math.cos(shoulder + elbow), wy = ey + L2 * Math.sin(shoulder + elbow);
  line(SX, SY, ex, ey, '#f59e0b', 17); line(ex, ey, wx, wy, '#fbbf24', 13);
  dot(SX, SY, 14, '#92400e'); dot(SX, SY, 8, '#fde68a');
  dot(ex, ey, 11, '#92400e'); dot(ex, ey, 6, '#fde68a');
  // gripper
  const grip = A.carry ? 7 : 13;
  line(wx, wy, wx - grip, wy + 20, '#e5e7eb', 4); line(wx, wy, wx + grip, wy + 20, '#e5e7eb', 4);
  if (A.carry) drawPart(A.carry, wx, wy + 20 + PART_H / 2);
  text(SX, SY - 118, '🦾 剔除手臂', '#fcd34d', '700 12px "Noto Sans TC", sans-serif', 'center');
  if (p.secondArm && F.arm2) {
    const A2 = F.arm2, S2X = 645, S2Y = 238;
    rect(S2X - 26, BELT_Y - 6, 52, 14, '#2b4256'); rect(S2X - 11, S2Y, 22, BELT_Y - S2Y - 4, '#33506b');
    const dx2 = A2.gx - S2X, dy2 = A2.gy - S2Y;
    const d2 = clamp(Math.hypot(dx2, dy2), 30, L1 + L2 - 2);
    const e2 = -Math.acos(clamp((d2 * d2 - L1 * L1 - L2 * L2) / (2 * L1 * L2), -1, 1));
    const sh2 = Math.atan2(dy2, dx2) - Math.atan2(L2 * Math.sin(e2), L1 + L2 * Math.cos(e2));
    const ex2 = S2X + L1 * Math.cos(sh2), ey2 = S2Y + L1 * Math.sin(sh2);
    const wx2 = ex2 + L2 * Math.cos(sh2 + e2), wy2 = ey2 + L2 * Math.sin(sh2 + e2);
    line(S2X, S2Y, ex2, ey2, '#38bdf8', 15); line(ex2, ey2, wx2, wy2, '#7dd3fc', 11);
    dot(S2X, S2Y, 13, '#075985'); dot(S2X, S2Y, 7, '#bae6fd');
    dot(ex2, ey2, 10, '#075985'); dot(ex2, ey2, 5.5, '#bae6fd');
    const grip2 = A2.carry ? 7 : 13;
    line(wx2, wy2, wx2 - grip2, wy2 + 20, '#e5e7eb', 4); line(wx2, wy2, wx2 + grip2, wy2 + 20, '#e5e7eb', 4);
    if (A2.carry) drawPart(A2.carry, wx2, wy2 + 20 + PART_H / 2);
    text(S2X, S2Y - 118, '🦾 手臂 2', '#7dd3fc', '700 12px "Noto Sans TC", sans-serif', 'center');
  }

  // NG bin + OK crate
  roundRect(498, 398, 96, 58, 8, 'rgba(248,113,113,0.13)', '#f87171', 1.6);
  text(546, 422, 'NG 紅箱', '#fca5a5', '700 14px "Noto Sans TC", sans-serif', 'center');
  text(546, 444, `${F.ngRejected + F.falseRejected} 件`, '#eef4f8', '700 15px "JetBrains Mono", monospace', 'center');
  const bounce = Math.sin(F.crateBounce * Math.PI) * 5;
  roundRect(688, 372 - bounce, 92, 84, 8, 'rgba(169,236,112,0.12)', '#a9ec70', 1.6);
  text(734, 400 - bounce, 'OK 出貨箱', '#bef264', '700 14px "Noto Sans TC", sans-serif', 'center');
  text(734, 424 - bounce, `${F.okPacked} 件`, '#eef4f8', '700 15px "JetBrains Mono", monospace', 'center');
  if (F.escaped) text(734, 468, `⚠ 漏檢混入 ${F.escaped} 件`, '#fca5a5', '700 12px "Noto Sans TC", sans-serif', 'center');

  factoryMetrics(F);
}

function tick(dt) {
  grid();

  switch (id) {
    case 'arm': {
      const bx = 400;
      const by = 350;
      const x = s.target.x - bx;
      const y = s.target.y - by;
      const d = Math.hypot(x, y);
      const maxReach = p.l1 + p.l2;
      const minReach = Math.abs(p.l1 - p.l2);
      const D = clamp(d, minReach + 0.001, maxReach - 0.001);
      const b = s.sign * Math.acos(clamp((D * D - p.l1 * p.l1 - p.l2 * p.l2) / (2 * p.l1 * p.l2), -1, 1));
      const a = Math.atan2(y, x) - Math.atan2(p.l2 * Math.sin(b), p.l1 + p.l2 * Math.cos(b));
      const ex = bx + p.l1 * Math.cos(a);
      const ey = by + p.l1 * Math.sin(a);
      const fx = ex + p.l2 * Math.cos(a + b);
      const fy = ey + p.l2 * Math.sin(a + b);

      // Workspace reach rings
      g.save();
      g.setLineDash([5, 6]);
      ring(bx, by, maxReach, 'rgba(56, 189, 248, 0.22)', 1.25);
      if (minReach > 4) ring(bx, by, minReach, 'rgba(148, 184, 209, 0.16)', 1);
      g.restore();

      // Pedestal base
      roundRect(bx - 36, by + 6, 72, 18, 6, '#1a2a3a', 'rgba(148, 184, 209, 0.3)', 1);

      // Target crosshair
      ring(s.target.x, s.target.y, 14, 'rgba(245, 158, 11, 0.35)', 1.5);
      line(s.target.x - 18, s.target.y, s.target.x + 18, s.target.y, 'rgba(245, 158, 11, 0.35)', 1);
      line(s.target.x, s.target.y - 18, s.target.x, s.target.y + 18, 'rgba(245, 158, 11, 0.35)', 1);
      dot(s.target.x, s.target.y, 6, '#f59e0b');

      // Arm links
      line(bx, by, ex, ey, '#38bdf8', 18);
      line(bx, by, ex, ey, 'rgba(255,255,255,0.2)', 4);
      line(ex, ey, fx, fy, '#a9ec70', 13);
      line(ex, ey, fx, fy, 'rgba(255,255,255,0.22)', 3);

      // Joint hubs
      for (const [X, Y] of [[bx, by], [ex, ey], [fx, fy]]) {
        dot(X, Y, 10, '#0c1520');
        ring(X, Y, 10, '#eef4f8', 2.5);
        dot(X, Y, 4, '#eef4f8');
      }

      metrics = {
        '關節 1': (a * 180 / Math.PI).toFixed(1) + '°',
        '關節 2': (b * 180 / Math.PI).toFixed(1) + '°',
        '目標誤差': Math.hypot(fx - s.target.x, fy - s.target.y).toFixed(2) + ' px'
      };
      break;
    }

    case 'slam': {
      const COLS = 40;
      const CELL = 20;
      const CM_PER_PX = 1.25; // 20 px cell = 25 cm (800×480 = 10m × 6m room)
      const ESDF_MAX_CM = 150;

      const dx = s.goal.x - s.x;
      const dy = s.goal.y - s.y;
      const d = Math.hypot(dx, dy);
      // A* planning: replan on new goal, or when newly discovered
      // occupied cells block the remaining path.
      if (!s.path) { s.path = []; s.pathI = 0; s.planGoal = null; s.replans = 0; s.noPath = false; }
      const goalChanged = !s.planGoal || s.planGoal.x !== s.goal.x || s.planGoal.y !== s.goal.y;
      let pathBlocked = false;
      if (!goalChanged && s.pathI < s.path.length) {
        let px = s.x, py = s.y;
        for (let i = s.pathI; i < s.path.length && !pathBlocked; i++) {
          const q = s.path[i];
          const seg = Math.hypot(q.x - px, q.y - py);
          const steps = Math.max(1, Math.ceil(seg / 5));
          for (let j = 1; j <= steps; j++) {
            const X = px + (q.x - px) * j / steps, Y = py + (q.y - py) * j / steps;
            const k = Math.floor(Y / CELL) * COLS + Math.floor(X / CELL);
            if (s.map[k] === 2) { pathBlocked = true; break; }
          }
          px = q.x; py = q.y;
        }
      }
      if (d > 2 && (goalChanged || pathBlocked || (!s.path.length && !s.noPath))) {
        const planned = planAStar(s.map, s.x, s.y, s.goal.x, s.goal.y);
        if (!goalChanged) s.replans++;
        s.planGoal = { x: s.goal.x, y: s.goal.y };
        s.path = planned || [];
        s.pathI = planned && planned.length > 1 && Math.hypot(planned[0].x - s.x, planned[0].y - s.y) < 25 ? 1 : 0;
        s.noPath = !planned;
      }
      if (d > 2 && s.pathI < s.path.length) {
        const wp = s.path[s.pathI];
        const wx = wp.x - s.x, wy = wp.y - s.y;
        const wd = Math.hypot(wx, wy);
        if (wd < 4) {
          s.pathI++;
        } else {
          const v = Math.min(wd, p.speed * dt);
          const X = s.x + wx / wd * v;
          const Y = s.y + wy / wd * v;
          if (!hit(X, Y, 9)) {
            s.x = X;
            s.y = Y;
          } else {
            s.path = []; // true wall not yet in map: force replan next frame
          }
        }
      }
      // Simulated LiDAR scan: p.beams azimuth rays per revolution,
      // each assigned a height ring (multi-line LiDAR), range noise
      // applied to the measured return. Returns accumulate into a
      // point cloud; the occupancy grid is updated from the same
      // measured endpoints so A* keeps working in every map mode.
      if (!s.cloud) { s.cloud = new Map(); s.scanPhase = 0; }
      s.scanPhase = (s.scanPhase || 0) + dt * 0.9; // rotating scan head
      const beams = Math.round(p.beams || 144);
      const rings = Math.round(p.rings || 8);
      const noisePx = (p.noise ?? 3) / CM_PER_PX;
      const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
      const rayPts = [];
      const scanPts = [];
      let returns = 0;
      for (let i = 0; i < beams; i++) {
        const a = s.scanPhase + i * 2 * Math.PI / beams;
        const ca = Math.cos(a), sa = Math.sin(a);
        let hitR = -1;
        for (let r = 4; r < p.range; r += 2) {
          const X = s.x + r * ca;
          const Y = s.y + r * sa;
          if (X < 0 || X >= W || Y < 0 || Y >= H || hit(X, Y)) { hitR = r; break; }
        }
        const measured = hitR < 0 ? p.range : Math.max(4, hitR + gauss() * noisePx);
        // free space along the measured ray
        for (let r = 4; r < measured; r += 5) {
          const X = s.x + r * ca, Y = s.y + r * sa;
          if (X < 0 || X >= W || Y < 0 || Y >= H) break;
          const k = Math.floor(Y / CELL) * COLS + Math.floor(X / CELL);
          if (s.map[k] !== 2) s.map[k] = 1;
        }
        const endX = s.x + measured * ca;
        const endY = s.y + measured * sa;
        rayPts.push([endX, endY]);
        if (hitR >= 0) {
          returns++;
          const k = Math.floor(clamp(endY, 0, H - 1) / CELL) * COLS + Math.floor(clamp(endX, 0, W - 1) / CELL);
          s.map[k] = 2;
          const ringFrac = rings <= 1 ? 0.6 : (i % rings) / (rings - 1);
          const z = ringFrac * wallHeightAt(s.x + hitR * ca, s.y + hitR * sa);
          const pt = { x: endX, y: endY, d: measured, z };
          scanPts.push(pt);
          // accumulate, quantized to 4px xy + 0.25m z so revisits merge
          const key = `${Math.round(endX / 4)},${Math.round(endY / 4)},${Math.round(z / 0.25)}`;
          if (!s.cloud.has(key)) {
            if (s.cloud.size >= 14000) s.cloud.delete(s.cloud.keys().next().value);
            s.cloud.set(key, pt);
          }
        }
      }
      s.lastReturns = returns;

      // Collect observed occupied obstacle cells for real-time 2D ESDF computation
      const occCells = [];
      let knownCount = 0;
      for (let i = 0; i < s.map.length; i++) {
        if (s.map[i] > 0) knownCount++;
        if (s.map[i] === 2) {
          occCells.push([i % COLS, Math.floor(i / COLS)]);
        }
      }

      // Exact Euclidean clearance from robot pose to nearest observed occupied cell box
      let minObsPx = Infinity;
      let nearObsX = s.x;
      let nearObsY = s.y;
      for (let j = 0; j < occCells.length; j++) {
        const ox0 = occCells[j][0] * CELL;
        const oy0 = occCells[j][1] * CELL;
        const cx = clamp(s.x, ox0, ox0 + CELL);
        const cy = clamp(s.y, oy0, oy0 + CELL);
        const distPx = Math.hypot(s.x - cx, s.y - cy);
        if (distPx < minObsPx) {
          minObsPx = distPx;
          nearObsX = cx;
          nearObsY = cy;
        }
      }
      const hasClearance = Number.isFinite(minObsPx);
      const robotClearanceCm = hasClearance ? minObsPx * CM_PER_PX : null;

      const esdfRgba = (cm, alpha) => {
        const u = clamp(cm / ESDF_MAX_CM, 0, 1);
        const stops = [
          [0.00, [239, 68, 68]],   // 0 cm: danger red
          [0.25, [245, 158, 11]],  // 37.5 cm: amber
          [0.58, [56, 189, 248]],  // 87 cm: cyan
          [1.00, [169, 236, 112]]  // 150 cm: lime
        ];
        let c0 = stops[0], c1 = stops[stops.length - 1];
        for (let k = 0; k < stops.length - 1; k++) {
          if (u >= stops[k][0] && u <= stops[k + 1][0]) {
            c0 = stops[k];
            c1 = stops[k + 1];
            break;
          }
        }
        const f = (u - c0[0]) / Math.max(1e-6, c1[0] - c0[0]);
        const r = Math.round(c0[1][0] + (c1[1][0] - c0[1][0]) * f);
        const gr = Math.round(c0[1][1] + (c1[1][1] - c0[1][1]) * f);
        const b = Math.round(c0[1][2] + (c1[1][2] - c0[1][2]) * f);
        return `rgba(${r}, ${gr}, ${b}, ${alpha})`;
      };

      if (p.mapMode === 'esdf') {
        // Compute & render 2D Euclidean Signed Distance Field (nvblox ESDF)
        for (let i = 0; i < s.map.length; i++) {
          const v = s.map[i];
          if (!v) continue;
          const col = i % COLS;
          const row = Math.floor(i / COLS);
          const x0 = col * CELL + 1;
          const y0 = row * CELL + 1;
          if (v === 2) {
            // Negative / zero-isosurface occupied obstacle voxel
            rect(x0, y0, 18, 18, 'rgba(239, 68, 68, 0.72)');
            g.strokeStyle = 'rgba(252, 165, 165, 0.55)';
            g.lineWidth = 1;
            g.strokeRect(x0 + 0.5, y0 + 0.5, 17, 17);
          } else {
            let minD2 = Infinity;
            for (let j = 0; j < occCells.length; j++) {
              const dcx = col - occCells[j][0];
              const dcy = row - occCells[j][1];
              const d2 = dcx * dcx + dcy * dcy;
              if (d2 < minD2) minD2 = d2;
            }
            const distCm = Number.isFinite(minD2)
              ? Math.max(0, (Math.sqrt(minD2) - 0.5) * CELL * CM_PER_PX)
              : ESDF_MAX_CM;
            const alpha = distCm < 45 ? 0.52 : distCm < 95 ? 0.36 : 0.26;
            rect(x0, y0, 18, 18, esdfRgba(distCm, alpha));
          }
        }
      } else if (p.mapMode === 'grid') {
        for (let i = 0; i < s.map.length; i++) {
          if (s.map[i]) {
            rect(
              (i % COLS) * CELL + 1,
              Math.floor(i / COLS) * CELL + 1,
              18,
              18,
              s.map[i] === 2 ? 'rgba(245, 158, 11, 0.55)' : 'rgba(56, 189, 248, 0.16)'
            );
          }
        }
      } else {
        // point-cloud mode: only a faint explored-free tint under the cloud
        for (let i = 0; i < s.map.length; i++) {
          if (s.map[i] === 1) rect((i % COLS) * CELL + 1, Math.floor(i / COLS) * CELL + 1, 18, 18, 'rgba(56, 189, 248, 0.05)');
        }
      }

      // Soft LiDAR scan fan
      g.beginPath();
      rayPts.forEach(([rx, ry], idx) => (idx ? g.lineTo(rx, ry) : g.moveTo(rx, ry)));
      g.closePath();
      g.fillStyle = p.mapMode === 'esdf' ? 'rgba(169, 236, 112, 0.05)' : 'rgba(56, 189, 248, 0.08)';
      g.fill();
      g.strokeStyle = p.mapMode === 'esdf' ? 'rgba(169, 236, 112, 0.28)' : 'rgba(56, 189, 248, 0.35)';
      g.lineWidth = 1;
      g.stroke();

      for (const a of walls) {
        const fill = p.mapMode === 'cloud' ? 'rgba(30, 48, 66, 0.30)' : 'rgba(30, 48, 66, 0.72)';
        roundRect(a.x, a.y, a.w, a.h, 4, fill, 'rgba(148, 184, 209, 0.45)', 1.2);
      }

      // Accumulated LiDAR point cloud + live scan returns.
      // Color: distance = near red -> far blue; height = low blue -> high red.
      const cloudColor = (pt, alpha) => {
        const u = p.colorBy === 'height'
          ? clamp(pt.z / 2.4, 0, 1)
          : 1 - clamp(pt.d / Math.max(1, p.range), 0, 1);
        return `hsla(${Math.round(240 - 240 * u)}, 92%, 62%, ${alpha})`;
      };
      if (p.mapMode === 'cloud') {
        for (const pt of s.cloud.values()) {
          g.fillStyle = cloudColor(pt, 0.75);
          g.fillRect(pt.x - 1.4, pt.y - 1.4, 2.8, 2.8);
        }
        // faint live rays (every 6th beam) + bright current returns
        g.strokeStyle = 'rgba(125, 211, 252, 0.10)';
        g.lineWidth = 1;
        g.beginPath();
        rayPts.forEach(([rx, ry], idx) => { if (idx % 6 === 0) { g.moveTo(s.x, s.y); g.lineTo(rx, ry); } });
        g.stroke();
        for (const pt of scanPts) dot(pt.x, pt.y, 2.4, cloudColor(pt, 0.98));
        ring(s.x, s.y, p.range, 'rgba(125, 211, 252, 0.14)', 1);
      }

      // Live ESDF clearance halo around robot
      if (p.mapMode === 'esdf' && hasClearance) {
        const haloCol = esdfRgba(robotClearanceCm, 0.88);
        const haloFill = esdfRgba(robotClearanceCm, 0.11);
        g.save();
        g.fillStyle = haloFill;
        g.beginPath();
        g.arc(s.x, s.y, minObsPx, 0, Math.PI * 2);
        g.fill();
        g.setLineDash([5, 4]);
        ring(s.x, s.y, minObsPx, haloCol, 1.6);
        g.restore();

        line(s.x, s.y, nearObsX, nearObsY, haloCol, 1.4);
        dot(nearObsX, nearObsY, 3.5, haloCol);

        const tagW = 86;
        const tagX = clamp(s.x - tagW * 0.5, 12, W - tagW - 12);
        const tagY = s.y - 34 < 44 ? s.y + 18 : s.y - 34;
        roundRect(tagX, tagY, tagW, 19, 5, 'rgba(8, 14, 22, 0.88)', haloCol, 1.1);
        text(
          tagX + tagW * 0.5,
          tagY + 13,
          `ESDF ${robotClearanceCm.toFixed(0)} cm`,
          haloCol,
          '700 10.5px "JetBrains Mono", monospace',
          'center'
        );
      }

      // Goal & robot
      if (d > 6 && s.path && s.pathI < s.path.length) {
        g.save();
        g.strokeStyle = '#a9ec70';
        g.lineWidth = 2.5;
        g.setLineDash([7, 5]);
        g.beginPath();
        g.moveTo(s.x, s.y);
        for (let i = s.pathI; i < s.path.length; i++) g.lineTo(s.path[i].x, s.path[i].y);
        g.stroke();
        g.setLineDash([]);
        for (let i = s.pathI; i < s.path.length - 1; i++) dot(s.path[i].x, s.path[i].y, 3, 'rgba(169, 236, 112, 0.8)');
        g.restore();
      }
      if (s.noPath && d > 6) {
        text(s.goal.x, s.goal.y - 16, 'A* 無路徑', '#fca5a5', '700 11px "Noto Sans TC", sans-serif', 'center');
      }
      ring(s.goal.x, s.goal.y, 8, 'rgba(238, 244, 248, 0.6)', 1.2);
      dot(s.goal.x, s.goal.y, 3.5, '#eef4f8');

      ring(s.x, s.y, 15, 'rgba(169, 236, 112, 0.25)', 2);
      dot(s.x, s.y, 9, '#a9ec70');
      dot(s.x, s.y, 3, '#070b10');

      // Compact ESDF mode badge & colorbar legend (0 cm -> 150 cm)
      if (p.mapMode === 'esdf') {
        roundRect(272, 14, 256, 24, 12, 'rgba(8, 14, 22, 0.84)', 'rgba(169, 236, 112, 0.45)', 1.1);
        text(400, 30, 'NVIDIA ISAAC ROS · nvblox ESDF', '#a9ec70', '700 10.5px "JetBrains Mono", monospace', 'center');

        const lx = W - 216;
        const ly = H - 58;
        const lw = 202;
        const lh = 44;
        roundRect(lx, ly, lw, lh, 8, 'rgba(8, 14, 22, 0.88)', 'rgba(148, 184, 209, 0.28)', 1);
        text(lx + 10, ly + 14, 'nvblox ESDF 淨空距離', '#cbd5e1', '600 10px "Noto Sans TC", sans-serif');
        const bx = lx + 10;
        const by = ly + 20;
        const bw = lw - 20;
        const grad = g.createLinearGradient(bx, by, bx + bw, by);
        grad.addColorStop(0.00, '#ef4444');
        grad.addColorStop(0.25, '#f59e0b');
        grad.addColorStop(0.58, '#38bdf8');
        grad.addColorStop(1.00, '#a9ec70');
        roundRect(bx, by, bw, 8, 4, grad, 'rgba(255, 255, 255, 0.16)', 0.8);
        text(bx, ly + 39, '0 cm', '#fca5a5', '600 9.5px "JetBrains Mono", monospace');
        text(bx + bw * 0.5, ly + 39, '75 cm', '#7dd3fc', '600 9.5px "JetBrains Mono", monospace', 'center');
        text(bx + bw, ly + 39, '150 cm', '#a9ec70', '600 9.5px "JetBrains Mono", monospace', 'right');
      }

      // Point-cloud badge & colorbar legend
      if (p.mapMode === 'cloud') {
        roundRect(272, 14, 256, 24, 12, 'rgba(8, 14, 22, 0.84)', 'rgba(125, 211, 252, 0.45)', 1.1);
        text(400, 30, `SIMULATED LiDAR POINT CLOUD · ${beams} 束 × ${rings} 線`, '#7dd3fc', '700 10.5px "JetBrains Mono", monospace', 'center');
        const lx = W - 216, ly = H - 58, lw = 202, lh = 44;
        roundRect(lx, ly, lw, lh, 8, 'rgba(8, 14, 22, 0.88)', 'rgba(148, 184, 209, 0.28)', 1);
        text(lx + 10, ly + 14, p.colorBy === 'height' ? '點雲高度著色' : '點雲距離著色', '#cbd5e1', '600 10px "Noto Sans TC", sans-serif');
        const bx = lx + 10, by = ly + 20, bw = lw - 20;
        const grad = g.createLinearGradient(bx, by, bx + bw, by);
        if (p.colorBy === 'height') {
          grad.addColorStop(0, 'hsl(240,92%,62%)'); grad.addColorStop(0.5, 'hsl(120,92%,55%)'); grad.addColorStop(1, 'hsl(0,92%,62%)');
        } else {
          grad.addColorStop(0, 'hsl(0,92%,62%)'); grad.addColorStop(0.5, 'hsl(120,92%,55%)'); grad.addColorStop(1, 'hsl(240,92%,62%)');
        }
        roundRect(bx, by, bw, 8, 4, grad, 'rgba(255, 255, 255, 0.16)', 0.8);
        if (p.colorBy === 'height') {
          text(bx, ly + 39, '0 m', '#93c5fd', '600 9.5px "JetBrains Mono", monospace');
          text(bx + bw, ly + 39, '2.4 m', '#fca5a5', '600 9.5px "JetBrains Mono", monospace', 'right');
        } else {
          text(bx, ly + 39, '近', '#fca5a5', '600 9.5px "Noto Sans TC", sans-serif');
          text(bx + bw, ly + 39, `${(p.range * CM_PER_PX / 100).toFixed(1)} m`, '#93c5fd', '600 9.5px "JetBrains Mono", monospace', 'right');
        }
      }

      metrics = {
        '地圖模式': p.mapMode === 'cloud' ? 'LiDAR 點雲' : p.mapMode === 'grid' ? '佔據網格' : 'nvblox ESDF',
        '點雲點數': s.cloud ? s.cloud.size.toLocaleString() : 0,
        '本圈回波': `${s.lastReturns || 0} / ${beams}`,
        '已知網格': knownCount + '/' + s.map.length,
        'ESDF 淨空': hasClearance ? `${robotClearanceCm.toFixed(0)} cm` : '—',
        '路徑規劃': s.noPath ? 'A* 無路徑' : (s.path && s.pathI < s.path.length ? `A* · 剩 ${s.path.length - s.pathI} 點` : 'A* · 已抵達'),
        '重新規劃': (s.replans || 0) + ' 次'
      };
      break;
    }

    case 'fleet': {
      let hits = 0;
      const vel = s.robots.map((r, i) => {
        const dx = r.gx - r.x;
        const dy = r.gy - r.y;
        const d = Math.hypot(dx, dy);
        if (d < 12) {
          if (dt) {
            s.tasks++;
            r.gx = rand(25, 775);
            r.gy = rand(25, 455);
          }
          return [0, 0];
        }
        let vx = dx / d;
        let vy = dy / d;
        for (const [j, o] of s.robots.entries()) {
          if (j === i) continue;
          const D = dist(r, o);
          if (D < 14 && j > i) hits++;
          if (D < p.sep && D > 0.01) {
            const f = (p.sep - D) / p.sep * 2;
            vx += (r.x - o.x) / D * f;
            vy += (r.y - o.y) / D * f;
          }
        }
        const n = Math.max(1, Math.hypot(vx, vy));
        return [vx / n * p.speed, vy / n * p.speed];
      });

      s.robots.forEach((r, i) => {
        r.x = clamp(r.x + vel[i][0] * dt, 10, 790);
        r.y = clamp(r.y + vel[i][1] * dt, 10, 470);
        line(r.x, r.y, r.gx, r.gy, 'rgba(56, 189, 248, 0.22)', 1);
        ring(r.gx, r.gy, 5, 'rgba(56, 189, 248, 0.5)', 1);
        dot(r.gx, r.gy, 2.5, '#38bdf8');
        ring(r.x, r.y, p.sep * 0.5, 'rgba(169, 236, 112, 0.09)', 1);
        dot(r.x, r.y, 8.5, '#a9ec70');
        dot(r.x, r.y, 3, '#08130a');
      });

      metrics = {
        Robots: s.robots.length,
        '完成目標': s.tasks,
        '重疊配對': hits
      };
      break;
    }

    case 'learn': {
      if (dt) {
        for (let i = 0; i < p.rate; i++) {
          const a = !s.greedy && Math.random() < p.eps ? Math.floor(Math.random() * 4) : best(s.cell);
          const n = next(s.cell, a);
          const r = n === 99 ? 10 : n === s.cell ? -1 : -0.1;
          if (!s.greedy) {
            s.Q[s.cell * 4 + a] += p.alpha * (r + (n === 99 ? 0 : 0.95 * Math.max(...s.Q.slice(n * 4, n * 4 + 4))) - s.Q[s.cell * 4 + a]);
          }
          s.cell = n;
          s.steps++;
          s.reward += r;
          if (n === 99 || s.steps % 300 === 0) {
            s.cell = 0;
            s.episodes++;
          }
        }
      }

      for (let i = 0; i < 100; i++) {
        const x = 160 + (i % 10) * 48;
        const y = Math.floor(i / 10) * 48;
        const isWall = blocked.has(i);
        const isGoal = i === 99;
        const qMax = Math.max(...s.Q.slice(i * 4, i * 4 + 4));
        const glow = clamp((qMax + 2) / 12, 0, 1);
        const fill = isWall
          ? '#263646'
          : isGoal
            ? 'rgba(169, 236, 112, 0.28)'
            : `rgba(56, 189, 248, ${(0.06 + glow * 0.16).toFixed(2)})`;
        const stroke = isGoal ? 'rgba(169, 236, 112, 0.7)' : 'rgba(148, 184, 209, 0.14)';
        roundRect(x + 2, y + 2, 44, 44, 6, fill, stroke, 1);

        if (!isWall && !isGoal) {
          const a = best(i);
          const u = [0, 1, 0, -1][a];
          const v = [-1, 0, 1, 0][a];
          line(x + 24, y + 24, x + 24 + u * 12, y + 24 + v * 12, '#a9ec70', 1.8);
          dot(x + 24 + u * 12, y + 24 + v * 12, 2.5, '#a9ec70');
        } else if (isGoal) {
          text(x + 24, y + 28, 'GOAL', '#a9ec70', 'bold 10px "JetBrains Mono", monospace', 'center');
        }
      }

      const ax = 184 + (s.cell % 10) * 48;
      const ay = 24 + Math.floor(s.cell / 10) * 48;
      ring(ax, ay, 15, 'rgba(245, 158, 11, 0.35)', 2);
      dot(ax, ay, 10, '#f59e0b');
      dot(ax, ay, 3.5, '#070b10');

      metrics = {
        Steps: s.steps,
        Episodes: s.episodes,
        '累積獎勵': s.reward.toFixed(1)
      };
      break;
    }

    case 'data': {
      const b = sceneData();
      metrics = {
        Objects: b.length,
        Seed: p.seed,
        Annotations: b.length
      };
      break;
    }

    case 'drive': {
      const center = x => 240 + 65 * Math.sin(x / 140);
      const tangent = x => Math.atan((65 / 140) * Math.cos(x / 140));
      const gap = s.obstacle - s.carx - 25;
      const desired = s.obstacle >= s.carx ? Math.min(p.speed, Math.max(0, gap * 2)) : p.speed;
      s.vel += clamp(desired - s.vel, -120 * dt, 70 * dt);

      // Bicycle (Ackermann) model + pure-pursuit steering:
      // look ahead along the road, steer the front wheels toward that
      // target point, and integrate heading from the steering angle —
      // the nose genuinely turns instead of sliding sideways.
      const wheelbase = 22;
      const lookahead = clamp((42 + s.vel * 0.4) / p.gain, 26, 115);
      const tx = s.carx + lookahead;
      const ty = center(tx);
      let alpha = Math.atan2(ty - s.cary, tx - s.carx) - s.heading;
      alpha = Math.atan2(Math.sin(alpha), Math.cos(alpha));
      const steerTarget = clamp(Math.atan2(2 * wheelbase * Math.sin(alpha), lookahead), -0.55, 0.55);
      s.steer += clamp(steerTarget - s.steer, -2.6 * dt, 2.6 * dt);
      s.heading += (s.vel / wheelbase) * Math.tan(s.steer) * dt;
      s.carx += s.vel * Math.cos(s.heading) * dt;
      s.cary += s.vel * Math.sin(s.heading) * dt;
      if (s.carx > 790) {
        s.carx = 20;
        s.cary = center(20);
        s.heading = tangent(20);
        s.steer = 0;
      }

      // Road asphalt band
      g.beginPath();
      for (let x = 0; x <= W; x += 8) {
        const y = center(x) - 45;
        if (x === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      for (let x = W; x >= 0; x -= 8) {
        g.lineTo(x, center(x) + 45);
      }
      g.closePath();
      g.fillStyle = 'rgba(17, 29, 42, 0.85)';
      g.fill();

      for (let x = 0; x < 799; x += 4) {
        line(x, center(x) - 45, x + 4, center(x + 4) - 45, 'rgba(148, 184, 209, 0.55)', 2.5);
        line(x, center(x) + 45, x + 4, center(x + 4) + 45, 'rgba(148, 184, 209, 0.55)', 2.5);
        if (x % 24 < 12) line(x, center(x), x + 4, center(x + 4), 'rgba(245, 158, 11, 0.55)', 1.5);
      }

      // Pure-pursuit target point the steering is aiming at
      ring(tx, ty, 5, 'rgba(56, 189, 248, 0.8)', 1.5);
      dot(tx, ty, 1.8, '#38bdf8');

      // Forward radar beam, along the car's heading
      if (gap > 0) {
        const noseX = s.carx + 17 * Math.cos(s.heading);
        const noseY = s.cary + 17 * Math.sin(s.heading);
        line(noseX, noseY, noseX + gap * Math.cos(s.heading), noseY + gap * Math.sin(s.heading), gap < 80 ? 'rgba(248, 113, 113, 0.7)' : 'rgba(56, 189, 248, 0.65)', 2);
      }

      // Obstacle, aligned with the road tangent
      g.save();
      g.translate(s.obstacle + 10, center(s.obstacle));
      g.rotate(tangent(s.obstacle));
      roundRect(-10, -18, 20, 36, 5, '#f87171', '#fecaca', 1.2);
      g.restore();

      // Vehicle, rotated to its heading; front wheels visibly steer
      g.save();
      g.translate(s.carx, s.cary);
      g.rotate(s.heading);
      const wheel = (wx, wy, ang) => {
        g.save();
        g.translate(wx, wy);
        g.rotate(ang);
        roundRect(-5.5, -2.6, 11, 5.2, 2, '#0b1220', '#94a3b8', 1);
        g.restore();
      };
      wheel(-10, -11.5, 0);
      wheel(-10, 11.5, 0);
      wheel(11, -11.5, s.steer);
      wheel(11, 11.5, s.steer);
      roundRect(-16, -11, 32, 22, 6, '#a9ec70', '#eef4f8', 1.2);
      roundRect(-7, -8, 13, 16, 4, 'rgba(7, 11, 16, 0.55)', null); // cabin / windshield
      line(16, -6, 16, 6, '#fef9c3', 3); // nose / headlights bar
      dot(14.5, -6, 2, '#fff');
      dot(14.5, 6, 2, '#fff');
      g.restore();

      metrics = {
        '速度': s.vel.toFixed(1) + ' px/s',
        '車頭角度': (s.heading * 180 / Math.PI).toFixed(1) + '°',
        '前輪轉向': (s.steer * 180 / Math.PI).toFixed(1) + '°',
        '橫向誤差': Math.abs(s.cary - center(s.carx)).toFixed(1) + ' px',
        '障礙距離': gap.toFixed(1) + ' px'
      };
      break;
    }

    case 'human': {
      drawHumanLab(dt);
      break;
    }

    case 'drone':
    case 'gap': {
      function integrate(z, v, m, drag, stepDt) {
        const u = clamp(9.81 + p.kp * (p.target - z) - p.kd * v, 0, 35);
        const acc = u / m - 9.81 - drag * v / m;
        v += acc * stepDt;
        z += v * stepDt;
        if (z < 0) {
          z = 0;
          v = Math.max(0, v);
        }
        return [z, v];
      }

      if (id === 'gap') {
        const FIXED_DT = 1 / 120;
        const dragB = (p.dragMode || 'offset') === 'equal' ? 0.25 : 1.0;
        s.gapAccum = (s.gapAccum || 0) + dt;
        while (s.gapAccum >= FIXED_DT && s.gapSteps < 1440) {
          [s.z, s.v] = integrate(s.z, s.v, 1, 0.25, FIXED_DT);
          [s.z2, s.v2] = integrate(s.z2, s.v2, p.mass, dragB, FIXED_DT);
          s.gapSteps++;
          s.gapAccum -= FIXED_DT;
          if (s.gapPerturbPending) {
            s.gapPerturbPending = false;
            s.gapPerturbVerified = (s.gapPerturbVerified || 0) + 1;
          }
          if (s.gapSteps % 12 === 0) {
            s.history.push([s.z, s.z2]);
            if (s.history.length > 240) s.history.shift();
          }
        }
        if (s.gapSteps >= 1440 && !s.gapSealed) {
          s.gapSealed = true;
          s.gapSealedParams = { kp: p.kp, kd: p.kd, target: p.target, mass: p.mass, dragMode: p.dragMode || 'offset', prediction: p.prediction || '' };
          s.gapStopReason = 'finished_12s';
          running = false;
          updateHudState();
        }
      } else {
        [s.z, s.v] = integrate(s.z, s.v, p.mass, 0.25, dt);
        if (dt && Math.floor(t * 10) !== Math.floor((t - dt) * 10)) {
          s.history.push([s.z, s.z2]);
          if (s.history.length > 240) s.history.shift();
        }
      }

      const Y = z => 430 - z * 42;
      line(40, 430, 760, 430, 'rgba(148, 184, 209, 0.25)', 1.5);
      g.save();
      g.setLineDash([6, 5]);
      line(40, Y(p.target), 760, Y(p.target), '#f59e0b', 1.8);
      g.restore();
      text(46, Y(p.target) - 8, `TARGET ${p.target.toFixed(1)} m`, '#f59e0b', '11px "JetBrains Mono", monospace');

      if (id === 'gap' && s.gapOverlay && s.gapOverlay.length > 1) {
        g.save();
        g.setLineDash([4, 4]);
        for (let i = 1; i < s.gapOverlay.length; i++) {
          const a = s.gapOverlay[i - 1];
          const b = s.gapOverlay[i];
          line(40 + (i - 1) * 3, Y(a[1]), 40 + i * 3, Y(b[1]), 'rgba(148, 163, 184, 0.55)', 1.6);
        }
        g.restore();
      }

      for (let i = 1; i < s.history.length; i++) {
        const a = s.history[i - 1];
        const b = s.history[i];
        line(40 + (i - 1) * 3, Y(a[0]), 40 + i * 3, Y(b[0]), '#a9ec70', 2.4);
        if (id === 'gap') {
          line(40 + (i - 1) * 3, Y(a[1]), 40 + i * 3, Y(b[1]), '#38bdf8', 2.4);
        }
      }

      ring(760, Y(s.z), 14, 'rgba(169, 236, 112, 0.3)', 2);
      dot(760, Y(s.z), 9, '#a9ec70');
      if (id === 'gap') {
        ring(740, Y(s.z2), 14, 'rgba(56, 189, 248, 0.3)', 2);
        dot(740, Y(s.z2), 9, '#38bdf8');
        text(46, 464, '● 系統 A（標準參數）', '#a9ec70', '12px "Noto Sans TC", sans-serif');
        text(200, 464, '● 系統 B（質量／阻力）', '#38bdf8', '12px "Noto Sans TC", sans-serif');
        if (s.gapOverlay) text(380, 464, '--- 疊圖對照 B', '#94a3b8', '12px "Noto Sans TC", sans-serif');
      }

      metrics = {
        '系統 A 高度': s.z.toFixed(3) + ' m',
        '系統 A 誤差': (p.target - s.z).toFixed(3) + ' m',
        ...(id === 'gap'
          ? {
              '系統 B 高度': s.z2.toFixed(3) + ' m',
              '環境差異': Math.abs(s.z - s.z2).toFixed(3) + ' m',
              '固定步數': `${s.gapSteps} / 1440 (${(s.gapSteps / 120).toFixed(2)}s)`
            }
          : { '速度': s.v.toFixed(2) + ' m/s' })
      };
      break;
    }

    case 'factory': {
      drawFactoryLab(dt);
      break;
    }
  }

  $('metrics').innerHTML = Object.entries(metrics)
    .map(([k, v]) => `<div class="metric"><span>${METRIC_LABELS[k] || k}</span><b>${v}</b></div>`)
    .join('');
  $('log').textContent = '模擬時間：' + t.toFixed(1) + ' s';
  const hudClock = $('hud-clock');
  if (hudClock) hudClock.textContent = `t = ${t.toFixed(1)} s`;
}

config();
reset();

$('toggle').onclick = () => {
  running = !running;
  $('toggle').textContent = running ? '暫停' : '繼續';
  updateHudState();
};

$('reset').onclick = reset;

$('export').onclick = () => {
  if (id === 'data') {
    const annotations = sceneData(false);
    c.toBlob(b => download('synthetic.png', b));
    download(
      'annotations.json',
      new Blob([JSON.stringify({ width: W, height: H, seed: p.seed, annotations }, null, 2)], { type: 'application/json' })
    );
  } else if (id === 'gap' && window.__caveduGapState) {
    download(
      'gap-run.json',
      new Blob([JSON.stringify(window.__caveduGapState.buildExport(), null, 2)], { type: 'application/json' })
    );
  } else {
    download(
      id + '.json',
      new Blob([JSON.stringify({ lab: id, parameters: p, metrics, time: t }, null, 2)], { type: 'application/json' })
    );
  }
};

addEventListener('keydown', e => {
  if (id === 'slam' && e.key.startsWith('Arrow')) {
    e.preventDefault();
    s.goal = {
      x: s.x + ({ ArrowLeft: -35, ArrowRight: 35 }[e.key] || 0),
      y: s.y + ({ ArrowUp: -35, ArrowDown: 35 }[e.key] || 0)
    };
  }
});

function loop(now) {
  const dt = running ? Math.min(0.05, (now - last) / 1000) : 0;
  last = now;
  t += dt;
  tick(dt);
  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
