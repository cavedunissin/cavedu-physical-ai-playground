const $ = id => document.getElementById(id);
let mode = new URLSearchParams(location.search).get('mode') || 'thermal';
const canvas = $('field');
const ctx = canvas.getContext('2d');

const names = {
  air: ['氣流模擬', '觀察導流板與設備周圍的速度場與流向偏折。'],
  thermal: ['廠房熱流數位孿生原型', '觀察發熱機櫃陣列周圍的純量對流與擴散。'],
  hvac: ['空調配置比較', '在非對稱隔間內，使用相同初始條件比較左右送風配置。'],
  wind: ['虛擬風洞', '觀察圓柱障礙物周圍的速度場與尾流。'],
  fan: ['風扇吹房間', '左側一台風扇把風吹進有隔間與發熱機櫃的房間：看流線怎麼繞、哪個角落是吹不到的死角。']
};

$('title').textContent = (names[mode] || names.thermal)[0];
$('intro').textContent = (names[mode] || names.thermal)[1];
$('view').value = ['thermal', 'hvac'].includes(mode) ? 'temp' : 'speed';

let sim;
let run = true;
let last = 0;
let err = '';
let compareToken = 0;
let particles = [];
function seedParticles(){ particles = Array.from({length:420},()=>({x:Math.random()*canvas.width,y:Math.random()*canvas.height,age:Math.random()*200})); }

// Offscreen ImageData buffer for fast field rendering
const offscreen = document.createElement('canvas');
const offCtx = offscreen.getContext('2d');
let imgData = null;

function options() {
  return {
    inlet: +$('inlet').value,
    nu: +$('nu').value,
    supply: +$('supply').value,
    heat: +$('heat').value,
    fans: +$('fans').value,
    layout: $('layout').value
  };
}

function make(o = options()) {
  const n = +$('resolution').value;
  return new Flow(n, Math.round((n * 7) / 12), mode === 'fan' ? 'hvac' : mode, o);
}

function syncHud() {
  const dot = $('sim-dot');
  const hud = $('sim-hud');
  const gridHud = $('grid-hud');
  const pill = $('view-pill');
  const thermal = $('view').value === 'temp';
  if (dot) {
    dot.classList.toggle('live', run && !err);
    dot.classList.toggle('paused', !run || Boolean(err));
  }
  if (hud) {
    hud.textContent = (err ? 'ERROR' : run ? 'LIVE' : 'PAUSED') + ' · ' + mode.toUpperCase() + ' · ' + (thermal ? 'TEMP' : 'SPEED');
  }
  if (gridHud && sim) {
    gridHud.textContent = sim.nx + ' × ' + sim.ny + ' · STEP ' + sim.stepCount;
  }
  if (pill) {
    pill.textContent = thermal ? '溫度純量場' : '流速向量場';
  }
}

function reset() {
  compareToken++;
  $('compare').textContent = '';
  sim = make();
  offscreen.width = sim.nx;
  offscreen.height = sim.ny;
  imgData = offCtx.createImageData(sim.nx, sim.ny);
  err = '';
  run = true;
  seedParticles();
  $('play').textContent = '暫停';
  syncHud();
}

$('inlet').addEventListener('input', e => { if (sim) sim.inlet = +e.target.value; });
$('layout').addEventListener('change', e => { if (sim) { sim.layout = e.target.value; seedParticles(); } });
for (const x of document.querySelectorAll('input[type=range]')) {
  const out = x.closest('label')?.querySelector('output') || x.nextElementSibling;
  if (out) out.value = x.value;
  x.oninput = () => {
    if (out) out.value = x.value;
  };
}

const IRON=[[0,0,4],[66,10,104],[147,38,103],[221,81,58],[252,165,10],[252,255,164]];
function writeColor(data, idx, t) {
  const c = Math.max(0, Math.min(1, t));
  const x = c * (IRON.length - 1), i = Math.min(IRON.length - 2, Math.floor(x)), f = x - i;
  for (let k = 0; k < 3; k++) data[idx + k] = Math.round(IRON[i][k] + (IRON[i+1][k] - IRON[i][k]) * f);
  data[idx + 3] = 255;
}
function label(x, y, text, color='#fff') {
  ctx.font = 'bold 15px sans-serif';
  const wdt = ctx.measureText(text).width + 16;
  ctx.fillStyle = 'rgba(0,0,0,.72)';
  ctx.beginPath(); ctx.roundRect(Math.min(x, canvas.width - wdt - 6), y, wdt, 26, 8); ctx.fill();
  ctx.fillStyle = color; ctx.fillText(text, Math.min(x, canvas.width - wdt - 6) + 8, y + 18);
}

function draw() {
  const { nx, ny, n, solid, T, u, v } = sim;
  const w = canvas.width / nx;
  const h = canvas.height / ny;
  const thermal = $('view').value === 'temp';
  const normal = $('view').value === 'normal';
  const buf = imgData.data;
  let tMax = sim.supply, hotI = 0;
  for (let i = 0; i < n; i++) if (!solid[i] && T[i] > tMax) { tMax = T[i]; hotI = i; }
  const range = Math.max(6, Math.min(14, (tMax - sim.supply) * 1.08));

  for (let i = 0; i < n; i++) {
    const p = i * 4;
    if (normal) {
      if (solid[i]) { buf[p]=sim.hot[i]?120:70; buf[p+1]=sim.hot[i]?90:80; buf[p+2]=95; }
      else { buf[p]=205; buf[p+1]=220; buf[p+2]=232; }
      buf[p + 3] = 255;
    } else if (solid[i] && sim.hot[i] && thermal) {
      writeColor(buf, p, 0.97); // 發熱機櫃本體燒到白黃
    } else if (solid[i]) {
      buf[p] = 28; buf[p + 1] = 39; buf[p + 2] = 52; buf[p + 3] = 255;
    } else {
      const a = thermal ? Math.pow(Math.max(0,(T[i] - sim.supply)) / range, 0.6) : Math.hypot(u[i], v[i]) / 0.1;
      writeColor(buf, p, a);
    }
  }

  offCtx.putImageData(imgData, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(offscreen, 0, 0, canvas.width, canvas.height);

  // Crisp subtle reference grid
  ctx.strokeStyle = 'rgba(226, 238, 248, 0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let gx = 16; gx < nx; gx += 16) {
    const X = Math.round(gx * w) + 0.5;
    ctx.moveTo(X, 0);
    ctx.lineTo(X, canvas.height);
  }
  for (let gy = 14; gy < ny; gy += 14) {
    const Y = Math.round(gy * h) + 0.5;
    ctx.moveTo(0, Y);
    ctx.lineTo(canvas.width, Y);
  }
  ctx.stroke();

  // Highlight solid obstacle borders so geometry reads crisply against the field
  ctx.strokeStyle = 'rgba(186, 214, 235, 0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let y = 1; y < ny - 1; y++) {
    for (let x = 1; x < nx - 1; x++) {
      const i = y * nx + x;
      if (!solid[i]) continue;
      if (!solid[i - 1]) {
        ctx.moveTo(x * w, y * h);
        ctx.lineTo(x * w, (y + 1) * h);
      }
      if (!solid[i + 1]) {
        ctx.moveTo((x + 1) * w, y * h);
        ctx.lineTo((x + 1) * w, (y + 1) * h);
      }
      if (!solid[i - nx]) {
        ctx.moveTo(x * w, y * h);
        ctx.lineTo((x + 1) * w, y * h);
      }
      if (!solid[i + nx]) {
        ctx.moveTo(x * w, (y + 1) * h);
        ctx.lineTo((x + 1) * w, (y + 1) * h);
      }
    }
  }
  ctx.stroke();

  // Inlet supply side accent strip
  const supplyRight = sim.layout === 'right';
  ctx.fillStyle = 'rgba(56, 189, 248, 0.85)';
  ctx.fillRect(supplyRight ? canvas.width - 4 : 0, h, 4, canvas.height - 2 * h);

  if (thermal) {
    // 熱源光暈
    ctx.save(); ctx.shadowColor = 'rgba(255,140,0,.95)'; ctx.shadowBlur = 26;
    ctx.fillStyle = 'rgba(255,190,40,.85)';
    for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
      const i = y * nx + x;
      if (sim.hot[i] && !sim.hot[i-1] && !sim.hot[i-nx]) ctx.fillRect(x*w, y*h, w*3, h*3);
    }
    ctx.restore();
    label(10, canvas.height - 38, '❄ 送風 ' + sim.supply.toFixed(0) + '°C', '#7dd3fc');
    const hx = (hotI % nx) * w, hy = Math.floor(hotI / nx) * h;
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(hx, hy, 13, 0, 7); ctx.stroke();
    label(hx + 16, Math.max(8, hy - 34), '🔥 最高 ' + tMax.toFixed(1) + '°C', '#fca5a5');
    label(canvas.width * 0.30, 10, '發熱機櫃（白黃＝最熱）', '#fde68a');
  }
  if (normal) {
    label(10, canvas.height - 38, '👁 一般視角：看不出哪裡熱', '#e2e8f0');
    label(canvas.width * 0.30, 10, '機櫃（灰色）', '#e2e8f0');
  }
  if (mode === 'wind' || mode === 'air' || mode === 'fan') {
    // 粒子流線：跟著速度場跑，風往哪吹一眼看懂
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.6; ctx.beginPath();
    const dir = sim.layout === 'right' ? -1 : 1;
    for (const p of particles) {
      const gx = Math.floor(p.x / w), gy = Math.floor(p.y / h);
      if (gx < 1 || gy < 1 || gx >= nx - 1 || gy >= ny - 1 || solid[gy*nx+gx] || p.age > 260) {
        p.x = dir > 0 ? Math.random()*30 : canvas.width - Math.random()*30;
        p.y = 12 + Math.random()*(canvas.height-24); p.age = 0; continue;
      }
      const i = gy*nx+gx, vx = u[i]*2600, vy = v[i]*2600;
      ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - vx*0.016, p.y - vy*0.016);
      p.x += vx*0.016; p.y += vy*0.016; p.age++;
    }
    ctx.stroke();
    label(dir>0?10:canvas.width-190, 10, mode === 'fan' ? '🌀 風扇 →→→' : (dir>0?'🌬 風向 →→→':'🌬 風向 ←←←'), '#7dd3fc');
    if (mode === 'wind') {
      label(canvas.width*0.30, canvas.height-38, '⭕ 圓柱障礙', '#fde68a');
      label(canvas.width*0.62, 10, '🌀 後方尾流渦街', '#fca5a5');
    }
  }
  // Velocity vectors with subtle arrowheads
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.68)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  for (let y = 3; y < ny - 2; y += 5) {
    for (let x = 3; x < nx - 2; x += 5) {
      const i = y * nx + x;
      if (solid[i]) continue;
      const X = (x + 0.5) * w;
      const Y = (y + 0.5) * h;
      const vx = u[i] * 175;
      const vy = v[i] * 175;
      const mag = Math.hypot(vx, vy);
      if (mag < 0.8) continue;
      const ex = X + vx;
      const ey = Y + vy;
      ctx.moveTo(X, Y);
      ctx.lineTo(ex, ey);
      if (mag > 4) {
        const ang = Math.atan2(vy, vx);
        const head = Math.min(4.5, mag * 0.35);
        ctx.moveTo(ex, ey);
        ctx.lineTo(ex - head * Math.cos(ang - 0.5), ey - head * Math.sin(ang - 0.5));
        ctx.moveTo(ex, ey);
        ctx.lineTo(ex - head * Math.cos(ang + 0.5), ey - head * Math.sin(ang + 0.5));
      }
    }
  }
  ctx.stroke();

  const m = sim.stats();
  $('metrics').innerHTML =
    '<div class="metric-tile"><span>迭代步數</span><b>' + m.steps + '</b></div>' +
    '<div class="metric-tile"><span>平均流速</span><b>' + m.speed.toFixed(4) + '</b></div>' +
    '<div class="metric-tile"><span>平均純量</span><b>' + m.mean.toFixed(2) + '</b></div>' +
    '<div class="metric-tile"><span>最高純量</span><b>' + m.max.toFixed(2) + '</b></div>';

  const scaleMin = $('scale-min');
  const scaleMax = $('scale-max');
  if (thermal) {
    if (scaleMin) scaleMin.textContent = sim.supply.toFixed(0) + ' °C';
    if (scaleMax) scaleMax.textContent = (sim.supply + range).toFixed(0) + ' °C';
    $('scale').textContent = '🌡️ 熱影像假色：黑紫＝冷 → 紅橘＝熱 → 白黃＝最熱 · 目前最高 ' + tMax.toFixed(1) + '°C';
  } else {
    if (scaleMin) scaleMin.textContent = '0.00';
    if (scaleMax) scaleMax.textContent = '0.10 lu';
    $('scale').textContent = '色階：0–0.1（格點速度） · 白色箭頭為局部速度向量';
  }
  $('status').textContent = err || 'CPU D2Q9 LBM · ImageData 加速繪製';
  syncHud();
}

function frame(now) {
  if (now - last > 33) {
    last = now;
    try {
      if (run) {
        for (let j = 0; j < 3; j++) sim.step();
      }
    } catch (e) {
      err = e.message;
      run = false;
    }
    draw();
  }
  requestAnimationFrame(frame);
}

$('reset').onclick = reset;
$('view').onchange = syncHud;
$('viewThermal').onclick = () => { $('view').value = 'temp'; syncHud(); };
$('viewNormal').onclick = () => { $('view').value = 'normal'; syncHud(); };
$('play').onclick = () => {
  run = !run;
  $('play').textContent = run ? '暫停' : '繼續';
  syncHud();
};
$('save').onclick = () => {
  const rows = ['x,y,solid,u_lattice,v_lattice,temperature_scalar'];
  for (let i = 0; i < sim.n; i++) {
    rows.push([i % sim.nx, Math.floor(i / sim.nx), sim.solid[i], sim.u[i], sim.v[i], sim.T[i]].join(','));
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([rows.join('\n')], { type: 'text/csv' }));
  a.download = 'cavedu-flow.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$('compareBtn').onclick = () => {
  const token = ++compareToken;
  const A = make({ ...options(), layout: 'left' });
  const B = make({ ...options(), layout: 'right' });
  let k = 0;
  $('compare').textContent = '開始比較：相同網格、相同參數、各 600 步';
  function batch() {
    if (token !== compareToken) return;
    try {
      for (let i = 0; i < 12; i++) {
        A.step();
        B.step();
        k++;
      }
      if (k < 600) {
        $('compare').textContent = '比較進度 ' + k + '/600';
        requestAnimationFrame(batch);
      } else {
        const a = A.stats();
        const b = B.stats();
        $('compare').textContent =
          '左送風：平均 ' + a.mean.toFixed(3) + ' / 最高 ' + a.max.toFixed(3) + '\n' +
          '右送風：平均 ' + b.mean.toFixed(3) + ' / 最高 ' + b.max.toFixed(3) + '\n' +
          '未達穩態或網格收斂驗證；比較僅為教育模型。';
      }
    } catch (e) {
      $('compare').textContent = e.message;
    }
  }
  batch();
};


// ---- 風扇吹房間預設情境（沿用 hvac 房間幾何 + D2Q9 LBM，不動求解器核心）----
const fanRpmToInlet = rpm => 0.015 + ((rpm - 600) / 2000) * 0.05;
const inletToFanRpm = inlet => Math.round((600 + ((inlet - 0.015) / 0.05) * 2000) / 100) * 100;
function syncRangeOutput(id) {
  const el = $(id);
  const out = el?.closest('label')?.querySelector('output');
  if (el && out) out.value = el.value;
}
function setFanSpeed(rpm, { updateSim = true } = {}) {
  const slider = $('fan-speed');
  if (!slider) return;
  slider.value = rpm;
  $('fan-speed-out').textContent = rpm + ' rpm';
  const inlet = fanRpmToInlet(rpm);
  $('inlet').value = inlet.toFixed(3);
  syncRangeOutput('inlet');
  if (updateSim && sim) sim.inlet = inlet;
}
function deadZoneStats() {
  let total = 0, dead = 0;
  for (let i = 0; i < sim.n; i++) {
    if (sim.solid[i]) continue;
    total++;
    if (Math.hypot(sim.u[i], sim.v[i]) < 0.005) dead++;
  }
  const m = sim.stats();
  return { deadPct: total ? (dead / total) * 100 : 0, mean: m.mean, max: m.max, steps: m.steps };
}
function setFanStep(step) {
  if (mode !== 'fan') { applyFanPreset(step); return; }
  document.querySelectorAll('[data-fan-step]').forEach(btn => {
    const active = btn.dataset.fanStep === step;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
  });
  const desc = $('fan-step-desc');
  if (step === 'boundary') {
    $('view').value = 'normal';
    desc.textContent = '1 設邊界：左側藍色送風口＝風扇入口、右側＝出風口，灰色是隔間與機櫃。邊界先定好，流場才有意義；可在右側控制台改送風側與風口數。';
  } else if (step === 'streamline') {
    $('view').value = 'speed';
    seedParticles();
    desc.textContent = '2 看流線：白色粒子跟著速度場跑。風從左邊進來，撞到隔間與機櫃後怎麼繞、哪裡形成迴流，一眼看懂。';
  } else if (step === 'speed') {
    $('view').value = 'speed';
    desc.textContent = '3 改轉速：拖下面的「風扇轉速」滑桿，入口速度即時改變，流線與死角會跟著變。轉速拉高，吹得到的範圍變大；拉低，角落先悶起來。';
    $('fan-speed')?.focus({ preventScroll: true });
  } else if (step === 'deadzone') {
    $('view').value = 'temp';
    const d = deadZoneStats();
    desc.textContent = '4 比死角：切到熱影像看哪裡最熱。目前低流速死角（流速 < 0.005）佔 ' + d.deadPct.toFixed(1) + '%、平均 ' + d.mean.toFixed(1) + '°C、最高 ' + d.max.toFixed(1) + '°C（第 ' + d.steps + ' 步）。回步驟 3 拉高轉速，再回來比一次死角比例。';
  }
  syncHud();
}
function applyFanPreset(step = 'boundary') {
  mode = 'fan';
  $('title').textContent = names.fan[0];
  $('intro').textContent = names.fan[1];
  $('layout').value = 'left';
  $('fans').value = 1;
  $('supply').value = 22;
  $('heat').value = 6;
  $('nu').value = 0.075;
  ['fans', 'supply', 'heat', 'nu'].forEach(syncRangeOutput);
  setFanSpeed(+($('fan-speed')?.value || 1800), { updateSim: false });
  reset();
  setFanStep(step);
}
$('fan-preset')?.addEventListener('click', () => applyFanPreset('boundary'));
document.querySelectorAll('[data-fan-step]').forEach(btn => {
  btn.addEventListener('click', () => setFanStep(btn.dataset.fanStep));
});
$('fan-speed')?.addEventListener('input', e => {
  if (mode !== 'fan') { applyFanPreset('speed'); }
  setFanSpeed(+e.target.value);
});
$('inlet').addEventListener('input', e => {
  const rpm = Math.max(600, Math.min(2600, inletToFanRpm(+e.target.value)));
  const slider = $('fan-speed');
  if (slider) { slider.value = rpm; $('fan-speed-out').textContent = rpm + ' rpm'; }
});

if (mode === 'fan') applyFanPreset('boundary'); else reset();
requestAnimationFrame(frame);
