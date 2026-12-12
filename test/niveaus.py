# Speelt een reeks races achter elkaar (records en niveau blijven bewaard) om te zien of het niveau zich goed aanpast.
# Gebruik: python3 test/niveaus.py knoppen 5   (of: slordig 5). Start eerst: python3 -m http.server 8123
import asyncio, sys
from playwright.async_api import async_playwright
# Simuleert een reeks races zoals Tommy ze speelt: records en niveau blijven bewaard tussen races.
JS = '''([mode, tid])=>{TT.autopilot=mode; TT.startRace(tid); let fin=null;
  for(let i=0;i<60*230 && !TT.race.shown;i++){ TT.step(1/60,1); const r=TT.race; if(r.player.finished && !fin) fin=r.rank; }
  const r=TT.race; const lv=TT.level; document.getElementById('btnToMenu').click(); return [mode, tid, 'niveau', lv, 'plek', fin, 'tijd', r.player.time.toFixed(1), 'beste', r.bestLap.toFixed(1), 'nieuw niveau', TT.level, 'pace', r.paceTarget && r.paceTarget.toFixed(1)]; }'''
async def main():
    mode = sys.argv[1]; n = int(sys.argv[2])
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width':640,'height':400})
        await pg.goto('http://localhost:8123/index.html'); await pg.wait_for_timeout(1500)
        await pg.evaluate('TT.clearRecords(); TT.setLevel(4)')
        for k in range(n):
            r = await pg.evaluate(JS, [mode, 'tommy'])
            await pg.evaluate('document.getElementById("result").hidden=true')
            print(r, flush=True)
        await b.close()
asyncio.run(main())
