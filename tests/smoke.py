"""Browser smoke test for the CAVEDU Physical AI Playground.

Serves the repo over HTTP from the repo root and loads every page with
Playwright's bundled Chromium, failing on any uncaught page error.

Setup (once):
    pip install playwright
    playwright install chromium

Usage:
    python tests/smoke.py [--port 8137] [--screenshots]

With --screenshots, full-page screenshots are saved under test-results/.
Exit code is non-zero if any page raises an uncaught error, a required
element is missing, or a page fails to load.
"""

import argparse
import sys
import threading
import time
import urllib.request
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

# (page path, CSS selector that must be present after load)
STANDALONE_PAGES = [
    ("index.html", ".tile"),
    ("so101.html", "#overlay-load"),
    ("photo-cfd.html", "#run"),
    ("vla.html", "#run"),
    ("vla-adapter.html", "main h2"),
    ("thermal.html", "#play"),
    ("thermal3d.html", "#start"),
    ("hand.html", "#camera"),
    ("engineering.html", "#generate"),
    ("soft-grasping.html", "#lift"),
    ("lab01.html", "#run"),
    ("microduck.html", "#push"),
    ("quadruped.html", "#push"),
    ("bimanual.html", "#play"),
    ("tactile.html", "#play"),
    ("quadrotor.html", "#play"),
    ("dexterous-hand.html", "#scene"),
    ("gemini-robotics.html", "#run"),
    ("umi.html", "#record"),
    ("in-context.html", "#run"),
    ("humanoid-arena.html", "#run"),
    ("industrial-arms.html", "#scene"),
    ("simready-pipeline.html", "#drop-test"),
    ("leisaac-hub.html", "#run"),
    ("world-models.html", "#run"),
    ("parallel-rl.html", ""),  # 256-duck WebGL page can stall headless renderer; load+errors only
    ("beat-party.html", "#play-beat"),
    ("xlerobot.html", "#camera"),
    ("mug-haptics.html", "#btn-webcam"),
    ("perception-grasp.html", "#btn-grasp"),
    ("live-vlm.html", "#btn-webcam"),
    ("vss-agent.html", "#btn-search"),
    ("jetson-edge-loop.html", "#lat-slider"),
    ("jetbot-race.html", "#btn-auto"),
    ("sensor-fusion.html", "#sf-canvas"),
    ("groot-dual.html", "#btn-add-obs"),
    ("gemini-live-commander.html", "#btn-barge"),
    ("genie4-world.html", "#btn-world-setup"),
    ("mujoco-workcell.html", "#btn-run"),
    ("labs/microduck/index.html", "#play"),
    ("labs/heuristic-learning/index.html", "#hl-chart"),
    ("robotics-timeline.html", "main"),
    ("gripper-prompt.html", "#btnRun"),
    ("rcx-easter-egg.html", "#rcx-screen"),
    ("worldforge/index.html", "#generate"),
]

# lab.html experiments (generic lab shell, driven by ?id=...)
LAB_IDS = ["arm", "slam", "fleet", "learn", "data",
           "drive", "human", "drone", "gap", "factory"]

# WorldForge Asset Studio controls (P1 regression: these ids must exist
# and be readable by worldforge/assets.js).
WORLDFORGE_ASSET_IDS = [
    "#assetFriction", "#assetCollider", "#assetHeight", "#assetMass",
    "#assetBounce", "#assetDrop", "#assetSpawn", "#assetExport",
    "#assetCup", "#assetStatus",
]


def serve_forever(server):
    server.serve_forever()


def wait_for_server(url, timeout=10):
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=2) as resp:
                if resp.status == 200:
                    return True
        except Exception:
            time.sleep(0.2)
    return False


def check_page(page, url, selector=None, clicks=(), label=None):
    """Load one page, collect uncaught errors, optionally click controls."""
    label = label or url
    errors = []
    handler = lambda exc: errors.append(str(exc))
    page.on("pageerror", handler)
    try:
        page.goto(url, wait_until="domcontentloaded", timeout=30000)
        if selector:
            page.wait_for_selector(selector, timeout=15000, state="attached")
        page.wait_for_timeout(800)
        for button in clicks:
            locator = page.locator(button)
            if locator.count():
                locator.first.click(timeout=5000)
                page.wait_for_timeout(150)
    except Exception as exc:
        errors.append(f"timeout/nav error on {label}: {exc}")
    finally:
        page.remove_listener("pageerror", handler)
    return errors


def check_p0_behaviors(browser, base, disable_webgl=False):
    """Verify PA0-A (Photo-to-CFD), PA0-B (Parallel RL), PA0-C (Sim2Real gap)."""
    failures = []
    mode_name = "no-webgl" if disable_webgl else "webgl"
    ctx = browser.new_context(viewport={"width": 1440, "height": 900})
    errors = []

    def new_tracked_page():
        pg = ctx.new_page()
        pg.on("pageerror", lambda exc: errors.append(str(exc)))
        return pg

    try:
        # PA0-A: Photo-to-CFD must step, pause, and resume even without WebGL
        page = new_tracked_page()
        page.goto(f"{base}/photo-cfd.html", wait_until="domcontentloaded", timeout=30000)
        page.wait_for_selector("#run", timeout=15000)
        page.locator("#run").click(timeout=5000)
        page.wait_for_function(
            "() => { const t = document.getElementById('step-hud')?.textContent || document.getElementById('status')?.textContent || ''; const m = t.match(/(?:STEP|步數)\\s*(\\d+)/); return m && Number(m[1]) > 2; }",
            timeout=10000,
        )
        s1 = page.locator("#step-hud").inner_text()
        page.wait_for_timeout(400)
        s2 = page.locator("#step-hud").inner_text()
        if s1 == s2:
            failures.append(f"[{mode_name}] photo-cfd.html: step did not advance after #run ({s1})")
        page.locator("#pause").click(timeout=5000)
        p1 = page.locator("#step-hud").inner_text()
        page.wait_for_timeout(400)
        p2 = page.locator("#step-hud").inner_text()
        if p1 != p2:
            failures.append(f"[{mode_name}] photo-cfd.html: step changed while paused ({p1} -> {p2})")
        page.close()

        # PA0-B: Parallel RL must advance Gen > 1 and reset to Gen 1 without uncaught error.
        # In headless Chromium with software WebGL (SwiftShader), 256 instanced ducks +
        # 2048x2048 shadow maps can stall the renderer thread; exercise the full interactive
        # Gen loop in --disable-webgl mode (where the 2D fallback runs smoothly).
        if disable_webgl:
            page = new_tracked_page()
            page.goto(f"{base}/parallel-rl.html", wait_until="domcontentloaded", timeout=30000)
            page.wait_for_selector("#run", timeout=15000)
            page.locator("#run").click(timeout=5000)
            page.wait_for_function(
                "() => { const t = document.getElementById('kpi-gen')?.textContent || ''; const m = t.match(/Gen\\s*(\\d+)/); return m && Number(m[1]) > 1; }",
                timeout=8000,
            )
            page.locator("#reset").click(timeout=5000)
            page.wait_for_function(
                "() => (document.getElementById('kpi-gen')?.textContent || '').trim() === 'Gen 1'",
                timeout=5000,
            )
            page.close()

        # PA0-C: Sim2Real gap must stay 0/3 idle, then advance to 1/3 on #lm-snap-btn
        page = new_tracked_page()
        page.goto(f"{base}/lab.html?id=gap", wait_until="domcontentloaded", timeout=30000)
        page.wait_for_selector("#lm-count", timeout=15000)
        page.wait_for_timeout(2500)
        idle_cnt = page.locator("#lm-count").inner_text().strip()
        if idle_cnt != "完成 0 / 3":
            failures.append(f"[{mode_name}] lab.html?id=gap: idle mission count was '{idle_cnt}', expected '完成 0 / 3'")
        page.locator("#lm-snap-btn").click(timeout=5000)
        page.wait_for_function(
            "() => (document.getElementById('lm-count')?.textContent || '').trim() === '完成 1 / 3'",
            timeout=5000,
        )
        page.close()
    except Exception as exc:
        failures.append(f"[{mode_name}] P0 behavior check failed: {exc}")
    finally:
        failures += [f"[{mode_name}] pageerror: {e}" for e in errors]
        ctx.close()
    return failures


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=0,
                        help="HTTP port (0 = pick a free one)")
    parser.add_argument("--screenshots", action="store_true",
                        help="save full-page screenshots under test-results/")
    args = parser.parse_args()

    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        print("playwright is not installed. Run: pip install playwright && "
              "playwright install chromium", file=sys.stderr)
        return 2

    handler = partial(SimpleHTTPRequestHandler, directory=str(ROOT))
    server = ThreadingHTTPServer(("127.0.0.1", args.port), handler)
    port = server.server_address[1]
    thread = threading.Thread(target=serve_forever, args=(server,),
                              daemon=True)
    thread.start()
    base = f"http://127.0.0.1:{port}"
    if not wait_for_server(base + "/index.html"):
        print("local HTTP server did not start", file=sys.stderr)
        return 2

    shot_dir = ROOT / "test-results"
    if args.screenshots:
        shot_dir.mkdir(exist_ok=True)

    failures = []
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(args=["--no-sandbox"])
            context = browser.new_context(viewport={"width": 1440,
                                                    "height": 900})
            page = context.new_page()

            # Landing page: all experiment cards render.
            errors = check_page(page, f"{base}/index.html", ".tile")
            tiles = page.locator(".tile").count()
            print(f"index.html: {tiles} cards, errors={errors}")
            if tiles < 20:
                failures.append(f"index.html: only {tiles} cards")
            failures += [f"index.html: {e}" for e in errors]

            # Generic lab shell, one run per experiment.
            for lab in LAB_IDS:
                errors = check_page(
                    page, f"{base}/lab.html?id={lab}", "#metrics",
                    clicks=["#action", "#toggle", "#reset"], label=lab)
                metrics = page.locator("#metrics").inner_text() \
                    .replace("\n", " | ")
                print(f"lab {lab}: {metrics} errors={errors}")
                failures += [f"lab {lab}: {e}" for e in errors]
                if args.screenshots:
                    page.screenshot(path=str(shot_dir / f"lab-{lab}.png"),
                                    full_page=True)

            # P0 behavioral checks under both normal WebGL and --disable-webgl
            failures += check_p0_behaviors(browser, base, disable_webgl=False)
            browser_nowebgl = p.chromium.launch(args=["--no-sandbox", "--disable-webgl"])
            try:
                failures += check_p0_behaviors(browser_nowebgl, base, disable_webgl=True)
            finally:
                browser_nowebgl.close()

            # Standalone pages: load cleanly, key control present.
            for idx, (path, selector) in enumerate(STANDALONE_PAGES):
                if idx > 0:
                    page.close()
                    page = context.new_page()
                errors = check_page(page, f"{base}/{path}", selector)
                print(f"{path}: ok errors={errors}")
                failures += [f"{path}: {e}" for e in errors]
                if args.screenshots:
                    name = path.replace("/", "-").replace(".html", "")
                    page.screenshot(path=str(shot_dir / f"{name}.png"),
                                    full_page=True)

            # Lab #01: all five tabs switch and the run button works
            # without throwing, even if the CDN engine is still loading
            # (lab01.js guards every control until Rapier is ready).
            errors = check_page(
                page, f"{base}/lab01.html", "#run",
                clicks=["[data-tab='fall']", "[data-tab='slope']",
                        "[data-tab='grip']", "[data-tab='wrong']",
                        "[data-tab='mesh']", "#run", "#reset"],
                label="lab01 tabs")
            print(f"lab01 tabs: ok errors={errors}")
            failures += [f"lab01 tabs: {e}" for e in errors]

            # Interactive Lab #02: strawberry is the default target, the
            # safe-force search + lift actually holds, and place releases.
            page.close()
            page = context.new_page()
            errors = check_page(page, f"{base}/soft-grasping.html", "#lift",
                                label="lab02")
            target = page.locator("#target").input_value()
            page.locator("#auto").click()
            page.wait_for_timeout(300)
            force = page.locator("#force").input_value()
            page.locator("#lift").click()
            try:
                page.wait_for_function(
                    "() => (document.getElementById('metrics')?.innerText || '').includes('成功抬升')",
                    timeout=8000,
                )
            except Exception:
                pass
            metrics = page.locator("#metrics").inner_text()
            page.locator("#place").click()
            page.wait_for_timeout(300)
            released = page.locator("#force").input_value()
            print(f"lab02: target={target} auto-force={force} "
                  f"metrics={metrics!r} released-force={released} "
                  f"errors={errors}")
            if target != "berry":
                failures.append(f"lab02: default target is {target}")
            if "成功抬升" not in metrics:
                failures.append(f"lab02: lift did not hold: {metrics}")
            if released != "0":
                failures.append(f"lab02: place did not release: {released}")
            failures += [f"lab02: {e}" for e in errors]

            # WorldForge Asset Studio regression check (P1): every id that
            # assets.js reads must exist and be readable in the live DOM.
            page.goto(f"{base}/worldforge/index.html",
                      wait_until="load", timeout=30000)
            page.wait_for_timeout(700)
            missing = []
            for sel in WORLDFORGE_ASSET_IDS:
                if page.locator(sel).count() == 0:
                    missing.append(sel)
            # Reading .value through the same lookups assets.js uses.
            values = page.evaluate(
                "() => ({friction: document.getElementById('assetFriction')"
                ".value, collider: document.getElementById('assetCollider')"
                ".value})")
            print(f"worldforge asset panel: {values} missing={missing}")
            if missing:
                failures.append(
                    f"worldforge asset panel missing: {missing}")
            if values["friction"] in (None, "") or \
                    values["collider"] not in ("compound", "box", "hull"):
                failures.append(
                    f"worldforge asset panel unreadable: {values}")

            browser.close()
    finally:
        server.shutdown()
        server.server_close()

    if failures:
        print(f"\nSMOKE FAILED: {len(failures)} problem(s)")
        for failure in failures:
            print(" -", failure)
        return 1
    print("\nSMOKE PASSED")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
