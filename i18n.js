(() => {
  'use strict';

  const STORAGE_KEY = 'cavedu_lang';
  const HAS_ZH = /[\u4e00-\u9fff]/;
  const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'CODE', 'PRE', 'NOSCRIPT', 'TEXTAREA']);

  // ---------------------------------------------------------------------------
  // 1. EXACT_MAP: Idiomatic English translations for all 50 labs, homepage,
  //    tech-info panels, vla-adapter, worldforge, and common lab UI controls.
  // ---------------------------------------------------------------------------
  const EXACT_MAP = {
    // --- Header & Navigation ---
    '旗艦實驗': 'Flagship Labs',
    '全部實驗': 'All Labs',
    '學習路線': 'Learning Tracks',
    'GitBook 講義 ↗': 'GitBook Docs ↗',
    '技術部落格 ↗': 'Tech Blog ↗',
    '返回全部實驗 ↗': 'All Labs ↗',
    '返回全部實驗': 'All Labs',
    '返回首頁': 'Back to Home',
    '返回 VLA 實驗 ↗': 'Back to VLA Lab ↗',
    '開啟導覽選單': 'Open navigation menu',
    '主導覽': 'Main navigation',
    '回到頂部': 'Back to top',

    // --- Homepage: Welcome Party Banner ---
    '機器人節拍派對歡迎橫幅': 'Robot Beat Party welcome banner',
    'SO-101 × Go2 × MicroDuck × Allegro 機器人節拍派對': 'SO-101 × Go2 × MicroDuck × Allegro Robot Beat Party',
    '四台原廠真實 3D 機器人同台共舞！支援內建 Web Audio 合成節拍與現場麥克風音樂 FFT 即時律動——演講、展場與課堂開場 5 秒直接炸場。':
      'Four official 3D robots dancing live on one stage! Built-in Web Audio synth beats + real-time microphone FFT music sync — an instant 5-second showstopper for talks, demos, and classrooms.',
    '🎤 麥克風音樂同步': '🎤 Mic Music Sync',
    '🎵 進入 3D 節拍派對舞台 ↗': '🎵 Enter 3D Beat Party Stage ↗',
    '⚡ 256 隻小鴨平行 RL': '⚡ 256-Duck Parallel RL',
    '🔮 V-JEPA 2 × Cosmos': '🔮 V-JEPA 2 × Cosmos',

    // --- Homepage: Hero ---
    '讓人工智慧': 'Bring Artificial Intelligence',
    '走進物理世界。': 'into the Physical World.',
    '四十個免安裝、免 API Key 的瀏覽器互動實驗。涵蓋原廠 3D 機器人（SO-101、Unitree Go2、Pollen MicroDuck、UR10e、KUKA、Unitree G1）、Gemini Robotics、V-JEPA 2 × Cosmos 世界模型、256 隻小鴨平行 RL 與流體熱傳模擬。':
      '50 zero-install, zero-API-key interactive browser labs covering official 3D robots (SO-101, Unitree Go2, Pollen MicroDuck, UR10e, KUKA, Unitree G1), Gemini Robotics, V-JEPA 2 × Cosmos world models, 256-duck parallel RL, and CFD/thermal simulation.',
    '體驗 Gemini Robotics 展示廳 ↗': 'Try Gemini Robotics Showroom ↗',
    'SO-101 MuJoCo 手勢控制 ↗': 'SO-101 MuJoCo Hand Control ↗',
    '瀏覽全部 50 個實驗 ↓': 'Explore All 50 Labs ↓',
    '互動教學實驗': 'Interactive Labs',
    'API Key / 安裝門檻': 'API Keys / Installs',
    'Physical AI 核心領域': 'Core Physical AI Tracks',
    '瀏覽器本機運算': 'In-Browser Local Compute',
    '即時互動物理預覽舞台': 'Live interactive physics preview stage',
    '預覽模式切換': 'Preview mode switcher',
    '群體導航': 'Swarm Nav',
    '虛擬風洞': 'Wind Tunnel',
    '機械手臂 IK': 'Arm IK',
    '柔體夾取': 'Soft Grasp',
    '暫停或繼續模擬': 'Pause or resume simulation',
    '暫停': 'Pause',
    '繼續': 'Resume',
    '即時物理互動畫布': 'Live interactive physics canvas',
    '開啟完整實驗 ↗': 'Open Full Lab ↗',
    '開啟群體智慧實驗 ↗': 'Open Swarm Lab ↗',
    '開啟虛擬風洞實驗 ↗': 'Open Wind Tunnel ↗',
    '開啟機械手臂實驗 ↗': 'Open Arm IK Lab ↗',
    '開啟柔體夾取實驗 ↗': 'Open Soft Grasp Lab ↗',
    '移動游標引導群體': 'Move cursor to guide swarm',
    '拖曳游標移動障礙物': 'Drag cursor to move obstacle',
    '移動游標指定目標': 'Move cursor to set target',
    '未夾穩': 'Loose Grip',
    '安全夾取區間': 'Safe Grasp Zone',
    '過壓損傷風險': 'Over-Compression Risk',

    // --- Homepage: Learning Tracks ---
    '依領域探索 Physical AI': 'Explore Physical AI by Track',
    '點選任一主題路線，直接篩選對應的互動實驗模組。':
      'Select any learning track to filter matching interactive simulation labs.',
    '機器人與控制': 'Robotics & Control',
    'SO-101 單雙臂、Unitree Go2、Pollen MicroDuck、工業手臂、靈巧手、UMI、柔體夾取與人形平衡。':
      'SO-101 single/bimanual arms, Unitree Go2, Pollen MicroDuck, industrial arms, dexterous hand, UMI, soft grasping, and humanoid balance.',
    '檢視實驗 →': 'View Labs →',
    '流體與熱傳模擬': 'CFD & Thermal Simulation',
    'D2Q9 格子波茲曼法、廠房熱對流、空調配置對照、照片虛擬風洞、WebGPU 3D 熱傳與 OpenFOAM。':
      'D2Q9 Lattice Boltzmann, factory thermal convection, HVAC A/B comparison, photo wind tunnel, WebGPU 3D heat transfer, and OpenFOAM.',
    '感知、VLA 與強化學習': 'Perception, VLA & RL',
    'Gemini Robotics-ER 1.5、Skild S1 In-Context、LeRobot EnvHub、GelSight 視觸覺、SLAM 與 Q-Learning。':
      'Gemini Robotics-ER 1.5, Skild S1 In-Context, LeRobot EnvHub, GelSight visuotactile, SLAM, and Q-Learning.',
    '模擬場景與 SimReady 資產': 'Simulation & SimReady Assets',
    'WorldForge 文字生成智慧倉庫、NVIDIA 5-Step SimReady 管線、多機器人群體避讓與智慧工廠排程。':
      'WorldForge text-to-warehouse, NVIDIA 5-Step SimReady pipeline, multi-robot swarm avoidance, and smart factory scheduling.',

    // --- Homepage: Daily Picks, Flagship, Explorer, Notice, Footer ---
    '今日精選': 'Daily Picks',
    '每日精選 3 個實驗': 'Daily 3 Featured Labs',
    '每天自動輪替推薦 3 個不同領域的互動實驗，每天 5 分鐘玩懂一個 Physical AI 核心技術。':
      'Three cross-domain labs rotated automatically every day — master a core Physical AI concept in 5 minutes.',
    '換一組推薦 ↻': 'Shuffle Picks ↻',
    '立即體驗': 'Try Now',
    '精選旗艦實驗（4 大代表）': 'Flagship Experiences (Top 4)',
    '精選 4 個最具代表性的原廠 3D 實體模型與具身 AI 旗艦模組。':
      'Four flagship modules featuring official 3D robot models and embodied AI workflows.',
    '立即進入實驗': 'Launch Lab',
    '動手實驗，理解物理與控制。': 'Hands-On Labs for Physics & Control.',
    '顯示全部互動實驗': 'Showing all interactive labs',
    '隨機進入一個實驗 ↗': 'Random Lab ↗',
    '依領域篩選實驗': 'Filter labs by category',
    '搜尋實驗名稱、技術或關鍵字…': 'Search lab name, tech, or keyword…',
    '搜尋實驗': 'Search labs',
    '清除搜尋': 'Clear search',
    '重設篩選條件': 'Reset Filters',
    '已體驗': 'Visited',
    '開啟互動實驗 ↗': 'Launch Lab ↗',
    '教育原型與物理近似聲明': 'Educational Prototype & Physics Approximation Notice',
    '本站實驗為 CAVEDU Physical AI Playground 開放教學原型，旨在協助建立物理直覺與演算法概念；數值結果與簡化模型不應直接作為正式工程設計、實機安全評估或商業決策依據。':
      'These labs are open educational prototypes by CAVEDU Physical AI Playground designed to build physical intuition and algorithmic understanding. Numerical outputs and simplified models must not be used directly for production engineering, hardware safety certification, or commercial decisions.',
    '前往工程工具鏈 ↗': 'Open Engineering Toolchain ↗',
    'CAVEDU Physical AI Playground · 開放教育用模擬原型':
      'CAVEDU Physical AI Playground · Open Educational Simulation Prototypes',
    'CAVEDU 技術部落格': 'CAVEDU Tech Blog',

    // --- LAB_GROUPS ---
    '流體與熱傳 CFD': 'CFD & Thermal',
    '感知與學習': 'Perception & Learning',
    '模擬與多代理': 'Simulation & Multi-Agent',

    // --- ALL 50 LABS: Names ---
    '文字生成模擬世界': 'Text-to-World Simulation',
    'SimReady 資產工作室': 'SimReady Asset Studio',
    'Interactive Lab #01：Physics & Collision': 'Interactive Lab #01: Physics & Collision',
    '機械手臂操作實驗': 'Planar Robotic Arm IK Lab',
    'SLAM 建圖探索': 'SLAM Mapping Explorer',
    '群體智慧': 'Swarm Intelligence',
    '機器人學習競技場': 'Robot Learning Arena (Q-Learning)',
    '合成資料工廠': 'Synthetic Data Factory',
    '自主駕駛實驗': 'Autonomous Driving Lab',
    '人形機器人實驗': 'Humanoid Balance Lab',
    '無人機飛行實驗': 'Drone PD Flight Lab',
    'Sim2Real 挑戰': 'Sim2Real Domain Gap Challenge',
    'AI 智慧工廠': 'AI Smart Factory Scheduling',
    'CFD 氣流模擬': 'CFD Airflow Simulation',
    '廠房熱流數位孿生原型': 'Factory Thermal Digital Twin',
    '空調配置比較': 'HVAC Layout A/B Comparison',
    'MediaPipe 手勢遙操作': 'MediaPipe Hand Teleoperation',
    'OpenFOAM 工程案例與 AI 工具鏈': 'OpenFOAM Engineering & AI Toolchain',
    'SO-101 MuJoCo 動力學': 'SO-101 MuJoCo Dynamics',
    'WebGPU 三維熱傳': 'WebGPU 3D Heat Transfer',
    'Photo-to-CFD 照片到虛擬風洞': 'Photo-to-CFD Virtual Wind Tunnel',
    'Interactive Lab #02：Soft Body 草莓抓取': 'Interactive Lab #02: Soft-Body Strawberry Grasping',
    'VLA 視覺語言動作實驗室': 'VLA Vision-Language-Action Lab',
    'Pollen MicroDuck 原廠 3D 雙足模擬器': 'Pollen MicroDuck Official 3D Bipedal Simulator',
    'Unitree Go2 原廠 3D 步態與抗推擠實驗室': 'Unitree Go2 Official 3D Gait & Push-Recovery Lab',
    '雙臂協作（Bi-SO-101 / ALOHA）物體交接': 'Bimanual Collaboration (Bi-SO-101 / ALOHA) Handover',
    'GelSight 視觸覺感測與防滑落實驗室': 'GelSight Visuotactile Sensing & Anti-Slip Lab',
    '3D 四軸無人機風場抗干擾與穿環競速': '3D Quadrotor Crosswind & Gate Racing Lab',
    'Wonik Allegro 原廠 16-DOF 靈巧手＋手勢遙操作': 'Wonik Allegro Official 16-DOF Dexterous Hand + Teleop',
    'Gemini Robotics 具身推理 3D 展示廳': 'Gemini Robotics Embodied Reasoning 3D Showroom',
    'UMI 手持夾爪資料蒐集與遙操作實驗室': 'UMI Handheld Gripper Data Collection & Teleop Lab',
    'Skild S1 風格：In-Context Learning 少樣本適應': 'Skild S1-Style: In-Context Few-Shot Adaptation',
    '世界級人形機器人展示館（Unitree G1 × Apollo × H1）': 'World-Class Humanoid Robot Arena (Unitree G1 × Apollo × H1)',
    '工業與協作機械手臂 3D 工作室（UR10e / KUKA / FR3 / ABB）': 'Industrial & Cobot 3D Studio (UR10e / KUKA / FR3 / ABB)',
    'NVIDIA 5-Step SimReady 資產自動化管線': 'NVIDIA 5-Step SimReady Asset Pipeline',
    'LeRobot EnvHub × NVIDIA LeIsaac 策略評估工作室': 'LeRobot EnvHub × NVIDIA LeIsaac Policy Eval Studio',
    'World Models 工作室（Meta V-JEPA 2 × NVIDIA Cosmos）': 'World Models Studio (Meta V-JEPA 2 × NVIDIA Cosmos)',
    '256 隻小鴨 GPU 平行強化學習視覺牆（Reward Hacking）': '256-Duck GPU Parallel RL Wall (Reward Hacking)',
    'XLeRobot 第一人稱雙手 SO-101 居家互動實驗室': 'XLeRobot First-Person Dual SO-101 Home Interaction Lab',

    // --- ALL 50 LABS: Categories & Badges ---
    '生成式模擬': 'Generative Simulation',
    '資產與物理': 'Assets & Physics',
    '物理與碰撞': 'Physics & Collision',
    '運動學': 'Kinematics',
    '感知': 'Perception',
    '多代理系統': 'Multi-Agent Systems',
    '強化學習': 'Reinforcement Learning',
    '電腦視覺': 'Computer Vision',
    '控制': 'Control',
    '平衡': 'Balance',
    'PD 控制': 'PD Control',
    '穩健控制': 'Robust Control',
    '排程': 'Scheduling',
    '流體力學': 'Fluid Dynamics',
    '熱傳': 'Heat Transfer',
    '工程模擬': 'Engineering Simulation',
    '機器人控制': 'Robot Control',
    '工程 CFD': 'Engineering CFD',
    '機器人動力學': 'Robot Dynamics',
    '科學運算': 'Scientific Computing',
    '柔體物理與控制': 'Soft-Body Physics & Control',
    '雙足步態與平衡': 'Bipedal Gait & Balance',
    '四足運動控制': 'Quadruped Locomotion',
    '雙臂協作操控': 'Bimanual Manipulation',
    '觸覺感知與控制': 'Tactile Sensing & Control',
    '飛行控制': 'Flight Control',
    '靈巧手操作': 'Dexterous Manipulation',
    '模仿學習與遙操作': 'Imitation Learning & Teleop',
    '人形機器人與 VLA': 'Humanoids & VLA',
    '工業機械手臂': 'Industrial Arms',
    'SimReady 資產管線': 'SimReady Pipeline',
    '雲端策略評估': 'Cloud Policy Eval',
    '世界模型與規劃': 'World Models & Planning',
    '大規模平行強化學習': 'Massively Parallel RL',
    '跨形態互動展演': 'Cross-Embodiment Showcase',
    '第一人稱雙臂遙操作': 'First-Person Bimanual Teleop',
    'NEW · 雙臂協作': 'NEW · Bimanual',
    'NEW · 視觸覺': 'NEW · Visuotactile',
    'NEW · 3D 競速無人機': 'NEW · 3D Racing Drone',
    'NEW · 原廠人形展示館': 'NEW · Humanoid Arena',
    'WELCOME · 節拍派對': 'WELCOME · Beat Party',

    // --- ALL 50 LABS: Descriptions ---
    '輸入中英文描述建立智慧倉庫，即時觀察多台自主移動機器人導航、LiDAR 掃描與動態避障。':
      'Generate a smart warehouse from natural language and watch multiple AMRs navigate with LiDAR scanning and dynamic obstacle avoidance.',
    '匯入 3D 模型或以照片近似生成容器，配置質量、摩擦係數與碰撞體並測試剛體物理。':
      'Import 3D models or approximate containers from photos, configure mass, friction, and colliders, and test rigid-body physics.',
    '五種情境動手理解機器人物理與碰撞：Mesh 比較、自由落體、斜面摩擦、夾爪抓取、錯誤 Collider。方塊開 CCD、120 Hz 子步，低摩擦也不穿模。':
      'Five hands-on physics scenarios: mesh comparison, free fall, inclined friction, gripper grasp, and bad colliders — with CCD and 120 Hz substeps.',
    '點選工作空間內任意目標，即時求解平面雙連桿逆向運動學與肘部構型切換。':
      'Click any target in the workspace to solve 2-link planar inverse kinematics in real time and toggle elbow configurations.',
    '操控機器人探索未知空間，以虛擬測距感測器即時建立二維佔據網格地圖。':
      'Steer a robot through unknown space and build a 2D occupancy grid map live using virtual rangefinder rays.',
    '探索多台機器人在共享空間中的目標追蹤、局部避讓半徑與壅塞現象。':
      'Explore multi-robot goal tracking, local avoidance radii, and congestion dynamics in a shared workspace.',
    '在離散網格環境中訓練表格式 Q-learning 控制器，觀察探索率與策略收斂過程。':
      'Train a tabular Q-learning agent in a discrete gridworld and observe exploration rate and policy convergence.',
    '以隨機種子大量生成場景，一鍵匯出影像與標準二維邊界框（BBox）標註資料。':
      'Generate randomized scenes by seed and export PNG images with standard 2D bounding-box JSON annotations in one click.',
    '模擬彎道車道追蹤、轉向增益調整與前方障礙物距離煞車控制。':
      'Simulate curved lane tracking, steering gain tuning, and forward obstacle automatic emergency braking (AEB).',
    '調整軀幹傾角、膝關節與手臂姿態，觀察加權重心投影與足部支撐裕度。':
      'Adjust torso lean, knee bend, and arm posture to inspect weighted center-of-mass projection and foot support margin.',
    '調整比例與微分增益，觀察垂直飛行器的目標高度追蹤、超越量與穩定時間。':
      'Tune proportional and derivative gains to observe vertical drone altitude tracking, overshoot, and settling time.',
    '對比同一組控制器在不同質量與空氣阻力擾動下的軌跡誤差與穩健性。':
      'Compare identical controllers under mass and drag perturbations to visualize trajectory error and Sim2Real robustness.',
    '以離散事件佇列模型比較輪詢與最短佇列派工策略在設備故障時的產能影響。':
      'Compare round-robin vs. shortest-queue dispatching under station faults using a discrete-event queueing model.',
    '以 D2Q9 格子波茲曼法求解二維流場，觀察流道導流板與設備周圍的流速分布。':
      'Solve 2D airflow with the D2Q9 Lattice Boltzmann Method and visualize velocity fields around baffles and equipment.',
    '結合流場與被動溫度純量傳輸，觀察發熱機櫃周圍的對流冷卻與熱點擴散。':
      'Couple airflow with passive scalar heat transport to inspect convective cooling and hotspot diffusion around server racks.',
    '在相同初始條件下進行 600 步對照，比較左右送風配置、風口數與死角溫度。':
      'Run a 600-step A/B comparison under identical initial conditions to evaluate left vs. right HVAC supply and thermal dead zones.',
    '調整入口流速與運動黏度，即時觀察圓柱障礙物周圍的速度場與尾流渦街。':
      'Adjust inlet velocity and kinematic viscosity to observe velocity fields and Kármán vortex shedding behind a cylinder.',
    '透過本機攝影機手部關鍵點追蹤控制平面機械臂與夾爪，支援軌跡錄製與重播。':
      'Control a planar arm and gripper with local webcam MediaPipe hand tracking, with trajectory recording and replay.',
    '即時計算雷諾數並產出 OpenFOAM 矩形流道案例腳本，銜接真實工程 CFD 與 PhysicsNeMo。':
      'Compute Reynolds numbers live and generate OpenFOAM 2D channel scripts bridging to production CFD and PhysicsNeMo.',
    '在瀏覽器載入原廠 MuJoCo WASM 與 SO-101 原始 MJCF 模型，支援六軸致動器與手勢映射。':
      'Load official MuJoCo WASM and the original SO-101 MJCF model in-browser with 6-DOF actuators and hand gesture mapping.',
    '利用 WebGPU Compute Shader 加速 64×40×24 三維對流擴散計算與互動高度切片檢視。':
      'Accelerate 64×40×24 3D advection-diffusion on WebGPU Compute Shaders with interactive height-slice visualization.',
    '上傳照片擠出輪廓或匯入三維網格，投影至二維虛擬風洞並自動比較多角度尾流表現。':
      'Extrude a photo silhouette or import a 3D mesh, project it into a 2D wind tunnel, and compare wake flow across angles.',
    '預設抓草莓：六種易損物體 × 五種夾爪近似配置，探索柔體變形、接觸負荷熱圖、力回授與安全夾力搜尋。':
      'Grasp delicate strawberries and 5 other fragile items across 5 grippers — explore PBD deformation, stress heatmaps, force feedback, and safe-force search.',
    '六模式 VLA 教學沙盒：自然語言指令規劃、Action Chunk 視野、224×224 觀測與遠端 JSON 推論介面。':
      '6-mode VLA sandbox: natural language planning, action-chunk horizon, 224×224 RGB observation, and remote JSON inference adapter.',
    '載入 Pollen Robotics 原廠 MicroDuck 3D 網格與運動學結構：WASD 行走轉向、天線與頭部表情、支撐多邊形與「推一下」抗干擾恢復。':
      'Load official Pollen Robotics MicroDuck 3D meshes: WASD walking & turning, expressive antennas/head, support polygon, and push-recovery testing.',
    '載入 MuJoCo Menagerie 原廠 Unitree Go2 3D 網格：切換 Trot / Walk / Bound 步態、斜坡與階梯越障、側向推擠恢復與即時四足接觸相位圖。':
      'Load official MuJoCo Menagerie Unitree Go2 meshes: switch Trot/Walk/Bound gaits, climb ramps/stairs, test lateral push recovery, and inspect foot contact phases.',
    '左右雙臂對向協作工作台：自動編排 Pick → 空中交接 → Place 流程、3D 末端軌跡與即時雙臂安全間距（Clearance）監測。':
      'Dual opposing SO-101 workbench: automated Pick → Mid-Air Handover → Place orchestration, 3D end-effector trails, and live clearance monitoring.',
    '3D 彈性矽膠指尖壓觸四種表面紋理，即時合成 RGB 光度立體觸覺影像、滑動光流場與閉迴路自動補夾力防滑控制。':
      '3D elastomeric fingertip pressing four surface textures with live RGB photometric-stereo tactile images, slip optical flow, and closed-loop anti-slip control.',
    '6-DOF 四軸無人機串級 PID 飛行模擬：3D 陣風側風粒子干擾、動態馬達推力向量與自動穿過 6 座競速門框軌跡追蹤。':
      '6-DOF cascaded-PID quadrotor simulator with 3D crosswind gusts, dynamic motor thrust vectors, and autonomous 6-gate racing trajectory tracking.',
    '載入 MuJoCo Menagerie 原廠 Wonik Allegro Hand STL：MediaPipe 21 點即時手指重定向遙操作、自動三軸翻轉與 3D 庫侖摩擦錐視覺化。':
      'Official MuJoCo Menagerie Wonik Allegro Hand STL: MediaPipe 21-point finger retargeting teleop, 3-axis in-hand reorientation, and 3D Coulomb friction cones.',
    'DeepMind Gemini Robotics 風格展示廳：同一舞台切換 SO-101 / Unitree Go2 / Pollen MicroDuck，視覺化 3D 語意框、抓取 Affordance、軌跡點、安全護欄與可選即時 Gemini API。':
      'DeepMind Gemini Robotics-style showroom: switch SO-101, Unitree Go2, and Pollen MicroDuck on one stage with 3D semantic boxes, grasp affordances, trajectory points, safety guardrails, and optional live Gemini API.',
    'Stanford UMI 手持夾爪 3D 實體還原（黃色 TPU 指墊＋復位彈簧＋3 張 ArUco）：即時 115° 廣角腕部魚眼視角、光學夾寬量測、手勢遙操作與示範資料集匯出。':
      '3D replica of Stanford UMI handheld gripper (yellow TPU pads, return springs, 3 ArUco markers) with 115° wrist fisheye view, optical width measurement, hand teleop, and dataset export.',
    '免權重更新（Frozen Backbone）少樣本即時適應：將 1–3 組示範放進 Context Buffer，觀察原廠 SO-101 立即學會顏色反轉、高弧避障與堆疊新規則與 Cross-Attention 權重。':
      'Zero-gradient frozen-backbone few-shot adaptation: place 1–3 demos into the context buffer and watch SO-101 immediately adapt to color-swap, obstacle-arc, and stacking rules with live cross-attention weights.',
    '載入 MuJoCo Menagerie 原廠真實人形 3D 網格：單一舞台比較 Whole-Body MPC、Helix 雙系統 VLA（7Hz+200Hz）與端到端視覺神經網路控制架構。':
      'Official MuJoCo Menagerie humanoid 3D meshes: compare Whole-Body MPC, Helix dual-system VLA (7Hz+200Hz), and end-to-end vision neural control on one stage.',
    '載入 MuJoCo Menagerie 原廠真實 3D 網格：同場比較 Universal Robots UR10e、KUKA LBR iiwa 14、Franka FR3 與 ABB IRB 1200 的工作空間包絡球、6/7-DOF 與載重規格。':
      'Official MuJoCo Menagerie industrial meshes: compare UR10e, KUKA LBR iiwa 14, Franka FR3, and ABB IRB 1200 workspace envelopes, 6/7-DOF kinematics, and payload specs.',
    '互動體驗 NVIDIA 5 步驟前沿 AI 資產自動化：生成網格 → 尺度對齊 → CoACD 凸包碰撞分解 → PBR 與物理參數 → 落體驗證並一鍵匯出 OpenUSD 與 MuJoCo XML。':
      'Interactive NVIDIA 5-step frontier AI asset pipeline: mesh generation → scale alignment → CoACD convex decomposition → PBR & physics → drop validation with OpenUSD & MuJoCo XML export.',
    '搭載原廠 SO-101 3D STL 與 Front/Wrist 即時雙鏡頭：切換 3 種 LeIsaac 任務與 4 種策略（ACT / Diffusion / SmolVLA / GR00T N1.5），一鍵執行 10 回合基準評估與複製 lerobot-eval 指令。':
      'Official SO-101 3D STL with live Front/Wrist dual cameras: test 3 LeIsaac tasks and 4 policies (ACT / Diffusion / SmolVLA / GR00T N1.5), run 10-episode benchmarks, and copy lerobot-eval commands.',
    '同台對比兩大世界模型架構：開啟背景雜訊干擾比較 V-JEPA 2 潛在空間 CEM 能量收斂 vs 像素預測崩潰，並體驗 NVIDIA Cosmos 3 條平行宇宙未來預演與評分。':
      'Compare two world-model paradigms side-by-side: toggle background noise to pit V-JEPA 2 latent CEM planning against pixel prediction collapse, plus NVIDIA Cosmos 3-branch future rollouts.',
    '單一畫布同時運行 256 隻平行訓練小鴨：觀察從 Gen 1 集體亂摔演化到 Gen 200 齊步衝刺，並即時調爆獎勵權重親眼目擊集體躺平省電、彈簧腿狂跳等 Reward Hacking 名場面。':
      'Run 256 parallel RL ducks on one canvas: evolve from Gen 1 faceplants to Gen 200 synchronized sprinting, and crank reward weights to trigger classic Reward Hacking exploits live.',
    '四台原廠真實 3D 機器人同台霓虹派對！內建 Web Audio 合成節拍器與現場麥克風 FFT 音樂同步，跟隨 BPM 即時點頭、踏步、揮爪與 3D 頻譜柱共舞——演講開場神物。':
      'Four official 3D robots on a neon concert stage! Built-in Web Audio synth beats and live mic FFT music sync drive head bobs, trotting, waving, and 3D spectrum bars — built for keynote openers.',
    '以 XLeRobot 頭部攝影機第一人稱視角操作兩支原廠 SO-101 機械臂！支援 MediaPipe 雙手同時追蹤，挑戰開冰箱拿飲料、拉抽屜、擦桌面污漬、澆花、摘水果與雙手桌面電子鼓。':
      'Operate dual official SO-101 arms from XLeRobot’s first-person head camera! Supports dual-hand MediaPipe tracking across 6 household tasks: fridge drink, drawer, table wipe, watering, fruit picking, and desktop drums.',

    // --- tech-info.js Panel ---
    'CAVEDU Playground 全螢幕開啟 ↗': 'Open Fullscreen in CAVEDU Playground ↗',
    '隨機測試案例與 AI 輔助 Prompt': 'Random Test Case & AI-Assisted Prompt',
    '抽取不同操作條件，照著案例在本頁手動調整並觀察結果；建議條件僅供探索練習，並非標準答案。':
      'Draw varied operating conditions to test manually on this page and observe outcomes; suggested settings are for exploration, not fixed answers.',
    '抽一個隨機案例': 'Draw Random Case',
    '套用到頁面': 'Apply to Page',
    '複製 AI 提示': 'Copy AI Prompt',
    '查看可複製提示內容': 'View Copyable Prompt',
    '提示已複製。': 'Prompt copied.',
    '瀏覽器未授權剪貼簿；可展開提示後手動複製。': 'Clipboard permission denied; expand the prompt to copy manually.',
    '關鍵技術・代表論文・重要技術來源': 'Key Technologies · Landmark Papers · Official Sources',
    '代表論文 · Key Papers': 'Key Papers',
    '重要技術來源 · Official Sources': 'Official Sources',
    '技術與模組套件': 'Tech Stack & Modules',
    'GitBook 講義互動內嵌（?embed=1）': 'Interactive GitBook Embed (?embed=1)',
    '一鍵嵌入到 CAVEDU GitBook 教材，自動隱藏頁首並保留完整 3D 模擬與控制台。':
      'One-click embed for CAVEDU GitBook lessons — hides the header while keeping the full 3D simulation and controls.',
    '📋 複製 GitBook 嵌入網址': '📋 Copy GitBook Embed URL',
    '</> 複製 iframe': '</> Copy iframe',
    'CAVEDU GitBook 講義庫 ↗': 'CAVEDU GitBook Library ↗',
    '✓ 已複製嵌入網址': '✓ Embed URL Copied',
    '✓ 已複製 iframe': '✓ iframe Copied',
    '請手動複製網址': 'Please copy URL manually',
    '本實驗為 CAVEDU Physical AI Playground 教育與技術展示用途，模擬結果僅供概念驗證與學習參考，不應直接作為正式工程設計、安全評估或商業決策依據。':
      'This lab is an educational and technical prototype by CAVEDU Physical AI Playground. Simulation outputs are for conceptual learning only and must not be used for production engineering, safety assessment, or commercial decisions.',
    'CAVEDU GitBook 講義': 'CAVEDU GitBook Docs',
    'CAVEDU 技術文章': 'CAVEDU Tech Articles',
    'Three.js 文件': 'Three.js Docs',
    'Web API 文件': 'Web API Docs',

    // --- vla-adapter.html ---
    'VLA 遠端推論介面說明 | CAVEDU': 'VLA Remote Inference Adapter Spec | CAVEDU',
    'VLA 遠端推論轉接器規格': 'VLA Remote Inference Adapter Specification',
    '1. Request JSON 格式': '1. Request JSON Format',
    '2. Response JSON 格式': '2. Response JSON Format',
    '每次 Action Chunk 消耗完畢時觸發一次推論請求。': 'Triggered once each time the current Action Chunk is exhausted.',
    '欄位說明': 'Field Reference',
    '欄位': 'Field',
    '型別': 'Type',
    '說明': 'Description',
    '末端執行器於 800×480 畫布座標系的位置。': 'End-effector position in the 800×480 canvas coordinate frame.',
    '下一步目標末端座標，會由平面雙連桿 IK 轉換成關節角度。': 'Next target end-effector coordinates, converted to joint angles via planar 2-link IK.',
    '前往 Remote 模式測試 ↗': 'Test in Remote Mode ↗',

    // --- Common Lab Controls, Cameras, Status & Buttons ---
    '攝影機視角': 'Camera View',
    '快速姿態預設': 'Quick Pose Presets',
    '等角': 'Isometric',
    '俯視': 'Top',
    '正面': 'Front',
    '側面': 'Side',
    '特寫': 'Close-up',
    '全景': 'Wide',
    '交接特寫': 'Handover',
    '第一人稱': 'First-Person',
    '左鍵旋轉 · 滾輪縮放 · 右鍵平移': 'Left-drag Orbit · Scroll Zoom · Right-drag Pan',
    '左鍵旋轉 · 滾輪縮放 · 右鍵平移 · 空白鍵播放/暫停': 'Left-drag Orbit · Scroll Zoom · Right-drag Pan · Space Play/Pause',
    '重置': 'Reset',
    '重置場景': 'Reset Scene',
    '重設場景': 'Reset Scene',
    '重置位置': 'Reset Position',
    '重置舞台': 'Reset Stage',
    '暫停／繼續': 'Pause / Resume',
    '等待手部進入畫面…': 'Waiting for hand in frame…',
    '載入中…': 'Loading…',
    '啟用攝影機': 'Enable Camera',
    '關閉攝影機': 'Disable Camera',
    '啟用手勢遙操作': 'Enable Hand Teleop',
    '啟用手勢': 'Enable Hand Gesture',
    '關閉手勢': 'Disable Hand Gesture',
    '開始錄製': 'Start Recording',
    '停止錄製': 'Stop Recording',
    '重播': 'Replay',
    '匯出 JSON': 'Export JSON',
    '匯出資料': 'Export Data',
    '匯出 STL': 'Export STL',
    '匯出流場 CSV': 'Export Flow CSV',
    '匯出場資料 CSV': 'Export Field CSV',
    '複製程式碼': 'Copy Code',
    '複製 JSON': 'Copy JSON',
    '執行任務': 'Run Task',
    '單步': 'Step',
    '單步推進': 'Single Step',
    '停止': 'Stop',
    '隨機配置': 'Randomize',
    '開始實驗': 'Start Lab',
    '放開夾爪': 'Release Gripper',
    '套用並開始': 'Apply & Start',
    '重置／套用': 'Reset / Apply',
    '啟動 GPU': 'Start GPU',
    '重置溫度場': 'Reset Thermal Field',
    '載入 SO-101': 'Load SO-101',
    '抬升／搬運': 'Lift / Carry',
    '放置': 'Place',
    '自動搜尋安全夾力': 'Auto-Search Safe Force',
    '比較全部夾爪': 'Compare All Grippers',
    '訓練 Q-learning 策略': 'Train Q-Learning Policy',
    '力回授': 'Force Feedback',
    '手動開合': 'Manual Open/Close',
    '自然語言指令': 'Natural Language Instruction',
    '自由度': 'DOF',
    '臂展': 'Reach',
    '負載': 'Payload',
    '自重': 'Weight',
    '物理合理性': 'Physical Plausibility',
    '碰撞風險': 'Collision Risk',
    '目標達成率': 'Goal Success Rate',
    '尚未放入示範軌跡': 'No demo trajectory loaded yet',
    'OBJ 實模': 'OBJ Mesh',
    '3D 模型來源：': '3D Model Sources:',
    '延伸學習': 'Further Reading',
    '延伸學習：': 'Further Reading:',
    '原地踏步': 'March in Place',
    'Mesh 比較': 'Mesh Compare',
    '自由落體': 'Free Fall',
    '斜面摩擦': 'Slope Friction',
    '夾爪抓取': 'Gripper Grasp',
    '錯誤 Collider': 'Bad Collider',
    '顯示 Collision Mesh': 'Show Collision Mesh',
    'CAVEDU 教學': 'CAVEDU Tutorial',
    'CAVEDU 文章搜尋': 'CAVEDU Article Search',
    'NVIDIA PhysicsNeMo 原廠文件': 'NVIDIA PhysicsNeMo Official Docs',
    '原廠模擬器（Apache 2.0）': 'Official Simulator (Apache 2.0)',
    '夾爪：張開': 'Gripper: Open',
    '夾爪：閉合': 'Gripper: Closed',
    '左右 X': 'Left / Right X',
    '高度 Y': 'Height Y',
    '前後 Z': 'Front / Back Z',
    '入口速度（格點單位）': 'Inlet Velocity (lattice)',
    '運動黏度（格點單位）': 'Kinematic Viscosity (lattice)',
    '送風溫度基準（°C）': 'Supply Temp (°C)',
    '熱源強度（無量綱）': 'Heat Source Intensity',
    '送風口數': 'Supply Vents',
    '送風側': 'Supply Side',
    '左側': 'Left',
    '右側': 'Right',
    '流速': 'Velocity',
    '溫度純量': 'Temperature',
    '推一下': 'Push Impulse',
    '側向推擠': 'Lateral Push',

    // --- Beat Party / XLeRobot / Gemini / Bimanual / DexHand ---
    '🎵 機器人節拍派對': '🎵 Robot Beat Party',
    '▶ 啟動節拍派對': '▶ Start Beat Party',
    '📺 演講全螢幕模式': '📺 Keynote Fullscreen Mode',
    '✕ 離開演講全螢幕（ESC）': '✕ Exit Fullscreen (ESC)',
    'DJ 節拍與編舞控制台': 'DJ Beat & Choreography Console',
    '自動運鏡': 'Auto Orbit',
    '視覺脈動': 'Visual Pulse',
    '內建合成器曲風 Groove': 'Built-in Synth Groove',
    '節拍速度 BPM': 'Tempo (BPM)',
    'Allegro Hand 舞台手勢': 'Allegro Hand Stage Gesture',
    '自動': 'Auto',
    '🎹 彈指': '🎹 Finger Tap',
    '鴨鴨': 'Duck',
    'DJ 手': 'DJ Hand',
    '🧊 冰箱拿飲料': '🧊 Grab Drink from Fridge',
    '🗄️ 拉開抽屜': '🗄️ Open Drawer',
    '🧽 擦拭桌面': '🧽 Wipe Table',
    '🪴 澆花': '🪴 Water Plant',
    '🍎 摘水果': '🍎 Pick Fruit',
    '🥁 桌面電子鼓': '🥁 Desktop Drums',
    '執行具身推理': 'Run Embodied Reasoning',
    '一鍵情境展示（免金鑰）': 'One-Click Scenarios (No Key Required)',
    'Reasoning Chain 推理鏈': 'Reasoning Chain',
    'Action Chunk 軌跡預覽': 'Action Chunk Trajectory Preview',
    '3D 語意框': '3D Semantic Boxes',
    '指向與抓取': 'Pointing & Grasp',
    'Action 軌跡': 'Action Trajectory',
    '2D 座標疊層': '2D Coordinate Overlay',
    '雙臂協作控制台': 'Bimanual Control Console',
    '自動協作': 'Auto Handover',
    '暫停協作': 'Pause Handover',
    '協作播放速度': 'Playback Speed',
    '顯示 3D 末端軌跡光帶': 'Show 3D End-Effector Trails',
    '手動覆寫雙臂姿態': 'Manual Dual-Arm Override',
    '雙臂末端淨空': 'Dual-Arm Clearance',
    '目前方塊歸屬': 'Current Cube Owner',
    '完成交接次數': 'Completed Handovers',
    '掌內操控控制台': 'In-Hand Manipulation Console',
    '自動翻轉': 'Auto Reorient',
    '穩定捏持 (Grasp)': 'Stable Grasp',
    '指尖轉動 (Spin)': 'Fingertip Spin',
    '手動關節': 'Manual Joints',
    '單次 90° 翻轉': 'Single 90° Flip',
    '摩擦錐：開': 'Friction Cones: ON',
    '摩擦錐：關': 'Friction Cones: OFF',
    '安全接觸': 'Safe Contact',
    '臨界滑動': 'Critical Slip',
    '打滑 SLIP': 'SLIP',
    '拇指': 'Thumb',
    '食指': 'Index',
    '中指': 'Middle',
    '無名指': 'Ring',
    '小指': 'Pinky',

    // --- CAVEDU_REFS & NVIDIA_REFS ---
    'SimReady Central 倉儲場景教學': 'SimReady Central Warehouse Tutorial',
    '碰撞與摩擦力設定教學': 'Collision & Friction Authoring Guide',
    'CAVEDU Interactive Lab #01 文章': 'CAVEDU Interactive Lab #01 Article',
    'CAD／URDF 到 Isaac Sim': 'CAD / URDF to Isaac Sim',
    'Jetson AMR × ROS 2 建圖與導航': 'Jetson AMR × ROS 2 Mapping & Navigation',
    'SO-101 虛實整合課程': 'SO-101 Sim-to-Real Course',
    'NVIDIA Isaac 機器人實作坊': 'NVIDIA Isaac Robotics Workshop',
    'CAD／URDF 與物理設定': 'CAD / URDF & Physics Setup',
    'Isaac Sim 物理設定': 'Isaac Sim Physics Authoring',
    'SO-101 Sim-to-Real 實作': 'SO-101 Sim-to-Real Guide',
    'SimReady 倉儲場景': 'SimReady Warehouse Scene',
    'PhysicsNeMo 相關文章搜尋': 'PhysicsNeMo Articles',
    '相關技術文章搜尋': 'Related Tech Articles',
    'CFD 相關文章搜尋': 'CFD Articles',
    '機器人相關教學': 'Robotics Tutorials',
    'VLA 與機器人學習文章搜尋': 'VLA & Robot Learning Articles',
    '雙足與人形機器人教學': 'Bipedal & Humanoid Tutorials',
    '四足機器人與強化學習': 'Quadruped & RL Tutorials',
    'SO-101 雙臂與模仿學習': 'SO-101 Bimanual & Imitation Learning',
    '機器人感知與感測器教學': 'Robot Perception & Sensor Tutorials',
    '無人機與飛行控制教學': 'Drone & Flight Control Tutorials',
    '靈巧手與抓取控制教學': 'Dexterous Hand & Grasp Tutorials',
    'Gemini 與 Physical AI 教學': 'Gemini & Physical AI Tutorials',
    'UMI 與模仿學習資料蒐集': 'UMI & Imitation Data Collection',
    'Foundation Policy 與模仿學習': 'Foundation Policy & Imitation Learning',
    '人形機器人與具身 AI 教學': 'Humanoid & Embodied AI Tutorials',
    '工業機械手臂與 URDF 教學': 'Industrial Arms & URDF Tutorials',
    'GPT-6 Astra × NVIDIA SimReady 實作教學': 'GPT-6 Astra × NVIDIA SimReady Tutorial',
    'SO-101 虛實整合與 LeRobot 教學': 'SO-101 Sim2Real & LeRobot Tutorial',
    'World Models 與 Physical AI 教學': 'World Models & Physical AI Tutorials',
    'Isaac Lab 平行強化學習教學': 'Isaac Lab Parallel RL Tutorials',
    'CAVEDU 機器人互動展演教學': 'CAVEDU Interactive Robot Showcase',
    'SO-101 雙臂與居家機器人教學': 'SO-101 Bimanual & Home Robotics',
    'Isaac Sim 原廠文件': 'Isaac Sim Official Docs',
    '機器人剛體與碰撞設定': 'Robot Rigid-Body & Collision Setup',
    '機械手臂 URDF 至抓取搬運': 'Manipulator URDF to Pick-and-Place',
    'Isaac ROS Nvblox 建圖': 'Isaac ROS Nvblox Mapping',
    'Isaac ROS 套件與導航': 'Isaac ROS Packages & Navigation',
    'Isaac Lab 強化學習': 'Isaac Lab Reinforcement Learning',
    'Isaac Sim Replicator 合成資料': 'Isaac Sim Replicator Synthetic Data',
    'NVIDIA 自駕模擬': 'NVIDIA DRIVE Simulation',
    '人形機器人 USD 設定': 'Humanoid USD Authoring',
    'Isaac Lab 機器人學習框架（延伸）': 'Isaac Lab Framework (Extended)',
    'Isaac Lab Sim2Real 訓練': 'Isaac Lab Sim2Real Training',
    'Isaac Sim 場景式合成資料': 'Isaac Sim Scene-Based SDG',
    'PhysicsNeMo 原廠文件': 'PhysicsNeMo Official Docs',
    'Isaac Lab 原廠文件': 'Isaac Lab Official Docs',
    'Isaac Lab 延伸學習': 'Isaac Lab Further Reading',
    'Isaac Lab 雙足步態訓練': 'Isaac Lab Bipedal Locomotion',
    'Isaac Lab 四足強化學習': 'Isaac Lab Quadruped RL',
    'Isaac Lab 雙臂操作任務': 'Isaac Lab Bimanual Tasks',
    'Isaac Sim 觸覺與感測器': 'Isaac Sim Tactile & Sensors',
    'Isaac Lab 飛行控制範例': 'Isaac Lab Flight Control',
    'Isaac Lab 靈巧手操作': 'Isaac Lab Dexterous Manipulation'
  };

  // ---------------------------------------------------------------------------
  // 2. REGEX_RULES: Dynamic telemetry, counts, and templated strings.
  // ---------------------------------------------------------------------------
  const REGEX_RULES = [
    [/^顯示\s*(\d+)\s*\/\s*(\d+)\s*個互動實驗(?:\s*·\s*已體驗\s*(\d+)\s*個)?$/, (_, a, b, v) =>
      `Showing ${a} / ${b} interactive labs${v ? ` · ${v} visited` : ''}`],
    [/^檢視\s*(\d+)\s*個實驗\s*→$/, 'View $1 labs →'],
    [/^今日精選\s*#(\d+)\s*·\s*(.+)$/, (_, n, cat) => `Daily Pick #${n} · ${translateCore(cat)}`],
    [/^找不到符合「(.*?)」的實驗，請嘗試其他關鍵字或切換分類。$/, 'No labs found matching "$1". Try another keyword or switch category.'],
    [/^以「(.*?)」篩選$/, 'Filter by "$1"'],
    [/^CAVEDU：(.+)$/, (_, rest) => `CAVEDU: ${translateCore(rest)}`],
    [/^NVIDIA：(.+)$/, (_, rest) => `NVIDIA: ${translateCore(rest)}`],
    [/^NEW\s*·\s*(.+)$/, (_, rest) => `NEW · ${translateCore(rest)}`],
    [/^WELCOME\s*·\s*(.+)$/, (_, rest) => `WELCOME · ${translateCore(rest)}`],
    [/^(.+?)\s*\|\s*CAVEDU$/, (_, rest) => `${translateCore(rest)} | CAVEDU`],
    [/MuJoCo WASM 已載入：(\d+)\s*個本體，(\d+)\s*個致動器/g, 'MuJoCo WASM loaded: $1 bodies, $2 actuators'],
    [/載入\s*(\d+)\s*\/\s*(\d+)/g, 'Loading $1/$2'],
    [/安全裕度\s*(\d+%)/g, 'Slip Margin $1'],
    [/(\+?[XYZ])\s*·\s*(\d+)\s*次/g, '$1 · $2 flips'],
    [/（有\s*(\d+)\s*個控制項尚未載入，未能套用）/g, ' ($1 controls not yet loaded)'],
    [/案例：(.+?)｜變因調整：(.+?)｜對照觀察：(.+?)。請在頁面手動設定基準與變化後條件，記錄數據差異、可能原因，以及此教育用模型的限制。/,
      (_, t, a, b) => `Case: ${translateCore(t)} | Variable: ${translateCore(a)} | Control: ${translateCore(b)}. Adjust baseline and test settings on this page, record the differences, and note model limitations.`],
    [/(\d+)\s*隻小鴨/g, '$1 Ducks'],
    [/(\d+)\s*個互動實驗/g, '$1 interactive labs'],
    [/(\d+)\s*個實驗/g, '$1 labs'],
    [/(\d+)\s*回合/g, '$1 episodes'],
    [/(\d+)\s*步驟/g, '$1 steps'],
    [/(\d+)\s*步/g, '$1 steps'],
    [/(\d+)\s*台/g, '$1 units'],
    [/(\d+)\s*次/g, '$1×'],
    [/(\d+)\s*秒/g, '$1 s']
  ];

  // ---------------------------------------------------------------------------
  // 3. PHRASE_MAP: Phrase-level fallback for compound strings, dynamic HUDs,
  //    telemetry, sliders, and lab-specific instructions.
  //    Sorted longest-first at initialization for accurate matching.
  // ---------------------------------------------------------------------------
  const PHRASE_ENTRIES = [
    // Robotics & Physics core terms
    ['成功抬升／搬運', 'Lift / Carry Succeeded'],
    ['抬升／搬運', 'Lift / Carry'],
    ['Trot 對角小跑', 'Trot'],
    ['Walk 穩步行走', 'Walk'],
    ['Bound 彈跳奔跑', 'Bound'],
    ['對角小跑', 'Trot'],
    ['斜坡障礙', 'Ramp Obstacles'],
    ['階梯障礙', 'Stair Obstacles'],
    ['平坦地面', 'Flat Ground'],
    ['接觸負荷熱圖', 'Contact Stress Heatmap'],
    ['接觸負荷', 'Contact Load'],
    ['安全夾力', 'Safe Grasp Force'],
    ['夾力目標', 'Target Grasp Force'],
    ['摩擦係數', 'Friction Coeff'],
    ['庫倫摩擦錐', 'Coulomb Friction Cones'],
    ['摩擦錐', 'Friction Cones'],
    ['防滑裕度', 'Slip Margin'],
    ['滑動偵測', 'Slip Detection'],
    ['逆向運動學', 'Inverse Kinematics'],
    ['逆運動學', 'Inverse Kinematics'],
    ['強化學習', 'Reinforcement Learning'],
    ['模仿學習', 'Imitation Learning'],
    ['具身推理', 'Embodied Reasoning'],
    ['具身智慧', 'Embodied AI'],
    ['世界模型', 'World Models'],
    ['第一人稱', 'First-Person'],
    ['雙臂協作', 'Bimanual Collaboration'],
    ['空中交接', 'Mid-Air Handover'],
    ['安全淨空', 'Safety Clearance'],
    ['靈巧手', 'Dexterous Hand'],
    ['視觸覺', 'Visuotactile'],
    ['機械手臂', 'Robotic Arm'],
    ['機械臂', 'Robotic Arm'],
    ['四足機器人', 'Quadruped Robot'],
    ['雙足機器人', 'Bipedal Robot'],
    ['人形機器人', 'Humanoid Robot'],
    ['四軸無人機', 'Quadrotor Drone'],
    ['無人機', 'Drone'],
    ['機器人', 'Robot'],
    ['模擬時間', 'Sim Time'],
    ['模擬速度', 'Sim Speed'],
    ['播放速度', 'Playback Speed'],
    ['控制模式', 'Control Mode'],
    ['操控模式', 'Control Mode'],
    ['控制台', 'Console'],
    ['目標物體', 'Target Object'],
    ['夾爪配置', 'Gripper Config'],
    ['夾爪開合', 'Gripper Opening'],
    ['底座旋轉', 'Base Rotation'],
    ['肩部抬升', 'Shoulder Lift'],
    ['肘部彎曲', 'Elbow Flex'],
    ['腕部彎曲', 'Wrist Flex'],
    ['腕部旋轉', 'Wrist Roll'],
    ['夾爪', 'Gripper'],
    ['關節角度', 'Joint Angles'],
    ['關節', 'Joint'],
    ['末端座標', 'End-Effector Pos'],
    ['末端軌跡', 'End-Effector Trail'],
    ['末端', 'End-Effector'],
    ['步態頻率', 'Gait Freq'],
    ['步態', 'Gait'],
    ['地形', 'Terrain'],
    ['姿態', 'Pose'],
    ['速度', 'Speed'],
    ['高度', 'Height'],
    ['角度', 'Angle'],
    ['距離', 'Distance'],
    ['誤差', 'Error'],
    ['能量', 'Energy'],
    ['獎勵', 'Reward'],
    ['懲罰', 'Penalty'],
    ['權重', 'Weight'],
    ['變形', 'Deformation'],
    ['損傷', 'Damage'],
    ['步驟', 'Step'],
    ['回合', 'Episode'],
    ['世代', 'Gen'],
    ['成功率', 'Success Rate'],
    ['平均溫度', 'Avg Temp'],
    ['最高溫度', 'Max Temp'],
    ['溫度場', 'Thermal Field'],
    ['溫度', 'Temp'],
    ['流速', 'Velocity'],
    ['風速', 'Wind Speed'],
    ['側風', 'Crosswind'],
    ['入口速度', 'Inlet Velocity'],
    ['運動黏度', 'Kinematic Viscosity'],
    ['雷諾數', 'Reynolds Number'],
    ['熱源強度', 'Heat Source'],
    ['高度切片', 'Height Slice'],
    ['網格', 'Grid'],
    ['流場', 'Flow Field'],
    ['尾流', 'Wake'],
    ['攝影機', 'Camera'],
    ['視角', 'View'],
    ['手勢遙操作', 'Hand Teleop'],
    ['遙操作', 'Teleop'],
    ['手勢', 'Gesture'],
    ['滑鼠', 'Mouse'],
    ['觸控', 'Touch'],
    ['模型', 'Model'],
    ['資產', 'Asset'],
    ['場景', 'Scene'],
    ['工作空間', 'Workspace'],
    ['障礙物', 'Obstacle'],
    ['碰撞體', 'Collider'],
    ['碰撞', 'Collision'],
    ['路徑規劃', 'Path Planning'],
    ['軌跡', 'Trajectory'],
    ['語意框', 'Semantic Box'],
    ['策略', 'Policy'],
    ['示範', 'Demo'],
    ['資料集', 'Dataset'],
    ['評估', 'Eval'],
    ['基準', 'Benchmark'],
    ['實驗室', 'Lab'],
    ['展示廳', 'Showroom'],
    ['展示館', 'Arena'],
    ['工作室', 'Studio'],
    ['模擬器', 'Simulator'],
    ['模擬', 'Simulation'],
    ['實驗', 'Lab'],
    ['狀態', 'Status'],
    ['指標', 'Metrics'],
    ['參數', 'Parameters'],
    ['設定', 'Settings'],
    ['預設', 'Preset'],
    ['自訂', 'Custom'],
    ['手動', 'Manual'],
    ['自動', 'Auto'],
    ['開啟', 'Open'],
    ['關閉', 'Close'],
    ['啟動', 'Start'],
    ['執行中', 'Running'],
    ['執行', 'Run'],
    ['待機', 'Idle'],
    ['等待指令', 'Waiting for command'],
    ['已載入', 'Loaded'],
    ['載入中', 'Loading'],
    ['載入', 'Load'],
    ['完成', 'Done'],
    ['失敗', 'Failed'],
    ['成功', 'Success'],
    ['警告', 'Warning'],
    ['正常', 'Normal'],
    ['安全', 'Safe'],
    ['危險', 'Danger'],
    ['草莓', 'Strawberry'],
    ['氣球', 'Balloon'],
    ['海綿', 'Sponge'],
    ['豆腐', 'Tofu'],
    ['雞蛋', 'Egg'],
    ['水袋', 'Water Bag'],
    ['立方體', 'Cube'],
    ['方塊', 'Cube'],
    ['球體', 'Sphere'],
    ['圓柱體', 'Cylinder'],
    ['翼型', 'Airfoil'],
    ['左臂', 'Left Arm'],
    ['右臂', 'Right Arm'],
    ['雙臂', 'Dual-Arm'],
    ['左', 'Left'],
    ['右', 'Right'],
    ['開', 'ON'],
    ['關', 'OFF']
  ].sort((a, b) => b[0].length - a[0].length);

  function translateCore(core) {
    if (!core || !HAS_ZH.test(core)) return core;
    if (EXACT_MAP[core]) return EXACT_MAP[core];
    const norm = core.replace(/\s+/g, ' ').trim();
    if (EXACT_MAP[norm]) return EXACT_MAP[norm];

    let s = norm;
    let changed = false;

    for (const [re, rep] of REGEX_RULES) {
      if (re.test(s)) {
        const next = s.replace(re, rep);
        if (next !== s) {
          s = next;
          changed = true;
          if (!HAS_ZH.test(s)) return s;
        }
      }
    }

    if (HAS_ZH.test(s)) {
      for (const [zh, en] of PHRASE_ENTRIES) {
        if (s.includes(zh)) {
          s = s.split(zh).join(en + ' ');
          changed = true;
          if (!HAS_ZH.test(s)) break;
        }
      }
    }

    if (changed) {
      s = s
        .replace(/：/g, ': ')
        .replace(/、/g, ', ')
        .replace(/，/g, ', ')
        .replace(/。/g, '. ')
        .replace(/（/g, ' (')
        .replace(/）/g, ') ')
        .replace(/「/g, '"')
        .replace(/」/g, '"')
        .replace(/｜/g, ' | ')
        .replace(/／/g, ' / ')
        .replace(/\s+([,.:;!?)\]])/g, '$1')
        .replace(/([(\[])\s+/g, '$1')
        .replace(/\s{2,}/g, ' ')
        .trim();
    }
    return s;
  }

  function translateText(raw) {
    if (!raw || !HAS_ZH.test(raw)) return raw;
    const m = raw.match(/^(\s*)([\s\S]*?)(\s*)$/);
    if (!m || !m[2]) return raw;
    const out = translateCore(m[2]);
    return out === m[2] ? raw : m[1] + out + m[3];
  }

  // Node.js CommonJS export for automated verification
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { translateText, translateCore, EXACT_MAP, REGEX_RULES, PHRASE_ENTRIES };
  }
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.CAVEDU_I18N) return;

  // ---------------------------------------------------------------------------
  // 4. Language State & Persistence
  // ---------------------------------------------------------------------------
  function detectInitialLang() {
    try {
      const q = new URLSearchParams(location.search).get('lang');
      if (q === 'en' || q === 'zh') {
        try { localStorage.setItem(STORAGE_KEY, q); } catch {}
        return q;
      }
    } catch {}
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'en' || saved === 'zh') return saved;
    } catch {}
    return 'zh'; // Default zh keeps smoke tests 100% passing
  }

  let currentLang = detectInitialLang();
  const origText = new WeakMap();
  const lastWritten = new WeakMap();
  const origAttrs = new WeakMap();
  const lastWrittenAttrs = new WeakMap();
  let origDocTitle = document.title;
  let isApplying = false;

  const ATTRS = ['placeholder', 'title', 'aria-label'];

  function shouldIgnore(el) {
    if (!el || el.nodeType !== 1) return false;
    if (SKIP_TAGS.has(el.tagName)) return true;
    if (el.id === 'lang-toggle' || el.dataset?.i18nIgnore === '1') return true;
    return false;
  }

  function isInsideIgnored(node) {
    let cur = node.nodeType === 1 ? node : node.parentElement;
    while (cur && cur !== document.body && cur !== document.documentElement) {
      if (shouldIgnore(cur)) return true;
      cur = cur.parentElement;
    }
    return false;
  }

  function processTextNode(node, lang) {
    const val = node.nodeValue;
    if (!val) return;
    if (lang === 'en') {
      if (HAS_ZH.test(val) && val !== lastWritten.get(node)) {
        origText.set(node, val);
      }
      const src = origText.get(node);
      if (!src) return;
      const tr = translateText(src);
      if (tr !== val) {
        node.nodeValue = tr;
      }
      lastWritten.set(node, tr);
    } else {
      const src = origText.get(node);
      if (src !== undefined && val === lastWritten.get(node) && val !== src) {
        node.nodeValue = src;
        lastWritten.delete(node);
      }
    }
  }

  function processElementAttrs(el, lang) {
    if (shouldIgnore(el)) return;
    for (const attr of ATTRS) {
      if (!el.hasAttribute(attr)) continue;
      const val = el.getAttribute(attr);
      if (!val) continue;
      let saved = origAttrs.get(el);
      let written = lastWrittenAttrs.get(el);
      if (lang === 'en') {
        if (HAS_ZH.test(val) && (!written || written[attr] !== val)) {
          if (!saved) { saved = {}; origAttrs.set(el, saved); }
          saved[attr] = val;
        }
        const src = saved && saved[attr];
        if (!src) continue;
        const tr = translateText(src);
        if (tr !== val) el.setAttribute(attr, tr);
        if (!written) { written = {}; lastWrittenAttrs.set(el, written); }
        written[attr] = tr;
      } else if (saved && saved[attr] !== undefined) {
        if (!written || written[attr] === val) {
          if (val !== saved[attr]) el.setAttribute(attr, saved[attr]);
          if (written) delete written[attr];
        }
      }
    }
  }

  function walkSubtree(root, lang) {
    if (!root) return;
    if (root.nodeType === 3) {
      if (!isInsideIgnored(root)) processTextNode(root, lang);
      return;
    }
    if (root.nodeType !== 1 || shouldIgnore(root)) return;
    processElementAttrs(root, lang);

    const walker = document.createTreeWalker(
      root,
      NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
      {
        acceptNode(n) {
          if (n.nodeType === 1 && shouldIgnore(n)) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        }
      }
    );
    let cur;
    while ((cur = walker.nextNode())) {
      if (cur.nodeType === 3) processTextNode(cur, lang);
      else if (cur.nodeType === 1) processElementAttrs(cur, lang);
    }
  }

  function applyTitle(lang) {
    if (lang === 'en') {
      if (HAS_ZH.test(document.title)) origDocTitle = document.title;
      const tr = translateText(origDocTitle);
      if (tr !== document.title) document.title = tr;
    } else if (origDocTitle && document.title !== origDocTitle) {
      document.title = origDocTitle;
    }
  }

  // ---------------------------------------------------------------------------
  // 5. Throttled MutationObserver (only active while lang === 'en')
  // ---------------------------------------------------------------------------
  const pendingNodes = new Set();
  let flushTimer = 0;

  function flushPending() {
    flushTimer = 0;
    if (currentLang !== 'en' || !pendingNodes.size) {
      pendingNodes.clear();
      return;
    }
    isApplying = true;
    try {
      for (const n of pendingNodes) {
        if (n.isConnected) walkSubtree(n, 'en');
      }
    } finally {
      pendingNodes.clear();
      isApplying = false;
    }
  }

  const observer = typeof MutationObserver !== 'undefined'
    ? new MutationObserver(mutations => {
        if (isApplying || currentLang !== 'en') return;
        for (const m of mutations) {
          if (m.type === 'characterData' && m.target) {
            pendingNodes.add(m.target);
          } else if (m.type === 'attributes' && m.target) {
            pendingNodes.add(m.target);
          } else if (m.type === 'childList') {
            for (const n of m.addedNodes) pendingNodes.add(n);
          }
        }
        if (pendingNodes.size && !flushTimer) {
          flushTimer = setTimeout(flushPending, 40);
        }
      })
    : null;

  function syncObserver() {
    if (!observer || !document.body) return;
    observer.disconnect();
    if (currentLang === 'en') {
      observer.observe(document.body, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ATTRS
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 6. Toggle Pill UI (#lang-toggle)
  // ---------------------------------------------------------------------------
  function injectStyles() {
    if (document.getElementById('cavedu-i18n-css')) return;
    const style = document.createElement('style');
    style.id = 'cavedu-i18n-css';
    style.textContent =
      '#lang-toggle{' +
        'display:inline-flex;align-items:center;gap:5px;' +
        'padding:5px 11px;border-radius:999px;cursor:pointer;' +
        'font-family:"JetBrains Mono","Noto Sans TC",system-ui,sans-serif;' +
        'font-size:12px;font-weight:600;letter-spacing:.03em;line-height:1.2;' +
        'color:#eef4f8;background:rgba(14,22,32,.88);' +
        'border:1px solid rgba(169,236,112,.42);' +
        'box-shadow:0 2px 10px rgba(0,0,0,.28);' +
        'transition:border-color .16s ease,background .16s ease,color .16s ease,transform .12s ease;' +
        'white-space:nowrap;flex-shrink:0;' +
      '}' +
      '#lang-toggle:hover{' +
        'border-color:#a9ec70;background:rgba(169,236,112,.16);color:#a9ec70;' +
      '}' +
      '#lang-toggle:active{transform:scale(.97);}' +
      '#lang-toggle.is-floating{' +
        'position:fixed;top:12px;right:14px;z-index:9999;' +
        'backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);' +
      '}';
    document.head.append(style);
  }

  function updateToggleButton() {
    const btn = document.getElementById('lang-toggle');
    if (!btn) return;
    if (currentLang === 'en') {
      btn.textContent = '🌐 繁中';
      btn.title = '切換為繁體中文';
      btn.setAttribute('aria-label', '切換為繁體中文');
    } else {
      btn.textContent = '🌐 EN';
      btn.title = 'Switch to English';
      btn.setAttribute('aria-label', 'Switch to English');
    }
  }

  function mountToggleButton() {
    // Disabled until full bilingual translation coverage is complete (avoid half-baked EN toggle)
    const oldBtn = document.getElementById('lang-toggle');
    if (oldBtn) oldBtn.remove();
    return;
    let btn = document.getElementById('lang-toggle');
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'lang-toggle';
      btn.type = 'button';
      btn.dataset.i18nIgnore = '1';
      btn.addEventListener('click', () => toggle());
    }
    const isEmbed = new URLSearchParams(location.search).get('embed') === '1';
    const target = !isEmbed
      ? (document.querySelector('header .header-right') ||
         document.querySelector('header nav') ||
         document.querySelector('header'))
      : null;

    if (target) {
      btn.classList.remove('is-floating');
      if (btn.parentElement !== target) target.append(btn);
    } else if (document.body) {
      btn.classList.add('is-floating');
      if (btn.parentElement !== document.body) document.body.append(btn);
    }
    updateToggleButton();
  }

  // ---------------------------------------------------------------------------
  // 7. Public API: getLang, setLang, toggle
  // ---------------------------------------------------------------------------
  function applyLang(lang) {
    currentLang = lang === 'en' ? 'en' : 'zh';
    document.documentElement.lang = currentLang === 'en' ? 'en' : 'zh-Hant';
    try { localStorage.setItem(STORAGE_KEY, currentLang); } catch {}

    isApplying = true;
    try {
      applyTitle(currentLang);
      if (document.body) walkSubtree(document.body, currentLang);
    } finally {
      isApplying = false;
    }

    updateToggleButton();
    syncObserver();
  }

  function getLang() {
    return currentLang;
  }

  function setLang(lang) {
    applyLang(lang);
  }

  function toggle() {
    applyLang(currentLang === 'en' ? 'zh' : 'en');
  }

  window.CAVEDU_I18N = { getLang, setLang, toggle, translateText };

  // ---------------------------------------------------------------------------
  // 8. Boot
  // ---------------------------------------------------------------------------
  function init() {
    mountToggleButton();
    document.documentElement.lang = currentLang === 'en' ? 'en' : 'zh-Hant';
    if (currentLang === 'en') {
      applyLang('en');
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
