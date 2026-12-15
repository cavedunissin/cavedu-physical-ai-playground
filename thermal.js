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
      buf[p] = 39;
      buf[p + 1] = 50;
      buf[p + 2] = 62;
      buf[p + 3] = 255;
    } else {
      const a = thermal ? (T[i] - sim.supply) / 15 : Math.hypot(u[i], v[i]) / 0.1;
      writeColor(buf, p, a);
    }
  }

  offCtx.putImageData(imgData, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(offscreen, 0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = 'rgba(241, 245, 249, 0.65)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let y = 3; y < ny - 2; y += 5) {
    for (let x = 3; x < nx - 2; x += 5) {
      const i = y * nx + x;
      if (solid[i]) continue;
      const X = x * w;
      const Y = y * h;
      ctx.moveTo(X, Y);
      ctx.lineTo(X + u[i] * 170, Y + v[i] * 170);
    }
  }
  ctx.stroke();

  const m = sim.stats();
  $('metrics').textContent =
    '步數：' + m.steps +
    ' ｜ 平均流速：' + m.speed.toFixed(4) +
    ' ｜ 平均純量：' + m.mean.toFixed(2) +
    ' ｜ 最高純量：' + m.max.toFixed(2);
  $('scale').textContent = thermal
    ? '色階：送風基準至 +15（未校正溫度純量）'
    : '色階：0–0.1（格點速度）';
  $('status').textContent = err || '瀏覽器 CPU 數值求解（ImageData 加速繪製）';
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
$('play').onclick = () => {
  run = !run;
  $('play').textContent = run ? '暫停' : '繼續';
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
