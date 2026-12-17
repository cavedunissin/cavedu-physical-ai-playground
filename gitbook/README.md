---
description: CAVEDU Physical AI Playground — 41 個免安裝瀏覽器 3D 機器人、VLA、世界模型與物理模擬互動操作手冊
---

# CAVEDU Physical AI Playground

{% hint style="success" %}
**免安裝、免 GPU、瀏覽器即開即玩！** 共收錄 **41 個互動實驗**，涵蓋原廠真實 3D 機器人（SO-101、XLeRobot、Unitree Go2、Pollen MicroDuck、UR10e、KUKA、Unitree G1）、Gemini Robotics-ER 1.5、V-JEPA 2 × NVIDIA Cosmos 世界模型、256 隻小鴨平行 RL 與流體熱傳模擬。
{% endhint %}

## 🎵 Welcome Showcase：四機節拍派對舞台

{% embed url="https://cavedunissin.github.io/cavedu-physical-ai-playground/beat-party.html?embed=1" %}
SO-101 × Unitree Go2 × Pollen MicroDuck × Wonik Allegro 機器人節拍派對（支援 Web Audio 合成節拍與現場麥克風 FFT 同步）
{% endembed %}

---

## ⭐ 精選旗艦實驗（點擊進入操作手冊）

<table data-view="cards">
  <thead>
    <tr>
      <th>實驗名稱</th>
      <th>重點特色</th>
      <th data-hidden data-card-cover data-type="files">Cover</th>
      <th data-hidden data-card-target data-type="content-ref">Link</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Gemini Robotics 具身推理展示廳</strong></td>
      <td>跨載具切換 SO-101 / Go2 / MicroDuck，3D 語意框、0–1000 Pointing 與選填即時 Gemini API。</td>
      <td><a href="https://cavedunissin.github.io/cavedu-physical-ai-playground/thumbs/gemini.jpg">gemini.jpg</a></td>
      <td><a href="labs/gemini.md">labs/gemini.md</a></td>
    </tr>
    <tr>
      <td><strong>XLeRobot 第一人稱雙手居家實驗</strong></td>
      <td>機器人第一人稱頭部攝影機 POV＋MediaPipe 雙手追蹤，挑戰開冰箱、拉抽屜、擦桌、澆花與打鼓。</td>
      <td><a href="https://cavedunissin.github.io/cavedu-physical-ai-playground/thumbs/bimanual.jpg">bimanual.jpg</a></td>
      <td><a href="labs/xlerobot.md">labs/xlerobot.md</a></td>
    </tr>
    <tr>
      <td><strong>Pollen MicroDuck 原廠 3D 模擬器</strong></td>
      <td>原廠 GLB 模型、WASD 步態 IK、地面 CoM 支撐多邊形、鴨眼 POV 與 Isaac Lab 語意分割／深度圖。</td>
      <td><a href="https://cavedunissin.github.io/cavedu-physical-ai-playground/thumbs/microduck.jpg">microduck.jpg</a></td>
      <td><a href="labs/microduck.md">labs/microduck.md</a></td>
    </tr>
    <tr>
      <td><strong>Unitree Go2 原廠 12-DOF 步態實驗</strong></td>
      <td>原廠 16 個 OBJ 網格、Trot / Walk / Bound 切換、斜坡階梯越障與側向推擠恢復。</td>
      <td><a href="https://cavedunissin.github.io/cavedu-physical-ai-playground/thumbs/quadruped.jpg">quadruped.jpg</a></td>
      <td><a href="labs/quadruped.md">labs/quadruped.md</a></td>
    </tr>
    <tr>
      <td><strong>SO-101 MuJoCo WASM 動力學</strong></td>
      <td>原廠 21 零件 STL 網格＋MediaPipe 21 點手勢子母畫面遙操作與姿態預設。</td>
      <td><a href="https://cavedunissin.github.io/cavedu-physical-ai-playground/thumbs/so101.jpg">so101.jpg</a></td>
      <td><a href="labs/so101.md">labs/so101.md</a></td>
    </tr>
    <tr>
      <td><strong>UMI 手持夾爪與 ArUco 資料蒐集</strong></td>
      <td>1:1 還原 Stanford UMI 夾爪、115° 廣角腕部魚眼視角、ArUco 寬度量測與資料集匯出。</td>
      <td><a href="https://cavedunissin.github.io/cavedu-physical-ai-playground/thumbs/umi.jpg">umi.jpg</a></td>
      <td><a href="labs/umi.md">labs/umi.md</a></td>
    </tr>
  </tbody>
</table>

---

## 🧭 四大主題學習路線

| 路線 | 涵蓋主題 | 快速入口 |
| :--- | :--- | :--- |
| **01 / 機器人與控制** | SO-101 單雙臂、XLeRobot、Unitree Go2、MicroDuck、UR10e/KUKA/FR3、Allegro 靈巧手、柔體夾取 | [XLeRobot](labs/xlerobot.md) · [SO-101](labs/so101.md) · [MicroDuck](labs/microduck.md) |
| **02 / 感知、VLA 與世界模型** | Gemini Robotics-ER 1.5、V-JEPA 2 × Cosmos、256 小鴨平行 RL、Skild S1 ICL、LeIsaac、GelSight | [Gemini Robotics](labs/gemini.md) · [世界模型](labs/world_models.md) · [256 小鴨 RL](labs/parallel_rl.md) |
| **03 / 流體與熱傳 CFD** | D2Q9 格子波茲曼法、照片虛擬風洞、WebGPU 3D 熱傳、廠房空調與 OpenFOAM | [照片虛擬風洞](labs/photo.md) · [3D 熱傳](labs/thermal3d.md) · [工程 CFD](labs/engineering.md) |
| **04 / 模擬場景與 SimReady** | WorldForge 文字生成智慧倉、NVIDIA 5-Step SimReady 管線（USD/MJCF 匯出） | [WorldForge](labs/world.md) · [5-Step SimReady](labs/simready_pipeline.md) |

---

## 🔗 相關資源

- **完整互動首頁**：[https://cavedunissin.github.io/cavedu-physical-ai-playground/](https://cavedunissin.github.io/cavedu-physical-ai-playground/)
- **CAVEDU GitBook 主站**：[https://cavedu.gitbook.io/cavedu](https://cavedu.gitbook.io/cavedu)
- **CAVEDU 技術部落格**：[https://blog.cavedu.com/](https://blog.cavedu.com/)
