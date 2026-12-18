const $ = (id) => document.getElementById(id);
const canvas = $('vss-canvas');
const ctx = canvas.getContext('2d');
const timelineEl = $('vss-timeline');
const detailEl = $('vss-detail');
const summaryEl = $('vss-summary');

const CLIPS = [
  { t: '00:02', title: '夾爪接近方塊', cvFlag: false, vlmStatus: 'OK', badge: 'badge-ok', tags: 'approach normal', sim: 0.35, detail: '機械臂平穩移動至橘色方塊上方 5cm，無任何異常。' },
  { t: '00:07', title: '光影閃爍假警報', cvFlag: true, vlmStatus: 'FALSE_POSITIVE', badge: 'badge-fp', tags: 'shadow false alarm 陰影誤報', sim: 0.88, detail: '傳統 CV 因燈光閃爍將陰影誤判為「障礙物侵入」！經 VLM 檢視前後 5 幀上下文後確認無實體物體，成功過濾誤報。' },
  { t: '00:12', title: '夾取力不足滑落', cvFlag: true, vlmStatus: 'TRUE_INCIDENT', badge: 'badge-err', tags: 'drop slip fail 掉落 異常', sim: 0.94, detail: '真實異常：夾爪抬升過程中方塊因摩擦力不足滑落桌面！VLM 精準歸因並建議調高夾持力或檢查材質摩擦係數。' },
  { t: '00:18', title: '重新對準抓取', cvFlag: false, vlmStatus: 'OK', badge: 'badge-ok', tags: 'retry grasp 成功', sim: 0.42, detail: '系統自動重試，夾爪置中包覆方塊並穩定抬升。' },
  { t: '00:24', title: '手臂掠過三角錐', cvFlag: true, vlmStatus: 'FALSE_POSITIVE', badge: 'badge-fp', tags: 'near miss shadow 陰影誤報', sim: 0.82, detail: '2D BBox 看似與三角錐重疊，但 VLM 結合深度與連續影格確認兩者保持 8cm 安全距離，無碰撞風險。' },
  { t: '00:30', title: '精準放入藍色托盤', cvFlag: false, vlmStatus: 'OK', tags: 'success place 成功', badge: 'badge-ok', sim: 0.31, detail: '方塊平穩釋放於藍色托盤中央，任務圓滿完成！' }
];

let activeIdx = 2;
let compareCv = false;

function renderTimeline(matchedSet = new Set([2])) {
  timelineEl.innerHTML = CLIPS.map((c, idx) => {
    const cls = ['vss-frame', matchedSet.has(idx) ? 'match' : '', idx === activeIdx ? 'active' : ''].join(' ');
    const tagTxt = compareCv ? (c.cvFlag ? 'CV: ⚠️ 警報' : 'CV: 正常') : c.vlmStatus;
    return `<div class="${cls}" data-idx="${idx}">` +
      `<span class="vss-badge ${c.badge}">${c.t} · ${tagTxt}</span>` +
      `<div style="font-weight:700">${c.title}</div>` +
    `</div>`;
  }).join('');

  timelineEl.querySelectorAll('.vss-frame').forEach(el => {
    el.onclick = () => {
      activeIdx = +el.dataset.idx;
      renderTimeline(matchedSet);
      drawFrame();
      updateDetail();
    };
  });
}

function updateDetail() {
  const c = CLIPS[activeIdx];
  detailEl.innerHTML =
    `<p><strong>時間戳記：</strong><code>${c.t}</code></p>` +
    `<p><strong>傳統單幀 CV 判定：</strong>${c.cvFlag ? '⚠️ 觸發警報' : '✅ 正常'}</p>` +
    `<p><strong>VLM 上下文驗證：</strong><code>${c.vlmStatus}</code></p>` +
    `<p>${c.detail}</p>`;
}

function drawFrame() {
  const w = canvas.width, h = canvas.height;
  const c = CLIPS[activeIdx];
  ctx.fillStyle = '#0c1522';
  ctx.fillRect(0, 0, w, h);

  // Tabletop
  ctx.fillStyle = '#1b2636';
  ctx.fillRect(80, 220, 600, 110);

  // Arm & Cube representation per clip
  ctx.strokeStyle = '#facc15'; ctx.lineWidth = 14; ctx.lineCap = 'round';
  const armX = 160 + activeIdx * 85;
  ctx.beginPath(); ctx.moveTo(140, 230); ctx.lineTo(armX - 40, 110); ctx.lineTo(armX, 175); ctx.stroke();

  if (activeIdx === 1) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(360, 235, 110, 40);
    ctx.strokeStyle = '#fbbf24'; ctx.strokeRect(355, 230, 120, 50);
    ctx.fillStyle = '#fbbf24'; ctx.font = 'bold 13px monospace';
    ctx.fillText('CV FALSE POSITIVE: 陰影被誤判為物體', 320, 215);
  }
  if (activeIdx === 2) {
    ctx.fillStyle = '#fb923c'; ctx.fillRect(armX - 16, 265, 32, 32);
    ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 3; ctx.strokeRect(armX - 24, 258, 48, 46);
    ctx.fillStyle = '#fca5a5'; ctx.font = 'bold 14px monospace';
    ctx.fillText('💥 TRUE INCIDENT: 方塊滑落桌面！', armX - 110, 245);
  } else {
    ctx.fillStyle = '#fb923c'; ctx.fillRect(armX - 16, 175, 32, 32);
  }

  ctx.fillStyle = '#7dd3fc'; ctx.font = 'bold 14px monospace';
  ctx.fillText(`CLIP ${c.t} · ${c.title} (${c.vlmStatus})`, 24, 34);
}

function runSearch(q) {
  // 示意檢索：關鍵字/regex 比對標籤，非真語意模型（SigLIP/VLM）。
  const ql = (q || '').trim().toLowerCase();
  const matched = new Set();
  if (ql) {
    CLIPS.forEach((c, idx) => {
      const isDrop = /掉|滑落|失敗|異常|碰撞|drop|fail/.test(ql) && c.vlmStatus === 'TRUE_INCIDENT';
      const isShadow = /誤報|陰影|假警報|shadow|false/.test(ql) && c.vlmStatus === 'FALSE_POSITIVE';
      const isOk = /成功|放置|托盤|ok|success/.test(ql) && c.vlmStatus === 'OK';
      const titleHit = ['接近','閃爍','滑落','對準','三角錐','托盤','方塊','夾爪'].some(k => ql.includes(k) && c.title.includes(k));
      if (isDrop || isShadow || isOk || titleHit || c.title.includes(q.trim()) || c.tags.includes(ql)) matched.add(idx);
    });
  }
  if (matched.size === 0) {
    renderTimeline(new Set());
    summaryEl.textContent = `查不到符合「${q}」的片段（關鍵字示意檢索，非真語意模型）。試試：掉落、陰影誤報、成功、托盤、三角錐。`;
    return;
  }
  activeIdx = [...matched][0];
  renderTimeline(matched);
  drawFrame();
  updateDetail();
  summaryEl.textContent = `關鍵字示意檢索完成（非真 SigLIP/VLM 語意模型）：於 6 段紀錄中找到 ${matched.size} 筆符合片段。`;
}

$('btn-search').onclick = () => runSearch($('vss-query').value);
$('btn-fp').onclick = () => {
  compareCv = !compareCv;
  $('vss-mode').textContent = compareCv ? 'RAW CV (3 ALERTS)' : 'VLM VERIFIED';
  renderTimeline(new Set([1, 2, 4]));
  summaryEl.textContent = compareCv
    ? '傳統 CV 模式：共觸發 3 次警報（其中 2 次為光影／視角重疊誤報）！'
    : 'VLM 上下文驗證模式：成功過濾 2 筆誤報，僅保留真正的方塊滑落異常！';
};
document.querySelectorAll('.vss-q').forEach(b => {
  b.onclick = () => { $('vss-query').value = b.dataset.q; runSearch(b.dataset.q); };
});

renderTimeline(new Set([2]));
drawFrame();
updateDetail();
summaryEl.textContent = '點擊時間軸影格，或輸入關鍵字（掉落／誤報／成功）做示意檢索；這是關鍵字比對，不是真語意模型，查不到會明說。';
