const $ = (id) => document.getElementById(id);
const video = $('cam-video');
const canvas = $('sim-cam');
const ctx = canvas.getContext('2d');
const logEl = $('vlm-log');
const hudSrc = $('hud-src');
const hudRobot = $('hud-robot-state');
const statusMsg = $('status-msg');
const endpointPill = $('endpoint-pill');

let useWebcam = false;
let stream = null;
let hazardActive = false;
let robotHalted = false;
let useOllama = false;
let intervalSec = 2.5;
let armAngle = 0;

function addLog(text, isAlert = false) {
  const div = document.createElement('div');
  div.className = 'vlm-entry' + (isAlert ? ' alert' : '');
  const ts = new Date().toLocaleTimeString('zh-TW', { hour12: false });
  div.textContent = `[${ts}] ${text}`;
  logEl.prepend(div);
  while (logEl.children.length > 18) logEl.removeChild(logEl.lastChild);
}

function drawVirtualWorkcell() {
  const w = canvas.width, h = canvas.height;
  ctx.fillStyle = '#0b121b';
  ctx.fillRect(0, 0, w, h);

  // Workbench grid
  ctx.strokeStyle = 'rgba(148,184,209,0.12)';
  for (let x = 0; x < w; x += 48) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
  for (let y = 0; y < h; y += 48) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }

  // Safety zone circle
  ctx.strokeStyle = robotHalted ? '#ef4444' : '#38bdf8';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.55, 130, 0, Math.PI * 2);
  ctx.stroke();

  // Articulated arm sweeping
  if (!robotHalted) armAngle += 0.03;
  const bx = w * 0.5, by = h * 0.55;
  const jx = bx + Math.cos(armAngle) * 75, jy = by + Math.sin(armAngle) * 75;
  const ex = jx + Math.cos(armAngle * 1.4) * 55, ey = jy + Math.sin(armAngle * 1.4) * 55;
  ctx.strokeStyle = '#facc15'; ctx.lineWidth = 14; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(jx, jy); ctx.lineTo(ex, ey); ctx.stroke();
  ctx.fillStyle = '#1e293b';
  ctx.beginPath(); ctx.arc(bx, by, 18, 0, Math.PI * 2); ctx.fill();

  if (hazardActive) {
    ctx.fillStyle = 'rgba(239,68,68,0.88)';
    ctx.beginPath(); ctx.arc(w * 0.56, h * 0.46, 30, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 13px sans-serif';
    ctx.fillText('✋ 人手闖入警戒區', w * 0.56 - 58, h * 0.46 - 38);
  }
}

async function analyzeFrame() {
  const prompt = $('vlm-prompt').value.trim();
  if (useOllama) {
    try {
      if (useWebcam && video.readyState >= 2) ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const b64 = canvas.toDataURL('image/jpeg', 0.7).split(',')[1];
      const url = $('ollama-url').value.trim().replace(/\/$/, '') + '/api/generate';
      const model = $('ollama-model').value.trim() || 'llava:7b';
      const t0 = performance.now();
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, prompt, images: [b64], stream: false })
      });
      const data = await resp.json();
      const ms = Math.round(performance.now() - t0);
      const reply = (data.response || '').trim();
      const isHaz = /hazard|danger|hand|stop|危險|手/i.test(reply);
      if (isHaz) { robotHalted = true; hudRobot.textContent = 'E-STOP · 安全急停'; hudRobot.style.color = '#f87171'; }
      addLog(`[Ollama ${model} · ${ms}ms] ${reply}`, isHaz);
      return;
    } catch (e) {
      addLog(`Ollama 連線失敗（改用示範邏輯）：${e.message}`, false);
      useOllama = false;
      endpointPill.textContent = 'DEMO MODE';
    }
  }

  // Built-in deterministic demo evaluator
  const ms = Math.round(140 + Math.random() * 60);
  if (hazardActive) {
    robotHalted = true;
    hudRobot.textContent = 'E-STOP · VLM 觸發急停';
    hudRobot.style.color = '#f87171';
    addLog(`[VLM Demo · ${ms}ms] HAZARD：偵測到作業員手部進入藍色安全環內，已自動發送 E-STOP 停止機械臂！`, true);
  } else {
    addLog(`[VLM Demo · ${ms}ms] SAFE：作業區淨空，機械臂持續正常運行。`, false);
  }
}

$('btn-webcam').onclick = async () => {
  if (useWebcam) {
    useWebcam = false;
    stream?.getTracks().forEach(t => t.stop());
    video.style.display = 'none';
    hudSrc.textContent = 'SOURCE · 虛擬產線攝影機';
    $('btn-webcam').textContent = '📷 切換真實 Webcam';
    return;
  }
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    video.srcObject = stream;
    await video.play();
    useWebcam = true;
    hudSrc.textContent = 'SOURCE · 真實 Webcam';
    $('btn-webcam').textContent = '⏹️ 切回虛擬產線';
  } catch (e) {
    addLog(`無法開啟 Webcam：${e.message}`, true);
  }
};

$('btn-hazard').onclick = () => {
  hazardActive = !hazardActive;
  $('btn-hazard').textContent = hazardActive ? '✅ 移除闖入物體' : '⚠️ 模擬手部闖入產線';
  analyzeFrame();
};
$('btn-analyze').onclick = analyzeFrame;
$('btn-reset').onclick = () => {
  hazardActive = false;
  robotHalted = false;
  hudRobot.textContent = 'ROBOT · RUNNING';
  hudRobot.style.color = '#a9ec70';
  $('btn-hazard').textContent = '⚠️ 模擬手部闖入產線';
  addLog('操作員重置系統，恢復機械臂運轉。');
};
$('btn-connect-ollama').onclick = () => {
  useOllama = !useOllama;
  endpointPill.textContent = useOllama ? 'LIVE OLLAMA' : 'DEMO MODE';
  $('btn-connect-ollama').textContent = useOllama ? '⏹️ 切回離線示範' : '🔌 啟用真實 Ollama 串流推理';
  analyzeFrame();
};
$('int-slider').oninput = () => {
  intervalSec = +$('int-slider').value;
  $('int-val').textContent = `${intervalSec.toFixed(1)} s`;
  restartTimer();
};

let timer = null;
function restartTimer() {
  clearInterval(timer);
  timer = setInterval(analyzeFrame, intervalSec * 1000);
}
restartTimer();
addLog('Live VLM WebUI 初始化完成，點選「模擬手部闖入」或連接本機 Ollama 開始測試。');

function loop() {
  requestAnimationFrame(loop);
  if (useWebcam && video.readyState >= 2) {
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  } else {
    drawVirtualWorkcell();
  }
}
loop();
