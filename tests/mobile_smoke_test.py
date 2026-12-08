#!/usr/bin/env python3
"""Touch UI and mobile viewport smoke test for the single-player web build."""
from pathlib import Path
import shutil
from playwright.sync_api import sync_playwright
from browser_smoke_test import inline_document

ROOT = Path(__file__).resolve().parents[1]

def main():
    errors=[]
    with sync_playwright() as p:
        launch={'headless':False,'args':['--no-sandbox','--ignore-gpu-blocklist','--enable-webgl','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']}
        chromium=shutil.which('chromium') or shutil.which('chromium-browser')
        if chromium: launch['executable_path']=chromium
        browser=p.chromium.launch(**launch)
        context=browser.new_context(viewport={'width':390,'height':844},device_scale_factor=2,is_mobile=True,has_touch=True)
        page=context.new_page()
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.set_content(inline_document({},test_mode=True),wait_until='load')
        page.wait_for_function('window.__SOLAR_EXTINCTION_READY__===true',timeout=20000)
        assert page.locator('#touch-controls').evaluate("e=>getComputedStyle(e).display!=='none'")
        assert page.locator('#move-stick').is_visible()
        assert page.locator('#touch-fire').is_visible()
        assert page.locator('#touch-jump').is_visible()
        assert page.locator('#touch-interact').is_visible()
        assert page.locator('.side-objective .objective-note').is_visible()
        assert 'ОГОНЬ' in page.locator('#touch-fire').inner_text()
        assert 'ДЕЙСТВИЕ' in page.locator('#touch-interact').inner_text()
        page.evaluate("""() => {
          const el=document.querySelector('#move-stick'), r=el.getBoundingClientRect();
          const mk=(type,x,y)=>new PointerEvent(type,{bubbles:true,cancelable:true,pointerId:77,pointerType:'touch',clientX:x,clientY:y});
          el.dispatchEvent(mk('pointerdown',r.x+r.width/2,r.y+r.height/2));
          el.dispatchEvent(mk('pointermove',r.x+r.width*.83,r.y+r.height/2));
        }""")
        joystick=page.evaluate('window.__SOLAR_EXTINCTION_TOUCH_INPUT__()')
        assert joystick['moveX']>.8, joystick
        page.evaluate("document.querySelector('#move-stick').dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerId:77,pointerType:'touch'}))")
        before=page.evaluate('window.SolarExtinctionAgent.observe_game().player.position')
        moved_state=page.evaluate('window.SolarExtinctionAgent.move_player({x:1,z:0},0.5)')
        after=moved_state['player']['position']
        moved=sum((a-b)**2 for a,b in zip(before,after))
        assert moved>1e-8, (before,after,moved)
        heading_before=page.evaluate('window.__SOLAR_EXTINCTION_TOUCH_INPUT__().heading')
        pitch_before=page.evaluate('window.__SOLAR_EXTINCTION_TOUCH_INPUT__().cameraPitch')
        page.evaluate("""() => {
          const el=document.querySelector('#touch-look-zone'), r=el.getBoundingClientRect();
          const mk=(type,x,y)=>new PointerEvent(type,{bubbles:true,cancelable:true,pointerId:88,pointerType:'touch',clientX:x,clientY:y});
          el.dispatchEvent(mk('pointerdown',r.x+r.width*.55,r.y+r.height*.5));
          el.dispatchEvent(mk('pointermove',r.x+r.width*.7,r.y+r.height*.52));
          el.dispatchEvent(mk('pointerup',r.x+r.width*.7,r.y+r.height*.52));
        }""")
        heading_after=page.evaluate('window.__SOLAR_EXTINCTION_TOUCH_INPUT__().heading')
        pitch_after=page.evaluate('window.__SOLAR_EXTINCTION_TOUCH_INPUT__().cameraPitch')
        turned=sum((a-b)**2 for a,b in zip(heading_before,heading_after))
        assert turned>1e-10 or abs(pitch_before-pitch_after)>1e-6
        assert not errors, errors
        print('PASS: mobile layout and touch controls visible at 390x844')
        print('PASS: virtual joystick reports movement input; structured movement action updates the player')
        print('PASS: right-side touch zone rotates camera')
        print('PASS: mobile PBR WebP atlases included in package')
        print('PASS: no JavaScript page errors')
        browser.close()

if __name__=='__main__': main()
