# Balans-test: perfecte computerbesturing vs. helemaal niet sturen. Start eerst: python3 -m http.server 8123
import asyncio, json
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width':800,'height':480})
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://localhost:8123/index.html'); await pg.wait_for_timeout(1500)
        for auto in (True, False):
            r = await pg.evaluate('''(auto)=>{TT.autopilot=auto; TT.startRace(); const out=[]; let walls=0;
              for(let i=0;i<60*150;i++){ TT.step(1/60,1); const r=TT.race;
                if(i%(60*10)==0) out.push([Math.round(r.t), r.lap, r.rank, Math.round(r.player.v*3.6), Math.round(r.player.lat), r.cars.map(c=>Math.round(c.prog))]);
                if(r.player.finished && !r.done){r.done=1; out.push(['FIN', r.t.toFixed(1), r.rank, r.bestLap.toFixed(1), r.cars.map(c=>c.finished)]);} }
              return out; }''', auto)
            print('autopilot' if auto else 'no input'); 
            for x in r: print(x)
        print(errs)
        await b.close()
asyncio.run(main())
