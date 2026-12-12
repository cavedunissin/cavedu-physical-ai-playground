(() => {
  let id = document.currentScript?.dataset.lab || 'home';
  if (id === 'dynamic') id = new URLSearchParams(location.search).get('id') || 'arm';
  if (id === 'thermal-mode') id = new URLSearchParams(location.search).get('mode') || 'thermal';

  const m = {
    world: 'A*、文字規則解析、Canvas 2D',
    asset: 'Three.js 0.169.0、Rapier 0.14.0、模型匯入',
    arm: '平面 IK、Canvas 2D',
    slam: '虛擬測距、佔據網格',
    fleet: '多代理局部避讓',
    learn: 'Q-learning',
    data: '二維合成資料、JSON',
    drive: '道路追蹤與煞車',
    human: '關節姿態與重心投影',
    drone: 'PD 控制',
    gap: '參數擾動比較',
    factory: '離散派工',
    air: 'D2Q9 LBM、TypedArray、Canvas 2D',
    thermal: 'D2Q9 LBM、被動純量、TypedArray、Canvas 2D',
    hvac: 'D2Q9 LBM、左右送風對照、Canvas 2D',
    wind: 'D2Q9 LBM、尾流觀測、Canvas 2D',
    hand: 'MediaPipe Tasks Vision、平面 IK、Canvas 2D',
    engineering: 'OpenFOAM 字典產生、Reynolds 數估計、Python 腳本輸出',
    so101: 'MuJoCo WASM、MJCF、MediaPipe',
    thermal3d: 'WebGPU、WGSL、三維純量對流擴散',
    photo: 'Three.js 0.169.0、GLTF/OBJ/STL、InstancedMesh、2D 投影、D2Q9 LBM',
    softgrasp: 'Three.js 0.169.0、ColladaLoader、PBD 質點距離約束、力回授、Q-learning、MediaPipe',
    vla: 'Canvas 2D、平面 IK、Action Chunk、虛擬 224×224 RGB 觀測、Remote JSON Adapter',
    lab01: 'Three.js 0.169.0、Rapier 0.14.0、CCD、120 Hz 子步、運動學夾爪',
    home: 'HTML、CSS、JavaScript、GitHub Pages'
  };

  const topics = {
    home: ['從任選實驗頁挑一個可調參數', '比較兩個實驗頁的輸出指標', '找出某個實驗的簡化假設並提出驗證方法'],
    world: ['倉儲走道與機器人起點', '貨架密度與路徑長度', '新增障礙後是否仍可到達目標'],
    asset: ['物件質量與碰撞體尺寸', '不同材質的滑動距離', '機器人推動物體時的碰撞反應'],
    arm: ['目標點位置', '工作空間邊界', '多個可達與不可達目標'],
    slam: ['障礙物分布', '感測器射程', '地圖覆蓋率與定位假設'],
    fleet: ['機器人數量', '目標分散程度', '局部避讓是否造成壅塞'],
    learn: ['探索率', '訓練回合數', '成功率與路徑效率'],
    data: ['物件數量', '類別平衡', '標註框是否涵蓋物件'],
    drive: ['彎道曲率', '車速', '追蹤誤差與煞停距離'],
    human: ['關節角度', '重心投影', '姿態是否落在支撐區域'],
    drone: ['目標高度', '比例與微分增益', '超越量與穩定時間'],
    gap: ['質量擾動', '阻力變化', '同一控制器的穩健度'],
    factory: ['工單數量', '機台故障率', '完工時間與等待時間'],
    air: ['入口速度', '導流板周圍流場', '流速分布與偏折變化'],
    thermal: ['熱源強度', '風扇數量', '平均溫度與熱點位置'],
    hvac: ['送風方向', '風口數量', '溫度分布與死角'],
    wind: ['入口速度', '運動黏度', '尾流速度虧損與振盪'],
    hand: ['手勢目標位置', '夾爪開合門檻', '操作延遲與可達性'],
    engineering: ['入口速度', '運動黏度', 'Reynolds 數與層流假設邊界'],
    so101: ['各軸目標角度', '致動器追蹤反應', '關節限位與姿態變化'],
    thermal3d: ['熱源強度', '指定風速', '不同高度切片的溫度變化'],
    photo: ['預設網格形狀', '模型旋轉角度', '二維投影流場差異'],
    softgrasp: ['目標物體材質', '夾爪配置與摩擦係數', '接觸負荷、變形與安全夾力區間'],
    vla: ['自然語言指令', 'Action Horizon 長度', '軌跡平滑度與易損物體抓取策略'],
    lab01: ['斜面摩擦 μ 與下滑加速度', '自由落體實測 vs 理論落地時間', '夾爪接觸 μ 與抓取成敗', '錯誤 Collider 形狀與懸空高度', '顯示／隱藏 Collision Mesh 比對', 'μ 接近臨界值 0.47 時的靜止條件', '五種形狀的碰撞體線框差異', '放開夾爪後的落回行為']
  };

  const names = {
    home: '首頁導覽',
    world: '文字生成模擬世界',
    asset: 'SimReady 資產工作室',
    arm: '機械手臂',
    slam: 'SLAM 建圖',
    fleet: '群體智慧',
    learn: '機器人學習',
    data: '合成資料',
    drive: '自主駕駛',
    human: '人形機器人',
    drone: '無人機',
    gap: 'Sim2Real',
    factory: '智慧工廠',
    air: 'CFD 氣流',
    thermal: '廠房熱流',
    hvac: '空調配置比較',
    wind: '虛擬風洞',
    hand: '手勢遙操作',
    engineering: '工程 CFD',
    so101: 'SO-101 MuJoCo',
    thermal3d: 'WebGPU 三維熱傳',
    photo: '照片虛擬風洞',
    softgrasp: '柔性物體夾取實驗室',
    vla: 'VLA 視覺語言動作實驗室',
    lab01: 'Interactive Lab #01：物理與碰撞'
  };

  const cases = topics[id] || ['主要控制參數', '初始條件', '輸出指標與限制'];
  const title = names[id] || '本頁實驗';

  const section = document.createElement('section');
  section.className = 'tech-info-panel';
  section.innerHTML =
    '<h3>隨機測試案例與 AI 輔助 Prompt</h3>' +
    '<p>抽取不同操作條件，照著案例在本頁手動調整並觀察結果；建議條件僅供探索練習，並非標準答案。</p>' +
    '<div id="randomCase" aria-live="polite"></div>' +
    '<div class="controls">' +
    '<button id="drawCase" type="button">抽一個隨機案例</button>' +
    '<button id="copyCase" type="button" class="secondary">複製 AI 提示</button>' +
    '</div>' +
    '<p id="copyStatus" role="status"></p>';
  (document.querySelector('main') || document.body).append(section);

  let prompt = '';
  let lastKey = '';
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const num = (min, max, step) => {
    const v = min + Math.floor(Math.random() * ((max - min) / step + 1)) * step;
    return Math.round(v / step) * step;
  };
  function conditions() {
    if (id !== 'lab01') return '';
    return '｜建議條件：斜面 μ = ' + num(0, 0.5, 0.05).toFixed(2) +
      '、夾爪接觸 μ = ' + num(0, 0.5, 0.05).toFixed(2) +
      '、錯誤 Collider 形狀 ' + pick(['立方體', '球體', '圓柱體', '不規則方體']);
  }
  const controls = {
    lab01: '本頁實際控制項（請只用這些，不要假設其他滑桿）：五個實驗分頁「Mesh 比較／自由落體／斜面摩擦／夾爪抓取／錯誤 Collider」；按鈕「開始實驗」「放開夾爪」（抓取成功後出現）「重設場景」；勾選框「顯示 Collision Mesh」。可調參數只有三個：斜面摩擦 μ 滑桿（0–0.50，間隔 0.05，預設 0.25，斜面固定 25°）、夾爪接觸摩擦 μ 滑桿（0–0.50，間隔 0.05，預設 0.10）、錯誤 Collider 形狀下拉選單（立方體／球體／圓柱體／不規則方體，碰撞體為視覺 2 倍大）。固定條件：自由落體方塊 0.30 m、中心起始高度 3.00 m、落差約 2.7 m、理論落地時間約 0.74 s；夾爪方塊質量約 0.055 kg。頁面指標欄會顯示：實測落地時間（s）、預測沿斜面加速度 a = g(sin25° − μcos25°)（m/s²）、抓取成功或滑落結果、視覺與碰撞體尺寸。操作步驟請寫明切換到哪個分頁、滑桿調到多少、按哪個按鈕、記錄指標欄的哪個數字。'
  };
  function draw() {
    let idxA, idxB, key, tries = 0;
    do {
      idxA = Math.floor(Math.random() * cases.length);
      idxB = Math.floor(Math.random() * cases.length);
      if (cases.length > 1 && idxB === idxA) {
        idxB = (idxA + 1 + Math.floor(Math.random() * (cases.length - 1))) % cases.length;
      }
      key = idxA + '-' + idxB;
      tries++;
    } while (key === lastKey && tries < 20);
    lastKey = key;
    const a = cases[idxA];
    const b = cases[idxB];
    const challenge =
      '案例：' + title +
      '｜變因調整：' + a +
      '｜對照觀察：' + b + conditions() +
      '。請在頁面手動設定基準與變化後條件，記錄數據差異、可能原因，以及此教育用模型的限制。';
    prompt =
      '我正在使用 CAVEDU Physical AI Playground 的「' + title +
      '」。請協助我設計並分析一個可重現的小型測試。' + (controls[id] ? controls[id] + ' ' : '') + '測試案例：' + challenge +
      ' 請列出操作步驟、應記錄的指標、預期趨勢（註明推論），並提醒我哪些結論不能由此簡化模擬推得。';
    document.querySelector('#randomCase').innerHTML =
      '<p><strong>' + challenge + '</strong></p>' +
      '<details><summary>查看可複製提示內容</summary><p>' +
      prompt.replace(/&/g, '&amp;').replace(/</g, '&lt;') +
      '</p></details>';
  }

  document.querySelector('#drawCase').onclick = draw;
  document.querySelector('#copyCase').onclick = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      document.querySelector('#copyStatus').textContent = '提示已複製。';
    } catch (e) {
      document.querySelector('#copyStatus').textContent = '瀏覽器未授權剪貼簿；可展開提示後手動複製。';
    }
  };
  draw();

  const info = document.createElement('section');
  info.className = 'tech-info-panel';
  info.innerHTML =
    '<h3>技術與模組套件</h3>' +
    '<p>JavaScript · ' + (m[id] || m.home) + '</p>' +
    '<p>本實驗為 CAVEDU Physical AI Playground 教育與技術展示用途，模擬結果僅供概念驗證與學習參考，不應直接作為正式工程設計、安全評估或商業決策依據。</p>' +
    '<p><a href="https://blog.cavedu.com/" target="_blank" rel="noopener">CAVEDU 技術文章</a> · ' +
    '<a href="https://threejs.org/docs/" target="_blank" rel="noopener">Three.js 文件</a> · ' +
    '<a href="https://developer.mozilla.org/" target="_blank" rel="noopener">Web API 文件</a></p>';
  (document.querySelector('main') || document.body).append(info);
})();
