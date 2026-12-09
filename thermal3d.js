const $ = x => document.getElementById(x);
const N = 64 * 40 * 24;
const c = $('view');
const ctx = c.getContext('2d');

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

function drawSlice() {
  if (!lastField) return;
  const z = +$('slice').value;
  for (let y = 0; y < 40; y++) {
    for (let x = 0; x < 64; x++) {
      const t = Math.min(1, Math.max(0, lastField[x + 64 * y + 2560 * z] / 3));
      ctx.fillStyle = `rgb(${Math.round(255 * t)},${Math.round(180 * Math.sin(t * Math.PI))},${Math.round(220 * (1 - t))})`;
      ctx.fillRect(x * 12, y * 11.2, 12.2, 11.4);
    }
  }
  $('status').textContent = `GPU 計算步數 ${step} ｜ 高度切片 ${z}${running ? '' : '（已暫停）'}`;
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
    $('status').textContent = 'GPU 已初始化';
    $('start').disabled = true;
    requestAnimationFrame(frame);
  } catch (e) {
    $('status').textContent = e.message;
    busy = false;
  }
}

$('start').onclick = init;
$('pause').onclick = () => {
  running = !running;
  drawSlice();
};
$('reset').onclick = () => {
  if (!device || !buffers) return;
  const zeros = new Float32Array(N);
  device.queue.writeBuffer(buffers[0], 0, zeros);
  device.queue.writeBuffer(buffers[1], 0, zeros);
  step = 0;
  lastField = zeros;
  drawSlice();
};
$('slice').oninput = drawSlice;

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
