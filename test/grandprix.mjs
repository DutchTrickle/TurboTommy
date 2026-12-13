// Node 24, zonder npm of browser. Simuleert DOM en GPU, gebruikt de echte spelregels.
// node test/grandprix.mjs [balans]
import {registerHooks} from 'node:module';
import {readFileSync} from 'node:fs';
registerHooks({
  resolve(id,ctx,next){
    if(id==='three')return {shortCircuit:true,url:new URL('../vendor/three.module.js',import.meta.url).href};
    return next(id,ctx);
  },
  load(url,ctx,next){
    if(!url.includes('/src/gfx.js'))return next(url,ctx);
    const source=readFileSync(new URL(url),'utf8')
      .replace(/new THREE.WebGLRenderer\(.*\);/,'{shadowMap:{},setSize(){},setPixelRatio(){},render(){}};')
      .replace('envTex = makeEnv()','envTex = null');
    return {format:'module',source,shortCircuit:true};
  }
});

const elem=()=>new Proxy({measureText:()=>({width:45}),style:{},classList:{add(){},remove(){},toggle(){}},getImageData:(x,y,w,h)=>({data:new Uint8Array(w*h*4)}),createImageData:(w,h)=>({data:new Uint8Array(w*h*4)})},{get(t,k){return t[k]??(()=>elem())}});
const els={}, saved={};let seed=123456;Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
Object.assign(globalThis,{innerWidth:1100,innerHeight:660,window:globalThis,addEventListener(){},requestAnimationFrame:f=>globalThis.tick=f,document:{createElementNS:elem,createElement:elem,getElementById:id=>els[id]??=elem(),addEventListener(){}},localStorage:{getItem:k=>k=="tt_quality"?'"mooi"':saved[k],setItem(k,v){saved[k]=v}}})
await import('../src/main.js')
tick(performance.now());els.preview.onclick();tick(performance.now())
TT.showPicker()


if(process.argv.includes('start')){
  for(const id of ['tommy','achtbaan','eiland','loop','zandvoort']){
    TT.startRace(id);
    TT.input.right=true;
    const r=TT.race;
    const state=()=>JSON.stringify(r.cars.map(c=>[c.x,c.y,c.z,c.h,c.lat,c.prog,c.steer,c.v,
      c.mesh.position.toArray(),c.mesh.rotation.toArray(),c.mesh.userData.wheels.map(w=>w.rotation.y)]));
    TT.step(1/60,1);
    const grid=state();
    for(let i=0;i<230&&r.count>0;i++){
      TT.step(1/60,1);
      if(r.count>0 && (state()!==grid || els.count.textContent==='GO!')) throw Error('Valse start '+id);
    }
    if(els.count.textContent!=='GO!' || r.cars.some(c=>c.v<=0))throw Error('Start gemist '+id);
    TT.input.right=false;
    TT.giveJet();TT.step(1/60,60);
    if(els.btnFire.hidden || !r.player.mesh.userData.jet.visible) throw Error('Jet '+id);
    console.log(id, 'start en jet OK',r.cars.length);
    TT.setMode('menu');
  }
}

if(process.argv.includes('banen')){
  for(const id of ['loop','zandvoort']){
    TT.setMode('menu');TT.autopilot='knoppen';TT.startRace(id);
    let inverted=false;
    for(let i=0;i<60*300&&!TT.race.shown;i++){
      TT.step(1/60,1);
      if(TT.camera.up.y<-.99 && TT.race.player.mesh.position.y>98)inverted=true;
    }
    console.log(id,TT.track.length,TT.race.player.prog,TT.race.rank,inverted);
    if(!TT.race.shown || (id==='loop'?!inverted:Math.abs(TT.track.length-4259)>.1))throw Error(id);
  }
}
if(process.argv.includes('balans')){
  function run(mode,id,kind){
    TT.setMode('menu');TT.chooseClass(kind);TT.autopilot=mode;TT.startRace(id);
    for(let i=0;i<60*230&&!TT.race.shown;i++)TT.step(1/60,1);
    const r=TT.race;
    if(!r.shown||r.cars.length!==12||r.player.tune.id!==kind)throw Error('Ongeldige race');
    console.log(id,kind,mode,r.rank,r.player.time.toFixed(1),'nieuw niveau',TT.level);
  }
  for(const id of ['tommy','achtbaan','eiland']){
    for(const kind of ['f1','endurance','road']){
      TT.clearRecords();TT.setLevel(4);run('knoppen',id,kind);
    }
    TT.clearRecords();TT.setLevel(4);run(false,id,'road');
  }
  for(const mode of ['knoppen','slordig']){
    TT.clearRecords();TT.setLevel(4);
    for(let i=0;i<5;i++)run(mode,'tommy','endurance');
  }
}

// Alle driehoeken van het werkelijke asfalt bemonsteren, inclusief wegkanten.
const {buildTrack,buildTrackMesh,TRACKS}=await import('../src/track.js?v=010');
const gfx=await import('../src/gfx.js?v=08');
for(const q of ['snel','mooi']){
 gfx.setQuality(q,new (await import('../vendor/three.module.js')).Scene(),TT.camera)
 const tr=buildTrack(TRACKS.find(t=>t.id==='eiland')),m=buildTrackMesh(tr);
 const ground=m.group.children.find(o=>o.geometry?.type==='PlaneGeometry'&&o.geometry.parameters.widthSegments>100);
 const gp=ground.geometry.attributes.position,N=ground.geometry.parameters.widthSegments,size=ground.geometry.parameters.width;
 const road=m.group.children[m.group.children.indexOf(ground)+1].geometry;
 const attr=road.attributes.position;
 let min=Infinity,tests=0;
 for(let i=0;i<road.index.count;i+=3){
  let a=road.index.getX(i),b=road.index.getX(i+1),c=road.index.getX(i+2);
  for(let j=0;j<=10;j++)for(let k=0;k<=10-j;k++){
    const F=f=>(f(a)*j+f(b)*k+f(c)*(10-j-k))*.1;
    const u=(F(v=>attr.getX(v))-gp.getX(0))*N/size,v=(F(v=>attr.getZ(v))-gp.getZ(0))*N/size;
    const l=Math.floor(u),r=Math.floor(v),t=r*(N+1)+l,fx=u-l,fz=v-r;
    const y=gp.getY(t),d=gp.getY(t+N+2),e=gp.getY(t+1),s=gp.getY(t+N+1);
    const h=fx+fz<=1?y+(e-y)*fx+(s-y)*fz:d+(s-d)*(1-fx)+(e-d)*(1-fz);
    min=Math.min(min,F(v=>attr.getY(v))-h);tests++;
  }
 }
 console.log(q,tests,min);if(!(min>.2))throw Error('grass');
}
