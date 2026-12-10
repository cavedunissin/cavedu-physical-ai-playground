# CAVEDU Physical AI Playground

純瀏覽器運行的 Physical AI 開放教育互動實驗室（共 23 個實驗原型），免後端、免 API Key，涵蓋機器人運動學、VLA 視覺語言動作、MuJoCo WASM 動力學、柔體夾取、D2Q9 LBM 流體／熱傳、WebGPU 三維熱傳、強化學習與多代理倉儲模擬。

線上體驗：<https://cavedunissin.github.io/cavedu-physical-ai-playground/>

## 本機啟動

在專案根目錄執行任一靜態伺服器即可：

```bash
python -m http.server 8000
```

接著開啟 <http://localhost:8000>。

## 實驗總覽（23 個互動模組）

- **旗艦實驗**：Photo-to-CFD 照片到虛擬風洞（`photo-cfd.html`）、柔性物體夾取實驗室（`soft-grasping.html`）、SO-101 MuJoCo 動力學（`so101.html`）。
- **機器人與控制**：機械手臂 2-Link IK、自主駕駛、人形重心平衡、無人機 PD 控制、Sim2Real 擾動比較、MediaPipe 手勢遙操作（`hand.html`）。
- **流體與熱傳 CFD**：CFD 氣流模擬、廠房熱流數位孿生、空調左右送風比較、虛擬風洞（`thermal.html?mode=...`）、WebGPU 三維熱傳（`thermal3d.html`）、OpenFOAM 工程案例產生器（`engineering.html`）。
- **感知、強化學習與多代理**：VLA 視覺語言動作六模式沙盒（`vla.html`）、SLAM 佔據網格建圖、表格式 Q-learning、合成資料工廠、群體智慧、AI 智慧工廠、文字生成模擬倉庫（`worldforge/index.html`）、SimReady 資產工作室（`worldforge/index.html`）。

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
