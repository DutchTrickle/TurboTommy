// Racewagen: gladde vormen (profielen die worden uitgetrokken), plus de keuzes voor de garage.
import * as THREE from '../vendor/three.module.js';
import { mat, quality } from './gfx.js?v=08';

export const COLORS = [
  '#ff1e3c', '#ff7a00', '#ffd400', '#7bea00', '#00c853', '#00e5ff', '#1e88ff', '#3d2bff',
  '#9b30ff', '#ff2bd6', '#ff80ab', '#ffffff', '#9aa4b2', '#222631', '#8d5524', '#00897b',
];

// Later kunnen hier opties bij die je moet vrijspelen (veld 'unlock').
export const OPTIONS = {
  shape: [
    { id: 'pijl', label: 'Pijl' },
    { id: 'bolide', label: 'Bolide' },
    { id: 'beest', label: 'Beest' },
  ],
  pattern: [
    { id: 'geen', label: 'Geen' },
    { id: 'streep', label: 'Streep' },
    { id: 'dubbel', label: 'Dubbel' },
    { id: 'blokjes', label: 'Blokjes' },
    { id: 'pijlen', label: 'Pijlen' },
  ],
  glow: ['uit', '#00e5ff', '#ff2bd6', '#00ffa3', '#ffe600', '#ff1e3c'],
};

export const DEFAULT_LOOK = { shape: 'bolide', color: '#ff1e3c', color2: 'auto', pattern: 'streep', glow: '#00e5ff' };

export function autoColor2(hex) {
  const c = new THREE.Color(hex), hsl = {};
  c.getHSL(hsl);
  if (hsl.s < 0.15) return hsl.l > 0.5 ? '#1e88ff' : '#ffd400';
  const out = new THREE.Color().setHSL((hsl.h + 0.5) % 1, 1, hsl.l > 0.6 ? 0.45 : 0.6);
  return '#' + out.getHexString();
}

export function randomLook() {
  const pick = a => a[Math.floor(Math.random() * a.length)];
  return {
    shape: pick(OPTIONS.shape).id,
    color: pick(COLORS),
    color2: Math.random() < 0.6 ? 'auto' : pick(COLORS),
    pattern: pick(OPTIONS.pattern).id,
    glow: pick(OPTIONS.glow),
  };
}

function patternTexture(pattern, c1, c2) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256;
  const g = cv.getContext('2d');
  g.fillStyle = c1; g.fillRect(0, 0, 256, 256);
  g.fillStyle = c2; g.strokeStyle = c2;
  if (pattern === 'streep') g.fillRect(104, 0, 48, 256);
  if (pattern === 'dubbel') { g.fillRect(84, 0, 26, 256); g.fillRect(146, 0, 26, 256); }
  if (pattern === 'blokjes') for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if ((x + y) % 2) g.fillRect(x * 16, y * 16, 16, 16);
  if (pattern === 'pijlen') {
    g.lineWidth = 18; g.lineJoin = 'round';
    for (let y = -10; y < 280; y += 60) { g.beginPath(); g.moveTo(60, y + 44); g.lineTo(128, y); g.lineTo(196, y + 44); g.stroke(); }
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// ---- geometrie-hulpjes ----

function merge(geos) {
  const parts = geos.map(g => (g.index ? g.toNonIndexed() : g));
  let n = 0;
  for (const g of parts) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  let o = 0;
  for (const g of parts) {
    if (!g.attributes.normal) g.computeVertexNormals();
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return out;
}

// Patroon van bovenaf op de carrosserie projecteren
function planarUV(geo, w, zMin, zMax) {
  const p = geo.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = 0.5 - p.getX(i) / w; uv[i * 2 + 1] = (p.getZ(i) - zMin) / (zMax - zMin); }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

const at = (g, x, y, z, rx = 0, ry = 0, rz = 0, s = null) => {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), s || new THREE.Vector3(1, 1, 1));
  return g.applyMatrix4(m);
};

// Doorsneden: z, halve breedte, onder- en bovenkant. Gesloten superellipsen.
// +Z is voor. De afgeleiden delen normalen, behalve op de eindvlakken.
function loft(rows, power=.65, offset=0) {
  const pos=[], idx=[], n=32;
  const curve=x=>Math.sign(x)*Math.pow(Math.abs(x),power);
  rows.forEach(([z,w,b,t],j)=>{
    for(let i=0;i<n;i++){
      const a=i*2*Math.PI/n;
      pos.push(offset+w*curve(Math.cos(a)),(t+b+(t-b)*curve(Math.sin(a)))/2,z);
      const k=j*n+i,l=j*n+(i+1)%n;
      if(j)idx.push(k-n,l-n,k,k,l-n,l);
    }
  });
  const end=(rows.length-1)*n;
  for(let i=1;i<n-1;i++)idx.push(0,i+1,i,end,end+i,end+i+1);
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setIndex(idx);geo.computeVertexNormals();return geo;
}
function line(points,r=.02){
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p))),Math.max(8,points.length*3),r,6,false);
}
const box=(x,y,z,w,h,d,rx=0,ry=0,rz=0)=>at(new THREE.BoxGeometry(w,h,d),x,y,z,rx,ry,rz);
const cache=new Map();
function prototype(id,kind) {
  const key=kind+'-'+id;
  if(cache.has(key))return cache.get(key);
  const W=kind==='road'?1.04:kind==='f1'?1.113:id==='beest'?1.14:id==='pijl'? .97:1.04;
  const nose=id==='pijl'?2.94:id==='beest'?2.45:2.68;
  const roof=id==='beest'?1.36:1.23;
  const paint=[], trim=[], carbon=[], glass=[], tail=[], leds=[], steel=[];
  if(kind==='f1'){
    // Open cockpit, monocoque, blootliggende draagarmen en dubbele vleugels.
    paint.push(loft([[-2.42,.27,.25,.5],[-1.85,.35,.19,.72],[-1.01,.45,.16,1.08],
      [-.62,.49,.15,1.02],[-.2,.46,.165,.77],[.6,.41,.19,.73],[1.45,.259,.26,.61],[nose,.142,.25,.385]],.59),
      loft([[-1.87,.056,.61,.8],[-.87,.193,.81,1.326],[-.59,.188,.84,1.32]],.8));
    carbon.push(box(0,.134,-.29,1.81,.06,3.54),box(0,.165,nose-.245,2.19,.065,.63),
      box(0,.803,-2.16,.101,1.09,.21),box(0,1.26,-2.206,2.14,.085,.49,-.13),
      line([[-.386,.829,-.35],[-.427,1.096,.103],[0,1.058,.686],[.427,1.096,.103],[.386,.829,-.35]],.044),
      line([[0,1.058,.686],[0,.695,.794]],.032));
    trim.push(box(0,1.365,-2.365,2.145,.048,.224,-.22),box(0,.298,nose-.394,2.09,.063,.364,.24),
      at(new THREE.SphereGeometry(.253,20,12),0,.968,.022));
    glass.push(at(new THREE.SphereGeometry(.259,20,9,0,Math.PI*2,1.19,.617),0,.968,.022),
      box(0,1.175,-.566,.244,.153,.075));
    tail.push(box(0,.499,-2.447,.214,.16,.042));
    for(const s of [-1,1]){
      paint.push(loft([[-1.202,.124,.18,.45],[-.44,.32,.162,.76],[.24,.317,.235,.73],[.42,.264,.344,.652]],.57,s*.646));
      carbon.push(box(.64*s,.504,.422,.446,.173,.032),box(s*1.07,1.194,-2.219,.042,.493,.639),
        box(s*1.084,.247,nose-.246,.041,.301,.649));
      for(const z of [-1.55,1.525])for(const a of [-1,1]){
        carbon.push(line([[s*.24,.45,z+a*.53],[s*W,.424,z]],.039),
          line([[s*.31,.58,z+a*.34],[s*W,.51,z]],.026));
      }
      steel.push(at(new THREE.TorusGeometry(.09,.022,6,16),s*.166,.386,-2.445));
      leds.push(box(s*.911,.274,nose-.008,.257,.027,.039));
      tail.push(box(s*1.061,1.202,-2.544,.039,.327,.031));
    }
  }else if(kind==='road'){
    // Straatcoupé: hoge raamlijn, korte overhang, brede schouders en kofferspoiler.
    paint.push(loft([[-2.38,.898,.289,.826],[-2.22,1.045,.172,1.01],[-1.52,1.13,.185,1.057],
      [-.854,1.094,.147,1.018],[.639,1.057,.154,.971],[1.519,1.097,.161,.946],
      [2.043,1.019,.157,.78],[nose-.226,.815,.18,.594]],.372),
      loft([[-1.22,.49,.984,1.249],[-.81,.69,1.213,1.448],[-.28,.701,1.33,1.508],[.235,.657,1.316,1.47]],.54));
    glass.push(loft([[-1.798,.777,.893,1.024],[-.858,.829,.909,1.439],[-.285,.84,.906,1.48],
      [.212,.836,.89,1.46],[1.23,.805,.863,.963]],.412));
    carbon.push(box(0,.357,nose-.206,1.283,.26,.062),box(0,.159,nose-.383,1.939,.081,.485),
      box(0,.289,-2.383,1.825,.229,.104),box(0,.695,-2.39,1.809,.182,.06));
    trim.push(box(0,.936,-2.314,1.981,.077,.23,-.27));
    for(const s of [-1,1]){
      paint.push(line([[s*.94,.932,-1.519],[s*.75,1.41,-.773],[s*.699,1.427,.197],[s*.87,.921,1.181]],.052));
      carbon.push(box(.828*s,1.184,-.346,.049,.529,.081),box(1.055*s,.188,0,.112,.096,2.12),
        box(1.06*s,.841,-.481,.071,.036,.218));
      trim.push(box(s*1.067,1.024,.711,.256,.11,.182));
      for(let k=0;k<2;k++){
        leds.push(box(s*.655,.546+k*.052,nose-.19,.43,.028,.05,0,.084*s));
        tail.push(box(s*.59,.674+k*.064,-2.433,.61,.028,.032));
      }
      steel.push(at(new THREE.TorusGeometry(.088,.022,8,20),s*.703,.302,-2.453));
    }
  }else{
  paint.push(loft([[-2.43,.93,.49,.79],[-2.26,1,.29,.88],[-1.88,.97,.22,.93],
    [-1.12,.84,.19,.92],[-.62,.83,.16,.85],[.2,.87,.15,.78],[.85,.88,.15,.70],
    [1.46,.86,.14,.59],[nose-.37,.98,.17,.48],[nose,.72,.24,.397]],.48));
  glass.push(loft([[-1.62,.42,.76,.93],[-1.08,.56,.71,1.08],[-.58,.63,.63,roof-.025],
    [-.22,.65,.63,roof],[.15,.63,.63,roof-.04],[.58,.637,.60,1.015],[1.17,.69,.58,.68]],.81));
  paint.push(loft([[-.84,.46,1.10,roof-.067],[-.49,.5,roof-.055,roof+.017],[-.14,.49,roof-.023,roof+.025],[.1,.46,roof-.07,roof-.004]],.65));
  carbon.push(loft([[-2.55,1.09,.12,.19],[-2.1,1.17,.1,.18],[.6,1.09,.105,.167],[nose-.19,1.17,.088,.14],[nose+.09,.81,.098,.143]],.36),
    box(0,.485,-2.445,1.85,.39,.065),box(0,.243,-2.411,1.88,.184,.146),box(0,.25,nose-.095,1.71,.19,.12),
    box(0,1.155,-2.28,2.38*W,.055,.34,-.14));
  trim.push(box(0,1.203,-2.442,2.39*W,.038,.045),box(0,.144,nose+.085,1.61,.027,.038));
  for(let k=-4;k<=4;k++)carbon.push(box(k*.206,.218,-2.31,.041,.217,.53,.19));
  for(const s of [-1,1]){
    // Hoge schouders boven de wielen en een diep uitgesneden luchtkanaal.
    const x=s*W*.852;
    paint.push(loft([[-2.43,.177,.52,.78],[-2.06,.31,.55,.91],[-1.71,.339,.69,1.01],
      [-1.43,.344,.74,1.02],[-1.13,.328,.6,.94],[-.9,.295,.26,.88],[-.69,.251,.18,.78],
      [-.51,.18,.18,.53],[-.38,.13,.17,.245]],.54,x),
      loft([[.24,.15,.165,.29],[.65,.21,.17,.69],[.92,.293,.21,.85],[1.18,.34,.61,.955],
      [1.52,.343,.76,.991],[1.83,.337,.62,.939],[2.12,.31,.225,.77],[nose-.15,.21,.17,.42],
      [nose,.083,.19,.32]],.6,x));
    carbon.push(loft([[-.98,.092,.29,.73],[-.7,.128,.21,.72],[-.1,.116,.18,.57],[.52,.1,.18,.56],[.96,.14,.23,.69]],.52,x),
      box(x,.185,.04,.47,.121,2.02),box(s*.52,.915,-2.22,.047,.51,.133,.28),
      box(s*1.17*W,1.127,-2.28,.036,.232,.435,.06));
    trim.push(line([[s*1.095*W,.18,-.89],[s*1.065*W,.208,-.45],[s*1.06*W,.213,.4],[s*1.075*W,.32,.88]],.033));
    paint.push(line([[s*.57,.788,.85],[s*.52,1.04,.417],[s*.412,roof-.018,-.133],[s*.44,1.158,-.62],[s*.59,.915,-1.47]],.043));
    // Verzonken ledkoplampen, lamellen, cameraspiegels.
    for(let k=0;k<3;k++){
      const z=2.026+k*.058,y=.85-k*.041;
      carbon.push(box(x,y,z,.431,.046,.078,.61));
      leds.push(box(x,y+.014,z+.023,.374,.022,.063,.61));
    }
    for(let k=0;k<5;k++)carbon.push(box(x,1.022-.004*k,-1.58-k*.06,.36,.017,.03,-.21));
    carbon.push(line([[s*.69,.75,.59],[s*.92,.94,.46],[s*1.01,.954,.45]],.027));
    trim.push(loft([[.31,.082,.92,.99],[.405,.126,.902,1.025],[.584,.031,.939,.979]],.74,s*1.027));
    tail.push(line([[s*.04,.703,-2.49],[s*.65,.712,-2.49],[s*.94,.762,-2.469],[s*1.006,.67,-2.44],[s*.81,.604,-2.49]],.027));
    for(let k=0;k<5;k++)tail.push(box(s*(.55+k*.079),.536,-2.484,.025,.076,.018,0,0,.32*s));
    steel.push(at(new THREE.TorusGeometry(.098,.019,8,24),s*.325,.415,-2.527));
    carbon.push(at(new THREE.CylinderGeometry(.104,.104,.18,24),s*.325,.415,-2.419,Math.PI/2));
  }
  }
  const r=.429, tw=.207;
  const tyre=new THREE.LatheGeometry([[.284,-tw],[.367,-tw],[.412,-.181],[r,-.15],[r,.15],[.412,.181],[.367,tw],[.284,tw]].map(p=>new THREE.Vector2(...p)),36).rotateZ(Math.PI/2);
  const rim=at(new THREE.CylinderGeometry(.305,.305,.371,32),0,0,0,0,0,Math.PI/2);
  const spokes=[at(new THREE.TorusGeometry(.298,.018,6,36),0,0,0,0,Math.PI/2),
    at(new THREE.CylinderGeometry(.069,.069,.077,12),0,0,0,0,0,Math.PI/2)];
  for(let k=0;k<10;k++){
    const a=k*.628319;
    spokes.push(box(0,.163*Math.cos(a),.163*Math.sin(a),.043,.264,.029,a+.15));
  }
  const result={paint:planarUV(merge(paint),2.6,-2.5,3),trim:merge(trim),carbon:merge(carbon),glass:merge(glass),
    tail:merge(tail),leds:merge(leds),steel:merge(steel),tyre,rim,spokes:merge(spokes),r,tw,W,
    axles:merge([-1,1].flatMap(s=>[-1.55,1.525].map(z=>at(new THREE.CylinderGeometry(r,r,tw*2,16),s*W,r,z,0,0,Math.PI/2))))};
  cache.set(key,result);return result;
}
// TT-08. Eén gedeeld model, per laksoort samengevoegd.
let airframe;
function aircraft() {
  if (airframe) return airframe;
  const hull = [], trim = [], alloy = [], black = [], lights = [], fire = [];
  const axis = (r1,r2,z1,z2,x=0,y=.86) =>
    at(new THREE.CylinderGeometry(r2,r1,z2-z1,24),x,y,(z1+z2)/2,Math.PI/2);
  // Deltavleugel en staartvlakken in lokale x/z-coördinaten.
  function panel(side, points, y, depth=.075) {
    const outline = new THREE.Shape(points.map(([x,z])=>new THREE.Vector2(side*x,z)));
    return at(new THREE.ExtrudeGeometry(outline,{depth,bevelEnabled:false}),0,y,0,Math.PI/2);
  }
  hull.push(loft([[-2.85,.073,.73,.96],[-2.45,.32,.61,1.04],[-1.95,.87,.52,1.19],
    [-1.25,1.27,.445,1.33],[-.65,1.33,.401,1.386],[.32,1.27,.42,1.31],
    [.88,1.18,.48,1.262],[1.33,.69,.478,1.29],[1.98,.49,.539,1.22],
    [2.67,.372,.61,1.06],[3.77,.164,.696,.881],[4.42,.009,.76,.78]],.72));
  const dome=loft([[.19,.202,1.18,1.34],[.51,.316,1.16,1.55],[1.04,.357,1.13,1.679],
    [1.52,.332,1.15,1.629],[1.97,.282,1.09,1.44],[2.43,.156,1.02,1.141]],.91);
  black.push(line([[-.348,1.258,1.56],[-.232,1.555,1.56],[0,1.63,1.56],[.232,1.555,1.56],[.348,1.258,1.56]],.018));
  for (const s of [-1,1]) {
    const x = .76*s;
    hull.push(panel(s,[[.25,2.1],[3.72,-1.34],[3.72,-1.74],[1.22,-1.44],[.25,-2.35]],.9),
      loft([[-2.22,.47,.39,1.32],[-1.58,.523,.371,1.398],[-.24,.592,.32,1.366],
        [.76,.537,.325,1.18],[1.13,.418,.418,.988]],.74,x),panel(s,[[.5,-1.3],[2.12,-2.72],[2,-3.04],[.52,-2.67]],.79));
    trim.push(panel(s,[[2.45,-.03],[2.83,-.4],[2.52,-1.61],[2.1,-1.56]],.913),
      panel(s,[[3.36,-.97],[3.74,-1.33],[3.74,-1.77],[3.28,-1.71]],.92,.13));
    const fin = panel(s,[[0,-.8],[1.43,-2.29],[1.43,-2.82],[0,-2.41]],0);
    fin.rotateZ(s*1.22); fin.translate(x,1.1,0); trim.push(fin);
    const cap=panel(s,[[1.21,-2.07],[1.44,-2.29],[1.44,-2.84],[1.21,-2.77]],.008,.092);
    cap.rotateZ(s*1.22); cap.translate(x,1.1,0); black.push(cap);
    // Scharnierlijn, voorrand en een smalle lichtstrook langs de vleugeltip.
    black.push(panel(s,[[1.13,-1.12],[3.65,-1.44],[3.65,-1.47],[1.13,-1.15]],.904,.012));
    alloy.push(panel(s,[[1.12,1.15],[3.31,-.92],[3.28,-.99],[1.12,1.04]],.908,.045));
    hull.push(panel(s,[[.399,2.24],[1.61,.64],[1.32,-.28],[.49,.157]],.913));
    black.push(loft([[1.123,.387,.443,.94],[1.166,.35,.47,.891]],.51,x),
      line([[s*.19,1.244,2.02],[s*.38,1.382,.56],[s*.49,1.398,-.62],[s*.44,1.249,-1.7]],.016),axis(.39,.41,-2.67,-2.1,x));
    alloy.push(axis(.43,.48,-2.38,-2.09,x));
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8;
      alloy.push(box(x+.416*Math.cos(a),.86+.416*Math.sin(a),-2.464,.038,.13,.348,0,0,a));
    }
    for(let k=0;k<6;k++)black.push(box(s*.71,1.401,-1.26+k*.076,.313,.018,.036,0,s*.14));
    trim.push(panel(s,[[1.27,-.575],[2.03,-.33],[1.34,-.81]],.91,.015));
    black.push(panel(s,[[1.46,.65],[1.49,.62],[1.93,-1.27],[1.9,-1.26]],.907,.016));
    for(let i=0;i<3;i++) alloy.push(at(new THREE.TorusGeometry(.396,.022,6,24),x,.86,-2.64+i*.11));
    lights.push(axis(.34,.34,-2.69,-2.67,x),at(new THREE.BoxGeometry(.09,.08,.42),s*3.71,.89,-1.55));
    fire.push(axis(.012,.316,-4.47,-2.68,x));
  }
  airframe = [planarUV(merge(hull),5.2,-3,4.42),merge(trim),merge(alloy),merge(black),dome,merge(lights),merge(fire).translate(0,0,2.68)];
  return airframe;
}

// Bouwt een auto. Voorkant wijst naar +z. Ongeveer 5 m lang.
export function buildCar(look) {
  const Lk = Object.assign({}, DEFAULT_LOOK, look);
  const c2 = Lk.color2 === 'auto' ? autoColor2(Lk.color) : Lk.color2;
  const G=prototype(Lk.shape,Lk.kind||'endurance');
  const car=new THREE.Group(),body=new THREE.Group();
  car.add(body);
  const paint=mat('paint',{map:patternTexture(Lk.pattern,Lk.color,c2)});
  const carbonMat=mat('std',{color:0x10141b,roughness:.36,metalness:.24});
  const hubMat=mat('metal',{color:0xaeb9c4,roughness:.26,metalness:.71});
  const trim=mat('paint',{color:c2});
  const glass=mat('metal',{color:0x132334,roughness:.09,metalness:.55});
  const basic=(r,g,b)=>new THREE.MeshBasicMaterial({color:new THREE.Color(r,g,b)});
  for(const [geo,m] of [[G.paint,paint],[G.trim,trim],[G.carbon,carbonMat],[G.glass,glass],
    [G.steel,hubMat],[G.tail,basic(5,.009,.015)],[G.leds,basic(2.1,3.8,5)]]){
    const piece=new THREE.Mesh(geo,m);piece.castShadow=quality!=='snel';body.add(piece);
  }
  // boost-vlam (alleen zichtbaar bij boost)
  const flameMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.8, 2.2, 3.0), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
  const exhaust=Lk.kind==='road' ? .703:Lk.kind==='f1' ? .166:.325;
  const boostGeo=merge([-1,1].map(s=>at(new THREE.ConeGeometry(.115,1.65,14,1,true),s*exhaust,0,-.825,-Math.PI/2)));
  const pts=boostGeo.attributes.position, tints=[];
  for(let i=0;i<pts.count;i++){
    const v=Math.max(0,1+pts.getZ(i)/1.65);
    tints.push(.15*v,.58*v,1.2*v);
  }
  boostGeo.setAttribute('color',new THREE.Float32BufferAttribute(tints,3));
  flameMat.vertexColors=true;
  const flame=new THREE.Mesh(boostGeo,flameMat);
  flame.position.set(0,Lk.kind==='road' ? .30:.415,-2.45);
  flame.visible = false;
  body.add(flame);

  // wielen
  const rimMat=carbonMat;
  const tyreMat = mat('std', { color: 0x151515, roughness: 0.75 });
  const distant = new THREE.Mesh(G.axles,tyreMat);
  distant.visible=false; body.add(distant);
  const wheels = [];
  for(const x of [-G.W,G.W]) for(const z of [-1.55,1.525]){
    const w = new THREE.Group();
    const spin = new THREE.Group();
    const ty = new THREE.Mesh(G.tyre, tyreMat); ty.castShadow = quality !== 'snel';
    const sp = new THREE.Mesh(G.spokes, hubMat); sp.position.x = x > 0 ? G.tw : -G.tw;
    spin.add(ty, new THREE.Mesh(G.rim, rimMat), sp);
    w.add(spin);
    w.position.set(x, G.r, z);
    w.userData.front = z > 0;
    car.add(w); wheels.push(w);
  }

  // neongloed onder de auto (plat vlak met verloop, geen echte lamp = snel)
  if (Lk.glow !== 'uit') {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const g = cv.getContext('2d'), grd = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    grd.addColorStop(0, Lk.glow); grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 7), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.rotation.x = -Math.PI / 2; glow.position.y = 0.08;
    car.add(glow);
  }
  // zachte schaduw
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const sg = cv.getContext('2d'), sgr = sg.createRadialGradient(32, 32, 8, 32, 32, 32);
  sgr.addColorStop(0, 'rgba(0,0,0,0.55)'); sgr.addColorStop(1, 'rgba(0,0,0,0)');
  sg.fillStyle = sgr; sg.fillRect(0, 0, 64, 64);
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 6.6), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, opacity: quality === 'snel' ? 1 : 0.6 }));
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.05;
  car.add(sh);

  // Het complete chassis maakt plaats voor een vliegtuig.
  const jet = new THREE.Group();
  const materials=[paint,trim,hubMat,carbonMat,glass,basic(.38,2.3,4),flameMat];
  aircraft().forEach((geo,i)=>jet.add(new THREE.Mesh(geo,materials[i])));
  // Verloop langs de pluim, geen massieve witte kegel.
  const plume=airframe[6], v=plume.attributes.position;
  if(!plume.attributes.color){
    const color=[];
    for(let i=0;i<v.count;i++){
      const k=Math.max(0,1+v.getZ(i)/1.79);
      color.push(.08*k,.77*k,1.65*k);
    }
    plume.setAttribute('color',new THREE.Float32BufferAttribute(color,3));
  }
  const jetFlame = jet.children[6];
  jetFlame.material=new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,opacity:.81});
  jetFlame.position.z = -2.68;
  jet.visible = false;
  car.add(jet);
  car.userData = { wheels, distant, body, radius: G.r, flame, jet, jetFlame };
  return car;
}
