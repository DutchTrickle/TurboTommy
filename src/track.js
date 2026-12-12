// Circuits: een gesloten lijn door controlepunten [x, z] of [x, z, hoogte] in meters,
// plus de hele 3D-wereld eromheen.
import * as THREE from '../vendor/three.module.js';
import { mat, canvasTex, normalFromHeight, speckle, quality } from './gfx.js';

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

export const TRACKS = [TOMMY, ACHTBAAN];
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
  const M = 700, cell = 10;
  const x0 = b.minX - M, z0 = b.minZ - M;
  const W = Math.ceil((b.maxX - b.minX + 2 * M) / cell) + 1, H = Math.ceil((b.maxZ - b.minZ + 2 * M) / cell) + 1;
  const f = new Float32Array(W * H);
  const sx = [], sz = [];
  for (let i = 0; i < n; i += 3) { sx.push(px[i]); sz.push(pz[i]); }
  for (let gz = 0; gz < H; gz++) for (let gx = 0; gx < W; gx++) {
    const x = x0 + gx * cell, z = z0 + gz * cell;
    let best = Infinity;
    for (let k = 0; k < sx.length; k++) { const d = (sx[k] - x) ** 2 + (sz[k] - z) ** 2; if (d < best) best = d; }
    f[gz * W + gx] = Math.sqrt(best);
  }
  tr.dist = (x, z) => {
    const fx = Math.max(0, Math.min(W - 1.001, (x - x0) / cell)), fz = Math.max(0, Math.min(H - 1.001, (z - z0) / cell));
    const ix = Math.floor(fx), iz = Math.floor(fz), ax = fx - ix, az = fz - iz;
    const a = f[iz * W + ix], bb = f[iz * W + ix + 1], c = f[(iz + 1) * W + ix], d = f[(iz + 1) * W + ix + 1];
    return (a * (1 - ax) + bb * ax) * (1 - az) + (c * (1 - ax) + d * ax) * az;
  };
}

// zachte ruis voor heuvels
function hash(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}
const fbm = (x, z) => vnoise(x, z) * 0.55 + vnoise(x * 2.1, z * 2.1) * 0.28 + vnoise(x * 4.3, z * 4.3) * 0.17;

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
  const terrainH = (x, z) => {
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
  for (let i = 0; i < tp.count; i++) {
    const x = tp.getX(i) + b.cx, z = tp.getZ(i) + b.cz;
    const h = terrainH(x, z);
    tp.setX(i, x); tp.setZ(i, z); tp.setY(i, h - 0.05);
    const c = cLow.clone().lerp(cMid, fbm(x * 0.02, z * 0.02)).lerp(cHigh, Math.min(1, h / 120));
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
    for (const x of [0.3, 0.7]) { c.fillStyle = 'rgba(20,20,20,0.18)'; c.fillRect(x * w - 30, 0, 60, h); } // bandensporen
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
  const elevated = i => py[i] > 0.3;
  const high = i => py[i] > 6;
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
    if (py[i] <= 3) continue;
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

  // vangrails: reclameborden + metalen rail
  const boardTex = canvasTex(512, 64, (c, w, h) => {
    const cols = ['#e5262f', '#ffffff', '#1e6fff', '#ffd400', '#00b35c', '#ffffff'];
    const sym = ['★', '◆', '●', '★', '◆', '●']; // symmetrisch: van beide kanten goed leesbaar
    for (let i = 0; i < 6; i++) {
      c.fillStyle = cols[i]; c.fillRect(i * w / 6, 0, w / 6, h);
      c.fillStyle = cols[i] === '#ffffff' || cols[i] === '#ffd400' ? '#111' : '#fff';
      c.font = 'bold 40px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(sym[i], i * w / 6 + w / 12, h / 2 + 2);
    }
  });
  boardTex.wrapT = THREE.ClampToEdgeWrapping;
  const boardMat = mat('std', { map: boardTex, side: THREE.DoubleSide, roughness: 0.5 });
  const railMat = mat('metal', { color: 0xd8dde5, roughness: 0.35, metalness: 0.8, side: THREE.DoubleSide });
  for (const s of [1, -1]) {
    g.add(shadows(new THREE.Mesh(wallGeo(s * W2, i => py[i], i => py[i] + 1.0, tr.step / 50), boardMat)));
    g.add(shadows(new THREE.Mesh(wallGeo(s * (W2 + 0.05), i => py[i] + 1.0, i => py[i] + 1.3, 0), railMat)));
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
    if (p.y > 2.5) continue;
    const base = halfW + 7;
    let side = side0;
    const ok = sd => [-0.5, -0.25, 0, 0.25, 0.5].every(t => {
      const q = tr.at(s0 + t * len, sd * (base + steps * rowD)), q2 = tr.at(s0 + t * len, sd * base);
      return tr.dist(q.x, q.z) > halfW + 8 && tr.dist(q2.x, q2.z) > halfW + 2 && q.y < 2.5;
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
    grp.position.set(p.x, 0, p.z);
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

  // ---- bomen: kruinen van meerdere bollen ----
  let rs = 11;
  const rand = () => ((rs = (rs * 16807) % 2147483647) / 2147483647);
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
  const qq = new THREE.Quaternion(), sv = new THREE.Vector3(), pv = new THREE.Vector3(), m4b = new THREE.Matrix4();
  const greens = [0x2e7d32, 0x3f9142, 0x256b2c, 0x5aa846, 0x4b8f3a, 0x6aa84f];
  trees.forEach(([x, y, z, s], i) => {
    qq.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * 6.28);
    m4b.compose(pv.set(x, y - 0.2, z), qq, sv.set(s, s * (0.85 + rand() * 0.5), s));
    crowns.setMatrixAt(i, m4b); trunks.setMatrixAt(i, m4b);
    crowns.setColorAt(i, new THREE.Color(greens[Math.floor(rand() * greens.length)]));
  });
  // bomen staan ver van de weg: geen schaduw nodig (scheelt veel rekenwerk)
  g.add(crowns, trunks);

  return { group: g, boosts, rings, crowdTime, crowdExcite, startLights, stands: standParts.length, people: crowd.length, trees: trees.length };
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
