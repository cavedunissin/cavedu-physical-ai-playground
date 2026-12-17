# CAVEDU Physical AI Playground

純瀏覽器運行的 Physical AI 開放教育互動實驗室（目錄共收錄 42 個互動項目，涵蓋 30 個獨立 HTML 頁面與共用模擬引擎之多任務情境），免安裝環境即可體驗；部分實驗支援選填 API Key（BYOK）、Webcam 手勢遙操作或麥克風 FFT 互動。

線上體驗：<https://cavedunissin.github.io/cavedu-physical-ai-playground/>  
GitBook 講義整合：<https://cavedu.gitbook.io/cavedu/physical-ai-labs>

## 實作分級與誠實標示

每個實驗頁頂部皆明確標示執行模式徽章與模型限制：
- **🟢 REAL ENGINE / SOLVER**：真實物理或數值求解（Rapier3D、MuJoCo WASM、WebGPU 3D 熱傳、D2Q9 LBM、MediaPipe＋彈簧阻尼）。
- **🟡 KINEMATIC / HEURISTIC APPROX**：原廠 3D 網格搭配解析 IK／彈簧阻尼平衡近似。
- **🔵 HYBRID / LIVE BYOK**：內建示範情境＋支援真實鏡頭、WebSocket 硬體橋接或個人 API Key。
- **🟣 CONCEPTUAL DEMO**：教學概念視覺化（World Models、256-Duck RL 牆、In-Context Learning、LeIsaac 評估參考）。

## 本機啟動

在專案根目錄執行任一靜態伺服器即可：

```bash
python -m http.server 8000
```

接著開啟 <http://localhost:8000>。

## 實驗目錄總覽（42 個項目）

- **3D 具身與遙操作旗艦**：XLeRobot 第一人稱雙手（`xlerobot.html`）、Gemini Robotics 展示廳（`gemini-robotics.html`）、3D 馬克杯擬真力回饋工作室（`mug-haptics.html`）、SO-101 MuJoCo 動力學（`so101.html`）、雙臂協作 Bi-SO-101（`bimanual.html`）、UMI 手持夾爪（`umi.html`）、Wonik Allegro 16-DOF 靈巧手（`dexterous-hand.html`）、4 機器人節拍派對（`beat-party.html`）。
- **雙足／四足／人形與工業手臂**：Pollen MicroDuck（`microduck.html`）、Unitree Go2（`quadruped.html`）、世界級人形展示館 Atlas / Figure 02 / Optimus（`humanoid-arena.html`）、工業手臂 UR10e / KUKA / FR3 / ABB（`industrial-arms.html`）。
- **物理碰撞與柔體／觸覺**：Interactive Lab #01 物理碰撞（`lab01.html`）、Interactive Lab #02 柔體草莓抓取（`soft-grasping.html`）、GelSight 視觸覺防滑（`tactile.html`）、3D 四軸無人機穿環（`quadrotor.html`）。
- **概念示意與策略／資產管線**：World Models（`world-models.html`）、256 隻小鴨平行 RL 牆（`parallel-rl.html`）、LeIsaac 策略評估（`leisaac-hub.html`）、Skild S1 In-Context（`in-context.html`）、NVIDIA 5-Step SimReady（`simready-pipeline.html`）、WorldForge（`worldforge/index.html`）。
- **流體與熱傳 CFD**：D2Q9 氣流／廠房熱流／空調對照／虛擬風洞（`thermal.html?mode=...`）、WebGPU 三維熱傳（`thermal3d.html`）、Photo-to-CFD（`photo-cfd.html`）、OpenFOAM 腳本產生器（`engineering.html`）。
- **共用基礎互動模組（`lab.html?id=...`）**：2-Link IK、SLAM 建圖、群體智慧、Q-learning、合成資料、自主駕駛、Unitree G1 平衡、無人機 PD、Sim2Real、智慧工廠，皆內建 10 分鐘闖關任務與 CSV 實驗記錄。

> 聲明：本站實驗皆為教育用近似模型，旨在建立物理直覺與演算法概念，不作為正式工程設計或實機安全驗證依據。

## 測試與驗證

CI（`.github/workflows/flow-test.yml`）在每次 push 執行三類檢查：流體求解器數值不變量測試、全部 JS 檔案語法檢查（`node --check`，含 `flow.js` 與 `worldforge/main.js`），以及 Playwright 瀏覽器煙霧測試（`tests/smoke.py`：首頁、10 個通用實驗、獨立頁面與資產工作室面板）。

本機執行：

```bash
node tests/flow.cjs
pip install playwright && playwright install chromium
python tests/smoke.py
```

## GitHub Pages 部署

透過 `.github/workflows/pages.yml` 自動封裝根目錄與 `worldforge/` 靜態資產並部署至 GitHub Pages（Settings → Pages → Source: GitHub Actions）。
