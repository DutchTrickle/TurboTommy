# Balans-test (niveau 4 en het bereik 1..10): computerbesturing (zacht en met hele knopdrukken) vs. helemaal niet sturen.
# Start eerst: python3 -m http.server 8123   (in de repo-map)
import asyncio
from playwright.async_api import async_playwright
JS = '''([mode, tid, lv])=>{TT.clearRecords(); TT.setLevel(lv); TT.autopilot=mode; TT.startRace(tid); const r0=TT.race; let fin=null, walls=0, drifts=0, wasD=false;
  for(let i=0;i<60*200;i++){ TT.step(1/60,1); const r=TT.race, p=r.player;
    if(p.wallT>0.39) walls++; if(p.drifting&&!wasD) drifts++; wasD=p.drifting;
    if(p.finished && !fin) fin={t:+r.t.toFixed(1), rank:r.rank, best:+r.bestLap.toFixed(1), takedowns:r.takedowns}; }
  const r=TT.race; return {track:tid, level:lv, mode:String(mode), fin, rankNow:r.rank, lap:r.lap, walls, drifts, botsDone:r.cars.filter(c=>!c.isPlayer&&c.finished).length}; }'''
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width':800,'height':480})
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://localhost:8123/index.html'); await pg.wait_for_timeout(1500)
        # niveau 4 = standaard-balans: goed sturen wint net, niet sturen wordt laatste
        for tid in ('tommy', 'achtbaan', 'eiland'):
            for mode in ('knoppen', False):
                print(await pg.evaluate(JS, [mode, tid, 4]))
        # het hele bereik: hoe ver komt goed sturen op niveau 1, 7 en 10?
        for lv in (1, 10):
            print(await pg.evaluate(JS, ['knoppen', 'tommy', lv]))
        print(errs)
        await b.close()
asyncio.run(main())
