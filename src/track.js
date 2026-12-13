// Circuits: een gesloten lijn door controlepunten [x, z] of [x, z, hoogte] in meters,
// plus de hele 3D-wereld eromheen.
import * as THREE from '../vendor/three.module.js';
import { mat, canvasTex, normalFromHeight, speckle, quality } from './gfx.js';

// zachte ruis voor heuvels
function hash(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}
const fbm = (x, z) => vnoise(x, z) * 0.55 + vnoise(x * 2.1, z * 2.1) * 0.28 + vnoise(x * 4.3, z * 4.3) * 0.17;

// --- Circuit 1: Tommy's tekening ---
const TOMMY = {
  id: 'tommy',
  name: 'Circuit Tommy',
  sub: 'Getekend door Tommy',
  width: 22,
  laps: 3,
  // Overgetrokken van Tommy's tekening (12 dec 2026), 1 pixel = 0,32 m. Start op het lange rechte stuk, rijrichting omhoog.
  points: [
    [0, 0], [10, -106], [21, -170], [24, -202], [36, -240], [58, -266], [93, -280], [132, -285], [143, -298],
    [157, -306], [202, -306], [215, -285], [231, -240], [253, -202], [271, -175], [271, -156], [253, -144],
    [226, -149], [196, -165], [164, -184], [143, -186], [130, -170], [130, -144], [146, -106], [175, -69],
    [213, -50], [260, -60], [298, -80], [327, -93], [356, -80], [378, -42], [392, 22], [397, 76], [399, 134],
    [391, 182], [362, 203], [298, 219], [224, 233], [180, 227], [148, 201], [122, 153], [100, 120], [64, 112],
    [39, 128], [29, 163], [30, 196], [20, 226], [0, 240], [-18, 226], [-22, 190], [-17, 140], [-11, 86],
  ],
  boosts: [0.04, 0.16, 0.3, 0.42, 0.5, 0.62, 0.72, 0.85, 0.94],
  rings: [0.1, 0.56, 0.78],
  stands: [[0.985, -1, 70], [0.36, 1, 50], [0.66, -1, 50], [0.9, -1, 45]], // [fractie, kant, lengte]
};

// --- Circuit 2: De Achtbaan. Gemaakt voor de gameplay: breed om in te beuken,
// lange rechte stukken voor boosts, flauwe lange bochten om te driften, een chicane en een brug ---
function achtbaanPoints() {
  const pts = [], N = 48, A = 350;
  const lem = t => { const d = 1 + Math.sin(t) ** 2; return [(A * Math.cos(t)) / d, (A * 1.35 * Math.sin(t) * Math.cos(t)) / d]; };
  for (let k = 0; k < N; k++) {
    const t = Math.PI / 2 - 0.45 + (k / N) * Math.PI * 2; // start op de diagonaal, vlak voor de kruising onderdoor
    let [x, z] = lem(t);
    // brug: hoog bij de tweede kruising (t = 3pi/2), laag bij de eerste (t = pi/2), heuvels ertussen
    const bridge = Math.exp(-(((t - 1.5 * Math.PI) / 0.55) ** 2));
    const t0 = Math.PI / 2 - 0.45, flat = 1 - Math.exp(-(((t - t0) / 0.4) ** 2)) - Math.exp(-(((t - t0 - 2 * Math.PI) / 0.4) ** 2)); // vlak bij start/finish
    const y = 12 * bridge + 4 * Math.sin(2 * (t - Math.PI / 2)) ** 2 * (1 - bridge) * Math.max(0, flat);
    // chicane op de rechterlus: een snelle S (links-rechts)
    const u = (t - 2.25 * Math.PI) / 0.32;
    const ch = Math.abs(u) < 1 ? Math.sin(u * Math.PI) * 24 * (1 - u * u) : 0;
    const [x2, z2] = lem(t + 0.001);
    const l = Math.hypot(x2 - x, z2 - z) || 1;
    const nX = -(z2 - z) / l, nZ = (x2 - x) / l;
    x += nX * ch; z += nZ * ch;
    pts.push([Math.round(x * 10) / 10, Math.round(z * 10) / 10, Math.round(y * 10) / 10]);
  }
  return pts;
}
const ACHTBAAN = {
  id: 'achtbaan',
  name: 'De Achtbaan',
  sub: 'Brug, heuvels en een chicane',
  width: 26,
  laps: 3,
  points: achtbaanPoints(),
  boosts: [0.02, 0.09, 0.2, 0.31, 0.45, 0.52, 0.6, 0.74, 0.83, 0.93],
  rings: [0.14, 0.27, 0.56, 0.79],
  stands: [[0.985, 1, 70], [0.985, -1, 70], [0.25, 1, 50], [0.36, -1, 50], [0.75, 1, 50]],
};

// --- Circuit 3: Vulkaaneiland. Rondje over het strand, in haarspeldbochten de vulkaan op,
// langs de rokende krater en dan steil naar beneden terug naar zee ---
export function volcanoH(x, z) {
  const r = Math.hypot(x, z);
  let h = 64 * Math.pow(Math.max(0, 1 - r / 530), 1.25);
  h += 120 * (1 - THREE.MathUtils.smoothstep(r, 38, 128)); // de vulkaankegel zelf (binnen de kraterweg)
  if (r < 40) h -= 30 * (1 - r / 40) ** 2; // krater
  h += 5 * fbm(x * 0.01 + 3, z * 0.01) * (1 - THREE.MathUtils.smoothstep(r, 420, 520));
  if (r > 500) h = Math.min(h, 1.2 - (r - 500) * 0.06); // strand loopt de zee in
  return Math.max(h, -9);
}
function eilandPoints() {
  // [straal, hoek in graden]
  const pol = [];
  for (let a = 290; a <= 480; a += 12) pol.push([430 + 14 * Math.sin(a * Math.PI / 60), a]);
  // haarspeldbochten de vulkaan op (heen en weer langs de helling), dan de kraterrand, dan steil naar beneden
  pol.push([402, 126], [388, 136], [384, 148], [374, 157], [348, 160], [324, 151], [320, 137], [316, 124], [302, 114], [278, 114],
    [262, 123], [258, 137], [250, 152], [232, 166], [205, 180], [180, 195], [160, 212], [150, 232], [148, 252], [152, 270],
    [195, 276], [262, 270], [330, 263], [392, 257], [424, 262], [432, 275]);
  return pol.map(([r, a]) => {
    const t = a * Math.PI / 180, x = r * Math.cos(t), z = r * Math.sin(t);
    return [Math.round(x * 10) / 10, Math.round(z * 10) / 10, Math.max(1.5, Math.round(volcanoH(x, z) * 10) / 10)];
  });
}
const EILAND = {
  id: 'eiland',
  name: 'Vulkaaneiland',
  sub: 'Strand, haarspeldbochten en een vulkaan',
  theme: 'eiland',
  width: 22,
  laps: 2,
  get points() { return eilandPoints(); },
  boosts: [0.03, 0.1, 0.18, 0.27, 0.36, 0.78, 0.84, 0.9, 0.96],
  rings: [0.22, 0.86],
  stands: [[0.985, 1, 70], [0.985, -1, 70], [0.3, -1, 50]],
};

export const TRACKS = [TOMMY, ACHTBAAN, EILAND];
export const TRACK = TOMMY;

const STEP = 2; // afstand tussen samples (m)

// Bouwt alle samplepunten: positie, hoogte, richting (tangent), afstand.
export function buildTrack(def = TRACK) {
  const pts = def.points.map(([x, z, y = 0]) => new THREE.Vector3(x, y, z));
  const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
  const length = curve.getLength();
  const n = Math.round(length / STEP);
  const px = new Float32Array(n), pz = new Float32Array(n), py = new Float32Array(n);
  const tx = new Float32Array(n), tz = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = curve.getPointAt(i / n);
    px[i] = p.x; pz[i] = p.z; py[i] = Math.max(0, p.y);
  }
  for (let i = 0; i < n; i++) {
    const a = (i - 1 + n) % n, b = (i + 1) % n;
    const dx = px[b] - px[a], dz = pz[b] - pz[a];
    const l = Math.hypot(dx, dz) || 1;
    tx[i] = dx / l; tz[i] = dz / l;
  }
  const step = length / n;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < n; i++) { minX = Math.min(minX, px[i]); maxX = Math.max(maxX, px[i]); minZ = Math.min(minZ, pz[i]); maxZ = Math.max(maxZ, pz[i]); }
  const tr = {
    def, n, length, step, px, pz, py, tx, tz, halfW: def.width / 2,
    bounds: { minX, maxX, minZ, maxZ, cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2 },
    // zijwaartse normaal n = (-tz, tx); 'lat' is de afstand langs n
    nx: i => -tz[i], nz: i => tx[i],
    // Zoek het dichtstbijzijnde sample rond 'hint' (of overal als hint < 0)
    locate(x, z, hint = -1) {
      let best = 0, bd = Infinity;
      if (hint < 0) {
        for (let i = 0; i < n; i++) { const d = (px[i] - x) ** 2 + (pz[i] - z) ** 2; if (d < bd) { bd = d; best = i; } }
      } else {
        for (let k = -40; k <= 40; k++) {
          const i = (hint + k + n) % n;
          const d = (px[i] - x) ** 2 + (pz[i] - z) ** 2;
          if (d < bd) { bd = d; best = i; }
        }
      }
      const i = best;
      const rx = x - px[i], rz = z - pz[i];
      const along = rx * tx[i] + rz * tz[i];
      const lat = rx * -tz[i] + rz * tx[i];
      let s = i * step + along;
      s = ((s % length) + length) % length;
      return { i, s, lat };
    },
    // Punt op afstand s met zijwaartse offset lat (met hoogte y en helling)
    at(s, lat = 0) {
      s = ((s % length) + length) % length;
      const f = s / step, i = Math.floor(f) % n, j = (i + 1) % n, t = f - Math.floor(f);
      const x = px[i] + (px[j] - px[i]) * t, z = pz[i] + (pz[j] - pz[i]) * t;
      const y = py[i] + (py[j] - py[i]) * t;
      let ux = tx[i] + (tx[j] - tx[i]) * t, uz = tz[i] + (tz[j] - tz[i]) * t;
      const l = Math.hypot(ux, uz) || 1; ux /= l; uz /= l;
      return { x: x - uz * lat, z: z + ux * lat, y, slope: (py[j] - py[i]) / step, tx: ux, tz: uz, i };
    },
  };
  buildDistanceField(tr);
  return tr;
}

// Afstand tot de dichtstbijzijnde weg, op een grof raster (voor bomen, heuvels, tribunes)
function buildDistanceField(tr) {
  const { bounds: b, n, px, pz } = tr;
  const M = 700, cell = tr.def.theme === 'eiland' ? 6 : 10;
  const x0 = b.minX - M, z0 = b.minZ - M;
  const W = Math.ceil((b.maxX - b.minX + 2 * M) / cell) + 1, H = Math.ceil((b.maxZ - b.minZ + 2 * M) / cell) + 1;
  const f = new Float32Array(W * H), fy = new Float32Array(W * H);
  const sx = [], sz = [], sy = [];
  for (let i = 0; i < n; i += 3) { sx.push(px[i]); sz.push(pz[i]); sy.push(tr.py[i]); }
  for (let gz = 0; gz < H; gz++) for (let gx = 0; gx < W; gx++) {
    const x = x0 + gx * cell, z = z0 + gz * cell;
    let best = Infinity, bk = 0;
    for (let k = 0; k < sx.length; k++) { const d = (sx[k] - x) ** 2 + (sz[k] - z) ** 2; if (d < best) { best = d; bk = k; } }
    f[gz * W + gx] = Math.sqrt(best); fy[gz * W + gx] = sy[bk];
  }
  tr.roadY = (x, z) => {
    const fx = Math.max(0, Math.min(W - 1.001, (x - x0) / cell)), fz = Math.max(0, Math.min(H - 1.001, (z - z0) / cell));
    const ix = Math.floor(fx), iz = Math.floor(fz), ax = fx - ix, az = fz - iz;
    const a = fy[iz * W + ix], bb = fy[iz * W + ix + 1], c = fy[(iz + 1) * W + ix], d = fy[(iz + 1) * W + ix + 1];
    return (a * (1 - ax) + bb * ax) * (1 - az) + (c * (1 - ax) + d * ax) * az;
  };
  tr.dist = (x, z) => {
    const fx = Math.max(0, Math.min(W - 1.001, (x - x0) / cell)), fz = Math.max(0, Math.min(H - 1.001, (z - z0) / cell));
    const ix = Math.floor(fx), iz = Math.floor(fz), ax = fx - ix, az = fz - iz;
    const a = f[iz * W + ix], bb = f[iz * W + ix + 1], c = f[(iz + 1) * W + ix], d = f[(iz + 1) * W + ix + 1];
    return (a * (1 - ax) + bb * ax) * (1 - az) + (c * (1 - ax) + d * ax) * az;
  };
}

function mergeGeos(list, normals = true) {
  const parts = list.map(x => (x.index ? x.toNonIndexed() : x));
  let cnt = 0; parts.forEach(p => { cnt += p.attributes.position.count; });
  const pos = new Float32Array(cnt * 3), nor = new Float32Array(cnt * 3);
  let o = 0;
  for (const p of parts) {
    if (!p.attributes.normal) p.computeVertexNormals();
    pos.set(p.attributes.position.array, o * 3);
    if (normals) nor.set(p.attributes.normal.array, o * 3);
    o += p.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return out;
}

// Maakt de 3D-wereld: weg, kerbs, vangrails, brug, boostvakken, turbo-ringen, tribunes, publiek, bomen, heuvels.
export function buildTrackMesh(tr) {
  const g = new THREE.Group();
  const { n, px, pz, py, halfW } = tr;
  const nx = i => tr.nx(i), nz = i => tr.nz(i);
  const hi = quality !== 'snel';
  const shadows = (m, cast = true, receive = true) => { m.castShadow = cast && hi; m.receiveShadow = receive && hi; return m; };

  // strip-helper: band tussen zijwaartse offset a en b, op hoogte weg + dy; 'only' kiest welke stukken
  function strip(a, b, dy, colorFn, uvScale = 0, only = null, flip = false) {
    const pos = [], col = [], uv = [], idx = [];
    let v = 0, prevIn = false;
    for (let k = 0; k <= n; k++) {
      const i = k % n;
      const inside = !only || only(i) || only((i + 1) % n) || only((i - 1 + n) % n);
      if (!inside) { prevIn = false; continue; }
      const y = py[i] + dy;
      pos.push(px[i] + nx(i) * a, y, pz[i] + nz(i) * a, px[i] + nx(i) * b, y, pz[i] + nz(i) * b);
      const c = colorFn ? colorFn(k) : [1, 1, 1];
      col.push(...c, ...c);
      uv.push(0, k * uvScale, 1, k * uvScale);
      if (prevIn) { const o = v - 2; if (flip) idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); else idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
      v += 2; prevIn = true;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }
  // verticale wand langs de baan op offset 'off'; yBot/yTop zijn functies van sample i
  function wallGeo(off, yBot, yTop, uvScale, only = null) {
    const pos = [], uv = [], idx = [];
    let v = 0, prevIn = false;
    for (let k = 0; k <= n; k++) {
      const i = k % n;
      const inside = !only || only(i) || only((i + 1) % n) || only((i - 1 + n) % n);
      if (!inside) { prevIn = false; continue; }
      const x = px[i] + nx(i) * off, z = pz[i] + nz(i) * off;
      pos.push(x, yBot(i), z, x, yTop(i), z);
      uv.push(k * uvScale, 0, k * uvScale, 1);
      if (prevIn) { const o = v - 2; idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
      v += 2; prevIn = true;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  // ---- heuvels en gras ----
  const b = tr.bounds;
  const island = tr.def.theme === 'eiland';
  const terrainH = island
    ? (x, z) => { // vulkaan; vlak bij de weg sluit het terrein aan op de weg
      const d = tr.dist(x, z), base = volcanoH(x, z);
      const k = THREE.MathUtils.smoothstep(d, halfW + 3, halfW + 28);
      return (tr.roadY(x, z) - 0.6) * (1 - k) + base * k;
    }
    : (x, z) => {
      const d = tr.dist(x, z);
      const ramp = THREE.MathUtils.smoothstep(d, halfW + 70, 520);
      return ramp * (25 + 110 * fbm(x * 0.004, z * 0.004)) + THREE.MathUtils.smoothstep(d, halfW + 30, 200) * 3 * fbm(x * 0.03, z * 0.03);
    };
  const size = Math.max(b.maxX - b.minX, b.maxZ - b.minZ) + 1700;
  const segs = hi ? 180 : 90;
  const tg = new THREE.PlaneGeometry(size, size, segs, segs);
  tg.rotateX(-Math.PI / 2);
  const tp = tg.attributes.position, tcol = [];
  const cLow = new THREE.Color(0x5aa83f), cMid = new THREE.Color(0x3f8a34), cHigh = new THREE.Color(0x7c8f5a);
  const cSand = new THREE.Color(0xe3cf9a), cWet = new THREE.Color(0xb59b68), cRock = new THREE.Color(0x7a6656), cAsh = new THREE.Color(0x55493f);
  for (let i = 0; i < tp.count; i++) {
    const x = tp.getX(i) + b.cx, z = tp.getZ(i) + b.cz;
    const h = terrainH(x, z);
    tp.setX(i, x); tp.setZ(i, z); tp.setY(i, h - 0.05);
    let c;
    if (island) {
      const r = Math.hypot(x, z);
      c = cLow.clone().lerp(cMid, fbm(x * 0.02, z * 0.02));
      c.lerp(cRock, THREE.MathUtils.smoothstep(h, 40, 56) * 0.95).lerp(cAsh, THREE.MathUtils.smoothstep(h, 70, 120) * (0.6 + 0.4 * fbm(x * 0.05, z * 0.05)));
      if (r < 130) c.lerp(new THREE.Color(0x8a3a1a), Math.max(0, fbm(Math.atan2(z, x) * 8, r * 0.02) - 0.62) * 2.5 * (1 - r / 130)); // oude lavastromen
      c.lerp(cSand, THREE.MathUtils.smoothstep(r, 455, 485)).lerp(cWet, THREE.MathUtils.smoothstep(r, 505, 530));
    } else c = cLow.clone().lerp(cMid, fbm(x * 0.02, z * 0.02)).lerp(cHigh, Math.min(1, h / 120));
    tcol.push(c.r, c.g, c.b);
  }
  tg.setAttribute('color', new THREE.Float32BufferAttribute(tcol, 3));
  tg.computeVertexNormals();
  const grassTex = canvasTex(512, 512, (c, w, h) => {
    c.fillStyle = '#a0a0a0'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      const x = Math.random() * w, y = Math.random() * h, l = 4 + Math.random() * 7;
      c.strokeStyle = `rgba(${Math.random() < 0.5 ? '60,80,40' : '230,255,200'},${0.12 + Math.random() * 0.2})`;
      c.lineWidth = 1.2; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (Math.random() - 0.5) * 3, y - l); c.stroke();
    }
  });
  const uvA = tg.attributes.uv;
  for (let i = 0; i < uvA.count; i++) uvA.setXY(i, uvA.getX(i) * size / 6, uvA.getY(i) * size / 6);
  const ground = new THREE.Mesh(tg, mat('std', { map: grassTex, vertexColors: true, roughness: 1 }));
  shadows(ground, false, true);
  g.add(ground);

  // ---- asfalt met reliëf ----
  const roadTex = canvasTex(512, 512, (c, w, h) => {
    c.fillStyle = '#4d5158'; c.fillRect(0, 0, w, h);
    speckle(c, w, h, 14000, 2, ['rgba(0,0,0,0.12)', 'rgba(255,255,255,0.08)', 'rgba(120,110,100,0.15)']);
    // Rubber richting de racelijn, fijne naden en afgesleten randen.
    const wear=c.createLinearGradient(0,0,w,0);
    for(const [p,a] of [[0,.5],[.09,0],[.28,.19],[.34,.22],[.48,.06],[.69,.2],[.76,.18],[.91,0],[1,.5]])
      wear.addColorStop(p,'rgba(6,10,19,'+a+')');
    c.fillStyle=wear; c.fillRect(0,0,w,h);
    for(let i=0;i<110;i++){
      c.fillStyle=i%2?'#ffffff08':'#08091016';
      c.fillRect((i*137)%w,0,1+i%3,h);
    }
    c.fillStyle = 'rgba(255,255,255,0.92)';
    c.fillRect(w / 2 - 5, 0, 10, h / 2);
    c.fillRect(8, 0, 10, h); c.fillRect(w - 18, 0, 10, h);
  });
  const roadNorm = hi ? normalFromHeight(256, 256, (c, w, h) => {
    c.fillStyle = '#808080'; c.fillRect(0, 0, w, h);
    speckle(c, w, h, 9000, 2, ['#000', '#fff', '#555', '#aaa']);
  }, 1.4) : null;
  const road = new THREE.Mesh(strip(halfW, -halfW, 0.02, null, tr.step / 12), mat('std', { map: roadTex, normalMap: roadNorm, normalScale: 0.35, roughness: 0.95 }));
  shadows(road, false, true);
  g.add(road);

  // brug en talud
  const concrete = mat('std', { color: 0xb8b4ac, roughness: 0.95, side: THREE.DoubleSide });
  const elevated = i => !island && py[i] > 0.3;
  const high = i => !island && py[i] > 6;
  const W2 = halfW + 2.6;
  g.add(shadows(new THREE.Mesh(strip(W2, -W2, -1.2, null, 0, high, true), concrete))); // onderkant brugdek
  for (const s of [1, -1]) {
    // talud (dicht) waar de weg laag verhoogd is, brugrand waar hij hoog is
    g.add(shadows(new THREE.Mesh(wallGeo(s * W2, () => -0.5, i => py[i], 0, i => elevated(i) && !high(i)), concrete)));
    g.add(shadows(new THREE.Mesh(wallGeo(s * W2, i => py[i] - 1.2, i => py[i], 0, high), concrete)));
  }
  const pillarGeo = new THREE.CylinderGeometry(0.9, 1.1, 1, 16);
  const onOtherRoad = (x, z, i0) => {
    for (let i = 0; i < n; i += 2) {
      const di = Math.min(Math.abs(i - i0), n - Math.abs(i - i0));
      if (di < 40) continue;
      if ((px[i] - x) ** 2 + (pz[i] - z) ** 2 < (halfW + 4) ** 2) return true;
    }
    return false;
  };
  for (let i = 0; i < n; i += 10) {
    if (island || py[i] <= 3) continue;
    for (const s of [1, -1]) {
      const x = px[i] + nx(i) * s * (halfW - 1), z = pz[i] + nz(i) * s * (halfW - 1);
      if (onOtherRoad(x, z, i)) continue;
      const pl = new THREE.Mesh(pillarGeo, concrete);
      pl.scale.y = py[i] - 1.2; pl.position.set(x, (py[i] - 1.2) / 2, z);
      g.add(shadows(pl));
    }
  }

  // kerbs: rood/wit om de 4 m, iets verhoogd
  const kerbCol = k => (Math.floor(k * tr.step / 4) % 2 ? [0.85, 0.06, 0.1] : [1, 1, 1]);
  const kerbMat = mat('std', { vertexColors: true, roughness: 0.6 });
  g.add(shadows(new THREE.Mesh(strip(halfW + 1.6, halfW, 0.07, kerbCol), kerbMat), false));
  g.add(shadows(new THREE.Mesh(strip(-halfW, -halfW - 1.6, 0.07, kerbCol), kerbMat), false));
  const runMat = mat('std', { color: 0xc9c2a8, roughness: 1 });
  g.add(shadows(new THREE.Mesh(strip(W2, halfW + 1.6, 0.03, null), runMat), false));
  g.add(shadows(new THREE.Mesh(strip(-halfW - 1.6, -W2, 0.03, null), runMat), false));

  // ---- reclameborden: verzonnen merken (echte merken mogen we niet namaken) ----
  const ADS = [
    { name: 'TURBO COLA', sub: 'Bruist als een raket', bg: ['#d7141a', '#9e0b10'], fg: '#ffffff', logo: 'wave' },
    { name: 'RAKET', sub: 'brandstof', bg: ['#ffd400', '#f4b400'], fg: '#111111', logo: 'flame' },
    { name: 'BERGSE BANDEN', sub: 'Grip in elke bocht', bg: ['#1b1b1f', '#000000'], fg: '#ffd400', logo: 'tyre' },
    { name: 'ZOEF AIR', sub: 'Vlieg met ons mee', bg: ['#3fa9f5', '#1565c0'], fg: '#ffffff', logo: 'plane' },
    { name: 'KNAL CHIPS', sub: 'Extra krokant', bg: ['#2e9e3f', '#1b6e2a'], fg: '#fff35a', logo: 'star' },
    { name: 'PIXEL', sub: 'phones', bg: ['#ffffff', '#e6e9ef'], fg: '#2242c8', logo: 'dot' },
    { name: 'SNELLE SNACKS', sub: 'Lekker onderweg', bg: ['#ff7a00', '#e25b00'], fg: '#ffffff', logo: 'circle' },
    { name: 'VROEM', sub: 'verzekeringen', bg: ['#0d2a5c', '#061a3d'], fg: '#ffffff', logo: 'shield' },
    { name: 'IJSKOUD', sub: 'het lekkerste ijs', bg: ['#ff8fc8', '#ff5fae'], fg: '#ffffff', logo: 'circle' },
    { name: 'TOMMY RACING', sub: 'team', bg: ['#111111', '#2a2a2a'], fg: '#ffffff', logo: 'check' },
  ];
  const CELL_W = 512, CELL_H = 64, COLS = 2, ROWS = 8;
  const adTex = canvasTex(CELL_W * COLS, CELL_H * ROWS, (c) => {
    ADS.forEach((ad, k) => {
      const ox = (k % COLS) * CELL_W, oy = Math.floor(k / COLS) * CELL_H;
      const gr = c.createLinearGradient(0, oy, 0, oy + CELL_H); gr.addColorStop(0, ad.bg[0]); gr.addColorStop(1, ad.bg[1]);
      c.fillStyle = gr; c.fillRect(ox, oy, CELL_W, CELL_H);
      c.fillStyle = 'rgba(255,255,255,0.15)'; c.fillRect(ox, oy, CELL_W, 6); // glans bovenrand
      // logo
      const lx = ox + 40, ly = oy + CELL_H / 2;
      c.save(); c.fillStyle = ad.fg; c.strokeStyle = ad.fg; c.lineWidth = 5;
      if (ad.logo === 'wave') { c.beginPath(); c.moveTo(lx - 26, ly + 6); c.bezierCurveTo(lx - 10, ly - 18, lx + 8, ly + 22, lx + 26, ly - 6); c.stroke(); }
      if (ad.logo === 'flame') { c.beginPath(); c.moveTo(lx, ly - 22); c.quadraticCurveTo(lx + 22, ly, lx, ly + 22); c.quadraticCurveTo(lx - 22, ly, lx, ly - 22); c.fill(); }
      if (ad.logo === 'tyre') { c.lineWidth = 9; c.beginPath(); c.arc(lx, ly, 18, 0, 7); c.stroke(); c.lineWidth = 3; c.beginPath(); c.arc(lx, ly, 7, 0, 7); c.stroke(); }
      if (ad.logo === 'plane') { c.beginPath(); c.moveTo(lx - 26, ly + 2); c.lineTo(lx + 26, ly - 4); c.lineTo(lx + 26, ly + 2); c.lineTo(lx - 26, ly + 6); c.fill(); c.beginPath(); c.moveTo(lx - 4, ly); c.lineTo(lx + 8, ly - 20); c.lineTo(lx + 14, ly - 20); c.lineTo(lx + 8, ly); c.fill(); }
      if (ad.logo === 'star') { c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? 9 : 22; c.lineTo(lx + Math.cos(a) * rr, ly + Math.sin(a) * rr); } c.fill(); }
      if (ad.logo === 'dot') { c.beginPath(); c.arc(lx, ly, 16, 0, 7); c.fill(); }
      if (ad.logo === 'circle') { c.beginPath(); c.arc(lx, ly, 20, 0, 7); c.fill(); c.fillStyle = ad.bg[0]; c.beginPath(); c.arc(lx, ly, 10, 0, 7); c.fill(); }
      if (ad.logo === 'shield') { c.beginPath(); c.moveTo(lx - 18, ly - 20); c.lineTo(lx + 18, ly - 20); c.lineTo(lx + 18, ly); c.quadraticCurveTo(lx, ly + 24, lx - 18, ly); c.closePath(); c.fill(); }
      if (ad.logo === 'check') { for (let yy = 0; yy < 4; yy++) for (let xx = 0; xx < 4; xx++) if ((xx + yy) % 2) c.fillRect(lx - 20 + xx * 10, ly - 20 + yy * 10, 10, 10); }
      c.restore();
      c.fillStyle = ad.fg; c.textBaseline = 'middle'; c.textAlign = 'left';
      c.font = 'italic 900 40px system-ui, Arial, sans-serif';
      c.fillText(ad.name, ox + 82, ly + 1);
      const wName = c.measureText(ad.name).width;
      c.font = '600 22px system-ui, Arial, sans-serif'; c.globalAlpha = 0.85;
      c.fillText(ad.sub, ox + 82 + wName + 14, ly + 3); c.globalAlpha = 1;
    });
  });
  adTex.wrapS = adTex.wrapT = THREE.ClampToEdgeWrapping;
  // borden van ~8 m, elk met een eigen reclame; aan de ene kant de tekst omdraaien zodat hij vanaf de weg leesbaar is
  function adBoards(off, flipU) {
    const pos = [], uv = [], idx = [];
    const per = Math.max(2, Math.round(8 / tr.step));
    let v = 0;
    for (let k0 = 0; k0 < n; k0 += per) {
      const ad = Math.floor(hash(k0 * 0.37, off) * ADS.length);
      const u0 = (ad % COLS) / COLS, v0 = 1 - (Math.floor(ad / COLS) + 1) / ROWS, du = 1 / COLS, dv = 1 / ROWS;
      for (let j = 0; j <= per; j++) {
        const i = (k0 + j) % n, f = j / per;
        const x = px[i] + nx(i) * off, z = pz[i] + nz(i) * off;
        pos.push(x, py[i] + 0.05, z, x, py[i] + 1.0, z);
        const uu = u0 + (flipU ? 1 - f : f) * du;
        uv.push(uu, v0 + 0.004, uu, v0 + dv - 0.004);
        if (j > 0) { const o = v - 2; idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
        v += 2;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }
  const boardMat = mat('std', { map: adTex, side: THREE.DoubleSide, roughness: 0.45 });
  const railMat = mat('metal', { color: 0xd8dde5, roughness: 0.35, metalness: 0.8, side: THREE.DoubleSide });
  for (const s of [1, -1]) {
    g.add(shadows(new THREE.Mesh(adBoards(s * W2, s > 0), boardMat)));
    g.add(shadows(new THREE.Mesh(wallGeo(s * (W2 + 0.05), i => py[i] + 1.0, i => py[i] + 1.3, 0), railMat)));
  }
  // vanghek boven de vangrail (gaas met doorkijk)
  if (hi) {
    const fenceTex = canvasTex(128, 128, (c, w, h) => {
      c.clearRect(0, 0, w, h); c.strokeStyle = 'rgba(200,205,210,0.95)'; c.lineWidth = 3;
      for (let k = -h; k < w + h; k += 16) { c.beginPath(); c.moveTo(k, 0); c.lineTo(k + h, h); c.stroke(); c.beginPath(); c.moveTo(k, h); c.lineTo(k + h, 0); c.stroke(); }
    });
    fenceTex.repeat.set(1, 1);
    const fenceMat = mat('metal', { map: fenceTex, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.6 });
    fenceMat.transparent = false; fenceMat.alphaTest = 0.5;
    for (const s of [1, -1]) {
      const fg = wallGeo(s * (W2 + 0.4), i => py[i] + 1.3, i => py[i] + 4.2, tr.step / 3);
      const uvs = fg.attributes.uv; for (let i = 0; i < uvs.count; i++) uvs.setY(i, uvs.getY(i) * 2.9 / 2.2);
      g.add(new THREE.Mesh(fg, fenceMat));
    }
    // palen van het hek
    const postGeo = new THREE.CylinderGeometry(0.07, 0.07, 3.0, 6); postGeo.translate(0, 1.5, 0);
    const postsIdx = [];
    for (let i = 0; i < n; i += 4) postsIdx.push(i);
    const posts = new THREE.InstancedMesh(postGeo, railMat, postsIdx.length * 2);
    const m4p = new THREE.Matrix4();
    postsIdx.forEach((i, k) => {
      for (const [j, sgn] of [[0, 1], [1, -1]]) { m4p.makeTranslation(px[i] + nx(i) * sgn * (W2 + 0.4), py[i] + 1.25, pz[i] + nz(i) * sgn * (W2 + 0.4)); posts.setMatrixAt(k * 2 + j, m4p); }
    });
    g.add(posts);
  }
  // bandenstapels (rood-wit) aan de buitenkant van scherpe bochten
  {
    const tyreTex = canvasTex(64, 64, (c, w, h) => {
      for (let y = 0; y < 4; y++) { c.fillStyle = '#141414'; c.fillRect(0, y * 16, w, 16); c.fillStyle = '#2a2a2a'; c.fillRect(0, y * 16 + 6, w, 3); }
      c.fillStyle = '#ffffff'; c.fillRect(0, 16, w, 16);
      c.fillStyle = '#d7141a'; c.fillRect(0, 48, w, 16);
    });
    const tyreGeo = new THREE.CylinderGeometry(0.42, 0.42, 1.1, 12, 1); tyreGeo.translate(0, 0.55, 0);
    const spots = [];
    for (let i = 0; i < n; i += 1) {
      const j = (i + 8) % n;
      const turn = Math.atan2(Math.sin(Math.atan2(tr.tx[j], tr.tz[j]) - Math.atan2(tr.tx[i], tr.tz[i])), Math.cos(Math.atan2(tr.tx[j], tr.tz[j]) - Math.atan2(tr.tx[i], tr.tz[i])));
      if (Math.abs(turn) < 0.35) continue; // alleen in scherpe bochten
      const out = turn > 0 ? 1 : -1; // buitenkant van de bocht
      spots.push([i, out]);
    }
    const tyres = new THREE.InstancedMesh(tyreGeo, mat('std', { map: tyreTex, roughness: 0.9 }), spots.length * 2);
    const m4t = new THREE.Matrix4();
    let cnt = 0;
    for (const [i, out] of spots) for (const dd of [0.45, 1.3]) {
      const o = out * (W2 - dd);
      m4t.makeTranslation(px[i] + nx(i) * o, py[i], pz[i] + nz(i) * o);
      tyres.setMatrixAt(cnt++, m4t);
    }
    tyres.count = cnt;
    shadows(tyres, false, true);
    g.add(tyres);
  }

  // ---- start/finish ----
  const chk = canvasTex(256, 32, (c, w, h) => {
    const s = 16;
    for (let y = 0; y < h / s; y++) for (let x = 0; x < w / s; x++) { c.fillStyle = (x + y) % 2 ? '#111' : '#fff'; c.fillRect(x * s, y * s, s, s); }
  });
  chk.wrapS = chk.wrapT = THREE.ClampToEdgeWrapping;
  const sf = new THREE.Mesh(new THREE.PlaneGeometry(tr.def.width, 3), mat('std', { map: chk, roughness: 0.7 }));
  sf.rotation.x = -Math.PI / 2;
  sf.rotation.z = Math.atan2(-tr.tx[0], -tr.tz[0]);
  sf.position.set(px[0], py[0] + 0.05, pz[0]);
  shadows(sf, false);
  g.add(sf);
  const arch = new THREE.Group();
  const archMat = mat('metal', { color: 0x2a3140, roughness: 0.4, metalness: 0.7 });
  for (const x of [-halfW - 3.8, halfW + 3.8]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.6, 11, 20), archMat);
    post.position.set(x, 5.5, 0); arch.add(shadows(post));
  }
  const bannerTex = canvasTex(1024, 128, (c, w, h) => {
    const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#ff3a44'); gr.addColorStop(1, '#b3121c');
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
    c.fillStyle = '#fff'; c.font = 'italic 900 92px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('TURBO TOMMY', w / 2, h / 2 + 4);
  });
  bannerTex.wrapS = bannerTex.wrapT = THREE.ClampToEdgeWrapping;
  const bannerMat = mat('std', { map: bannerTex, roughness: 0.4 });
  const banner = new THREE.Mesh(new THREE.BoxGeometry(tr.def.width + 9, 2.6, 0.7), [archMat, archMat, archMat, archMat, bannerMat, bannerMat]);
  banner.position.y = 11;
  arch.add(shadows(banner));
  const startLights = [];
  for (let k = 0; k < 5; k++) {
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 8), new THREE.MeshBasicMaterial({ color: 0x331111 }));
    l.position.set((k - 2) * 1.2, 9.2, -0.45); arch.add(l); startLights.push(l);
  }
  arch.position.set(px[0], py[0], pz[0]);
  arch.rotation.y = Math.atan2(tr.tx[0], tr.tz[0]);
  g.add(arch);

  // ---- boostvakken (gloeien op 'super' dankzij de bloom) ----
  const boostTex = canvasTex(64, 128, (c, w, h) => {
    c.fillStyle = '#00b8e6'; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#ffffff'; c.lineWidth = 10; c.lineJoin = 'round';
    for (let y = -20; y < h; y += 42) { c.beginPath(); c.moveTo(6, y + 30); c.lineTo(w / 2, y); c.lineTo(w - 6, y + 30); c.stroke(); }
  });
  const boostMat = new THREE.MeshBasicMaterial({ map: boostTex, color: new THREE.Color(1.5, 1.5, 1.5) });
  const boosts = [];
  tr.def.boosts.forEach((f, k) => {
    const s = f * tr.length, lat = [0, -5, 5][k % 3];
    const p = tr.at(s, lat);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(6, 12), boostMat);
    m.rotation.order = 'YXZ';
    m.rotation.y = Math.atan2(p.tx, p.tz) + Math.PI; m.rotation.x = -Math.PI / 2 + Math.atan(p.slope);
    m.position.set(p.x, p.y + 0.09, p.z);
    g.add(m);
    boosts.push({ s, lat, mesh: m });
  });

  // ---- turbo-ringen ----
  const rings = [];
  const ringMat = new THREE.MeshStandardMaterial({ color: 0xffc400, emissive: 0xffa000, emissiveIntensity: 1.4, roughness: 0.3, metalness: 0.6 });
  const ringInner = new THREE.MeshBasicMaterial({ color: 0xff7a00, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });
  for (const f of tr.def.rings) {
    const s = f * tr.length;
    const p = tr.at(s, 0);
    const grp = new THREE.Group();
    const torus = new THREE.Mesh(new THREE.TorusGeometry(6, 0.55, 16, 64), ringMat);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(6, 48), ringInner);
    grp.add(torus, disc);
    grp.position.set(p.x, p.y + 6.5, p.z);
    grp.rotation.y = Math.atan2(p.tx, p.tz);
    g.add(grp);
    rings.push({ s, lat: 0, mesh: grp, torus });
  }

  // ---- tribunes met publiek ----
  const crowd = [];
  const standMat = mat('std', { color: 0xa7aebb, roughness: 0.9 });
  const seatMat = mat('std', { color: 0x2f6fd6, roughness: 0.7 });
  const roofMat = mat('std', { color: 0xe5262f, roughness: 0.6 });
  const steps = 7, rowH = 0.75, rowD = 1.3;
  const standParts = [];
  for (const [f, side0, len] of tr.def.stands) {
    const s0 = f * tr.length;
    const p = tr.at(s0, 0);
    if (!island && p.y > 2.5) continue;
    const base = halfW + 7;
    let side = side0;
    const ok = sd => [-0.5, -0.25, 0, 0.25, 0.5].every(t => {
      const q = tr.at(s0 + t * len, sd * (base + steps * rowD)), q2 = tr.at(s0 + t * len, sd * base);
      return tr.dist(q.x, q.z) > halfW + 8 && tr.dist(q2.x, q2.z) > halfW + 2 && (island || q.y < 2.5);
    });
    if (!ok(side)) side = -side;
    if (!ok(side)) continue;
    const grp = new THREE.Group();
    for (let r = 0; r < steps; r++) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(len, rowH * (r + 1), rowD), standMat);
      st.position.set(0, rowH * (r + 1) / 2, base + r * rowD + rowD / 2);
      grp.add(shadows(st));
      const seat = new THREE.Mesh(new THREE.BoxGeometry(len, 0.12, 0.45), seatMat);
      seat.position.set(0, rowH * (r + 1) + 0.06, base + r * rowD + rowD * 0.8);
      grp.add(seat);
      for (let k = 0; k < len / 0.95 - 1; k++) {
        if (Math.random() < 0.15) continue;
        crowd.push({ grp, x: -len / 2 + 0.6 + k * 0.95 + (Math.random() - 0.5) * 0.2, y: rowH * (r + 1), z: base + r * rowD + rowD * 0.4 });
      }
    }
    const back = new THREE.Mesh(new THREE.BoxGeometry(len, rowH * steps + 5, 0.4), standMat);
    back.position.set(0, (rowH * steps + 5) / 2, base + steps * rowD + 0.2);
    grp.add(shadows(back));
    const roof = new THREE.Mesh(new THREE.BoxGeometry(len + 2, 0.3, steps * rowD + 3), roofMat);
    roof.rotation.x = -0.1;
    roof.position.set(0, rowH * steps + 5, base + steps * rowD / 2);
    grp.add(shadows(roof));
    for (let x = -len / 2; x <= len / 2 + 0.1; x += len / 4) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, rowH * steps + 5, 10), railMat);
      post.position.set(x, (rowH * steps + 5) / 2, base + 0.3);
      grp.add(shadows(post));
    }
    grp.position.set(p.x, island ? p.y - 0.1 : 0, p.z);
    grp.rotation.y = Math.atan2(p.tx, p.tz) + (side > 0 ? -Math.PI / 2 : Math.PI / 2);
    grp.updateMatrixWorld();
    g.add(grp);
    standParts.push(grp);
  }

  // publiek: poppetjes met benen, romp, hoofd, haar of pet en zwaaiende armen; springen via de shader
  const crowdTime = { value: 0 }, crowdExcite = { value: 0.3 };
  const SH_Y = 1.08; // schouderhoogte
  function animate(m, arms = false) {
    m.onBeforeCompile = sh => {
      sh.uniforms.uTime = crowdTime; sh.uniforms.uEx = crowdExcite;
      let code = '#include <begin_vertex>\n float ph = float(gl_InstanceID) * 1.731;\n float jump = abs(sin(uTime * (5.0 + mod(ph, 3.0)) + ph)) * (0.05 + uEx * 0.4);\n';
      if (arms) {
        code += ` float side = sign(transformed.x);
 float a = side * (0.4 + 0.5 * uEx + sin(uTime * (7.0 + mod(ph, 2.0)) + ph) * (0.2 + uEx * 0.5));
 vec3 sh0 = vec3(0.21 * side, ${SH_Y.toFixed(2)}, 0.0); vec3 rel = transformed - sh0;
 transformed = sh0 + vec3(rel.x * cos(a) - rel.y * sin(a), rel.x * sin(a) + rel.y * cos(a), rel.z);\n`;
      }
      code += ' transformed.y += jump;';
      sh.vertexShader = 'uniform float uTime; uniform float uEx;\n' + sh.vertexShader.replace('#include <begin_vertex>', code);
    };
    return m;
  }
  if (crowd.length) {
    const seg = hi ? 7 : 5; // laag gehouden: er zitten duizenden mensjes op de tribunes
    const torso = new THREE.CapsuleGeometry(0.19, 0.34, 2, seg - 1); torso.scale(1, 1, 0.7); torso.translate(0, 0.83, 0);
    const legs = [-0.09, 0.09].map(x => { const l = new THREE.CylinderGeometry(0.075, 0.07, 0.52, 5, 1, true); l.translate(x, 0.32, 0.06); return l; });
    const bodyGeo = mergeGeos([torso]);
    const legGeo = mergeGeos(legs);
    const headGeo = new THREE.SphereGeometry(0.15, seg, seg - 2); headGeo.translate(0, 1.3, 0);
    // armen hangen naar beneden vanaf de schouder; de shader draait ze omhoog (juichen)
    const armParts = [], handParts = [];
    for (const s of [-1, 1]) {
      const a = new THREE.CylinderGeometry(0.05, 0.045, 0.46, 5, 1, true); a.translate(0.21 * s, SH_Y - 0.23, 0); armParts.push(a);
      const h = new THREE.SphereGeometry(0.06, 4, 2); h.translate(0.21 * s, SH_Y - 0.48, 0); handParts.push(h);
    }
    const armGeo = mergeGeos(armParts), handGeo = mergeGeos(handParts);
    const hairGeo = new THREE.SphereGeometry(0.158, seg + 1, 3, 0, Math.PI * 2, 0, Math.PI / 2.1); hairGeo.translate(0, 1.32, -0.012);
    const capGeo = mergeGeos([
      (() => { const c = new THREE.SphereGeometry(0.165, seg + 1, 3, 0, Math.PI * 2, 0, Math.PI / 2.4); c.translate(0, 1.33, 0); return c; })(),
      (() => { const v = new THREE.CylinderGeometry(0.14, 0.14, 0.025, 7, 1, false, -Math.PI / 2, Math.PI); v.translate(0, 1.36, 0.07); return v; })(),
    ]);
    const N = crowd.length;
    const mk = (geo, arms) => new THREE.InstancedMesh(geo, animate(mat('std', { roughness: 0.8 }), arms), N);
    const bodies = mk(bodyGeo), legsM = mk(legGeo), heads = mk(headGeo), arms = mk(armGeo, true), hands = mk(handGeo, true), hair = mk(hairGeo), caps = mk(capGeo);
    const all = [bodies, legsM, heads, arms, hands, hair, caps];
    const shirt = [0xe5262f, 0x1e6fff, 0xffd400, 0x00b35c, 0xff7a00, 0xffffff, 0x9b30ff, 0xff2bd6, 0x00c2d1, 0x222631];
    const pants = [0x2b3a55, 0x3b3b3b, 0x1f2a44, 0x6b5a45, 0x111111];
    const skin = [0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524, 0xffdbac, 0x5c3a21];
    const hairC = [0x2b1b0e, 0x5a3a1a, 0xd9b26a, 0x111111, 0x8a3b12];
    const m4 = new THREE.Matrix4(), v = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), col = new THREE.Color();
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
    const pick = a => a[Math.floor(Math.random() * a.length)];
    crowd.forEach((c, i) => {
      v.set(c.x, c.y, c.z).applyMatrix4(c.grp.matrixWorld);
      c.grp.getWorldQuaternion(q); q.multiply(turn); // gezicht naar de weg
      sc.setScalar(0.9 + Math.random() * 0.2);
      m4.compose(v, q, sc);
      for (const m of all) m.setMatrixAt(i, m4);
      const sh = pick(shirt), sk = pick(skin);
      bodies.setColorAt(i, col.setHex(sh)); arms.setColorAt(i, col.setHex(sh));
      legsM.setColorAt(i, col.setHex(pick(pants)));
      heads.setColorAt(i, col.setHex(sk)); hands.setColorAt(i, col.setHex(sk));
      if (Math.random() < 0.35) { caps.setColorAt(i, col.setHex(pick(shirt))); hair.setMatrixAt(i, zero); hair.setColorAt(i, col.setHex(0)); }
      else { hair.setColorAt(i, col.setHex(pick(hairC))); caps.setMatrixAt(i, zero); caps.setColorAt(i, col.setHex(0)); }
    });
    for (const m of all) { m.frustumCulled = false; m.castShadow = false; g.add(m); }
    // vlaggen die wapperen boven het publiek
    const flagGeo = new THREE.PlaneGeometry(1.1, 0.7, 8, 1); flagGeo.translate(0.55, 2.15, 0);
    const poleGeo = new THREE.CylinderGeometry(0.02, 0.02, 1.4, 5); poleGeo.translate(0, 1.8, 0);
    const flagIdx = crowd.map((_, i) => i).filter(() => Math.random() < 0.05);
    if (flagIdx.length) {
      const fm = mat('std', { side: THREE.DoubleSide, roughness: 0.8 });
      fm.onBeforeCompile = sh => {
        sh.uniforms.uTime = crowdTime;
        sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n float ph = float(gl_InstanceID) * 2.3; transformed.z += sin(uTime * 6.0 - transformed.x * 4.0 + ph) * 0.18 * transformed.x; transformed.y += abs(sin(uTime * 5.0 + ph)) * 0.15;');
      };
      const flags = new THREE.InstancedMesh(flagGeo, fm, flagIdx.length);
      const poles = new THREE.InstancedMesh(poleGeo, mat('std', { color: 0xdddddd }), flagIdx.length);
      const fc = [0xe5262f, 0x1e6fff, 0xffd400, 0x00b35c, 0xff7a00, 0xffffff];
      flagIdx.forEach((ci, k) => { const mm = new THREE.Matrix4(); bodies.getMatrixAt(ci, mm); flags.setMatrixAt(k, mm); poles.setMatrixAt(k, mm); flags.setColorAt(k, col.setHex(fc[k % fc.length])); });
      flags.frustumCulled = poles.frustumCulled = false;
      g.add(flags, poles);
    }
  }

  let rs = 11;
  const rand = () => ((rs = (rs * 16807) % 2147483647) / 2147483647);
  const qq = new THREE.Quaternion(), sv = new THREE.Vector3(), pv = new THREE.Vector3(), m4b = new THREE.Matrix4();
  // Verre horizon, buiten de speelruimte. Eén draw call per landschap.
  const cx=(b.minX+b.maxX)/2, cz=(b.minZ+b.maxZ)/2;
  const city=tr.def.id==='achtbaan';
  if(city){
    const windows=canvasTex(128,256,(c,w,h)=>{
      c.fillStyle='#324762'; c.fillRect(0,0,w,h);
      for(let y=4;y<h;y+=8) for(let x=2;x<w;x+=8){
        c.fillStyle=(x*y)%17<3?'#ffc989':(y%32===4?'#668dab':'#94bdd0');
        c.fillRect(x,y,6,5);
      }
    });
    const blocks=new THREE.InstancedMesh(new THREE.BoxGeometry(),mat('std',{map:windows,roughness:.36}),96);
    const tower=new THREE.Object3D();
    for(let i=0;i<96;i++){
      const a=i/96*6.283, h=105+260*Math.pow(Math.sin(i*1.72),6);
      tower.position.set(cx+Math.cos(a)*(size*.51),h/2-10,cz+Math.sin(a)*(size*.51));
      tower.scale.set(48+i%4*11,h,62); tower.rotation.y=-a; tower.updateMatrix();
      blocks.setMatrixAt(i,tower.matrix);
    }
    g.add(blocks);
  } else {
    const peaks=new THREE.PlaneGeometry(1,1,192,10);
    const pos=peaks.attributes.position, colors=[];
    for(let i=0;i<pos.count;i++){
      const a=(i%193)*Math.PI/96, row=Math.floor(i/193)/10;
      const x=Math.cos(a), z=Math.sin(a);
      const ridge=fbm(8*x,8*z), r=size*.52+(1-row)*340+ridge*85;
      const h=(1-row)*(310+ridge*350+75*Math.cos(23*a))-65;
      pos.setXYZ(i,cx+x*r,h,cz+z*r);
      const color=new THREE.Color(island?0x65536a:0x516581);
      color.lerp(new THREE.Color(0xe4f6ff),THREE.MathUtils.smoothstep(h,235,340)*(island ? .15 : 1));
      colors.push(color.r,color.g,color.b);
    }
    peaks.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    peaks.computeVertexNormals();
    g.add(new THREE.Mesh(peaks,mat('std',{vertexColors:true,flatShading:true,side:THREE.DoubleSide})));
  }
  const extra = { update: null };
  if (!island) {
  // ---- bomen: kruinen van meerdere bollen ----
  const trees = [];
  const maxTrees = quality === 'super' ? 600 : quality === 'mooi' ? 400 : 220;
  for (let tries = 0; tries < 15000 && trees.length < maxTrees; tries++) {
    const x = b.minX - 420 + rand() * (b.maxX - b.minX + 840), z = b.minZ - 420 + rand() * (b.maxZ - b.minZ + 840);
    const d = tr.dist(x, z);
    if (d < halfW + 16 || d > 430) continue;
    if (standParts.some(sp => (sp.position.x - x) ** 2 + (sp.position.z - z) ** 2 < 65 ** 2)) continue;
    trees.push([x, terrainH(x, z), z, 0.7 + rand() * 0.9]);
  }
  const blob = (r, x, y, z) => { const s = new THREE.IcosahedronGeometry(r, 1); s.translate(x, y, z); return s; };
  const crownGeo = mergeGeos([blob(2.7, 0, 6.3, 0), blob(2.1, 1.6, 5.4, 0.6), blob(2.1, -1.4, 5.6, -0.5), blob(1.9, 0.1, 7.7, -0.3)]);
  {
    // zachte normalen vanaf het midden van de kruin (ziet er boller uit)
    const pa = crownGeo.attributes.position, na = crownGeo.attributes.normal;
    for (let i = 0; i < pa.count; i++) { const vx = pa.getX(i), vy = pa.getY(i) - 6.2, vz = pa.getZ(i); const l = Math.hypot(vx, vy, vz) || 1; na.setXYZ(i, vx / l, vy / l, vz / l); }
  }
  const trunkGeo = new THREE.CylinderGeometry(0.3, 0.5, 5, 10); trunkGeo.translate(0, 2.5, 0);
  const crowns = new THREE.InstancedMesh(crownGeo, mat('std', { roughness: 0.9 }), trees.length);
  const trunks = new THREE.InstancedMesh(trunkGeo, mat('std', { color: 0x6b4226, roughness: 1 }), trees.length);
  const greens = [0x2e7d32, 0x3f9142, 0x256b2c, 0x5aa846, 0x4b8f3a, 0x6aa84f];
  trees.forEach(([x, y, z, s], i) => {
    qq.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * 6.28);
    m4b.compose(pv.set(x, y - 0.2, z), qq, sv.set(s, s * (0.85 + rand() * 0.5), s));
    crowns.setMatrixAt(i, m4b); trunks.setMatrixAt(i, m4b);
    crowns.setColorAt(i, new THREE.Color(greens[Math.floor(rand() * greens.length)]));
  });
  // bomen staan ver van de weg: geen schaduw nodig (scheelt veel rekenwerk)
  g.add(crowns, trunks);

  } else {
    // ---- zee ----
    const waterNorm = hi ? normalFromHeight(256, 256, (c, w, h) => {
      c.fillStyle = '#808080'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) { c.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.25)'; c.beginPath(); c.ellipse(Math.random() * w, Math.random() * h, 6 + Math.random() * 14, 2 + Math.random() * 4, 0, 0, 7); c.fill(); }
    }, 2.5) : null;
    if (waterNorm) waterNorm.repeat.set(160, 160);
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(size * 1.6, size * 1.6), mat('metal', { color: 0x1a6e8e, roughness: 0.08, metalness: 0.25, normalMap: waterNorm, normalScale: 0.6 }));
    sea.rotation.x = -Math.PI / 2; sea.position.set(b.cx, 0.0, b.cz);
    shadows(sea, false, true);
    g.add(sea);
    // ondiep, lichter water vlak bij het strand
    const shallow = new THREE.Mesh(new THREE.RingGeometry(470, 620, 96), new THREE.MeshBasicMaterial({ color: 0x5fd3d0, transparent: true, opacity: 0.35, depthWrite: false }));
    shallow.rotation.x = -Math.PI / 2; shallow.position.y = 0.05;
    g.add(shallow);
    // ---- palmbomen ----
    const palms = [];
    for (let tries = 0; tries < 12000 && palms.length < (quality === 'snel' ? 140 : 300); tries++) {
      const ang = rand() * Math.PI * 2, r = 120 + rand() * 400;
      const x = Math.cos(ang) * r, z = Math.sin(ang) * r;
      if (tr.dist(x, z) < halfW + 12) continue;
      const h = terrainH(x, z);
      if (h < 0.8 || h > 34) continue;
      if (standParts.some(sp => (sp.position.x - x) ** 2 + (sp.position.z - z) ** 2 < 55 ** 2)) continue;
      palms.push([x, h, z, 0.8 + rand() * 0.5, rand() * 6.28, 0.15 + rand() * 0.25]);
    }
    // stam: gebogen buis van segmenten
    const trunkPts = [];
    for (let k = 0; k <= 8; k++) { const t = k / 8; trunkPts.push(new THREE.Vector3(t * t * 2.2, t * 9, 0)); }
    const trunkGeo2 = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(trunkPts), 10, 0.28, 7, false);
    // bladeren: 7 hangende bladen van kleine strookjes
    const leafParts = [];
    for (let k = 0; k < 7; k++) {
      const lg = new THREE.PlaneGeometry(4.2, 0.9, 6, 1);
      const lp = lg.attributes.position;
      for (let i = 0; i < lp.count; i++) { const x = lp.getX(i) + 2.1; lp.setX(i, x); lp.setY(i, lp.getY(i) * (1 - x / 4.6)); lp.setZ(i, -0.12 * x * x); }
      lg.rotateX(-Math.PI / 2); lg.rotateZ(-0.25); lg.rotateY(k * Math.PI * 2 / 7 + 0.3);
      lg.translate(2.2, 9, 0);
      leafParts.push(lg);
    }
    const leafGeo = mergeGeos(leafParts);
    const trunkM = new THREE.InstancedMesh(trunkGeo2, mat('std', { color: 0x8a6a45, roughness: 1 }), palms.length);
    const leafM = new THREE.InstancedMesh(leafGeo, mat('std', { color: 0x3c9a3a, roughness: 0.8, side: THREE.DoubleSide }), palms.length);
    palms.forEach(([x, y, z, sc, rot], i) => {
      qq.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot);
      m4b.compose(pv.set(x, y - 0.2, z), qq, sv.set(sc, sc, sc));
      trunkM.setMatrixAt(i, m4b); leafM.setMatrixAt(i, m4b);
      leafM.setColorAt(i, new THREE.Color().setHSL(0.27 + rand() * 0.06, 0.55, 0.32 + rand() * 0.1));
    });
    g.add(trunkM, leafM);
    // ---- rotsblokken op de helling ----
    const rocks = [];
    for (let tries = 0; tries < 4000 && rocks.length < 160; tries++) {
      const ang = rand() * Math.PI * 2, r = 60 + rand() * 380;
      const x = Math.cos(ang) * r, z = Math.sin(ang) * r;
      if (tr.dist(x, z) < halfW + 8) continue;
      rocks.push([x, terrainH(x, z), z, 1 + rand() * 3.5]);
    }
    const rockM = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), mat('std', { color: 0x5b5048, roughness: 1, flatShading: true }), rocks.length);
    rocks.forEach(([x, y, z, sc], i) => {
      qq.setFromEuler(new THREE.Euler(rand() * 3, rand() * 3, rand() * 3));
      m4b.compose(pv.set(x, y, z), qq, sv.set(sc, sc * 0.7, sc));
      rockM.setMatrixAt(i, m4b);
    });
    shadows(rockM, false, true);
    g.add(rockM);
    // ---- krater: gloeiende lava en rook ----
    const lava = new THREE.Mesh(new THREE.CircleGeometry(38, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 0.9, 0.15) }));
    lava.rotation.x = -Math.PI / 2; lava.position.set(0, volcanoH(0, 0) + 3, 0);
    g.add(lava);
    const smokeCv = document.createElement('canvas'); smokeCv.width = smokeCv.height = 64;
    const sg = smokeCv.getContext('2d'), sgr = sg.createRadialGradient(32, 32, 4, 32, 32, 30);
    sgr.addColorStop(0, 'rgba(255,255,255,0.8)'); sgr.addColorStop(1, 'rgba(255,255,255,0)');
    sg.fillStyle = sgr; sg.fillRect(0, 0, 64, 64);
    const smokeT = new THREE.CanvasTexture(smokeCv);
    const puffs = [];
    for (let k = 0; k < 26; k++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeT, transparent: true, depthWrite: false, color: 0x8a8580, opacity: 0.6 }));
      g.add(sp);
      puffs.push({ sp, t: k / 26 });
    }
    const top = volcanoH(0, 0) + 4;
    extra.update = dt => {
      for (const p of puffs) {
        p.t = (p.t + dt * 0.035) % 1;
        const t = p.t;
        p.sp.position.set(Math.sin(t * 9 + p.t) * 10 + t * 70, top + t * 220, Math.cos(t * 7) * 10 + t * 25);
        p.sp.scale.setScalar(25 + t * 110);
        p.sp.material.opacity = Math.min(1, t * 6) * (1 - t) * 0.7;
      }
      lava.material.color.setRGB(3.0 + Math.sin(performance.now() / 300) * 0.4, 0.9, 0.15);
    };
  }

  return { group: g, boosts, rings, crowdTime, crowdExcite, startLights, stands: standParts.length, people: crowd.length, update: extra.update };
}

// Kleine plattegrond van een circuit (voor het kiesscherm)
export function drawMiniMap(canvas, def, color = '#ffd400') {
  const tr = buildTrack(def);
  const c = canvas.getContext('2d'), W = canvas.width, H = canvas.height;
  const b = tr.bounds, pad = 18;
  const s = Math.min((W - 2 * pad) / (b.maxX - b.minX), (H - 2 * pad) / (b.maxZ - b.minZ));
  const ox = W / 2 - b.cx * s, oz = H / 2 - b.cz * s;
  const P = k => [ox + tr.px[k] * s, oz + tr.pz[k] * s];
  c.clearRect(0, 0, W, H);
  c.lineJoin = 'round'; c.lineCap = 'round';
  for (const [lw, col] of [[Math.max(8, def.width * s + 4), 'rgba(0,0,0,0.4)'], [Math.max(5, def.width * s), color]]) {
    c.lineWidth = lw; c.strokeStyle = col; c.beginPath();
    for (let i = 0; i <= tr.n; i++) c.lineTo(...P(i % tr.n));
    c.stroke();
  }
  // brug: bovenste stuk er nog eens overheen, met rand
  for (const [lw, col] of [[Math.max(9, def.width * s + 5), 'rgba(0,0,0,0.5)'], [Math.max(5, def.width * s), color]]) {
    c.lineWidth = lw; c.strokeStyle = col; c.beginPath(); let on = false;
    for (let i = 0; i <= tr.n; i++) { const k = i % tr.n; if (tr.py[k] > 9) { if (!on) c.moveTo(...P(k)); else c.lineTo(...P(k)); on = true; } else on = false; }
    c.stroke();
  }
  c.fillStyle = '#fff'; c.strokeStyle = '#000'; c.lineWidth = 2;
  c.beginPath(); c.arc(...P(0), 7, 0, 7); c.fill(); c.stroke();
  return tr;
}
