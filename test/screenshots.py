# Maakt screenshots voor docs/screenshots/v<versie>/. Gebruik: python3 test/screenshots.py 0.4
# Start eerst een webserver in de repo-map: python3 -m http.server 8123
import asyncio, sys, os
from playwright.async_api import async_playwright
VER = sys.argv[1] if len(sys.argv) > 1 else 'dev'
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'docs', 'screenshots', 'v' + VER) + '/'
os.makedirs(OUT, exist_ok=True)
URL = 'http://localhost:8123/index.html'

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width': 1340, 'height': 800})
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(3500)
        shot = lambda name: pg.screenshot(path=OUT + name + '.png')
        await shot('1-menu')
        for label in ('F1', 'Road', 'Endurance'):
            await pg.get_by_role('button', name=label, exact=True).click()
            await pg.wait_for_timeout(600)
            await shot('1-' + label)
        await pg.click('#preview')
        await pg.wait_for_timeout(600)
        await shot('1b-straaljager')
        await pg.click('#preview')
        await pg.click('#btnGarage'); await pg.wait_for_timeout(1500)
        await shot('2-garage')
        await pg.click('#btnGarageDone')
        await pg.evaluate('TT.setLevel(5); TT.showPicker()'); await pg.wait_for_timeout(600)
        await shot('3-kies-circuit')
        await pg.evaluate('document.getElementById("pick").hidden=true; TT.autopilot="knoppen"; TT.startRace("tommy")')
        await pg.wait_for_timeout(650)
        await shot('3b-grid')
        await pg.evaluate('TT.step(1/60, 60*4.0)'); await pg.wait_for_timeout(1500)
        await shot('4-tommy-start')
        await pg.evaluate('TT.step(1/60, 60*13)'); await pg.wait_for_timeout(1200)
        await shot('5-tommy-bocht')
        await pg.evaluate('TT.startRace("achtbaan"); let i=0; while(TT.race.player.prog < 0.47*TT.track.length && i<60*80){TT.step(1/60,1); i++;}'); await pg.wait_for_timeout(1500)
        await shot('6-achtbaan-race')
        await pg.evaluate('TT.step(1/60, 60*2.2); TT.togglePause(); document.getElementById("pause").hidden=true; const t=TT.track, q=t.at(0.57*t.length); TT.camera.position.set(q.x+60, q.y+45, q.z+70); TT.camera.lookAt(q.x, q.y, q.z);')
        await pg.wait_for_timeout(1500)
        await shot('7-achtbaan-brug')
        await pg.evaluate('TT.togglePause(); TT.step(1/60, 60*100)'); await pg.wait_for_timeout(1500)
        await shot('8-finish')
        await pg.evaluate('document.getElementById("result").hidden=true; TT.startRace("achtbaan"); TT.step(1/60, 60*7); TT.giveJet(); TT.step(1/60, 60*1.5); TT.input.fire=true; TT.step(1/60, 14); TT.input.fire=false; TT.step(1/60, 8)'); await pg.wait_for_timeout(1500)
        await shot('9-straaljager')
        await pg.evaluate('TT.startRace("eiland"); TT.step(1/60, 60*4.5)'); await pg.wait_for_timeout(2000)
        await shot('10-eiland-start')
        await pg.evaluate('let i=0; while(TT.race.player.prog < 0.62*TT.track.length && i<60*120){TT.step(1/60,1); i++;}'); await pg.wait_for_timeout(1500)
        await shot('11-eiland-vulkaan')
        await pg.evaluate('TT.togglePause(); document.getElementById("pause").hidden=true; TT.camera.position.set(620, 260, 520); TT.camera.lookAt(0, 20, 0);'); await pg.wait_for_timeout(1500)
        await shot('12-eiland-lucht')
        print(errs)
        await b.close()

asyncio.run(main())
