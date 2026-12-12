// Het circuit: een gesloten lijn door controlepunten (x, z in meters).
// Tommy's getekende circuit komt hier later in de plaats van TRACK_POINTS.
import * as THREE from '../vendor/three.module.js';

export const TRACK = {
  name: 'Circuit Tommy',
  width: 22,          // breedte van de weg (m)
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
  boosts: [0.04, 0.5, 0.62],   // boostpads, als fractie van de ronde
};

const STEP = 2; // afstand tussen samples (m)

// Bouwt alle samplepunten: positie, richting (tangent), normaal naar links, afstand.
export function buildTrack(def = TRACK) {
  const pts = def.points.map(([x, z]) => new THREE.Vector3(x, 0, z));
  const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
  const length = curve.getLength();
  const n = Math.round(length / STEP);
  const px = new Float32Array(n), pz = new Float32Array(n);
  const tx = new Float32Array(n), tz = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = curve.getPointAt(i / n);
    px[i] = p.x; pz[i] = p.z;
  }
  for (let i = 0; i < n; i++) {
    const a = (i - 1 + n) % n, b = (i + 1) % n;
    let dx = px[b] - px[a], dz = pz[b] - pz[a];
    const l = Math.hypot(dx, dz) || 1;
    tx[i] = dx / l; tz[i] = dz / l;
  }
  const step = length / n;
  return {
    def, n, length, step, px, pz, tx, tz, halfW: def.width / 2,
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
    // Punt op afstand s met zijwaartse offset lat
    at(s, lat = 0) {
      s = ((s % length) + length) % length;
      const f = s / step, i = Math.floor(f) % n, j = (i + 1) % n, t = f - Math.floor(f);
      const x = px[i] + (px[j] - px[i]) * t, z = pz[i] + (pz[j] - pz[i]) * t;
      let ux = tx[i] + (tx[j] - tx[i]) * t, uz = tz[i] + (tz[j] - tz[i]) * t;
      const l = Math.hypot(ux, uz) || 1; ux /= l; uz /= l;
      return { x: x - uz * lat, z: z + ux * lat, tx: ux, tz: uz, i };
    },
  };
}

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// Maakt de 3D-wereld: weg, kerbstones, neonmuren, start/finish, boostpads, omgeving.
export function buildTrackMesh(tr) {
  const g = new THREE.Group();
  const { n, px, pz, halfW } = tr;
  const nx = i => tr.nx(i), nz = i => tr.nz(i);

  // strip-helper: band tussen offset a en b (zijwaarts), hoogte y
  function strip(a, b, y, colorFn, uvScale = 0) {
    const pos = new Float32Array((n + 1) * 2 * 3), col = new Float32Array((n + 1) * 2 * 3), uv = new Float32Array((n + 1) * 2 * 2);
    const idx = [];
    for (let k = 0; k <= n; k++) {
      const i = k % n;
      const ax = px[i] + nx(i) * a, az = pz[i] + nz(i) * a;
      const bx = px[i] + nx(i) * b, bz = pz[i] + nz(i) * b;
      pos.set([ax, y, az, bx, y, bz], k * 6);
      const c = colorFn ? colorFn(k) : [1, 1, 1];
      col.set([...c, ...c], k * 6);
      uv.set([0, k * uvScale, 1, k * uvScale], k * 4);
      if (k < n) { const o = k * 2; idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  // weg met lijntjes-textuur
  const roadTex = canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = '#2b2f3a'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 1400; i++) { c.fillStyle = `rgba(255,255,255,${Math.random() * 0.05})`; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    c.fillStyle = 'rgba(255,255,255,0.55)';
    c.fillRect(w / 2 - 3, 0, 6, h / 2);            // middenstreep (onderbroken)
    c.fillStyle = 'rgba(0,229,255,0.6)';
    c.fillRect(6, 0, 5, h); c.fillRect(w - 11, 0, 5, h); // neon zijlijnen
  });
  roadTex.wrapS = roadTex.wrapT = THREE.RepeatWrapping;
  const road = new THREE.Mesh(strip(halfW, -halfW, 0.02, null, tr.step / 12), new THREE.MeshLambertMaterial({ map: roadTex }));
  g.add(road);

  // kerbs: rood/wit om de 4 m
  const kerbCol = k => (Math.floor(k * tr.step / 4) % 2 ? [0.95, 0.1, 0.25] : [1, 1, 1]);
  const kerbMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  g.add(new THREE.Mesh(strip(halfW + 1.6, halfW, 0.04, kerbCol), kerbMat));
  g.add(new THREE.Mesh(strip(-halfW, -halfW - 1.6, 0.04, kerbCol), kerbMat));

  // neonmuren (lage vangrails die gloeien)
  function wall(off, color) {
    const pos = [], idx = [];
    for (let k = 0; k <= n; k++) {
      const i = k % n;
      const x = px[i] + nx(i) * off, z = pz[i] + nz(i) * off;
      pos.push(x, 0, z, x, 1.3, z);
      if (k < n) { const o = k * 2; idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }));
    g.add(m);
    // gloeiende bovenrand
    const top = [];
    for (let k = 0; k <= n; k++) { const i = k % n; top.push(px[i] + nx(i) * off, 1.35, pz[i] + nz(i) * off); }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(top, 3));
    g.add(new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0xffffff })));
  }
  wall(halfW + 2.2, 0xff2bd6);
  wall(-halfW - 2.2, 0x00e5ff);

  // start/finish: geblokte strook
  const chk = canvasTex(256, 32, (c, w, h) => {
    const s = 16;
    for (let y = 0; y < h / s; y++) for (let x = 0; x < w / s; x++) { c.fillStyle = (x + y) % 2 ? '#111' : '#fff'; c.fillRect(x * s, y * s, s, s); }
  });
  const sf = new THREE.Mesh(new THREE.PlaneGeometry(tr.def.width, 3), new THREE.MeshBasicMaterial({ map: chk }));
  sf.rotation.x = -Math.PI / 2;
  sf.position.set(px[0], 0.05, pz[0]);
  sf.rotation.z = Math.atan2(-tr.tx[0], -tr.tz[0]);
  g.add(sf);
  // startboog
  const arch = new THREE.Group();
  const archMat = new THREE.MeshBasicMaterial({ color: 0xffe600 });
  const postL = new THREE.Mesh(new THREE.BoxGeometry(1, 9, 1), archMat);
  const postR = postL.clone();
  postL.position.set(-halfW - 3.5, 4.5, 0); postR.position.set(halfW + 3.5, 4.5, 0);
  const banner = new THREE.Mesh(new THREE.BoxGeometry(tr.def.width + 8, 2.2, 0.6), new THREE.MeshBasicMaterial({
    map: canvasTex(512, 64, (c, w, h) => {
      c.fillStyle = '#14002e'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#ffe600'; c.font = 'bold 44px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('TURBO TOMMY', w / 2, h / 2 + 2);
    }),
  }));
  banner.position.y = 9;
  arch.add(postL, postR, banner);
  arch.position.set(px[0], 0, pz[0]);
  arch.rotation.y = Math.atan2(tr.tx[0], tr.tz[0]);
  g.add(arch);

  // boostpads
  const boostTex = canvasTex(64, 128, (c, w, h) => {
    c.fillStyle = '#00ffa3'; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#003b2a'; c.lineWidth = 10;
    for (let y = -20; y < h; y += 42) { c.beginPath(); c.moveTo(6, y + 30); c.lineTo(w / 2, y); c.lineTo(w - 6, y + 30); c.stroke(); }
  });
  const boosts = [];
  for (const f of tr.def.boosts) {
    const s = f * tr.length;
    const p = tr.at(s);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(7, 12), new THREE.MeshBasicMaterial({ map: boostTex, transparent: true, opacity: 0.9 }));
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = Math.atan2(-p.tx, -p.tz);
    m.position.set(p.x, 0.06, p.z);
    g.add(m);
    boosts.push({ s, lat: 0, mesh: m });
  }

  // grond met raster
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshLambertMaterial({ color: 0x1a1240 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.05;
  g.add(ground);
  const grid = new THREE.GridHelper(3000, 150, 0x6a35ff, 0x3a2380);
  grid.position.y = -0.02;
  g.add(grid);

  // neontorens rond het circuit (instanced = snel)
  const towerGeo = new THREE.BoxGeometry(1, 1, 1);
  const cols = [0xff2bd6, 0x00e5ff, 0xffe600, 0x00ffa3, 0xff7a00];
  const count = 70;
  const towers = new THREE.InstancedMesh(towerGeo, new THREE.MeshBasicMaterial(), count);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3();
  let rnd = 7;
  const rand = () => ((rnd = (rnd * 16807) % 2147483647) / 2147483647);
  let k = 0;
  for (let tries = 0; tries < 2000 && k < count; tries++) {
    const i = Math.floor(rand() * n);
    const side = rand() < 0.5 ? -1 : 1;
    const off = side * (halfW + 16 + rand() * 60);
    const x = px[i] + nx(i) * off, z = pz[i] + nz(i) * off;
    if (Math.abs(tr.locate(x, z).lat) < halfW + 12) continue; // niet op of vlak naast een ander stuk weg
    const h = 6 + rand() * 30;
    ps.set(x, h / 2, z); sc.set(2 + rand() * 3, h, 2 + rand() * 3);
    m4.compose(ps, q, sc);
    towers.setMatrixAt(k, m4);
    towers.setColorAt(k, new THREE.Color(cols[k % cols.length]));
    k++;
  }
  towers.count = k;
  g.add(towers);

  return { group: g, boosts };
}
