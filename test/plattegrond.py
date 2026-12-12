# Tekent een bovenaanzicht van het circuit (plattegrond.png) en meldt de krapste bocht. Start eerst: python3 -m http.server 8123
import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width':760,'height':940})
        await pg.goto('http://localhost:8123/index.html'); await pg.wait_for_timeout(1000)
        r = await pg.evaluate('''async()=>{const m=await import('./src/track.js'); const t=m.buildTrack(m.TRACK);
          // kleinste bochtstraal en kleinste afstand tussen niet-buren
          let minR=1e9, minRi=0; for(let i=0;i<t.n;i++){const j=(i+5)%t.n; const a1=Math.atan2(t.tx[i],t.tz[i]),a2=Math.atan2(t.tx[j],t.tz[j]); let d=Math.abs(Math.atan2(Math.sin(a2-a1),Math.cos(a2-a1))); const R=5*t.step/Math.max(d,1e-6); if(R<minR){minR=R;minRi=i;}}
          let minD=1e9,pair=null; for(let i=0;i<t.n;i+=2)for(let j=0;j<t.n;j+=2){let ds=Math.abs(i-j)*t.step; ds=Math.min(ds,t.length-ds); if(ds<60)continue; const d=Math.hypot(t.px[i]-t.px[j],t.pz[i]-t.pz[j]); if(d<minD){minD=d;pair=[i,j];}}
          const c=document.createElement('canvas');c.width=760;c.height=940;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,760,940);
          const S=1.6,ox=70,oz=525; g.lineWidth=22*S; g.strokeStyle='#bbb'; g.beginPath(); for(let i=0;i<=t.n;i++){const k=i%t.n; g.lineTo(ox+t.px[k]*S,oz+t.pz[k]*S);} g.stroke();
          g.lineWidth=2; g.strokeStyle='#c03'; g.stroke(); g.fillStyle='#000'; g.fillRect(ox-25,oz-2,50,4);
          for(const f of m.TRACK.boosts){const k=Math.floor(f*t.n); g.fillStyle='#0c6'; g.beginPath(); g.arc(ox+t.px[k]*S,oz+t.pz[k]*S,8,0,7); g.fill();}
          
          document.body.innerHTML=''; document.body.appendChild(c); document.body.style.overflow='visible';
          return {len:t.length, minR, minD, pair};}''')
        print(r)
        await pg.screenshot(path='plattegrond.png')
        await b.close()
asyncio.run(main())
