# Balans-test: computerbesturing (zacht en met hele knopdrukken) vs. helemaal niet sturen.
# Start eerst: python3 -m http.server 8123   (in de repo-map)
import asyncio
from playwright.async_api import async_playwright
JS = '''([mode, tid])=>{TT.autopilot=mode; TT.startRace(tid); const r0=TT.race; let fin=null, walls=0, drifts=0, wasD=false;
  for(let i=0;i<60*200;i++){ TT.step(1/60,1); const r=TT.race, p=r.player;
    if(p.wallT>0.39) walls++; if(p.drifting&&!wasD) drifts++; wasD=p.drifting;
    if(p.finished && !fin) fin={t:+r.t.toFixed(1), rank:r.rank, best:+r.bestLap.toFixed(1), takedowns:r.takedowns}; }
  const r=TT.race; return {track:tid, mode:String(mode), fin, rankNow:r.rank, lap:r.lap, walls, drifts, botsDone:r.cars.filter(c=>!c.isPlayer&&c.finished).length}; }'''
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width':800,'height':480})
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://localhost:8123/index.html'); await pg.wait_for_timeout(1500)
        for tid in ('tommy', 'achtbaan'):
            for mode in ('knoppen', False):
                print(await pg.evaluate(JS, [mode, tid]))
        print(errs)
        await b.close()
asyncio.run(main())
