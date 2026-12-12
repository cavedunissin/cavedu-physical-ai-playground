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
    arm: ['上臂長度與可達範圍', '前臂長度與肘部姿態', '目標點在工作空間邊界內外', '切換肘部方向的兩組 IK 解', '連桿總長與目標誤差', '短連桿造成的不可達區域'],
    slam: ['移動速度與建圖完整度', '感測距離與已知網格數', '感測距離與佔據網格偵測', '高速移動下的地圖缺口', '清除地圖後重新建圖', '目的地選擇與路徑繞行'],
    fleet: ['機器人速度與完成目標數', '避讓半徑與重疊配對', '避讓半徑過大造成的壅塞', '新增機器人後的交通密度', '速度與避讓的取捨', '局部避讓是否保證無碰撞'],
    learn: ['學習率與收斂速度', '探索率與累積獎勵', '每影格訓練步數與回合數', '貪婪策略 vs 持續探索', '高探索率下的路徑效率', '學習率過大造成的震盪'],
    data: ['物件數與標註框數量', '隨機種子與場景重現性', '物件多時的標註重疊', '換種子後的類別分布', '匯出 PNG 與 JSON 標註核對', '物件數上限時的遮擋'],
    drive: ['目標速度與煞停距離', '轉向增益與橫向誤差', '移動障礙物後的減速反應', '高速下的彎道追蹤', '增益過低的切彎', '增益過高的左右擺盪'],
    human: ['軀幹傾角與重心投影', '膝關節彎曲與支撐裕度', '手臂抬升對重心的補償', '傾角極限與靜態平衡範圍', '中立姿勢基準量測', '組合姿勢的平衡判定'],
    drone: ['比例增益與上升速度', '微分增益與超越量', '目標高度與穩定時間', '質量倍率與推力限制', '施加擾動後的回復', '增益過高造成的震盪'],
    gap: ['質量倍率與系統 B 高度差', '同一 PD 增益的穩健度', '環境差異隨時間的變化', '擾動後兩系統的回復差異', '目標高度與誤差比較', '增益提高是否縮小 Sim2Real 差距'],
    factory: ['任務抵達率與佇列長度', '輪詢 vs 最短佇列派工', '工作站 2 故障的產量影響', '抵達率過高時的壅塞', '派工策略與完成任務數', '故障下最短佇列的優勢'],
    air: ['入口速度與流速分布', '運動黏度與流場平滑度', '導流板周圍的偏折', '送風口數與覆蓋範圍', '網格解析度與細節', '流速顯示 vs 溫度純量顯示'],
    thermal: ['熱源強度與平均溫度', '送風口數與熱點位置', '送風溫度基準的影響', '入口速度與熱量帶走速度', '左右送風側的差異', '溫度純量顯示判讀'],
    hvac: ['左側 vs 右側送風比較', '送風口數與溫度死角', '送風溫度與舒適區', '熱源強度下的配置差異', '比較左右送風配置按鈕', '入口速度與混合效果'],
    wind: ['入口速度與尾流長度', '運動黏度與尾流振盪', '圓柱後方的速度虧損', '網格解析度與尾流細節', '流速顯示判讀尾流', '黏度提高後的流場穩定'],
    hand: ['夾爪開合量與抓取門檻', '滑鼠控制末端位置', '錄製與重播軌跡', '匯出 JSON 的軌跡資料', '夾爪全開 vs 半開抓取', '攝影機手勢 vs 滑鼠操作差異'],
    engineering: ['入口速度與雷諾數', '運動黏度與層流假設', 'Re 超過 2300 的警示', '流道高度 H=4 m 的影響', '產生 OpenFOAM 案例腳本', '低速層流範本適用範圍'],
    so101: ['底座旋轉與末端位置', '肩部抬升與肘部彎曲組合', '腕部彎曲與旋轉姿態', '夾爪開合角度', '關節限位附近的姿態', '六軸目標角度的追蹤反應'],
    thermal3d: ['高度切片與溫度分布', '熱源強度與熱點擴散', '指定風速與對流方向', '不同切片的溫度差異', '暫停時切換切片觀察', '風速為零時的純擴散'],
    photo: ['預設形狀與尾流差異', '旋轉角度與流場變化', '入口速度與流速分布', '背景色差門檻與模型品質', '假設厚度與近似模型', '比較角度功能的使用'],
    softgrasp: ['目標物體材質與安全夾力', '夾爪配置與接觸負荷', '摩擦係數與滑落條件', '力回授 vs 手動開合', '夾力過大的損傷累積', '自動搜尋安全夾力結果', '接觸負荷熱圖判讀', '比較全部夾爪的安全區間'],
    vla: ['預設任務指令與執行結果', 'Action horizon 長度影響', '動作速度與軌跡平滑度', '易損物體（草莓）抓取策略', '單步執行觀察 action chunk', '隨機配置後的任務成功率'],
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

  // 參數欄位設定：target 為頁面真實控制項
  // {id} 直接 id；{sel,idx} 動態產生的第 idx 個 input；{tab} data-tab 按鈕
  const R = (key, label, min, max, step, def, target) => ({ key, label, type: 'range', min, max, step, def, target });
  const S = (key, label, options, def, target) => ({ key, label, type: 'select', options, def, target });
  const dyn = idx => ({ sel: '#params input[type=range]', idx });
  const thermalFields = [
    S('view', '顯示', [['speed', '流速'], ['temp', '溫度純量']], 'temp', { id: 'view' }),
    S('resolution', '網格', [['72', '72 × 42'], ['96', '96 × 56'], ['144', '144 × 84']], '96', { id: 'resolution' }),
    R('inlet', '入口速度（格點單位）', 0.015, 0.065, 0.005, 0.045, { id: 'inlet' }),
    R('nu', '運動黏度（格點單位）', 0.06, 0.18, 0.01, 0.075, { id: 'nu' }),
    R('supply', '送風溫度基準（°C）', 16, 30, 1, 22, { id: 'supply' }),
    R('heat', '熱源強度（無量綱）', 0, 15, 1, 6, { id: 'heat' }),
    R('fans', '送風口數', 1, 6, 1, 2, { id: 'fans' }),
    S('layout', '送風側', [['left', '左側'], ['right', '右側']], 'left', { id: 'layout' })
  ];
  const pdFields = [
    R('kp', '比例增益', 0, 15, 0.2, 4, dyn(0)),
    R('kd', '微分增益', 0, 10, 0.2, 2, dyn(1)),
    R('target', '目標高度（m）', 1, 8, 0.5, 5, dyn(2)),
    R('mass', '質量倍率', 0.5, 3, 0.1, 1.6, dyn(3))
  ];
  const PARAMS = {
    lab01: [
      S('tab', '實驗分頁', [['mesh', 'Mesh 比較'], ['fall', '自由落體'], ['slope', '斜面摩擦'], ['grip', '夾爪抓取'], ['wrong', '錯誤 Collider']], 'mesh', { tab: true }),
      R('muSlope', '斜面摩擦 μ', 0, 0.5, 0.05, 0.25, { id: 'muSlope' }),
      R('muGrip', '夾爪接觸 μ', 0, 0.5, 0.05, 0.10, { id: 'muGrip' }),
      S('shape', '錯誤 Collider 形狀', [['cube', '立方體'], ['sphere', '球體'], ['cyl', '圓柱體'], ['irreg', '不規則方體']], 'cube', { id: 'wrongShape' })
    ],
    engineering: [
      S('u', '入口速度（m/s）', [['0.001', '0.001'], ['0.005', '0.005'], ['0.01', '0.01'], ['0.05', '0.05'], ['0.1', '0.1'], ['0.5', '0.5'], ['1', '1'], ['2', '2']], '0.005', { id: 'u' }),
      S('nu', '運動黏度（m²/s）', [['0.000001', '1e-6'], ['0.000015', '1.5e-5（空氣）'], ['0.0001', '1e-4'], ['0.001', '1e-3（水）'], ['0.01', '0.01']], '0.000015', { id: 'nu' })
    ],
    hand: [
      R('grip', '夾爪開合', 0, 1, 0.01, 1, { id: 'grip' })
    ],
    arm: [R('l1', '上臂長度（px）', 60, 200, 5, 145, dyn(0)), R('l2', '前臂長度（px）', 60, 200, 5, 135, dyn(1))],
    slam: [R('speed', '移動速度', 20, 120, 5, 70, dyn(0)), R('range', '感測距離', 50, 250, 10, 170, dyn(1))],
    fleet: [R('speed', '機器人速度', 15, 100, 5, 55, dyn(0)), R('sep', '避讓半徑', 15, 85, 5, 42, dyn(1))],
    learn: [R('alpha', '學習率', 0.05, 1, 0.05, 0.3, dyn(0)), R('eps', '探索率', 0, 1, 0.05, 0.25, dyn(1)), R('rate', '每影格訓練步數', 1, 60, 1, 12, dyn(2))],
    data: [R('count', '物件數', 1, 14, 1, 6, dyn(0)), R('seed', '隨機種子', 1, 1000, 1, 42, dyn(1))],
    drive: [R('speed', '目標速度', 30, 170, 5, 110, dyn(0)), R('gain', '轉向增益', 0.2, 4, 0.1, 1.5, dyn(1))],
    human: [R('lean', '軀幹傾角（度）', -45, 45, 1, 0, dyn(0)), R('knee', '膝關節彎曲（度）', 0, 65, 1, 15, dyn(1)), R('arm', '手臂抬升（度）', -70, 70, 1, 0, dyn(2))],
    drone: pdFields,
    gap: pdFields,
    factory: [R('arrival', '任務抵達率（件／秒）', 0.2, 3, 0.1, 1, dyn(0)), S('policy', '派工策略', [['0', '輪詢'], ['1', '最短佇列']], '1', dyn(1))],
    air: thermalFields, thermal: thermalFields, hvac: thermalFields, wind: thermalFields,
    photo: [
      S('preset', '內建預設網格／模型', [['sphere', '球體'], ['cube', '立方體'], ['cylinder', '圓柱體'], ['airfoil', '翼型'], ['streamlined', '流線型物體'], ['vehicle', '簡化車輛']], 'sphere', { id: 'preset' }),
      R('angle', '旋轉角度（度）', -60, 60, 1, 0, { id: 'angle' }),
      R('speed', '入口速度（格點單位）', 0.015, 0.065, 0.005, 0.045, { id: 'speed' }),
      R('threshold', '背景色差門檻', 15, 150, 1, 55, { id: 'threshold' }),
      R('depth', '假設厚度', 0.1, 1, 0.05, 0.35, { id: 'depth' })
    ],
    so101: [
      R('j0', '底座旋轉（rad）', -1.92, 1.92, 0.01, 0, { sel: '#controls input[type=range]', idx: 0 }),
      R('j1', '肩部抬升（rad）', -1.75, 1.75, 0.01, 0, { sel: '#controls input[type=range]', idx: 1 }),
      R('j2', '肘部彎曲（rad）', -1.69, 1.69, 0.01, 0, { sel: '#controls input[type=range]', idx: 2 }),
      R('j3', '腕部彎曲（rad）', -1.66, 1.66, 0.01, 0, { sel: '#controls input[type=range]', idx: 3 }),
      R('j4', '腕部旋轉（rad）', -2.74, 2.84, 0.01, 0, { sel: '#controls input[type=range]', idx: 4 }),
      R('j5', '夾爪（rad）', -0.17, 1.75, 0.01, 0.8, { sel: '#controls input[type=range]', idx: 5 })
    ],
    softgrasp: [
      S('target', '目標物體', [['balloon', '氣球'], ['berry', '草莓'], ['sponge', '海綿'], ['tofu', '豆腐'], ['egg', '雞蛋'], ['water', '水袋']], 'berry', { id: 'target' }),
      S('gripper', '夾爪配置', [['franka', 'Franka Hand'], ['robotiq', 'Robotiq 2F-85'], ['onrobot', 'OnRobot Soft Gripper'], ['festo', 'Festo Adaptive'], ['so101', 'SO-101']], 'franka', { id: 'gripper' }),
      S('mode', '控制模式', [['force', '力回授'], ['manual', '手動開合']], 'force', { id: 'mode' }),
      R('force', '夾力目標／開合量（相對值）', 0, 100, 1, 0, { id: 'force' }),
      R('friction', '摩擦係數（假設）', 0.1, 1, 0.05, 0.5, { id: 'friction' }),
      { key: 'heat', label: '接觸負荷熱圖', type: 'check', def: true, target: { id: 'heat' } }
    ],
    thermal3d: [
      R('slice', '高度切片', 0, 23, 1, 12, { id: 'slice' }),
      R('heat', '熱源強度', 0, 10, 1, 5, { id: 'heat' }),
      R('wind', '指定風速', 0, 0.3, 0.01, 0.1, { id: 'wind' })
    ],
    vla: [
      S('preset', '預設任務', [
        ['Put the red cube into the blue container.', '紅方塊放入藍容器'],
        ['Put the green cube into the yellow container.', '綠方塊放入黃容器'],
        ['Sort the objects by color.', '依顏色分類'],
        ['Pick up the strawberry gently.', '輕拿草莓'],
        ['Move the balloon to the safe area.', '氣球移到安全區']
      ], 'Put the red cube into the blue container.', { id: 'preset' }),
      R('horizon', 'Action horizon', 1, 16, 1, 8, { id: 'horizon' }),
      R('speed', '動作速度', 1, 12, 1, 6, { id: 'speed' })
    ]
  };
  // 套用後需按的頁面按鈕（讓參數生效）與狀態提示
  const APPLY_CLICK = { air: 'reset', thermal: 'reset', hvac: 'reset', wind: 'reset' };
  const APPLY_NOTE = {
    lab01: '參數已套用到頁面（分頁、滑桿、形狀選單），按「開始實驗」即可觀察。',
    air: '參數已套用並重置場（重置／套用），流場重新計算中。',
    thermal: '參數已套用並重置場（重置／套用），流場重新計算中。',
    hvac: '參數已套用並重置場（重置／套用），流場重新計算中。',
    wind: '參數已套用並重置場（重置／套用），流場重新計算中。',
    photo: '參數已套用到頁面；按「套用並開始」以新速度／形狀重跑，門檻與厚度需按「由照片建立近似模型」才生效。',
    softgrasp: '參數已套用到頁面（物體、夾爪、模式、夾力、摩擦），按「抬升／搬運」觀察。',
    vla: '參數已套用到頁面（任務指令、horizon、速度），按「執行任務」或「單步」觀察。',
    so101: '六軸目標角度已套用到滑桿；需先按「載入 SO-101」載入引擎才會動。',
    engineering: '入口速度與運動黏度已套用，雷諾數估計已更新；按「產生並下載案例 Python 腳本」取得案例。'
  };

  const controls = {
    lab01: '本頁實際控制項（請只用這些，不要假設其他滑桿）：五個實驗分頁「Mesh 比較／自由落體／斜面摩擦／夾爪抓取／錯誤 Collider」；按鈕「開始實驗」「放開夾爪」（抓取成功後出現）「重設場景」；勾選框「顯示 Collision Mesh」。可調參數只有三個：斜面摩擦 μ 滑桿（0–0.50，間隔 0.05，預設 0.25，斜面固定 25°）、夾爪接觸摩擦 μ 滑桿（0–0.50，間隔 0.05，預設 0.10）、錯誤 Collider 形狀下拉選單（立方體／球體／圓柱體／不規則方體，碰撞體為視覺 2 倍大）。固定條件：自由落體方塊 0.30 m、中心起始高度 3.00 m、落差約 2.7 m、理論落地時間約 0.74 s；夾爪方塊質量約 0.055 kg。頁面指標欄會顯示：實測落地時間（s）、預測沿斜面加速度 a = g(sin25° − μcos25°)（m/s²）、抓取成功或滑落結果、視覺與碰撞體尺寸。操作步驟請寫明切換到哪個分頁、滑桿調到多少、按哪個按鈕、記錄指標欄的哪個數字。',
    engineering: '本頁實際控制項：兩個數字輸入「入口速度 m/s」（0.001–10，預設 0.005）與「運動黏度 m²/s」（1e-6–0.1，預設 1.5e-5），流道高度固定 H = 4 m；頁面即時顯示估計雷諾數 Re = uH/ν 與層流/超臨界警示（臨界 2300）。按鈕只有「產生並下載案例 Python 腳本」，下載後需在本機 OpenFOAM 環境執行，本頁不做實際求解。操作步驟請寫明輸入數值、記錄 Re 與警示文字。',
    hand: '本頁實際控制項：滑桿只有「夾爪開合」（0–1，預設 1）；按鈕「啟用攝影機」「關閉攝影機」「開始錄製」「重播」「匯出 JSON」「重置」。末端位置由滑鼠/觸控或攝影機手掌位置控制，拇指食指距離控制夾爪；抓取是距離門檻附著近似，不是接觸物理。操作步驟請寫明夾爪開合值與按哪個按鈕。',
    arm: '本頁實際控制項：滑桿「上臂長度（px）」（60–200，預設 145）與「前臂長度（px）」（60–200，預設 135）；點選畫布設定目標點；按鈕「切換肘部方向」「暫停」「重置」「匯出資料」。指標欄顯示關節 1/2 角度與目標誤差（px）。平面雙連桿 IK，非六軸抓取規劃。',
    slam: '本頁實際控制項：滑桿「移動速度」（20–120，預設 70）與「感測距離」（50–250，預設 170）；點選畫布設定目的地；按鈕「清除地圖」「暫停」「重置」「匯出資料」。指標欄顯示已知網格與佔據網格數。已知模擬姿態的佔據網格建圖，非完整 SLAM 定位。',
    fleet: '本頁實際控制項：滑桿「機器人速度」（15–100，預設 55）與「避讓半徑」（15–85，預設 42）；按鈕「新增機器人」（上限 40 台）「暫停」「重置」「匯出資料」。指標欄顯示機器人數、完成目標、重疊配對。局部控制不保證完全無碰撞。',
    learn: '本頁實際控制項：滑桿「學習率」（0.05–1，預設 0.3）、「探索率」（0–1，預設 0.25）、「每影格訓練步數」（1–60，預設 12）；按鈕「貪婪策略／恢復探索」「暫停」「重置」「匯出資料」。指標欄顯示訓練步數、回合數、累積獎勵。網格 MDP 表格式 Q-learning。',
    data: '本頁實際控制項：滑桿「物件數」（1–14，預設 6）與「隨機種子」（1–1000，預設 42）；按鈕「隨機變更種子」「暫停」「重置」「匯出資料」（匯出 PNG 與邊界框 JSON）。指標欄顯示物件數、隨機種子、標註數。二維合成資料，非三維深度圖或分割。',
    drive: '本頁實際控制項：滑桿「目標速度」（30–170，預設 110）與「轉向增益」（0.2–4，預設 1.5）；按鈕「移動障礙物」「暫停」「重置」「匯出資料」。指標欄顯示速度（px/s）、橫向誤差、障礙距離。簡化道路追蹤與距離煞車模型，非正式自駕系統。',
    human: '本頁實際控制項：滑桿「軀幹傾角（度）」（-45–45，預設 0）、「膝關節彎曲（度）」（0–65，預設 15）、「手臂抬升（度）」（-70–70，預設 0）；按鈕「中立姿勢」「暫停」「重置」「匯出資料」。指標欄顯示重心投影、支撐裕度、靜態平衡（範圍內/外）。平面靜態關節模型，非動態人形步態。',
    drone: '本頁實際控制項：滑桿「比例增益」（0–15，預設 4）、「微分增益」（0–10，預設 2）、「目標高度（m）」（1–8，預設 5）、「質量倍率」（0.5–3，預設 1.6）；按鈕「施加擾動」「暫停」「重置」「匯出資料」。指標欄顯示系統 A 高度、誤差、速度。垂直質點 PD 模擬，含推力限制與阻力。',
    gap: '本頁實際控制項：滑桿「比例增益」（0–15，預設 4）、「微分增益」（0–10，預設 2）、「目標高度（m）」（1–8，預設 5）、「質量倍率」（0.5–3，預設 1.6，系統 B 的質量）；按鈕「施加擾動」「暫停」「重置」「匯出資料」。指標欄顯示系統 A/B 高度、誤差、環境差異。兩個模擬系統比較，不使用實體機器人資料。',
    factory: '本頁實際控制項：滑桿「任務抵達率（件／秒）」（0.2–3，預設 1）與「派工」（0 輪詢，1 最短佇列，預設 1）；按鈕「切換工作站 2 故障」「暫停」「重置」「匯出資料」。指標欄顯示完成任務、待處理任務、每分鐘產量、工作站 2 狀態。離散事件生產佇列模型。',
    air: '本頁實際控制項（氣流模擬）：顯示選單（流速/溫度純量）、網格選單（72×42/96×56/144×84）、滑桿「入口速度」（0.015–0.065，預設 0.045）、「運動黏度」（0.06–0.18，預設 0.075）、「送風溫度基準 °C」（16–30，預設 22）、「熱源強度」（0–15，預設 6）、「送風口數」（1–6，預設 2）、送風側選單（左/右）。參數需按「重置／套用」才生效；另有「暫停」「匯出場資料 CSV」「比較左右送風配置」。D2Q9 LBM 教育模型。',
    thermal: '本頁實際控制項（廠房熱流）：顯示選單（流速/溫度純量，預設溫度）、網格選單（72×42/96×56/144×84）、滑桿「入口速度」（0.015–0.065，預設 0.045）、「運動黏度」（0.06–0.18，預設 0.075）、「送風溫度基準 °C」（16–30，預設 22）、「熱源強度」（0–15，預設 6）、「送風口數」（1–6，預設 2）、送風側選單（左/右）。參數需按「重置／套用」才生效；另有「暫停」「匯出場資料 CSV」「比較左右送風配置」。D2Q9 LBM 被動純量教育模型。',
    hvac: '本頁實際控制項（空調配置比較）：顯示選單（流速/溫度純量，預設溫度）、網格選單（72×42/96×56/144×84）、滑桿「入口速度」（0.015–0.065，預設 0.045）、「運動黏度」（0.06–0.18，預設 0.075）、「送風溫度基準 °C」（16–30，預設 22）、「熱源強度」（0–15，預設 6）、「送風口數」（1–6，預設 2）、送風側選單（左/右）。參數需按「重置／套用」才生效；「比較左右送風配置」以相同初始條件比較兩側。D2Q9 LBM 教育模型。',
    wind: '本頁實際控制項（虛擬風洞）：顯示選單（流速/溫度純量，預設流速）、網格選單（72×42/96×56/144×84）、滑桿「入口速度」（0.015–0.065，預設 0.045）、「運動黏度」（0.06–0.18，預設 0.075）、「送風溫度基準 °C」（16–30，預設 22）、「熱源強度」（0–15，預設 6）、「送風口數」（1–6，預設 2）、送風側選單（左/右）。參數需按「重置／套用」才生效；另有「暫停」「匯出場資料 CSV」。圓柱障礙物尾流，D2Q9 LBM 教育模型。',
    photo: '本頁實際控制項：預設形狀選單（球體/立方體/圓柱體/翼型/流線型物體/簡化車輛/目前上傳模型）、滑桿「旋轉角度（度）」（-60–60，預設 0，即時生效）、「入口速度（格點單位）」（0.015–0.065，預設 0.045，按「套用並開始」生效）、「背景色差門檻」（15–150，預設 55）與「假設厚度」（0.1–1，預設 0.35，兩者按「由照片建立近似模型」時讀取）；按鈕「套用並開始」「暫停／繼續」「比較角度」「匯出 STL」「匯出流場 CSV」；可上傳照片或 GLB/OBJ/STL 模型。2D 投影 D2Q9 LBM 教育模型。',
    so101: '本頁實際控制項：六個關節目標角度滑桿（rad）「底座旋轉」（約 ±1.92）、「肩部抬升」（約 ±1.75）、「肘部彎曲」（約 ±1.69）、「腕部彎曲」（約 ±1.66）、「腕部旋轉」（-2.74–2.84）、「夾爪」（-0.17–1.75，預設 0.8）；按鈕「載入 SO-101」（先載入 MuJoCo WASM 引擎）「重置」「啟用手勢」「關閉攝影機」。未提供末端 IK，手勢為關節空間映射。',
    softgrasp: '本頁實際控制項：選單「目標物體」（氣球/草莓/海綿/豆腐/雞蛋/水袋）、「夾爪配置」（Franka Hand/Robotiq 2F-85/OnRobot Soft Gripper/Festo Adaptive/SO-101）、「控制模式」（力回授/手動開合）；滑桿「夾力目標／開合量（相對值）」（0–100）、「摩擦係數（假設）」（0.1–1，預設 0.5）；勾選「接觸負荷熱圖」。按鈕「抬升／搬運」「放置」「重置」「自動搜尋安全夾力」「比較全部夾爪」「訓練 Q-learning 策略」「啟用手勢」。指標顯示接觸負荷、變形、損傷%。材料/力/損傷為假設模型，非工程級 FEM。注意切換物體或夾爪會重置夾力為 0。',
    thermal3d: '本頁實際控制項：滑桿「高度切片」（0–23，預設 12，暫停時亦可切換）、「熱源強度」（0–10，預設 5）、「指定風速」（0–0.3，預設 0.1）；按鈕「啟動 GPU」（先初始化 WebGPU）「暫停／繼續」「重置溫度場」。64×40×24 網格，指定均勻速度場的三維對流擴散，非完整 Navier–Stokes CFD。',
    vla: '本頁實際控制項：預設任務選單（5 個英文指令，選取後填入自然語言指令欄）、滑桿「Action horizon」（1–16，預設 8）與「動作速度」（1–12，預設 6）；控制策略選單（Browser rule-based policy / Remote JSON adapter，遠端需自備 HTTPS endpoint）；按鈕「執行任務」「單步」「停止」「重置場景」「隨機配置」。預設為規則式代理使用場景真值，非神經網路視覺辨識；平面運動學與抓取附著是教育近似。'
  };

  const cases = topics[id] || ['主要控制參數', '初始條件', '輸出指標與限制'];
  const title = names[id] || '本頁實驗';
  const fields = PARAMS[id] || [];
  const $id = s => document.getElementById(s);
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const decimals = step => { const s = String(step); return s.includes('.') ? s.split('.')[1].length : 0; };
  const fmtVal = (f, v) => f.type === 'range' ? Number(v).toFixed(decimals(f.step)) : v;
  const fieldHtml = f => {
    if (f.type === 'select') return '<label>' + esc(f.label) + ' <select id="rc_' + f.key + '">' +
      f.options.map(o => '<option value="' + esc(o[0]) + '"' + (o[0] === f.def ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select></label>';
    if (f.type === 'check') return '<label><input type="checkbox" id="rc_' + f.key + '"' + (f.def ? ' checked' : '') + '> ' + esc(f.label) + '</label>';
    return '<label>' + esc(f.label) + ' <output id="rc_' + f.key + 'Val">' + fmtVal(f, f.def) + '</output>' +
      '<input id="rc_' + f.key + '" type="range" min="' + f.min + '" max="' + f.max + '" step="' + f.step + '" value="' + f.def + '"></label>';
  };

  const section = document.createElement('section');
  section.className = 'tech-info-panel';
  section.innerHTML =
    '<h3>隨機測試案例與 AI 輔助 Prompt</h3>' +
    '<p>抽取不同操作條件，照著案例在本頁手動調整並觀察結果；建議條件僅供探索練習，並非標準答案。</p>' +
    '<div id="randomCase" aria-live="polite"></div>' +
    (fields.length ? '<div id="caseParams" style="display:grid;gap:10px;margin:14px 0">' + fields.map(fieldHtml).join('') + '</div>' : '') +
    '<div class="controls">' +
    '<button id="drawCase" type="button">抽一個隨機案例</button>' +
    (fields.length ? '<button id="applyCase" type="button" class="secondary">套用到頁面</button>' : '') +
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
  const fieldEl = f => $id('rc_' + f.key);
  const fieldVal = f => f.type === 'check' ? fieldEl(f).checked : fieldEl(f).value;
  const fieldText = f => {
    if (f.type === 'check') return f.label + ' ' + (fieldVal(f) ? '開' : '關');
    if (f.type === 'select') { const o = f.options.find(o => o[0] === fieldVal(f)); return f.label + ' ' + (o ? o[1] : fieldVal(f)); }
    return f.label + ' = ' + fmtVal(f, fieldVal(f));
  };
  function conditions() {
    if (!fields.length) return '';
    return '｜條件：' + fields.map(fieldText).join('、');
  }
  function targetEl(f) {
    const t = f.target;
    if (t.id) return $id(t.id);
    if (t.sel) return document.querySelectorAll(t.sel)[t.idx] || null;
    return null;
  }
  function applyToPage() {
    if (!fields.length) return;
    let missing = 0;
    for (const f of fields) {
      if (f.target.tab) {
        const btn = document.querySelector('[data-tab="' + fieldVal(f) + '"]');
        if (btn) btn.click(); else missing++;
        continue;
      }
      const el = targetEl(f);
      if (!el) { missing++; continue; }
      if (f.type === 'check') { el.checked = fieldVal(f); el.dispatchEvent(new Event('change', { bubbles: true })); }
      else if (f.type === 'select') { el.value = fieldVal(f); el.dispatchEvent(new Event('change', { bubbles: true })); }
      else { el.value = fieldVal(f); el.dispatchEvent(new Event('input', { bubbles: true })); }
    }
    if (APPLY_CLICK[id]) { const b = $id(APPLY_CLICK[id]); if (b) b.click(); }
    $id('copyStatus').textContent = (APPLY_NOTE[id] || '參數已套用到頁面控制項。') +
      (missing ? '（有 ' + missing + ' 個控制項尚未載入，未能套用）' : '');
  }
  function syncParamLabels() {
    for (const f of fields) if (f.type === 'range') $id('rc_' + f.key + 'Val').textContent = fmtVal(f, fieldVal(f));
  }
  function randomizeParams() {
    for (const f of fields) {
      if (f.type === 'select') fieldEl(f).value = pick(f.options)[0];
      else if (f.type === 'check') fieldEl(f).checked = Math.random() < 0.5;
      else fieldEl(f).value = num(f.min, f.max, f.step);
    }
    syncParamLabels();
  }
  function draw(autoApply = true) {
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
    randomizeParams();
    render(cases[idxA], cases[idxB]);
    if (autoApply) applyToPage();
  }
  let curA = '', curB = '';
  function render(a, b) {
    curA = a; curB = b;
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
  if (fields.length) {
    document.querySelector('#applyCase').onclick = applyToPage;
    for (const f of fields) {
      fieldEl(f).addEventListener('input', () => { syncParamLabels(); render(curA, curB); });
      fieldEl(f).addEventListener('change', applyToPage);
    }
  }
  document.querySelector('#copyCase').onclick = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      document.querySelector('#copyStatus').textContent = '提示已複製。';
    } catch (e) {
      document.querySelector('#copyStatus').textContent = '瀏覽器未授權剪貼簿；可展開提示後手動複製。';
    }
  };
  draw(false);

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
