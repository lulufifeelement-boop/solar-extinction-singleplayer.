#!/usr/bin/env python3
"""Playwright smoke test for the self-contained v0.4 art-pass build.

Install: pip install playwright && playwright install chromium
Run from the project root: python tests/browser_smoke_test.py
"""
from pathlib import Path
import json
import shutil
import os
import sys
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
KEY = "solar-extinction-save-v02"


def inline_document(storage, test_mode=False):
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    css = (ROOT / "src/styles.css").read_text(encoding="utf-8")
    js = (ROOT / "src/main.js").read_text(encoding="utf-8")
    html = html.replace('<link rel="stylesheet" href="./src/styles.css" />', f"<style>{css}</style>")
    html = html.replace('  <link rel="manifest" href="./manifest.webmanifest" />', "")
    storage_json = json.dumps(storage)
    mode_script = '<script>window.__SE_TEST_MODE__=true;</script>' if test_mode else ''
    boot = (
        mode_script + '<script>Object.defineProperty(window,"localStorage",{value:{data:' + storage_json +
        ',getItem(k){return this.data[k]??null},setItem(k,v){this.data[k]=String(v)},'
        'removeItem(k){delete this.data[k]}},configurable:true});</script>'
        '<script>' + js + '</script>'
    )
    html = html.replace('<script src="./src/main.js"></script>', boot)
    html = html.replace("  <script>if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('./sw.js').catch(() => {});</script>", "")
    return html


def main():
    errors = []
    with sync_playwright() as p:
        if sys.platform.startswith("linux") and not os.environ.get("DISPLAY"):
            raise SystemExit("WebGL2 smoke test needs a display on Linux. Run: xvfb-run -a python tests/browser_smoke_test.py")
        launch_options = {
            "headless": False,
            "args": [
                "--no-sandbox", "--ignore-gpu-blocklist", "--enable-webgl",
                "--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader",
            ],
        }
        system_chromium = shutil.which("chromium") or shutil.which("chromium-browser")
        if system_chromium:
            launch_options["executable_path"] = system_chromium
        browser = p.chromium.launch(**launch_options)
        context = browser.new_context(viewport={"width": 960, "height": 600})
        page = context.new_page()
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        page.set_content(inline_document({}, test_mode=True), wait_until="load")
        assert page.locator("#game-canvas").count() == 1
        assert page.evaluate("typeof window.SolarExtinctionAgent") == "object"
        page.evaluate("window.SolarExtinctionAgent.run_local_player()")
        page.wait_for_function("!window.SolarExtinctionAgent.get_agent_status().running", timeout=45_000)
        state = page.evaluate("window.SolarExtinctionAgent.observe_game()")
        report = page.evaluate("window.SolarExtinctionAgent.get_last_run()")
        assert state["solar"]["cooled"] >= 1, state
        assert state["player"]["iceRU"] == 0, state
        assert state["resources"]["baseWater"] < 32, state
        assert all(item["result"]["status"] == "completed" for item in report), report
        page.locator("#store-open").click()
        assert page.locator(".upgrade-card").count() == 4
        page.locator("#modal-close").click()
        page.evaluate("window.SolarExtinctionAgent.save_game()")
        saved = page.evaluate("localStorage.data")
        assert KEY in saved
        page2 = context.new_page()
        page2.on("pageerror", lambda exc: errors.append("resume: " + str(exc)))
        page2.set_content(inline_document(saved, test_mode=True), wait_until="load")
        restored = page2.evaluate("window.SolarExtinctionAgent.observe_game()")
        assert restored["solar"]["cooled"] == state["solar"]["cooled"]
        assert restored["player"]["credits"] == state["player"]["credits"]
        before_pos = restored["player"]["position"]
        moved = page2.evaluate("window.SolarExtinctionAgent.move_player({x:0,z:1},0.5)")
        after_pos = moved["player"]["position"]
        assert sum((a-b)**2 for a,b in zip(before_pos, after_pos)) > 1e-7
        interaction = page2.evaluate("window.SolarExtinctionAgent.interact()")
        assert interaction["waterDelta"] > 0, interaction
        collision_page=context.new_page()
        collision_page.set_content(inline_document({},test_mode=True),wait_until="load")
        collision_page.wait_for_function("window.__SOLAR_EXTINCTION_READY__===true")
        collision_page.evaluate("window.SolarExtinctionAgent.move_player({x:1,z:0},2.0)")
        clearance=collision_page.evaluate("Math.min(...window.SolarExtinctionAgent.get_nearby_objects().solidObjects.map(o=>o.clearance))")
        assert clearance >= -0.02, clearance
        assert collision_page.evaluate("window.SolarExtinctionAgent.observe_game().resources.baseDistance") >= 4.5
        assert not errors, errors
        print("PASS: WebGL2 scene booted")
        print(f"PASS: local AI actions completed ({len(report)} steps)")
        print(f"PASS: cooled sectors {restored['solar']['cooled']}/{restored['solar']['total']}")
        print("PASS: shop, local save, fresh-page resume, movement and station interaction")
        print("PASS: collision boundary prevents walking through the station")
        print("PASS: no JavaScript page errors")
        browser.close()


if __name__ == "__main__":
    main()
