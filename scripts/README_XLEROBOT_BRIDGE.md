# XLeRobot 實體雙臂 WebSocket 橋接指南 / Physical XLeRobot WebSocket Bridge Guide

本指南說明如何透過 `scripts/xlerobot_ws_bridge.py`，將瀏覽器中的 **`xlerobot.html` 雙臂第一人稱模擬器** 安全地連線至實體 **XLeRobot（2× SO-101 機械臂，Feetech STS3215 伺服馬達）**。

This guide explains how to safely connect the browser-based **`xlerobot.html` Dual-Arm Teleop Simulator** to a physical **XLeRobot (2× SO-101 arms with Feetech STS3215 servos)** using `scripts/xlerobot_ws_bridge.py`.

---

## 1. 環境安裝 / Installation

需要 **Python 3.10+**。

### 僅測試 Dry-Run（無需實體硬體 / No hardware required）
```bash
pip install websockets
```

### 連線實體雙 SO-101 機械臂 / Real Dual SO-101 Hardware
```bash
pip install websockets "lerobot[feetech]"
```

> **提示 / Tip**: 首次使用實體 SO-101 機械臂前，請先透過 LeRobot 完成兩支手臂的關節零點校正（`lerobot-calibrate`），並確認 `--left-id`（預設 `xlerobot_left`）與 `--right-id`（預設 `xlerobot_right`）對應您的校正檔。

---

## 2. 步驟一：先執行 Dry-Run 驗證訊號 / Step 1: Verify in Dry-Run Mode First

預設啟動即為 `--dry-run` 安全模式（完全不接觸序列埠與馬達），每秒以 5 Hz 印出接收到的關節角度與底盤速度：

```bash
python scripts/xlerobot_ws_bridge.py
```

1. 開啟 `xlerobot.html`（本機或網頁版皆可連到 `ws://localhost:8765`）。
2. 在右側控制台展開 **「🔌 實體 XLeRobot 橋接（WebSocket）」** 卡片。
3. 確認 URL 為 `ws://localhost:8765`，點選 **「連接真機」**。
4. 狀態列應變為 **`已連線 · 30 Hz`**，終端機開始印出 `[DRY-RUN | ARMED] L=[...] R=[...] base=[...]`。
5. 拖曳 3D 光球或啟用 MediaPipe 雙手手勢，確認左右臂方向與夾爪開合數值正常；按下鍵盤 **`Space`** 或點擊紅色 **`🛑 急停 E-STOP`** 確認能立即鎖定。

---

## 3. 步驟二：連線實體 XLeRobot / Step 2: Connect Real Hardware (`--arm`)

確認 Dry-Run 方向完全正確後，加上 `--arm` 與左右臂序列埠啟動真機控制：

### Linux / macOS
```bash
python scripts/xlerobot_ws_bridge.py \
  --arm \
  --left-port /dev/ttyACM0 \
  --right-port /dev/ttyACM1 \
  --max-speed 0.50
```

### Windows
```powershell
python scripts/xlerobot_ws_bridge.py --arm --left-port COM3 --right-port COM4 --max-speed 0.50
```

> **單臂測試 / Single-Arm Testing**: 若只接了一支 SO-101，可只傳 `--left-port` 或 `--right-port`，另一側會自動維持虛擬 Dry-Run 模式。

---

## 4. 強制實體安全防護清單 / Mandatory Safety Checklist

啟動真機前請逐項確認：

- [ ] **工作區淨空 / Clear Workspace**: 確認雙臂活動半徑內無人員、電線或易碎物，電源總開關觸手可及。
- [ ] **關節限速 / Joint Speed Limits**: 預設 `--max-speed 0.50` rad/s，系統硬上限鎖死在 **`1.00 rad/s`**，50 Hz 控制迴圈每步嚴格限制最大增量 `max_speed * dt`。
- [ ] **緩啟動餘弦插值 / Soft-Start Cosine Ramp**: 每次連線或解除急停（Re-Arm）時，系統會先讀取實體馬達**當下實際角度**，以零端點速度餘弦曲線（`<= 0.50 rad/s`）花 `1.5 秒`平緩過渡到瀏覽器目標，絕不送出單步大跳躍。
- [ ] **300 ms 心跳看門狗 / 300 ms Watchdog Heartbeat**: 若瀏覽器斷線、網路延遲超過 `300 ms`，或收到 `enable: false` / `estop: true`，馬達立即鎖定在當前安全姿態並將 `base_vel` 歸零。
- [ ] **即時急停 / Instant E-Stop**: 連線中按下鍵盤 **`Space`** 或點擊紅色 **`🛑 急停 E-STOP`**，立即送出急停封包並停止串流。
- [ ] **防墜落安全歸位 / Drop-Proof Park Before Disabling Torque**: 按 `Ctrl+C`（`SIGINT`）或終止程序（`SIGTERM`）時，`finally:` 區塊會先讀取實際關節角度、溫和張開夾爪、以 `<= 0.50 rad/s` 餘弦插值平順收回安全停放姿態（`SAFE_PARK_POSE_RAD`），**確認歸位後才中斷連線與釋放扭力**，防止高舉手臂墜落撞擊。
- [ ] **夾爪過熱保護 / Thermal Idle Protection**: 若夾爪持續緊夾且手臂靜止超過 `20 秒`（`--idle-grip-timeout`），橋接程式會自動微微放鬆夾持力道並記錄警告，避免 STS3215 過熱觸發整條匯流排保護掉電。

---

## 5. WebSocket JSON 協定 / WebSocket JSON Protocol

瀏覽器端在連線且未急停時，以 **30 Hz（~33 ms）** 傳送以下 JSON 封包：

```json
{
  "t": 1734332400.123,
  "left_q": [0.0, -0.5, 0.7, 0.2, 0.0, 1.06],
  "right_q": [0.0, -0.5, 0.7, 0.2, 0.0, 1.06],
  "base_vel": [0.0, 0.0, 0.0],
  "enable": true
}
```

- `left_q` / `right_q`（6 個浮點數，單位 **弧度 rad**）：
  1. `shoulder_pan`（`-1.92 .. +1.92`）
  2. `shoulder_lift`（`-1.75 .. +1.75`）
  3. `elbow_flex`（`-1.69 .. +1.69`）
  4. `wrist_flex`（`-1.66 .. +1.66`）
  5. `wrist_roll`（`-2.74 .. +2.84`）
  6. `gripper`（`0.24` 閉合 .. `1.06` 張開，對應 LeRobot `0..100`）
- `base_vel`：`[vx (m/s), vy (m/s), wz (rad/s)]`
- 急停封包：`{ "t": ..., "enable": false, "estop": true, "base_vel": [0, 0, 0] }`
