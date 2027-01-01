const LABS = [
  {
    id: 'world',
    name: '文字生成模擬世界',
    category: '生成式模擬',
    group: 'systems',
    tags: ['A*', 'Canvas 2D', 'USD Export'],
    desc: '輸入中英文描述建立智慧倉庫，即時觀察多台自主移動機器人導航、LiDAR 掃描與動態避障。',
    href: 'worldforge/index.html?mode=world'
  },
  {
    id: 'asset',
    name: 'SimReady 資產工作室',
    category: '資產與物理',
    group: 'systems',
    tags: ['Three.js', 'Rapier WASM', 'GLB/STL'],
    desc: '進入 WorldForge 剛體資產分頁，匯入模型並測試質量、摩擦係數與碰撞體物理。',
    href: 'worldforge/index.html?mode=asset'
  },
  {
    id: 'lab01',
    name: 'Interactive Lab #01：Physics & Collision',
    category: '物理與碰撞',
    group: 'robotics',
    tags: ['Three.js', 'Rapier WASM', 'Collision'],
    desc: '五種情境動手理解機器人物理與碰撞：Mesh 比較、自由落體、斜面摩擦、夾爪抓取、錯誤 Collider。方塊開 CCD、120 Hz 子步，低摩擦也不穿模。',
    href: 'lab01.html',
    badge: 'Interactive Lab #01'
  },
  {
    id: 'arm',
    name: '機械手臂操作實驗',
    category: '運動學',
    group: 'robotics',
    tags: ['2-Link IK', 'Canvas 2D'],
    desc: '點選工作空間內任意目標，即時求解平面雙連桿逆向運動學與肘部構型切換。'
  },
  {
    id: 'slam',
    name: 'SLAM 建圖探索',
    category: '感知',
    group: 'perception',
    tags: ['LiDAR Point Cloud', 'Occupancy Grid', 'Raycasting', 'A* Path Planning'],
    desc: '模擬 LiDAR 多束多線射線打牆產生回波，累積成點雲地圖（可調束數／線數／噪聲／最大距離，依距離或高度著色），也可切換佔據網格與 nvblox ESDF；點選目的地先用 A* 規劃繞牆路徑再移動。'
  },
  {
    id: 'fleet',
    name: '群體智慧',
    category: '多代理系統',
    group: 'systems',
    tags: ['Multi-Agent', 'Local Avoidance'],
    desc: '探索多台機器人在共享空間中的目標追蹤、局部避讓半徑與壅塞現象。'
  },
  {
    id: 'learn',
    name: '機器人學習競技場',
    category: '強化學習',
    group: 'perception',
    tags: ['Q-Learning', 'MDP'],
    desc: '在離散網格環境中訓練表格式 Q-learning 控制器，觀察探索率與策略收斂過程。'
  },
  {
    id: 'data',
    name: '合成資料工廠',
    category: '電腦視覺',
    group: 'perception',
    tags: ['Synthetic Data', 'PNG + JSON'],
    desc: '以隨機種子大量生成場景，一鍵匯出影像與標準二維邊界框（BBox）標註資料。'
  },
  {
    id: 'drive',
    name: '自主駕駛實驗',
    category: '控制',
    group: 'robotics',
    tags: ['Path Tracking', 'AEB'],
    desc: '模擬彎道車道追蹤、轉向增益調整與前方障礙物距離煞車控制。'
  },
  {
    id: 'human',
    name: 'Unitree G1 / H2 人形機器人平衡實驗',
    category: '平衡',
    group: 'robotics',
    tags: ['COM Projection', 'Statics'],
    desc: '調整軀幹傾角、膝關節與手臂姿態，觀察加權重心投影與足部支撐裕度。'
  },
  {
    id: 'drone',
    name: '無人機飛行實驗',
    category: 'PD 控制',
    group: 'robotics',
    tags: ['PD Control', 'Dynamics'],
    desc: '調整比例與微分增益，觀察垂直飛行器的目標高度追蹤、超越量與穩定時間。'
  },
  {
    id: 'gap',
    name: 'Sim2Real 挑戰',
    category: '穩健控制',
    group: 'robotics',
    tags: ['Domain Gap', 'Robustness'],
    desc: '對比同一組控制器在不同質量與空氣阻力擾動下的軌跡誤差與穩健性。'
  },
  {
    id: 'factory',
    name: 'AI 智慧工廠',
    category: '智慧製造',
    group: 'systems',
    tags: ['Vision Inspection', 'Robot Arm', 'Conveyor'],
    desc: '一條產線看懂智慧工廠：輸送帶入料、AI 相機檢測判 OK／NG、機械手臂抓走 NG、OK 入箱；調帶速與檢測門檻找產量與良率的平衡。'
  },
  {
    id: 'air',
    name: 'CFD 氣流模擬',
    category: '流體力學',
    group: 'fluid',
    tags: ['D2Q9 LBM', 'CPU Solver'],
    desc: '以 D2Q9 格子波茲曼法求解二維流場，觀察流道導流板與設備周圍的流速分布。',
    href: 'thermal.html?mode=air'
  },
  {
    id: 'thermal',
    name: '廠房熱流數位孿生原型',
    category: '熱傳',
    group: 'fluid',
    tags: ['Passive Scalar', 'D2Q9 LBM'],
    desc: '結合流場與被動溫度純量傳輸，觀察發熱機櫃周圍的對流冷卻與熱點擴散。',
    href: 'thermal.html?mode=thermal'
  },
  {
    id: 'hvac',
    name: '空調配置比較',
    category: '工程模擬',
    group: 'fluid',
    tags: ['HVAC', 'A/B Compare'],
    desc: '在相同初始條件下進行 600 步對照，比較左右送風配置、風口數與死角溫度。',
    href: 'thermal.html?mode=hvac'
  },
  {
    id: 'wind',
    name: '虛擬風洞',
    category: '流體力學',
    group: 'fluid',
    tags: ['Wake Flow', 'D2Q9 LBM'],
    desc: '調整入口流速與運動黏度，即時觀察圓柱障礙物周圍的速度場與尾流渦街。',
    href: 'thermal.html?mode=wind'
  },
  {
    id: 'hand',
    name: 'MediaPipe 手勢遙操作',
    category: '機器人控制',
    group: 'robotics',
    tags: ['MediaPipe', 'Teleop', 'JSON'],
    desc: '透過本機攝影機手部關鍵點追蹤控制平面機械臂與夾爪，支援軌跡錄製與重播。',
    href: 'hand.html',
    badge: 'MediaPipe'
  },
  {
    id: 'engineering',
    name: 'OpenFOAM 工程案例與 AI 工具鏈',
    category: '工程 CFD',
    group: 'fluid',
    tags: ['OpenFOAM', 'Reynolds', 'Python'],
    desc: '即時計算雷諾數並產出 OpenFOAM 矩形流道案例腳本，銜接真實工程 CFD 與 PhysicsNeMo。',
    href: 'engineering.html'
  },
  {
    id: 'so101',
    name: 'SO-101 MuJoCo 動力學',
    category: '機器人動力學',
    group: 'robotics',
    tags: ['MuJoCo WASM', 'MJCF', '6-DOF'],
    desc: '在瀏覽器載入原廠 MuJoCo WASM 與 SO-101 原始 MJCF 模型，支援六軸致動器與手勢映射。',
    href: 'so101.html',
    featured: true,
    badge: 'MuJoCo WASM'
  },
  {
    id: 'thermal3d',
    name: 'WebGPU 三維熱傳',
    category: '科學運算',
    group: 'fluid',
    tags: ['WebGPU', 'WGSL', '3D Grid'],
    desc: '利用 WebGPU Compute Shader 加速 64×40×24 三維對流擴散計算與互動高度切片檢視。',
    href: 'thermal3d.html',
    badge: 'WebGPU'
  },
  {
    id: 'photo',
    name: 'Photo-to-CFD 照片到虛擬風洞',
    category: '旗艦實驗',
    group: 'fluid',
    tags: ['Three.js', 'GLB/OBJ/STL', 'LBM'],
    desc: '上傳照片擠出輪廓或匯入三維網格，投影至二維虛擬風洞並自動比較多角度尾流表現。',
    href: 'photo-cfd.html',
    featured: true,
    badge: '旗艦實驗'
  },
  {
    id: 'softgrasp',
    name: 'Interactive Lab #02：Soft Body 草莓抓取',
    category: '柔體物理與控制',
    group: 'robotics',
    tags: ['PBD Soft Body', 'Three.js', 'Q-Learning'],
    desc: '預設抓草莓：六種易損物體 × 五種夾爪近似配置，探索柔體變形、接觸負荷熱圖、力回授與安全夾力搜尋。',
    href: 'soft-grasping.html',
    badge: 'Interactive Lab #02'
  },
  {
    id: 'vla',
    name: 'VLA 視覺語言動作實驗室',
    category: 'Vision-Language-Action',
    group: 'perception',
    tags: ['VLA', 'Action Chunk', 'RGB 224×224'],
    desc: '六模式 VLA 教學沙盒：自然語言指令規劃、Action Chunk 視野、224×224 觀測與遠端 JSON 推論介面。',
    href: 'vla.html',
    badge: 'VLA 6-Mode'
  },
  {
    id: 'microduck',
    name: 'Pollen MicroDuck 原廠 3D 雙足模擬器',
    category: '雙足步態與平衡',
    group: 'robotics',
    tags: ['Pollen GLB', 'Bipedal IK', 'CoM / ZMP'],
    desc: '載入 Pollen Robotics 原廠 MicroDuck 3D 網格與運動學結構：WASD 行走轉向、天線與頭部表情、支撐多邊形與「推一下」抗干擾恢復。',
    href: 'microduck.html',
    featured: true,
    badge: 'NEW · Pollen MicroDuck'
  },
  {
    id: 'quadruped',
    name: 'Unitree Go2 原廠 3D 步態與抗推擠實驗室',
    category: '四足運動控制',
    group: 'robotics',
    tags: ['Unitree Go2 OBJ', '12-DOF IK', 'Trot / Bound'],
    desc: '載入 MuJoCo Menagerie 原廠 Unitree Go2 3D 網格：切換 Trot / Walk / Bound 步態、斜坡與階梯越障、側向推擠恢復與即時四足接觸相位圖。',
    href: 'quadruped.html',
    featured: true,
    badge: 'NEW · Unitree Go2'
  },
  {
    id: 'bimanual',
    name: '雙臂協作（Bi-SO-101 / ALOHA）物體交接',
    category: '雙臂協作操控',
    group: 'robotics',
    tags: ['Dual 6-DOF', 'Handover', 'Three.js PBR'],
    desc: '左右雙臂對向協作工作台：自動編排 Pick → 空中交接 → Place 流程、3D 末端軌跡與即時雙臂安全間距（Clearance）監測。',
    href: 'bimanual.html',
    badge: 'NEW · 雙臂協作'
  },
  {
    id: 'tactile',
    name: 'GelSight 視觸覺感測與防滑落實驗室',
    category: '觸覺感知與控制',
    group: 'perception',
    tags: ['Photometric Stereo', 'Optical Flow', 'Anti-Slip'],
    desc: '3D 彈性矽膠指尖壓觸四種表面紋理，即時合成 RGB 光度立體觸覺影像、滑動光流場與閉迴路自動補夾力防滑控制。',
    href: 'tactile.html',
    badge: 'NEW · 視觸覺'
  },
  {
    id: 'quadrotor',
    name: '3D 四軸無人機風場抗干擾與穿環競速',
    category: '飛行控制',
    group: 'robotics',
    tags: ['6-DOF PID', 'Crosswind', 'Three.js PBR'],
    desc: '6-DOF 四軸無人機串級 PID 飛行模擬：3D 陣風側風粒子干擾、動態馬達推力向量與自動穿過 6 座競速門框軌跡追蹤。',
    href: 'quadrotor.html',
    badge: 'NEW · 3D 競速無人機'
  },
  {
    id: 'dexhand',
    name: 'Wonik Allegro 原廠 16-DOF 靈巧手＋手勢遙操作',
    category: '靈巧手操作',
    group: 'robotics',
    tags: ['Allegro STL', 'MediaPipe 21pt', 'Friction Cone'],
    desc: '載入 MuJoCo Menagerie 原廠 Wonik Allegro Hand STL：MediaPipe 21 點即時手指重定向遙操作、自動三軸翻轉與 3D 庫侖摩擦錐視覺化。',
    href: 'dexterous-hand.html',
    badge: 'NEW · Allegro Hand'
  },
  {
    id: 'gemini',
    name: 'Gemini Robotics 具身推理 3D 展示廳',
    category: 'Embodied AI Showroom',
    group: 'perception',
    tags: ['Cross-Embodiment', 'Embodied Reasoning', 'BYOK Gemini API'],
    desc: 'DeepMind Gemini Robotics 風格展示廳：同一舞台切換 SO-101 / Unitree Go2 / Pollen MicroDuck，視覺化 3D 語意框、抓取 Affordance、軌跡點、安全護欄與可選即時 Gemini API。',
    href: 'gemini-robotics.html',
    featured: true,
    badge: 'NEW · Gemini Robotics'
  },
  {
    id: 'umi',
    name: 'UMI 手持夾爪資料蒐集與遙操作實驗室',
    category: '模仿學習與遙操作',
    group: 'robotics',
    tags: ['UMI Gripper', 'ArUco Fisheye', 'MediaPipe 21pt'],
    desc: 'Stanford UMI 手持夾爪 3D 實體還原（黃色 TPU 指墊＋復位彈簧＋3 張 ArUco）：即時 115° 廣角腕部魚眼視角、光學夾寬量測、手勢遙操作與示範資料集匯出。',
    href: 'umi.html',
    badge: 'NEW · UMI Teleop'
  },
  {
    id: 'incontext',
    name: 'Skild S1 風格：In-Context Learning 少樣本適應',
    category: 'Foundation Policy',
    group: 'perception',
    tags: ['Skild S1', '0/1/3-Shot', 'Cross-Attention'],
    desc: '免權重更新（Frozen Backbone）少樣本即時適應：將 1–3 組示範放進 Context Buffer，觀察原廠 SO-101 立即學會顏色反轉、高弧避障與堆疊新規則與 Cross-Attention 權重。',
    href: 'in-context.html',
    badge: 'NEW · Skild S1 ICL'
  },
  {
    id: 'humanoid_arena',
    name: '世界級人形機器人展示館（Unitree G1 × Apollo × H1）',
    category: '人形機器人與 VLA',
    group: 'robotics',
    tags: ['Unitree G1', 'Apptronik Apollo', 'MPC / Helix / E2E'],
    desc: '載入 MuJoCo Menagerie 原廠真實人形 3D 網格：單一舞台比較 Whole-Body MPC、Helix 雙系統 VLA（7Hz+200Hz）與端到端視覺神經網路控制架構。',
    href: 'humanoid-arena.html',
    badge: 'NEW · 原廠人形展示館'
  },
  {
    id: 'industrial_arms',
    name: '工業與協作機械手臂 3D 工作室（UR10e / KUKA / FR3 / ABB）',
    category: '工業機械手臂',
    group: 'robotics',
    tags: ['UR10e OBJ', 'KUKA iiwa 14', 'Franka FR3'],
    desc: '載入 MuJoCo Menagerie 原廠真實 3D 網格：同場比較 Universal Robots UR10e、KUKA LBR iiwa 14、Franka FR3 與 ABB IRB 1200 的工作空間包絡球、6/7-DOF 與載重規格。',
    href: 'industrial-arms.html',
    badge: 'NEW · UR10e/KUKA/FR3/ABB'
  },
  {
    id: 'simready_pipeline',
    name: 'NVIDIA 5-Step SimReady 資產自動化管線',
    category: 'SimReady 資產管線',
    group: 'systems',
    tags: ['CoACD Collision', 'OpenUSD .usda', 'MJCF .xml'],
    desc: '互動體驗 NVIDIA 5 步驟前沿 AI 資產自動化：生成網格 → 尺度對齊 → CoACD 凸包碰撞分解 → PBR 與物理參數 → 落體驗證並一鍵匯出 OpenUSD 與 MuJoCo XML。',
    href: 'simready-pipeline.html',
    badge: 'NEW · 5-Step SimReady'
  },
  {
    id: 'leisaac',
    name: 'LeRobot EnvHub × NVIDIA LeIsaac 策略評估工作室',
    category: '雲端策略評估',
    group: 'perception',
    tags: ['LeRobot EnvHub', 'LeIsaac', 'ACT / SmolVLA / GR00T'],
    desc: '搭載原廠 SO-101 3D STL 與 Front/Wrist 即時雙鏡頭：切換 3 種 LeIsaac 任務與 4 種策略（ACT / Diffusion / SmolVLA / GR00T N1.5），一鍵執行 10 回合基準評估與複製 lerobot-eval 指令。',
    href: 'leisaac-hub.html',
    badge: 'NEW · LeIsaac EnvHub'
  },
  {
    id: 'world_models',
    name: 'World Models 工作室（Meta V-JEPA 2 × NVIDIA Cosmos）',
    category: '世界模型與規劃',
    group: 'perception',
    tags: ['V-JEPA 2', 'NVIDIA Cosmos', 'Latent CEM'],
    desc: '同台對比兩大世界模型架構：開啟背景雜訊干擾比較 V-JEPA 2 潛在空間 CEM 能量收斂 vs 像素預測崩潰，並體驗 NVIDIA Cosmos 3 條平行宇宙未來預演與評分。',
    href: 'world-models.html',
    badge: 'NEW · V-JEPA × Cosmos'
  },
  {
    id: 'parallel_rl',
    name: '256 隻小鴨 GPU 平行強化學習視覺牆（Reward Hacking）',
    category: '大規模平行強化學習',
    group: 'perception',
    tags: ['256 Envs', 'Isaac Lab / MJX', 'Reward Hacking'],
    desc: '單一畫布同時運行 256 隻平行訓練小鴨：觀察從 Gen 1 集體亂摔演化到 Gen 200 齊步衝刺，並即時調爆獎勵權重親眼目擊集體躺平省電、彈簧腿狂跳等 Reward Hacking 名場面。',
    href: 'parallel-rl.html',
    badge: 'NEW · 256 Parallel RL'
  },
  {
    id: 'beat_party',
    name: 'SO-101 × Go2 × MicroDuck × Allegro 機器人節拍派對',
    category: '跨形態互動展演',
    group: 'robotics',
    tags: ['4 Real Robots', 'Web Audio Synth', 'Mic FFT Sync'],
    desc: '四台原廠真實 3D 機器人同台霓虹派對！內建 Web Audio 合成節拍器與現場麥克風 FFT 音樂同步，跟隨 BPM 即時點頭、踏步、揮爪與 3D 頻譜柱共舞——演講開場神物。',
    href: 'beat-party.html',
    badge: 'WELCOME · 節拍派對'
  },
  {
    id: 'xlerobot',
    name: 'XLeRobot 第一人稱雙手 SO-101 居家互動實驗室',
    category: '第一人稱雙臂遙操作',
    group: 'robotics',
    tags: ['XLeRobot POV', 'MediaPipe 2-Hands', '6 Household Tasks'],
    desc: '以 XLeRobot 頭部攝影機第一人稱視角操作兩支原廠 SO-101 機械臂！支援 MediaPipe 雙手同時追蹤，挑戰開冰箱拿飲料、拉抽屜、擦桌面污漬、澆花、摘水果與雙手桌面電子鼓。',
    href: 'xlerobot.html',
    badge: 'NEW · XLeRobot POV'
  },
  {
    id: 'mug_haptics',
    name: '3D 馬克杯擬真力回饋與雙手追蹤工作室',
    category: '視聽力回饋與手勢互動',
    group: 'robotics',
    tags: ['Pseudo-Haptics', 'MediaPipe 2-Hands', 'GLB / USDZ / Photo'],
    desc: '用 Webcam 雙手隔空抓取旋轉 3D 馬克杯！體驗彈簧阻尼重量感、撞擊微震動、接觸壓力光圈與 Web Audio 陶瓷撞擊音效，並支援照片貼圖與 GLB/USDZ 匯入。',
    href: 'mug-haptics.html',
    badge: 'NEW · Pseudo-Haptics'
  },
  {
    id: 'perception_grasp',
    name: 'NanoOWL × NanoSAM：視覺感知到物理抓取實驗室',
    category: '感知與抓取閉環',
    group: 'perception',
    tags: ['Jetson AI Lab', 'NanoOWL', 'NanoSAM'],
    desc: '比較圖像分類、NanoOWL 開放詞彙偵測（BBox）與 NanoSAM 實例分割遮罩（Mask）如何決定機械手臂的夾取質心、主軸旋轉角與安全避障膨脹。',
    href: 'perception-grasp.html',
    badge: 'NEW · Jetson AI Lab'
  },
  {
    id: 'live_vlm',
    name: 'Live VLM WebUI：邊緣攝影機串流安全觸發',
    category: '邊緣視覺問答',
    group: 'perception',
    tags: ['Jetson AI Lab', 'Live VLM', 'Ollama / Webcam'],
    desc: '模擬邊緣攝影機非同步串流視覺問答（可直連本機 Ollama / Jetson），當偵測到手部闖入工作區時即時觸發機械臂 E-STOP 急停。',
    href: 'live-vlm.html',
    badge: 'NEW · Live VLM'
  },
  {
    id: 'vss_agent',
    name: 'Video Search & Summarization (VSS)：事件檢索',
    category: '影片語意檢索',
    group: 'perception',
    tags: ['Jetson AI Lab', 'VSS', 'Cosmos Reason'],
    desc: '對比傳統單幀 CV 誤報與 VLM 上下文事件驗證，並用自然語言從機器人時間軸中精準搜出滑落或光影假警報片段。',
    href: 'vss-agent.html',
    badge: 'NEW · VSS Agent'
  },
  {
    id: 'jetson_edge_loop',
    name: 'LeRobot / π0.5 邊緣算力延遲與控制迴路',
    category: '邊緣控制與延遲',
    group: 'robotics',
    tags: ['Jetson Orin', 'LeRobot', 'Control Latency'],
    desc: '調整推論延遲 (ms)、控制頻率 (Hz) 與 Action Chunk 長度，親眼驗證為何實體機器人需要高算力 Jetson Orin Super。',
    href: 'jetson-edge-loop.html',
    badge: 'NEW · Edge Loop'
  },
  {
    id: 'jetbot_race',
    name: 'JetBot × Duckietown 虛擬賽車與 AI FPS 對決',
    category: '視覺自走車與算力',
    group: 'robotics',
    tags: ['JetBot', 'Duckietown', 'FPS vs Speed'],
    desc: '在 Duckietown 黃線賽道比較 ResNet-18 (60 FPS)、NanoOWL (24 FPS) 與 VLM 7B (4 FPS) 的推論幀率對極速與撞牆率的真實影響！支援 WASD 手動飆車。',
    href: 'jetbot-race.html',
    badge: 'NEW · JetBot Race'
  },
  {
    id: 'sensor_fusion',
    name: '多感測器融合實驗室 (Camera × LiDAR × IMU)',
    category: '感測融合與抗退化',
    group: 'perception',
    tags: ['Sensor Fusion', 'LiDAR + IMU', 'Inverse Variance'],
    desc: '切換強光/黑夜遮蔽攝影機、起霧干擾 LiDAR 或路面打滑，親眼驗證逆變異數加權融合如何把多感測器誤差壓到最低。',
    href: 'sensor-fusion.html',
    badge: 'NEW · Sensor Fusion'
  },
  {
    id: 'groot_dual',
    name: 'NVIDIA GR00T N1：System 2 + System 1 雙系統視覺化',
    category: '雙系統具身大腦',
    group: 'perception',
    tags: ['GR00T N1', 'System 2 + 1', 'Fast Avoidance'],
    desc: '體驗人類與 GR00T N1 的快慢雙系統協作：拖曳目標或突然丟入障礙物，看 System 1 (120Hz) 如何在 System 2 (4Hz VLM) 還沒思考完前閃避！',
    href: 'groot-dual.html',
    badge: 'NEW · GR00T N1'
  },
  {
    id: 'gemini_live',
    name: 'Gemini Live API 即時語音＋視覺指揮官',
    category: '雙向語音視覺與插話急停',
    group: 'perception',
    tags: ['Gemini Live 1', 'WebRTC Barge-In', 'Voice + Webcam'],
    desc: '開啟麥克風與 Webcam 直接用口語即時指揮桌面機械臂搬運物體！支援 Live Interactions (v1beta) 與 mode="immediate" 隨時插話急停（Barge-in E-STOP）。',
    href: 'gemini-live-commander.html',
    badge: 'NEW · Gemini Live'
  },
  {
    id: 'genie4_world',
    name: 'Genie 4 互動世界模擬：單張照片生成可操控世界',
    category: '即時互動世界模型',
    group: 'systems',
    tags: ['models/genie-4', '16:9 24fps World', 'WASD + Steering'],
    desc: '上傳教室或桌面照片送出 world_setup，立即以鍵盤 WASD 走動探索 16:9 24fps 互動世界，並支援中途文字引導（Prompt Steering）改變天氣、燈光與障礙物。',
    href: 'genie4-world.html',
    badge: 'NEW · Genie 4'
  },
  {
    id: 'mujoco_workcell',
    name: 'MuJoCo 智慧工廠分揀工作站：UR5e × Robotiq 2F-85 物理驗收',
    category: 'MuJoCo 物理驗收與 Skill 對照',
    group: 'systems',
    tags: ['UR5e + 2F-85', 'P0/P1 Gates', 'MuJoCo Skill A/B'],
    desc: '以 UR5e + Robotiq 2F-85 三色工件分揀工作站為案例，即時檢驗 P0-01～P0-11 物理驗收門檻、A/B Skill 對照與負例防假通關（完整引用 coolbeevip/mujoco-skills 與 MuJoCo Menagerie）。',
    href: 'mujoco-workcell.html',
    badge: 'NEW · MuJoCo 4.0'
  },
  {
    id: 'microduck_sim2real',
    name: 'Microduck｜從行走策略到 Sim-to-Real',
    category: '雙足步態策略與 Sim-to-Real',
    group: 'robotics',
    tags: ['Microduck', 'Sim-to-Real', 'MAE + CSV'],
    desc: '免 GPU 離線回放 20 Hz、8 秒合成步態資料，切換 baseline / untrained / robust 策略、地面摩擦與額外延遲，即時比較目標與實測速度曲線、MAE (1–8 s) 與 CSV 匯出／疊加。',
    href: 'labs/microduck/index.html',
    badge: 'NEW · Sim-to-Real'
  },
  {
    id: 'heuristic_learning',
    name: 'Heuristic Learning × Physical AI｜實證工廠實驗室',
    category: 'MuJoCo 實證配對與論文',
    group: 'systems',
    tags: ['arXiv:2612.48653', 'MuJoCo 4.0', '10-Seed A/B'],
    desc: '收錄真實 MuJoCo 4.0.0 UR5e 工作站 10-Seed 配對實測（20/20 Replay Verified，週期縮短 6.23%）、南京大學 Heuristic Learning 論文七大法則、負例驗證與 A/B/C 觀測等待消融沙盒。',
    href: 'labs/heuristic-learning/index.html',
    badge: 'NEW · 論文實證'
  },
  {
    id: 'robotics_timeline',
    name: '機器人發展重要編年史 (1954–2026) 互動時間軸',
    category: '機器人歷史與里程碑',
    group: 'robotics',
    tags: ['1999 LEGO RCX', 'ROS', 'Physical AI'],
    desc: '從 1954 Unimate、1999 LEGO Mindstorms RCX（CAVEDU 起點）到 2026 NVIDIA GR00T，一鍵跳轉對應的互動實驗室。',
    href: 'robotics-timeline.html',
    badge: 'TIMELINE · 1954–2026'
  },
  {
    id: 'gripper_prompt',
    name: '一句話改夾爪：Prompt 改參數檔實驗室',
    category: '夾爪調參與 Sim-to-Real',
    group: 'robotics',
    tags: ['Prompt-to-Parameter', 'URDF Diff', 'SO-101'],
    desc: '機械手臂夾不起蘋果？選一句 prompt（夾爪加長、指尖防滑、夾持力加大），看 AI 改了 URDF 參數檔哪一行，再重跑夾取驗證；也能自己拉滑桿試錯。概念模擬，非真 Isaac Sim。',
    href: 'gripper-prompt.html',
    badge: 'NEW · Prompt 改夾爪'
  }
];

const LAB_GROUPS = [
  { id: 'all', label: '全部實驗' },
  { id: 'robotics', label: '機器人與控制' },
  { id: 'fluid', label: '流體與熱傳 CFD' },
  { id: 'perception', label: '感知與學習' },
  { id: 'systems', label: '模擬與多代理' }
];

const CAVEDU_REFS = {
  world: ['SimReady Central 倉儲場景教學', 'https://blog.cavedu.com/2026/11/09/simready-central-isaac-sim-tutorial/'],
  asset: ['碰撞與摩擦力設定教學', 'https://blog.cavedu.com/2026/11/18/isaac-simready-physics-authoring/'],
  lab01: ['CAVEDU Interactive Lab #01 文章', 'https://blog.cavedu.com/2026/12/10/cavedu-interactive-lab-01-physics-collision/'],
  arm: ['CAD／URDF 到 Isaac Sim', 'https://blog.cavedu.com/2026/11/14/isaac-sim-cad-urdf-physics-pitfalls/'],
  slam: ['Jetson AMR × ROS 2 建圖與導航', 'https://blog.cavedu.com/2026/02/12/nvidia-jetson-amr-ros/'],
  fleet: ['Jetson AMR × ROS 2', 'https://blog.cavedu.com/2026/02/12/nvidia-jetson-amr-ros/'],
  learn: ['SO-101 虛實整合課程', 'https://blog.cavedu.com/2026/04/25/nvidia-so101-sim2real/'],
  data: ['NVIDIA Isaac 機器人實作坊', 'https://blog.cavedu.com/2025/12/22/nvidia-dli-isaac-robotics-workshop/'],
  drive: ['Jetson AMR × ROS 2', 'https://blog.cavedu.com/2026/02/12/nvidia-jetson-amr-ros/'],
  human: ['CAD／URDF 與物理設定', 'https://blog.cavedu.com/2026/11/14/isaac-sim-cad-urdf-physics-pitfalls/'],
  drone: ['Isaac Sim 物理設定', 'https://blog.cavedu.com/2026/11/18/isaac-simready-physics-authoring/'],
  gap: ['SO-101 Sim-to-Real 實作', 'https://blog.cavedu.com/2026/11/25/post-1795575330'],
  factory: ['SimReady 倉儲場景', 'https://blog.cavedu.com/2026/11/09/simready-central-isaac-sim-tutorial/'],
  air: ['PhysicsNeMo 相關文章搜尋', 'https://blog.cavedu.com/?s=PhysicsNeMo'],
  thermal: ['PhysicsNeMo 相關文章搜尋', 'https://blog.cavedu.com/?s=PhysicsNeMo'],
  hvac: ['PhysicsNeMo 相關文章搜尋', 'https://blog.cavedu.com/?s=PhysicsNeMo'],
  wind: ['PhysicsNeMo 相關文章搜尋', 'https://blog.cavedu.com/?s=PhysicsNeMo'],
  hand: ['相關技術文章搜尋', 'https://blog.cavedu.com/?s=SO-101'],
  engineering: ['相關技術文章搜尋', 'https://blog.cavedu.com/?s=PhysicsNeMo'],
  so101: ['相關技術文章搜尋', 'https://blog.cavedu.com/?s=SO-101'],
  thermal3d: ['相關技術文章搜尋', 'https://blog.cavedu.com/?s=WebGPU'],
  photo: ['CFD 相關文章搜尋', 'https://blog.cavedu.com/?s=CFD'],
  softgrasp: ['機器人相關教學', 'https://blog.cavedu.com/?s=robot'],
  vla: ['VLA 與機器人學習文章搜尋', 'https://blog.cavedu.com/?s=VLA'],
  microduck: ['雙足與人形機器人教學', 'https://blog.cavedu.com/?s=robot'],
  quadruped: ['四足機器人與強化學習', 'https://blog.cavedu.com/?s=Isaac+Lab'],
  bimanual: ['SO-101 雙臂與模仿學習', 'https://blog.cavedu.com/?s=SO-101'],
  tactile: ['機器人感知與感測器教學', 'https://blog.cavedu.com/?s=robot'],
  quadrotor: ['無人機與飛行控制教學', 'https://blog.cavedu.com/?s=drone'],
  dexhand: ['靈巧手與抓取控制教學', 'https://blog.cavedu.com/?s=Isaac+Lab'],
  gemini: ['Gemini 與 Physical AI 教學', 'https://blog.cavedu.com/?s=Gemini'],
  umi: ['UMI 與模仿學習資料蒐集', 'https://blog.cavedu.com/?s=SO-101'],
  incontext: ['Foundation Policy 與模仿學習', 'https://blog.cavedu.com/?s=VLA'],
  humanoid_arena: ['人形機器人與具身 AI 教學', 'https://blog.cavedu.com/?s=humanoid'],
  industrial_arms: ['工業機械手臂與 URDF 教學', 'https://blog.cavedu.com/2026/11/14/isaac-sim-cad-urdf-physics-pitfalls/'],
  simready_pipeline: ['GPT-6 Astra × NVIDIA SimReady 實作教學', 'https://blog.cavedu.com/2026/11/11/gpt-6-astra-nvidia-simready-tutorial/'],
  leisaac: ['SO-101 虛實整合與 LeRobot 教學', 'https://blog.cavedu.com/2026/04/25/nvidia-so101-sim2real/'],
  world_models: ['World Models 與 Physical AI 教學', 'https://blog.cavedu.com/?s=Cosmos'],
  parallel_rl: ['Isaac Lab 平行強化學習教學', 'https://blog.cavedu.com/?s=Isaac+Lab'],
  beat_party: ['CAVEDU 機器人互動展演教學', 'https://blog.cavedu.com/?s=robot'],
  xlerobot: ['SO-101 雙臂與居家機器人教學', 'https://blog.cavedu.com/?s=SO-101'],
  mug_haptics: ['MediaPipe 與 3D 互動控制教學', 'https://blog.cavedu.com/?s=MediaPipe'],
  perception_grasp: ['CAVEDU Jetson Orin 與 NanoSAM 教學', 'https://blog.cavedu.com/?s=NanoSAM'],
  live_vlm: ['CAVEDU Live VLM WebUI 與 Ollama 教學', 'https://blog.cavedu.com/?s=VLM'],
  vss_agent: ['CAVEDU Jetson 影像分析教學', 'https://blog.cavedu.com/category/jetson/'],
  jetson_edge_loop: ['CAVEDU Jetson Orin 邊緣 AI 教學', 'https://blog.cavedu.com/category/jetson/'],
  jetbot_race: ['CAVEDU JetBot 與 DonkeyCar 教學', 'https://blog.cavedu.com/?s=JetBot'],
  sensor_fusion: ['CAVEDU ROS 2 與 LiDAR 感測器教學', 'https://blog.cavedu.com/?s=LiDAR'],
  groot_dual: ['CAVEDU NVIDIA Isaac GR00T 專題', 'https://blog.cavedu.com/?s=GR00T'],
  gemini_live: ['CAVEDU Gemini 多模態與語音機器人教學', 'https://blog.cavedu.com/?s=Gemini'],
  genie4_world: ['CAVEDU 世界模型與 Physical AI 教學', 'https://blog.cavedu.com/?s=Gemini'],
  mujoco_workcell: ['CAVEDU 智慧工廠與 MuJoCo 物理模擬教學', 'https://blog.cavedu.com/?s=MuJoCo'],
  microduck_sim2real: ['CAVEDU MicroDuck 與雙足強化學習專題', 'https://blog.cavedu.com/?s=MicroDuck'],
  heuristic_learning: ['CAVEDU MuJoCo 與智慧工廠實證專題', 'https://blog.cavedu.com/?s=MuJoCo'],
  robotics_timeline: ['CAVEDU 機器人教育起點與里程碑', 'https://blog.cavedu.com/'],
  gripper_prompt: ['SO-101 虛實整合課程', 'https://blog.cavedu.com/2026/04/25/nvidia-so101-sim2real/']
};

const NVIDIA_REFS = {
  world: ['Isaac Sim 原廠文件', 'https://docs.isaacsim.omniverse.nvidia.com/latest/index.html'],
  asset: ['機器人剛體與碰撞設定', 'https://docs.isaacsim.omniverse.nvidia.com/6.0.1/robot_setup_tutorials/tutorial_intro_assemble_robot.html'],
  lab01: ['Isaac Sim 原廠文件', 'https://docs.isaacsim.omniverse.nvidia.com/latest/index.html'],
  arm: ['機械手臂 URDF 至抓取搬運', 'https://docs.isaacsim.omniverse.nvidia.com/latest/robot_setup_tutorials/tutorial_manipulator_workflow.html'],
  slam: ['Isaac ROS Nvblox 建圖', 'https://nvidia-isaac-ros.github.io/repositories_and_packages/isaac_ros_nvblox/index.html'],
  fleet: ['Isaac ROS 套件與導航', 'https://nvidia-isaac-ros.github.io/repositories_and_packages/'],
  learn: ['Isaac Lab 強化學習', 'https://isaac-sim.github.io/IsaacLab/main/source/concepts/reinforcement_learning.html'],
  data: ['Isaac Sim Replicator 合成資料', 'https://docs.isaacsim.omniverse.nvidia.com/latest/replicator_tutorials/index.html'],
  drive: ['NVIDIA 自駕模擬', 'https://developer.nvidia.com/drive/simulation/'],
  human: ['人形機器人 USD 設定', 'https://docs.isaacsim.omniverse.nvidia.com/latest/robot_setup_tutorials/tutorial_humanoid_workflow_prepare_usd.html'],
  drone: ['Isaac Lab 機器人學習框架（延伸）', 'https://isaac-sim.github.io/IsaacLab/main/'],
  gap: ['Isaac Lab Sim2Real 訓練', 'https://isaac-sim.github.io/IsaacLab/develop/source/policy_deployment/04_reach/reach_policy.html'],
  factory: ['Isaac Sim 場景式合成資料', 'https://docs.isaacsim.omniverse.nvidia.com/latest/replicator_tutorials/tutorial_replicator_scene_based_sdg.html'],
  air: ['PhysicsNeMo 原廠文件', 'https://docs.nvidia.com/physicsnemo/latest/'],
  thermal: ['PhysicsNeMo 原廠文件', 'https://docs.nvidia.com/physicsnemo/latest/'],
  hvac: ['PhysicsNeMo 原廠文件', 'https://docs.nvidia.com/physicsnemo/latest/'],
  wind: ['PhysicsNeMo 原廠文件', 'https://docs.nvidia.com/physicsnemo/latest/'],
  hand: ['Isaac Lab 原廠文件', 'https://isaac-sim.github.io/IsaacLab/main/'],
  engineering: ['PhysicsNeMo 原廠文件', 'https://docs.nvidia.com/physicsnemo/latest/'],
  so101: ['Isaac Lab 原廠文件', 'https://isaac-sim.github.io/IsaacLab/main/'],
  thermal3d: ['PhysicsNeMo 原廠文件', 'https://docs.nvidia.com/physicsnemo/latest/'],
  photo: ['PhysicsNeMo 原廠文件', 'https://docs.nvidia.com/physicsnemo/latest/'],
  softgrasp: ['Isaac Lab 延伸學習', 'https://isaac-sim.github.io/IsaacLab/main/'],
  vla: ['NVIDIA Isaac GR00T', 'https://github.com/NVIDIA/Isaac-GR00T'],
  microduck: ['Isaac Lab 雙足步態訓練', 'https://isaac-sim.github.io/IsaacLab/main/'],
  quadruped: ['Isaac Lab 四足強化學習', 'https://isaac-sim.github.io/IsaacLab/main/'],
  bimanual: ['Isaac Lab 雙臂操作任務', 'https://isaac-sim.github.io/IsaacLab/main/'],
  tactile: ['Isaac Sim 觸覺與感測器', 'https://docs.isaacsim.omniverse.nvidia.com/latest/index.html'],
  quadrotor: ['Isaac Lab 飛行控制範例', 'https://isaac-sim.github.io/IsaacLab/main/'],
  dexhand: ['Isaac Lab 靈巧手操作', 'https://isaac-sim.github.io/IsaacLab/main/'],
  gemini: ['Google DeepMind Gemini Robotics', 'https://deepmind.google/models/gemini-robotics/'],
  umi: ['UMI: Universal Manipulation Interface', 'https://umi-gripper.github.io/'],
  incontext: ['Skild AI S1 In-Context Learning', 'https://skild.ai/blogs/s1'],
  humanoid_arena: ['Figure AI / Tesla AI / Boston Dynamics', 'https://www.figure.ai/'],
  industrial_arms: ['Google DeepMind MuJoCo Menagerie', 'https://github.com/google-deepmind/mujoco_menagerie'],
  simready_pipeline: ['NVIDIA 5-Step SimReady Assets Blog', 'https://developer.nvidia.com/blog/5-steps-to-create-simready-assets-for-robotics-with-frontier-ai-models/'],
  leisaac: ['HuggingFace LeRobot EnvHub × LeIsaac', 'https://huggingface.co/docs/lerobot/en/envhub_leisaac'],
  world_models: ['NVIDIA Cosmos World Foundation Models', 'https://www.nvidia.com/en-us/ai/cosmos/'],
  parallel_rl: ['NVIDIA Isaac Lab Parallel RL', 'https://isaac-sim.github.io/IsaacLab/main/'],
  beat_party: ['Google DeepMind MuJoCo Menagerie', 'https://github.com/google-deepmind/mujoco_menagerie'],
  xlerobot: ['Vector-Wangel XLeRobot & MuJoCo-GS-Web', 'https://github.com/Vector-Wangel/XLeRobot'],
  mug_haptics: ['CAVEDU mug-pseudo-haptics-studio (Full-Stack)', 'https://github.com/cavedunissin/mug-pseudo-haptics-studio'],
  perception_grasp: ['NVIDIA Jetson AI Lab (NanoOWL / NanoSAM)', 'https://www.jetson-ai-lab.com/'],
  live_vlm: ['NVIDIA Jetson AI Lab — Live VLM WebUI', 'https://www.jetson-ai-lab.com/'],
  vss_agent: ['NVIDIA Jetson AI Lab — VSS Agent', 'https://www.jetson-ai-lab.com/'],
  jetson_edge_loop: ['NVIDIA Jetson AI Lab — LeRobot / OpenPi', 'https://www.jetson-ai-lab.com/'],
  jetbot_race: ['Duckietown & NVIDIA JetBot', 'https://duckietown.com/'],
  sensor_fusion: ['Isaac ROS Sensor Fusion / Nvblox', 'https://nvidia-isaac-ros.github.io/'],
  groot_dual: ['NVIDIA Project GR00T N1', 'https://github.com/NVIDIA/Isaac-GR00T'],
  gemini_live: ['Google AI Studio — Gemini Live API', 'https://aistudio.google.com/docs/interactions-overview'],
  genie4_world: ['Google AI Studio — Genie 4 Interactive Worlds', 'https://aistudio.google.com/docs/genie'],
  mujoco_workcell: ['coolbeevip/mujoco-skills × MuJoCo Menagerie (UR5e + 2F-85)', 'https://github.com/coolbeevip/mujoco-skills'],
  microduck_sim2real: ['Pollen Robotics Microduck × Isaac Lab (train-a-microduck)', 'https://isaac-sim.github.io/IsaacLab/v3.1.0/source/how-to/train_microduck.html'],
  heuristic_learning: ['Heuristic Learning Paper (arXiv:2612.48653) × Skill', 'https://arxiv.org/abs/2612.48653'],
  robotics_timeline: ['NVIDIA Physical AI Overview', 'https://www.nvidia.com/en-us/ai/cosmos/'],
  gripper_prompt: ['Isaac Sim 機械手臂 URDF 至抓取搬運', 'https://docs.isaacsim.omniverse.nvidia.com/latest/robot_setup_tutorials/tutorial_manipulator_workflow.html']
};

function resourceLinks(id) {
  const c = CAVEDU_REFS[id] || ['CAVEDU 技術部落格', 'https://blog.cavedu.com/'];
  const n = NVIDIA_REFS[id] || ['Isaac Sim 原廠文件（延伸學習）', 'https://docs.isaacsim.omniverse.nvidia.com/latest/index.html'];
  return (
    '<p class="ref-links">' +
    '<a href="' + c[1] + '" target="_blank" rel="noopener">CAVEDU 相關資源：' + c[0] + '</a><br>' +
    '<a href="' + n[1] + '" target="_blank" rel="noopener">技術來源：' + n[0] + '</a>' +
    '</p>'
  );
}

const REAL_THUMBS = {
  microduck: 'thumbs/microduck.jpg',
  quadruped: 'thumbs/quadruped.jpg',
  so101: 'thumbs/so101.jpg',
  bimanual: 'thumbs/bimanual.jpg',
  softgrasp: 'thumbs/softgrasp.jpg',
  gemini: 'thumbs/gemini.jpg',
  umi: 'thumbs/umi.jpg',
  dexhand: 'thumbs/dexhand.jpg',
  tactile: 'thumbs/tactile.jpg',
  human: 'thumbs/human.jpg'
};
const _thumbImgCache = new Map();

function drawRealThumb(c, x, id, t) {
  const src = REAL_THUMBS[id];
  if (!src || typeof Image === 'undefined') return false;
  let entry = _thumbImgCache.get(id);
  if (!entry) {
    const img = new Image();
    entry = { img, loaded: false, failed: false, canvases: new Set() };
    img.onload = () => {
      entry.loaded = true;
      for (const cv of entry.canvases) {
        if (cv.isConnected) thumbnail(cv, id, 0);
      }
      entry.canvases.clear();
    };
    img.onerror = () => { entry.failed = true; };
    img.src = src;
    _thumbImgCache.set(id, entry);
  }
  if (entry.failed) return false;
  if (!entry.loaded) {
    entry.canvases.add(c);
    return false;
  }
  const w = c.width;
  const h = c.height;
  const img = entry.img;
  const zoom = 1 + (t > 0 ? 0.035 * Math.sin(t * 0.05) + 0.035 : 0);
  const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight) * zoom;
  const dw = img.naturalWidth * scale;
  const dh = img.naturalHeight * scale;
  const dx = (w - dw) * 0.5;
  const dy = (h - dh) * 0.5;
  x.save();
  x.clearRect(0, 0, w, h);
  x.drawImage(img, dx, dy, dw, dh);
  // Subtle bottom vignette for seamless card integration
  const vig = x.createLinearGradient(0, h * 0.6, 0, h);
  vig.addColorStop(0, 'rgba(7, 11, 16, 0)');
  vig.addColorStop(1, 'rgba(7, 11, 16, 0.55)');
  x.fillStyle = vig;
  x.fillRect(0, 0, w, h);
  x.restore();
  return true;
}

function thumbnail(c, id, t = 0) {
  const x = c.getContext('2d');
  if (drawRealThumb(c, x, id, t)) return;
  const w = c.width;
  const h = c.height;
  const phase = t * 0.03;

  // Base deep scientific background + subtle grid
  const bg = x.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#0a121a');
  bg.addColorStop(1, '#101d29');
  x.fillStyle = bg;
  x.fillRect(0, 0, w, h);

  x.strokeStyle = 'rgba(148, 184, 209, 0.08)';
  x.lineWidth = 1;
  for (let gx = 0; gx < w; gx += 28) {
    x.beginPath();
    x.moveTo(gx, 0);
    x.lineTo(gx, h);
    x.stroke();
  }
  for (let gy = 0; gy < h; gy += 28) {
    x.beginPath();
    x.moveTo(0, gy);
    x.lineTo(w, gy);
    x.stroke();
  }

  x.save();
  x.scale(w / 360, h / 155);

  if (id === 'world') {
    // Warehouse racks + AMR path + LiDAR scan
    for (let r = 0; r < 6; r++) {
      const rx = 50 + (r % 3) * 95;
      const ry = 22 + Math.floor(r / 3) * 74;
      x.fillStyle = '#243848';
      x.strokeStyle = '#3f5d73';
      x.fillRect(rx, ry, 62, 24);
      x.strokeRect(rx, ry, 62, 24);
      x.fillStyle = '#d49a56';
      x.fillRect(rx + 6, ry + 5, 16, 14);
      x.fillRect(rx + 28, ry + 5, 22, 14);
    }
    const bx = 95 + ((phase * 32) % 190);
    const by = 68 + Math.sin(phase * 1.4) * 14;
    x.strokeStyle = 'rgba(169, 236, 112, 0.5)';
    x.setLineDash([4, 4]);
    x.beginPath();
    x.moveTo(45, 72);
    x.lineTo(180, 62);
    x.lineTo(315, 76);
    x.stroke();
    x.setLineDash([]);
    x.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    x.beginPath();
    x.arc(bx, by, 26, 0, Math.PI * 2);
    x.stroke();
    x.fillStyle = '#a9ec70';
    x.fillRect(bx - 8, by - 6, 16, 12);
  } else if (id === 'asset') {
    // Wireframe 3D bounding box + hollow cup + collider rings
    x.strokeStyle = 'rgba(56, 189, 248, 0.45)';
    x.setLineDash([4, 3]);
    x.strokeRect(112, 24, 136, 108);
    x.setLineDash([]);
    x.strokeStyle = '#a9ec70';
    x.lineWidth = 1.8;
    const tilt = Math.sin(phase) * 4;
    for (let i = 0; i < 6; i++) {
      x.beginPath();
      x.ellipse(174, 42 + i * 14, 38 - i * 1.2, 9, 0, 0, Math.PI * 2);
      x.stroke();
    }
    x.beginPath();
    x.arc(216, 78 + tilt * 0.2, 21, -1.4, 1.4);
    x.stroke();
    x.fillStyle = '#f59e0b';
    x.beginPath();
    x.arc(174, 24 + Math.abs(Math.sin(phase * 1.5)) * 18, 6, 0, Math.PI * 2);
    x.fill();
  } else if (id === 'arm') {
    // 2-link planar IK arm + workspace arc + moving target
    const tx = 240 + Math.cos(phase) * 32;
    const ty = 62 + Math.sin(phase * 1.3) * 26;
    x.strokeStyle = 'rgba(148, 184, 209, 0.16)';
    x.setLineDash([3, 4]);
    x.beginPath();
    x.arc(118, 128, 136, -Math.PI * 0.85, 0.1);
    x.stroke();
    x.setLineDash([]);
    const ex = 166 + Math.cos(phase * 0.7) * 14;
    const ey = 54 + Math.sin(phase * 0.7) * 10;
    x.lineCap = 'round';
    x.lineWidth = 12;
    x.strokeStyle = '#55b5e7';
    x.beginPath();
    x.moveTo(118, 128);
    x.lineTo(ex, ey);
    x.stroke();
    x.strokeStyle = '#a9ec70';
    x.lineWidth = 9;
    x.beginPath();
    x.moveTo(ex, ey);
    x.lineTo(tx, ty);
    x.stroke();
    for (const [px, py] of [[118, 128], [ex, ey]]) {
      x.fillStyle = '#e8eff4';
      x.beginPath();
      x.arc(px, py, 6, 0, Math.PI * 2);
      x.fill();
    }
    x.fillStyle = '#f59e0b';
    x.beginPath();
    x.arc(tx, ty, 6, 0, Math.PI * 2);
    x.fill();
  } else if (id === 'slam') {
    // Occupancy grid + LiDAR rays
    const cells = [
      [3, 1], [4, 1], [5, 1], [6, 1], [7, 1], [8, 1], [9, 1],
      [3, 2], [9, 2], [3, 3], [6, 3], [9, 3], [3, 4], [6, 4], [9, 4],
      [3, 5], [4, 5], [5, 5], [6, 5], [7, 5], [8, 5], [9, 5]
    ];
    for (let gy = 1; gy <= 5; gy++) {
      for (let gx = 3; gx <= 9; gx++) {
        x.fillStyle = 'rgba(39, 91, 88, 0.45)';
        x.fillRect(gx * 26, gy * 22, 23, 19);
      }
    }
    for (const [gx, gy] of cells) {
      x.fillStyle = '#c28753';
      x.fillRect(gx * 26, gy * 22, 23, 19);
    }
    const rx = 148;
    const ry = 82;
    x.strokeStyle = 'rgba(169, 236, 112, 0.4)';
    x.lineWidth = 1;
    for (let a = 0; a < 18; a++) {
      const ang = (a / 18) * Math.PI * 2 + phase * 0.4;
      x.beginPath();
      x.moveTo(rx, ry);
      x.lineTo(rx + Math.cos(ang) * 62, ry + Math.sin(ang) * 44);
      x.stroke();
    }
    x.fillStyle = '#a9ec70';
    x.beginPath();
    x.arc(rx, ry, 7, 0, Math.PI * 2);
    x.fill();
  } else if (id === 'fleet') {
    // Multi-agent swarm with separation rings & goal lines
    for (let i = 0; i < 7; i++) {
      const a = i * 1.45 + phase * 0.65;
      const px = 180 + Math.sin(a) * 125;
      const py = 78 + Math.cos(a * 1.25) * 48;
      const gx = 180 + Math.cos(i * 2.1) * 110;
      const gy = 78 + Math.sin(i * 1.9) * 44;
      x.strokeStyle = 'rgba(85, 181, 231, 0.28)';
      x.beginPath();
      x.moveTo(px, py);
      x.lineTo(gx, gy);
      x.stroke();
      x.strokeStyle = 'rgba(169, 236, 112, 0.22)';
      x.beginPath();
      x.arc(px, py, 18, 0, Math.PI * 2);
      x.stroke();
      x.fillStyle = '#a9ec70';
      x.beginPath();
      x.arc(px, py, 5, 0, Math.PI * 2);
      x.fill();
    }
  } else if (id === 'learn') {
    // Gridworld Q-learning arrows + goal
    const ox = 72;
    const oy = 18;
    const cs = 24;
    const walls = new Set(['2,1', '2,2', '2,3', '5,2', '5,3', '5,4']);
    for (let r = 0; r < 5; r++) {
      for (let col = 0; col < 9; col++) {
        const key = col + ',' + r;
        const px = ox + col * cs;
        const py = oy + r * cs;
        x.fillStyle = walls.has(key)
          ? '#324656'
          : col === 8 && r === 4
          ? '#2c824e'
          : '#162836';
        x.fillRect(px + 1, py + 1, cs - 2, cs - 2);
        if (!walls.has(key) && !(col === 8 && r === 4)) {
          x.strokeStyle = '#7ac8a3';
          x.lineWidth = 1.4;
          x.beginPath();
          x.moveTo(px + 7, py + 12);
          x.lineTo(px + 17, py + 12);
          x.stroke();
        }
      }
    }
    const step = Math.floor((phase * 3) % 8);
    x.fillStyle = '#f59e0b';
    x.beginPath();
    x.arc(ox + step * cs + 12, oy + 12, 6, 0, Math.PI * 2);
    x.fill();
  } else if (id === 'data') {
    // Synthetic shapes + crisp detection bounding boxes
    const items = [
      { x: 52, y: 34, w: 68, h: 52, col: '#55b5e7', kind: 'box', label: 'box 0.98' },
      { x: 152, y: 54, w: 58, h: 58, col: '#a9ec70', kind: 'circle', label: 'cyl 0.95' },
      { x: 244, y: 30, w: 64, h: 66, col: '#f59e0b', kind: 'tri', label: 'tri 0.92' }
    ];
    for (const it of items) {
      x.fillStyle = it.col;
      if (it.kind === 'box') {
        x.fillRect(it.x + 8, it.y + 8, it.w - 16, it.h - 16);
      } else if (it.kind === 'circle') {
        x.beginPath();
        x.arc(it.x + it.w / 2, it.y + it.h / 2, it.w * 0.36, 0, Math.PI * 2);
        x.fill();
      } else {
        x.beginPath();
        x.moveTo(it.x + it.w / 2, it.y + 8);
        x.lineTo(it.x + it.w - 8, it.y + it.h - 8);
        x.lineTo(it.x + 8, it.y + it.h - 8);
        x.closePath();
        x.fill();
      }
      x.strokeStyle = '#e8eff4';
      x.lineWidth = 1.2;
      x.strokeRect(it.x, it.y, it.w, it.h);
      x.fillStyle = '#e8eff4';
      x.font = '9px monospace';
      x.fillText(it.label, it.x + 2, it.y - 4);
    }
  } else if (id === 'drive') {
    // Sinusoidal lane + autonomous vehicle + radar cone
    const cy = xx => 78 + Math.sin(xx * 0.018) * 26;
    x.strokeStyle = '#607a8e';
    x.lineWidth = 2;
    for (const off of [-24, 24]) {
      x.beginPath();
      for (let xx = 0; xx <= 360; xx += 8) {
        xx ? x.lineTo(xx, cy(xx) + off) : x.moveTo(xx, cy(xx) + off);
      }
      x.stroke();
    }
    x.strokeStyle = 'rgba(245, 223, 82, 0.5)';
    x.setLineDash([8, 8]);
    x.beginPath();
    for (let xx = 0; xx <= 360; xx += 8) {
      xx ? x.lineTo(xx, cy(xx)) : x.moveTo(xx, cy(xx));
    }
    x.stroke();
    x.setLineDash([]);
    const cx = 60 + ((phase * 38) % 210);
    const py = cy(cx);
    x.fillStyle = 'rgba(169, 236, 112, 0.16)';
    x.beginPath();
    x.moveTo(cx + 10, py);
    x.lineTo(cx + 84, py - 20);
    x.lineTo(cx + 84, py + 20);
    x.closePath();
    x.fill();
    x.fillStyle = '#a9ec70';
    x.fillRect(cx - 12, py - 7, 24, 14);
    x.fillStyle = '#ef6b6b';
    x.fillRect(286, cy(286) - 10, 14, 20);
  } else if (id === 'human') {
    // Humanoid posture + COM plumb line + support bar
    const lean = Math.sin(phase) * 0.22;
    const ank = [180, 134];
    const knee = [188, 102];
    const hip = [178, 72];
    const head = [178 + Math.sin(lean) * 44, 72 - Math.cos(lean) * 44];
    x.lineCap = 'round';
    x.strokeStyle = '#55b5e7';
    x.lineWidth = 8;
    x.beginPath();
    x.moveTo(...ank);
    x.lineTo(...knee);
    x.lineTo(...hip);
    x.stroke();
    x.strokeStyle = '#a9ec70';
    x.lineWidth = 10;
    x.beginPath();
    x.moveTo(...hip);
    x.lineTo(...head);
    x.stroke();
    x.fillStyle = '#e8eff4';
    x.beginPath();
    x.arc(head[0], head[1] - 6, 10, 0, Math.PI * 2);
    x.fill();
    const comX = (hip[0] + head[0]) * 0.5;
    x.strokeStyle = '#f59e0b';
    x.lineWidth = 1.6;
    x.setLineDash([4, 3]);
    x.beginPath();
    x.moveTo(comX, 24);
    x.lineTo(comX, 138);
    x.stroke();
    x.setLineDash([]);
    x.strokeStyle = '#a9ec70';
    x.lineWidth = 5;
    x.beginPath();
    x.moveTo(148, 138);
    x.lineTo(212, 138);
    x.stroke();
  } else if (id === 'drone') {
    // Altitude target + damped PD response + quadrotor
    x.strokeStyle = 'rgba(245, 158, 11, 0.7)';
    x.setLineDash([5, 4]);
    x.beginPath();
    x.moveTo(24, 58);
    x.lineTo(336, 58);
    x.stroke();
    x.setLineDash([]);
    x.strokeStyle = '#a9ec70';
    x.lineWidth = 2.5;
    x.beginPath();
    for (let i = 0; i <= 260; i += 4) {
      const xx = 28 + i;
      const yy = 58 + 64 * Math.exp(-i / 68) * Math.cos(i * 0.045);
      i ? x.lineTo(xx, yy) : x.moveTo(xx, yy);
    }
    x.stroke();
    const dy = 58 + Math.sin(phase * 1.5) * 6;
    x.strokeStyle = '#e8eff4';
    x.lineWidth = 3;
    x.beginPath();
    x.moveTo(286, dy);
    x.lineTo(330, dy);
    x.stroke();
    x.fillStyle = '#55b5e7';
    x.fillRect(300, dy - 5, 16, 10);
  } else if (id === 'gap') {
    // Dual Sim vs Real trajectories
    x.strokeStyle = 'rgba(245, 158, 11, 0.55)';
    x.setLineDash([4, 4]);
    x.beginPath();
    x.moveTo(24, 54);
    x.lineTo(336, 54);
    x.stroke();
    x.setLineDash([]);
    const drawCurve = (col, decay, freq, offset) => {
      x.strokeStyle = col;
      x.lineWidth = 2.4;
      x.beginPath();
      for (let i = 0; i <= 300; i += 4) {
        const xx = 28 + i;
        const yy = 54 + offset + 56 * Math.exp(-i / decay) * Math.cos(i * freq);
        i ? x.lineTo(xx, yy) : x.moveTo(xx, yy);
      }
      x.stroke();
    };
    drawCurve('#a9ec70', 60, 0.045, 0);
    drawCurve('#38bdf8', 115, 0.032, 18);
  } else if (id === 'factory') {
    // conveyor + camera arch + arm + OK/NG parts
    x.fillStyle = '#16232f'; x.fillRect(14, 108, 332, 16);
    x.strokeStyle = 'rgba(148,184,209,0.5)'; x.strokeRect(14, 108, 332, 16);
    for (let i = 0; i < 4; i++) {
      const px = 30 + ((i * 92 + phase * 40) % 320);
      x.fillStyle = ['#2f7fc4', '#1f9d8a', '#d9822b', '#7c5cd6'][i];
      x.fillRect(px, 82, 34, 26);
      if (px > 150) { x.strokeStyle = i === 1 ? '#f87171' : '#a9ec70'; x.setLineDash([4, 3]); x.strokeRect(px - 3, 79, 40, 32); x.setLineDash([]); }
    }
    x.fillStyle = '#1d3145'; x.fillRect(140, 30, 64, 12);
    x.strokeStyle = '#38bdf8'; x.strokeRect(140, 30, 64, 12);
    x.fillStyle = '#38bdf8'; x.beginPath(); x.arc(172, 50, 7, 0, Math.PI * 2); x.fill();
    x.fillStyle = 'rgba(56,189,248,0.10)';
    x.beginPath(); x.moveTo(162, 54); x.lineTo(182, 54); x.lineTo(205, 108); x.lineTo(139, 108); x.closePath(); x.fill();
    x.strokeStyle = '#f59e0b'; x.lineWidth = 9; x.lineCap = 'round';
    const sway = Math.sin(phase * 1.6) * 16;
    x.beginPath(); x.moveTo(278, 108); x.lineTo(262, 58); x.lineTo(238 + sway, 82); x.stroke();
    x.fillStyle = '#92400e'; x.beginPath(); x.arc(278, 108, 9, 0, Math.PI * 2); x.fill();
    x.fillStyle = 'rgba(248,113,113,0.18)'; x.fillRect(252, 128, 52, 24);
    x.strokeStyle = '#f87171'; x.lineWidth = 1.5; x.strokeRect(252, 128, 52, 24);
  } else if (id === 'air' || id === 'hvac') {
    // Streamlines around obstacles / HVAC ducts
    for (let i = 0; i < 6; i++) {
      const y0 = 20 + i * 23;
      x.strokeStyle = id === 'hvac' && i % 2 === 0 ? '#38bdf8' : '#a9ec70';
      x.lineWidth = 1.6;
      x.beginPath();
      for (let xx = 14; xx <= 346; xx += 8) {
        const bump = Math.exp(-Math.pow((xx - 160) / 48, 2)) * (y0 < 78 ? -16 : 16);
        const wave = Math.sin(xx * 0.05 - phase * 2 + i) * 3;
        xx === 14 ? x.moveTo(xx, y0 + bump + wave) : x.lineTo(xx, y0 + bump + wave);
      }
      x.stroke();
    }
    x.fillStyle = '#263948';
    x.strokeStyle = '#53738a';
    x.fillRect(138, 56, 44, 42);
    x.strokeRect(138, 56, 44, 42);
    if (id === 'hvac') {
      x.fillStyle = '#38bdf8';
      x.fillRect(10, 32, 8, 28);
      x.fillRect(10, 96, 8, 28);
    }
  } else if (id === 'thermal') {
    // Thermal plumes around heated equipment
    for (const [hx, hy] of [[120, 56], [210, 56], [120, 102], [210, 102]]) {
      const rad = x.createRadialGradient(hx + 22, hy, 4, hx + 40, hy, 64);
      rad.addColorStop(0, 'rgba(239, 68, 68, 0.85)');
      rad.addColorStop(0.45, 'rgba(245, 196, 81, 0.45)');
      rad.addColorStop(1, 'rgba(34, 84, 208, 0)');
      x.fillStyle = rad;
      x.beginPath();
      x.arc(hx + 40, hy, 64, 0, Math.PI * 2);
      x.fill();
      x.fillStyle = '#1f2d3a';
      x.strokeStyle = '#ef6b6b';
      x.fillRect(hx - 14, hy - 11, 28, 22);
      x.strokeRect(hx - 14, hy - 11, 28, 22);
    }
  } else if (id === 'wind') {
    // Cylinder + Karman vortex street wake
    for (let s = -2; s <= 2; s++) {
      x.strokeStyle = s === 0 ? '#38bdf8' : 'rgba(169, 236, 112, 0.65)';
      x.lineWidth = 1.6;
      x.beginPath();
      for (let xx = 16; xx <= 346; xx += 6) {
        let yy = 78 + s * 22;
        if (xx > 110) {
          yy += Math.sin((xx - 110) * 0.065 - phase * 2.5 + s) * (s === 0 ? 18 : 8) * Math.min(1, (xx - 110) / 80);
        }
        xx === 16 ? x.moveTo(xx, yy) : x.lineTo(xx, yy);
      }
      x.stroke();
    }
    x.fillStyle = '#334a5d';
    x.strokeStyle = '#9eafbd';
    x.lineWidth = 2;
    x.beginPath();
    x.arc(106, 78, 22, 0, Math.PI * 2);
    x.fill();
    x.stroke();
  } else if (id === 'hand') {
    // MediaPipe hand landmarks + pinch line
    const palm = [110, 114];
    const fingers = [
      [78, 86], [96, 46], [116, 40], [134, 48], [148, 66]
    ];
    x.strokeStyle = '#38bdf8';
    x.lineWidth = 2;
    for (const f of fingers) {
      x.beginPath();
      x.moveTo(...palm);
      x.lineTo((palm[0] + f[0]) * 0.5, (palm[1] + f[1]) * 0.5 - 4);
      x.lineTo(...f);
      x.stroke();
      x.fillStyle = '#a9ec70';
      x.beginPath();
      x.arc(f[0], f[1], 3.5, 0, Math.PI * 2);
      x.fill();
    }
    x.strokeStyle = '#f59e0b';
    x.setLineDash([3, 3]);
    x.beginPath();
    x.moveTo(fingers[0][0], fingers[0][1]);
    x.lineTo(fingers[1][0], fingers[1][1]);
    x.stroke();
    x.setLineDash([]);
    // Linked planar arm on right
    x.strokeStyle = '#a9ec70';
    x.lineWidth = 8;
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(212, 130);
    x.lineTo(248, 66);
    x.lineTo(304, 84);
    x.stroke();
  } else if (id === 'engineering') {
    // Structured OpenFOAM mesh + parabolic laminar velocity profile
    x.strokeStyle = 'rgba(56, 189, 248, 0.28)';
    x.lineWidth = 1;
    for (let gx = 40; gx <= 320; gx += 20) {
      x.beginPath();
      x.moveTo(gx, 28);
      x.lineTo(gx, 128);
      x.stroke();
    }
    for (let gy = 28; gy <= 128; gy += 20) {
      x.beginPath();
      x.moveTo(40, gy);
      x.lineTo(320, gy);
      x.stroke();
    }
    x.strokeStyle = '#a9ec70';
    x.lineWidth = 2.2;
    x.beginPath();
    for (let gy = 28; gy <= 128; gy += 4) {
      const norm = (gy - 78) / 50;
      const vx = 72 + (1 - norm * norm) * 110;
      gy === 28 ? x.moveTo(vx, gy) : x.lineTo(vx, gy);
    }
    x.stroke();
    x.fillStyle = '#a9ec70';
    x.font = 'bold 11px monospace';
    x.fillText('Re = uH/ν', 218, 62);
    x.fillStyle = '#9eafbd';
    x.font = '10px monospace';
    x.fillText('simpleFoam', 218, 80);
  } else if (id === 'so101') {
    // 6-DOF articulated SO-101 arm + cube
    const sway = Math.sin(phase) * 12;
    const pts = [
      [115, 134],
      [126, 98],
      [162 + sway * 0.4, 52],
      [226 + sway * 0.7, 68],
      [264 + sway, 98]
    ];
    x.lineCap = 'round';
    x.strokeStyle = '#e8eff4';
    x.lineWidth = 10;
    x.beginPath();
    pts.forEach((p, i) => (i ? x.lineTo(...p) : x.moveTo(...p)));
    x.stroke();
    x.strokeStyle = '#a9ec70';
    x.lineWidth = 4;
    x.stroke();
    for (const [px, py] of pts) {
      x.fillStyle = '#111c27';
      x.strokeStyle = '#a9ec70';
      x.lineWidth = 2;
      x.beginPath();
      x.arc(px, py, 5.5, 0, Math.PI * 2);
      x.fill();
      x.stroke();
    }
    x.fillStyle = '#f59e0b';
    x.fillRect(256, 118, 20, 18);
  } else if (id === 'thermal3d') {
    // Stacked isometric 3D thermal slices
    for (let k = 0; k < 4; k++) {
      const oy = 112 - k * 22;
      x.fillStyle = `rgba(${80 + k * 48}, ${140 - k * 18}, ${220 - k * 35}, 0.25)`;
      x.strokeStyle = k === 2 ? '#a9ec70' : 'rgba(148, 184, 209, 0.35)';
      x.lineWidth = k === 2 ? 1.8 : 1;
      x.beginPath();
      x.moveTo(180, oy - 24);
      x.lineTo(286, oy);
      x.lineTo(180, oy + 24);
      x.lineTo(74, oy);
      x.closePath();
      x.fill();
      x.stroke();
    }
    const glow = x.createRadialGradient(180, 74, 4, 180, 74, 44);
    glow.addColorStop(0, 'rgba(249, 115, 22, 0.9)');
    glow.addColorStop(1, 'rgba(249, 115, 22, 0)');
    x.fillStyle = glow;
    x.beginPath();
    x.arc(180, 74, 44, 0, Math.PI * 2);
    x.fill();
  } else if (id === 'photo') {
    // Photo frame -> 3D extruded airfoil -> wind streamlines
    x.strokeStyle = '#38bdf8';
    x.lineWidth = 1.6;
    x.strokeRect(28, 42, 74, 70);
    x.fillStyle = 'rgba(56, 189, 248, 0.2)';
    x.fillRect(28, 42, 74, 70);
    x.fillStyle = '#a9ec70';
    x.beginPath();
    x.ellipse(65, 77, 22, 12, -0.2, 0, Math.PI * 2);
    x.fill();
    // Arrow
    x.strokeStyle = '#9eafbd';
    x.beginPath();
    x.moveTo(114, 77);
    x.lineTo(142, 77);
    x.stroke();
    // Streamlines around extruded airfoil
    for (let s = -2; s <= 2; s++) {
      x.strokeStyle = s === 0 ? '#a9ec70' : 'rgba(56, 189, 248, 0.65)';
      x.lineWidth = 1.5;
      x.beginPath();
      for (let xx = 152; xx <= 340; xx += 6) {
        const yBase = 77 + s * 19;
        const deflect = Math.exp(-Math.pow((xx - 224) / 36, 2)) * (s < 0 ? -10 : s > 0 ? 10 : 0);
        const wake = xx > 240 ? Math.sin(xx * 0.08 - phase * 2 + s) * 4 : 0;
        xx === 152 ? x.moveTo(xx, yBase + deflect + wake) : x.lineTo(xx, yBase + deflect + wake);
      }
      x.stroke();
    }
    x.fillStyle = '#a9ec70';
    x.beginPath();
    x.ellipse(222, 77, 30, 11, -0.18, 0, Math.PI * 2);
    x.fill();
  } else if (id === 'softgrasp') {
    // Deformable soft object with stress glow + parallel gripper jaws
    const squeeze = 6 + Math.sin(phase * 1.4) * 5;
    const grad = x.createRadialGradient(180, 92, 6, 180, 92, 42);
    grad.addColorStop(0, '#f59e0b');
    grad.addColorStop(0.55, '#ef4444');
    grad.addColorStop(1, '#e97182');
    x.fillStyle = grad;
    x.beginPath();
    x.ellipse(180, 92, 42 - squeeze * 0.6, 36 + squeeze * 0.35, 0, 0, Math.PI * 2);
    x.fill();
    x.strokeStyle = 'rgba(255,255,255,0.28)';
    x.lineWidth = 1;
    x.stroke();
    // Gripper top + jaws
    x.fillStyle = '#dce4e7';
    x.fillRect(126, 22, 108, 14);
    x.fillRect(130 + squeeze, 36, 14, 76);
    x.fillRect(216 - squeeze, 36, 14, 76);
    x.fillStyle = '#4fa99c';
    x.fillRect(144 + squeeze, 64, 7, 36);
    x.fillRect(209 - squeeze, 64, 7, 36);
  } else if (id === 'vla') {
    // Vision (224x224 box) + Language token pill -> Action Chunk trajectory + arm
    x.strokeStyle = '#38bdf8';
    x.lineWidth = 1.6;
    x.strokeRect(22, 30, 74, 56);
    x.fillStyle = 'rgba(56, 189, 248, 0.16)';
    x.fillRect(22, 30, 74, 56);
    x.fillStyle = '#ef5350';
    x.fillRect(42, 54, 16, 16);
    x.fillStyle = '#a9ec70';
    x.font = '9px monospace';
    x.fillText('RGB 224', 32, 44);
    // Language prompt pill
    x.fillStyle = 'rgba(169, 236, 112, 0.14)';
    x.strokeStyle = '#a9ec70';
    x.fillRect(22, 98, 96, 26);
    x.strokeRect(22, 98, 96, 26);
    x.fillStyle = '#e8eff4';
    x.fillText('"Pick red..."', 30, 114);
    // Action chunk dotted arc to target bin
    x.strokeStyle = '#a9ec70';
    x.setLineDash([4, 4]);
    x.lineWidth = 2;
    x.beginPath();
    x.moveTo(156, 94);
    x.quadraticCurveTo(222, 24, 294, 96);
    x.stroke();
    x.setLineDash([]);
    for (let k = 0; k <= 5; k++) {
      const u = k / 5;
      const ax = (1 - u) * (1 - u) * 156 + 2 * (1 - u) * u * 222 + u * u * 294;
      const ay = (1 - u) * (1 - u) * 94 + 2 * (1 - u) * u * 24 + u * u * 96;
      x.fillStyle = k === 5 ? '#f59e0b' : '#a9ec70';
      x.beginPath();
      x.arc(ax, ay, 4, 0, Math.PI * 2);
      x.fill();
    }
    x.strokeStyle = '#38bdf8';
    x.strokeRect(274, 96, 44, 28);
  } else if (id === 'microduck') {
    // Sleek technical Pollen MicroDuck CAD wireframe + CoM telemetry ring
    const bob = Math.sin(phase * 2.4) * 3;
    const step = Math.sin(phase * 2.4) * 8;
    // Support polygon & CoM target
    x.strokeStyle = 'rgba(56, 189, 248, 0.45)';
    x.lineWidth = 1.4;
    x.beginPath();
    x.ellipse(180, 128, 52, 13, 0, 0, Math.PI * 2);
    x.stroke();
    x.fillStyle = '#a9ec70';
    x.beginPath();
    x.arc(180 + step * 0.35, 128, 3.5, 0, Math.PI * 2);
    x.fill();
    // Reverse-knee articulated legs
    x.strokeStyle = '#cbd5e1';
    x.lineWidth = 3.5;
    x.lineCap = 'round';
    x.lineJoin = 'round';
    x.beginPath();
    x.moveTo(166, 90 + bob); x.lineTo(156, 108 + bob * 0.4); x.lineTo(166 + step * 0.4, 124);
    x.moveTo(194, 90 + bob); x.lineTo(186, 108 - bob * 0.4); x.lineTo(194 - step * 0.4, 124);
    x.stroke();
    // Orange duck feet pads
    x.fillStyle = '#f97316';
    x.fillRect(156 + step * 0.4, 123, 22, 4);
    x.fillRect(184 - step * 0.4, 123, 22, 4);
    // Compact robotic torso shell
    x.fillStyle = '#1e293b';
    x.strokeStyle = '#38bdf8';
    x.lineWidth = 1.8;
    x.beginPath();
    x.roundRect(158, 62 + bob, 44, 30, 8);
    x.fill();
    x.stroke();
    // Expressive angled BDX/MicroDuck head + antennas
    x.fillStyle = '#e2e8f0';
    x.beginPath();
    x.roundRect(160, 32 + bob, 42, 24, 9);
    x.fill();
    x.fillStyle = '#0f172a';
    x.fillRect(178, 38 + bob, 22, 10);
    x.fillStyle = '#38bdf8';
    x.beginPath();
    x.arc(193, 43 + bob, 3, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = '#f97316';
    x.beginPath();
    x.roundRect(200, 44 + bob, 16, 6, 3);
    x.fill();
    // Ear antennas
    x.strokeStyle = '#a9ec70';
    x.lineWidth = 2.4;
    x.beginPath();
    x.moveTo(168, 32 + bob); x.lineTo(160, 18 + bob);
    x.moveTo(182, 32 + bob); x.lineTo(178, 17 + bob);
    x.stroke();
    // HUD tag
    x.fillStyle = '#a9ec70';
    x.font = '10px monospace';
    x.fillText('POLLEN MICRODUCK · GLB', 20, 26);
  } else if (id === 'quadruped') {
    // 12-DOF quadruped robot with Trot phase
    const s = Math.sin(phase * 2.4) * 10;
    x.strokeStyle = '#38bdf8';
    x.lineWidth = 4;
    for (const [hx, d] of [[126, s], [142, -s], [218, -s], [234, s]]) {
      x.beginPath();
      x.moveTo(hx, 76);
      x.lineTo(hx + d * 0.6, 100);
      x.lineTo(hx + d, 124);
      x.stroke();
    }
    x.fillStyle = '#1e293b';
    x.strokeStyle = '#a9ec70';
    x.lineWidth = 2;
    x.beginPath();
    x.roundRect(114, 58, 132, 24, 8);
    x.fill();
    x.stroke();
    x.fillStyle = '#38bdf8';
    x.beginPath();
    x.arc(180, 52, 7, 0, Math.PI * 2);
    x.fill();
  } else if (id === 'bimanual') {
    // Dual facing SO-101 arms handing over a cube
    const reach = Math.sin(phase * 1.4) * 8;
    x.strokeStyle = '#facc15';
    x.lineWidth = 7;
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(80, 126); x.lineTo(118, 72); x.lineTo(164 + reach, 76);
    x.moveTo(280, 126); x.lineTo(242, 72); x.lineTo(196 + reach, 76);
    x.stroke();
    x.fillStyle = '#f97316';
    x.fillRect(172 + reach, 68, 16, 16);
    x.strokeStyle = '#38bdf8';
    x.setLineDash([4, 4]);
    x.lineWidth = 1.5;
    x.beginPath();
    x.arc(180, 76, 26, 0, Math.PI * 2);
    x.stroke();
    x.setLineDash([]);
  } else if (id === 'tactile') {
    // GelSight RGB photometric stereo glow + slip vectors
    const grad = x.createRadialGradient(180, 78, 6, 180, 78, 56);
    grad.addColorStop(0, '#a9ec70');
    grad.addColorStop(0.45, '#38bdf8');
    grad.addColorStop(0.8, '#ec4899');
    grad.addColorStop(1, 'rgba(15, 23, 42, 0.2)');
    x.fillStyle = grad;
    x.beginPath();
    x.arc(180, 78, 52, 0, Math.PI * 2);
    x.fill();
    x.strokeStyle = '#ffffff';
    x.lineWidth = 1.6;
    for (let gx = -24; gx <= 24; gx += 16) {
      for (let gy = -24; gy <= 24; gy += 16) {
        x.beginPath();
        x.moveTo(180 + gx, 78 + gy);
        x.lineTo(180 + gx + 8, 78 + gy + 3 * Math.sin(phase));
        x.stroke();
      }
    }
  } else if (id === 'quadrotor') {
    // 3D quadrotor + glowing racing gate
    const y = 78 + Math.sin(phase * 2) * 8;
    x.strokeStyle = '#a9ec70';
    x.lineWidth = 2.5;
    x.strokeRect(232, 34, 56, 78);
    x.strokeStyle = '#94a3b8';
    x.lineWidth = 4;
    x.beginPath();
    x.moveTo(116, y - 6); x.lineTo(184, y + 6);
    x.stroke();
    x.fillStyle = '#38bdf8';
    x.fillRect(140, y - 6, 20, 12);
    x.strokeStyle = '#38bdf8';
    x.lineWidth = 2;
    x.beginPath();
    x.moveTo(100, y - 10); x.lineTo(132, y - 10);
    x.moveTo(168, y + 2); x.lineTo(200, y + 2);
    x.stroke();
  } else if (id === 'dexhand') {
    // Multi-finger dexterous hand rotating a cube + friction cones
    x.strokeStyle = '#a9ec70';
    x.lineWidth = 5;
    x.lineCap = 'round';
    for (const [fx, fy] of [[146, 56], [174, 42], [202, 48], [218, 72]]) {
      x.beginPath();
      x.moveTo(180, 126);
      x.quadraticCurveTo(fx, fy + 26, fx, fy);
      x.stroke();
    }
    x.save();
    x.translate(180, 76);
    x.rotate(phase * 0.6);
    x.fillStyle = '#38bdf8';
    x.fillRect(-14, -14, 28, 28);
    x.restore();
  } else if (id === 'gemini') {
    // Gemini Robotics Showroom: gradient plinth + 3D bbox + trajectory arc
    const grd = x.createLinearGradient(80, 120, 280, 120);
    grd.addColorStop(0, '#38bdf8');
    grd.addColorStop(0.5, '#a855f7');
    grd.addColorStop(1, '#a9ec70');
    x.strokeStyle = grd;
    x.lineWidth = 2.5;
    x.beginPath();
    x.ellipse(180, 122, 82, 18, 0, 0, Math.PI * 2);
    x.stroke();
    // 3D semantic bbox
    x.strokeStyle = '#38bdf8';
    x.lineWidth = 1.6;
    x.strokeRect(104, 72, 34, 34);
    x.fillStyle = '#f97316';
    x.fillRect(113, 81, 16, 16);
    // Waypoint arc
    x.strokeStyle = '#a855f7';
    x.setLineDash([4, 4]);
    x.lineWidth = 2;
    x.beginPath();
    x.moveTo(121, 78);
    x.quadraticCurveTo(180, 24, 240, 86);
    x.stroke();
    x.setLineDash([]);
    for (let k = 0; k <= 4; k++) {
      const u = k / 4;
      const wx = (1 - u) * (1 - u) * 121 + 2 * (1 - u) * u * 180 + u * u * 240;
      const wy = (1 - u) * (1 - u) * 78 + 2 * (1 - u) * u * 24 + u * u * 86;
      x.fillStyle = k === 4 ? '#a9ec70' : '#38bdf8';
      x.beginPath();
      x.arc(wx, wy, 3.8, 0, Math.PI * 2);
      x.fill();
    }
    x.strokeStyle = '#a9ec70';
    x.strokeRect(222, 84, 36, 22);
    x.fillStyle = '#e2e8f0';
    x.font = '10px monospace';
    x.fillText('GEMINI ROBOTICS · ER', 20, 26);
  } else if (id === 'umi') {
    // UMI handheld gripper with ArUco markers + yellow TPU fingers + fisheye cam
    const w = 14 + Math.sin(phase * 2) * 8;
    // Top fisheye camera
    x.fillStyle = '#1e293b';
    x.strokeStyle = '#38bdf8';
    x.lineWidth = 1.6;
    x.beginPath();
    x.roundRect(156, 26, 48, 22, 6);
    x.fill();
    x.stroke();
    // Center body + ArUco marker
    x.fillStyle = '#0f172a';
    x.fillRect(150, 50, 60, 24);
    x.fillStyle = '#f8fafc';
    x.fillRect(172, 54, 16, 16);
    x.fillStyle = '#0f172a';
    x.fillRect(175, 57, 10, 10);
    x.fillStyle = '#f8fafc';
    x.fillRect(178, 60, 4, 4);
    // Yellow TPU fingers
    x.fillStyle = '#facc15';
    x.fillRect(146 - w, 74, 14, 46);
    x.fillRect(200 + w, 74, 14, 46);
    // Spring coil
    x.strokeStyle = '#94a3b8';
    x.lineWidth = 1.8;
    x.beginPath();
    x.moveTo(160 - w, 84);
    x.lineTo(200 + w, 84);
    x.stroke();
    x.fillStyle = '#a9ec70';
    x.font = '10px monospace';
    x.fillText('UMI · ARUCO TELEOP', 20, 26);
  } else if (id === 'incontext') {
    // Skild S1 In-Context Learning: 3 context demo cards -> cross-attention bars -> adapted arm arc
    for (let k = 0; k < 3; k++) {
      x.fillStyle = 'rgba(56, 189, 248, 0.14)';
      x.strokeStyle = k === 2 ? '#a9ec70' : '#38bdf8';
      x.lineWidth = 1.5;
      x.fillRect(24, 34 + k * 34, 68, 24);
      x.strokeRect(24, 34 + k * 34, 68, 24);
      x.fillStyle = '#e2e8f0';
      x.font = '9px monospace';
      x.fillText('DEMO #' + (k + 1), 34, 49 + k * 34);
    }
    x.strokeStyle = '#a9ec70';
    x.lineWidth = 2.2;
    x.beginPath();
    x.moveTo(118, 112);
    x.quadraticCurveTo(210, 22, 304, 108);
    x.stroke();
    x.fillStyle = '#f59e0b';
    x.fillRect(202, 78, 16, 44);
    x.fillStyle = '#a9ec70';
    x.font = '10px monospace';
    x.fillText('0 WEIGHT UPDATES · 3-SHOT', 130, 26);
  } else if (id === 'humanoid_arena') {
    // 3 iconic humanoid silhouettes (Atlas / Figure 02 / Optimus)
    const cols = ['#38bdf8', '#a855f7', '#a9ec70'];
    const labels = ['ATLAS', 'FIGURE', 'OPTIMUS'];
    for (let k = 0; k < 3; k++) {
      const cx = 86 + k * 94;
      x.strokeStyle = cols[k];
      x.lineWidth = 3;
      x.beginPath();
      x.arc(cx, 48, 10, 0, Math.PI * 2);
      x.moveTo(cx, 58); x.lineTo(cx, 96);
      x.moveTo(cx - 18, 70); x.lineTo(cx + 18, 70);
      x.moveTo(cx, 96); x.lineTo(cx - 11, 126);
      x.moveTo(cx, 96); x.lineTo(cx + 11, 126);
      x.stroke();
      x.fillStyle = cols[k];
      x.font = '9px monospace';
      x.fillText(labels[k], cx - 18, 142);
    }
  } else if (id === 'industrial_arms') {
    // Industrial UR10e / KUKA / FR3 / ABB silhouette + reach envelope arc
    x.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    x.setLineDash([4, 4]);
    x.lineWidth = 1.4;
    x.beginPath();
    x.arc(160, 122, 86, Math.PI, 0);
    x.stroke();
    x.setLineDash([]);
    x.strokeStyle = '#f97316';
    x.lineWidth = 8;
    x.lineCap = 'round';
    x.lineJoin = 'round';
    const swing = Math.sin(phase) * 14;
    x.beginPath();
    x.moveTo(160, 124);
    x.lineTo(132 + swing * 0.4, 76);
    x.lineTo(204 + swing, 56);
    x.lineTo(232 + swing, 74);
    x.stroke();
    x.fillStyle = '#38bdf8';
    x.font = '10px monospace';
    x.fillText('UR10e · KUKA · FR3 · ABB', 20, 26);
  } else if (id === 'simready_pipeline') {
    // 5-Step SimReady pipeline + CoACD convex cage
    for (let k = 0; k < 5; k++) {
      x.fillStyle = k === 2 ? '#a9ec70' : 'rgba(56, 189, 248, 0.25)';
      x.fillRect(28 + k * 64, 122, 48, 10);
    }
    x.strokeStyle = '#38bdf8';
    x.lineWidth = 1.6;
    x.strokeRect(142, 42, 76, 62);
    x.strokeStyle = '#a9ec70';
    x.setLineDash([3, 3]);
    x.strokeRect(136, 36, 88, 74);
    x.setLineDash([]);
    x.fillStyle = '#e2e8f0';
    x.font = '10px monospace';
    x.fillText('5-STEP SIMREADY · USD/MJCF', 20, 24);
  } else if (id === 'lab01') {
    // 3D Physics & Collision: gripper + falling stacked blocks
    x.fillStyle = '#334155'; x.fillRect(40, 128, 240, 8);
    x.fillStyle = '#f59e0b'; x.fillRect(110, 96, 32, 32);
    x.fillStyle = '#38bdf8'; x.fillRect(150, 96, 32, 32);
    x.fillStyle = '#a9ec70'; x.fillRect(130, 62, 30, 30);
    x.strokeStyle = '#e2e8f0'; x.lineWidth = 3;
    x.beginPath(); x.moveTo(145, 22); x.lineTo(145, 42); x.moveTo(124, 42); x.lineTo(166, 42);
    x.moveTo(124, 42); x.lineTo(124, 62); x.moveTo(166, 42); x.lineTo(166, 62); x.stroke();
    x.fillStyle = '#7dd3fc'; x.font = '10px monospace'; x.fillText('RAPIER3D · CCD 120HZ', 20, 24);
  } else if (id === 'leisaac') {
    // Dual observation camera feed + SO-101 eval leaderboard
    x.strokeStyle = '#38bdf8'; x.strokeRect(24, 38, 124, 72);
    x.strokeStyle = '#a9ec70'; x.strokeRect(172, 38, 124, 72);
    x.fillStyle = '#fb923c'; x.fillRect(74, 72, 22, 22); x.fillRect(222, 68, 26, 26);
    x.fillStyle = '#7dd3fc'; x.font = '10px monospace';
    x.fillText('FRONT CAM', 44, 54); x.fillText('WRIST CAM', 194, 54);
    x.fillStyle = '#e2e8f0'; x.fillText('ENVHUB × LEISAAC EVAL', 20, 24);
  } else if (id === 'world_models') {
    // 3 Parallel Rollout Trajectories around buzz-wire pylons
    x.fillStyle = '#f59e0b'; x.fillRect(148, 60, 14, 58); x.fillRect(198, 72, 14, 46);
    x.strokeStyle = '#f87171'; x.lineWidth = 2; x.beginPath(); x.moveTo(56, 112); x.lineTo(155, 84); x.stroke();
    x.strokeStyle = '#a9ec70'; x.lineWidth = 2.6; x.beginPath(); x.moveTo(56, 112); x.bezierCurveTo(110, 24, 210, 24, 268, 112); x.stroke();
    x.strokeStyle = '#38bdf8'; x.setLineDash([4, 3]); x.beginPath(); x.moveTo(56, 112); x.bezierCurveTo(130, 46, 200, 46, 268, 112); x.stroke();
    x.setLineDash([]); x.fillStyle = '#d8b4fe'; x.font = '10px monospace'; x.fillText('V-JEPA 2 × COSMOS 3-ROLLOUT', 20, 24);
  } else if (id === 'parallel_rl') {
    // 256-Duck Grid Wall
    for (let r = 0; r < 5; r++) {
      for (let c2 = 0; c2 < 11; c2++) {
        x.fillStyle = (r * 11 + c2) % 7 === 0 ? '#ef4444' : '#a9ec70';
        x.fillRect(28 + c2 * 24, 36 + r * 18, 16, 12);
      }
    }
    x.fillStyle = '#d8b4fe'; x.font = '10px monospace'; x.fillText('256 ENVS · REWARD HACKING DEMO', 20, 24);
  } else if (id === 'beat_party') {
    // 4-Robot Concert Stage + Audio Spectrum Bars
    const cols = ['#38bdf8', '#a9ec70', '#f59e0b', '#ec4899'];
    for (let i = 0; i < 4; i++) {
      x.strokeStyle = cols[i]; x.lineWidth = 2;
      x.beginPath(); x.ellipse(62 + i * 65, 116, 22, 8, 0, 0, Math.PI * 2); x.stroke();
      const bh = 22 + Math.abs(Math.sin(phase + i * 0.9)) * 34;
      x.fillStyle = cols[i]; x.fillRect(52 + i * 65, 108 - bh, 20, bh);
    }
    x.fillStyle = '#f8fafc'; x.font = '10px monospace'; x.fillText('4-ROBOT BEAT PARTY · FFT', 20, 24);
  } else if (id === 'xlerobot') {
    // Dual SO-101 First-Person POV + Household Targets
    x.strokeStyle = '#38bdf8'; x.lineWidth = 2; x.strokeRect(22, 34, 276, 98);
    x.strokeStyle = '#facc15'; x.lineWidth = 5;
    x.beginPath(); x.moveTo(48, 126); x.lineTo(108, 86); x.lineTo(132, 74); x.stroke();
    x.beginPath(); x.moveTo(272, 126); x.lineTo(212, 86); x.lineTo(188, 74); x.stroke();
    x.fillStyle = '#a9ec70'; x.beginPath(); x.arc(160, 72, 10, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#7dd3fc'; x.font = '10px monospace'; x.fillText('XLEROBOT 1ST-PERSON DUAL ARM', 20, 24);
  } else if (id === 'mug_haptics') {
    // 3D Ceramic Mug + D-Handle + Contact Pressure Halo
    x.fillStyle = '#e2e8f0'; x.fillRect(126, 48, 52, 66);
    x.fillStyle = '#0284c7'; x.fillRect(126, 58, 52, 12);
    x.strokeStyle = '#e2e8f0'; x.lineWidth = 6;
    x.beginPath(); x.arc(180, 80, 16, -Math.PI / 2, Math.PI / 2); x.stroke();
    x.strokeStyle = '#34d399'; x.lineWidth = 2;
    x.beginPath(); x.arc(124, 82, 14, 0, Math.PI * 2); x.stroke();
    x.fillStyle = '#7dd3fc'; x.font = '10px monospace'; x.fillText('MUG PSEUDO-HAPTICS · 2-HANDS', 20, 24);
  } else if (id === 'perception_grasp') {
    // NanoOWL BBox + NanoSAM Segmentation Mask + PCA Grasp Crosshair
    x.strokeStyle = '#38bdf8'; x.lineWidth = 1.6; x.strokeRect(56, 48, 86, 68);
    x.fillStyle = 'rgba(169, 236, 112, 0.42)'; x.strokeStyle = '#a9ec70'; x.lineWidth = 2;
    x.beginPath(); x.ellipse(216, 82, 42, 22, -0.45, 0, Math.PI * 2); x.fill(); x.stroke();
    x.strokeStyle = '#fff'; x.beginPath(); x.moveTo(202, 82); x.lineTo(230, 82); x.stroke();
    x.fillStyle = '#7dd3fc'; x.font = '10px monospace'; x.fillText('NANOOWL BBOX × NANOSAM MASK', 20, 24);
  } else if (id === 'live_vlm') {
    // Live VLM WebUI workcell ring + hazard trigger
    x.strokeStyle = '#38bdf8'; x.lineWidth = 2;
    x.beginPath(); x.arc(140, 82, 36, 0, Math.PI * 2); x.stroke();
    x.fillStyle = '#ef4444'; x.beginPath(); x.arc(166, 74, 12, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#a9ec70'; x.font = '10px monospace'; x.fillText('LIVE VLM STREAM · E-STOP', 20, 24);
  } else if (id === 'vss_agent') {
    // VSS Timeline Clips + Match highlight
    for (let k = 0; k < 5; k++) {
      x.fillStyle = k === 2 ? 'rgba(239,68,68,0.45)' : 'rgba(56,189,248,0.22)';
      x.fillRect(26 + k * 54, 62, 44, 40);
    }
    x.strokeStyle = '#a9ec70'; x.lineWidth = 2; x.strokeRect(26 + 2 * 54, 62, 44, 40);
    x.fillStyle = '#7dd3fc'; x.font = '10px monospace'; x.fillText('VSS TIMELINE · VLM VERIFIED', 20, 24);
  } else if (id === 'jetson_edge_loop') {
    // Target vs Delayed Arm Lag Loop
    x.fillStyle = '#a9ec70'; x.beginPath(); x.arc(216, 76, 12, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#f59e0b'; x.beginPath(); x.arc(134, 88, 10, 0, Math.PI * 2); x.fill();
    x.strokeStyle = '#f59e0b'; x.lineWidth = 2; x.beginPath(); x.moveTo(134, 88); x.lineTo(216, 76); x.stroke();
    x.fillStyle = '#7dd3fc'; x.font = '10px monospace'; x.fillText('JETSON ORIN · LATENCY LOOP', 20, 24);
  } else if (id === 'jetbot_race') {
    // Duckietown dashed yellow lane + JetBot
    x.strokeStyle = '#475569'; x.lineWidth = 28;
    x.beginPath(); x.ellipse(160, 82, 105, 42, 0, 0, Math.PI * 2); x.stroke();
    x.strokeStyle = '#facc15'; x.lineWidth = 3; x.setLineDash([8, 6]);
    x.beginPath(); x.ellipse(160, 82, 105, 42, 0, 0, Math.PI * 2); x.stroke();
    x.setLineDash([]);
    x.fillStyle = '#a9ec70'; x.fillRect(216, 40, 22, 14);
    x.fillStyle = '#7dd3fc'; x.font = '10px monospace'; x.fillText('JETBOT × DUCKIETOWN · FPS', 20, 24);
  } else if (id === 'sensor_fusion') {
    // Camera + LiDAR + IMU weighted fusion ellipse
    x.strokeStyle = '#38bdf8'; x.lineWidth = 1.6;
    x.beginPath(); x.ellipse(125, 84, 48, 26, 0.2, 0, Math.PI * 2); x.stroke();
    x.strokeStyle = '#a9ec70';
    x.beginPath(); x.ellipse(178, 76, 36, 32, -0.3, 0, Math.PI * 2); x.stroke();
    x.fillStyle = '#facc15'; x.beginPath(); x.arc(154, 80, 7, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#7dd3fc'; x.font = '10px monospace'; x.fillText('CAM + LIDAR + IMU FUSION', 20, 24);
  } else if (id === 'groot_dual') {
    // GR00T System 2 slow arc vs System 1 fast dodge
    x.strokeStyle = '#a78bfa'; x.lineWidth = 2; x.setLineDash([5, 4]);
    x.beginPath(); x.moveTo(46, 108); x.quadraticCurveTo(160, 36, 274, 88); x.stroke();
    x.setLineDash([]);
    x.fillStyle = '#ef4444'; x.beginPath(); x.arc(158, 72, 13, 0, Math.PI * 2); x.fill();
    x.strokeStyle = '#38bdf8'; x.lineWidth = 3;
    x.beginPath(); x.moveTo(46, 108); x.quadraticCurveTo(160, 126, 274, 88); x.stroke();
    x.fillStyle = '#d8b4fe'; x.font = '10px monospace'; x.fillText('GR00T N1 · SYSTEM 2 + 1', 20, 24);
  } else if (id === 'gemini_live') {
    // Audio waveform + mode="immediate" barge-in arm stop
    for (let i = 0; i < 12; i++) {
      const bh = 14 + Math.abs(Math.sin(phase + i * 0.6)) * 38;
      x.fillStyle = i > 8 ? '#f87171' : '#a9ec70';
      x.fillRect(36 + i * 14, 86 - bh * 0.5, 9, bh);
    }
    x.strokeStyle = '#facc15'; x.lineWidth = 5;
    x.beginPath(); x.moveTo(222, 118); x.lineTo(252, 76); x.lineTo(286, 68); x.stroke();
    x.strokeStyle = '#ef4444'; x.lineWidth = 2;
    x.beginPath(); x.arc(286, 68, 13, 0, Math.PI * 2); x.stroke();
    x.fillStyle = '#7dd3fc'; x.font = '10px monospace'; x.fillText('GEMINI LIVE 1 · BARGE-IN', 20, 24);
  } else if (id === 'genie4_world') {
    // First-person 16:9 perspective corridor + WASD HUD
    x.strokeStyle = '#a855f7'; x.lineWidth = 1.8;
    x.strokeRect(32, 38, 256, 86);
    x.beginPath(); x.moveTo(32, 124); x.lineTo(138, 76); x.moveTo(288, 124); x.lineTo(182, 76); x.stroke();
    x.strokeStyle = '#38bdf8';
    x.beginPath(); x.moveTo(64, 98); x.lineTo(256, 98); x.stroke();
    x.fillStyle = '#f97316';
    x.beginPath(); x.moveTo(160, 68); x.lineTo(148, 102); x.lineTo(172, 102); x.closePath(); x.fill();
    x.fillStyle = '#e9d5ff'; x.font = '10px monospace'; x.fillText('GENIE 4 · 16:9 24FPS WORLD', 20, 24);
  } else if (id === 'mujoco_workcell') {
    // UR5e + 2F-85 conveyor + 3 color bins + P0 gate badge
    x.fillStyle = '#1e293b'; x.fillRect(22, 86, 118, 28);
    x.strokeStyle = '#38bdf8'; x.lineWidth = 1.6; x.strokeRect(22, 86, 118, 28);
    const cols = ['#ef4444', '#3b82f6', '#eab308'];
    cols.forEach((col, i) => {
      x.strokeStyle = col; x.lineWidth = 2;
      x.strokeRect(216, 36 + i * 32, 74, 24);
    });
    x.strokeStyle = '#cbd5e1'; x.lineWidth = 4;
    const armX = 148 + Math.sin(phase) * 32;
    x.beginPath(); x.moveTo(156, 122); x.lineTo(156, 72); x.lineTo(armX, 62); x.stroke();
    x.fillStyle = '#4ade80'; x.font = '10px monospace'; x.fillText('MUJOCO 4.0 · UR5e P0 GATES', 20, 24);
  } else if (id === 'microduck_sim2real') {
    // Dashed command velocity vs solid measured curve + gait dots
    x.strokeStyle = '#38bdf8'; x.lineWidth = 2; x.setLineDash([6, 4]);
    x.beginPath(); x.moveTo(28, 66); x.lineTo(292, 66); x.stroke();
    x.setLineDash([]);
    x.strokeStyle = '#fb923c'; x.lineWidth = 2.6;
    x.beginPath();
    for (let i = 0; i <= 32; i++) {
      const px = 28 + (i / 32) * 264;
      const t = i / 32;
      const py = 112 - 46 * (1 - Math.exp(-t * 4.2)) + Math.sin(t * 14 + phase) * 5;
      if (i === 0) x.moveTo(px, py); else x.lineTo(px, py);
    }
    x.stroke();
    x.fillStyle = '#fde047'; x.beginPath(); x.arc(70, 96, 7, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#a9ec70'; x.font = '10px monospace'; x.fillText('MICRODUCK · SIM-TO-REAL MAE', 20, 24);
  } else if (id === 'heuristic_learning') {
    // Paired A vs B bars + replay verified badge
    for (let i = 0; i < 6; i++) {
      const bx = 34 + i * 42;
      const ha = 44 + ((i * 13) % 24);
      const hb = ha - 10;
      x.fillStyle = '#8ad9f6'; x.fillRect(bx, 118 - ha, 13, ha);
      x.fillStyle = '#a9ec70'; x.fillRect(bx + 15, 118 - hb, 13, hb);
    }
    x.fillStyle = '#fde047'; x.font = '10px monospace'; x.fillText('HEURISTIC LEARNING · -6.23%', 20, 24);
  } else if (id === 'robotics_timeline') {
    // 1954 -> 1999 RCX -> 2026 Physical AI timeline
    x.strokeStyle = '#38bdf8'; x.lineWidth = 2.5;
    x.beginPath(); x.moveTo(32, 86); x.lineTo(288, 86); x.stroke();
    [48, 128, 208, 270].forEach((px, idx) => {
      x.fillStyle = idx === 1 ? '#facc15' : '#a9ec70';
      x.beginPath(); x.arc(px, 86, 7, 0, Math.PI * 2); x.fill();
    });
    x.fillStyle = '#fde047'; x.font = '10px monospace'; x.fillText('1954 → 1999 RCX → 2026 AI', 20, 24);
  } else if (id === 'gripper_prompt') {
    // arm reaching for an apple: base, two links, gripper, apple
    x.strokeStyle = '#e8edf2'; x.lineWidth = 7; x.lineCap = 'round';
    x.beginPath(); x.moveTo(70, 128); x.lineTo(140, 52); x.lineTo(212, 78); x.stroke();
    x.strokeStyle = '#38bdf8'; x.lineWidth = 5;
    x.beginPath(); x.moveTo(200, 78); x.lineTo(200, 108); x.moveTo(224, 78); x.lineTo(224, 108); x.stroke();
    x.fillStyle = '#22303f'; x.fillRect(48, 128, 46, 12);
    x.fillStyle = '#d7263d'; x.beginPath(); x.arc(212, 122, 15, 0, Math.PI * 2); x.fill();
    x.strokeStyle = '#a9ec70'; x.lineWidth = 2;
    x.beginPath(); x.moveTo(212, 108); x.quadraticCurveTo(220, 98, 230, 100); x.stroke();
    x.fillStyle = '#f59e0b'; x.font = 'bold 11px monospace'; x.fillText('finger_length +2cm', 150, 30);
  } else {
    x.lineWidth = 2.5;
    x.strokeStyle = '#a9ec70';
    x.beginPath();
    for (let i = 0; i < 300; i++) {
      x.lineTo(30 + i, 80 + 36 * Math.sin(i * 0.027) * Math.exp(-i / 160));
    }
    x.stroke();
  }

  x.restore();
}
