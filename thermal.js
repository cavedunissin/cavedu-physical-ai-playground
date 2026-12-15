const $ = id => document.getElementById(id);
const mode = new URLSearchParams(location.search).get('mode') || 'thermal';
const canvas = $('field');
const ctx = canvas.getContext('2d');

const names = {
  air: ['氣流模擬', '觀察導流板與設備周圍的速度場與流向偏折。'],
  thermal: ['廠房熱流數位孿生原型', '觀察發熱機櫃陣列周圍的純量對流與擴散。'],
  hvac: ['空調配置比較', '在非對稱隔間內，使用相同初始條件比較左右送風配置。'],
  wind: ['虛擬風洞', '觀察圓柱障礙物周圍的速度場與尾流。']
};

$('title').textContent = (names[mode] || names.thermal)[0];
$('intro').textContent = (names[mode] || names.thermal)[1];
$('view').value = ['thermal', 'hvac'].includes(mode) ? 'temp' : 'speed';

let sim;
let run = true;
let last = 0;
let err = '';
let compareToken = 0;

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
  return new Flow(n, Math.round((n * 7) / 12), mode, o);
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
  $('play').textContent = '暫停';
  syncHud();
}

for (const x of document.querySelectorAll('input[type=range]')) {
  const out = x.closest('label')?.querySelector('output') || x.nextElementSibling;
  if (out) out.value = x.value;
  x.oninput = () => {
    if (out) out.value = x.value;
  };
}

function writeColor(data, idx, t) {
  const c = Math.max(0, Math.min(1, t));
  data[idx] = Math.round(255 * Math.min(1, Math.max(0, 2 * c - 0.3)));
  data[idx + 1] = Math.round(220 * Math.sin(Math.PI * c) + 40);
  data[idx + 2] = Math.round(235 * (1 - c));
  data[idx + 3] = 255;
}

function draw() {
  const { nx, ny, n, solid, T, u, v } = sim;
  const w = canvas.width / nx;
  const h = canvas.height / ny;
  const thermal = $('view').value === 'temp';
  const buf = imgData.data;

  for (let i = 0; i < n; i++) {
    const p = i * 4;
    if (solid[i]) {
      buf[p] = 28;
      buf[p + 1] = 39;
      buf[p + 2] = 52;
      buf[p + 3] = 255;
    } else {
      const a = thermal ? (T[i] - sim.supply) / 15 : Math.hypot(u[i], v[i]) / 0.1;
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
    if (scaleMax) scaleMax.textContent = (sim.supply + 15).toFixed(0) + ' °C';
    $('scale').textContent = '色階：送風基準至 +15（未校正溫度純量） · 藍色邊條為送風入口側';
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

reset();
requestAnimationFrame(frame);
