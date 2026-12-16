#!/usr/bin/env python3
"""Safe WebSocket bridge between xlerobot.html and physical dual SO-101 XLeRobot arms.

Features & Mandatory Physical Robot Safety Guardrails:
  1. Default ``--dry-run`` mode: prints live incoming left_q, right_q, base_vel at 5 Hz
     without touching any serial ports or servos so you can verify signs and ranges first.
  2. Real Hardware Mode (``--arm --left-port ... --right-port ...``): connects to dual
     LeRobot ``SO101Follower`` arms (Feetech STS3215 servos).
  3. Joint Speed Limits: default ``--max-speed 0.50`` rad/s, hard ceiling ``1.00`` rad/s
     (per-step delta strictly clamped to ``max_speed * dt`` at 50 Hz).
  4. Soft-Start Cosine Ramp: on connect or re-arm, reads *actual* current joint angles
     from the physical motors and smoothly ramps (<= 0.50 rad/s, cosine easing) to the
     browser target over 1.5 s — never commands raw single-step jumps.
  5. 300 ms Watchdog Heartbeat: if no valid packet arrives for > 0.30 s (or
     ``enable: false`` / ``estop: true``), holds current safe joint angles and zeroes
     ``base_vel``.
  6. Drop-Proof Park Before Disabling Torque (``try / except / finally`` + ``SIGINT`` /
     ``SIGTERM``): reads *actual* joint positions, opens grippers gently, interpolates
     both arms smoothly back to a safe resting/park pose in bounded steps (<= 0.50 rad/s),
     and only THEN disconnects / disables torque.
  7. Thermal Idle Protection: if a gripper stays hard-clamped during extended idle
     (> 20 s without arm motion), gently backs off squeeze force and logs a warning.

Example (Dry-Run first — safe without hardware):
    python scripts/xlerobot_ws_bridge.py

Example (Real Dual SO-101 Hardware):
    python scripts/xlerobot_ws_bridge.py --arm --left-port /dev/ttyACM0 --right-port /dev/ttyACM1
    python scripts/xlerobot_ws_bridge.py --arm --left-port COM3 --right-port COM4 --max-speed 0.50
"""

from __future__ import annotations

import argparse
import asyncio
import json
import logging
import math
import signal
import sys
import time
from dataclasses import dataclass, field
from typing import Any

# ---------------------------------------------------------------------------
# Constants & SO-101 Kinematic / Safety Limits (matching xlerobot.js / so101.xml)
# ---------------------------------------------------------------------------
DEFAULT_MAX_SPEED_RAD_S = 0.50
HARD_MAX_SPEED_CEILING_RAD_S = 1.00
PARK_MAX_SPEED_RAD_S = 0.50
SOFT_START_MAX_SPEED_RAD_S = 0.50
DEFAULT_RAMP_DURATION_S = 1.50
DEFAULT_WATCHDOG_TIMEOUT_S = 0.30
DEFAULT_CONTROL_HZ = 50.0
DEFAULT_DRY_RUN_PRINT_HZ = 5.0
DEFAULT_IDLE_GRIP_TIMEOUT_S = 20.0

SO101_JOINT_NAMES: tuple[str, ...] = (
    "shoulder_pan.pos",
    "shoulder_lift.pos",
    "elbow_flex.pos",
    "wrist_flex.pos",
    "wrist_roll.pos",
    "gripper.pos",
)

# Joint limits in radians (j1..j5 from MuJoCo Menagerie so101.xml; j6 gripper 0.24..1.06 rad)
JOINT_LIMITS_RAD: tuple[tuple[float, float], ...] = (
    (-1.91986, 1.91986),  # j1: shoulder_pan
    (-1.74533, 1.74533),  # j2: shoulder_lift
    (-1.69000, 1.69000),  # j3: elbow_flex
    (-1.65806, 1.65806),  # j4: wrist_flex
    (-2.74385, 2.84121),  # j5: wrist_roll
    (0.24000, 1.06000),   # j6: gripper (0.24 = closed, 1.06 = open)
)

GRIPPER_MIN_RAD = JOINT_LIMITS_RAD[5][0]
GRIPPER_MAX_RAD = JOINT_LIMITS_RAD[5][1]
GRIPPER_CLAMPED_THRESHOLD_RAD = 0.38
GRIPPER_THERMAL_BACKOFF_TARGET_RAD = 0.48

# Safe folded resting/park pose (radians): tucked close to base, gripper gently open
SAFE_PARK_POSE_RAD: tuple[float, ...] = (0.0, -1.35, 1.35, 0.35, 0.0, 0.90)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    datefmt="%H:%M:%S",
)
log = logging.getLogger("xlerobot_bridge")


# ---------------------------------------------------------------------------
# Math & Unit Conversion Helpers
# ---------------------------------------------------------------------------
def clamp(val: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, val))


def clamp_joints(q: list[float] | tuple[float, ...]) -> list[float]:
    if len(q) != 6:
        raise ValueError(f"Expected 6 joint values, got {len(q)}")
    out: list[float] = []
    for val, (lo, hi) in zip(q, JOINT_LIMITS_RAD):
        fval = float(val)
        if not math.isfinite(fval):
            raise ValueError(f"Non-finite joint value: {val}")
        out.append(clamp(fval, lo, hi))
    return out


def step_toward(current: list[float], target: list[float], max_step: float) -> list[float]:
    """Advance each joint toward target with strict per-step velocity bound."""
    out: list[float] = []
    for cur, tgt, (lo, hi) in zip(current, target, JOINT_LIMITS_RAD):
        delta = clamp(tgt - cur, -max_step, max_step)
        out.append(clamp(cur + delta, lo, hi))
    return out


def rad_to_so101_action(q_rad: list[float]) -> dict[str, float]:
    """Convert 6-DOF radians to LeRobot SO101Follower action dict (use_degrees=True).

    Joints 1..5 are sent in degrees; gripper (j6 in [0.24, 1.06] rad) is mapped to [0, 100].
    """
    q = clamp_joints(q_rad)
    grip_norm = (q[5] - GRIPPER_MIN_RAD) / (GRIPPER_MAX_RAD - GRIPPER_MIN_RAD)
    grip_pct = clamp(grip_norm * 100.0, 0.0, 100.0)
    return {
        SO101_JOINT_NAMES[0]: math.degrees(q[0]),
        SO101_JOINT_NAMES[1]: math.degrees(q[1]),
        SO101_JOINT_NAMES[2]: math.degrees(q[2]),
        SO101_JOINT_NAMES[3]: math.degrees(q[3]),
        SO101_JOINT_NAMES[4]: math.degrees(q[4]),
        SO101_JOINT_NAMES[5]: grip_pct,
    }


def so101_obs_to_rad(obs: dict[str, Any], fallback: list[float]) -> list[float]:
    """Convert LeRobot SO101Follower observation dict (use_degrees=True) back to radians."""
    out = list(fallback)
    for i in range(5):
        key = SO101_JOINT_NAMES[i]
        if key in obs and math.isfinite(float(obs[key])):
            lo, hi = JOINT_LIMITS_RAD[i]
            out[i] = clamp(math.radians(float(obs[key])), lo, hi)
    gkey = SO101_JOINT_NAMES[5]
    if gkey in obs and math.isfinite(float(obs[gkey])):
        grip_pct = clamp(float(obs[gkey]), 0.0, 100.0)
        out[5] = GRIPPER_MIN_RAD + (grip_pct / 100.0) * (GRIPPER_MAX_RAD - GRIPPER_MIN_RAD)
    return out


# ---------------------------------------------------------------------------
# Hardware Arm Wrapper (Dry-Run Virtual Arm or Physical LeRobot SO101Follower)
# ---------------------------------------------------------------------------
class ArmBackend:
    """Unified interface for a dry-run virtual arm or a real LeRobot SO101Follower."""

    def __init__(self, name: str, port: str | None, robot_id: str, dry_run: bool) -> None:
        self.name = name
        self.port = port
        self.robot_id = robot_id
        self.dry_run = dry_run
        self._robot: Any = None
        self.connected: bool = False
        self.current_q: list[float] = list(SAFE_PARK_POSE_RAD)

    def connect(self) -> None:
        if self.dry_run or not self.port:
            self.connected = True
            self.current_q = list(SAFE_PARK_POSE_RAD)
            return

        try:
            from lerobot.robots.so101_follower import SO101Follower, SO101FollowerConfig
        except ImportError as exc:
            raise RuntimeError(
                "Missing 'lerobot' package for real hardware mode.\n"
                "Install with:\n"
                '    pip install "lerobot[feetech]" websockets\n'
                "Or run in --dry-run mode first (no hardware libraries required)."
            ) from exc

        log.info("[%s] Connecting to physical SO-101 on port %s (id=%s)...", self.name, self.port, self.robot_id)
        cfg = SO101FollowerConfig(port=self.port, id=self.robot_id, use_degrees=True)
        robot = SO101Follower(cfg)
        robot.connect(calibrate=False)
        self._robot = robot
        self.connected = True
        self.current_q = self.read_actual_joints()
        log.info(
            "[%s] Connected. Actual joints (rad): %s",
            self.name,
            [round(v, 3) for v in self.current_q],
        )

    def read_actual_joints(self) -> list[float]:
        if self.dry_run or self._robot is None:
            return list(self.current_q)
        try:
            obs = self._robot.get_observation()
            self.current_q = so101_obs_to_rad(obs, self.current_q)
        except Exception as exc:
            log.warning("[%s] Failed reading observation (%s); using last known pose.", self.name, exc)
        return list(self.current_q)

    def send_joints(self, q_rad: list[float]) -> None:
        q = clamp_joints(q_rad)
        self.current_q = q
        if self.dry_run or self._robot is None:
            return
        self._robot.send_action(rad_to_so101_action(q))

    def park_and_disconnect(self, control_hz: float = DEFAULT_CONTROL_HZ) -> None:
        """Drop-proof teardown: read actual joints, open gripper gently, smoothly park <= 0.50 rad/s, THEN disconnect."""
        if not self.connected:
            return

        if self.dry_run or self._robot is None:
            self.connected = False
            return

        dt = 1.0 / control_hz
        max_step = PARK_MAX_SPEED_RAD_S * dt

        try:
            actual = self.read_actual_joints()
            log.info(
                "[%s] Drop-proof park starting from actual joints (rad): %s",
                self.name,
                [round(v, 3) for v in actual],
            )

            # Step 1: Gently open gripper first to protect servo & release any held object safely
            open_target = list(actual)
            open_target[5] = SAFE_PARK_POSE_RAD[5]
            cmd = list(actual)
            grip_delta = abs(open_target[5] - cmd[5])
            if grip_delta > 0.02:
                grip_steps = max(1, int(math.ceil(grip_delta / max_step)))
                for i in range(1, grip_steps + 1):
                    u = i / grip_steps
                    ease = 0.5 * (1.0 - math.cos(math.pi * u))
                    interp = [
                        cmd[j] if j < 5 else actual[5] + (open_target[5] - actual[5]) * ease
                        for j in range(6)
                    ]
                    cmd = step_toward(cmd, interp, max_step)
                    self.send_joints(cmd)
                    time.sleep(dt)

            # Step 2: Smooth cosine-eased park to SAFE_PARK_POSE_RAD (bounded <= 0.50 rad/s)
            park_start = list(cmd)
            park_target = list(SAFE_PARK_POSE_RAD)
            max_joint_dist = max(abs(t - s) for s, t in zip(park_start, park_target))
            # Cosine easing has peak velocity (pi/2) * (dist / T); set T so peak speed <= PARK_MAX_SPEED_RAD_S
            duration = max(0.5, (max_joint_dist * (math.pi / 2.0)) / PARK_MAX_SPEED_RAD_S)
            total_steps = max(1, int(math.ceil(duration * control_hz)))
            for i in range(1, total_steps + 1):
                u = i / total_steps
                ease = 0.5 * (1.0 - math.cos(math.pi * u))
                interp = [s + (t - s) * ease for s, t in zip(park_start, park_target)]
                cmd = step_toward(cmd, interp, max_step)
                self.send_joints(cmd)
                time.sleep(dt)

            log.info("[%s] Safe park pose reached. Disconnecting robot & releasing torque.", self.name)
        except Exception as exc:
            log.error("[%s] Error during drop-proof park: %s", self.name, exc)
        finally:
            try:
                if self._robot is not None:
                    self._robot.disconnect()
            except Exception as exc:
                log.error("[%s] Error during robot.disconnect(): %s", self.name, exc)
            self._robot = None
            self.connected = False


# ---------------------------------------------------------------------------
# Safety Controller & Bridge State
# ---------------------------------------------------------------------------
@dataclass
class ThermalMonitor:
    """Tracks extended idle clamping on a gripper and gently backs off squeeze force."""

    last_motion_mono: float = field(default_factory=time.monotonic)
    last_q: list[float] = field(default_factory=lambda: list(SAFE_PARK_POSE_RAD))
    clamped_since_mono: float | None = None
    backed_off: bool = False

    def apply(self, arm_name: str, q_target: list[float], now: float, timeout_s: float) -> list[float]:
        out = list(q_target)
        motion = max(abs(a - b) for a, b in zip(out, self.last_q))
        if motion > 0.015:
            self.last_motion_mono = now
            self.last_q = list(out)
            self.backed_off = False

        if out[5] < GRIPPER_CLAMPED_THRESHOLD_RAD:
            if self.clamped_since_mono is None:
                self.clamped_since_mono = now
            idle_clamped_s = now - max(self.clamped_since_mono, self.last_motion_mono)
            if idle_clamped_s > timeout_s:
                if not self.backed_off:
                    log.warning(
                        "[%s] Thermal idle protection: gripper hard-clamped for %.1fs without motion — "
                        "gently backing off squeeze to %.2f rad.",
                        arm_name,
                        idle_clamped_s,
                        GRIPPER_THERMAL_BACKOFF_TARGET_RAD,
                    )
                    self.backed_off = True
                out[5] = max(out[5], GRIPPER_THERMAL_BACKOFF_TARGET_RAD)
        else:
            self.clamped_since_mono = None
            self.backed_off = False

        return out


@dataclass
class BridgeState:
    target_left: list[float] = field(default_factory=lambda: list(SAFE_PARK_POSE_RAD))
    target_right: list[float] = field(default_factory=lambda: list(SAFE_PARK_POSE_RAD))
    base_vel: list[float] = field(default_factory=lambda: [0.0, 0.0, 0.0])
    last_packet_mono: float = 0.0
    browser_enable: bool = False
    estop_active: bool = False
    client_connected: bool = False

    # Soft-start cosine ramp state
    armed: bool = False
    ramp_active: bool = False
    ramp_start_mono: float = 0.0
    ramp_start_left: list[float] = field(default_factory=lambda: list(SAFE_PARK_POSE_RAD))
    ramp_start_right: list[float] = field(default_factory=lambda: list(SAFE_PARK_POSE_RAD))

    thermal_left: ThermalMonitor = field(default_factory=ThermalMonitor)
    thermal_right: ThermalMonitor = field(default_factory=ThermalMonitor)


class XLeRobotBridgeServer:
    def __init__(self, args: argparse.Namespace) -> None:
        self.args = args
        self.dry_run: bool = not args.arm

        # Enforce mandatory speed ceiling
        if args.max_speed > HARD_MAX_SPEED_CEILING_RAD_S:
            log.warning(
                "--max-speed %.2f rad/s exceeds hard ceiling %.2f rad/s; clamping to %.2f rad/s.",
                args.max_speed,
                HARD_MAX_SPEED_CEILING_RAD_S,
                HARD_MAX_SPEED_CEILING_RAD_S,
            )
            self.max_speed = HARD_MAX_SPEED_CEILING_RAD_S
        elif args.max_speed <= 0.0:
            raise ValueError("--max-speed must be positive")
        else:
            self.max_speed = float(args.max_speed)

        self.control_hz = float(args.control_hz)
        self.ramp_duration = max(0.5, float(args.ramp_duration))
        self.watchdog_timeout = max(0.05, float(args.watchdog_timeout))
        self.idle_grip_timeout = max(5.0, float(args.idle_grip_timeout))

        self.left_arm = ArmBackend("LEFT", args.left_port, args.left_id, self.dry_run)
        self.right_arm = ArmBackend("RIGHT", args.right_port, args.right_id, self.dry_run)
        self.state = BridgeState()
        self.stop_event = asyncio.Event()
        self._active_ws: Any = None

    def connect_hardware(self) -> None:
        if self.dry_run:
            log.info("Starting in --dry-run mode (no motors will be touched).")
            self.left_arm.connect()
            self.right_arm.connect()
            return

        if not self.args.left_port and not self.args.right_port:
            raise ValueError(
                "Real hardware mode (--arm) requires at least --left-port or --right-port "
                "(e.g. --left-port /dev/ttyACM0 --right-port /dev/ttyACM1)."
            )
        if self.args.left_port:
            self.left_arm.connect()
        else:
            log.warning("No --left-port specified; LEFT arm will run in virtual dry-run mode.")
            self.left_arm.dry_run = True
            self.left_arm.connect()

        if self.args.right_port:
            self.right_arm.connect()
        else:
            log.warning("No --right-port specified; RIGHT arm will run in virtual dry-run mode.")
            self.right_arm.dry_run = True
            self.right_arm.connect()

        # Sync initial targets to actual hardware pose
        self.state.target_left = list(self.left_arm.current_q)
        self.state.target_right = list(self.right_arm.current_q)

    def park_and_disconnect_all(self) -> None:
        log.info("Shutting down bridge — executing drop-proof park on all connected arms...")
        self.left_arm.park_and_disconnect(self.control_hz)
        self.right_arm.park_and_disconnect(self.control_hz)

    def _begin_soft_start(self, now: float) -> None:
        actual_l = self.left_arm.read_actual_joints()
        actual_r = self.right_arm.read_actual_joints()
        self.state.ramp_start_left = actual_l
        self.state.ramp_start_right = actual_r
        self.state.ramp_start_mono = now
        self.state.ramp_active = True
        self.state.armed = True
        log.info(
            "Soft-start cosine ramp engaged (%.2fs, <= %.2f rad/s) from actual joints.",
            self.ramp_duration,
            min(self.max_speed, SOFT_START_MAX_SPEED_RAD_S),
        )

    def _disarm(self, reason: str) -> None:
        if self.state.armed:
            log.warning("Disarmed (%s) — holding safe joint angles and zeroing base_vel.", reason)
        self.state.armed = False
        self.state.ramp_active = False
        self.state.base_vel = [0.0, 0.0, 0.0]

    async def ws_handler(self, websocket: Any) -> None:
        peer = getattr(websocket, "remote_address", "unknown")
        if self._active_ws is not None:
            log.warning("Rejecting second client %s (already serving one teleop client).", peer)
            await websocket.close(code=1013, reason="Single teleop client already connected")
            return

        self._active_ws = websocket
        self.state.client_connected = True
        self.state.browser_enable = False
        self.state.estop_active = False
        self.state.last_packet_mono = 0.0
        log.info("Browser client connected from %s", peer)

        try:
            async for raw in websocket:
                if not isinstance(raw, (str, bytes)):
                    continue
                try:
                    msg = json.loads(raw)
                except json.JSONDecodeError:
                    continue
                if not isinstance(msg, dict):
                    continue

                now = time.monotonic()

                if msg.get("estop") is True:
                    self.state.estop_active = True
                    self.state.browser_enable = False
                    self.state.base_vel = [0.0, 0.0, 0.0]
                    self._disarm("Browser E-STOP")
                    continue

                enable = bool(msg.get("enable", False))
                self.state.browser_enable = enable
                if not enable:
                    self.state.base_vel = [0.0, 0.0, 0.0]
                    self._disarm("enable=false")
                    continue

                # Valid armed packet received -> clear estop and update targets
                self.state.estop_active = False
                self.state.last_packet_mono = now

                if "left_q" in msg and isinstance(msg["left_q"], list) and len(msg["left_q"]) == 6:
                    try:
                        self.state.target_left = clamp_joints(msg["left_q"])
                    except ValueError:
                        pass
                if "right_q" in msg and isinstance(msg["right_q"], list) and len(msg["right_q"]) == 6:
                    try:
                        self.state.target_right = clamp_joints(msg["right_q"])
                    except ValueError:
                        pass
                if "base_vel" in msg and isinstance(msg["base_vel"], list) and len(msg["base_vel"]) == 3:
                    try:
                        bv = [float(v) for v in msg["base_vel"]]
                        if all(math.isfinite(v) for v in bv):
                            self.state.base_vel = [
                                clamp(bv[0], -0.5, 0.5),
                                clamp(bv[1], -0.5, 0.5),
                                clamp(bv[2], -1.5, 1.5),
                            ]
                    except (TypeError, ValueError):
                        pass
        except Exception as exc:
            log.info("WebSocket session ended (%s): %s", peer, exc)
        finally:
            self._active_ws = None
            self.state.client_connected = False
            self.state.browser_enable = False
            self._disarm("Client disconnected")
            log.info("Browser client disconnected (%s)", peer)

    async def control_loop(self) -> None:
        dt = 1.0 / self.control_hz
        next_tick = time.monotonic()
        last_print = 0.0
        print_interval = 1.0 / DEFAULT_DRY_RUN_PRINT_HZ

        while not self.stop_event.is_set():
            now = time.monotonic()

            watchdog_ok = (
                self.state.client_connected
                and self.state.browser_enable
                and not self.state.estop_active
                and (now - self.state.last_packet_mono) <= self.watchdog_timeout
            )

            status_label = "IDLE"
            if self.state.estop_active:
                status_label = "E-STOP"
                self._disarm("E-STOP")
            elif not watchdog_ok:
                if self.state.armed:
                    self._disarm(f"Watchdog > {self.watchdog_timeout:.2f}s")
                status_label = "WATCHDOG-HOLD" if self.state.client_connected else "WAITING"
            else:
                if not self.state.armed:
                    self._begin_soft_start(now)

                # Apply thermal idle protection on clamped grippers
                tgt_l = self.state.thermal_left.apply(
                    "LEFT", self.state.target_left, now, self.idle_grip_timeout
                )
                tgt_r = self.state.thermal_right.apply(
                    "RIGHT", self.state.target_right, now, self.idle_grip_timeout
                )

                if self.state.ramp_active:
                    u = clamp((now - self.state.ramp_start_mono) / self.ramp_duration, 0.0, 1.0)
                    ease = 0.5 * (1.0 - math.cos(math.pi * u))
                    desired_l = [s + (t - s) * ease for s, t in zip(self.state.ramp_start_left, tgt_l)]
                    desired_r = [s + (t - s) * ease for s, t in zip(self.state.ramp_start_right, tgt_r)]
                    step_limit = min(self.max_speed, SOFT_START_MAX_SPEED_RAD_S) * dt
                    status_label = f"RAMP {int(u * 100)}%"
                    if u >= 1.0:
                        self.state.ramp_active = False
                        log.info("Soft-start ramp complete — live tracking active (<= %.2f rad/s).", self.max_speed)
                else:
                    desired_l = tgt_l
                    desired_r = tgt_r
                    step_limit = self.max_speed * dt
                    status_label = "ARMED"

                cmd_l = step_toward(self.left_arm.current_q, desired_l, step_limit)
                cmd_r = step_toward(self.right_arm.current_q, desired_r, step_limit)
                self.left_arm.send_joints(cmd_l)
                self.right_arm.send_joints(cmd_r)

            if self.dry_run and (now - last_print) >= print_interval:
                last_print = now
                lq = [round(v, 3) for v in self.left_arm.current_q]
                rq = [round(v, 3) for v in self.right_arm.current_q]
                bv = [round(v, 2) for v in self.state.base_vel]
                log.info("[DRY-RUN | %-13s] L=%s  R=%s  base=%s", status_label, lq, rq, bv)

            next_tick += dt
            sleep_s = next_tick - time.monotonic()
            if sleep_s > 0:
                await asyncio.sleep(sleep_s)
            else:
                next_tick = time.monotonic()
                await asyncio.sleep(0)

    async def run(self) -> None:
        try:
            import websockets
        except ImportError as exc:
            raise RuntimeError(
                "Missing 'websockets' package.\n"
                "Install with:\n"
                "    pip install websockets"
            ) from exc

        loop = asyncio.get_running_loop()

        def _handle_signal(sig_name: str) -> None:
            if not self.stop_event.is_set():
                log.info("Received %s — initiating drop-proof park & shutdown...", sig_name)
                self.stop_event.set()

        for sig in (signal.SIGINT, signal.SIGTERM):
            try:
                loop.add_signal_handler(sig, _handle_signal, sig.name)
            except NotImplementedError:
                # Windows event loop fallback
                signal.signal(sig, lambda _s, _f, name=sig.name: loop.call_soon_threadsafe(_handle_signal, name))

        self.connect_hardware()

        mode_str = "DRY-RUN (no motors)" if self.dry_run else "REAL HARDWARE (ARMED)"
        log.info(
            "XLeRobot WebSocket Bridge listening on ws://%s:%d  [%s | max_speed=%.2f rad/s | watchdog=%.0f ms]",
            self.args.host,
            self.args.port,
            mode_str,
            self.max_speed,
            self.watchdog_timeout * 1000.0,
        )

        control_task = asyncio.create_task(self.control_loop())
        try:
            async with websockets.serve(self.ws_handler, self.args.host, self.args.port):
                await self.stop_event.wait()
        finally:
            self.stop_event.set()
            control_task.cancel()
            try:
                await control_task
            except asyncio.CancelledError:
                pass
            self.park_and_disconnect_all()


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Safe WebSocket bridge between xlerobot.html and physical dual SO-101 XLeRobot arms."
    )
    parser.add_argument("--host", default="127.0.0.1", help="WebSocket bind host (default: 127.0.0.1)")
    parser.add_argument("--port", type=int, default=8765, help="WebSocket bind port (default: 8765)")
    parser.add_argument(
        "--dry-run",
        action="store_true",
        default=True,
        help="Print live incoming joint/base telemetry at 5 Hz without touching motors (default).",
    )
    parser.add_argument(
        "--arm",
        action="store_true",
        default=False,
        help="Enable REAL physical SO-101 hardware control (overrides --dry-run).",
    )
    parser.add_argument("--left-port", default=None, help="Serial port for Left SO-101 (e.g. /dev/ttyACM0 or COM3)")
    parser.add_argument("--right-port", default=None, help="Serial port for Right SO-101 (e.g. /dev/ttyACM1 or COM4)")
    parser.add_argument("--left-id", default="xlerobot_left", help="LeRobot calibration ID for Left arm")
    parser.add_argument("--right-id", default="xlerobot_right", help="LeRobot calibration ID for Right arm")
    parser.add_argument(
        "--max-speed",
        type=float,
        default=DEFAULT_MAX_SPEED_RAD_S,
        help=f"Max joint speed in rad/s (default: {DEFAULT_MAX_SPEED_RAD_S:.2f}, hard ceiling: {HARD_MAX_SPEED_CEILING_RAD_S:.2f})",
    )
    parser.add_argument(
        "--ramp-duration",
        type=float,
        default=DEFAULT_RAMP_DURATION_S,
        help=f"Soft-start cosine ramp duration in seconds (default: {DEFAULT_RAMP_DURATION_S:.2f})",
    )
    parser.add_argument(
        "--watchdog-timeout",
        type=float,
        default=DEFAULT_WATCHDOG_TIMEOUT_S,
        help=f"Watchdog heartbeat timeout in seconds (default: {DEFAULT_WATCHDOG_TIMEOUT_S:.2f})",
    )
    parser.add_argument(
        "--control-hz",
        type=float,
        default=DEFAULT_CONTROL_HZ,
        help=f"Motor control loop frequency in Hz (default: {DEFAULT_CONTROL_HZ:.0f})",
    )
    parser.add_argument(
        "--idle-grip-timeout",
        type=float,
        default=DEFAULT_IDLE_GRIP_TIMEOUT_S,
        help=f"Thermal idle protection backoff delay in seconds (default: {DEFAULT_IDLE_GRIP_TIMEOUT_S:.0f})",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    server = XLeRobotBridgeServer(args)
    try:
        asyncio.run(server.run())
        return 0
    except KeyboardInterrupt:
        return 0
    except Exception as exc:
        log.error("%s", exc)
        return 1


if __name__ == "__main__":
    sys.exit(main())
