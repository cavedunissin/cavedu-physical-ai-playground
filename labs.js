const id = new URLSearchParams(location.search).get('id') || 'arm';
const lab = LABS.find(l => l.id === id) || LABS[2];
const $ = s => document.getElementById(s);
const c = $('view');
const g = c.getContext('2d');
const W = 800;
const H = 480;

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
    case 'slam':
      slider('speed', '移動速度', 20, 120, 5, 70);
      slider('range', '感測距離', 50, 250, 10, 170);
      action('清除地圖', () => s.map.fill(0));
      note('點選目的地或使用鍵盤方向鍵移動。以已知模擬姿態整合測距射線，屬於佔據網格建圖，非完整 SLAM 定位。');
      c.onpointerdown = e => { s.goal = pos(e); };
      break;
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
      note('簡化彎道追蹤與前方障礙距離自動煞車（AEB）控制模型，非正式自駕系統。');
      break;
    case 'human':
      slider('lean', '軀幹傾角（度）', -45, 45, 1, 0);
      slider('knee', '膝關節彎曲（度）', 0, 65, 1, 15);
      slider('arm', '手臂抬升（度）', -70, 70, 1, 0);
      action('中立姿勢', () => {
        setSlider('lean', 0);
        setSlider('knee', 0);
        setSlider('arm', 0);
      });
      note('平面靜態關節模型，即時計算加權質心（COM）投影與足部支撐多邊形裕度。');
      break;
    case 'drone':
    case 'gap':
      slider('kp', '比例增益 Kp', 0, 15, 0.2, 4);
      slider('kd', '微分增益 Kd', 0, 10, 0.2, 2);
      slider('target', '目標高度（m）', 1, 8, 0.5, 5);
      slider('mass', '質量倍率', 0.5, 3, 0.1, 1.6);
      action('施加擾動', () => { s.v += 3; s.v2 -= 3; });
      note('垂直質點數值模擬，包含 PD 回饋、推力上限與空氣阻力。Sim2Real 比較兩個不同參數系統之軌跡差異。');
      break;
    case 'factory':
      slider('arrival', '任務抵達率（件／秒）', 0.2, 3, 0.1, 1);
      slider('policy', '派工（0 輪詢，1 最短佇列）', 0, 1, 1, 1);
      action('切換工作站 2 故障', () => { s.fail = !s.fail; });
      note('離散事件生產佇列模型，即時比較設備故障時輪詢與最短佇列派工的產能影響。');
      break;
  }
}

function makeRobot() {
  return { x: rand(40, 760), y: rand(40, 440), gx: rand(40, 760), gy: rand(40, 440) };
}

const walls = [
  { x: 190, y: 80, w: 40, h: 300 },
  { x: 380, y: 0, w: 40, h: 210 },
  { x: 570, y: 240, w: 40, h: 240 }
];

const hit = (x, y, r = 0) =>
  x < r || x > W - r || y < r || y > H - r ||
  walls.some(a => x > a.x - r && x < a.x + a.w + r && y > a.y - r && y < a.y + a.h + r);

function reset() {
  t = 0;
  metrics = {};
  s = {
    sign: 1,
    target: { x: 570, y: 180 },
    x: 80,
    y: 240,
    goal: { x: 80, y: 240 },
    map: new Uint8Array(40 * 24),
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
    vel: 0,
    obstacle: 580,
    z: 0,
    v: 0,
    z2: 0,
    v2: 0,
    history: [],
    queue: [0, 0, 0],
    work: [0, 0, 0],
    arr: 0,
    done: 0,
    fail: false,
    rr: 0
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
      const dx = s.goal.x - s.x;
      const dy = s.goal.y - s.y;
      const d = Math.hypot(dx, dy);
      if (d > 2) {
        const v = Math.min(d, p.speed * dt);
        const X = s.x + dx / d * v;
        const Y = s.y + dy / d * v;
        if (!hit(X, Y, 9)) {
          s.x = X;
          s.y = Y;
        }
      }
      const rayPts = [];
      for (let i = 0; i < 72; i++) {
        const a = i * 2 * Math.PI / 72;
        let endX = s.x;
        let endY = s.y;
        for (let r = 0; r < p.range; r += 5) {
          const X = s.x + r * Math.cos(a);
          const Y = s.y + r * Math.sin(a);
          endX = X;
          endY = Y;
          if (X < 0 || X >= W || Y < 0 || Y >= H) break;
          const k = Math.floor(Y / 20) * 40 + Math.floor(X / 20);
          if (hit(X, Y)) {
            s.map[k] = 2;
            break;
          }
          if (s.map[k] !== 2) s.map[k] = 1;
        }
        rayPts.push([endX, endY]);
      }

      for (let i = 0; i < s.map.length; i++) {
        if (s.map[i]) {
          rect(
            (i % 40) * 20 + 1,
            Math.floor(i / 40) * 20 + 1,
            18,
            18,
            s.map[i] === 2 ? 'rgba(245, 158, 11, 0.55)' : 'rgba(56, 189, 248, 0.16)'
          );
        }
      }

      // Soft LiDAR scan fan
      g.beginPath();
      rayPts.forEach(([rx, ry], idx) => (idx ? g.lineTo(rx, ry) : g.moveTo(rx, ry)));
      g.closePath();
      g.fillStyle = 'rgba(56, 189, 248, 0.08)';
      g.fill();
      g.strokeStyle = 'rgba(56, 189, 248, 0.35)';
      g.lineWidth = 1;
      g.stroke();

      for (const a of walls) {
        roundRect(a.x, a.y, a.w, a.h, 4, 'rgba(30, 48, 66, 0.72)', 'rgba(148, 184, 209, 0.45)', 1.2);
      }

      // Goal & robot
      if (d > 6) {
        g.save();
        g.setLineDash([4, 4]);
        line(s.x, s.y, s.goal.x, s.goal.y, 'rgba(238, 244, 248, 0.35)', 1.2);
        g.restore();
      }
      ring(s.goal.x, s.goal.y, 8, 'rgba(238, 244, 248, 0.6)', 1.2);
      dot(s.goal.x, s.goal.y, 3.5, '#eef4f8');

      ring(s.x, s.y, 15, 'rgba(169, 236, 112, 0.25)', 2);
      dot(s.x, s.y, 9, '#a9ec70');
      dot(s.x, s.y, 3, '#070b10');

      metrics = {
        '已知網格': s.map.filter(v => v > 0).length + '/' + s.map.length,
        '佔據網格': s.map.filter(v => v === 2).length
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
      const gap = s.obstacle - s.carx - 25;
      const desired = s.obstacle >= s.carx ? Math.min(p.speed, Math.max(0, gap * 2)) : p.speed;
      s.vel += clamp(desired - s.vel, -120 * dt, 70 * dt);
      s.carx += s.vel * dt;
      s.cary += (center(s.carx) - s.cary) * Math.min(1, p.gain * dt);
      if (s.carx > 790) {
        s.carx = 20;
        s.cary = center(20);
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

      // Forward radar beam
      if (gap > 0) {
        line(s.carx + 14, s.cary, s.carx + Math.max(0, gap), s.cary, gap < 80 ? 'rgba(248, 113, 113, 0.7)' : 'rgba(56, 189, 248, 0.65)', 2);
      }

      // Obstacle & vehicle
      roundRect(s.obstacle, center(s.obstacle) - 18, 20, 36, 5, '#f87171', '#fecaca', 1.2);
      roundRect(s.carx - 14, s.cary - 10, 28, 20, 6, '#a9ec70', '#eef4f8', 1.2);
      dot(s.carx + 10, s.cary - 5, 2, '#fff');
      dot(s.carx + 10, s.cary + 5, 2, '#fff');

      metrics = {
        '速度': s.vel.toFixed(1) + ' px/s',
        '橫向誤差': Math.abs(s.cary - center(s.carx)).toFixed(1) + ' px',
        '障礙距離': gap.toFixed(1) + ' px'
      };
      break;
    }

    case 'human': {
      const rad = Math.PI / 180;
      const k = p.knee * rad;
      const a = p.lean * rad;
      const b = p.arm * rad;
      const ank = { x: 400, y: 405 };
      const knee = { x: 400 + 85 * Math.sin(k), y: 405 - 85 * Math.cos(k) };
      const hip = { x: knee.x - 85 * Math.sin(k * 0.8), y: knee.y - 85 * Math.cos(k * 0.8) };
      const head = { x: hip.x + 125 * Math.sin(a), y: hip.y - 125 * Math.cos(a) };
      const shoulder = { x: hip.x + 95 * Math.sin(a), y: hip.y - 95 * Math.cos(a) };
      const hand = { x: shoulder.x + 90 * Math.sin(b), y: shoulder.y + 90 * Math.cos(b) };
      const com = (ank.x * 5 + knee.x * 15 + hip.x * 35 + head.x * 35 + hand.x * 10) / 100;
      const balanced = Math.abs(com - 400) <= 35;

      // Ground & support zone
      line(160, 418, 640, 418, 'rgba(148, 184, 209, 0.28)', 2);
      roundRect(365, 412, 70, 10, 5, balanced ? 'rgba(169, 236, 112, 0.85)' : 'rgba(248, 113, 113, 0.85)');

      // COM plumb line
      g.save();
      g.setLineDash([5, 5]);
      line(com, 90, com, 415, balanced ? '#f59e0b' : '#f87171', 2);
      g.restore();
      dot(com, 415, 5, balanced ? '#f59e0b' : '#f87171');
      text(com + 8, 108, 'COM', balanced ? '#f59e0b' : '#f87171', '11px "JetBrains Mono", monospace');

      // Links
      line(ank.x, ank.y, knee.x, knee.y, '#38bdf8', 15);
      line(knee.x, knee.y, hip.x, hip.y, '#38bdf8', 18);
      line(hip.x, hip.y, head.x, head.y, '#a9ec70', 22);
      line(shoulder.x, shoulder.y, hand.x, hand.y, '#c7f5a3', 11);

      for (const j of [ank, knee, hip, shoulder]) {
        dot(j.x, j.y, 7, '#0c1520');
        ring(j.x, j.y, 7, '#eef4f8', 2);
      }
      dot(head.x, head.y, 20, '#dbe8f1');
      ring(head.x, head.y, 20, '#38bdf8', 2);

      metrics = {
        '重心投影': com.toFixed(1),
        '支撐裕度': (35 - Math.abs(com - 400)).toFixed(1),
        '靜態平衡': balanced ? '範圍內' : '範圍外'
      };
      break;
    }

    case 'drone':
    case 'gap': {
      function integrate(z, v, m, drag) {
        const u = clamp(9.81 + p.kp * (p.target - z) - p.kd * v, 0, 35);
        const acc = u / m - 9.81 - drag * v / m;
        v += acc * dt;
        z += v * dt;
        if (z < 0) {
          z = 0;
          v = Math.max(0, v);
        }
        return [z, v];
      }

      [s.z, s.v] = integrate(s.z, s.v, id === 'gap' ? 1 : p.mass, 0.25);
      [s.z2, s.v2] = integrate(s.z2, s.v2, p.mass, 1);

      if (dt && Math.floor(t * 10) !== Math.floor((t - dt) * 10)) {
        s.history.push([s.z, s.z2]);
        if (s.history.length > 240) s.history.shift();
      }

      const Y = z => 430 - z * 42;
      line(40, 430, 760, 430, 'rgba(148, 184, 209, 0.25)', 1.5);
      g.save();
      g.setLineDash([6, 5]);
      line(40, Y(p.target), 760, Y(p.target), '#f59e0b', 1.8);
      g.restore();
      text(46, Y(p.target) - 8, `TARGET ${p.target.toFixed(1)} m`, '#f59e0b', '11px "JetBrains Mono", monospace');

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
        text(200, 464, '● 系統 B（質量／阻力偏移）', '#38bdf8', '12px "Noto Sans TC", sans-serif');
      }

      metrics = {
        '系統 A 高度': s.z.toFixed(2) + ' m',
        '系統 A 誤差': (p.target - s.z).toFixed(2) + ' m',
        ...(id === 'gap'
          ? { '系統 B 高度': s.z2.toFixed(2) + ' m', '環境差異': Math.abs(s.z - s.z2).toFixed(2) + ' m' }
          : { '速度': s.v.toFixed(2) + ' m/s' })
      };
      break;
    }

    case 'factory': {
      s.arr += dt * p.arrival;
      while (s.arr >= 1) {
        s.arr--;
        const avail = [0, 1, 2].filter(i => i !== 1 || !s.fail);
        const pickIdx = p.policy
          ? avail.reduce((a, b) => (s.queue[a] <= s.queue[b] ? a : b))
          : avail[s.rr++ % avail.length];
        s.queue[pickIdx]++;
      }

      for (let i = 0; i < 3; i++) {
        const failed = i === 1 && s.fail;
        if (s.queue[i] && !failed) {
          s.work[i] += dt * [0.65, 1, 0.85][i];
          if (s.work[i] >= 1) {
            s.work[i] -= 1;
            s.queue[i]--;
            s.done++;
          }
        }
        const y = 84 + i * 124;
        roundRect(
          450, y, 165, 88, 10,
          failed ? 'rgba(248, 113, 113, 0.16)' : 'rgba(17, 27, 38, 0.9)',
          failed ? 'rgba(248, 113, 113, 0.65)' : 'rgba(148, 184, 209, 0.3)',
          1.4
        );
        text(466, y + 28, `工作站 ${i + 1}${failed ? ' · FAULT' : ''}`, failed ? '#fca5a5' : '#eef4f8', '600 13px "Noto Sans TC", sans-serif');
        roundRect(466, y + 48, 130, 12, 6, 'rgba(255, 255, 255, 0.08)');
        roundRect(466, y + 48, Math.max(0, 130 * s.work[i]), 12, 6, failed ? '#f87171' : '#a9ec70');

        for (let j = 0; j < Math.min(s.queue[i], 12); j++) {
          roundRect(416 - j * 28, y + 32, 22, 22, 5, 'rgba(56, 189, 248, 0.85)', 'rgba(238, 244, 248, 0.3)', 1);
        }
        text(632, y + 50, `佇列：${s.queue[i]}`, '#93a7b8', '13px "JetBrains Mono", monospace');
      }

      metrics = {
        '完成任務': s.done,
        '待處理任務': s.queue.reduce((a, b) => a + b, 0),
        '每分鐘產量': (s.done / Math.max(1, t) * 60).toFixed(1),
        '工作站 2': s.fail ? '故障' : '正常'
      };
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
