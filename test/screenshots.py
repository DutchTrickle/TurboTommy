import asyncio
from playwright.async_api import async_playwright
import sys, os
# Maakt screenshots voor docs/screenshots/v<versie>/. Gebruik: python3 test/screenshots.py 0.2
# Start eerst een webserver in de repo-map: python3 -m http.server 8123
VER = sys.argv[1] if len(sys.argv) > 1 else 'dev'
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'docs', 'screenshots', 'v' + VER) + '/'
os.makedirs(OUT, exist_ok=True)
URL = 'http://localhost:8123/index.html'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width':1340,'height':800})
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(3000)
        await pg.screenshot(path=OUT+'1-menu.png')
        await pg.click('#btnGarage'); await pg.wait_for_timeout(1500)
        await pg.screenshot(path=OUT+'2-garage.png')
        await pg.click('#btnGarageDone')
        await pg.evaluate('TT.autopilot=true; TT.startRace(); TT.step(1/60, 60*7.2)'); await pg.wait_for_timeout(400)
        await pg.screenshot(path=OUT+'3-race.png')
        await pg.evaluate('TT.step(1/60, 60*10)'); await pg.wait_for_timeout(400)
        await pg.screenshot(path=OUT+'4-race-bocht.png')
        await pg.evaluate('TT.step(1/60, 60*75)'); await pg.wait_for_timeout(800)
        await pg.screenshot(path=OUT+'5-finish.png')
        print(errs)
        await b.close()
asyncio.run(main())
