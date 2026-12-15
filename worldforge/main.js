'use strict';

const $ = id => document.getElementById(id);
const cv = $('view');
const ctx = cv.getContext('2d');
const mini = $('mini');
const mc = mini.getContext('2d');

let cfg = { w: 30, d: 20, n: 6, a: 2, r: 12 };
let racks = [];
let arms = [];
let blocks = [];
let bots = [];
let time = 0;
let deliveries = 0;
let contacts = 0;
let run = true;
let showL = true;
let showP = true;
let topView = false;
let yaw = 0.66;
let zoom = 1;
let selected = 0;
let last = 0;
let acc = 0;
let logs = [];
const grid = 0.5;
const rad = 0.37;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

function updateHud() {
  const dot = $('wf-sim-dot');
  const hud = $('wf-sim-hud');
  if (dot) dot.classList.toggle('live', run);
  if (hud) hud.textContent = `${run ? 'LIVE' : 'PAUSED'} · ${cfg.w}×${cfg.d}m · ${cfg.n} AMR`;
}

function log(s) {
  logs.unshift(time.toFixed(1) + 's  ' + s);
  $('log').textContent = logs.slice(0, 12).join('\n');
}

function num(s) {
  const m = { '零': 0, '一': 1, '二': 2, '兩': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9, '十': 10 };
  if (/^\d+$/.test(s)) return +s;
  if (s === '十') return 10;
  if (s.includes('十')) {
    const [a, b] = s.split('十');
    return (a ? m[a] : 1) * 10 + (b ? m[b] : 0);
  }
  return m[s] ?? NaN;
}

function parse() {
  const t = $('prompt').value;
  const dim = t.match(/(\d+(?:\.\d+)?)\s*[×xX*]\s*(\d+(?:\.\d+)?)/);
  const token = '([0-9]+|[零一二兩三四五六七八九十]+)';
  const get = (p, old) => {
    const m = t.match(new RegExp(token + '\\s*(?:台|輛|座|排|個|rows? of)?\\s*(?:' + p + ')', 'i'));
    return m ? num(m[1]) : old;
  };
  const c = {
    w: dim ? +dim[1] : cfg.w,
    d: dim ? +dim[2] : cfg.d,
    n: get('AMRs?|autonomous mobile robots?', cfg.n),
    a: get('機械手臂|robot(?:ic)? arms?', cfg.a),
    r: get('貨架|racks?|shelves', cfg.r)
  };
  for (const k in c) $(k).value = c[k];
  apply();
  $('parse').textContent = `Parsed: ${cfg.w} × ${cfg.d} m · ${cfg.n} AMR · ${cfg.a} arms · ${cfg.r} racks`;
}

function apply() {
  for (const k in cfg) {
    const e = $(k);
    cfg[k] = clamp(Math.round(Number(e.value) || +e.min), +e.min, +e.max);
    e.value = cfg[k];
  }
  init();
}

function rect(x, z, w, d, h, type) {
  return { x, z, w, d, h, type };
}

function all() {
  return racks.concat(arms, blocks);
}

function inside(x, z, o, p = 0) {
  return Math.abs(x - o.x) < o.w / 2 + p && Math.abs(z - o.z) < o.d / 2 + p;
}

function free(x, z, p = rad) {
  return Math.abs(x) < cfg.w / 2 - p && Math.abs(z) < cfg.d / 2 - p && !all().some(o => inside(x, z, o, p));
}

function init() {
  time = deliveries = contacts = 0;
  logs = [];
  racks = [];
  arms = [];
  blocks = [];
  bots = [];
  selected = 0;

  const cols = Math.min(4, Math.max(1, Math.ceil(cfg.r / 3)));
  const rows = Math.ceil(cfg.r / cols);
  const sx = (cfg.w - 6) / cols;
  const sz = (cfg.d - 5) / Math.max(1, rows);

  for (let i = 0; i < cfg.r; i++) {
    const c = i % cols;
    const r = Math.floor(i / cols);
    racks.push(rect(
      -cfg.w / 2 + 3 + sx * (c + 0.5),
      -cfg.d / 2 + 2.5 + sz * (r + 0.5),
      Math.min(4.2, sx * 0.65),
      Math.min(1.05, sz * 0.34),
      2.5,
      'rack'
    ));
  }
  for (let i = 0; i < cfg.a; i++) {
    arms.push(rect(-cfg.w / 2 + 1.25, -cfg.d / 2 + 2 + (cfg.d - 4) * (i + 0.5) / cfg.a, 1.1, 1.1, 1, 'arm'));
  }
  for (let i = 0; i < cfg.n; i++) {
    const z = -cfg.d / 2 + 1.15 + (cfg.d - 2.3) * (i + 0.5) / cfg.n;
    const b = { id: i, x: cfg.w / 2 - 1.15, z, heading: Math.PI, path: [], goal: null, wait: 0, status: 'ROUTING', count: 0, vel: 0 };
    if (!free(b.x, b.z) || bots.some(o => dist(b, o) < rad * 2 + 0.1)) {
      const p = pick(b);
      b.x = p.x;
      b.z = p.z;
    }
    bots.push(b);
  }
  bots.forEach(assign);
  log('World initialized');
  updateUI();
  updateHud();
  window.dispatchEvent(new Event('world-reset'));
}

function pick(b) {
  for (let i = 0; i < 400; i++) {
    const x = (Math.random() - 0.5) * (cfg.w - 2);
    const z = (Math.random() - 0.5) * (cfg.d - 2);
    if (free(x, z, rad + 0.1) && (!b || dist(b, { x, z }) > 3) && !bots.some(o => dist(o, { x, z }) < 0.9)) {
      return { x, z };
    }
  }
  return { x: cfg.w / 2 - 1, z: 0 };
}

function route(start, goal) {
  const nx = Math.floor(cfg.w / grid);
  const nz = Math.floor(cfg.d / grid);
  const to = (x, z) => [
    clamp(Math.round((x + cfg.w / 2) / grid - 0.5), 0, nx - 1),
    clamp(Math.round((z + cfg.d / 2) / grid - 0.5), 0, nz - 1)
  ];
  const pos = (x, z) => ({ x: (x + 0.5) * grid - cfg.w / 2, z: (z + 0.5) * grid - cfg.d / 2 });
  const [sx, sz] = to(start.x, start.z);
  const [gx, gz] = to(goal.x, goal.z);
  const key = (x, z) => z * nx + x;
  const sk = key(sx, sz);
  const gk = key(gx, gz);
  const cost = new Map([[sk, 0]]);
  const parent = new Map();
  const open = [{ x: sx, z: sz, f: 0 }];
  const closed = new Set();

  while (open.length) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (open[i].f < open[bi].f) bi = i;
    const q = open.splice(bi, 1)[0];
    let k = key(q.x, q.z);
    if (closed.has(k)) continue;
    closed.add(k);
    if (k === gk) {
      const path = [];
      while (k !== sk) {
        path.push(pos(k % nx, Math.floor(k / nx)));
        k = parent.get(k);
      }
      return path.reverse();
    }
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const x = q.x + dx;
      const z = q.z + dz;
      if (x < 0 || z < 0 || x >= nx || z >= nz) continue;
      const p = pos(x, z);
      if (!free(p.x, p.z, rad + 0.12)) continue;
      if (dx && dz) {
        const a = pos(q.x + dx, q.z);
        const b = pos(q.x, q.z + dz);
        if (!free(a.x, a.z, rad + 0.12) || !free(b.x, b.z, rad + 0.12)) continue;
      }
      const kk = key(x, z);
      const ng = cost.get(k) + Math.hypot(dx, dz);
      if (ng < (cost.get(kk) ?? Infinity)) {
        cost.set(kk, ng);
        parent.set(kk, k);
        open.push({ x, z, f: ng + Math.hypot(x - gx, z - gz) });
      }
    }
  }
  return [];
}

function assign(b) {
  for (let i = 0; i < 12; i++) {
    const g = pick(b);
    const p = route(b, g);
    if (p.length) {
      b.goal = p[p.length - 1];
      b.path = p;
      b.status = 'MOVING';
      b.wait = 0;
      return;
    }
  }
  b.goal = null;
  b.path = [];
  b.status = 'WAITING';
}

function step(dt) {
  time += dt;
  const order = bots.slice().sort((a, b) => b.wait - a.wait || a.id - b.id);
  for (const b of order) {
    b.vel = 0;
    if (b.failed) {
      b.status = 'OFFLINE';
      continue;
    }
    if (!b.path.length) {
      if (b.goal && dist(b, b.goal) < 0.2) {
        deliveries++;
        b.count++;
        log('AMR-' + (b.id + 1) + ' delivery complete');
      }
      assign(b);
      continue;
    }
    const p = b.path[0];
    const dx = p.x - b.x;
    const dz = p.z - b.z;
    const dd = Math.hypot(dx, dz);
    if (dd < 0.06) {
      b.path.shift();
      continue;
    }
    const s = Math.min(dd, 1.2 * dt);
    const x = b.x + dx / dd * s;
    const z = b.z + dz / dd * s;
    b.heading = Math.atan2(dz, dx);
    if (free(x, z) && !bots.some(o => o !== b && Math.hypot(o.x - x, o.z - z) < rad * 2 + 0.10)) {
      b.x = x;
      b.z = z;
      b.status = 'MOVING';
      b.wait = 0;
      b.vel = s / dt;
    } else {
      b.status = 'YIELDING';
      b.wait += dt;
      if (b.wait > 2.2 + b.id * 0.08) {
        assign(b);
        log('AMR-' + (b.id + 1) + ' rerouted');
      }
    }
  }
  for (let i = 0; i < bots.length; i++) {
    for (let j = i + 1; j < bots.length; j++) {
      if (dist(bots[i], bots[j]) < rad * 2 - 0.01) contacts++;
    }
  }
}

function rays(b) {
  const out = [];
  for (let i = 0; i < 48; i++) {
    const ang = i * Math.PI * 2 / 48;
    const dx = Math.cos(ang);
    const dz = Math.sin(ang);
    let r = 5;
    for (let t = 0.15; t <= 5; t += 0.075) {
      const x = b.x + dx * t;
      const z = b.z + dz * t;
      if (!free(x, z, 0) || bots.some(o => o !== b && Math.hypot(o.x - x, o.z - z) < rad)) {
        r = t;
        break;
      }
    }
    out.push({ x: b.x + dx * r, z: b.z + dz * r, r });
  }
  return out;
}

let W, H, scale;

function resize() {
  const r = cv.getBoundingClientRect();
  const dp = Math.min(2, devicePixelRatio || 1);
  W = r.width;
  H = r.height;
  cv.width = Math.round(W * dp);
  cv.height = Math.round(H * dp);
  ctx.setTransform(dp, 0, 0, dp, 0, 0);

  const mr = mini.getBoundingClientRect();
  mini.width = Math.round(mr.width * dp);
  mini.height = Math.round(mr.height * dp);
  mc.setTransform(dp, 0, 0, dp, 0, 0);
}

function project(x, z, y = 0) {
  const a = topView ? 0 : yaw;
  const u = x * Math.cos(a) - z * Math.sin(a);
  const v = x * Math.sin(a) + z * Math.cos(a);
  return [W / 2 + u * scale, H * 0.52 + v * scale * (topView ? 1 : 0.49) - y * scale * 0.87];
}

function poly(points, fill, stroke) {
  ctx.beginPath();
  points.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)));
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 0.75;
    ctx.stroke();
  }
}

function line(a, b, c, width = 1) {
  ctx.beginPath();
  ctx.moveTo(...a);
  ctx.lineTo(...b);
  ctx.strokeStyle = c;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.stroke();
}

function cube(x, z, w, d, h, col, base = 0) {
  const p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => project(x + a * w / 2, z + b * d / 2, base));
  const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => project(x + a * w / 2, z + b * d / 2, base + (topView ? 0 : h)));
  if (!topView) {
    const sides = [0, 1, 2, 3].sort((i, j) => (p[i][1] + p[(i + 1) % 4][1]) - (p[j][1] + p[(j + 1) % 4][1]));
    for (const i of sides) {
      const j = (i + 1) % 4;
      poly([p[i], p[j], q[j], q[i]], col[i % 2 + 1], 'rgba(8, 15, 23, 0.7)');
    }
  }
  poly(q, col[0], 'rgba(148, 184, 209, 0.2)');
}

function draw() {
  ctx.clearRect(0, 0, W, H);
  scale = Math.min(W / (Math.hypot(cfg.w, cfg.d) + 3), H / (topView ? cfg.d + 5 : Math.hypot(cfg.w, cfg.d) * 0.55 + 7)) * zoom;
  const w = cfg.w / 2;
  const d = cfg.d / 2;

  // Studio floor slab
  poly([project(-w, -d), project(w, -d), project(w, d), project(-w, d)], '#132230', 'rgba(148, 184, 209, 0.42)');
  for (let x = Math.ceil(-w); x <= w; x++) {
    line(project(x, -d), project(x, d), x % 5 === 0 ? 'rgba(148, 184, 209, 0.18)' : 'rgba(148, 184, 209, 0.07)', x % 5 === 0 ? 0.85 : 0.5);
  }
  for (let z = Math.ceil(-d); z <= d; z++) {
    line(project(-w, z), project(w, z), z % 5 === 0 ? 'rgba(148, 184, 209, 0.18)' : 'rgba(148, 184, 209, 0.07)', z % 5 === 0 ? 0.85 : 0.5);
  }
  for (const x of [-w + 0.7, w - 0.7]) {
    line(project(x, -d + 0.5), project(x, d - 0.5), 'rgba(245, 158, 11, 0.52)', 1.25);
  }

  if (showP) {
    for (const b of bots) {
      let prev = project(b.x, b.z, 0.04);
      for (const p of b.path) {
        const q = project(p.x, p.z, 0.04);
        line(prev, q, b.id === selected ? 'rgba(169, 236, 112, 0.85)' : 'rgba(169, 236, 112, 0.25)', b.id === selected ? 2 : 0.9);
        prev = q;
      }
      if (b.goal) {
        const q = project(b.goal.x, b.goal.z, 0.05);
        ctx.strokeStyle = b.id === selected ? '#a9ec70' : 'rgba(169, 236, 112, 0.5)';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(q[0] - 3, q[1] - 3, 6, 6);
      }
    }
  }

  if (showL && bots[selected]) {
    const b = bots[selected];
    const rr = rays(b);
    poly(rr.map(p => project(p.x, p.z, 0.03)), 'rgba(56, 189, 248, 0.08)', 'rgba(56, 189, 248, 0.35)');
    for (const p of rr) {
      line(project(b.x, b.z, 0.04), project(p.x, p.z, 0.04), 'rgba(56, 189, 248, 0.24)', 0.65);
    }
  }

  const objects = all()
    .concat(bots.map(b => ({ ...b, type: 'bot' })))
    .sort((a, b) => project(a.x, a.z)[1] - project(b.x, b.z)[1]);

  for (const o of objects) {
    if (o.type === 'rack') {
      cube(o.x, o.z, o.w, o.d, 0.13, ['#788a99', '#4c5f70', '#384a59']);
      for (let k = 0; k < 3; k++) {
        const h = 0.25 + k * 0.88;
        cube(o.x, o.z, o.w, o.d, 0.10, ['#9db2c0', '#637887', '#4d6170'], h);
        const n = Math.max(1, Math.floor(o.w / 0.8));
        for (let j = 0; j < n; j++) {
          const x = o.x - o.w / 2 + (j + 0.5) * o.w / n;
          cube(x, o.z, o.w / n * 0.76, o.d * 0.75, 0.55, ['#e2a862', '#b37b42', '#8f5d32'], h + 0.11);
        }
      }
      for (const x of [-1, 1]) {
        for (const z of [-1, 1]) {
          cube(o.x + x * (o.w / 2 - 0.07), o.z + z * (o.d / 2 - 0.07), 0.10, 0.10, 2.6, ['#8ea4b3', '#465e70', '#354b5c']);
        }
      }
    } else if (o.type === 'arm') {
      cube(o.x, o.z, 1.1, 1.1, 0.32, ['#7b8f9e', '#465a6b', '#354859']);
      const p = project(o.x, o.z, 0.32);
      const q = project(o.x + 0.32 * Math.cos(time), o.z + 0.32 * Math.sin(time), 1.55);
      const r = project(o.x + 0.7 * Math.cos(time), o.z + 0.7 * Math.sin(time), 1.0);
      line(p, q, '#f59e0b', 7);
      line(q, r, '#fbbf24', 5.5);
      ctx.fillStyle = '#eef4f8';
      ctx.beginPath();
      ctx.arc(...q, 3.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (o.type === 'block') {
      cube(o.x, o.z, o.w, o.d, o.h, ['#f87171', '#b94a4a', '#8c353a']);
    } else {
      const col = o.failed
        ? ['#f87171', '#b94a4a', '#8c353a']
        : o.id === selected
          ? ['#c4f89a', '#6eb84b', '#4d8a34']
          : ['#a9ec70', '#589c45', '#3e7334'];
      cube(o.x, o.z, 0.7, 0.7, 0.28, col);
      const p = project(o.x, o.z, 0.36);
      const q = project(o.x + 0.38 * Math.cos(o.heading), o.z + 0.38 * Math.sin(o.heading), 0.36);
      line(p, q, '#eef4f8', 2);
      ctx.font = 'bold 10px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = '#eef4f8';
      ctx.textAlign = 'center';
      ctx.fillText(String(o.id + 1).padStart(2, '0'), p[0], p[1] - 8);
    }
  }

  ctx.font = '11px "JetBrains Mono", ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#93a7b8';
  const p = project(0, d + 0.8);
  ctx.fillText(`${cfg.w} m × ${cfg.d} m`, ...p);
  drawMini();
}

function drawMini() {
  const w = mini.clientWidth;
  const h = mini.clientHeight;
  const s = Math.min((w - 10) / cfg.w, (h - 10) / cfg.d);
  const X = x => w / 2 + x * s;
  const Z = z => h / 2 + z * s;
  mc.clearRect(0, 0, w, h);
  mc.strokeStyle = 'rgba(148, 184, 209, 0.45)';
  mc.strokeRect(X(-cfg.w / 2), Z(-cfg.d / 2), cfg.w * s, cfg.d * s);
  for (const o of all()) {
    mc.fillStyle = o.type === 'block' ? '#f87171' : o.type === 'arm' ? '#f59e0b' : '#64798a';
    mc.fillRect(X(o.x - o.w / 2), Z(o.z - o.d / 2), o.w * s, o.d * s);
  }
  for (const b of bots) {
    mc.fillStyle = b.failed ? '#f87171' : b.id === selected ? '#ffffff' : '#a9ec70';
    mc.beginPath();
    mc.arc(X(b.x), Z(b.z), b.id === selected ? 3.2 : 2.4, 0, Math.PI * 2);
    mc.fill();
  }
}

function updateUI() {
  $('clock').textContent = time.toFixed(1);
  $('done').textContent = deliveries;
  $('wait').textContent = bots.filter(b => b.status !== 'MOVING').length;
  $('hits').textContent = contacts;
  $('fleet').innerHTML = bots
    .map(b => `<div class="bot ${b.id === selected ? 'sel' : ''}" data-id="${b.id}">AMR-${String(b.id + 1).padStart(2, '0')} <span>${b.status}</span><br><small>${b.count} jobs · ${b.vel.toFixed(1)} m/s</small></div>`)
    .join('');
  const b = bots[selected];
  if (b) {
    const rr = rays(b);
    $('sensor').textContent = `AMR-${b.id + 1} · 360° / 48 rays · range 5 m · nearest ${Math.min(...rr.map(p => p.r)).toFixed(2)} m · pos (${b.x.toFixed(2)}, ${b.z.toFixed(2)}) m`;
  }
}

function loop(t) {
  const dt = Math.min(0.1, (t - last) / 1000 || 0);
  last = t;
  if (run) {
    acc += dt * +$('speed').value;
    while (acc >= 0.04) {
      step(0.04);
      acc -= 0.04;
    }
  }
  draw();
  if (Math.floor(t / 250) !== Math.floor((t - dt * 1000) / 250)) updateUI();
  requestAnimationFrame(loop);
}

$('generate').onclick = parse;
$('apply').onclick = apply;
$('reset').onclick = init;
$('play').onclick = () => {
  run = !run;
  $('play').textContent = run ? 'Ⅱ 暫停' : '▶ 繼續';
  $('play').classList.toggle('on', run);
  updateHud();
};
$('top').onclick = () => { topView = true; zoom = 1; };
$('orbit').onclick = () => { topView = false; zoom = 1; };
$('lidar').onclick = () => { $('lidar').classList.toggle('on', showL = !showL); };
$('paths').onclick = () => { $('paths').classList.toggle('on', showP = !showP); };
$('speed').oninput = () => { $('speedlabel').textContent = $('speed').value + '×'; };
$('fleet').onclick = e => {
  const q = e.target.closest('[data-id]');
  if (q) {
    selected = +q.dataset.id;
    updateUI();
  }
};
$('block').onclick = () => {
  const candidates = bots.filter(b => b.path.length > 4).map(b => b.path[4]);
  for (let i = 0; i < 100; i++) candidates.push(pick(null));
  const p = candidates.find(p => free(p.x, p.z, 0.65) && !bots.some(b => dist(p, b) < 1.3));
  if (!p) {
    log('No safe obstacle position');
    return;
  }
  blocks.push(rect(p.x, p.z, 0.85, 0.85, 0.9, 'block'));
  for (const b of bots) {
    if (b.goal) {
      b.path = route(b, b.goal);
      if (!b.path.length) assign(b);
    }
  }
  log('Obstacle inserted; fleet replanned');
  window.dispatchEvent(new Event('world-reset'));
};

let drag = null;
cv.onpointerdown = e => {
  drag = { x: e.clientX, yaw };
  cv.setPointerCapture(e.pointerId);
};
cv.onpointermove = e => {
  if (drag && !topView) yaw = drag.yaw + (e.clientX - drag.x) * 0.009;
};
cv.onpointerup = cv.onpointercancel = () => { drag = null; };
cv.onwheel = e => {
  e.preventDefault();
  zoom = clamp(zoom * Math.exp(-e.deltaY * 0.001), 0.6, 2.5);
};

function download(name, data, mime = 'text/plain') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type: mime }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function scene() {
  return {
    schema: 'worldforge.sim.v1',
    units: 'meters',
    upAxis: 'Z',
    width: cfg.w,
    depth: cfg.d,
    gravity: [0, 0, -9.81],
    objects: all().map((o, i) => ({
      id: o.type + '_' + i,
      position: [o.x, o.z, o.h / 2],
      size: [o.w, o.d, o.h],
      type: o.type,
      collision: 'box',
      static: true
    })),
    robots: bots.map(b => ({
      id: 'AMR_' + b.id,
      position: [b.x, b.z, 0.15],
      radius: rad,
      height: 0.3,
      heading: b.heading,
      mass: 35,
      maxSpeed: 1.2,
      collision: 'cylinder',
      lidar: { rays: 48, range: 5, fov: 360 }
    }))
  };
}

$('json').onclick = () => download('worldforge-scene.json', JSON.stringify(scene(), null, 2), 'application/json');

function usd() {
  const s = scene();
  const f = n => Number(n).toFixed(4);
  const v = a => '(' + a.map(f).join(', ') + ')';
  let str = '#usda 1.0\n(\n    defaultPrim = "World"\n    metersPerUnit = 1\n    upAxis = "Z"\n)\ndef Xform "World" {\n    def PhysicsScene "Physics" {\n        vector3f physics:gravityDirection = (0, 0, -1)\n        float physics:gravityMagnitude = 9.81\n    }\n';
  function cub(name, p, size, color) {
    return `    def Cube "${name}" (prepend apiSchemas = ["PhysicsCollisionAPI"]) {\n        double size = 1\n        double3 xformOp:translate = ${v(p)}\n        double3 xformOp:scale = ${v(size)}\n        uniform token[] xformOpOrder = ["xformOp:translate", "xformOp:scale"]\n        color3f[] primvars:displayColor = [${v(color)}]\n    }\n`;
  }
  str += cub('Floor', [0, 0, -0.1], [s.width, s.depth, 0.2], [0.25, 0.31, 0.35]);
  for (const o of s.objects) {
    str += cub(o.id, o.position, o.size, o.type === 'block' ? [0.8, 0.2, 0.2] : o.type === 'arm' ? [0.8, 0.5, 0.1] : [0.6, 0.4, 0.2]);
  }
  for (const b of s.robots) {
    str += `    def Cylinder "${b.id}" (prepend apiSchemas = ["PhysicsCollisionAPI", "PhysicsRigidBodyAPI", "PhysicsMassAPI"]) {\n        double radius = ${b.radius}\n        double height = ${b.height}\n        uniform token axis = "Z"\n        double3 xformOp:translate = ${v(b.position)}\n        uniform token[] xformOpOrder = ["xformOp:translate"]\n        float physics:mass = ${b.mass}\n        color3f[] primvars:displayColor = [(0.2, 0.8, 0.5)]\n    }\n`;
  }
  return str + '}\n';
}

$('usd').onclick = () => download('worldforge.usda', usd());

$('isaac').onclick = () => download(
  'worldforge_isaac.py',
  `# Run with Isaac Sim's python.sh / python.bat.\n# Export worldforge.usda into the same directory first.\nfrom pathlib import Path\nfrom isaacsim import SimulationApp\napp = SimulationApp({"headless": False})\ntry:\n    import omni.usd\n    from isaacsim.core.api import World\n    stage_path = Path(__file__).with_name("worldforge.usda")\n    if not stage_path.exists():\n        raise FileNotFoundError(stage_path)\n    omni.usd.get_context().open_stage(str(stage_path))\n    while omni.usd.get_context().is_stage_loading():\n        app.update()\n    world = World(stage_units_in_meters=1.0, physics_prim_path="/World/Physics")\n    world.reset()\n    while app.is_running():\n        world.step(render=True)\nfinally:\n    app.close()\n# Geometry / rigid-body preview only. Add articulation, sensors and navigation separately.\n`
);

window.worldforge = {
  get cfg() { return cfg; },
  get objects() { return all(); },
  get bots() { return bots; },
  get time() { return time; },
  get selected() { return selected; },
  get lidar() { return showL; },
  get paths() { return showP; },
  get running() { return run; },
  rays,
  scene,
  log
};

$('fail').onclick = () => {
  const b = bots[selected];
  if (!b) return;
  b.failed = !b.failed;
  b.status = b.failed ? 'OFFLINE' : 'ROUTING';
  if (!b.failed) assign(b);
  log(`AMR-${b.id + 1} ${b.failed ? 'offline' : 'restored'}`);
  updateUI();
};

$('llm').onclick = async () => {
  try {
    const u = new URL($('endpoint').value);
    if (u.protocol !== 'https:' && u.hostname !== 'localhost') throw Error('Use HTTPS');
    const res = await fetch(u, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: $('prompt').value, current: cfg })
    });
    if (!res.ok) throw Error('HTTP ' + res.status);
    const data = await res.json();
    for (const k of Object.keys(cfg)) {
      if (!Number.isFinite(data[k])) throw Error('Invalid planner field ' + k);
    }
    for (const k of Object.keys(cfg)) $(k).value = data[k];
    apply();
    log('External planner applied');
  } catch (e) {
    log('Planner error: ' + e.message);
  }
};

$('batch').onclick = async () => {
  if (window.benchmarking) return;
  window.benchmarking = true;
  const was = run;
  run = false;
  const rows = [];
  try {
    for (let trial = 0; trial < 5; trial++) {
      init();
      for (let i = 0; i < 750; i++) step(0.04);
      rows.push({ trial: trial + 1, seconds: time, deliveries, contacts });
      $('engineStatus').textContent = `Benchmark ${trial + 1}/5`;
      await new Promise(r => setTimeout(r, 0));
    }
    download('benchmark.json', JSON.stringify(rows, null, 2), 'application/json');
    $('engineStatus').textContent = '5 × 30 s benchmark exported; randomized navigation goals';
  } finally {
    init();
    run = was;
    window.benchmarking = false;
    updateHud();
  }
};

window.addEventListener('resize', resize);
init();
resize();
requestAnimationFrame(loop);
