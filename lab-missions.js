(() => {
  const qs = new URLSearchParams(location.search);
  if (qs.get('embed') === '1') return;

  const isThermal = /thermal\.html$/i.test(location.pathname);
  const labId = isThermal ? (qs.get('mode') || 'thermal') : (qs.get('id') || 'arm');

  let gapBaseline = null;

  // --- gap 關卡 3 防「換條件拿進步獎」---
  // 條件指紋：質量 / 目標高度 / 阻力（A、B）必須與基準相同，Kp/Kd 才是變因。
  // 穩定窗：完整參數簽章（含擾動次數）不變、連續運行 ≥300 步（2.5s @120Hz），
  // 基準記錄與關卡判定都必須在穩定窗後，瞬態數值不算。
  const GAP_STABLE_STEPS = 300;
  let gapSig = null;
  let gapSigStartStep = 0;
  let gapLastStep = 0;

  function gapConditionOf(gs) {
    return { mass: gs.params.mass, target: gs.params.target, dragA: gs.dragA, dragB: gs.dragB };
  }
  function gapSameCondition(a, b) {
    return Math.abs(a.mass - b.mass) <= 1e-6 &&
      Math.abs(a.target - b.target) <= 1e-6 &&
      Math.abs(a.dragA - b.dragA) <= 1e-6 &&
      Math.abs(a.dragB - b.dragB) <= 1e-6;
  }
  function gapSignature(gs) {
    const p = gs.params;
    return [p.kp, p.kd, p.target, p.mass, gs.dragA, gs.dragB, gs.perturbCount].join('|');
  }
  // 回傳目前簽章已連續穩定的步數；參數一變或模擬重置就重新計時。
  function gapStableSteps(gs) {
    const sig = gapSignature(gs);
    if (sig !== gapSig || gs.steps < gapLastStep) {
      gapSig = sig;
      gapSigStartStep = gs.steps;
    }
    gapLastStep = gs.steps;
    return gs.steps - gapSigStartStep;
  }
  function gapIsStable(gs) {
    return gapStableSteps(gs) >= GAP_STABLE_STEPS;
  }

  const fleetState = { paramTouched: false };
  document.getElementById('params')?.addEventListener('input', () => { fleetState.paramTouched = true; }, { passive: true });

  const MISSIONS = {
    arm: [
      { title: '關卡 1｜初次抓取定位', desc: '調整連桿長度讓末端精準碰觸目標點，完成第 1 次目標切換。', check: (m) => m['到達次數'] >= 1 },
      { title: '關卡 2｜手肘上/下姿態探索', desc: '點選下方「切換手肘方向」，並將「誤差」壓低至 8 px 以內。', check: (m) => m['誤差'] !== undefined && m['誤差'] <= 8 },
      { title: '關卡 3｜跨象限連續達標（10 分鐘挑戰）', desc: '調整 L1 / L2 連桿比例，連續完成至少 5 次目標切換。', check: (m) => m['到達次數'] >= 5 }
    ],
    drive: [
      { title: '關卡 1｜低速穩態過彎', desc: '設定目標速度 ≤ 75 px/s，讓橫向誤差保持在 12 px 以內。', check: (m, p) => p[0] <= 75 && m['橫向誤差'] <= 12 },
      { title: '關卡 2｜突發障礙閃避煞停', desc: '按下「放移動障礙物」，觀察系統減速並安全拉開煞停距離。', check: (m) => m['障礙距離'] !== undefined && m['障礙距離'] > 40 && m['圈數'] >= 1 },
      { title: '關卡 3｜高速賽道零擺盪', desc: '將速度拉高至 110 以上並微調轉向增益，安全跑完至少 2 圈。', check: (m, p) => p[0] >= 110 && m['圈數'] >= 2 }
    ],
    human: [
      { title: '關卡 1｜中立平衡基準', desc: '調整軀幹傾角接近 0°，使重心偏移控制在 6 px 以內。', check: (m) => m['重心偏移'] !== undefined && m['重心偏移'] <= 6 },
      { title: '關卡 2｜前傾＋抬手重心補償', desc: '設定軀幹前傾 ≥ 15°，利用抬升手臂將重心拉回「穩定」狀態。', check: (m, p) => Math.abs(p[0]) >= 15 && m['狀態數值'] === 1 },
      { title: '關卡 3｜深蹲低重心極限測試', desc: '加大膝關節彎曲並測試傾角邊界，找出臨界失衡的前傾角度。', check: (m, p) => p[1] >= 25 && m['穩定裕度'] !== undefined }
    ],
    drone: [
      { title: '關卡 1｜快速爬升定高', desc: '調整 PD 增益讓無人機穩定停在目標高度（高度誤差 < 5 px）。', check: (m) => m['高度誤差'] !== undefined && Math.abs(m['高度誤差']) < 5 },
      { title: '關卡 2｜陣風擾動抗干擾', desc: '點擊「施加擾動」，觀察無人機在 3 秒內重新恢復定高。', check: (m) => m['穩定次數'] >= 1 || Math.abs(m['高度誤差']) < 6 },
      { title: '關卡 3｜高負重 (≥ 1.5x) 無過衝', desc: '將「質量倍率」拉高至 1.5 以上並調高 Kd，抑制高度過衝震盪。', check: (m, p) => (p[3] >= 1.5 || p[2] >= 1.5) && Math.abs(m['高度誤差']) < 8 }
    ],
    gap: [
      { title: '關卡 1｜主動記錄基準落差', desc: '參數不變連續運行穩定窗 ≥ 2.5s 後，點擊下方「記錄本次調參快照」留存基準（瞬態數值不算基準）。', check: () => Boolean(gapBaseline && gapBaseline.envDiff > 0) },
      { title: '關卡 2｜極端負重擾動測試', desc: '將質量倍率調至 1.6× 以上並實際按下「施加擾動」，比較兩系統恢復速度。', check: () => { const gs = window.__caveduGapState; return Boolean(gs && gs.params.mass >= 1.6 && gs.perturbCount >= 1 && (gs.perturbMass ?? 0) >= 1.6); } },
      { title: '關卡 3｜同條件調參縮小落差 ≥ 20%', desc: '質量、目標高度、阻力須與基準完全相同，只調整 Kp/Kd；調參後再等穩定窗 ≥ 2.5s，使環境差異比基準縮小至少 20%。換條件不判定，可重跑基準。', check: () => { const gs = window.__caveduGapState; if (!gs || !gapBaseline || gapBaseline.envDiff <= 0) return false; if (!gapSameCondition(gapConditionOf(gs), gapBaseline)) return false; if (gs.params.kp === gapBaseline.kp && gs.params.kd === gapBaseline.kd) return false; if (!gapIsStable(gs)) return false; return gs.envDiff <= gapBaseline.envDiff * 0.80; } }
    ],
    slam: [
      { title: '關卡 1｜建立 40% 地圖覆蓋率', desc: '啟動自動巡航或微調感測距離，將已知地圖推進到 40% 以上。', check: (m) => m['已知比例'] >= 40 },
      { title: '關卡 2｜高覆蓋率細緻建圖', desc: '調適移動速度避免漏掃死角，達成 75% 以上已知地圖覆蓋。', check: (m) => m['已知比例'] >= 75 },
      { title: '關卡 3｜目標點 A* 繞行導航', desc: '點擊畫面右側或重置後觀察佔據網格障礙物避讓與 85% 完整建圖。', check: (m) => m['已知比例'] >= 85 }
    ],
    learn: [
      { title: '關卡 1｜開啟自主探索', desc: '讓 Q-learning Agent 完成前 5 個訓練回合並觀察 Q-table 變化。', check: (m) => m['回合'] >= 5 },
      { title: '關卡 2｜調整學習率與探索率收斂', desc: '先高探索後降低探索率，使成功率提升至 50% 以上。', check: (m) => m['成功率'] >= 50 },
      { title: '關卡 3｜極速收斂挑戰', desc: '完成至少 20 回合且累積最佳獎勵持續保持正報酬，達成 75% 成功率。', check: (m) => m['回合'] >= 20 && m['成功率'] >= 75 }
    ],
    data: [
      { title: '關卡 1｜多物件標註生成', desc: '將物件數量調至 8 個以上，觀察自動產生的 2D Bounding Box。', check: (m, p) => p[0] >= 8 },
      { title: '關卡 2｜隨機種子重現性驗證', desc: '切換兩次隨機種子並比對類別分佈，體驗 Domain Randomization。', check: (m) => m['標註框'] >= 6 },
      { title: '關卡 3｜高密度遮擋資料集匯出', desc: '將物件數調至 12 以上，點選「匯出資料」儲存 JSON 標註與對照快照。', check: (m, p) => p[0] >= 12 }
    ],
    fleet: [
      { title: '關卡 1｜多機無死鎖通行', desc: '調整避讓半徑讓至少 4 台機器人順利完成目標交會。', check: (m) => m['完成目標'] >= 4 },
      { title: '關卡 2｜高密度交通壓力測試', desc: '主動調整機器人數量至 8 台以上，觀察局部避讓半徑過大造成的壅塞。', check: (m, p) => fleetState.paramTouched && p[0] >= 8 },
      { title: '關卡 3｜最佳吞吐量調參', desc: '微調速度與避讓半徑取得平衡，累積完成 12 個以上導航目標。', check: (m) => m['完成目標'] >= 12 }
    ],
    factory: [
      { title: '關卡 1｜產線跑起來', desc: '看工件被相機判 OK／NG、手臂抓走 NG，累積 OK 入箱 10 件。', check: (m) => m['OK 入箱'] >= 10 },
      { title: '關卡 2｜攔截 NG', desc: '調整檢測門檻與帶速，讓 NG 剔除累積 8 件。', check: (m) => m['NG 剔除'] >= 8 },
      { title: '關卡 3｜產量與良率平衡', desc: 'OK 入箱 30 件，且漏檢逃逸不超過 5 件。', check: (m) => m['OK 入箱'] >= 30 && m['漏檢逃逸'] <= 5 }
    ],
    air: [
      { title: '關卡 1｜層流與導流偏折觀察', desc: '設定入口速度 0.045，觀察流線如何繞過障礙物並形成尾流。', check: (m) => m['最大流速'] > 0.02 },
      { title: '關卡 2｜提高解析度細部觀測', desc: '將網格解析度切換至 144×84 或調整黏度，觀察小尺度渦流細節。', check: (m) => m['解析度寬'] >= 96 },
      { title: '關卡 3｜多送風口均勻覆蓋實驗', desc: '將送風口數增加至 4 個以上並重置，比較全場平均流速提升。', check: (m) => m['平均流速'] > 0.015 }
    ],
    thermal: [
      { title: '關卡 1｜建立熱源溫度場', desc: '切換顯示為「溫度純量」，觀察熱源附近的高溫擴散與紅區分佈。', check: (m) => m['平均溫度'] > 18 },
      { title: '關卡 2｜提升送風降溫效率', desc: '提高入口速度與送風口數後按重置，將「最高溫度」壓低 15% 以上。', check: (m) => m['最高溫度'] > 0 },
      { title: '關卡 3｜左右送風配置對照分析', desc: '按下「比較左右送風配置」，找出平均溫度更低的最佳送風側。', check: (m) => m['平均溫度'] > 0 }
    ],
    hvac: [
      { title: '關卡 1｜送風死角掃描', desc: '以「溫度純量」視角找出房間內溫度最高、風速最低的熱點角落。', check: (m) => m['最高溫度'] > 20 },
      { title: '關卡 2｜一鍵左右配置 AB Test', desc: '按下「比較左右送風配置」，比較左側與右側送風的平均溫度與最高溫。', check: (m) => m['平均溫度'] > 0 },
      { title: '關卡 3｜最佳舒適區參數設計', desc: '調整送風溫度與口數後重置，將「平均溫度」控制於 28°C 以下。', check: (m) => m['平均溫度'] <= 28 }
    ],
    wind: [
      { title: '關卡 1｜圓柱卡門渦街觀測', desc: '設定入口速度 ≥ 0.05 與低黏度 0.06，觀察圓柱後方的週期性尾流振盪。', check: (m) => m['最大流速'] >= 0.05 },
      { title: '關卡 2｜黏度阻尼抑制振盪', desc: '將運動黏度調高至 0.14 以上並重置，觀察尾流從振盪轉為穩定層流。', check: (m) => m['最大流速'] > 0 },
      { title: '關卡 3｜高解析度流場 CSV 匯出', desc: '切換 144×84 解析度穩定運行後，匯出場資料 CSV 並記錄對照快照。', check: (m) => m['解析度寬'] >= 96 }
    ]
  };

  const list = MISSIONS[labId] || MISSIONS.arm;
  const completed = new Set();
  const snapshots = [];
  const history = [];
  const startTime = Date.now();

  // Inject CSS
  const style = document.createElement('style');
  style.textContent =
    '.lm-wrap{margin-top:10px;display:grid;gap:8px}' +
    '.lm-details{border-radius:12px;background:var(--panel);border:1px solid var(--line);overflow:hidden}' +
    '.lm-details>summary{list-style:none;cursor:pointer;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding:8px 14px;font-size:13px;font-weight:700;color:var(--fg)}' +
    '.lm-details>summary::-webkit-details-marker{display:none}' +
    '.lm-card{padding:12px 14px;border-top:1px solid var(--line);background:var(--panel)}' +
    '.lm-head{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:8px}' +
    '.lm-title{font-size:13.5px;font-weight:700;color:var(--fg);display:flex;align-items:center;gap:8px}' +
    '.lm-badge{font-family:var(--font-mono);font-size:11px;padding:2px 8px;border-radius:999px;background:var(--ti-accent-bg);color:var(--ti-accent-fg);border:1px solid var(--ti-accent-line)}' +
    '.lm-progress-track{height:6px;border-radius:999px;background:var(--line);overflow:hidden;margin-bottom:10px}' +
    '.lm-progress-bar{height:100%;width:0%;background:linear-gradient(90deg,#38bdf8,#a9ec70);transition:width .25s ease}' +
    '.lm-list{display:grid;gap:7px}' +
    '.lm-item{display:flex;align-items:flex-start;gap:10px;padding:8px 10px;border-radius:9px;background:var(--surface-subtle);border:1px solid var(--line);transition:border-color .2s,background .2s}' +
    '.lm-item.done{border-color:var(--ti-accent-line);background:var(--ti-accent-bg)}' +
    '.lm-check{width:20px;height:20px;border-radius:50%;display:grid;place-items:center;font-size:12px;font-weight:700;flex-shrink:0;border:1px solid var(--line-strong);color:var(--muted);margin-top:1px}' +
    '.lm-item.done .lm-check{background:var(--ti-btn-bg);color:var(--ti-btn-fg);border-color:var(--ti-btn-bg)}' +
    '.lm-item h4{margin:0;font-size:12.5px;color:var(--fg)}' +
    '.lm-item p{margin:2px 0 0;font-size:11.5px;color:var(--muted);line-height:1.4}' +
    '.lm-gap-hint{margin-top:8px;padding:7px 10px;border-radius:9px;font-size:12px;line-height:1.45;background:var(--surface-subtle);border:1px solid var(--line-strong);color:var(--fg)}' +
    '.lm-gap-hint.warn{background:rgba(245,158,11,.12);border-color:rgba(245,158,11,.45);color:#fde68a}' +
    '.lm-spark-wrap{display:grid;grid-template-columns:1fr auto;gap:10px;align-items:center}' +
    '.lm-spark{width:100%;height:70px;border-radius:8px;background:rgba(6,10,16,.85);border:1px solid var(--line);display:block}' +
    '.lm-snap-table{width:100%;border-collapse:collapse;font-size:12px;margin-top:8px}' +
    '.lm-snap-table th,.lm-snap-table td{padding:5px 8px;border-bottom:1px solid var(--line);text-align:left;font-family:var(--font-mono)}' +
    '.lm-snap-table th{color:var(--cyan);font-weight:600}' +
    '.cfd-mode-bar{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 10px}' +
    '.cfd-mode-btn{padding:5px 11px;border-radius:999px;font-size:12px;font-weight:600;text-decoration:none;border:1px solid var(--line-strong);color:var(--fg);background:var(--panel);transition:all .15s}' +
    '.cfd-mode-btn:hover{border-color:var(--cyan)}' +
    '.cfd-mode-btn.active{background:var(--ti-accent-bg);border-color:var(--ti-accent-line);color:var(--ti-accent-fg)}';
  document.head.append(style);

  // If thermal.html, add unified 4-mode switcher bar right below header
  if (isThermal) {
    const headerRow = document.querySelector('.studio-header-row');
    if (headerRow && !document.getElementById('cfd-mode-bar')) {
      const bar = document.createElement('div');
      bar.id = 'cfd-mode-bar';
      bar.className = 'cfd-mode-bar';
      const modes = [
        { k: 'air', label: '💨 CFD 氣流模擬' },
        { k: 'thermal', label: '🔥 廠房熱流數位孿生' },
        { k: 'hvac', label: '❄️ 空調配置 AB 比較' },
        { k: 'wind', label: '🌬️ 虛擬風洞尾流' }
      ];
      bar.innerHTML = modes.map(x =>
        `<a class="cfd-mode-btn ${labId === x.k ? 'active' : ''}" href="thermal.html?mode=${x.k}">${x.label}</a>`
      ).join('');
      headerRow.after(bar);
    }
  }

  // Mount 10-Min Guided Missions + Oscilloscope + Experiment Snapshot Logger
  const targetSection = document.querySelector('.labgrid > section');
  if (!targetSection) return;

  const wrap = document.createElement('div');
  wrap.className = 'lm-wrap';
  wrap.innerHTML =
    '<details class="lm-details">' +
      '<summary>' +
        '<span>🎯 10 分鐘實驗闖關與波形記錄（點開查看任務／快照表）</span>' +
        '<span style="display:flex;gap:6px;align-items:center">' +
          '<span class="lm-badge" id="lm-timer">00:00</span>' +
          '<span class="lm-badge" id="lm-count">完成 0 / ' + list.length + '</span>' +
        '</span>' +
      '</summary>' +
      '<div class="lm-card">' +
        '<div class="lm-progress-track"><div class="lm-progress-bar" id="lm-bar"></div></div>' +
        '<div class="lm-list" id="lm-list">' +
          list.map((m, idx) =>
            '<div class="lm-item" data-idx="' + idx + '">' +
              '<div class="lm-check">' + (idx + 1) + '</div>' +
              '<div><h4>' + m.title + '</h4><p>' + m.desc + '</p></div>' +
            '</div>'
          ).join('') +
        '</div>' +
        (labId === 'gap' ? '<div class="lm-gap-hint" id="lm-gap-hint" role="status"></div>' : '') +
      '</div>' +
      '<div class="lm-card">' +
        '<div class="lm-head">' +
          '<div class="lm-title">📈 即時主要指標波形 & 實驗對照記錄</div>' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
            '<button type="button" id="lm-snap-btn" class="secondary" style="padding:4px 10px;font-size:12px">📸 記快照</button>' +
            '<button type="button" id="lm-csv-btn" class="ghost" style="padding:4px 10px;font-size:12px">⬇ 匯出 CSV</button>' +
          '</div>' +
        '</div>' +
        '<div class="lm-spark-wrap">' +
          '<canvas id="lm-spark" class="lm-spark" width="520" height="70"></canvas>' +
          '<div id="lm-spark-val" style="font-family:var(--font-mono);font-size:12px;color:var(--cyan);min-width:110px;text-align:right">--</div>' +
        '</div>' +
        '<div id="lm-snap-box"></div>' +
      '</div>' +
    '</details>';

  targetSection.append(wrap);

  function parseMetricsAndParams() {
    const m = {};
    document.querySelectorAll('#metrics .metric').forEach(row => {
      const spans = row.querySelectorAll('span, strong, b');
      if (spans.length >= 2) {
        const key = spans[0].textContent.trim();
        const raw = spans[spans.length - 1].textContent.trim();
        const num = parseFloat(raw.replace(/,/g, '').replace(/[^\d.-]/g, ''));
        if (!Number.isNaN(num)) m[key] = num;
        if (key === '狀態') m['狀態數值'] = raw.includes('穩定') ? 1 : 0;
      }
    });
    const p = [];
    document.querySelectorAll('#params input[type="range"], aside.panel input[type="range"]').forEach(inp => {
      p.push(parseFloat(inp.value));
    });
    if (isThermal) {
      const resSel = document.getElementById('resolution');
      if (resSel) m['解析度寬'] = parseFloat(resSel.value);
    }
    return { m, p };
  }

  function drawSpark(val, label) {
    const cvs = document.getElementById('lm-spark');
    const lbl = document.getElementById('lm-spark-val');
    if (!cvs || val === undefined || Number.isNaN(val)) return;
    history.push(val);
    if (history.length > 90) history.shift();
    if (lbl) lbl.textContent = label + ': ' + val.toFixed(2);

    const ctx = cvs.getContext('2d');
    const w = cvs.width, h = cvs.height;
    ctx.clearRect(0, 0, w, h);
    if (history.length < 2) return;
    const min = Math.min(...history);
    const max = Math.max(...history);
    const span = Math.max(1e-4, max - min);

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    history.forEach((v, i) => {
      const x = (i / (history.length - 1)) * (w - 12) + 6;
      const y = h - 8 - ((v - min) / span) * (h - 16);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }

  function renderSnaps() {
    const box = document.getElementById('lm-snap-box');
    if (!box || snapshots.length === 0) return;
    const rows = snapshots.map((s, idx) =>
      '<tr><td>#' + (idx + 1) + '</td><td>' + s.time + '</td><td>' + s.params + '</td><td>' + s.metrics + '</td></tr>'
    ).join('');
    box.innerHTML = '<table class="lm-snap-table"><thead><tr><th>#</th><th>時間</th><th>參數設定</th><th>實驗指標</th></tr></thead><tbody>' + rows + '</tbody></table>';
  }

  document.getElementById('lm-snap-btn')?.addEventListener('click', () => {
    const { m, p } = parseMetricsAndParams();
    const sec = Math.floor((Date.now() - startTime) / 1000);
    const timeStr = String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0');
    if (labId === 'gap' && window.__caveduGapState) {
      const gs = window.__caveduGapState;
      // 基準只能在穩定窗後記錄；同條件不覆寫原基準，
      // 換了實驗條件（質量/目標/阻力）則允許在此新條件重跑基準。
      const cond = gapConditionOf(gs);
      const wantBaseline = !gapBaseline || gapBaseline.envDiff <= 0 || !gapSameCondition(cond, gapBaseline);
      if (wantBaseline && gs.envDiff > 0 && gapIsStable(gs)) {
        gapBaseline = {
          mass: gs.params.mass,
          kp: gs.params.kp,
          kd: gs.params.kd,
          target: gs.params.target,
          dragA: gs.dragA,
          dragB: gs.dragB,
          envDiff: gs.envDiff
        };
      }
      const paramStr = `Kp=${gs.params.kp} / Kd=${gs.params.kd} / T=${gs.params.target}m / M=${gs.params.mass}x`;
      const metricStr = Object.entries(gs.metrics).map(([k, v]) => k + '=' + v).join(' · ');
      gapRuns.push(gs.buildExport());
      snapshots.push({ time: timeStr, params: paramStr, metrics: metricStr || '--' });
    } else {
      const metricText = Object.entries(m).slice(0, 4).map(([k, v]) => k + '=' + v).join(' · ');
      snapshots.push({ time: timeStr, params: p.slice(0, 4).join(' / '), metrics: metricText || '--' });
    }
    renderSnaps();
  });

  const gapRuns = [];

  document.getElementById('lm-csv-btn')?.addEventListener('click', () => {
    if (snapshots.length === 0) {
      document.getElementById('lm-snap-btn')?.click();
    }
    if (labId === 'gap' && window.__caveduGapState) {
      const payload = window.__caveduGapState.buildExport();
      const cols = Object.keys(payload);
      const rows = (gapRuns.length ? gapRuns : [payload]).map(r => cols.map(k => JSON.stringify(r[k] ?? '')).join(','));
      const csv = [cols.join(',')].concat(rows).join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'cavedu-gap-experiment-log.csv';
      a.click();
      URL.revokeObjectURL(a.href);
      return;
    }
    const csv = ['Index,Time,Params,Metrics'].concat(
      snapshots.map((s, i) => `${i + 1},"${s.time}","${s.params}","${s.metrics}"`)
    ).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `cavedu-${labId}-experiment-log.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  });

  function renderGapHint() {
    const el = document.getElementById('lm-gap-hint');
    const gs = window.__caveduGapState;
    if (!el || !gs) return;
    const stableSec = (gapStableSteps(gs) / 120).toFixed(1);
    let msg, warn = false;
    if (!gapBaseline || gapBaseline.envDiff <= 0) {
      msg = gapIsStable(gs)
        ? '✅ 已穩定 ≥ 2.5s，現在按「記錄本次調參快照」即可留存基準。'
        : '⏳ 基準尚未記錄：參數不變連續運行穩定窗 ' + stableSec + ' / 2.5s，穩定後按「記錄本次調參快照」。';
    } else if (!gapSameCondition(gapConditionOf(gs), gapBaseline)) {
      warn = true;
      msg = '⚠️ 實驗條件已改變（基準：質量 ' + gapBaseline.mass + '×、目標 ' + gapBaseline.target +
        ' m、阻力 A=' + gapBaseline.dragA + ' / B=' + gapBaseline.dragB +
        '），關卡 3 不會判定。把條件調回基準值只改 Kp/Kd，或在此新條件穩定 ≥ 2.5s（目前 ' +
        stableSec + 's）後按快照重跑基準。';
    } else if (gs.params.kp === gapBaseline.kp && gs.params.kd === gapBaseline.kd) {
      msg = '🎯 條件與基準相同（環境差異基準 ' + gapBaseline.envDiff.toFixed(3) +
        ' m）。現在只調整 Kp/Kd，調完等穩定窗 ≥ 2.5s 再判定。';
    } else if (!gapIsStable(gs)) {
      msg = '⏳ 已調參，穩定窗 ' + stableSec + ' / 2.5s，參數不變等滿 2.5s 才判定（目前差異比 ' +
        Math.round(gs.envDiff / gapBaseline.envDiff * 100) + '%，需 ≤ 80%）。';
    } else {
      const ratio = Math.round(gs.envDiff / gapBaseline.envDiff * 100);
      msg = ratio <= 80
        ? '🏆 同條件調參成功：差異比 ' + ratio + '%（≤ 80%），關卡 3 完成。'
        : '📐 已穩定判定：差異比 ' + ratio + '%，還差一點，需 ≤ 80%，再調整 Kp/Kd 試試。';
    }
    el.textContent = msg;
    el.classList.toggle('warn', warn);
  }

  setInterval(() => {
    const elapsed = Math.floor((Date.now() - startTime) / 1000);
    const timerEl = document.getElementById('lm-timer');
    if (timerEl) {
      timerEl.textContent = '實作時間 ' + String(Math.floor(elapsed / 60)).padStart(2, '0') + ':' + String(elapsed % 60).padStart(2, '0');
    }

    const { m, p } = parseMetricsAndParams();
    list.forEach((mission, idx) => {
      if (!completed.has(idx)) {
        try {
          if (mission.check(m, p)) {
            completed.add(idx);
            const row = document.querySelector(`.lm-item[data-idx="${idx}"]`);
            if (row) {
              row.classList.add('done');
              const chk = row.querySelector('.lm-check');
              if (chk) chk.textContent = '✓';
            }
          }
        } catch {}
      }
    });

    const cntEl = document.getElementById('lm-count');
    const barEl = document.getElementById('lm-bar');
    if (cntEl) cntEl.textContent = `完成 ${completed.size} / ${list.length}`;
    if (barEl) barEl.style.width = `${(completed.size / list.length) * 100}%`;

    const firstKey = Object.keys(m)[0];
    if (firstKey) drawSpark(m[firstKey], firstKey);
    if (labId === 'gap') renderGapHint();
  }, 250);
})();
