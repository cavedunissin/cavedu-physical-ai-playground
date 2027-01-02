(() => {
  const _rootPrefix = /\/labs\/[^/]+(\/|$)/.test(location.pathname) ? '../../' : (/\/worldforge(\/|$)/.test(location.pathname) ? '../' : '');
  document.documentElement.lang = 'zh-Hant';
  if (!document.querySelector('script[src*="fun-eggs.js"]')) {
    const fe = document.createElement('script');
    fe.src = _rootPrefix + 'fun-eggs.js?v=4';
    document.head.append(fe);
  }

  // Global Light / Dark Theme Toggle (persisted in localStorage)
  (() => {
    const saved = localStorage.getItem('cavedu-theme') || 'dark';
    const applyTheme = (mode) => {
      document.documentElement.setAttribute('data-theme', mode);
      localStorage.setItem('cavedu-theme', mode);
      const b = document.getElementById('cavedu-theme-toggle');
      if (b) b.textContent = mode === 'light' ? '🌙 暗色' : '☀️ 亮色';
    };
    applyTheme(saved);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'cavedu-theme-toggle';
    btn.className = 'theme-toggle-btn';
    btn.textContent = saved === 'light' ? '🌙 暗色' : '☀️ 亮色';
    btn.title = '切換亮色 / 暗色介面';
    btn.addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
      applyTheme(next);
    });
    const nav = document.querySelector('header nav') || document.querySelector('header .header-right');
    if (nav) {
      nav.prepend(btn);
    } else {
      btn.style.position = 'fixed';
      btn.style.top = '12px';
      btn.style.right = '14px';
      btn.style.zIndex = '9999';
      document.body.append(btn);
    }
  })();

  const qs = new URLSearchParams(location.search);
  const isEmbed = qs.get('embed') === '1';
  if (isEmbed) {
    document.body.classList.add('is-embed');
    const fullUrl = new URL(location.href);
    fullUrl.searchParams.delete('embed');
    const pill = document.createElement('a');
    pill.className = 'embed-open-pill';
    pill.href = fullUrl.toString();
    pill.target = '_blank';
    pill.rel = 'noopener noreferrer';
    pill.textContent = 'CAVEDU Playground 全螢幕開啟 ↗';
    document.body.append(pill);
    return;
  }

  let id = document.currentScript?.dataset.lab || 'home';
  if (id === 'dynamic') id = new URLSearchParams(location.search).get('id') || 'arm';
  if (id === 'thermal-mode') id = new URLSearchParams(location.search).get('mode') || 'thermal';
  // WorldForge 同頁兩種入口（?mode=world / ?mode=asset）：技術面板跟著 mode 走，不要寫死 asset
  if (id === 'asset' && /\/worldforge(\/|$)/.test(location.pathname)) {
    const wfMode = new URLSearchParams(location.search).get('mode');
    if (wfMode === 'world' || wfMode === 'asset') id = wfMode;
  }

  const m = {
    world: 'A*、文字規則解析、Canvas 2D',
    asset: 'Three.js 0.169.0、Rapier 0.14.0、模型匯入',
    arm: '平面 IK、Canvas 2D',
    slam: '模擬 LiDAR 點雲、佔據網格',
    fleet: '多代理局部避讓',
    learn: 'Q-learning',
    data: '二維合成資料、JSON',
    drive: '道路追蹤與煞車',
    human: '關節姿態與重心投影',
    drone: 'PD 控制',
    gap: '參數擾動比較',
    factory: '視覺檢測＋手臂剔除',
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
    microduck: 'MuJoCo WASM、雙足步態控制、強化學習策略、姿態穩定',
    quadruped: 'MuJoCo WASM、四足對角步態、運動控制、姿態估測',
    bimanual: '雙臂運動學、協同抓取、ACT / Action Chunking、遙操作示範',
    tactile: '視觸覺感測 (GelSight)、接觸力場估測、滑動偵測、柔順控制',
    quadrotor: '6-DoF 剛體動力學、微分平坦性、幾何姿態控制、軌跡追蹤',
    dexhand: '多指靈巧手運動學、在手旋轉 (In-Hand)、接觸力閉合、強化學習',
    gemini: '多模態視覺語言模型 (VLM)、空間指代 (Pointing)、具身任務規劃、VLA',
    umi: '手持式夾爪資料採集、魚眼視覺 SLAM、Diffusion Policy、跨本體遷移',
    incontext: '少樣本情境示範 (Few-Shot)、跨任務提示條件化、視覺軌跡檢索、零權重更新適應',
    humanoid_arena: '全身控制 (WBC)、雙足步態與操作耦合、多機對照評估、MuJoCo 物理模擬',
    industrial_arms: '6-DoF 工業臂運動學、碰撞避讓軌跡規劃、cuRobo GPU 最佳化、節拍時間分析',
    simready_pipeline: 'USD / MJCF / URDF 轉換、CoACD 凸分解、質量與慣性張量校準、PBR 材質驗證',
    leisaac: 'LeRobot 資料格式、Isaac Lab / MuJoCo 模擬、遙操作與策略評估、Sim-to-Real 工作流',
    world_models: '潛在空間動態預測、動作條件影片生成、JEPA 表徵學習、想像規劃 (MPC)',
    parallel_rl: 'Three.js InstancedMesh (256 Envs)、PPO 平行強化學習概念、Reward Hacking 視覺化',
    beat_party: 'Three.js PBR、SO-101/Go2/MicroDuck/Allegro 原廠模型、Web Audio 合成器、即時麥克風 FFT',
    xlerobot: 'Three.js PBR、雙原廠 SO-101 STL、MediaPipe 雙手 (numHands=2) 遙操作、第一人稱頭部視角',
    mug_haptics: 'Three.js 0.169.0 (GLTFLoader / USDZLoader)、MediaPipe HandLandmarker (numHands=2)、彈簧阻尼力回饋、Web Audio 陶瓷音效',
    perception_grasp: 'Three.js 3D→2D 投影、圖像分類 Top-K、NanoOWL BBox、NanoSAM 實例分割與 PCA 抓取姿態閉環',
    live_vlm: 'Canvas 2D / WebRTC Webcam、非同步抽幀與本機 Ollama / Jetson VLM API 串接',
    vss_agent: '時間軸事件檢索、傳統單幀 CV 誤報對比與 VLM 上下文事件驗證',
    jetson_edge_loop: '延遲緩衝區積分、控制頻率 (Hz) 與 Action Chunk Horizon 相位誤差模擬',
    jetbot_race: 'Duckietown 黃線循跡、Pure Pursuit 轉向控制與 AI 模型 FPS/車速耦合模擬',
    sensor_fusion: 'Camera / 2D LiDAR / IMU 逆變異數加權感測融合與退化遮蔽補償',
    groot_dual: 'NVIDIA GR00T N1 System 2 慢速 VLM 規劃 × System 1 高頻反應避障雙系統架構',
    gemini_live: 'Gemini Live Interactions API (v1beta WebRTC/DataChannel)、Web Speech / Web Audio 與 mode="immediate" 插話急停',
    genie4_world: 'Genie 4 (models/genie-4) Live Interactions world_setup (<42KB 16:9 JPEG)、WASD user_action 與中途文字引導',
    mujoco_workcell: 'UR5e + Robotiq 2F-85 工作站規格、Canvas 2D 雙鏡頭模擬、P0-01～P0-11 獨立物理驗收器與負例注入（引用 coolbeevip/mujoco-skills 與 MuJoCo Menagerie）',
    microduck_sim2real: '離線 20 Hz、8 秒合成步態回放、策略／地面摩擦／延遲參數掃描、MAE (1–8 s) 速度追蹤評估與 CSV 匯出／疊加比較',
    heuristic_learning: 'MuJoCo 4.0.0 UR5e 10-Seed 配對實測、20/20 Replay 驗證（max error 0.0）、arXiv:2612.48653 論文七大法則與 A/B/C 觀測等待消融沙盒',
    robotics_timeline: '1954–2026 機器人發展編年史互動時間軸與對應 Lab 傳送門',
    gripper_prompt: 'Three.js 程序建模手臂、雙連桿 IK、Prompt-to-Parameter 參數 diff 與夾取成功指數（概念模擬）',
    rcx_easter_egg: '1999 LEGO Mindstorms RCX 互動模擬器（LCD + NQC 循跡程式 + 蜂鳴器）',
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
    factory: ['輸送帶速度與產量', '檢測門檻與誤判好工件', '帶速太快的漏檢逃逸', '手臂速度追不上的 NG', '出貨良率 vs NG 攔截率', '鴨子混入產線會發生什麼事'],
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
    lab01: ['斜面摩擦 μ 與下滑加速度', '自由落體實測 vs 理論落地時間', '夾爪接觸 μ 與抓取成敗', '錯誤 Collider 形狀與懸空高度', '顯示／隱藏 Collision Mesh 比對', 'μ 接近臨界值 0.47 時的靜止條件', '五種形狀的碰撞體線框差異', '放開夾爪後的落回行為'],
    microduck: ['步態頻率與前進速度', '軀幹俯仰角與平衡穩定性', '地形擾動下的步態回復', '關節阻尼與擺動腿軌跡', '左右轉向偏航控制', '策略推理頻率與 Sim2Real 表現'],
    quadruped: ['對角小跑 (Trot) 步態相位', '速度指令與足端擺動高度', '外力推擠下的姿態回復', '地形坡度與足端摩擦係數', '軀幹高度與穩定裕度', 'RL 策略 vs 傳統步態控制器'],
    bimanual: ['左右臂空間協同與避碰', '雙手交接 (Handover) 時序同步', 'Action Chunking 預測長度', '時序集成 (Temporal Ensembling) 平滑度', '非對稱輔助固定與精細操作', '主從遙操作示範資料品質'],
    tactile: ['法向力與切向剪力分布', '物體滑動 (Slip) 早期偵測', '表面微幾何紋理重建', '閉迴路夾力自適應調整', '高解析度彈性體變形場', '視覺與觸覺多模態融合'],
    quadrotor: ['四馬達推力與力矩混控矩陣', '位置外迴路與姿態內迴路級聯控制', 'Minimum-Snap 平滑軌跡追蹤', '側風擾動下的姿態傾角補償', '懸停高度與翻滾／俯仰響應', '高機動航點穿越誤差'],
    dexhand: ['多指力閉合 (Force Closure) 條件', '五指協同在手旋轉物體', '指尖接觸點切換與重抓 (Regrasping)', '高維關節空間控制與肌腱驅動', '視覺-本體感受在手操作策略', '不同物體幾何形狀的泛化能力'],
    gemini: ['開放詞彙自然語言指令理解', '2D/3D 空間點定位與抓取點推理', '長程多步驟任務拆解與錯誤復原', '未見過物體的零樣本泛化', '高層語意規劃與底層動作控制協作', '安全約束與操作邊界檢核'],
    umi: ['無機器人本體的手持示範採集', '腕部廣角相機與側鏡立體視角', '相對末端軌跡 (Relative Action) 表示', '擴散策略 (Diffusion Policy) 多模態動作分布', '資料集規模與跨場景零樣本遷移', '延遲補償與動作推論頻率'],
    incontext: ['示範範例數 (K-shot) 與任務成功率', '無梯度更新下的新技能快速適應', '示範品質與語意相似度影響', '跨物體外觀與空間位置的泛化', '情境視窗長度與動作一致性', '提示示範 vs 微調 (Fine-tuning) 比較'],
    humanoid_arena: ['不同人形構型（G1 / H1 / Figure）動力學差異', '全身平衡與上肢抓取耦合干擾', '多階段移動操作基準測試', '跌倒偵測與站起回復能力', '關節力矩上限與能耗比較', '雙系統架構 (System 1 / System 2) 延遲'],
    industrial_arms: ['關節空間插值 vs 笛卡兒直線路徑', '障礙物避讓與碰撞幾何體間隙', '奇異點迴避與關節速度／加速度上限', '多軸協同節拍時間 (Cycle Time) 最佳化', '抓取與放置工作單元佈局', '不同負載與臂展工業臂比較'],
    simready_pipeline: ['視覺網格與凸分解碰撞體精度權衡', '凹形容器（杯子／盒子）凸分解零件數', '密度、質量與慣性張量自動計算', '關節軸向與限位定義驗證', 'PBR 材質與多光環境一致性', '資產靜態與物理掉落審核測試'],
    leisaac: ['LeRobot Dataset v2 序列資料結構', '模擬遙操作錄製與自動回放驗證', '視覺領域隨機化 (光影／紋理) 強度', 'ACT / Diffusion / SmolVLA 策略跨場景評估', '低成本 SO-101 模擬與實體關節對齊', '資料集回合數與策略泛化曲線'],
    world_models: ['動作條件未來影格預測一致性', '長程展開 (Rollout) 下的物理誤差累積', '潛在空間規劃 vs 像素空間生成', '反事實動作推演 (Counterfactual Rollout)', '物體遮擋後的恆常性保持', '世界模型輔助策略評估與資料擴增'],
    parallel_rl: ['256 平行環境與樣本效率加速', 'Gen 1 到 Gen 200 的步態收斂過程', '耗能懲罰過高導致集體躺平省電 (Reward Hacking)', '跳躍獎勵過高導致彈簧腿原地刷分', '移除姿態懲罰後的側滾作弊行為', '獎勵權重平衡與健康 PPO 策略'],
    beat_party: ['多形態機器人節拍同步編排', 'BPM 速度與關節反應延遲', 'Web Audio 合成節拍 vs 現場麥克風 FFT 頻譜', '四台原廠開源模型同台渲染效能'],
    xlerobot: ['第一人稱頭部攝影機視角與雙臂工作空間', '雙手協作開冰箱門並取出飲料罐', '拉開抽屜與精準取物協調', '擦拭桌面污漬覆蓋率與軌跡規劃', '傾斜澆花壺角度與水滴粒子澆灌', '雙手敲擊桌面電子鼓節奏同步']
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
    lab01: 'Interactive Lab #01：物理與碰撞',
    microduck: 'Open Duck Mini 雙足步態實驗室',
    quadruped: '四足機器人運動控制實驗室',
    bimanual: '雙臂協作操作實驗室 (ALOHA / ACT)',
    tactile: '視觸覺感測實驗室 (Visuotactile)',
    quadrotor: '四旋翼三維軌跡控制實驗室',
    dexhand: '多指靈巧手實驗室 (Dexterous Hand)',
    gemini: 'Gemini Robotics 具身推論實驗室',
    umi: 'UMI 通用操作介面實驗室',
    incontext: '機器人情境學習實驗室 (In-Context)',
    humanoid_arena: '人形機器人競技場 (Humanoid Arena)',
    industrial_arms: '工業機械臂運動規劃實驗室',
    simready_pipeline: 'SimReady 資產管線實驗室',
    leisaac: 'LeIsaac 模擬與實機整合實驗室',
    world_models: '物理世界模型實驗室 (World Models)',
    parallel_rl: '256 隻小鴨 GPU 平行強化學習視覺牆',
    beat_party: 'SO-101 × Go2 × MicroDuck × Allegro 機器人節拍派對',
    xlerobot: 'XLeRobot 第一人稱雙手 SO-101 居家互動實驗室',
    gripper_prompt: '一句話改夾爪實驗室'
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
    factory: [R('beltSpeed', '輸送帶速度（px/s）', 40, 220, 5, 95, dyn(0)), R('defectRate', '來料瑕疵率（%）', 0, 60, 1, 22, dyn(1)), R('strict', '檢測門檻嚴格度', 0, 100, 1, 60, dyn(2)), R('armSpeed', '手臂速度（px/s）', 180, 800, 10, 430, dyn(3))],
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
    slam: '本頁實際控制項：滑桿「移動速度」「LiDAR 最大距離」「LiDAR 束數（每圈）」「LiDAR 線數（高度層）」「測距噪聲 σ（cm）」；點選畫布設定目的地（A* 先規劃繞牆路徑）；按鈕切換地圖模式（LiDAR 點雲／佔據網格／nvblox ESDF）、點雲著色（距離／高度）、清除點雲。指標欄顯示點雲點數與本圈回波。模擬點雲、已知姿態，非真實感測器數據、非完整 SLAM 定位。',
    fleet: '本頁實際控制項：滑桿「機器人速度」（15–100，預設 55）與「避讓半徑」（15–85，預設 42）；按鈕「新增機器人」（上限 40 台）「暫停」「重置」「匯出資料」。指標欄顯示機器人數、完成目標、重疊配對。局部控制不保證完全無碰撞。',
    learn: '本頁實際控制項：滑桿「學習率」（0.05–1，預設 0.3）、「探索率」（0–1，預設 0.25）、「每影格訓練步數」（1–60，預設 12）；按鈕「貪婪策略／恢復探索」「暫停」「重置」「匯出資料」。指標欄顯示訓練步數、回合數、累積獎勵。網格 MDP 表格式 Q-learning。',
    data: '本頁實際控制項：滑桿「物件數」（1–14，預設 6）與「隨機種子」（1–1000，預設 42）；按鈕「隨機變更種子」「暫停」「重置」「匯出資料」（匯出 PNG 與邊界框 JSON）。指標欄顯示物件數、隨機種子、標註數。二維合成資料，非三維深度圖或分割。',
    drive: '本頁實際控制項：滑桿「目標速度」（30–170，預設 110）與「轉向增益」（0.2–4，預設 1.5）；按鈕「移動障礙物」「暫停」「重置」「匯出資料」。指標欄顯示速度（px/s）、橫向誤差、障礙距離。簡化道路追蹤與距離煞車模型，非正式自駕系統。',
    human: '本頁實際控制項：滑桿「軀幹傾角（度）」（-45–45，預設 0）、「膝關節彎曲（度）」（0–65，預設 15）、「手臂抬升（度）」（-70–70，預設 0）；按鈕「中立姿勢」「暫停」「重置」「匯出資料」。指標欄顯示重心投影、支撐裕度、靜態平衡（範圍內/外）。平面靜態關節模型，非動態人形步態。',
    drone: '本頁實際控制項：滑桿「比例增益」（0–15，預設 4）、「微分增益」（0–10，預設 2）、「目標高度（m）」（1–8，預設 5）、「質量倍率」（0.5–3，預設 1.6）；按鈕「施加擾動」「暫停」「重置」「匯出資料」。指標欄顯示系統 A 高度、誤差、速度。垂直質點 PD 模擬，含推力限制與阻力。',
    gap: '本頁實際控制項：滑桿「比例增益」（0–15，預設 4）、「微分增益」（0–10，預設 2）、「目標高度（m）」（1–8，預設 5）、「質量倍率」（0.5–3，預設 1.6，系統 B 的質量）；按鈕「施加擾動」「暫停」「重置」「匯出資料」。指標欄顯示系統 A/B 高度、誤差、環境差異。兩個模擬系統比較，不使用實體機器人資料。',
    factory: '本頁實際控制項：滑桿「輸送帶速度」（40–220，預設 95）、「來料瑕疵率」（0–60%，預設 22）、「檢測門檻嚴格度」（0–100，預設 60）、「手臂速度」（180–800，預設 430）；按鈕「🦆 鴨子混入產線」「暫停」「重置」「匯出資料」。指標欄顯示 OK 產量、OK 入箱、NG 剔除、漏檢逃逸、誤判好工件、出貨良率、NG 攔截率。教育用近似模型。',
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

  // Compact hidden parameter store (no duplicate visible sliders) — mounted in Knowledge Dock Tab 2
  const hiddenParamsHtml = fields.length
    ? '<div id="caseParams" hidden>' + fields.map(fieldHtml).join('') + '</div>'
    : '';
  const randomCaseHtml =
    '<div class="tir-card" style="margin-bottom:10px">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px">' +
        '<h4 style="margin:0">🎲 隨機測試案例與 AI 輔助提示詞</h4>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
          '<button id="drawCase" type="button" class="secondary" style="padding:4px 10px;font-size:12px">🎲 抽案例並套用</button>' +
          (fields.length ? '<button id="applyCase" type="button" class="ghost" style="padding:4px 10px;font-size:12px">套用到頁面</button>' : '') +
          '<button id="copyCase" type="button" class="ghost" style="padding:4px 10px;font-size:12px">📋 複製 AI 提示</button>' +
        '</div>' +
      '</div>' +
      '<div id="randomCase" aria-live="polite" style="font-size:13px;line-height:1.55"></div>' +
      hiddenParamsHtml +
      '<p id="copyStatus" role="status" style="margin:4px 0 0;font-size:12px;color:var(--muted)"></p>' +
    '</div>';
  const section = document.createElement('div');
  section.hidden = true;
  section.innerHTML = randomCaseHtml;
  document.body.append(section);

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

  const RESEARCH_REFS = {
    world: {
      keyTech: ['A* 啟發式路徑規劃', 'Text-to-Scene 規則解析', '2D 佔據網格環境', '程式化場景生成'],
      summary: '展示如何將自然語言場景描述轉譯為結構化網格地圖，並結合 A* 啟發式搜尋驗證動態障礙物下的可達性與最短路徑。',
      papers: [
        { title: 'A Formal Basis for the Heuristic Determination of Minimum Cost Paths (A*)', venue: 'Hart, Nilsson & Raphael · IEEE TSSC 1968', url: 'https://doi.org/10.1109/TSSC.1968.300136' },
        { title: 'RoboGen: Towards Unleashing Infinite Data for Automated Robot Learning via Generative Simulation', venue: 'Wang et al. · ICML 2024', url: 'https://arxiv.org/abs/2311.01455' }
      ],
      sources: [
        { label: 'NVIDIA Isaac Sim', url: 'https://developer.nvidia.com/isaac/sim' },
        { label: 'Red Blob Games: A* Pathfinding Guide', url: 'https://www.redblobgames.com/pathfinding/a-star/introduction.html' }
      ]
    },
    asset: {
      keyTech: ['OpenUSD / glTF 資產管線', '剛體動力學 (Rapier)', '物理材質摩擦與恢復係數', '碰撞體幾何近似'],
      summary: '展示 3D 模型成為 SimReady 資產的核心條件：正確的碰撞幾何體、質量慣性與摩擦係數設定，決定剛體互動的真實度。',
      papers: [
        { title: 'Approximate Convex Decomposition for 3D Meshes with Collision-Aware Concavity and Tree Search (CoACD)', venue: 'Wei et al. · ACM TOG / SIGGRAPH 2022', url: 'https://arxiv.org/abs/2205.02961' },
        { title: 'Orbit: A Unified Simulation Framework for Interactive Robot Learning Environments', venue: 'Mittal et al. · IEEE RA-L 2023', url: 'https://arxiv.org/abs/2301.04195' }
      ],
      sources: [
        { label: 'NVIDIA SimReady Assets Documentation', url: 'https://docs.omniverse.nvidia.com/simready/latest/index.html' },
        { label: 'Rapier Physics Engine Docs', url: 'https://rapier.rs/docs/' },
        { label: 'Three.js Documentation', url: 'https://threejs.org/docs/' }
      ]
    },
    arm: {
      keyTech: ['平面雙連桿解析逆運動學 (IK)', '工作空間與奇異點分析', '肘部上下多解切換', '關節空間與任務空間映射'],
      summary: '展示機械臂如何透過逆運動學將末端目標座標反推為關節角度，並觀察連桿長度、工作空間邊界與多解構型切換。',
      papers: [
        { title: 'Robotics: Modelling, Planning and Control', venue: 'Siciliano et al. · Springer 2009', url: 'https://doi.org/10.1007/978-1-84628-642-1' },
        { title: 'Introduction to Inverse Kinematics with Jacobian Transpose, Pseudoinverse and Damped Least Squares Methods', venue: 'S. R. Buss · UCSD Survey 2004', url: 'https://mathweb.ucsd.edu/~sbuss/ResearchWeb/ikmethods/iksurvey.pdf' }
      ],
      sources: [
        { label: 'Modern Robotics (Northwestern University)', url: 'https://hades.mech.northwestern.edu/index.php/Modern_Robotics' },
        { label: 'Robotics Toolbox for Python', url: 'https://github.com/petercorke/robotics-toolbox-python' }
      ]
    },
    slam: {
      keyTech: ['模擬 LiDAR 點雲 (Point Cloud)', '多線雷射測距 (Raycasting)', '佔據網格建圖 (Occupancy Grid)', 'A* 路徑規劃與重規劃'],
      summary: '展示行動機器人以模擬 LiDAR 多束多線射線產生回波點、累積成點雲地圖（可調束數、線數、噪聲與最大距離），並可切換佔據網格與 ESDF，理解感測參數與建圖品質的權衡。',
      papers: [
        { title: 'Using Occupancy Grids for Mobile Robot Perception and Navigation', venue: 'Alberto Elfes · IEEE Computer 1989', url: 'https://doi.org/10.1109/2.30720' },
        { title: 'nvblox: GPU-Accelerated Incremental Signed Distance Field Mapping', venue: 'Millane et al. · ICRA 2024', url: 'https://arxiv.org/abs/2311.00626' }
      ],
      sources: [
        { label: 'NVIDIA Isaac ROS nvblox', url: 'https://github.com/NVIDIA-ISAAC-ROS/isaac_ros_nvblox' },
        { label: 'Probabilistic Robotics (Thrun, Burgard, Fox)', url: 'http://www.probabilistic-robotics.org/' }
      ]
    },
    fleet: {
      keyTech: ['多代理局部避讓 (Local Avoidance)', '分散式協調與群聚規則', '碰撞半徑與交通擁塞', '多機器人車隊調度'],
      summary: '展示多台自主代理如何在無中央全域規劃下透過局部避讓規則協調移動，並觀察高密度車隊中的死鎖與擁塞現象。',
      papers: [
        { title: 'Flocks, Herds, and Schools: A Distributed Behavioral Model', venue: 'Craig W. Reynolds · SIGGRAPH 1987', url: 'https://doi.org/10.1145/37401.37406' },
        { title: 'Reciprocal n-Body Collision Avoidance (ORCA)', venue: 'van den Berg et al. · ISRR 2011', url: 'https://doi.org/10.1007/978-3-642-19457-3_1' }
      ],
      sources: [
        { label: 'RVO2 Library (ORCA)', url: 'https://gamma.cs.unc.edu/RVO2/' },
        { label: 'Open-RMF (Robotics Middleware Framework)', url: 'https://github.com/open-rmf/rmf' }
      ]
    },
    learn: {
      keyTech: ['表格式 Q-Learning', '馬可夫決策過程 (MDP)', 'ε-Greedy 探索與利用權衡', '時序差分更新 (TD Learning)'],
      summary: '展示強化學習代理如何在未知網格環境透過試錯與獎勵訊號更新狀態-動作價值表，直觀呈現學習率與探索率對收斂的影響。',
      papers: [
        { title: 'Q-learning', venue: 'Watkins & Dayan · Machine Learning 1992', url: 'https://doi.org/10.1007/BF00992698' },
        { title: 'Proximal Policy Optimization Algorithms (PPO)', venue: 'Schulman et al. · arXiv 2017', url: 'https://arxiv.org/abs/1707.06347' }
      ],
      sources: [
        { label: 'Sutton & Barto: Reinforcement Learning (2nd Ed.)', url: 'http://incompleteideas.net/book/the-book-2nd.html' },
        { label: 'Farama Gymnasium', url: 'https://gymnasium.farama.org/' }
      ]
    },
    data: {
      keyTech: ['程式化合成資料生成', 'Domain Randomization 種子重現', '自動 2D 邊界框 (BBox) 標註', 'JSON 視覺資料集匯出'],
      summary: '展示如何以固定隨機種子程式化生成帶精準邊界框標註的視覺訓練資料集，奠定感知模型領域隨機化與可重現資料管線基礎。',
      papers: [
        { title: 'Domain Randomization for Transferring Deep Neural Networks from Simulation to the Real World', venue: 'Tobin et al. · IROS 2017', url: 'https://arxiv.org/abs/1703.06907' },
        { title: 'Training Deep Networks with Synthetic Data: Bridging the Reality Gap by Domain Randomization', venue: 'Tremblay et al. · CVPRW 2018', url: 'https://arxiv.org/abs/1804.06516' }
      ],
      sources: [
        { label: 'NVIDIA Omniverse Replicator', url: 'https://docs.omniverse.nvidia.com/extensions/latest/ext_replicator.html' },
        { label: 'COCO Dataset Format', url: 'https://cocodataset.org/#format-data' }
      ]
    },
    drive: {
      keyTech: ['橫向路徑追蹤控制', '比例轉向增益與穩態誤差', '前向障礙物距離煞車', '縱向與橫向耦合控制'],
      summary: '展示自駕車如何同時協調橫向轉向追蹤與縱向煞停控制，並分析轉向增益過低導致切彎或過高引發擺盪的穩定性邊界。',
      papers: [
        { title: 'Implementation of the Pure Pursuit Path Tracking Algorithm', venue: 'R. Craig Coulter · CMU RI 1992', url: 'https://www.ri.cmu.edu/publications/implementation-of-the-pure-pursuit-path-tracking-algorithm/' },
        { title: 'Autonomous Automobile Trajectory Tracking for Off-Road Driving', venue: 'Hoffmann et al. · IEEE ACC 2007', url: 'https://doi.org/10.1109/ACC.2007.4282788' }
      ],
      sources: [
        { label: 'CARLA Autonomous Driving Simulator', url: 'https://carla.org/' },
        { label: 'Autoware Open-Source Autonomous Driving', url: 'https://github.com/autowarefoundation/autoware' }
      ]
    },
    human: {
      keyTech: ['質心投影 (CoM Projection)', '支撐多邊形與靜態平衡裕度', '多關節姿態運動學鏈', '軀幹與手臂重心補償'],
      summary: '展示人形機器人靜態平衡的核心力學：透過調整軀幹、膝蓋與手臂關節角，將合成質心投影維持於足底支撐區域內。',
      papers: [
        { title: 'Zero-Moment Point — Thirty Five Years of its Life', venue: 'Vukobratović & Borovac · IJHR 2004', url: 'https://doi.org/10.1142/S0219843604000083' },
        { title: 'Biped Walking Pattern Generation by using Preview Control of Zero-Moment Point', venue: 'Kajita et al. · ICRA 2003', url: 'https://doi.org/10.1109/ROBOT.2003.1241826' }
      ],
      sources: [
        { label: 'MuJoCo Menagerie Humanoid Models', url: 'https://github.com/google-deepmind/mujoco_menagerie' },
        { label: 'Pinocchio Rigid Body Dynamics', url: 'https://github.com/stack-of-tasks/pinocchio' }
      ]
    },
    drone: {
      keyTech: ['垂直高度 PD 回授控制', '推力飽和與空氣阻力', '暫態響應與超越量分析', '外力擾動抗干擾回復'],
      summary: '展示飛行器高度閉迴路 PD 控制如何平衡上升速度與阻尼抑振，並觀察質量變化與推力上限對穩態誤差與超越量的影響。',
      papers: [
        { title: 'Multirotor Aerial Vehicles: Modeling, Estimation, and Control of Quadrotor', venue: 'Mahony, Kumar & Corke · IEEE RAM 2012', url: 'https://doi.org/10.1109/MRA.2012.2206474' },
        { title: 'Minimum Snap Trajectory Generation and Control for Quadrotors', venue: 'Mellinger & Kumar · ICRA 2011', url: 'https://doi.org/10.1109/ICRA.2011.5980409' }
      ],
      sources: [
        { label: 'PX4 Autopilot Controller Diagrams', url: 'https://docs.px4.io/main/en/flight_stack/controller_diagrams.html' },
        { label: 'ArduPilot Copter Documentation', url: 'https://ardupilot.org/copter/' }
      ]
    },
    gap: {
      keyTech: ['Sim-to-Real 現實落差量化', '動力學參數擾動 (質量/阻尼)', '控制器強健性壓力測試', '雙系統同步軌跡對照'],
      summary: '以雙系統對照呈現相同控制器在未建模質量或環境差異下的響應分歧，具體說明為何 Physical AI 必須透過領域隨機化縮小 Sim2Real 落差。',
      papers: [
        { title: 'Sim-to-Real Transfer of Robotic Control with Dynamics Randomization', venue: 'Peng et al. · ICRA 2018', url: 'https://arxiv.org/abs/1710.06537' },
        { title: 'Sim-to-Real Transfer in Deep Reinforcement Learning for Robotics: a Survey', venue: 'Zhao, Queralta & Westerlund · IEEE SSCI 2020', url: 'https://arxiv.org/abs/2009.13303' }
      ],
      sources: [
        { label: 'NVIDIA Isaac Lab', url: 'https://isaac-sim.github.io/IsaacLab/' },
        { label: 'MuJoCo Playground', url: 'https://playground.mujoco.org/' }
      ]
    },
    factory: {
      keyTech: ['AI 視覺檢測 (OK／NG 分類與門檻)', '輸送帶追蹤與手臂抓取 (Conveyor Tracking)', '漏檢／誤判的取捨 (Precision–Recall)', '產量與良率平衡'],
      summary: '一條產線展示智慧工廠核心：相機檢測判 OK／NG、手臂即時抓走 NG；帶速、檢測門檻與手臂速度共同決定產量、漏檢與誤判。',
      papers: [
        { title: 'A Proof for the Queuing Formula: L = λW', venue: 'John D. C. Little · Operations Research 1961', url: 'https://doi.org/10.1287/opre.9.3.383' },
        { title: 'Discrete-Event System Simulation (5th Ed.)', venue: 'Banks et al. · Pearson 2010', url: 'https://www.pearson.com/en-us/subject-catalog/p/discrete-event-system-simulation/P200000003344' }
      ],
      sources: [
        { label: 'SimPy Discrete-Event Simulation', url: 'https://simpy.readthedocs.io/' },
        { label: 'NVIDIA Omniverse Industrial Digital Twins', url: 'https://www.nvidia.com/en-us/omniverse/solutions/digital-twins/' }
      ]
    },
    air: {
      keyTech: ['D2Q9 格子波茲曼法 (LBM)', 'BGK 碰撞鬆弛近似', '導流板邊界反彈 (Bounce-Back)', '即時二維不可壓縮流場'],
      summary: '展示 D2Q9 格子波茲曼法如何透過微觀粒子分布函數的碰撞與遷移，在瀏覽器即時求解不可壓縮流體繞流與導流板偏折。',
      papers: [
        { title: 'Lattice Boltzmann Method for Fluid Flows', venue: 'Chen & Doolen · Annual Review of Fluid Mechanics 1998', url: 'https://doi.org/10.1146/annurev.fluid.30.1.329' },
        { title: 'The Lattice Boltzmann Method: Principles and Practice', venue: 'Krüger et al. · Springer 2017', url: 'https://doi.org/10.1007/978-3-319-44649-3' }
      ],
      sources: [
        { label: 'OpenLB Open-Source LBM', url: 'https://www.openlb.net/' },
        { label: 'Palabos LBM Library', url: 'https://palabos.unige.ch/' }
      ]
    },
    thermal: {
      keyTech: ['D2Q9 LBM 流場耦合', '被動純量對流擴散方程', '熱源熱點與冷風帶走機制', '廠房熱管理可視化'],
      summary: '結合 D2Q9 速度場與被動溫度純量對流擴散，展示送風速度、熱源強度與氣流路徑如何決定工業廠房的熱點分布與散熱效率。',
      papers: [
        { title: 'A Novel Thermal Model for the Lattice Boltzmann Method in Incompressible Limit', venue: 'He, Chen & Doolen · J. Comput. Phys. 1998', url: 'https://doi.org/10.1006/jcph.1998.6057' },
        { title: 'Numerical Heat Transfer and Fluid Flow', venue: 'Suhas V. Patankar · CRC Press 1980', url: 'https://doi.org/10.1201/9781482234213' }
      ],
      sources: [
        { label: 'OpenFOAM Heat Transfer Solvers', url: 'https://www.openfoam.com/documentation/guides/latest/doc/guide-applications-solvers-heat-transfer.html' },
        { label: 'NVIDIA PhysicsNeMo (Modulus)', url: 'https://developer.nvidia.com/physicsnemo' }
      ]
    },
    hvac: {
      keyTech: ['左右送風配置對照實驗', '溫度死角與混合均勻度', 'D2Q9 LBM 熱流耦合', '室內氣流組織最佳化'],
      summary: '以相同初始條件同步比較不同送風側與出風口數量配置，直觀評估室內空調氣流死角、短路回流與溫度均勻性。',
      papers: [
        { title: 'Fifty Years of CFD for Room Air Distribution', venue: 'Peter V. Nielsen · Building and Environment 2015', url: 'https://doi.org/10.1016/j.buildenv.2015.02.035' },
        { title: 'Ventilation Performance Prediction for Buildings: A Method Overview and Recent Applications', venue: 'Qingyan Chen · Building and Environment 2009', url: 'https://doi.org/10.1016/j.buildenv.2008.05.025' }
      ],
      sources: [
        { label: 'ASHRAE Standards & Guidelines', url: 'https://www.ashrae.org/technical-resources/standards-and-guidelines' },
        { label: 'OpenFOAM Official Site', url: 'https://www.openfoam.com/' }
      ]
    },
    wind: {
      keyTech: ['圓柱繞流與卡門渦街', 'D2Q9 LBM 尾流觀測', '雷諾數與流場穩定性', '速度虧損與渦度視覺化'],
      summary: '模擬鈍體圓柱在均勻來流下的邊界層分離與尾流振盪，呈現入口速度與運動黏度變化如何觸發週期性卡門渦街。',
      papers: [
        { title: 'Vortex Dynamics in the Cylinder Wake', venue: 'C. H. K. Williamson · Annual Review of Fluid Mechanics 1996', url: 'https://doi.org/10.1146/annurev.fluid.28.1.477' },
        { title: 'On the Development of Turbulent Wakes from Vortex Streets', venue: 'Anatol Roshko · NACA Report 1191 (1954)', url: 'https://ntrs.nasa.gov/citations/19930092205' }
      ],
      sources: [
        { label: 'NASA Glenn Beginner\'s Guide to Aerodynamics', url: 'https://www.grc.nasa.gov/www/k-12/airplane/bga.html' },
        { label: 'OpenLB Examples', url: 'https://www.openlb.net/' }
      ]
    },
    hand: {
      keyTech: ['MediaPipe 21 點手部關鍵點偵測', '視覺手勢到末端位置映射', '拇指食指捏合夾爪控制', '示範軌跡錄製與 JSON 匯出'],
      summary: '展示純視覺手勢追蹤如何將人類手掌位置與捏合動作即時重定向為機械臂遙操作指令，並錄製結構化示範軌跡。',
      papers: [
        { title: 'MediaPipe Hands: On-device Real-time Hand Tracking', venue: 'Zhang et al. · CVPRW 2020', url: 'https://arxiv.org/abs/2006.10214' },
        { title: 'AnyTeleop: A General Vision-Based Dexterity Robot Teleoperation System', venue: 'Qin et al. · RSS 2023', url: 'https://arxiv.org/abs/2307.04577' }
      ],
      sources: [
        { label: 'Google AI Edge MediaPipe Hand Landmarker', url: 'https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker' },
        { label: 'Dex-Retargeting (AnyTeleop)', url: 'https://github.com/dexsuite/dex-retargeting' }
      ]
    },
    engineering: {
      keyTech: ['雷諾數 Re = uH/ν 臨界判別', 'OpenFOAM 案例字典自動產生', '層流與紊流過渡評估', '有限體積法 (FVM) 前處理'],
      summary: '將瀏覽器探索銜接至工程級 CFD 流程，依據流道尺度與流體性質估算雷諾數並自動輸出標準 OpenFOAM 案例腳本。',
      papers: [
        { title: 'A Tensorial Approach to Computational Continuum Mechanics using Object-Oriented Techniques', venue: 'Weller et al. · Computers in Physics 1998', url: 'https://doi.org/10.1063/1.168744' },
        { title: 'An Experimental Investigation of the Circumstances Which Determine Whether the Motion of Water Shall Be Direct or Sinuous', venue: 'Osborne Reynolds · Phil. Trans. R. Soc. 1883', url: 'https://doi.org/10.1098/rstl.1883.0029' }
      ],
      sources: [
        { label: 'OpenFOAM Official User Guide', url: 'https://www.openfoam.com/documentation/user-guide' },
        { label: 'CFD Direct OpenFOAM v12 Guide', url: 'https://doc.cfd.direct/openfoam/user-guide-v12/' }
      ]
    },
    so101: {
      keyTech: ['MuJoCo WASM 瀏覽器物理引擎', 'MJCF 6-DoF 機械臂建模', '低成本開源手臂 (LeRobot SO-101)', '手勢關節空間即時遙操作'],
      summary: '在瀏覽器透過 MuJoCo WebAssembly 直接載入開源六軸 SO-101 MJCF 模型，展示低成本實體機械臂的數位分身與關節追蹤控制。',
      papers: [
        { title: 'MuJoCo: A physics engine for model-based control', venue: 'Todorov, Erez & Tassa · IROS 2012', url: 'https://doi.org/10.1109/IROS.2012.6386109' },
        { title: 'LeRobot: State-of-the-art Machine Learning for Real-World Robotics in PyTorch', venue: 'Cadene et al. · Hugging Face 2024', url: 'https://github.com/huggingface/lerobot' }
      ],
      sources: [
        { label: 'Hugging Face LeRobot', url: 'https://github.com/huggingface/lerobot' },
        { label: 'TheRobotStudio SO-ARM100 / SO-101', url: 'https://github.com/TheRobotStudio/SO-ARM100' },
        { label: 'MuJoCo Documentation', url: 'https://mujoco.readthedocs.io/' }
      ]
    },
    thermal3d: {
      keyTech: ['WebGPU Compute Shaders (WGSL)', '三維對流擴散純量場求解', 'GPU 並行 3D 網格步進', '即時高度切片體積檢視'],
      summary: '利用 WebGPU Compute Shader 在 GPU 上並行更新三維 64×40×24 溫度純量場，展現瀏覽器端高效能物理場運算潛力。',
      papers: [
        { title: 'Stable Fluids', venue: 'Jos Stam · SIGGRAPH 1999', url: 'https://doi.org/10.1145/311535.311548' },
        { title: 'Fast Fluid Dynamics Simulation on the GPU', venue: 'Mark J. Harris · GPU Gems (NVIDIA) 2004', url: 'https://developer.nvidia.com/gpugems/gpugems/part-vi-beyond-triangles/chapter-38-fast-fluid-dynamics-simulation-gpu' }
      ],
      sources: [
        { label: 'W3C WebGPU Specification', url: 'https://www.w3.org/TR/webgpu/' },
        { label: 'WebGPU Fundamentals', url: 'https://webgpufundamentals.org/' }
      ]
    },
    photo: {
      keyTech: ['單張影像背景分割與輪廓萃取', '2D 投影近似三維流場建模', 'D2Q9 LBM 氣動尾流分析', '攻角旋轉對照與 STL 匯出'],
      summary: '展示從單張照片或 3D 網格快速建立虛擬風洞測試件的流程，透過攻角旋轉與尾流對照探索幾何外形對氣動阻力的影響。',
      papers: [
        { title: 'Fundamentals of Aerodynamics (6th Ed.)', venue: 'John D. Anderson · McGraw-Hill 2017', url: 'https://www.mheducation.com/highered/product/fundamentals-aerodynamics-anderson/M9781259129919.html' },
        { title: 'Lattice Boltzmann Method for Fluid Flows', venue: 'Chen & Doolen · Annual Review of Fluid Mechanics 1998', url: 'https://doi.org/10.1146/annurev.fluid.30.1.329' }
      ],
      sources: [
        { label: 'Three.js GLTF / OBJ / STL Loaders', url: 'https://threejs.org/docs/#examples/en/loaders/GLTFLoader' },
        { label: 'NASA FoilSim Aerodynamics', url: 'https://www.grc.nasa.gov/www/k-12/airplane/foil3.html' }
      ]
    },
    softgrasp: {
      keyTech: ['PBD 質點距離約束變形', '閉迴路力回授與損傷模型', '摩擦滑落與安全夾力區間', 'Q-Learning 自適應夾力搜尋'],
      summary: '結合位置基礎動力學 (PBD) 變形近似與力回授控制，展示夾爪如何在防滑落與防壓損之間找出易碎柔性物體的安全夾力窗口。',
      papers: [
        { title: 'Position Based Dynamics', venue: 'Müller et al. · J. Visual Comm. Image Rep. 2007', url: 'https://doi.org/10.1016/j.jvcir.2007.01.005' },
        { title: 'Soft Robotic Grippers', venue: 'Shintake et al. · Advanced Materials 2018', url: 'https://doi.org/10.1002/adma.201707035' }
      ],
      sources: [
        { label: 'MuJoCo Deformable Objects', url: 'https://mujoco.readthedocs.io/en/stable/modeling.html#deformable-objects' },
        { label: 'Harvard Soft Robotics Toolkit', url: 'https://softroboticstoolkit.com/' }
      ]
    },
    vla: {
      keyTech: ['Vision-Language-Action (VLA) 閉迴路', 'Action Chunking 連續動作預測', '224×224 RGB 視覺觀測管線', '遠端推理介面 (Remote JSON Adapter)'],
      summary: '展示 VLA 模型如何以自然語言指令與即時 RGB 影像為輸入，透過 Action Chunking 預測連續多步動作並支援串接外部推理伺服器。',
      papers: [
        { title: 'OpenVLA: An Open-Source Vision-Language-Action Model', venue: 'Kim et al. · CoRL 2024', url: 'https://arxiv.org/abs/2406.09246' },
        { title: 'π0: A Vision-Language-Action Flow Model for General Robot Control', venue: 'Black et al. (Physical Intelligence) · arXiv 2024', url: 'https://arxiv.org/abs/2410.24164' },
        { title: 'RT-2: Vision-Language-Action Models Transfer Web Knowledge to Robotic Control', venue: 'Brohan et al. · CoRL 2023', url: 'https://arxiv.org/abs/2307.15818' }
      ],
      sources: [
        { label: 'OpenVLA Official Repository', url: 'https://github.com/openvla/openvla' },
        { label: 'Physical Intelligence OpenPI', url: 'https://github.com/Physical-Intelligence/openpi' }
      ]
    },
    lab01: {
      keyTech: ['連續碰撞偵測 (CCD)', '120 Hz 物理子步進', 'Visual Mesh vs Collision Mesh', '庫侖摩擦與夾爪接觸抓取'],
      summary: '透過自由落體、斜面庫侖摩擦、夾爪接觸與錯誤 Collider 五組對照實驗，建立對剛體碰撞體與物理子步精度的直覺認識。',
      papers: [
        { title: 'Real-Time Collision Detection', venue: 'Christer Ericson · Morgan Kaufmann 2004', url: 'https://doi.org/10.1016/B978-1-55860-732-3.X5000-8' },
        { title: 'MuJoCo: A physics engine for model-based control', venue: 'Todorov, Erez & Tassa · IROS 2012', url: 'https://doi.org/10.1109/IROS.2012.6386109' }
      ],
      sources: [
        { label: 'Rapier Colliders Documentation', url: 'https://rapier.rs/docs/user_guides/javascript/colliders' },
        { label: 'MuJoCo Contact & Friction Model', url: 'https://mujoco.readthedocs.io/en/stable/computation/index.html#contact' }
      ]
    },
    microduck: {
      keyTech: ['開源迷你雙足機器人 (Open Duck Mini)', '強化學習步態策略 (RL Locomotion)', '倒單擺動態平衡', 'Sim-to-Real 關節追蹤'],
      summary: '展示受 Disney BDX 啟發的開源迷你雙足機器人如何在 MuJoCo 物理引擎中透過強化學習策略維持動態平衡與步態追蹤。',
      papers: [
        { title: 'Design and Control of a Bipedal Robotic Character', venue: 'Grandia et al. (Disney Research) · ICRA 2024', url: 'https://arxiv.org/abs/2402.07855' },
        { title: 'Learning to Walk in Minutes Using Massively Parallel Deep Reinforcement Learning', venue: 'Rudin et al. · CoRL 2022', url: 'https://arxiv.org/abs/2109.11978' }
      ],
      sources: [
        { label: 'Open Duck Mini Official Repo', url: 'https://github.com/apirrone/Open_Duck_Mini' },
        { label: 'MuJoCo Playground', url: 'https://github.com/google-deepmind/mujoco_playground' }
      ]
    },
    quadruped: {
      keyTech: ['四足對角步態 (Trot / Walk)', '模型預測與全身控制 (MPC / WBC)', 'GPU 並行強化學習步態', '足端接觸力與抗擾動回復'],
      summary: '展示四足機器人如何協調四肢相位、足端接觸力與軀幹姿態，在不平地形與外力推擠擾動下維持穩定動態行走。',
      papers: [
        { title: 'Dynamic Locomotion in the MIT Cheetah 3 Through Convex Model-Predictive Control', venue: 'Di Carlo et al. · IROS 2018', url: 'https://doi.org/10.1109/IROS.2018.8594448' },
        { title: 'Learning Quadrupedal Locomotion over Challenging Terrain', venue: 'Lee et al. · Science Robotics 2020', url: 'https://arxiv.org/abs/2010.11251' }
      ],
      sources: [
        { label: 'ETH RSL legged_gym', url: 'https://github.com/leggedrobotics/legged_gym' },
        { label: 'MuJoCo Menagerie Unitree Go2', url: 'https://github.com/google-deepmind/mujoco_menagerie/tree/main/unitree_go2' }
      ]
    },
    bimanual: {
      keyTech: ['雙臂協同控制 (Bimanual Manipulation)', 'ACT (Action Chunking with Transformers)', 'ALOHA 低成本雙臂遙操作', 'Temporal Ensembling 時序集成'],
      summary: '展示雙機械臂如何透過主從遙操作收集示範資料，並結合 Action Chunking 與時序集成克服複合誤差，完成精細雙手協作任務。',
      papers: [
        { title: 'Learning Fine-Grained Bimanual Manipulation with Low-Cost Hardware (ALOHA / ACT)', venue: 'Zhao et al. · RSS 2023', url: 'https://arxiv.org/abs/2304.13705' },
        { title: 'Mobile ALOHA: Learning Bimanual Mobile Manipulation with Low-Cost Whole-Body Teleoperation', venue: 'Fu, Zhao & Finn · CoRL 2024', url: 'https://arxiv.org/abs/2401.02117' }
      ],
      sources: [
        { label: 'Stanford ALOHA / ACT Repo', url: 'https://github.com/tonyzhaozh/act' },
        { label: 'Hugging Face LeRobot', url: 'https://github.com/huggingface/lerobot' }
      ]
    },
    tactile: {
      keyTech: ['光學視觸覺感測器 (GelSight / DIGIT)', '切向剪力與滑動偵測 (Slip Detection)', '彈性體形變光流場估測', '視覺-觸覺跨模態接觸控制'],
      summary: '展示光學視觸覺感測器如何將彈性體表面的微米級壓痕與剪力位移轉化為高解析度影像，實現精準防滑抓取與接觸感知。',
      papers: [
        { title: 'GelSight: High-Resolution Robot Tactile Sensors for Estimating Geometry and Force', venue: 'Yuan, Dong & Adelson · Sensors 2017', url: 'https://doi.org/10.3390/s17122762' },
        { title: 'DIGIT: A Novel Design for a Low-Cost Compact High-Resolution Tactile Sensor', venue: 'Lambeta et al. · IEEE RA-L 2020', url: 'https://arxiv.org/abs/2005.14679' }
      ],
      sources: [
        { label: 'Meta AI TACTO Tactile Simulator', url: 'https://github.com/facebookresearch/tacto' },
        { label: 'DIGIT Tactile Sensor', url: 'https://digit.ml/' }
      ]
    },
    quadrotor: {
      keyTech: ['6-DoF 四旋翼動力學建模', 'SE(3) 幾何追蹤控制', 'Minimum-Snap 軌跡最佳化', '自主無人機視覺導航與競速'],
      summary: '展示四旋翼飛行器如何利用微分平坦性與 SE(3) 級聯幾何控制，將三維空間航點轉換為四組旋翼推力與姿態力矩指令。',
      papers: [
        { title: 'Geometric Tracking Control of a Quadrotor UAV on SE(3)', venue: 'Lee, Leok & McClamroch · IEEE CDC 2010', url: 'https://doi.org/10.1109/CDC.2010.5717652' },
        { title: 'Champion-level drone racing using deep reinforcement learning (Swift)', venue: 'Kaufmann et al. · Nature 2023', url: 'https://doi.org/10.1038/s41586-023-06419-4' }
      ],
      sources: [
        { label: 'UZH RPG Flightmare', url: 'https://github.com/uzh-rpg/flightmare' },
        { label: 'Crazyswarm2 / Crazyflie', url: 'https://imrclab.github.io/crazyswarm2/' }
      ]
    },
    dexhand: {
      keyTech: ['高自由度靈巧手 (Shadow / Allegro / LEAP)', '在手操作 (In-Hand Manipulation)', '力閉合與指尖接觸切換', '大規模並行 RL 靈巧策略'],
      summary: '展示多指靈巧手如何透過高自由度指節協作與指尖接觸切換，在無需外部支撐的情況下完成物體旋轉與姿態調整。',
      papers: [
        { title: 'Learning Dexterous In-Hand Manipulation', venue: 'OpenAI et al. · IJRR 2020', url: 'https://arxiv.org/abs/1808.00177' },
        { title: 'Visual Dexterity: In-Hand Reorientation of Novel and Complex Object Shapes', venue: 'Chen et al. · Science Robotics 2023', url: 'https://arxiv.org/abs/2211.11744' }
      ],
      sources: [
        { label: 'LEAP Hand Open-Source Dexterous Hand', url: 'https://github.com/leap-hand/LEAP_Hand_Sim' },
        { label: 'MuJoCo Menagerie Shadow Hand', url: 'https://github.com/google-deepmind/mujoco_menagerie/tree/main/shadow_hand' }
      ]
    },
    gemini: {
      keyTech: ['Gemini Robotics / ER 具身基礎模型', '空間理解與 3D 指向推理', '長程任務分解與視覺自我修正', '通用跨本體 (Cross-Embodiment) 控制'],
      summary: '展示多模態具身基礎模型如何將自然語言指令與即時影像結合，進行空間點定位、長程子任務規劃與跨本體機械臂動作生成。',
      papers: [
        { title: 'Gemini Robotics: Bringing AI into the Physical World', venue: 'Gemini Robotics Team (Google DeepMind) · arXiv 2025', url: 'https://arxiv.org/abs/2503.20020' },
        { title: 'PaLM-E: An Embodied Multimodal Language Model', venue: 'Driess et al. · ICML 2023', url: 'https://arxiv.org/abs/2303.03378' }
      ],
      sources: [
        { label: 'Google DeepMind Gemini Robotics', url: 'https://deepmind.google/discover/blog/gemini-robotics-brings-ai-into-the-physical-world/' },
        { label: 'Gemini API Robotics Overview', url: 'https://ai.google.dev/gemini-api/docs/robotics-overview' }
      ]
    },
    umi: {
      keyTech: ['Universal Manipulation Interface (UMI)', 'Diffusion Policy 擴散動作生成', '手持式去本體化示範採集', '相對姿態空間與延遲匹配'],
      summary: '展示 UMI 如何以手持夾爪與魚眼相機在野外收集人類操作示範，並結合 Diffusion Policy 實現跨機械臂本體的零樣本策略遷移。',
      papers: [
        { title: 'Universal Manipulation Interface: In-The-Wild Robot Teaching Without In-The-Wild Robots', venue: 'Chi et al. · RSS 2024', url: 'https://arxiv.org/abs/2402.10329' },
        { title: 'Diffusion Policy: Visuomotor Policy Learning via Action Diffusion', venue: 'Chi et al. · RSS 2023', url: 'https://arxiv.org/abs/2303.04137' }
      ],
      sources: [
        { label: 'Stanford UMI Official Repo', url: 'https://github.com/real-stanford/universal_manipulation_interface' },
        { label: 'Diffusion Policy Official Repo', url: 'https://github.com/real-stanford/diffusion_policy' }
      ]
    },
    incontext: {
      keyTech: ['In-Context Imitation Learning (ICIL)', 'Few-Shot 跨任務提示條件化', '無權重更新線上快速適應', '多任務示範檢索與軌跡對齊'],
      summary: '展示機器人策略如何在不重新訓練權重的情況下，僅憑數段情境示範即時推斷新任務目標並泛化至未見物體配置。',
      papers: [
        { title: 'Keypoint Action Tokens Enable In-Context Imitation Learning in Robotics (KAT)', venue: 'Di Palo & Johns · RSS 2024', url: 'https://arxiv.org/abs/2403.19578' },
        { title: 'In-Context Imitation Learning via Next-Token Prediction (ICRT)', venue: 'Fu et al. · arXiv 2024', url: 'https://arxiv.org/abs/2408.15980' }
      ],
      sources: [
        { label: 'ICRT Project Page', url: 'https://icrt.dev/' },
        { label: 'Open X-Embodiment Dataset', url: 'https://robotics-transformer-x.github.io/' }
      ]
    },
    humanoid_arena: {
      keyTech: ['通用人形全身控制 (Whole-Body Control)', 'System 1 / System 2 分層 VLA 架構', '移動雙臂操作 (Loco-Manipulation)', '多構型人形基準評測'],
      summary: '展示主流通用人形機器人（如 Unitree G1、Figure Helix、NVIDIA GR00T）在全身平衡、移動與雙手協作操作上的架構差異與評測基準。',
      papers: [
        { title: 'GR00T N1: An Open Foundation Model for Generalist Humanoid Robots', venue: 'NVIDIA GEAR Team · arXiv 2025', url: 'https://arxiv.org/abs/2503.14734' },
        { title: 'OmniH2O: Universal and Dexterous Human-to-Humanoid Whole-Body Teleoperation and Learning', venue: 'He et al. · CoRL 2024', url: 'https://arxiv.org/abs/2406.08858' }
      ],
      sources: [
        { label: 'NVIDIA Isaac-GR00T', url: 'https://github.com/NVIDIA/Isaac-GR00T' },
        { label: 'Figure AI Helix', url: 'https://www.figure.ai/news/helix' },
        { label: 'Skild AI', url: 'https://www.skild.ai/' }
      ]
    },
    industrial_arms: {
      keyTech: ['GPU 加速碰撞避讓規劃 (cuRobo)', '6-DoF 工業臂逆運動學與軌跡最佳化', '有號距離場 (SDF) 碰撞檢核', '時間最優與平滑加速度約束'],
      summary: '展示工業六軸機械臂如何在密集障礙物與關節動力學限制下，利用並行軌跡最佳化與有號距離場快速生成無碰撞且平滑的運動路徑。',
      papers: [
        { title: 'cuRobo: Parallelized Collision-Free Minimum-Jerk Robot Motion Generation', venue: 'Sundaralingam et al. · ICRA 2023', url: 'https://arxiv.org/abs/2310.17274' },
        { title: 'CHOMP: Gradient Optimization Techniques for Efficient Motion Planning', venue: 'Ratliff et al. · ICRA 2009', url: 'https://doi.org/10.1109/ROBOT.2009.5152817' }
      ],
      sources: [
        { label: 'NVIDIA cuRobo', url: 'https://curobo.org/' },
        { label: 'MoveIt 2 Motion Planning Framework', url: 'https://moveit.picknik.ai/' }
      ]
    },
    simready_pipeline: {
      keyTech: ['CoACD 碰撞感知凸分解', 'OpenUSD / MJCF / URDF 物理標準化', '慣性張量與質心物理校準', '自動化 SimReady 資產品質驗證'],
      summary: '展示如何將原始 3D CAD 或掃描網格轉換為可直接投入物理模擬的 SimReady 資產，涵蓋凸分解碰撞體、慣性參數校準與物理審核流程。',
      papers: [
        { title: 'Approximate Convex Decomposition for 3D Meshes with Collision-Aware Concavity and Tree Search (CoACD)', venue: 'Wei et al. · ACM TOG / SIGGRAPH 2022', url: 'https://arxiv.org/abs/2205.02961' },
        { title: 'Isaac Gym: High Performance GPU-Based Physics Simulation For Robot Learning', venue: 'Makoviychuk et al. · NeurIPS 2021', url: 'https://arxiv.org/abs/2108.10470' }
      ],
      sources: [
        { label: 'CoACD Official Repository', url: 'https://github.com/SarahWeiii/CoACD' },
        { label: 'OpenUSD Documentation', url: 'https://openusd.org/release/index.html' },
        { label: 'NVIDIA SimReady Specification', url: 'https://docs.omniverse.nvidia.com/simready/latest/index.html' }
      ]
    },
    leisaac: {
      keyTech: ['LeRobot × Isaac Lab 整合管線', '標準化機器人示範資料集格式', '並行模擬策略評測', '低成本硬體 Sim-to-Real 閉迴路'],
      summary: '展示如何串聯 Hugging Face LeRobot 生態系與 GPU 物理模擬環境，建立從遙操作資料採集、模仿學習訓練到模擬與實機部署的一貫化流程。',
      papers: [
        { title: 'Orbit: A Unified Simulation Framework for Interactive Robot Learning Environments', venue: 'Mittal et al. · IEEE RA-L 2023', url: 'https://arxiv.org/abs/2301.04195' },
        { title: 'SmolVLA: A Vision-Language-Action Model for Affordable and Efficient Robotics', venue: 'Shukor et al. · arXiv 2025', url: 'https://arxiv.org/abs/2506.01844' }
      ],
      sources: [
        { label: 'Lightwheel LeIsaac', url: 'https://github.com/LightwheelAI/leisaac' },
        { label: 'Hugging Face LeRobot', url: 'https://github.com/huggingface/lerobot' },
        { label: 'NVIDIA Isaac Lab', url: 'https://github.com/isaac-sim/IsaacLab' }
      ]
    },
    world_models: {
      keyTech: ['物理世界基礎模型 (Cosmos / V-JEPA 2)', '動作條件未來狀態預測 (Action-Conditioned Rollout)', '聯合嵌入預測架構 (JEPA)', '潛在空間想像規劃與反事實推演'],
      summary: '展示物理世界模型如何從大量影片與動作互動資料學習三維物理規律，並在不接觸實體環境的情況下於潛在或影像空間推演未來狀態。',
      papers: [
        { title: 'Cosmos World Foundation Model Platform for Physical AI', venue: 'NVIDIA · arXiv 2025', url: 'https://arxiv.org/abs/2501.03575' },
        { title: 'V-JEPA 2: Self-Supervised Video Models Enable Understanding, Prediction and Planning', venue: 'Assran et al. (Meta FAIR) · arXiv 2025', url: 'https://arxiv.org/abs/2506.09985' },
        { title: 'World Models', venue: 'Ha & Schmidhuber · NeurIPS 2018', url: 'https://arxiv.org/abs/1803.10122' }
      ],
      sources: [
        { label: 'NVIDIA Cosmos', url: 'https://github.com/nvidia-cosmos/cosmos-predict1' },
        { label: 'Meta FAIR V-JEPA 2', url: 'https://github.com/facebookresearch/vjepa2' }
      ]
    },
    parallel_rl: {
      keyTech: ['大規模平行 PPO 強化學習', '獎勵設計與 Reward Hacking', '向量化模擬吞吐', '策略收斂概念視覺化'],
      summary: '示範在數百個平行環境中進行強化學習時，獎勵函數漏洞如何誘發作弊行為（如原地抖動、躺平刷分）。',
      papers: [
        { title: 'Learning to Walk in Minutes Using Massively Parallel Deep Reinforcement Learning', venue: 'Rudin et al. · CoRL 2022', url: 'https://arxiv.org/abs/2109.11978' },
        { title: 'Concrete Problems in AI Safety (Reward Hacking / Specification Gaming)', venue: 'Amodei et al. · arXiv 2016', url: 'https://arxiv.org/abs/1606.06565' }
      ],
      sources: [{ label: 'NVIDIA Isaac Lab', url: 'https://isaac-sim.github.io/IsaacLab/main/' }, { label: 'MuJoCo Playground', url: 'https://playground.mujoco.org/' }]
    },
    beat_party: {
      keyTech: ['Web Audio FFT 頻譜分析', '節拍偵測 (Onset Detection)', '多機異質機器人同步', 'Three.js 原廠資產展演'],
      summary: '以即時音訊頻譜能量與節拍峰值驅動 SO-101、Unitree Go2、Pollen MicroDuck 與 Allegro Hand 四機同步律動。',
      papers: [
        { title: 'Real-Time Hand-Clap and Beat Tracking Audio Analysis (Onset & Spectral Flux)', venue: 'Bello et al. · IEEE TSAP 2005', url: 'https://doi.org/10.1109/TSA.2005.851947' },
        { title: 'Design and Control of a Bipedal Robotic Character', venue: 'Grandia et al. · ICRA 2024', url: 'https://arxiv.org/abs/2402.07855' }
      ],
      sources: [{ label: 'Google DeepMind MuJoCo Menagerie', url: 'https://github.com/google-deepmind/mujoco_menagerie' }]
    },
    xlerobot: {
      keyTech: ['低成本雙臂遙操作', 'MediaPipe 雙手 21 點追蹤', '第一人稱視角操作', 'WebSocket 真機橋接'],
      summary: '結合雙原廠 SO-101 機械臂網格、MediaPipe 雙手即時追蹤與選用本機 WebSocket Bridge，體驗居家雙臂協作。',
      papers: [
        { title: 'Learning Fine-Grained Bimanual Manipulation with Low-Cost Hardware (ALOHA / ACT)', venue: 'Zhao et al. · RSS 2023', url: 'https://arxiv.org/abs/2304.13705' },
        { title: 'AnyTeleop: A General Vision-Based Dexterity Robot Teleoperation System', venue: 'Qin et al. · RSS 2023', url: 'https://arxiv.org/abs/2307.04577' }
      ],
      sources: [{ label: 'Vector-Wangel XLeRobot', url: 'https://github.com/Vector-Wangel/XLeRobot' }, { label: 'Hugging Face LeRobot', url: 'https://github.com/huggingface/lerobot' }]
    },
    mug_haptics: {
      keyTech: ['擬真視聽力回饋 (Pseudo-Haptics)', '彈簧阻尼重量感模型', 'Web Audio 陶瓷碰撞合成', 'MediaPipe 雙手捏合'],
      summary: '無需力回饋硬體，透過視覺彈簧阻尼延遲、鏡頭微震動與程序化陶瓷撞擊聲，在瀏覽器產生重量與碰撞體感。',
      papers: [
        { title: 'Simulating Haptic Feedback Using Vision: A Survey of Pseudo-Haptic Feedback', venue: 'Anatole Lécuyer · Presence (MIT Press) 2009', url: 'https://doi.org/10.1162/pres.18.1.39' },
        { title: 'MediaPipe Hands: On-device Real-time Hand Tracking', venue: 'Zhang et al. · CVPRW 2020', url: 'https://arxiv.org/abs/2006.10214' }
      ],
      sources: [{ label: 'CAVEDU mug-pseudo-haptics-studio', url: 'https://github.com/cavedunissin/mug-pseudo-haptics-studio' }]
    },
    perception_grasp: {
      keyTech: ['開放詞彙物件偵測 (NanoOWL)', '實例分割 (NanoSAM)', 'Mask PCA 主軸抓取姿態', '視覺感知到抓取閉環'],
      summary: '對比分類標籤、邊界框 (BBox) 與分割遮罩 (Mask) 對斜放物體夾取角度與避障安全的決定性差異。',
      papers: [
        { title: 'Simple Open-Vocabulary Object Detection with Vision Transformers (OWL-ViT)', venue: 'Minderer et al. · ECCV 2022', url: 'https://arxiv.org/abs/2205.06230' },
        { title: 'Segment Anything (SAM)', venue: 'Kirillov et al. · ICCV 2023', url: 'https://arxiv.org/abs/2304.02643' }
      ],
      sources: [{ label: 'NVIDIA Jetson AI Lab', url: 'https://www.jetson-ai-lab.com/' }]
    },
    live_vlm: {
      keyTech: ['邊緣多模態視覺語言模型 (VLM)', '非同步抽幀串流', 'Ollama 本機推理對接', '即時安全事件觸發'],
      summary: '示範邊緣裝置如何以非同步抽幀連接 VLM 監控攝影機畫面並觸發 E-STOP，支援直連本機或 Jetson Ollama。',
      papers: [
        { title: 'Visual Instruction Tuning (LLaVA)', venue: 'Liu et al. · NeurIPS 2023', url: 'https://arxiv.org/abs/2304.08485' },
        { title: 'VILA: On Pre-training for Visual Language Models', venue: 'Lin et al. (NVIDIA / MIT) · CVPR 2024', url: 'https://arxiv.org/abs/2312.07533' }
      ],
      sources: [{ label: 'NVIDIA Jetson AI Lab — Live VLM WebUI', url: 'https://www.jetson-ai-lab.com/' }]
    },
    vss_agent: {
      keyTech: ['長影片時序理解', '自然語言事件檢索', 'VLM 誤報過濾', '向量相似度搜尋'],
      summary: '對比傳統單幀 CV 偵測誤報與 VLM 時序上下文檢索，快速定位機器人作業異常片段。',
      papers: [
        { title: 'LongVILA: Scaling Long-Context Visual Language Models for Long Videos', venue: 'Xue et al. (NVIDIA) · arXiv 2024', url: 'https://arxiv.org/abs/2408.10188' },
        { title: 'Learning Transferable Visual Models From Natural Language Supervision (CLIP)', venue: 'Radford et al. · ICML 2021', url: 'https://arxiv.org/abs/2103.00020' }
      ],
      sources: [{ label: 'NVIDIA Jetson AI Lab — VSS', url: 'https://www.jetson-ai-lab.com/' }]
    },
    jetson_edge_loop: {
      keyTech: ['邊緣推論延遲與相位裕度', 'Action Chunking', 'Receding Horizon 控制', '閉迴路追蹤誤差'],
      summary: '量化推論延遲、控制頻率 (Hz) 與 Action Horizon 如何影響高速移動目標的閉迴路穩定度。',
      papers: [
        { title: 'Diffusion Policy: Visuomotor Policy Learning via Action Diffusion', venue: 'Chi et al. · RSS 2023', url: 'https://arxiv.org/abs/2303.04137' },
        { title: 'Feedback Systems: An Introduction for Scientists and Engineers', venue: 'Åström & Murray · Princeton Univ. Press 2021', url: 'https://fbswiki.org/' }
      ],
      sources: [{ label: 'NVIDIA Jetson AI Lab', url: 'https://www.jetson-ai-lab.com/' }]
    },
    jetbot_race: {
      keyTech: ['Duckietown 視覺循跡', 'Pure Pursuit 前瞻轉向', '模型 FPS 與車速耦合', '推論延遲安全上限'],
      summary: '切換 ResNet-18 / NanoOWL / VLM 7B，觀察邊緣 AI 推論幀率如何直接決定自走車的安全過彎速度上限。',
      papers: [
        { title: 'Duckietown: An Open, Inexpensive and Flexible Platform for Autonomy Education and Research', venue: 'Paull et al. · ICRA 2017', url: 'https://doi.org/10.1109/ICRA.2017.7989179' },
        { title: 'Implementation of the Pure Pursuit Path Tracking Algorithm', venue: 'R. C. Coulter · CMU-RI-TR-92-01', url: 'https://www.ri.cmu.edu/publications/implementation-of-the-pure-pursuit-path-tracking-algorithm/' }
      ],
      sources: [{ label: 'Duckietown', url: 'https://duckietown.com/' }]
    },
    sensor_fusion: {
      keyTech: ['逆變異數加權融合', 'Kalman Filter 狀態估測', 'Camera × LiDAR × IMU', '感測退化與遮蔽補償'],
      summary: '即時開關單一感測器並觀察誤差橢圓與漂移，理解為何多模態融合是自駕與自主移動機器人的核心。',
      papers: [
        { title: 'A New Approach to Linear Filtering and Prediction Problems (Kalman Filter)', venue: 'R. E. Kalman · ASME J. Basic Eng. 1960', url: 'https://doi.org/10.1115/1.3662552' },
        { title: 'Probabilistic Robotics', venue: 'Thrun, Burgard & Fox · MIT Press 2005', url: 'http://www.probabilistic-robotics.org/' }
      ],
      sources: [{ label: 'NVIDIA Isaac ROS', url: 'https://nvidia-isaac-ros.github.io/' }]
    },
    groot_dual: {
      keyTech: ['System 2 + System 1 雙系統', '慢速語意規劃 (VLM)', '高頻即時反應避障', '通用人形基礎模型'],
      summary: '概念視覺化 NVIDIA GR00T N1 如何透過慢速推理大腦與高頻反應小腦分工，在突發障礙下維持安全與任務連續。',
      papers: [
        { title: 'GR00T N1: An Open Foundation Model for Generalist Humanoid Robots', venue: 'NVIDIA GEAR Team · arXiv 2025', url: 'https://arxiv.org/abs/2503.14734' },
        { title: 'HiRT: Enhancing Robot Control with Hierarchical Real-Time Transformers', venue: 'Zhang et al. · arXiv 2024', url: 'https://arxiv.org/abs/2409.02944' }
      ],
      sources: [{ label: 'NVIDIA Isaac-GR00T', url: 'https://github.com/NVIDIA/Isaac-GR00T' }]
    },
    gemini_live: {
      keyTech: ['雙向即時語音與視覺', 'WebRTC Live Interactions', 'mode="immediate" 插話急停', '具身安全中斷控制'],
      summary: '結合麥克風與視覺串流，體驗口語指揮機械臂與毫秒級 Barge-in 安全急停機制。',
      papers: [
        { title: 'Gemini Robotics: Bringing AI into the Physical World', venue: 'Gemini Robotics Team (Google DeepMind) · arXiv 2025', url: 'https://arxiv.org/abs/2503.20020' },
        { title: 'Gemini Live API Technical Documentation (Full-Duplex Turn-Taking & Barge-In)', venue: 'Google AI Developer Docs', url: 'https://ai.google.dev/gemini-api/docs/live' }
      ],
      sources: [{ label: 'Google AI Studio — Live Interactions', url: 'https://aistudio.google.com/docs/interactions-overview' }]
    },
    genie4_world: {
      keyTech: ['單張照片生成互動世界', 'world_setup 與鍵盤控制', '中途文字引導 (Steering)', '即時世界基礎模型'],
      summary: '以單張環境照片建立可操控探索的 16:9 互動世界，體驗世界模型於環境預演與導航教學之應用。',
      papers: [
        { title: 'Genie: Generative Interactive Environments', venue: 'Bruce et al. (Google DeepMind) · ICML 2024', url: 'https://arxiv.org/abs/2402.15391' },
        { title: 'Genie 2: A Large-Scale Foundation World Model', venue: 'Parker-Holder et al. (Google DeepMind) · 2024', url: 'https://deepmind.google/discover/blog/genie-2-a-large-scale-foundation-world-model/' }
      ],
      sources: [{ label: 'Google AI Studio — Genie 4', url: 'https://aistudio.google.com/docs/genie' }]
    },
    mujoco_workcell: {
      keyTech: ['UR5e × Robotiq 2F-85', 'P0-01～P0-11 獨立物理驗收', '負例防假通關', '雙指實接觸與穩定檢核'],
      summary: '透過三色工件分揀工作站規格，示範如何以獨立物理驗收器防止假通關、穿透與搬運掉落。',
      papers: [
        { title: 'MuJoCo: A Physics Engine for Model-Based Control', venue: 'Todorov, Erez & Tassa · IROS 2012', url: 'https://doi.org/10.1109/IROS.2012.6386109' },
        { title: 'Applications and Extensions of Heuristic Learning in Robotics and Computer Vision', venue: 'Zeng & Long (Nanjing Univ.) · arXiv:2612.48653', url: 'https://arxiv.org/abs/2612.48653' }
      ],
      sources: [{ label: 'coolbeevip/mujoco-skills', url: 'https://github.com/coolbeevip/mujoco-skills' }, { label: 'MuJoCo Menagerie', url: 'https://github.com/google-deepmind/mujoco_menagerie' }]
    },
    microduck_sim2real: {
      keyTech: ['Domain Randomization', 'Sim-to-Real MAE 量化', 'A/B/C/D 參數矩陣', 'CSV 實測疊加對照'],
      summary: '免 GPU 離線回放 20 Hz 合成步態，結合原廠 Pollen Robotics 3D 模型比較摩擦、延遲、重力與策略差異。',
      papers: [
        { title: 'Sim-to-Real Transfer of Robotic Control with Dynamics Randomization', venue: 'Peng et al. · ICRA 2018', url: 'https://arxiv.org/abs/1710.06537' },
        { title: 'Design and Control of a Bipedal Robotic Character', venue: 'Grandia et al. · ICRA 2024', url: 'https://arxiv.org/abs/2402.07855' }
      ],
      sources: [{ label: 'Isaac Lab — Train a Microduck', url: 'https://isaac-sim.github.io/IsaacLab/v3.1.0/source/how-to/train_microduck.html' }]
    },
    heuristic_learning: {
      keyTech: ['Heuristic Learning 實證迭代', '觀測式等待 vs 固定等待', '10-Seed 配對與重播驗證', '消融實驗 (A/B/C)'],
      summary: '收錄真實 MuJoCo 4.0.0 UR5e 10-Seed 配對實驗（20/20 Replay Verified，週期縮短 6.23%）與論文七大啟發法則。',
      papers: [
        { title: 'Applications and Extensions of Heuristic Learning: Joint Optimization and Incremental Module Replacement', venue: 'Zeng & Long (Nanjing Univ.) · arXiv:2612.48653', url: 'https://arxiv.org/abs/2612.48653' },
        { title: 'MuJoCo: A Physics Engine for Model-Based Control', venue: 'Todorov, Erez & Tassa · IROS 2012', url: 'https://doi.org/10.1109/IROS.2012.6386109' }
      ],
      sources: [{ label: 'giogio444/heuristic-learning (MIT)', url: 'https://github.com/giogio444/heuristic-learning' }, { label: 'coolbeevip/mujoco-industrial-workcell', url: 'https://github.com/coolbeevip/mujoco-industrial-workcell' }]
    },
    robotics_timeline: {
      keyTech: ['機器人發展里程碑', '1999 LEGO RCX 教育起點', 'ROS 與開源生態', 'Physical AI 基礎模型'],
      summary: '串聯 1954 Unimate、1999 LEGO Mindstorms RCX 到 2026 Physical AI 基礎模型的技術演進脈絡。',
      papers: [
        { title: 'Springer Handbook of Robotics (2nd Ed.)', venue: 'Siciliano & Khatib (Eds.) · Springer 2016', url: 'https://doi.org/10.1007/978-3-319-32552-1' },
        { title: 'Open X-Embodiment: Robotic Learning Datasets and RT-X Models', venue: 'Open X-Embodiment Collaboration · ICRA 2024', url: 'https://arxiv.org/abs/2310.08864' }
      ],
      sources: [{ label: 'CAVEDU 教育團隊', url: 'https://blog.cavedu.com/' }]
    },
    gripper_prompt: {
      keyTech: ['Prompt-to-Parameter', 'URDF 參數 Diff 檢視', '閉迴路夾取重測', '人機協作硬體調參'],
      summary: '以自然語言提示調整夾爪長度、指尖摩擦係數與夾持力，檢視參數檔 Diff 並重跑夾取驗證。',
      papers: [
        { title: 'Eureka: Human-Level Reward Design via Coding Large Language Models', venue: 'Ma et al. · ICLR 2024', url: 'https://arxiv.org/abs/2310.12931' },
        { title: 'RoboGen: Unleashing Infinite Data for Automated Robot Learning via Generative Simulation', venue: 'Wang et al. · ICML 2024', url: 'https://arxiv.org/abs/2311.01455' }
      ],
      sources: [{ label: 'Isaac Sim Manipulator Workflow', url: 'https://docs.isaacsim.omniverse.nvidia.com/latest/robot_setup_tutorials/tutorial_manipulator_workflow.html' }]
    },
    rcx_easter_egg: {
      keyTech: ['1999 LEGO Mindstorms RCX', 'Hitachi H8/300 MCU', 'NQC 循跡程式', '建構主義機器人教育'],
      summary: '探索 1999 年 CAVEDU 踏入機器人教育的起點：黃色 RCX 積木主機、紅外線傳輸與光感測器循跡程式。',
      papers: [
        { title: 'Mindstorms: Children, Computers, and Powerful Ideas', venue: 'Seymour Papert · Basic Books 1980', url: 'https://dl.acm.org/doi/10.5555/1095592' },
        { title: 'The LEGO MINDSTORMS Robotics Invention System', venue: 'Martin, Mikhak & Silverman (MIT Media Lab) · IEEE RAM 2000', url: 'https://doi.org/10.1109/100.848269' }
      ],
      sources: [{ label: 'CAVEDU 教育團隊', url: 'https://blog.cavedu.com/' }]
    },
    home: {
      keyTech: ['Physical AI 具身智慧', '瀏覽器端即時物理模擬 (MuJoCo / Rapier / LBM)', 'VLA 與模仿學習', 'Sim-to-Real 數位分身'],
      summary: 'CAVEDU Physical AI Playground 整合 56 個互動式物理與機器人實驗，涵蓋基礎運動學、流體熱傳、VLA、靈巧手、人形控制、世界模型、擬真力回饋與真實 MuJoCo 實證數據。',
      papers: [
        { title: 'MuJoCo: A physics engine for model-based control', venue: 'Todorov, Erez & Tassa · IROS 2012', url: 'https://doi.org/10.1109/IROS.2012.6386109' },
        { title: 'Cosmos World Foundation Model Platform for Physical AI', venue: 'NVIDIA · arXiv 2025', url: 'https://arxiv.org/abs/2501.03575' },
        { title: 'Gemini Robotics: Bringing AI into the Physical World', venue: 'Google DeepMind · arXiv 2025', url: 'https://arxiv.org/abs/2503.20020' }
      ],
      sources: [
        { label: 'CAVEDU 教育團隊技術文章', url: 'https://blog.cavedu.com/' },
        { label: 'MuJoCo Playground', url: 'https://playground.mujoco.org/' },
        { label: 'Hugging Face LeRobot', url: 'https://github.com/huggingface/lerobot' }
      ]
    }
  };

  if (!document.getElementById('tech-info-research-css')) {
    const st = document.createElement('style');
    st.id = 'tech-info-research-css';
    st.textContent =
      '.tir-block{margin:16px 0;padding:16px 18px;border-radius:12px;background:var(--ti-bg);border:1px solid var(--line);}' +
      '.tir-heading{margin:0 0 8px;font-size:1rem;font-weight:700;letter-spacing:.02em;color:var(--fg);display:flex;align-items:center;gap:8px;}' +
      '.tir-heading::before{content:"";display:inline-block;width:4px;height:1em;border-radius:2px;background:var(--accent);}' +
      '.tir-summary{margin:0 0 12px;font-size:.9rem;line-height:1.65;color:var(--muted);}' +
      '.tir-tags{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 14px;}' +
      '.tir-tag{display:inline-block;padding:3px 10px;border-radius:999px;font-size:.78rem;font-weight:500;color:var(--ti-pill-fg);background:var(--ti-pill-bg);border:1px solid var(--ti-pill-line);}' +
      '.tir-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;}' +
      '.tir-card{padding:12px 14px;border-radius:10px;background:var(--ti-bg);border:1px solid var(--line);}' +
      '.tir-card h4{margin:0 0 8px;font-size:.82rem;font-weight:600;letter-spacing:.04em;color:var(--muted);text-transform:uppercase;}' +
      '.tir-list{list-style:none;margin:0;padding:0;display:grid;gap:8px;}' +
      '.tir-list li{font-size:.85rem;line-height:1.45;}' +
      '.tir-list a{color:var(--fg);text-decoration:none;font-weight:500;transition:color .15s ease;}' +
      '.tir-list a:hover{color:var(--ti-accent-fg);text-decoration:underline;}' +
      '.tir-venue{display:block;margin-top:2px;font-size:.76rem;color:var(--muted);}' +
      '.tir-src-link::after{content:" ↗";font-size:.78em;color:var(--ti-accent-fg);opacity:.85;}' +
      '.tir-next-wrap{margin:16px 0;padding:16px 18px;border-radius:12px;background:var(--ti-bg);border:1px solid var(--line);}' +
      '.tir-next-head{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;}' +
      '.tir-next-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;}' +
      '.tir-next-card{display:flex;flex-direction:column;justify-content:space-between;gap:8px;padding:12px 14px;border-radius:10px;background:var(--ti-bg);border:1px solid var(--line);text-decoration:none;color:var(--fg);transition:transform .15s,border-color .15s,background .15s;}' +
      '.tir-next-card:hover{transform:translateY(-2px);border-color:var(--ti-accent-line);}' +
      '.tir-next-tag{font-size:11px;font-weight:700;color:var(--ti-accent-fg);letter-spacing:.03em;}' +
      '.tir-next-title{font-size:.92rem;font-weight:700;color:var(--fg);line-height:1.35;}' +
      '.tir-next-todo{font-size:.8rem;color:var(--muted);line-height:1.45;}' +
      '.tir-next-go{font-size:.78rem;font-weight:600;color:var(--ti-accent-fg);}' +
      '@media (max-width:720px){.tir-grid,.tir-next-grid{grid-template-columns:1fr;}}';
    document.head.append(st);
  }

  const LAB_LINKS = {
    lab01: { title: 'Interactive Lab #01：Physics & Collision', url: 'lab01.html', tag: '基礎物理', todo: '用 Rapier3D 與運動學夾爪測試不同摩擦係數下的方塊抓取與堆疊。' },
    arm: { title: '機械手臂操作實驗', url: 'lab.html?id=arm', tag: '逆向運動學', todo: '調整連桿長度與肘部方向後，前往 SO-101 體驗真實 6-DoF MJCF 動力學。' },
    drive: { title: '自主駕駛實驗', url: 'lab.html?id=drive', tag: '路徑追蹤', todo: '比較純追蹤控制後，進階到 SLAM 建圖或 World Models 障礙閃避。' },
    human: { title: '人形機器人實驗', url: 'lab.html?id=human', tag: '平衡控制', todo: '從 2D 重心投影進階到 Unitree G1 / Apollo / H1 人形展示館。' },
    drone: { title: '無人機飛行實驗', url: 'lab.html?id=drone', tag: 'PD 定高', todo: '完成 PD 調參後挑戰 3D 四軸無人機風場抗干擾與穿環競速。' },
    gap: { title: 'Sim2Real 挑戰', url: 'lab.html?id=gap', tag: '虛實落差', todo: '親眼驗證質量誤差後，前往 World Models 或 LeIsaac 體驗域隨機化。' },
    hand: { title: 'MediaPipe 手勢遙操作', url: 'hand.html', tag: '手勢控制', todo: '直接用 Webcam 手勢操控 16-DOF Allegro 靈巧手或 XLeRobot 雙臂！' },
    so101: { title: 'SO-101 MuJoCo 動力學', url: 'so101.html', tag: '開源機械臂', todo: '熟悉單臂控制後，挑戰雙臂交接 (Bi-SO-101) 或第一人稱 XLeRobot。' },
    softgrasp: { title: 'Soft Body 草莓抓取', url: 'soft-grasping.html', tag: '柔體物理', todo: '結合 GelSight 視觸覺防滑落實驗室，觀察柔體接觸力場分佈。' },
    microduck: { title: 'Pollen MicroDuck 雙足模擬器', url: 'microduck.html', tag: '雙足機器人', todo: '前往 256 隻小鴨 GPU 平行 RL 牆，親眼看小鴨如何學會走路與 Reward Hacking！' },
    quadruped: { title: 'Unitree Go2 步態與抗推擠', url: 'quadruped.html', tag: '四足機器人', todo: '到 Gemini Robotics 展示廳用自然語言指揮 Go2 繞過三角錐與低姿態穿越。' },
    bimanual: { title: '雙臂協作 (Bi-SO-101) 交接', url: 'bimanual.html', tag: '雙臂協作', todo: '戴上第一人稱視角，用 MediaPipe 雙手同時遙操作 XLeRobot 完成居家任務。' },
    quadrotor: { title: '3D 四軸無人機穿環競速', url: 'quadrotor.html', tag: '幾何控制', todo: '比較群體智慧多機避讓，或進階到 SLAM 建圖探索未知障礙空間。' },
    dexhand: { title: 'Wonik Allegro 16-DOF 靈巧手', url: 'dexterous-hand.html', tag: '靈巧操作', todo: '結合 GelSight 觸覺感測防滑落，或讓 4 台機器人在節拍派對同台演出！' },
    umi: { title: 'UMI 手持夾爪資料蒐集', url: 'umi.html', tag: '示範採集', todo: '將採集到的示範資料帶入 Skild S1 In-Context Learning 或 LeIsaac 評估策略。' },
    humanoid_arena: { title: '世界級人形展示館 (G1/Apollo/H1)', url: 'humanoid-arena.html', tag: '人形控制', todo: '從全身控制進階到 Gemini Robotics 具身推理與 VLA 視覺語言動作。' },
    industrial_arms: { title: '工業手臂工作室 (UR10e/KUKA/FR3)', url: 'industrial-arms.html', tag: '工業與協作', todo: '匯入自己的物件到 NVIDIA 5-Step SimReady 管線，打造物理可抓取資產。' },
    beat_party: { title: '4 機器人節拍派對 (SO-101/Go2/MicroDuck)', url: 'beat-party.html', tag: '開麥互動', todo: '點進單一機種專屬實驗室（SO-101 / MicroDuck / Go2 / Allegro）深入調參。' },
    xlerobot: { title: 'XLeRobot 第一人稱雙手居家互動', url: 'xlerobot.html', tag: '第一人稱雙臂', todo: '了解背後的 LeRobot EnvHub × LeIsaac 策略評估與真機 WebSocket 串接。' },
    air: { title: 'CFD 氣流模擬', url: 'thermal.html?mode=air', tag: '流體力學', todo: '切換顯示「溫度純量」進入廠房熱流模式，或挑戰 Photo-to-CFD 照片虛擬風洞。' },
    thermal: { title: '廠房熱流數位孿生原型', url: 'thermal.html?mode=thermal', tag: '熱流模擬', todo: '升級到 WebGPU 三維熱傳模擬，體驗真正三維空間的熱擴散與對流！' },
    hvac: { title: '空調配置比較', url: 'thermal.html?mode=hvac', tag: '空調優化', todo: '用一鍵左右送風對照後，前往 AI 智慧工廠觀察多機台排程熱負載。' },
    wind: { title: '虛擬風洞尾流觀測', url: 'thermal.html?mode=wind', tag: '風洞實驗', todo: '拍一張物體照片丟進 Photo-to-CFD，立刻生成你的專屬虛擬風洞。' },
    engineering: { title: 'OpenFOAM 工程案例與 AI 工具鏈', url: 'engineering.html', tag: '工程求解', todo: '將 Reynolds 數估計參數套用到 D2Q9 虛擬風洞或 WebGPU 3D 熱傳驗證。' },
    thermal3d: { title: 'WebGPU 三維熱傳模擬', url: 'thermal3d.html', tag: 'WebGPU 3D', todo: '對比二維廠房熱流與 Photo-to-CFD，體驗 GPU 平行數值計算威力。' },
    photo: { title: 'Photo-to-CFD 照片到虛擬風洞', url: 'photo-cfd.html', tag: '影像轉 CFD', todo: '也可以挑戰 3D 資產的 NVIDIA 5-Step SimReady 管線，把模型變成機器人資產。' },
    slam: { title: 'SLAM 建圖探索', url: 'lab.html?id=slam', tag: '自主導航', todo: '取得環境地圖後，試試用群體智慧 (Fleet) 讓多台機器人同時避讓穿梭。' },
    learn: { title: '機器人學習競技場 (Q-learning)', url: 'lab.html?id=learn', tag: '強化學習入門', todo: '見識過表格 Q-learning，接著到 256 隻小鴨 GPU 平行 RL 牆看規模化訓練！' },
    data: { title: '合成資料工廠', url: 'lab.html?id=data', tag: '合成資料', todo: '把 Domain Randomization 應用到 LeIsaac 策略評估與 SimReady 資產管線。' },
    vla: { title: 'VLA 視覺語言動作實驗室', url: 'vla.html', tag: 'VLA 模型', todo: '升級到 Gemini Robotics 具身展示廳，或體驗 Skild S1 少樣本 In-Context Learning。' },
    tactile: { title: 'GelSight 視觸覺防滑落實驗室', url: 'tactile.html', tag: '視觸覺感測', todo: '搭配 Soft Body 草莓抓取或 Allegro 16-DOF 靈巧手挑戰精細力控。' },
    gemini: { title: 'Gemini Robotics 具身推理展示廳', url: 'gemini-robotics.html', tag: '具身 VLM', todo: '對比 Meta V-JEPA 2 × NVIDIA Cosmos 世界模型與 Skild S1 少樣本適應！' },
    incontext: { title: 'Skild S1 少樣本 In-Context Learning', url: 'in-context.html', tag: '少樣本適應', todo: '將情境示範與 UMI 手持採集、VLA 動作區塊結合，比較跨任務遷移能力。' },
    leisaac: { title: 'LeRobot EnvHub × NVIDIA LeIsaac', url: 'leisaac-hub.html', tag: '策略評估', todo: '到 XLeRobot 第一人稱實驗室親自遙操作，或用 World Models 預演失敗案例。' },
    mug_haptics: { title: '3D 馬克杯擬真力回饋工作室', url: 'mug-haptics.html', tag: 'Pseudo-Haptics', todo: '用雙手隔空把玩並體驗重量阻尼與陶瓷音效，也可結合 5-Step SimReady 管線測試資產！' },
    perception_grasp: { title: 'NanoOWL × NanoSAM 視覺感知抓取', url: 'perception-grasp.html', tag: 'Jetson AI Lab', todo: '比較 BBox 與 Segmentation Mask 如何影響斜放物體的夾取精度與避障安全。' },
    live_vlm: { title: 'Live VLM WebUI 邊緣串流', url: 'live-vlm.html', tag: 'Live VLM', todo: '模擬攝影機串流安全監控（支援連線本機 Ollama）與即時觸發 E-STOP 急停。' },
    vss_agent: { title: 'VSS 機器人影片事件檢索', url: 'vss-agent.html', tag: 'VSS Agent', todo: '用自然語言檢索機械臂作業片段，並體會 VLM 如何過濾光影誤報。' },
    jetson_edge_loop: { title: 'Jetson Orin 邊緣控制延遲實驗', url: 'jetson-edge-loop.html', tag: 'Edge Latency', todo: '實測高延遲與低頻率如何讓機械臂追丟移動目標。' },
    jetbot_race: { title: 'JetBot × Duckietown 虛擬賽車', url: 'jetbot-race.html', tag: 'AI 賽車與 FPS', todo: '切換 ResNet-18 / NanoOWL / VLM 7B，觀察推論幀率與車速上限的關係。' },
    sensor_fusion: { title: 'Sensor Fusion 多感測器融合', url: 'sensor-fusion.html', tag: '感測融合', todo: '關閉攝影機或製造打滑，體驗 LiDAR + IMU 如何挽救定位誤差。' },
    groot_dual: { title: 'NVIDIA GR00T System 2+1 雙系統', url: 'groot-dual.html', tag: 'System 2 + 1', todo: '拖曳目標或突然丟入障礙物，觀察 System 1 如何在 System 2 還沒思考完前避障。' },
    gemini_live: { title: 'Gemini Live 語音＋視覺指揮官', url: 'gemini-live-commander.html', tag: 'Live Barge-In', todo: '開麥克風口語指揮機械臂搬運，並在移動途中喊「停！」實測 mode="immediate" 毫秒級插話急停。' },
    genie4_world: { title: 'Genie 4 互動世界模擬器', url: 'genie4-world.html', tag: 'Genie 4 World', todo: '上傳一張教室或桌面照片，用 WASD 走進 16:9 互動世界並中途打字改變天氣與障礙物。' },
    mujoco_workcell: { title: 'MuJoCo 智慧工廠分揀工作站 (UR5e × 2F-85)', url: 'mujoco-workcell.html', tag: 'P0 物理驗收', todo: '切換 A/B Skill 組別並注入錯盒、未抬高、掉落與相機斷訊等負例，觀察 P0-01～P0-11 驗收器如何防止假通關。' },
    microduck_sim2real: { title: 'Microduck｜從行走策略到 Sim-to-Real', url: 'labs/microduck/index.html', tag: 'Sim-to-Real', todo: '切換 baseline / untrained / robust 策略與低摩擦／延遲，觀察 1–8 s MAE 並匯出 CSV 與 Isaac Lab 實測曲線疊加。' },
    heuristic_learning: { title: 'Heuristic Learning × Physical AI 實證工廠', url: 'labs/heuristic-learning/index.html', tag: '論文實證', todo: '檢視 10-Seed 真實 MuJoCo A/B 配對結果、閱讀 arXiv:2612.48653 七大法則，並在消融沙盒測試為何需要 C 組固定 3 ticks。' },
    robotics_timeline: { title: '機器人發展重要編年史 (1954–2026)', url: 'robotics-timeline.html', tag: '編年史', todo: '從 Unimate、1999 LEGO RCX 到 NVIDIA GR00T，一鍵跳轉對應的互動 Lab。' },
    world_models: { title: 'World Models (V-JEPA 2 × Cosmos)', url: 'world-models.html', tag: '物理世界模型', todo: '拖放障礙物測試 3 條平行宇宙後，到 Gemini Robotics 展示廳看多機規劃。' },
    parallel_rl: { title: '256 隻小鴨 GPU 平行 RL 牆', url: 'parallel-rl.html', tag: '平行強化學習', todo: '到 Pollen MicroDuck 單機模擬器用鍵盤 WASD 親自測試抗干擾恢復！' },
    world: { title: '文字生成模擬世界', url: 'worldforge/index.html', tag: '場景生成', todo: '場景生成後，利用 NVIDIA 5-Step SimReady 管線為物件加入物理材質與凸包。' },
    asset: { title: 'SimReady 資產工作室', url: 'worldforge/index.html', tag: '剛體資產', todo: '進階體驗 NVIDIA 5-Step SimReady 管線（CoACD 凸分解 + Drop & Settle 驗證）。' },
    fleet: { title: '群體智慧多代理避讓', url: 'lab.html?id=fleet', tag: '多代理協作', todo: '延伸到 AI 智慧工廠排程，比較多機台動態派工與交通壅塞控制。' },
    factory: { title: 'AI 智慧工廠', url: 'lab.html?id=factory', tag: '數位孿生', todo: '搭配廠房熱流數位孿生與工業機械手臂工作室，完整規劃智慧產線。' },
    simready_pipeline: { title: 'NVIDIA 5-Step SimReady 管線', url: 'simready-pipeline.html', tag: 'SimReady 標準', todo: '把校準好的資產放進 LeIsaac 策略評估或 XLeRobot 居家場景測試抓取！' },
    gripper_prompt: { title: '一句話改夾爪：Prompt 改參數檔', url: 'gripper-prompt.html', tag: '夾爪調參', todo: '用 prompt 改 URDF 夾爪參數並重跑驗證，再到 SO-101 體驗真實 MJCF 動力學。' }
  };

  const NEXT_MAP = {
    lab01: ['so101', 'softgrasp', 'simready_pipeline'],
    arm: ['so101', 'hand', 'industrial_arms'],
    drive: ['slam', 'fleet', 'world_models'],
    human: ['humanoid_arena', 'microduck', 'quadruped'],
    drone: ['quadrotor', 'gap', 'slam'],
    gap: ['simready_pipeline', 'leisaac', 'world_models'],
    hand: ['dexhand', 'xlerobot', 'so101'],
    so101: ['bimanual', 'xlerobot', 'gemini'],
    softgrasp: ['tactile', 'dexhand', 'lab01'],
    microduck: ['parallel_rl', 'beat_party', 'gemini'],
    quadruped: ['gemini', 'beat_party', 'humanoid_arena'],
    bimanual: ['xlerobot', 'umi', 'so101'],
    quadrotor: ['drone', 'fleet', 'slam'],
    dexhand: ['tactile', 'hand', 'beat_party'],
    umi: ['incontext', 'leisaac', 'bimanual'],
    humanoid_arena: ['microduck', 'quadruped', 'gemini'],
    industrial_arms: ['simready_pipeline', 'so101', 'factory'],
    beat_party: ['microduck', 'quadruped', 'xlerobot'],
    xlerobot: ['leisaac', 'umi', 'bimanual'],
    mug_haptics: ['dexhand', 'tactile', 'simready_pipeline'],
    perception_grasp: ['live_vlm', 'jetson_edge_loop', 'so101'],
    live_vlm: ['vss_agent', 'perception_grasp', 'gemini'],
    vss_agent: ['live_vlm', 'leisaac', 'world_models'],
    jetson_edge_loop: ['so101', 'vla', 'perception_grasp'],
    jetbot_race: ['sensor_fusion', 'jetson_edge_loop', 'drive'],
    sensor_fusion: ['jetbot_race', 'slam', 'tactile'],
    groot_dual: ['vla', 'humanoid_arena', 'world_models'],
    gemini_live: ['gemini', 'live_vlm', 'genie4_world'],
    genie4_world: ['world_models', 'world', 'gemini_live'],
    mujoco_workcell: ['factory', 'so101', 'simready_pipeline'],
    microduck_sim2real: ['microduck', 'parallel_rl', 'gap'],
    heuristic_learning: ['mujoco_workcell', 'factory', 'microduck_sim2real'],
    robotics_timeline: ['jetbot_race', 'so101', 'groot_dual'],
    gripper_prompt: ['so101', 'perception_grasp', 'softgrasp'],
    air: ['thermal', 'wind', 'photo'],
    thermal: ['hvac', 'thermal3d', 'factory'],
    hvac: ['thermal', 'thermal3d', 'air'],
    wind: ['photo', 'engineering', 'air'],
    engineering: ['wind', 'thermal3d', 'photo'],
    thermal3d: ['thermal', 'photo', 'engineering'],
    photo: ['wind', 'thermal3d', 'simready_pipeline'],
    slam: ['fleet', 'drive', 'quadrotor'],
    learn: ['parallel_rl', 'vla', 'incontext'],
    data: ['simready_pipeline', 'leisaac', 'umi'],
    vla: ['gemini', 'incontext', 'world_models'],
    tactile: ['softgrasp', 'dexhand', 'umi'],
    gemini: ['world_models', 'vla', 'xlerobot'],
    incontext: ['vla', 'umi', 'gemini'],
    leisaac: ['xlerobot', 'simready_pipeline', 'parallel_rl'],
    world_models: ['gemini', 'parallel_rl', 'gap'],
    parallel_rl: ['microduck', 'learn', 'leisaac'],
    world: ['simready_pipeline', 'fleet', 'factory'],
    asset: ['simready_pipeline', 'lab01', 'industrial_arms'],
    fleet: ['factory', 'slam', 'quadrotor'],
    factory: ['thermal', 'industrial_arms', 'fleet'],
    simready_pipeline: ['leisaac', 'industrial_arms', 'xlerobot'],
    home: ['xlerobot', 'gemini', 'world_models']
  };

  const nextKeys = NEXT_MAP[id] || ['xlerobot', 'gemini', 'world_models'];
  const prefix = /\/labs\/[^/]+(\/|$)/.test(location.pathname) ? '../../' : (/\/worldforge(\/|$)/.test(location.pathname) ? '../' : '');
  const allOtherKeys = Object.keys(LAB_LINKS).filter(k => k !== id);
  const randomKey = allOtherKeys[Math.floor(Math.random() * allOtherKeys.length)] || 'xlerobot';

  const nextSectionHtml =
    '<div class="tir-next-wrap">' +
      '<div class="tir-next-head">' +
        '<div class="tir-heading" style="margin:0">延伸閱讀：我還可以做什麼（下一步互動挑戰）</div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
          '<a class="btn ghost" style="font-size:.8rem;padding:5px 10px" href="' + prefix + LAB_LINKS[randomKey].url + '">🎲 隨機探索下一個 Lab</a>' +
          '<a class="btn ghost" style="font-size:.8rem;padding:5px 10px" href="' + prefix + 'index.html#labs">📚 瀏覽全部實驗</a>' +
        '</div>' +
      '</div>' +
      '<div class="tir-next-grid">' +
        nextKeys.map(k => {
          const item = LAB_LINKS[k];
          if (!item) return '';
          return '<a class="tir-next-card" href="' + prefix + item.url + '">' +
            '<div><span class="tir-next-tag">' + esc(item.tag) + '</span>' +
            '<div class="tir-next-title">' + esc(item.title) + '</div></div>' +
            '<div class="tir-next-todo">' + esc(item.todo) + '</div>' +
            '<div class="tir-next-go">前往挑戰 →</div>' +
          '</a>';
        }).join('') +
      '</div>' +
    '</div>';

  const ref = RESEARCH_REFS[id] || RESEARCH_REFS.home;
  const apaText = ref.papers.map(p => `${p.venue}. ${p.title}. ${p.url}`).join('\n');
  const bibText = ref.papers.map((p, i) => {
    const k = `${id}_${i + 1}`;
    return `@article{${k},\n  title={${p.title}},\n  note={${p.venue}},\n  url={${p.url}}\n}`;
  }).join('\n\n');
  const researchHtml =
    '<div class="tir-block" style="margin:0;padding:12px 14px">' +
    '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px">' +
      '<div class="tir-heading" style="margin:0;font-size:.95rem">關鍵技術・代表論文・技術來源</div>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
        '<button type="button" id="copyApaBtn" class="ghost" style="padding:3px 9px;font-size:11.5px">📋 複製 APA</button>' +
        '<button type="button" id="copyBibBtn" class="ghost" style="padding:3px 9px;font-size:11.5px">📋 複製 BibTeX</button>' +
      '</div>' +
    '</div>' +
    '<p class="tir-summary" style="margin-bottom:8px;font-size:.86rem">' + esc(ref.summary) + '</p>' +
    '<div class="tir-tags" style="margin-bottom:10px">' + ref.keyTech.map(t => '<span class="tir-tag">' + esc(t) + '</span>').join('') + '</div>' +
    '<div class="tir-grid">' +
    '<div class="tir-card"><h4>代表論文 · Key Papers</h4><ul class="tir-list">' +
    ref.papers.map(p => '<li><a href="' + esc(p.url) + '" target="_blank" rel="noopener noreferrer">' + esc(p.title) + '</a><span class="tir-venue">' + esc(p.venue) + '</span></li>').join('') +
    '</ul></div>' +
    '<div class="tir-card"><h4>技術來源 · Sources</h4><ul class="tir-list">' +
    ref.sources.map(s => '<li><a class="tir-src-link" href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">' + esc(s.label) + '</a></li>').join('') +
    '</ul></div>' +
    '</div>' +
    '</div>';

  const embedUrlObj = new URL(location.href);
  embedUrlObj.searchParams.set('embed', '1');
  const embedUrl = embedUrlObj.toString();
  const embedIframe = '<iframe src="' + embedUrl + '" width="100%" height="680" style="border:0;border-radius:12px;" allowfullscreen></iframe>';

  const ROBOTKINGDOM_PRODUCTS = {
    so101: { title: 'WOWOROBO SO-ARM101 AI 機械手臂實驗 PRO 套件', url: 'https://robotkingdom.com.tw/product/woworobo-so-arm101-ai-arm-kit-pro-3d-assembly/', searchUrl: 'https://robotkingdom.com.tw/products/?q=so-arm', note: '專為 Hugging Face LeRobot 與模仿學習打造，含伺服馬達、控制板與 3D 列印結構件。' },
    bimanual: { title: 'WOWOROBO SO-ARM101 雙臂協作實驗套件（建議 2 組）', url: 'https://robotkingdom.com.tw/product/woworobo-so-arm101-ai-arm-kit-pro-3d-assembly/', searchUrl: 'https://robotkingdom.com.tw/products/?q=so-arm', note: '搭配雙組 SO-ARM101 即可在桌面實作 ALOHA / Bi-SO-101 雙臂空中交接。' },
    xlerobot: { title: 'WOWOROBO SO-ARM101 AI 機械手臂實驗 PRO 套件（XLeRobot 雙臂核心）', url: 'https://robotkingdom.com.tw/product/woworobo-so-arm101-ai-arm-kit-pro-3d-assembly/', searchUrl: 'https://robotkingdom.com.tw/products/?q=so-arm', note: 'XLeRobot 開源雙臂居家機器人核心手臂，支援網頁 WebSocket 真機遙操作控制！' },
    umi: { title: 'SO-ARM101 夾爪與 UMI 資料蒐集實作套件', url: 'https://robotkingdom.com.tw/product/woworobo-so-arm101-ai-arm-kit-pro-3d-assembly/', searchUrl: 'https://robotkingdom.com.tw/products/?q=so-arm', note: '結合夾爪硬體與攝影機採集真實示範軌跡，訓練 Diffusion Policy。' },
    gemini: { title: 'SO-ARM101 AI 手臂 ＋ Jetson Orin 具身推理套件', url: 'https://robotkingdom.com.tw/product/woworobo-so-arm101-ai-arm-kit-pro-3d-assembly/', searchUrl: 'https://robotkingdom.com.tw/products/?q=Jetson+Orin', note: '將 Gemini Robotics-ER 空間推理結果直接部署至實體 SO-ARM101 機械臂。' },
    vla: { title: 'SO-ARM101 VLA 視覺語言動作實驗套件', url: 'https://robotkingdom.com.tw/product/woworobo-so-arm101-ai-arm-kit-pro-3d-assembly/', searchUrl: 'https://robotkingdom.com.tw/products/?q=so-arm', note: '實作 OpenVLA / LeRobot π0 / SmolVLA 等 VLA 策略真機部署的標準入門手臂。' },
    incontext: { title: 'SO-ARM101 少樣本模仿學習實驗套件', url: 'https://robotkingdom.com.tw/product/woworobo-so-arm101-ai-arm-kit-pro-3d-assembly/', searchUrl: 'https://robotkingdom.com.tw/products/?q=so-arm', note: '實際測試 In-Context Few-Shot 跨任務適應與策略遷移。' },
    leisaac: { title: 'SO-ARM101 × LeRobot × Isaac Lab 虛實整合套件', url: 'https://robotkingdom.com.tw/product/woworobo-so-arm101-ai-arm-kit-pro-3d-assembly/', searchUrl: 'https://robotkingdom.com.tw/products/?q=so-arm', note: 'LeIsaac 模擬評估後的 Sim2Real 真機對接硬體首選。' },
    dexhand: { title: 'Amazing Hand 開源靈巧手與手掌開發套件', url: 'https://robotkingdom.com.tw/products/?q=Amazing+Hand', searchUrl: 'https://robotkingdom.com.tw/products/?q=機械手', note: '開源多自由度機器手掌套件，適合手勢遙操作與靈巧抓取教學。' },
    tactile: { title: '靈巧手與觸覺／力量感測器開發套件', url: 'https://robotkingdom.com.tw/products/?q=Amazing+Hand', searchUrl: 'https://robotkingdom.com.tw/products/?q=感測器', note: '搭配壓力／觸覺感測模組實作防滑落閉迴路夾持控制。' },
    softgrasp: { title: '柔體夾爪與靈巧抓取感測套件', url: 'https://robotkingdom.com.tw/products/?q=夾爪', searchUrl: 'https://robotkingdom.com.tw/products/?q=機械手臂', note: '探討不同夾持力與軟性接觸下的抓取穩定度。' },
    mug_haptics: { title: 'Amazing Hand 靈巧手 ／ SO-ARM101 夾取開發套件', url: 'https://robotkingdom.com.tw/products/?q=Amazing+Hand', searchUrl: 'https://robotkingdom.com.tw/products/?q=so-arm', note: '將瀏覽器 MediaPipe 手勢追蹤延伸至真實機械手掌與馬克杯抓取實驗。' },
    perception_grasp: { title: 'NVIDIA Jetson Orin Nano Super ＋ SO-ARM101 邊緣視覺抓取套件', url: 'https://robotkingdom.com.tw/products/?q=Jetson+Orin', searchUrl: 'https://robotkingdom.com.tw/product/woworobo-so-arm101-ai-arm-kit-pro-3d-assembly/', note: '在 Jetson Orin 上實機運行 NanoOWL 與 NanoSAM，並透過 SO-ARM101 完成物理抓取閉環。' },
    live_vlm: { title: 'NVIDIA Jetson Orin Nano Super 邊緣 VLM 開發套件（67 TOPS）', url: 'https://robotkingdom.com.tw/products/?q=Jetson+Orin+Nano', searchUrl: 'https://robotkingdom.com.tw/products/?q=攝影機', note: '開箱即可運行 Live VLM WebUI 與 Ollama 本地多模態串流問答。' },
    vss_agent: { title: 'Jetson Orin ＋ AI 深度攝影機邊緣影像分析套件', url: 'https://robotkingdom.com.tw/products/?q=Jetson+Orin', searchUrl: 'https://robotkingdom.com.tw/products/?q=攝影機', note: '支援邊緣端影片檢索、事件驗證與智慧監控 Agent 部署。' },
    jetson_edge_loop: { title: 'Jetson Orin Nano Super ＋ SO-ARM101 低延遲控制套件', url: 'https://robotkingdom.com.tw/product/woworobo-so-arm101-ai-arm-kit-pro-3d-assembly/', searchUrl: 'https://robotkingdom.com.tw/products/?q=Jetson+Orin', note: '以 67 TOPS 邊緣算力實現低延遲高頻率閉迴路機械臂控制。' },
    jetbot_race: { title: 'NVIDIA JetBot AI 視覺自走車套件', url: 'https://robotkingdom.com.tw/products/?q=JetBot', searchUrl: 'https://robotkingdom.com.tw/products/?q=Jetson', note: '搭載廣角攝影機與差速輪，實作 Duckietown 道路循跡與邊緣推論加速。' },
    sensor_fusion: { title: 'ROS 2 多感測器融合開發套件（LiDAR + IMU + 相機）', url: 'https://robotkingdom.com.tw/products/?q=LiDAR', searchUrl: 'https://robotkingdom.com.tw/products/?q=ROS2', note: '結合光達、慣性測量單元與視覺攝影機，實現抗遮蔽與全天候精準定位。' },
    groot_dual: { title: 'Jetson Orin × 人形 / 雙臂 VLA 開發套件', url: 'https://robotkingdom.com.tw/products/?q=Jetson+Orin', searchUrl: 'https://robotkingdom.com.tw/products/?q=so-arm', note: '對應 GR00T N1 System 2 語意推理與 System 1 高頻低階控制架構。' },
    gemini_live: { title: 'SO-ARM101 AI 機械手臂 ＋ 廣角語音視覺開發套件', url: 'https://robotkingdom.com.tw/product/woworobo-so-arm101-ai-arm-kit-pro-3d-assembly/', searchUrl: 'https://robotkingdom.com.tw/products/?q=so-arm', note: '結合雙向語音、1 FPS 視覺串流與緊急插話煞車，打造口語控制的桌面機械臂。' },
    genie4_world: { title: 'Jetson Orin 世界模型與自走車探索套件', url: 'https://robotkingdom.com.tw/products/?q=Jetson+Orin', searchUrl: 'https://robotkingdom.com.tw/products/?q=ROS2', note: '從單張環境照片建立可操控互動世界，輔助行動機器人環境預演與導航。' },
    mujoco_workcell: { title: 'SO-ARM101 AI 機械手臂實驗 PRO 套件', url: 'https://robotkingdom.com.tw/product/woworobo-so-arm101-ai-arm-kit-pro-3d-assembly/', searchUrl: 'https://robotkingdom.com.tw/products/?q=so-arm', note: '將本頁 UR5e + 2F-85 的 P0/P1 物理驗收規格延伸至桌面級 SO-101 抓取與視覺定位實作。' },
    microduck_sim2real: { title: 'NVIDIA Jetson Orin Nano Super & 機器人開發套件', url: 'https://robotkingdom.com.tw/products/?q=Jetson+Orin', searchUrl: 'https://robotkingdom.com.tw/products/?q=伺服馬達', note: '將雙足步態策略與 Domain Randomization 概念延伸至 Jetson 邊緣運算與實體伺服控制。' },
    heuristic_learning: { title: 'SO-ARM101 AI 機械手臂實驗 PRO 套件', url: 'https://robotkingdom.com.tw/product/woworobo-so-arm101-ai-arm-kit-pro-3d-assembly/', searchUrl: 'https://robotkingdom.com.tw/products/?q=so-arm', note: '在桌面級機械臂驗證觀測式等待（關節誤差與速度門檻）相較固定延遲的週期節省。' },
    robotics_timeline: { title: 'CAVEDU 機器人教育實作套件專區', url: 'https://robotkingdom.com.tw/products/?q=ROS2', searchUrl: 'https://robotkingdom.com.tw/products/?q=so-arm', note: '從經典教育機器人到現代 ROS 2 與 Physical AI 實體開發套件。' },
    gripper_prompt: { title: 'WOWOROBO SO-ARM101 夾爪與機械手臂開發套件', url: 'https://robotkingdom.com.tw/product/woworobo-so-arm101-ai-arm-kit-pro-3d-assembly/', searchUrl: 'https://robotkingdom.com.tw/products/?q=夾爪', note: '搭配真實 3D 列印夾爪與防滑貼片，把 Prompt 調整的長度／摩擦參數落實到實體抓取。' },
    arm: { title: 'RK-MeArm / SO-ARM 開源教育機械手臂', url: 'https://robotkingdom.com.tw/products/?q=機械手臂', searchUrl: 'https://robotkingdom.com.tw/products/?q=MeArm', note: '適合課堂入門逆向運動學（IK）與多軸伺服馬達控制的實體手臂。' },
    hand: { title: 'AI 手勢控制機械手臂入門套件', url: 'https://robotkingdom.com.tw/products/?q=機械手臂', searchUrl: 'https://robotkingdom.com.tw/products/?q=so-arm', note: '用電腦攝影機與 MediaPipe 手勢遙操作真實桌面機械手臂。' },
    industrial_arms: { title: '高自由度工業與協作機械手臂選購專區', url: 'https://robotkingdom.com.tw/products/?q=機械手臂', searchUrl: 'https://robotkingdom.com.tw/products/?q=so-arm', note: '從教育型 6-DOF 機械臂進階至工業自動化手臂與夾爪周邊。' },
    slam: { title: 'RK-ROS2 核心系統 ＋ LiDAR / ZED 2i SLAM 套件', url: 'https://robotkingdom.com.tw/products/?q=ROS2', searchUrl: 'https://robotkingdom.com.tw/products/?q=LiDAR', note: '預載 ROS 2 與 Jetson Orin Nano Super，直接開箱實作光達建圖與導航。' },
    drive: { title: 'ROS 2 自走車與視覺循跡開發套件', url: 'https://robotkingdom.com.tw/products/?q=自走車', searchUrl: 'https://robotkingdom.com.tw/products/?q=ROS2', note: '搭載馬達驅動與感測器，將模擬器的 Pure Pursuit 轉向控制搬上真實車體。' },
    fleet: { title: '多機協作與自走車群體導航套件', url: 'https://robotkingdom.com.tw/products/?q=自走車', searchUrl: 'https://robotkingdom.com.tw/products/?q=ROS2', note: '多台行動機器人協作避障與 ROS 2 多機通訊實戰。' },
    world: { title: 'ROS 2 自主移動機器人 (AMR) 開發平台', url: 'https://robotkingdom.com.tw/products/?q=ROS2', searchUrl: 'https://robotkingdom.com.tw/products/?q=Jetson+Orin', note: '將文字生成的倉庫路徑規劃部署至 Jetson 邊緣運算行動車。' },
    microduck: { title: 'NVIDIA Jetson Orin Nano Super & 機器人開發套件', url: 'https://robotkingdom.com.tw/products/?q=Jetson+Orin', searchUrl: 'https://robotkingdom.com.tw/products/?q=伺服馬達', note: '提供 67 TOPS AI 算力與高扭力伺服機，適合雙足機器人與強化學習邊緣部署。' },
    quadruped: { title: 'NVIDIA Jetson Orin 邊緣運算與四足機器人周邊', url: 'https://robotkingdom.com.tw/products/?q=Jetson+Orin', searchUrl: 'https://robotkingdom.com.tw/products/?q=ROS2', note: 'Jetson Orin Super 與深度攝影機、光達模組，支援四足機器人自主導航與二次開發。' },
    human: { title: '雙足與人形機器人機構與平衡感測套件', url: 'https://robotkingdom.com.tw/products/?q=伺服馬達', searchUrl: 'https://robotkingdom.com.tw/products/?q=陀螺儀', note: '從高扭力數位舵機與 IMU 姿態感測器開始打造雙足平衡結構。' },
    humanoid_arena: { title: 'NVIDIA Jetson Orin 具身 AI 核心開發套件', url: 'https://robotkingdom.com.tw/products/?q=Jetson+Orin', searchUrl: 'https://robotkingdom.com.tw/products/?q=機器人', note: '人形機器人與全身控制（WBC）邊緣推論的高算力核心平台。' },
    beat_party: { title: 'SO-ARM101 × Jetson 機器人互動展演套件', url: 'https://robotkingdom.com.tw/product/woworobo-so-arm101-ai-arm-kit-pro-3d-assembly/', searchUrl: 'https://robotkingdom.com.tw/products/?q=機器人', note: '打造結合音樂節奏與多機聯動的 Physical AI 展演舞台。' },
    parallel_rl: { title: 'NVIDIA Jetson Orin Nano Super 開發者套件（67 TOPS）', url: 'https://robotkingdom.com.tw/products/?q=Jetson+Orin+Nano', searchUrl: 'https://robotkingdom.com.tw/products/?q=Jetson', note: '將平行強化學習訓練完成的輕量化策略（Policy）部署到實體邊緣裝置。' },
    world_models: { title: 'NVIDIA Jetson Orin 邊緣視覺與世界模型開發套件', url: 'https://robotkingdom.com.tw/products/?q=Jetson+Orin', searchUrl: 'https://robotkingdom.com.tw/products/?q=攝影機', note: '高速邊緣 AI 平台，支援視覺表徵推論與即時環境預測。' },
    drone: { title: '無人機與姿態感測（IMU / 超音波 / TOF）模組專區', url: 'https://robotkingdom.com.tw/products/?q=感測器', searchUrl: 'https://robotkingdom.com.tw/products/?q=陀螺儀', note: '學習高度控制、PID 調參與六軸姿態感測的必備硬體感測模組。' },
    quadrotor: { title: '飛控感測（IMU / 氣壓計 / 光流）與無線通訊模組', url: 'https://robotkingdom.com.tw/products/?q=陀螺儀', searchUrl: 'https://robotkingdom.com.tw/products/?q=感測器', note: '實作空間姿態估測與抗風干擾演算法的實體感測器選購。' },
    lab01: { title: 'BOSON 科學與物理探究電子積木套件', url: 'https://robotkingdom.com.tw/products/?q=BOSON', searchUrl: 'https://robotkingdom.com.tw/products/?q=感測器', note: '免焊接隨插即用，適合搭配物理碰撞與基礎機電控制課堂教學。' },
    learn: { title: 'NVIDIA Jetson Orin Nano Super AI 學習套件', url: 'https://robotkingdom.com.tw/products/?q=Jetson+Orin', searchUrl: 'https://robotkingdom.com.tw/products/?q=AI', note: '從基礎 Q-learning 進階到邊緣端深度強化學習實作。' },
    data: { title: 'AI 視覺攝影機與邊緣合成資料開發套件', url: 'https://robotkingdom.com.tw/products/?q=攝影機', searchUrl: 'https://robotkingdom.com.tw/products/?q=Jetson+Orin', note: '搭配真實攝影機與 Jetson 平台驗證 Domain Randomization 訓練成效。' },
    gap: { title: 'Jetson Orin 邊緣運算與實體感測校準套件', url: 'https://robotkingdom.com.tw/products/?q=Jetson+Orin', searchUrl: 'https://robotkingdom.com.tw/products/?q=感測器', note: '親手量測實體馬達與感測器誤差，克服 Sim-to-Real 虛實落差。' },
    factory: { title: 'AIoT 智慧工廠感測與自動控制套件', url: 'https://robotkingdom.com.tw/products/?q=AIoT', searchUrl: 'https://robotkingdom.com.tw/products/?q=ROS2', note: '結合 Raspberry Pi Pico W / Arduino 與工業感測器建構智慧產線。' },
    simready_pipeline: { title: 'SO-ARM101 與邊緣視覺 3D 數位孿生實驗套件', url: 'https://robotkingdom.com.tw/product/woworobo-so-arm101-ai-arm-kit-pro-3d-assembly/', searchUrl: 'https://robotkingdom.com.tw/products/?q=Jetson+Orin', note: '為真實硬體場景掃描並建立高物理保真度的 SimReady 3D 資產。' },
    asset: { title: 'Jetson Orin ＋ 深度攝影機資產建模套件', url: 'https://robotkingdom.com.tw/products/?q=Jetson+Orin', searchUrl: 'https://robotkingdom.com.tw/products/?q=攝影機', note: '從真實物體採集與模擬測試剛體碰撞與摩擦力參數。' },
    air: { title: '溫溼度／氣壓／風速環境感測與開發板套件', url: 'https://robotkingdom.com.tw/products/?q=溫溼度', searchUrl: 'https://robotkingdom.com.tw/products/?q=感測器', note: '將二維流體模擬延伸至真實教室／實驗室氣流與環境監測。' },
    thermal: { title: 'AIoT 溫度／紅外測溫與風扇散熱控制套件', url: 'https://robotkingdom.com.tw/products/?q=溫度', searchUrl: 'https://robotkingdom.com.tw/products/?q=BOSON', note: '搭配 MLX90614 紅外線測溫與風扇模組，打造真實熱流數位孿生。' },
    hvac: { title: '智慧空調環境感測（溫溼度 / CO2 / 風扇）套件', url: 'https://robotkingdom.com.tw/products/?q=溫溼度', searchUrl: 'https://robotkingdom.com.tw/products/?q=AIoT', note: '量測真實室內溫溼度分佈並驗證空調配置最佳化效果。' },
    wind: { title: 'BOSON 與 Arduino 氣壓／流速感測實作套件', url: 'https://robotkingdom.com.tw/products/?q=BOSON', searchUrl: 'https://robotkingdom.com.tw/products/?q=感測器', note: '從虛擬風洞尾流觀測延伸到實體感測數據採集。' },
    thermal3d: { title: 'NVIDIA Jetson Orin Super 高效能邊緣運算套件', url: 'https://robotkingdom.com.tw/products/?q=Jetson+Orin+Nano', searchUrl: 'https://robotkingdom.com.tw/products/?q=溫度', note: '以高效能 GPU 邊緣平台加速物理計算與即時三維熱場推論。' },
    photo: { title: 'AI 視覺攝影機與 3D 重建／感測實驗套件', url: 'https://robotkingdom.com.tw/products/?q=攝影機', searchUrl: 'https://robotkingdom.com.tw/products/?q=Jetson+Orin', note: '拍攝真實物件輪廓與環境，結合邊緣 AI 進行快速物理分析。' },
    engineering: { title: 'NVIDIA Jetson Orin 科學計算與工程實作套件', url: 'https://robotkingdom.com.tw/products/?q=Jetson+Orin', searchUrl: 'https://robotkingdom.com.tw/products/?q=AIoT', note: '從 OpenFOAM 數值案例到邊緣端感測數據融合與代理模型推論。' },
    home: { title: 'RobotKingdom 機器人王國商城（Physical AI 實體硬體總覽）', url: 'https://robotkingdom.com.tw/', searchUrl: 'https://robotkingdom.com.tw/products/?q=so-arm', note: '提供 SO-ARM101、Jetson Orin Super、ROS2 套件、Amazing Hand 與各類教學材料包。' }
  };
  const rk = ROBOTKINGDOM_PRODUCTS[id] || ROBOTKINGDOM_PRODUCTS.home;
  const rkHtml =
    '<div class="tir-card" style="margin:14px 0;background:var(--ti-bg);border:1px solid var(--line);display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px">' +
      '<div style="flex:1;min-width:240px">' +
        '<div style="font-size:.75rem;font-weight:700;color:var(--ti-accent-fg);letter-spacing:.04em;margin-bottom:3px">🛒 對應實體硬體與課程套件 · ROBOTKINGDOM 機器人王國</div>' +
        '<strong style="color:var(--fg);font-size:.95rem">' + esc(rk.title) + '</strong>' +
        '<div style="font-size:.82rem;color:var(--muted);margin-top:4px;line-height:1.45">' + esc(rk.note) + '</div>' +
      '</div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">' +
        '<a class="btn secondary" style="background:var(--ti-btn-bg);border-color:var(--ti-accent-line);color:var(--ti-btn-fg);font-weight:700" href="' + esc(rk.url) + '" target="_blank" rel="noopener noreferrer">🛒 前往選購對應套件 ↗</a>' +
        '<a class="btn ghost" href="' + esc(rk.searchUrl) + '" target="_blank" rel="noopener noreferrer">🔍 更多相關商品 ↗</a>' +
      '</div>' +
    '</div>';

  const EXEC_MODES = {
    lab01: { tier: 'real', badge: '🟢 REAL ENGINE · Rapier3D', limit: '使用 Rapier 0.14.0 剛體物理與 CCD 連續碰撞；夾爪採運動學控制，未包含真實馬達電流扭矩限制。' },
    so101: { tier: 'real', badge: '🟢 REAL ENGINE · MuJoCo WASM', limit: '瀏覽器執行真實 MuJoCo mj_step 求解 MJCF 動力學；視覺手勢追蹤依賴 Webcam 光線與解析度。' },
    thermal3d: { tier: 'real', badge: '🟢 REAL SOLVER · WebGPU 3D', limit: '使用 WebGPU WGSL Compute Shader 真實求解三維純量對流擴散；未包含浮力與完整紊流模型。' },
    air: { tier: 'real', badge: '🟢 REAL SOLVER · D2Q9 LBM', limit: '真實執行二維 D2Q9 格子波茲曼流場計算；為二維不可壓縮近似，不可直接作為三維工程預測。' },
    thermal: { tier: 'real', badge: '🟢 REAL SOLVER · D2Q9 LBM', limit: '真實 D2Q9 LBM 結合被動溫度純量求解；未包含輻射熱傳與真實熱功率校正。' },
    hvac: { tier: 'real', badge: '🟢 REAL SOLVER · D2Q9 LBM', limit: '同網格與邊界條件下的左右送風 AB 對照求解；屬二維等溫近似。' },
    wind: { tier: 'real', badge: '🟢 REAL SOLVER · D2Q9 LBM', limit: '真實 D2Q9 計算圓柱繞流與卡門渦街尾流；解析度受限於即時網頁效能。' },
    mug_haptics: { tier: 'real', badge: '🟢 REAL ENGINE · MediaPipe + 彈簧阻尼', limit: '使用 MediaPipe 雙手 21 關節追蹤與真實彈簧阻尼動力學、Web Audio 合成音效；單目鏡頭深度為 2D 像素估算。' },
    perception_grasp: { tier: 'real', badge: '🟢 REAL ALGO · 視覺感知→抓取閉環', limit: '真實計算 3D→2D 相機投影、BBox/Mask 輪廓、障礙物膨脹與機械臂目標角映射；視覺模型信心分數採教學示範值（實機可接 Jetson NanoOWL / NanoSAM）。' },
    live_vlm: { tier: 'hybrid', badge: '🔵 HYBRID · Demo / 真實 Ollama VLM', limit: '預設為安全監控示範；填入本機或 Jetson 上的 Ollama URL 後可真實進行 Webcam 串流多模態問答。' },
    vss_agent: { tier: 'concept', badge: '🟣 CONCEPTUAL DEMO · VSS 事件檢索示意', limit: '示範傳統 CV 單幀誤報與 VLM 上下文驗證的差異；影片片段與檢索分數為教學預設範例。' },
    jetson_edge_loop: { tier: 'real', badge: '🟢 REAL CONTROL · 延遲控制迴路積分', limit: '真實以觀測延遲緩衝與 Action Chunk 週期積分追蹤誤差；用於量化邊緣算力延遲對控制穩定度的影響。' },
    jetbot_race: { tier: 'real', badge: '🟢 REAL CONTROL · Pure Pursuit + FPS/速度耦合', limit: '真實計算賽道循跡轉向增益與不同模型推論延遲造成的過衝與偏離；視覺辨識延遲採實測級數值模型。' },
    sensor_fusion: { tier: 'real', badge: '🟢 REAL ALGO · 逆變異數感測融合', limit: '真實以 σ⁻² 反比權重融合 Camera / LiDAR / IMU 觀測並計算漂移與協方差橢圓；屬 2D 平面運動學簡化。' },
    groot_dual: { tier: 'concept', badge: '🟣 CONCEPTUAL DEMO · GR00T System 2+1 雙系統示意', limit: '概念性展示 NVIDIA GR00T N1 慢速推理 (System 2) 與高頻避障 (System 1) 的分工；未載入真實大模型權重。' },
    gemini_live: { tier: 'hybrid', badge: '🔵 HYBRID · 本機語音體驗 / Gemini Live 1 WebRTC', limit: '免金鑰預設使用瀏覽器原生語音辨識與合成示範插話急停；填入短效 auth_token 或測試金鑰可直連 v1beta Live Interactions WebRTC。' },
    genie4_world: { tier: 'hybrid', badge: '🔵 HYBRID · 本機 2.5D 視差世界 / Genie 4 Paid WebRTC', limit: '免金鑰預設以本機 24fps 視差透視引擎與 Foley 音效模擬 world_setup 與 WASD 探索；真實 models/genie-4 雲端串流需 Paid Tier 權杖。' },
    mujoco_workcell: { tier: 'concept', badge: '🟣 CONCEPT + SPEC · 瀏覽器工作站驗收原型（非原生 MuJoCo 求解器）', limit: '本頁以 Canvas 2D 呈現 UR5e + 2F-85 輸送帶分揀與 P0-01～P0-11 獨立驗收流程；原生 MJCF 物理實測請於本機 Python 執行 mujoco==4.0.0。' },
    microduck_sim2real: { tier: 'approx', badge: '🟡 SYNTHETIC REPLAY · 離線步態回放 + CSV 疊加', limit: '預設為固定公式產生之 20 Hz 合成步態資料，用於教學比較策略／摩擦／延遲對 MAE 的影響；非即時 Isaac Lab / GPU RL 推論。可匯入實測 CSV 疊加比較。' },
    heuristic_learning: { tier: 'real', badge: '🟢 REAL MUJOCO 4.0.0 DATA · 10-Seed 配對實測', limit: '主圖表與 CSV 來自真實 MuJoCo 4.0.0 雲端 EGL 實測（20/20 Replay Verified）；沙盒分頁之收斂曲線標明為概念示意，且 B 組本次皆觸發 3 ticks，尚需補 C 組消融。' },
    robotics_timeline: { tier: 'concept', badge: '🟣 CURATED TIMELINE · 機器人發展編年史', limit: '彙整 1954–2026 關鍵機器人與 Physical AI 里程碑，並串連本站對應之互動實驗室。' },
    gripper_prompt: { tier: 'concept', badge: '🟣 CONCEPT SIM · Prompt 改參數檔', limit: '概念模擬：three.js 程序建模手臂＋教學成功指數（長度/摩擦/夾力加權），非真 Isaac Sim、非真物理引擎；真實流程是改 URDF/控制器參數後在模擬器重跑驗證。' },
    rcx_easter_egg: { tier: 'concept', badge: '🟡 SECRET UNLOCKED · 1999 LEGO RCX 紀念彩蛋', limit: '完成 10 個 Lab 探索解鎖之 CAVEDU 1999 起點互動紀念頁。' },
    engineering: { tier: 'real', badge: '🟢 REAL TOOLCHAIN · OpenFOAM 腳本', limit: '依輸入計算雷諾數並產生標準 OpenFOAM 字典與執行腳本；實際求解需於外部本機 OpenFOAM 執行。' },
    arm: { tier: 'real', badge: '🟢 REAL MATH · 平面 2-DOF IK', limit: '精確解析式平面逆向運動學計算與誤差追蹤；未包含多軸動力學慣量與碰撞。' },
    slam: { tier: 'real', badge: '🟢 REAL ALGO · 射線佔據網格', limit: '真實幾何射線掃描更新佔據機率網格與 A* 繞行；定位採理想里程計假設（無漂移）。' },
    learn: { tier: 'real', badge: '🟢 REAL ALGO · 表格式 Q-learning', limit: '真實執行 Bellman Q-table 更新與 ε-greedy 探索；狀態空間為離散網格。' },
    data: { tier: 'real', badge: '🟢 REAL TOOL · 2D 合成資料標註', limit: '真實計算生成物件 2D Bounding Box 並匯出 JSON；屬二維平面 Domain Randomization。' },
    drive: { tier: 'real', badge: '🟢 REAL CONTROL · Pure Pursuit + 煞停', limit: '真實幾何轉向增益與制動距離積分；未包含輪胎側偏力與濕滑路面摩擦模型。' },
    human: { tier: 'real', badge: '🟢 REAL STATICS · 靜態 CoM 投影', limit: '依軀幹、膝蓋與手臂角度真實計算質心與支撐多邊形；屬靜態平衡近似（非 ZMP 動態步行）。' },
    drone: { tier: 'real', badge: '🟢 REAL CONTROL · 垂直 PD + 推力上限', limit: '真實質點動力學積分含空氣阻力與推力飽和限制。' },
    gap: { tier: 'real', badge: '🟢 REAL COMPARE · 雙系統擾動對照', limit: '同時積分基準系統與質量偏移系統的 PD 響應，演示 Sim2Real 參數落差概念。' },
    fleet: { tier: 'real', badge: '🟢 REAL ALGO · 多代理局部避讓', limit: '真實多機位置積分與局部斥力避讓計算；不保證極端高密度下絕對無死鎖。' },
    factory: { tier: 'real', badge: '🟢 REAL DES · 離散事件排程', limit: '真實離散佇列與輪詢／最短佇列派工模擬；故障率與抵達率為可調參數。' },
    world: { tier: 'real', badge: '🟢 REAL ALGO · A* 倉儲生成', limit: '依文字規則解析產生地圖並執行真實 A* 路徑搜尋。' },
    asset: { tier: 'real', badge: '🟢 REAL ENGINE · Three.js + Rapier', limit: '使用 Rapier 物理測試剛體質量與摩擦係數對碰撞的影響。' },
    hand: { tier: 'real', badge: '🟢 REAL TRACKING · MediaPipe + 2D IK', limit: '即時執行 MediaPipe 手部追蹤並映射平面機械臂關節。' },
    microduck: { tier: 'approx', badge: '🟡 KINEMATIC APPROX · 雙足平衡示意', limit: '載入 Pollen MicroDuck 原廠 GLB 網格，步態與抗推擠採用解析 IK 與彈簧阻尼平衡近似，非完整物理引擎訓練。' },
    quadruped: { tier: 'approx', badge: '🟡 KINEMATIC APPROX · 12-DOF 步態近似', limit: '載入 Unitree Go2 原廠 OBJ 網格，步態切換與推擠恢復採彈簧阻尼近似（非完整足底接觸動力學）。' },
    bimanual: { tier: 'approx', badge: '🟡 KINEMATIC APPROX · 雙臂交接示意', limit: '使用原廠 SO-101 網格展示雙臂空中交接時序與空間間距；物體交接採運動學附著近似。' },
    quadrotor: { tier: 'approx', badge: '🟡 KINEMATIC / PID · 四軸軌跡近似', limit: '使用簡化 6-DoF 剛體與串級 PID 示範側風穿環追蹤。' },
    dexhand: { tier: 'approx', badge: '🟡 KINEMATIC APPROX · MediaPipe 靈巧手', limit: '即時 MediaPipe 關鍵點映射 Wonik Allegro 16-DOF 網格；未執行完整指尖摩擦力閉合求解。' },
    softgrasp: { tier: 'approx', badge: '🟡 PBD APPROX · 柔體形變近似', limit: '以 PBD 質點距離約束近似草莓壓縮形變與夾力回授，非有限元素法 (FEM)。' },
    tactile: { tier: 'approx', badge: '🟡 SYNTHETIC SIGNAL · GelSight 示意', limit: '視觸覺光學形變影像為程式合成近似訊號，用於演示滑動偵測概念。' },
    umi: { tier: 'approx', badge: '🟡 DATA WORKFLOW · UMI 採集示意', limit: '展示手持夾爪魚眼視角與示範格式匯出結構；Trajectory 為示範模擬。' },
    humanoid_arena: { tier: 'approx', badge: '🟡 CONCEPTUAL SHOWCASE · 人形對照展示', limit: '以三種人形外觀對照演示不同控制架構概念，動作採預設軌跡與近似平衡，非真實 MPC 或 VLA 推論。' },
    industrial_arms: { tier: 'approx', badge: '🟡 KINEMATIC WORKSPACE · 工業臂選型', limit: '演示 UR10e / KUKA / FR3 / ABB 幾何工作包絡與節拍概念，非原廠控制器精確碰撞驗證。' },
    simready_pipeline: { tier: 'approx', badge: '🟡 WORKFLOW DEMO · 5-Step SimReady', limit: '展示 5 步驟資產標準化流程與簡化落體測試；網頁端未執行真實 CoACD 凸分解演算法。' },
    photo: { tier: 'approx', badge: '🟡 2D PROJECTION + D2Q9 LBM', limit: '單張照片依輪廓提取 2D 阻礙物遮罩並執行真實 D2Q9 流場，非真實三維重建 CFD。' },
    beat_party: { tier: 'approx', badge: '🟡 AUDIO REACTIVE · 麥克風 FFT 展演', limit: '真實 Web Audio 即時麥克風頻譜驅動 4 台原廠 3D 機器人律動，純屬舞台展演互動。' },
    gemini: { tier: 'hybrid', badge: '🔵 HYBRID · 內建展示 / Live Gemini BYOK', limit: '預設為 ZERO-KEY 內建具身規劃示範；填入個人 Gemini API Key 後可切換為真實 VLM 影像空間推理。' },
    xlerobot: { tier: 'hybrid', badge: '🔵 HYBRID · MediaPipe + 真機 WS Bridge', limit: '支援 MediaPipe 真實雙手追蹤與 WebSocket 真機連線（ws://localhost:8765）；場景物件互動採位置附著近似。' },
    vla: { tier: 'hybrid', badge: '🔵 HYBRID · 規則示範 / Remote JSON Adapter', limit: '未連接遠端 VLA Server 時以規則示範 Action Chunk；可接外部真實 VLA 推論端點。' },
    parallel_rl: { tier: 'concept', badge: '🟣 CONCEPTUAL DEMO · 獎勵漏洞概念示意', limit: '本頁為「256 環境平行訓練與 Reward Hacking」教學概念視覺化，世代與獎勵曲線由公式塑形，瀏覽器未執行真實 GPU PPO 訓練。' },
    leisaac: { tier: 'concept', badge: '🟣 CONCEPTUAL DEMO · 策略評估模擬參考', limit: '回合成功率與排行榜為基於預設分布的模擬參考展示，非實際運行 Isaac Lab / LeRobot GPU 策略推論之實測數據。' },
    incontext: { tier: 'concept', badge: '🟣 CONCEPTUAL DEMO · 少樣本注意力示意', limit: '注意力矩陣與跨任務適應軌跡為預設情境組合示意，瀏覽器未載入 Skild S1 真實模型權重。' },
    world_models: { tier: 'concept', badge: '🟣 CONCEPTUAL DEMO · 世界模型推演示意', limit: '3 條平行 Rollout 與抗干擾評分為幾何與啟發式公式視覺化，非真實 Meta V-JEPA 2 / NVIDIA Cosmos 推論引擎。' },
    home: { tier: 'real', badge: '🟢 CAVEDU PHYSICAL AI STUDIO', limit: '整合真實物理引擎（MuJoCo/Rapier/WebGPU/D2Q9）、近似運動學與概念示意，每頁皆清楚標示實作等級。' }
  };
  const em = EXEC_MODES[id] || EXEC_MODES.home;
  const modeColors = { bg: 'var(--ti-bg)', bd: 'var(--line-strong)', fg: 'var(--fg)' };
  const execBadgeHtml =
    '<div style="margin:0 0 14px;padding:11px 14px;border-radius:10px;background:' + modeColors.bg + ';border:1px solid ' + modeColors.bd + ';display:flex;flex-wrap:wrap;align-items:center;gap:10px">' +
      '<span style="font-family:var(--font-mono);font-size:12px;font-weight:700;color:' + modeColors.fg + ';white-space:nowrap">' + esc(em.badge) + '</span>' +
      '<span style="font-size:12.5px;color:var(--muted);line-height:1.45">' + esc(em.limit) + '</span>' +
    '</div>';

  const LAB_DIFFICULTY = {
    lab01: { stars: 1, time: '5 分鐘', level: '入門體驗', path: ['lab01', 'softgrasp', 'so101', 'simready_pipeline'] },
    arm: { stars: 1, time: '8 分鐘', level: '入門體驗', path: ['lab01', 'arm', 'hand', 'so101'] },
    drive: { stars: 2, time: '8 分鐘', level: '基礎實作', path: ['drive', 'slam', 'fleet', 'world_models'] },
    human: { stars: 2, time: '8 分鐘', level: '基礎實作', path: ['human', 'microduck', 'humanoid_arena'] },
    drone: { stars: 2, time: '8 分鐘', level: '基礎實作', path: ['drone', 'quadrotor', 'gap'] },
    gap: { stars: 3, time: '10 分鐘', level: '進階整合', path: ['drone', 'gap', 'leisaac', 'simready_pipeline'] },
    hand: { stars: 2, time: '5 分鐘', level: '基礎實作', path: ['arm', 'hand', 'dexhand', 'xlerobot'] },
    so101: { stars: 3, time: '10 分鐘', level: '進階整合', path: ['lab01', 'so101', 'bimanual', 'xlerobot'] },
    softgrasp: { stars: 2, time: '8 分鐘', level: '基礎實作', path: ['lab01', 'softgrasp', 'tactile', 'mug_haptics'] },
    microduck: { stars: 2, time: '5 分鐘', level: '基礎實作', path: ['human', 'microduck', 'parallel_rl', 'beat_party'] },
    quadruped: { stars: 3, time: '8 分鐘', level: '進階整合', path: ['microduck', 'quadruped', 'gemini', 'beat_party'] },
    bimanual: { stars: 3, time: '10 分鐘', level: '進階整合', path: ['so101', 'bimanual', 'xlerobot', 'umi'] },
    quadrotor: { stars: 3, time: '10 分鐘', level: '進階整合', path: ['drone', 'quadrotor', 'slam', 'fleet'] },
    dexhand: { stars: 3, time: '10 分鐘', level: '進階整合', path: ['hand', 'dexhand', 'tactile', 'mug_haptics'] },
    umi: { stars: 3, time: '10 分鐘', level: '進階整合', path: ['so101', 'umi', 'incontext', 'leisaac'] },
    humanoid_arena: { stars: 3, time: '8 分鐘', level: '進階整合', path: ['human', 'microduck', 'humanoid_arena', 'gemini'] },
    industrial_arms: { stars: 3, time: '10 分鐘', level: '進階整合', path: ['arm', 'so101', 'industrial_arms', 'simready_pipeline'] },
    beat_party: { stars: 1, time: '3 分鐘', level: '入門體驗', path: ['beat_party', 'microduck', 'quadruped', 'so101'] },
    xlerobot: { stars: 4, time: '12 分鐘', level: '系統應用', path: ['hand', 'so101', 'bimanual', 'xlerobot'] },
    mug_haptics: { stars: 2, time: '8 分鐘', level: '基礎實作', path: ['lab01', 'mug_haptics', 'dexhand', 'tactile'] },
    perception_grasp: { stars: 3, time: '10 分鐘', level: '進階整合', path: ['data', 'perception_grasp', 'so101', 'gemini'] },
    live_vlm: { stars: 3, time: '10 分鐘', level: '進階整合', path: ['perception_grasp', 'live_vlm', 'vss_agent', 'gemini'] },
    vss_agent: { stars: 3, time: '8 分鐘', level: '進階整合', path: ['live_vlm', 'vss_agent', 'world_models'] },
    jetson_edge_loop: { stars: 3, time: '10 分鐘', level: '進階整合', path: ['drone', 'jetson_edge_loop', 'so101', 'vla'] },
    jetbot_race: { stars: 2, time: '10 分鐘', level: '基礎實作', path: ['drive', 'jetbot_race', 'sensor_fusion', 'jetson_edge_loop'] },
    sensor_fusion: { stars: 3, time: '10 分鐘', level: '進階整合', path: ['jetbot_race', 'sensor_fusion', 'slam', 'tactile'] },
    groot_dual: { stars: 4, time: '10 分鐘', level: '系統應用', path: ['vla', 'groot_dual', 'humanoid_arena', 'world_models'] },
    gemini_live: { stars: 3, time: '10 分鐘', level: '進階整合', path: ['live_vlm', 'gemini', 'gemini_live', 'xlerobot'] },
    genie4_world: { stars: 4, time: '10 分鐘', level: '系統應用', path: ['world', 'world_models', 'genie4_world', 'gemini'] },
    mujoco_workcell: { stars: 4, time: '12 分鐘', level: '物理驗收', path: ['factory', 'mujoco_workcell', 'simready_pipeline', 'so101'] },
    microduck_sim2real: { stars: 3, time: '25 分鐘', level: '進階整合', path: ['microduck', 'microduck_sim2real', 'gap', 'parallel_rl'] },
    heuristic_learning: { stars: 4, time: '15 分鐘', level: '論文實證', path: ['mujoco_workcell', 'heuristic_learning', 'microduck_sim2real', 'gap'] },
    robotics_timeline: { stars: 1, time: '8 分鐘', level: '入門體驗', path: ['robotics_timeline', 'jetbot_race', 'so101', 'groot_dual'] },
    gripper_prompt: { stars: 2, time: '6 分鐘', level: '入門體驗', path: ['gripper_prompt', 'so101', 'perception_grasp', 'leisaac'] },
    air: { stars: 2, time: '8 分鐘', level: '基礎實作', path: ['air', 'thermal', 'wind', 'photo'] },
    thermal: { stars: 2, time: '10 分鐘', level: '基礎實作', path: ['air', 'thermal', 'hvac', 'thermal3d'] },
    hvac: { stars: 3, time: '10 分鐘', level: '進階整合', path: ['air', 'thermal', 'hvac', 'factory'] },
    wind: { stars: 2, time: '8 分鐘', level: '基礎實作', path: ['air', 'wind', 'photo', 'engineering'] },
    engineering: { stars: 5, time: '15 分鐘', level: '深度前沿', path: ['wind', 'thermal3d', 'engineering'] },
    thermal3d: { stars: 4, time: '12 分鐘', level: '系統應用', path: ['thermal', 'thermal3d', 'engineering'] },
    photo: { stars: 2, time: '8 分鐘', level: '基礎實作', path: ['wind', 'photo', 'thermal3d', 'simready_pipeline'] },
    slam: { stars: 2, time: '10 分鐘', level: '基礎實作', path: ['drive', 'slam', 'fleet', 'world'] },
    learn: { stars: 3, time: '10 分鐘', level: '進階整合', path: ['learn', 'parallel_rl', 'vla', 'incontext'] },
    data: { stars: 2, time: '8 分鐘', level: '基礎實作', path: ['data', 'umi', 'leisaac', 'simready_pipeline'] },
    vla: { stars: 4, time: '10 分鐘', level: '系統應用', path: ['so101', 'vla', 'gemini', 'incontext'] },
    tactile: { stars: 3, time: '10 分鐘', level: '進階整合', path: ['softgrasp', 'tactile', 'dexhand', 'mug_haptics'] },
    gemini: { stars: 4, time: '10 分鐘', level: '系統應用', path: ['so101', 'vla', 'gemini', 'world_models'] },
    incontext: { stars: 4, time: '10 分鐘', level: '系統應用', path: ['umi', 'incontext', 'vla', 'gemini'] },
    leisaac: { stars: 4, time: '10 分鐘', level: '系統應用', path: ['so101', 'data', 'leisaac', 'xlerobot'] },
    world_models: { stars: 5, time: '12 分鐘', level: '深度前沿', path: ['gap', 'gemini', 'world_models', 'parallel_rl'] },
    parallel_rl: { stars: 5, time: '10 分鐘', level: '深度前沿', path: ['learn', 'microduck', 'parallel_rl', 'world_models'] },
    world: { stars: 2, time: '10 分鐘', level: '基礎實作', path: ['slam', 'world', 'fleet', 'factory'] },
    asset: { stars: 3, time: '10 分鐘', level: '進階整合', path: ['lab01', 'asset', 'simready_pipeline'] },
    fleet: { stars: 3, time: '10 分鐘', level: '進階整合', path: ['slam', 'fleet', 'factory', 'world'] },
    factory: { stars: 3, time: '10 分鐘', level: '進階整合', path: ['fleet', 'factory', 'thermal', 'industrial_arms'] },
    simready_pipeline: { stars: 4, time: '12 分鐘', level: '系統應用', path: ['lab01', 'asset', 'simready_pipeline', 'leisaac'] },
    home: { stars: 1, time: '5 分鐘', level: '入門體驗', path: ['lab01', 'so101', 'gemini', 'xlerobot'] }
  };
  const diff = LAB_DIFFICULTY[id] || LAB_DIFFICULTY.home;
  const starsTxt = '★'.repeat(diff.stars) + '☆'.repeat(5 - diff.stars);
  const pathHtml = diff.path.map((pk, idx) => {
    const item = LAB_LINKS[pk];
    if (!item) return '';
    const isCur = pk === id;
    return (idx > 0 ? '<span style="color:var(--muted)">→</span>' : '') +
      '<a href="' + prefix + item.url + '" style="padding:2px 8px;border-radius:6px;font-size:11.5px;text-decoration:none;' +
      (isCur ? 'background:var(--ti-accent-bg);color:var(--ti-accent-fg);border:1px solid var(--ti-accent-line);font-weight:700' : 'background:var(--ti-pill-bg);color:var(--ti-pill-fg);border:1px solid var(--ti-pill-line)') +
      '">' + esc(item.title.replace(/^Interactive Lab #\d+：/, '')) + '</a>';
  }).join('');

  // Record cross-tab visited state into shared localStorage so index "已體驗" stays accurate
  let visitedCount = 0;
  try {
    const vk = 'cavedu_visited_labs_v1';
    const arr = JSON.parse(localStorage.getItem(vk) || '[]');
    if (id !== 'home' && id !== 'rcx_easter_egg' && !arr.includes(id)) {
      arr.push(id);
      localStorage.setItem(vk, JSON.stringify(arr));
    }
    visitedCount = arr.length;
  } catch {}

  const rcxUnlocked = visitedCount >= 10;
  const rcxPillHtml = rcxUnlocked
    ? '<a href="' + prefix + 'rcx-easter-egg.html" style="font-family:var(--font-mono);padding:2px 8px;border-radius:999px;background:var(--ti-btn-bg);color:var(--ti-btn-fg);font-weight:700;text-decoration:none;white-space:nowrap">🧱 已解鎖 RCX 彩蛋 →</a>'
    : '<a href="' + prefix + 'robotics-timeline.html" title="玩滿 10 個 Lab 解鎖 1999 LEGO RCX 特別頁" style="font-family:var(--font-mono);padding:2px 8px;border-radius:999px;background:var(--ti-pill-bg);border:1px solid var(--ti-pill-line);color:var(--ti-pill-fg);text-decoration:none;white-space:nowrap">🧱 RCX ' + visitedCount + '/10</a>';

  // Restore ?p_<id>=<value> permalink params on load (teacher-shareable lab state)
  try {
    const sp = new URLSearchParams(location.search);
    for (const [k, v] of sp.entries()) {
      if (!k.startsWith('p_')) continue;
      const target = document.getElementById(k.slice(2));
      if (!target) continue;
      if (target.type === 'checkbox') {
        target.checked = v === '1' || v === 'true';
        target.dispatchEvent(new Event('change', { bubbles: true }));
      } else {
        target.value = v;
        target.dispatchEvent(new Event(target.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
      }
    }
  } catch {}

  const buildPermalink = () => {
    const u = new URL(location.href);
    [...u.searchParams.keys()].forEach(k => { if (k.startsWith('p_')) u.searchParams.delete(k); });
    document.querySelectorAll('main input[type="range"][id], main select[id]').forEach(ctrl => {
      if (ctrl.id === 'seek' || ctrl.closest('#caseParams')) return;
      u.searchParams.set('p_' + ctrl.id, ctrl.value);
    });
    return u.toString();
  };

  // Single ultra-compact meta bar (replaces stacked topBanner + rcxBar)
  const topBanner = document.createElement('div');
  topBanner.className = 'cavedu-info-banner';
  topBanner.style.cssText = 'margin:8px 0 4px;padding:6px 12px;border-radius:10px;background:' + modeColors.bg + ';border:1px solid ' + modeColors.bd + ';display:flex;flex-wrap:wrap;align-items:center;gap:7px;font-size:11.5px;';
  topBanner.innerHTML =
    '<strong style="font-family:var(--font-mono);color:' + modeColors.fg + '" title="' + esc(em.limit) + '">' + esc(em.badge) + '</strong>' +
    '<span style="font-family:var(--font-mono);padding:2px 8px;border-radius:999px;background:var(--ti-pill-bg);border:1px solid var(--ti-pill-line);color:var(--ti-pill-fg);white-space:nowrap">' + starsTxt + ' ' + esc(diff.level) + ' · ' + esc(diff.time) + '</span>' +
    rcxPillHtml +
    '<button type="button" id="cavedu-permalink-btn" class="ghost" style="margin-left:auto;padding:2px 9px;font-size:11px;border-radius:999px;min-height:auto">🔗 分享目前參數</button>' +
    '<span id="cavedu-visit-pill" style="font-family:var(--font-mono);font-size:11px;padding:2px 8px;border-radius:999px;background:var(--ti-pill-bg);border:1px solid var(--ti-pill-line);color:var(--ti-pill-fg);white-space:nowrap;display:none"></span>';
  const mainEl = document.querySelector('main');
  const firstBlock = mainEl?.firstElementChild;
  if (mainEl && id !== 'home') {
    const labGrid = mainEl.querySelector(':scope > .labgrid');
    if (labGrid) {
      labGrid.after(topBanner);
    } else if (getComputedStyle(mainEl).display === 'grid') {
      topBanner.style.margin = '8px 22px 0';
      mainEl.before(topBanner);
    } else if (firstBlock) {
      firstBlock.after(topBanner);
    }
  }

  // Real pageview counter via GoatCounter public counts (hidden until enabled)
  (() => {
    const gc = async (path) => {
      const r = await fetch(`https://cavedu.goatcounter.com/counter/${encodeURIComponent(path)}.json`);
      const d = await r.json().catch(() => null); // 404 body carries count:0 for unviewed pages
      if (!d || d.count === undefined) return null;
      const n = Number(String(d.count || '').replace(/[^0-9]/g, ''));
      return Number.isFinite(n) ? n : null;
    };
    Promise.all([gc('/cavedu-physical-ai-playground/'), gc(window.location.pathname + window.location.search)])
      .then(([siteVal, labVal]) => {
        const pill = document.getElementById('cavedu-visit-pill');
        if (!pill) return;
        if (siteVal !== null && labVal !== null) { pill.textContent = `👁️ 真實瀏覽 ${labVal.toLocaleString()} 次`; pill.title = `本頁 GoatCounter 真實瀏覽 ${labVal.toLocaleString()} 次｜首頁 ${siteVal.toLocaleString()} 次`; }
        else pill.style.display = 'none';
      })
      .catch(() => { const pill = document.getElementById('cavedu-visit-pill'); if (pill) pill.style.display = 'none'; });
  })();

  const KEY_ONE_LINER = {
    lab01: { tech: '以半隱式歐拉與連續碰撞偵測 (CCD) 在每步 Δt 解算重力與接觸衝量，防止高速夾爪穿牆。', code: 'world.step(1/120); // Rapier3D CCD\nbody.applyImpulse({x:0, y:0.4, z:0}, true);' },
    so101: { tech: '透過鏡頭 2D 座標逆向三角化與阻尼最小平方法 (DLS) IK，將雙指捏合即時映射至 6 軸關節角。', code: 'const dq = J_T.mul(inv(J.mul(J_T) + lambda*I)).mul(err);\nq = q.map((v, i) => v + dq[i]);' },
    jetbot_race: { tech: '以 Pure Pursuit 前瞻曲率計算雙輪差速，當 AI 模型推論 FPS 過低時，車速必須受限於「延遲×煞停距離」。', code: 'const alpha = Math.atan2(lookY - y, lookX - x) - theta;\nconst vMax = lookAhead / (latencySec + 0.12); // FPS越高車速上限越高' },
    sensor_fusion: { tech: '逆變異數加權融合（Inverse-Variance Weighting）：各感測器權重正比於其雜訊變異數倒數 1/σ²。', code: 'const wCam = camOk ? 1/(sCam*sCam) : 0;\nconst wLidar = 1/(sLidar*sLidar);\nconst xFused = (wCam*xCam + wLidar*xLidar) / (wCam + wLidar);' },
    groot_dual: { tech: 'GR00T N1 採雙系統分工：System 2 (VLM) 慢速輸出目標語意，System 1 (擴散動作頭) 高頻即時閃避突發障礙。', code: 'if (distToObs < 0.45) u = system1Avoid(obsVec); // 120Hz 反應\nelse if (tick % 30 === 0) goal = system2Plan(vlmObs); // 4Hz 規劃' },
    gemini: { tech: '以 Interactions API (gemini-robotics-er-2-preview) 進行空間指向規劃，並由 Decisions API (gemini-decision-2) 輸出校準 noul 安全機率閘門。', code: 'const safety = await ai.decisions.create({ model: "gemini-decision-2", input, questions });\nif (safety.answers.workspace_safe.noul >= 0.7) await ai.interactions.create({ model: "gemini-robotics-er-2-preview", input });' },
    gemini_live: { tech: '透過 Live Interactions WebRTC 與 mode="immediate" 事件，在模型仍在說話或手臂移動途中毫秒級中斷並觸發 output.interrupted 安全急停。', code: 'await session.send({ event_type: "input",\n  content: [{ type: "text", text: "停！急停！" }], mode: "immediate" });' },
    genie4_world: { tech: 'Genie 4 要求首筆 world_setup 將 <42KB 的 16:9 reference_image 置於頂層，後續以非重複 key_down/key_up 與 session.complete() 控制生命週期。', code: 'await session.send({ event_type: "world_setup", world_prompt: { text }, reference_image });\nawait session.send({ event_type: "user_action", action: "key_down", input: "key_w" });' },
    mujoco_workcell: { tech: '機器人模擬不可只看畫面宣稱成功：獨立 Evaluator 須以物理狀態驗證雙指接觸力、抬升 ≥75mm 維持 ≥120ms、八角點入盒穩定 ≥300ms 與負例零假通關。', code: 'const ok = (liftMm >= 75 && holdMs >= 120) && (settleMs >= 300 && xyErrMm <= 10)\n  && (maxPenMm <= 2.0) && (drops === 0); // Independent P0 Evaluator' },
    microduck_sim2real: { tech: 'Sim-to-Real 穩健度可先以 1–8 s 穩態速度追蹤 MAE 量化：加入低摩擦與控制延遲後，未做 Domain Randomization 的策略會明顯放大振盪與落後。', code: 'const mae = rows.slice(20).reduce((s, r) => s + Math.abs(r.meas - r.cmd), 0) / 141;' },
    heuristic_learning: { tech: 'Heuristic Learning 強調以觀測反饋替代盲目固定等待，並以同種子配對實驗、負例驗證與消融對照（A 固定 9t / B 觀測 / C 固定 3t）證偽假設。', code: 'if (Math.abs(posErr) <= 0.025 && Math.abs(vel) <= 0.08) streak++;\nif (tick >= 3 && streak >= 2) break; // B: 觀測式等待' },
    perception_grasp: { tech: '圖像分類只知道「是什麼」，物件偵測給出 BBox，而實例分割 Mask + PCA 才能算出斜放物體的真實夾取旋轉角。', code: 'const theta = 0.5 * Math.atan2(2 * mu11, mu20 - mu02); // Mask PCA 主軸角' },
    live_vlm: { tech: '以非同步抽幀（Non-blocking Frame Sampling）呼叫邊緣 VLM，讓安全監控與緊急停止 E-STOP 不阻塞主影像串流。', code: 'if (!inflight && now - last > intervalMs) {\n  fetch(ollamaUrl, { method: "POST", body: frameB64 });\n}' },
    vss_agent: { tech: '結合 VLM 時序上下文推論與向量檢索，過濾單幀 CV 因陰影或反光造成的假警報 (False Positive)。', code: 'const hits = timeline.filter(e => cosineSim(queryEmb, e.vlmEmb) > 0.78);' },
    jetson_edge_loop: { tech: '閉迴路穩定度取決於「控制週期 + 推論延遲」的總相位落後；Action Chunking 可一次吐出未來 H 步減緩通訊瓶頸。', code: 'const obs = historyBuffer[Math.max(0, t - delaySteps)];\nconst action = policy.predictChunk(obs)[step % H];' },
    world_models: { tech: '在潛在空間 (Latent Space) 滾動預測多條未來軌跡，於物理碰撞發生前先選出低風險的安全路徑。', code: 'const best = rollouts.sort((a,b) => a.risk - b.risk)[0];' },
    parallel_rl: { tech: 'GPU 同時平行模擬數百個環境收集 PPO 樣本，但若 Reward 函數有漏洞，Agent 會學到「原地刷分」的作弊行為。', code: 'reward = 1.0 * forwardVel - 0.01 * energy; // 若只給存活獎賞會學到躺平' },
    xlerobot: { tech: '將攝影機雙手 21 關節關鍵點映射至左右兩支 SO-101 機械臂末端，實現第一人稱居家雙臂遙操作。', code: 'leftArmIK(mpLeftWrist, pinchRatioL);\nrightArmIK(mpRightWrist, pinchRatioR);' },
    mug_haptics: { tech: '透過彈簧阻尼滯後與碰撞音效/畫面微震動（Pseudo-Haptics），無需實體力回饋手套就能在大腦產生重量錯覺。', code: 'vel += (targetPos - pos) * stiffness - vel * damping;\nshakeAmp = Math.min(1, impactSpeed * 0.2);' },
    robotics_timeline: { tech: '從 1954 工業機械臂、1999 LEGO RCX 到 2026 Physical AI 基礎模型，算力與軟體抽象層的演進決定了機器人普及速度。', code: 'milestone.year >= 2024 ? "VLA / World Model" : "Classical Control";' },
    gripper_prompt: { tech: '一句話 prompt 最後都落到參數檔的一行：finger_length 決定指尖包不包得住物體下半部，改完必須重跑夾取驗證，不能只看 diff 就宣稱成功。', code: 'finger_length: 0.030 -> 0.050  # m\nscore = 0.45*(L/6) + 0.25*mu + 0.30*(F/20)  # >= 0.57 才夾得起來' },
    rcx_easter_egg: { tech: '1999 年 LEGO RCX 以 8-bit H8/300 MCU 加上光感測器與 NQC 程式，開啟了無數台灣學生的第一堂機器人課。', code: 'task main() { SetSensor(SENSOR_2, SENSOR_LIGHT);\n  while(true) { if(SENSOR_2 < 45) OnFwd(OUT_A); } }' }
  };
  const kol = KEY_ONE_LINER[id] || {
    tech: '將物理狀態轉化為可微調的數學模型與控制迴路，透過即時互動視覺化驗證參數對系統穩定度的影響。',
    code: '// 核心控制與模擬迴路\nfunction step(state, dt) {\n  const action = controller(state);\n  return integratePhysics(state, action, dt);\n}'
  };
  const codeCardHtml =
    '<div style="margin:0 0 10px;padding:10px 12px;border-radius:10px;background:var(--ti-bg);border:1px solid var(--line)">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px">' +
        '<div style="font-size:12px;font-weight:800;color:var(--ti-label)">💡 關鍵技術一句話</div>' +
        '<span style="font-size:11px;color:var(--muted);font-family:var(--font-mono)">JavaScript · ' + esc(m[id] || m.home) + '</span>' +
      '</div>' +
      '<p style="margin:0 0 6px;color:var(--fg);font-size:13px;line-height:1.5">' + esc(kol.tech) + '</p>' +
      '<pre style="margin:0;padding:8px 10px;border-radius:8px;background:var(--ti-code-bg);border:1px solid var(--line);color:var(--ti-code-fg);font-family:var(--font-mono);font-size:11.5px;overflow-x:auto;line-height:1.45"><code>' + esc(kol.code) + '</code></pre>' +
      '<p style="margin:7px 0 0;font-size:11.5px;color:var(--muted)">ⓘ 模型邊界：' + esc(em.limit) + '</p>' +
    '</div>';

  const sixLabsHtml =
    '<div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:10px">' +
      '<span style="font-size:11.5px;font-weight:700;color:var(--ti-label);white-space:nowrap">🧪 CAVEDU 六大實驗室：</span>' +
      '<a href="https://cavedunissin.github.io/cavedu-physical-ai-playground/" style="padding:2px 9px;border-radius:999px;font-size:11.5px;text-decoration:none;background:var(--ti-accent-bg);color:var(--ti-accent-fg);border:1px solid var(--ti-accent-line);font-weight:700">Physical AI</a>' +
      '<a href="https://cavedunissin.github.io/cavedu-steam-playground/" style="padding:2px 9px;border-radius:999px;font-size:11.5px;text-decoration:none;background:var(--ti-pill-bg);color:var(--ti-pill-fg);border:1px solid var(--ti-pill-line)">STEAM</a>' +
      '<a href="https://cavedunissin.github.io/cavedu-ai-literacy-playground/" style="padding:2px 9px;border-radius:999px;font-size:11.5px;text-decoration:none;background:var(--ti-pill-bg);color:var(--ti-pill-fg);border:1px solid var(--ti-pill-line)">AI 素養</a>' +
      '<a href="https://cavedunissin.github.io/cavedu-maker-playground/" style="padding:2px 9px;border-radius:999px;font-size:11.5px;text-decoration:none;background:var(--ti-pill-bg);color:var(--ti-pill-fg);border:1px solid var(--ti-pill-line)">Maker</a>' +
      '<a href="https://cavedunissin.github.io/cavedu-ai-game-playground/" style="padding:2px 9px;border-radius:999px;font-size:11.5px;text-decoration:none;background:var(--ti-pill-bg);color:var(--ti-pill-fg);border:1px solid var(--ti-pill-line)">AI Game</a>' +
      '<a href="https://cavedunissin.github.io/cavedu-music-playground/" style="padding:2px 9px;border-radius:999px;font-size:11.5px;text-decoration:none;background:var(--ti-pill-bg);color:var(--ti-pill-fg);border:1px solid var(--ti-pill-line)">Music</a>' +
    '</div>';

  const portfolioHtml =
    '<div class="tir-card" style="margin-top:8px">' +
      '<h4 style="margin:0 0 8px">📄 學習歷程實驗報告（A4 列印 / PDF · 含畫面截圖、參數與論文引用）</h4>' +
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px;margin-bottom:8px">' +
        '<input id="pf-student" type="text" placeholder="姓名／班級／學號（選填）" style="padding:7px 10px;border-radius:8px;border:1px solid var(--line-strong);background:var(--bg-elevated);color:var(--fg);font:inherit;font-size:12.5px">' +
        '<input id="pf-note" type="text" maxlength="120" placeholder="一句實驗觀察與發現（≤120 字）" style="padding:7px 10px;border-radius:8px;border:1px solid var(--line-strong);background:var(--bg-elevated);color:var(--fg);font:inherit;font-size:12.5px">' +
      '</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
        '<button type="button" id="pf-export-btn" class="secondary" style="padding:5px 12px;font-size:12px">📄 匯出學習歷程報告（PDF）</button>' +
        '<button type="button" id="pf-link-btn" class="ghost" style="padding:5px 12px;font-size:12px">🔗 複製目前參數派課連結</button>' +
      '</div>' +
    '</div>';

  // Unified 4-Tab Knowledge Dock (replaces stacked sections & duplicate execBadgeHtml!)
  if (!document.getElementById('knowledge-dock-css')) {
    const kd = document.createElement('style');
    kd.id = 'knowledge-dock-css';
    kd.textContent =
      '.kd-wrap{margin:10px 0 18px;padding:12px 14px;border-radius:14px;background:var(--ti-bg);border:1px solid var(--line);}' +
      '.kd-tabs{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;padding:4px;border-radius:10px;background:var(--ti-pill-bg);border:1px solid var(--line);}' +
      '.kd-tab{padding:6px 12px;border-radius:8px;border:1px solid transparent;background:transparent;color:var(--muted);font:inherit;font-size:12.5px;font-weight:700;cursor:pointer;white-space:nowrap;}' +
      '.kd-tab:hover{color:var(--fg);}' +
      '.kd-tab.is-active{background:var(--ti-btn-bg);color:var(--ti-btn-fg);}' +
      '.kd-panel[hidden]{display:none !important;}';
    document.head.append(kd);
  }

  const info = document.createElement('section');
  info.className = 'tech-info-panel kd-wrap';
  if (mainEl && getComputedStyle(mainEl).display === 'grid') {
    info.style.gridColumn = '1 / -1';
  }
  info.innerHTML =
    '<div class="kd-tabs" role="tablist" aria-label="知識塢分頁">' +
      '<button type="button" class="kd-tab is-active" data-kd="paper" role="tab" aria-selected="true">📄 論文與原理</button>' +
      '<button type="button" class="kd-tab" data-kd="mission" role="tab" aria-selected="false">🎯 案例與學習歷程</button>' +
      '<button type="button" class="kd-tab" data-kd="path" role="tab" aria-selected="false">🧭 學習路徑與下一步</button>' +
      '<button type="button" class="kd-tab" data-kd="kit" role="tab" aria-selected="false">🛠️ 套件與教材嵌入</button>' +
    '</div>' +
    '<div class="kd-panel" data-kd-panel="paper">' + codeCardHtml + researchHtml + '</div>' +
    '<div class="kd-panel" data-kd-panel="mission" hidden id="kd-mission-slot">' + portfolioHtml + '</div>' +
    '<div class="kd-panel" data-kd-panel="path" hidden>' +
      '<div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-bottom:10px">' +
        '<span style="font-size:12px;font-weight:700;color:var(--ti-label);white-space:nowrap">🗺️ 建議學習路徑：</span>' + pathHtml +
      '</div>' +
      nextSectionHtml.replace('class="tir-next-wrap"', 'class="tir-next-wrap" style="margin:0;padding:12px 14px"') +
      sixLabsHtml +
    '</div>' +
    '<div class="kd-panel" data-kd-panel="kit" hidden>' +
      rkHtml.replace('margin:14px 0;', 'margin:0 0 10px;') +
      '<div class="tir-card" style="margin:0 0 10px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px">' +
        '<div><strong style="color:var(--ti-accent-fg);font-size:.9rem">GitBook 講義互動內嵌（?embed=1）</strong><div style="font-size:.8rem;color:var(--muted);margin-top:2px">自動隱藏頁首並保留完整模擬與控制台。</div></div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">' +
          '<button type="button" id="copyGitbookUrl" class="secondary">📋 複製嵌入網址</button>' +
          '<button type="button" id="copyGitbookIframe" class="ghost">&lt;/&gt; 複製 iframe</button>' +
          '<a class="btn ghost" href="https://cavedu.gitbook.io/cavedu" target="_blank" rel="noopener noreferrer">GitBook ↗</a>' +
        '</div>' +
      '</div>' +
      '<p style="margin:0;font-size:.8rem;color:var(--muted)">本實驗為 CAVEDU Physical AI Playground 教育原型，模擬數值僅供學習參考。<a href="https://cavedu.gitbook.io/cavedu" target="_blank" rel="noopener">GitBook</a> · <a href="https://blog.cavedu.com/" target="_blank" rel="noopener">部落格</a> · <a href="https://threejs.org/docs/" target="_blank" rel="noopener">Three.js</a> · <a href="https://developer.mozilla.org/" target="_blank" rel="noopener">MDN</a></p>' +
    '</div>';
  (document.querySelector('main') || document.body).append(info);

  // Move random-case card cleanly into Tab 2 right above the portfolio exporter
  const missionSlot = info.querySelector('#kd-mission-slot');
  if (missionSlot && section.firstElementChild) {
    missionSlot.prepend(section.firstElementChild);
  }
  section.remove();

  // Tab switching logic
  info.querySelectorAll('.kd-tab').forEach(tb => {
    tb.addEventListener('click', () => {
      const k = tb.dataset.kd;
      info.querySelectorAll('.kd-tab').forEach(b => {
        const active = b === tb;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', String(active));
      });
      info.querySelectorAll('.kd-panel').forEach(p => { p.hidden = p.dataset.kdPanel !== k; });
    });
  });

  // One-click A4 Print-to-PDF Portfolio Report
  const pfBtn = info.querySelector('#pf-export-btn');
  if (pfBtn) {
    pfBtn.addEventListener('click', () => {
      const student = (info.querySelector('#pf-student')?.value || '').trim() || '（未填寫）';
      const note = (info.querySelector('#pf-note')?.value || '').trim() || '（請於報告補充實驗觀察與結論）';
      let snap = '';
      try {
        const cv = document.querySelector('main canvas');
        if (cv) snap = cv.toDataURL('image/png');
      } catch {}
      const paramsList = [];
      document.querySelectorAll('main input[type="range"][id], main select[id]').forEach(ctrl => {
        if (ctrl.id === 'seek' || ctrl.closest('#caseParams')) return;
        const lbl = document.querySelector('label[for="' + ctrl.id + '"]')?.childNodes?.[0]?.textContent?.trim() || ctrl.id;
        paramsList.push(`<li><b>${esc(lbl)}</b>：${esc(ctrl.value)}</li>`);
      });
      const papersHtml = ref.papers.map(p => `<li>${esc(p.title)} (${esc(p.venue)}) — ${esc(p.url)}</li>`).join('');
      const win = window.open('', '_blank', 'width=860,height=1000');
      if (!win) return;
      win.document.write(
        `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><title>${esc(title)} — 學習歷程報告</title>` +
        `<style>body{font-family:system-ui,'Noto Sans TC',sans-serif;max-width:760px;margin:24px auto;color:#0f172a;line-height:1.55}h1{font-size:20px;margin:0 0 6px}img{max-width:100%;max-height:300px;border:1px solid #cbd5e1;border-radius:8px;display:block;margin:10px 0}ul{margin:6px 0;padding-left:20px}small{color:#64748b}@media print{button{display:none}}</style></head><body>` +
        `<button onclick="window.print()" style="float:right;padding:6px 14px;cursor:pointer">🖨️ 列印 / 存成 PDF</button>` +
        `<h1>CAVEDU Physical AI 學習歷程實驗報告</h1><small>${esc(title)} · 產生時間：${new Date().toLocaleString('zh-TW')} · 實作等級：${esc(em.badge)}</small>` +
        `<p><strong>學生／學號：</strong>${esc(student)}　｜　<strong>實驗觀察：</strong>${esc(note)}</p>` +
        (snap ? `<img src="${snap}" alt="實驗畫面快照">` : '') +
        `<h3>當下參數快照</h3><ul>${paramsList.join('') || '<li>預設參數</li>'}</ul>` +
        `<h3>參考論文引用</h3><ul>${papersHtml}</ul>` +
        `<p><small>驗證網址：${esc(buildPermalink())}</small></p></body></html>`
      );
      win.document.close();
    });
  }

  const wireCopy = (btnId, textOrFn, okMsg) => {
    const btn = document.getElementById(btnId);
    if (!btn) return;
    btn.addEventListener('click', async () => {
      const orig = btn.textContent;
      const text = typeof textOrFn === 'function' ? textOrFn() : textOrFn;
      try {
        await navigator.clipboard.writeText(text);
        btn.textContent = okMsg;
      } catch {
        btn.textContent = '請手動複製';
      }
      setTimeout(() => { btn.textContent = orig; }, 1600);
    });
  };
  wireCopy('copyGitbookUrl', embedUrl, '✓ 已複製嵌入網址');
  wireCopy('copyGitbookIframe', embedIframe, '✓ 已複製 iframe');
  wireCopy('copyApaBtn', apaText, '✓ 已複製 APA');
  wireCopy('copyBibBtn', bibText, '✓ 已複製 BibTeX');
  wireCopy('cavedu-permalink-btn', buildPermalink, '✓ 已複製連結');
  wireCopy('pf-link-btn', buildPermalink, '✓ 已複製派課連結');
  if (typeof draw === 'function') draw(false);
})();
