// Racewagen: gladde vormen (profielen die worden uitgetrokken), plus de keuzes voor de garage.
import * as THREE from '../vendor/three.module.js';
import { mat, quality } from './gfx.js';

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

// Zijprofiel (punten [z, y]) uittrekken over de breedte, met afgeronde randen.
// taper(z) geeft per lengtepositie hoe breed (0..1) het moet zijn.
function profileBody(pts, width, taper, bevel = 0.08, curveSegs = 6) {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i];
    if (p.length === 4) shape.quadraticCurveTo(p[2], p[3], p[0], p[1]); // [z, y, controlZ, controlY]
    else shape.lineTo(p[0], p[1]);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: curveSegs, steps: 1,
  });
  geo.translate(0, 0, -(width - bevel * 2) / 2);
  // shape-x = lengte (z), shape-y = hoogte, extrude = breedte -> draaien zodat breedte = x en lengte = z
  geo.rotateY(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setX(i, pos.getX(i) * (taper ? taper(pos.getZ(i)) : 1));
  geo.computeVertexNormals();
  return geo;
}

// Voegt geometrieën samen tot één (minder tekenwerk = sneller op de tablet)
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

function roundedPlate(w, h, d, r) {
  // plaatje met afgeronde voor- en achterkant (vleugel)
  const s = new THREE.Shape();
  s.moveTo(-d / 2 + r, -h / 2); s.lineTo(d / 2 - r, -h / 2); s.quadraticCurveTo(d / 2, -h / 2, d / 2, 0); s.quadraticCurveTo(d / 2, h / 2, d / 2 - r, h / 2);
  s.lineTo(-d / 2 + r, h / 2); s.quadraticCurveTo(-d / 2, h / 2, -d / 2, 0); s.quadraticCurveTo(-d / 2, -h / 2, -d / 2 + r, -h / 2);
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false, curveSegments: 4 });
  g.translate(0, 0, -w / 2);
  g.rotateY(Math.PI / 2); // breedte langs x, diepte langs z
  return g;
}

const SHAPES = {
  pijl: { len: 1.0, nose: 1.15, pod: 0.36, wheel: 0.42, w: 1.95, wing: 1.0 },
  bolide: { len: 1.0, nose: 1.0, pod: 0.48, wheel: 0.46, w: 2.05, wing: 1.1 },
  beest: { len: 0.95, nose: 0.85, pod: 0.66, wheel: 0.54, w: 2.35, wing: 1.25 },
};

const geoCache = new Map();
function carGeometry(shapeId) {
  if (geoCache.has(shapeId)) return geoCache.get(shapeId);
  const d = SHAPES[shapeId] || SHAPES.bolide;
  const L = d.len, N = d.nose;
  const tipZ = 1.2 + 1.7 * N;
  // romp + neus in één profiel: [z, y] of [z, y, cz, cy] voor een bocht
  const body = profileBody([
    [-1.9 * L, 0.28], [-1.9 * L, 0.62], [-0.9, 1.02, -1.5, 0.95], [-0.15, 0.86, -0.4, 1.08],
    [0.9, 0.72, 0.3, 0.72], [tipZ, 0.4, 1.9, 0.68], [tipZ + 0.12, 0.3, tipZ + 0.14, 0.38], [0.6, 0.18, tipZ - 0.4, 0.18],
  ], 0.86, z => (z > 0.9 ? 1 - 0.62 * Math.min(1, (z - 0.9) / (tipZ - 0.9)) : z < -1.2 ? 1 - 0.2 * Math.min(1, (-1.2 - z) / 0.7) : 1), 0.1, 8);
  // zijbakken
  const podShape = [[-1.2 * L, 0.28], [-1.2 * L, 0.5], [0.35, 0.72, -0.4, 0.75], [0.6, 0.45, 0.62, 0.7], [0.4, 0.22, 0.62, 0.22]];
  const podL = profileBody(podShape, d.pod, z => (z < -0.6 ? 0.65 + 0.35 * (z + 1.2 * L) / (1.2 * L - 0.6) : 1), 0.08);
  const podR = podL.clone();
  at(podL, 0.43 + d.pod / 2, 0, -0.35); at(podR, -0.43 - d.pod / 2, 0, -0.35);
  const paintGeo = planarUV(merge([body, podL, podR]), 2.0, -1.9, tipZ + 0.2);

  // tweede kleur: vleugels + eindplaten
  const fz = tipZ - 0.25;
  const fw = at(roundedPlate(d.w, 0.07, 0.62, 0.03), 0, 0.22, fz);
  const fw2 = at(roundedPlate(d.w * 0.85, 0.05, 0.32, 0.02), 0, 0.33, fz - 0.15, -0.25);
  const rz = -1.95 * L;
  const rw = at(roundedPlate(1.75 * d.wing, 0.09, 0.62, 0.04), 0, 1.42, rz, 0.12);
  const rw2 = at(roundedPlate(1.75 * d.wing, 0.06, 0.32, 0.02), 0, 1.58, rz - 0.3, 0.35);
  const secondGeo = merge([fw, fw2, rw, rw2,...[-1,1].map(s=>at(new THREE.SphereGeometry(1,12,8),s*.7,.868,.49,0,0,0,new THREE.Vector3(.15,.077,.083)))]);

  // carbon: eindplaten, steunen, vloer, halo
  const ep = (x, y, z, h, dz) => at(new THREE.BoxGeometry(0.05, h, dz), x, y, z);
  const vents = [], lamps = [], steel = [];
  for (const s of [-1,1]) {
    const x = s*(.43+d.pod*.5);
    for(let i=0;i<6;i++) vents.push(at(new THREE.BoxGeometry(d.pod*.71,.035,.063),x,.716-i*.012,-.12-i*.105,.14));
    vents.push(at(new THREE.BoxGeometry(d.pod*.79,.19,.09),x,.446,.238,.14));
    for(let i=1;i<=4;i++) vents.push(at(new THREE.BoxGeometry(.035,.18,.65),s*i*.17,.227,rz+.07,.11));
    steel.push(at(new THREE.CylinderGeometry(.026,.026,.4,8),s*.51,.75,.49,0,0,-s*1.04));
    lamps.push(at(new THREE.BoxGeometry(.055,.41,.035),s*.875*d.wing,1.35,rz-.54),
      at(new THREE.BoxGeometry(.48,.04,.04),s*.59,1.53,rz-.46));
    for(let i=0;i<2;i++) steel.push(at(new THREE.CylinderGeometry(.029,.029,1.01,8),s*.59,.35+i*.19,tipZ-1.49+i*.39,0,s*(i?-.37:.37),Math.PI/2));
  }
  const lampGeo = merge(lamps), steelGeo = merge(steel);
  const carbonGeo = merge([
    ...vents,
    ep(d.w / 2, 0.32, fz, 0.32, 0.7), ep(-d.w / 2, 0.32, fz, 0.32, 0.7),
    ep(0.875 * d.wing, 1.35, rz - 0.1, 0.62, 0.85), ep(-0.875 * d.wing, 1.35, rz - 0.1, 0.62, 0.85),
    at(new THREE.BoxGeometry(0.08, 0.7, 0.28), 0, 1.05, rz + 0.1),
    at(new THREE.BoxGeometry(1.7, 0.06, 3.6 * L), 0, 0.17, -0.2),
    at(new THREE.TorusGeometry(0.42, 0.045, 8, 24, Math.PI), 0, 0.92, 0.25, 0, Math.PI / 2, 0, new THREE.Vector3(1, 0.9, 1.25)),
    at(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 6), 0, 1.0, 0.78, 0.6),
    // ophanging (wishbones)
    at(new THREE.CylinderGeometry(0.025, 0.025, d.w / 2, 6), d.w / 4, 0.45, tipZ - 1.3, 0, 0, Math.PI / 2),
    at(new THREE.CylinderGeometry(0.025, 0.025, d.w / 2, 6), -d.w / 4, 0.45, tipZ - 1.3, 0, 0, Math.PI / 2),
    at(new THREE.CylinderGeometry(0.025, 0.025, d.w / 2, 6), d.w / 4, 0.42, -1.5 * L, 0, 0, Math.PI / 2),
    at(new THREE.CylinderGeometry(0.025, 0.025, d.w / 2, 6), -d.w / 4, 0.42, -1.5 * L, 0, 0, Math.PI / 2),
    // spiegels
    at(new THREE.CylinderGeometry(0.02, 0.02, 0.3, 6), 0.42, 0.88, 0.95, 0, 0, 1.1), at(new THREE.CylinderGeometry(0.02, 0.02, 0.3, 6), -0.42, 0.88, 0.95, 0, 0, -1.1),
    at(new THREE.BoxGeometry(0.22, 0.1, 0.06), 0.56, 0.95, 0.95), at(new THREE.BoxGeometry(0.22, 0.1, 0.06), -0.56, 0.95, 0.95),
    // diffuser-vinnen achter
    ...[-0.5, -0.25, 0, 0.25, 0.5].map(x => at(new THREE.BoxGeometry(0.03, 0.25, 0.5), x, 0.28, -1.95 * L - 0.1, -0.4)),
    // bargeboards naast de zijbakken
    at(new THREE.BoxGeometry(0.03, 0.3, 0.6), 0.5 + d.pod, 0.38, 0.55), at(new THREE.BoxGeometry(0.03, 0.3, 0.6), -0.5 - d.pod, 0.38, 0.55),
  ]);
  // donkere luchtinlaten (zijbakken + airbox)
  const intakeGeo = merge([
    at(new THREE.CylinderGeometry(0.17, 0.17, 0.06, 16), 0, 1.02, -0.5, Math.PI / 2 - 0.25, 0, 0, new THREE.Vector3(1, 1, 1.3)),
    at(new THREE.BoxGeometry(d.pod * 0.75, 0.24, 0.06), 0.43 + d.pod / 2, 0.5, 0.36),
    at(new THREE.BoxGeometry(d.pod * 0.75, 0.24, 0.06), -0.43 - d.pod / 2, 0.5, 0.36),
  ]);
  // uitlaat
  const exhaustGeo = at(new THREE.CylinderGeometry(0.08, 0.1, 0.35, 16, 1, true), 0, 0.55, -1.9 * L - 0.1, Math.PI / 2);
  // velgspaken
  const spokes = [];
  for (let k = 0; k < 5; k++) spokes.push(at(new THREE.BoxGeometry(0.06, d.wheel * 1.19, 0.043), 0, 0, 0, k * Math.PI * 2 / 5, 0, 0));

  // band: gedraaid profiel met ronde zijkanten
  const r = d.wheel, tw = 0.24 + r * 0.25;
  const tp = [];
  for (let k = 0; k <= 8; k++) { const a = -Math.PI / 2 + (k / 8) * Math.PI; tp.push(new THREE.Vector2(r - 0.09 + Math.cos(a) * 0.09, Math.sin(a) * tw)); }
  tp.unshift(new THREE.Vector2(r * 0.62, -tw)); tp.push(new THREE.Vector2(r * 0.62, tw));
  const tyre = new THREE.LatheGeometry(tp, 32); tyre.rotateZ(Math.PI / 2);
  const rim = new THREE.CylinderGeometry(r * 0.64, r * 0.64, tw * 1.7, 28, 1, true); rim.rotateZ(Math.PI / 2);
  spokes.push(at(new THREE.CylinderGeometry(.09,.09,.13,12),0,0,0,0,0,Math.PI/2),
    at(new THREE.TorusGeometry(r*.60,.019,6,24),0,0,0,0,Math.PI/2));
  const spokeGeo = merge(spokes);
  const axles = merge([-1,1].flatMap(s=>[tipZ-1.3,-1.5*L].map(z=>at(new THREE.CylinderGeometry(r,r,tw*2,12),s*(d.w/2-.1),r,z,0,0,Math.PI/2))));
  const res = { axles, lampGeo, steelGeo:merge([steelGeo,exhaustGeo]), paintGeo, secondGeo, carbonGeo, intakeGeo, exhaustGeo, spokeGeo, tyre, rim, d, tipZ, rz, tw };
  geoCache.set(shapeId, res);
  return res;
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
  hull.push(axis(.13,.64,-2.62,-.65),axis(.64,.42,-.65,1.88),axis(.42,.015,1.88,4.35));
  black.push(axis(.18,.015,3.35,4.38));
  const dome = at(new THREE.SphereGeometry(1,28,16),0,1.17,.97,-.12,0,0,new THREE.Vector3(.39,.46,1.18));
  for (const s of [-1,1]) {
    const x = .76*s;
    hull.push(panel(s,[[.25,2.1],[3.72,-1.34],[3.72,-1.74],[1.22,-1.44],[.25,-2.35]],.9),
      axis(.45,.54,-2.17,.88,x),panel(s,[[.5,-1.3],[2.12,-2.72],[2,-3.04],[.52,-2.67]],.79));
    trim.push(panel(s,[[2.45,-.03],[2.83,-.4],[2.52,-1.61],[2.1,-1.56]],.913),
      panel(s,[[3.36,-.97],[3.74,-1.33],[3.74,-1.77],[3.28,-1.71]],.92,.13));
    const fin = panel(s,[[0,-.8],[1.43,-2.29],[1.43,-2.82],[0,-2.41]],0);
    fin.rotateZ(s*1.22); fin.translate(x,1.1,0); trim.push(fin);
    const cap=panel(s,[[1.21,-2.07],[1.44,-2.29],[1.44,-2.84],[1.21,-2.77]],.008,.092);
    cap.rotateZ(s*1.22); cap.translate(x,1.1,0); black.push(cap);
    // Scharnierlijn, voorrand en een smalle lichtstrook langs de vleugeltip.
    black.push(panel(s,[[1.13,-1.12],[3.65,-1.44],[3.65,-1.47],[1.13,-1.15]],.904,.012));
    alloy.push(panel(s,[[1.12,1.15],[3.31,-.92],[3.28,-.99],[1.12,1.04]],.908,.045));
    black.push(axis(.52,.46,.88,.99,x),axis(.39,.41,-2.67,-2.1,x));
    alloy.push(axis(.43,.48,-2.38,-2.09,x));
    for(let i=0;i<3;i++) alloy.push(at(new THREE.TorusGeometry(.396,.022,6,24),x,.86,-2.64+i*.11));
    lights.push(axis(.34,.34,-2.69,-2.67,x),at(new THREE.BoxGeometry(.09,.08,.42),s*3.71,.89,-1.55));
    fire.push(axis(.012,.316,-4.47,-2.68,x));
  }
  airframe = [merge(hull),merge(trim),merge(alloy),merge(black),dome,merge(lights),merge(fire).translate(0,0,2.68)];
  return airframe;
}

// Bouwt een auto. Voorkant wijst naar +z. Ongeveer 5 m lang.
export function buildCar(look) {
  const Lk = Object.assign({}, DEFAULT_LOOK, look);
  const c2 = Lk.color2 === 'auto' ? autoColor2(Lk.color) : Lk.color2;
  const G = carGeometry(Lk.shape);
  const d = G.d;
  const carbonMat = mat('std', { color: 0x1b1d24, roughness: 0.35, metalness: 0.3 });
  const darkMat = mat('std', { color: 0x050506, roughness: 0.9 });
  const car = new THREE.Group();
  const body = new THREE.Group();
  car.add(body);
  const add = (geo, m) => { const me = new THREE.Mesh(geo, m); me.castShadow = quality !== 'snel'; body.add(me); return me; };
  add(G.paintGeo, mat('paint', { map: patternTexture(Lk.pattern, Lk.color, c2) }));
  add(G.secondGeo, mat('paint', { color: c2 }));
  add(G.carbonGeo, carbonMat);
  add(G.intakeGeo, darkMat);
  add(G.steelGeo, mat('metal', { color: 0x777777, roughness: 0.4, side: THREE.DoubleSide }));
  // helm van de coureur in de tweede kleur, met donker vizier
  const helmet = add(new THREE.SphereGeometry(0.24, 24, 16), mat('paint', { color: c2 }));
  helmet.position.set(0, 1.0, 0.15);
  const visor = add(new THREE.SphereGeometry(0.245, 24, 10, -0.9, 1.8, 1.1, 0.7), mat('metal', { color: 0x111122, roughness: 0.1, metalness: 0.9 }));
  visor.position.copy(helmet.position);
  // achterlicht (gloeit)
  const tail = new THREE.Mesh(merge([G.lampGeo,at(new THREE.BoxGeometry(.31,.1,.05),0,.41,-1.92*d.len)]), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 0.15, 0.2) }));
  
  body.add(tail);
  // boost-vlam (alleen zichtbaar bij boost)
  const flameMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.8, 2.2, 3.0), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.2, 1.6, 16, 1, true), flameMat);
  flame.rotation.x = -Math.PI / 2;
  flame.position.set(0, 0.55, -1.9 * d.len - 0.95);
  flame.visible = false;
  body.add(flame);

  // wielen
  const rimMat = mat('metal', { color: c2, roughness: 0.25, metalness: 0.85, side: THREE.DoubleSide });
  const tyreMat = mat('std', { color: 0x151515, roughness: 0.75 });
  const hubMat = mat('metal', { color: 0xbfc5cc, roughness: 0.2, metalness: 1 });
  const distant = new THREE.Mesh(G.axles,tyreMat);
  distant.visible=false; body.add(distant);
  const wheels = [];
  const wx = d.w / 2 - 0.12 + (Lk.shape === 'beest' ? 0.1 : 0);
  for (const [x, z] of [[wx, G.tipZ - 1.3], [-wx, G.tipZ - 1.3], [wx + 0.04, -1.5 * d.len], [-wx - 0.04, -1.5 * d.len]]) {
    const w = new THREE.Group();
    const spin = new THREE.Group();
    const ty = new THREE.Mesh(G.tyre, tyreMat); ty.castShadow = quality !== 'snel';
    const sp = new THREE.Mesh(G.spokeGeo, hubMat); sp.position.x = x > 0 ? G.tw * 0.85 : -G.tw * 0.85;
    spin.add(ty, new THREE.Mesh(G.rim, rimMat), sp);
    w.add(spin);
    w.position.set(x, d.wheel, z);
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
  const materials = [mat('paint',{color:Lk.color}),mat('paint',{color:c2}),hubMat,carbonMat,
    mat('metal',{color:0x174165,roughness:.09,metalness:.5}),
    new THREE.MeshBasicMaterial({color:new THREE.Color(.32,2.4,4)}),flameMat];
  aircraft().forEach((geo,i)=>jet.add(new THREE.Mesh(geo,materials[i])));
  const jetFlame = jet.children[6];
  jetFlame.position.z = -2.68;
  jet.visible = false;
  car.add(jet);
  car.userData = { wheels, distant, body, radius: d.wheel, flame, jet, jetFlame };
  return car;
}
