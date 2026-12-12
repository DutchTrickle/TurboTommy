// Het circuit: een gesloten lijn door controlepunten (x, z in meters).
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
  boosts: [0.04, 0.16, 0.3, 0.42, 0.5, 0.62, 0.72, 0.85, 0.94],   // boostvakken, als fractie van de ronde
  rings: [0.1, 0.56, 0.78],     // turbo-ringen (extra sterke boost)
  stands: [[0.985, -1, 70], [0.36, 1, 50], [0.66, -1, 50], [0.9, -1, 45]], // tribunes: [fractie, kant, lengte]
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
// Maakt de 3D-wereld: weg, kerbstones, vangrails, start/finish, boostvakken, turbo-ringen, tribunes, bomen.
export function buildTrackMesh(tr) {
  const g = new THREE.Group();
  const { n, px, pz, halfW } = tr;
  const nx = i => tr.nx(i), nz = i => tr.nz(i);
  const lam = o => new THREE.MeshLambertMaterial(o);

  // strip-helper: band tussen zijwaartse offset a en b, hoogte y
  function strip(a, b, y, colorFn, uvScale = 0) {
    const pos = new Float32Array((n + 1) * 6), col = new Float32Array((n + 1) * 6), uv = new Float32Array((n + 1) * 4);
    const idx = [];
    for (let k = 0; k <= n; k++) {
      const i = k % n;
      pos.set([px[i] + nx(i) * a, y, pz[i] + nz(i) * a, px[i] + nx(i) * b, y, pz[i] + nz(i) * b], k * 6);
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
  // verticale wand langs de baan op offset 'off', van y0 tot y1
  function wallGeo(off, y0, y1, uvScale) {
    const pos = [], uv = [], idx = [];
    for (let k = 0; k <= n; k++) {
      const i = k % n, x = px[i] + nx(i) * off, z = pz[i] + nz(i) * off;
      pos.push(x, y0, z, x, y1, z); uv.push(k * uvScale, 0, k * uvScale, 1);
      if (k < n) { const o = k * 2; idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  // lucht: grote bol met kleurverloop
  const skyGeo = new THREE.SphereGeometry(1400, 24, 12);
  const sc = [], top = new THREE.Color(0x2f7fe0), hor = new THREE.Color(0xcfe8ff);
  for (let i = 0; i < skyGeo.attributes.position.count; i++) {
    const y = skyGeo.attributes.position.getY(i) / 1400;
    const c = hor.clone().lerp(top, Math.pow(Math.max(0, y), 0.6));
    sc.push(c.r, c.g, c.b);
  }
  skyGeo.setAttribute('color', new THREE.Float32BufferAttribute(sc, 3));
  g.add(new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })));
  // zon
  const sun = new THREE.Mesh(new THREE.CircleGeometry(60, 32), new THREE.MeshBasicMaterial({ color: 0xfffbe0, fog: false }));
  sun.position.set(600, 700, -900); sun.lookAt(0, 0, 0);
  g.add(sun);

  // gras
  const grassTex = canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = '#4caf3a'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 3000; i++) { const v = Math.random(); c.fillStyle = v < 0.5 ? 'rgba(30,110,30,0.35)' : 'rgba(140,210,90,0.3)'; c.fillRect(Math.random() * w, Math.random() * h, 3, 3); }
  });
  grassTex.wrapS = grassTex.wrapT = THREE.RepeatWrapping;
  grassTex.repeat.set(150, 150);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), lam({ map: grassTex }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(190, -0.05, -30);
  g.add(ground);

  // asfalt
  const roadTex = canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = '#5a5e66'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 2500; i++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * 0.08})`; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    c.fillStyle = 'rgba(255,255,255,0.85)';
    c.fillRect(w / 2 - 3, 0, 6, h / 2);
    c.fillRect(5, 0, 6, h); c.fillRect(w - 11, 0, 6, h);
  });
  roadTex.wrapS = roadTex.wrapT = THREE.RepeatWrapping;
  g.add(new THREE.Mesh(strip(halfW, -halfW, 0.02, null, tr.step / 12), lam({ map: roadTex })));

  // kerbs: rood/wit om de 4 m
  const kerbCol = k => (Math.floor(k * tr.step / 4) % 2 ? [0.9, 0.08, 0.12] : [1, 1, 1]);
  const kerbMat = lam({ vertexColors: true });
  g.add(new THREE.Mesh(strip(halfW + 1.6, halfW, 0.04, kerbCol), kerbMat));
  g.add(new THREE.Mesh(strip(-halfW, -halfW - 1.6, 0.04, kerbCol), kerbMat));
  // uitloopstrook (lichtgrijs grind)
  const runMat = lam({ color: 0xc9c2a8 });
  g.add(new THREE.Mesh(strip(halfW + 2.2, halfW + 1.6, 0.03, null), runMat));
  g.add(new THREE.Mesh(strip(-halfW - 1.6, -halfW - 2.2, 0.03, null), runMat));

  // vangrails: reclameborden in vrolijke kleuren
  const boardTex = canvasTex(512, 64, (c, w, h) => {
    const cols = ['#e5262f', '#ffffff', '#1e6fff', '#ffd400', '#00b35c', '#ffffff'];
    const words = ['★', '◆', '●', '★', '◆', '●']; // symmetrisch: van beide kanten goed leesbaar
    for (let i = 0; i < 6; i++) {
      c.fillStyle = cols[i]; c.fillRect(i * w / 6, 0, w / 6, h);
      c.fillStyle = cols[i] === '#ffffff' || cols[i] === '#ffd400' ? '#111' : '#fff';
      c.font = 'bold 40px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(words[i], i * w / 6 + w / 12, h / 2 + 2);
    }
  });
  boardTex.wrapS = THREE.RepeatWrapping;
  const boardMat = lam({ map: boardTex, side: THREE.DoubleSide });
  const railMat = lam({ color: 0xdfe3ea });
  for (const s of [1, -1]) {
    g.add(new THREE.Mesh(wallGeo(s * (halfW + 2.2), 0, 1.0, tr.step / 50), boardMat));
    g.add(new THREE.Mesh(wallGeo(s * (halfW + 2.25), 1.0, 1.25, 0), railMat));
  }

  // start/finish
  const chk = canvasTex(256, 32, (c, w, h) => {
    const s = 16;
    for (let y = 0; y < h / s; y++) for (let x = 0; x < w / s; x++) { c.fillStyle = (x + y) % 2 ? '#111' : '#fff'; c.fillRect(x * s, y * s, s, s); }
  });
  const sf = new THREE.Mesh(new THREE.PlaneGeometry(tr.def.width, 3), new THREE.MeshBasicMaterial({ map: chk }));
  sf.rotation.x = -Math.PI / 2;
  sf.rotation.z = Math.atan2(-tr.tx[0], -tr.tz[0]);
  sf.position.set(px[0], 0.05, pz[0]);
  g.add(sf);
  // startboog met lichten
  const arch = new THREE.Group();
  const archMat = new THREE.MeshPhongMaterial({ color: 0x1f2533, shininess: 60 });
  for (const x of [-halfW - 3.5, halfW + 3.5]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.6, 10, 16), archMat);
    post.position.set(x, 5, 0); arch.add(post);
  }
  const banner = new THREE.Mesh(new THREE.BoxGeometry(tr.def.width + 8, 2.4, 0.6), [archMat, archMat, archMat, archMat,
    new THREE.MeshBasicMaterial({ map: canvasTex(512, 64, (c, w, h) => {
      c.fillStyle = '#e5262f'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#fff'; c.font = 'italic bold 46px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('TURBO TOMMY', w / 2, h / 2 + 2);
    }) })]);
  banner.material[5] = banner.material[4];
  banner.position.y = 10;
  arch.add(banner);
  arch.position.set(px[0], 0, pz[0]);
  arch.rotation.y = Math.atan2(tr.tx[0], tr.tz[0]);
  g.add(arch);

  // boostvakken
  const boostTex = canvasTex(64, 128, (c, w, h) => {
    c.fillStyle = '#00e5ff'; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#ffffff'; c.lineWidth = 10; c.lineJoin = 'round';
    for (let y = -20; y < h; y += 42) { c.beginPath(); c.moveTo(6, y + 30); c.lineTo(w / 2, y); c.lineTo(w - 6, y + 30); c.stroke(); }
  });
  boostTex.wrapT = THREE.RepeatWrapping;
  const boostMat = new THREE.MeshBasicMaterial({ map: boostTex });
  const boosts = [];
  tr.def.boosts.forEach((f, k) => {
    const s = f * tr.length, lat = [0, -5, 5][k % 3];
    const p = tr.at(s, lat);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(6, 12), boostMat);
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = Math.atan2(-p.tx, -p.tz);
    m.position.set(p.x, 0.06, p.z);
    g.add(m);
    boosts.push({ s, lat, mesh: m });
  });

  // turbo-ringen: groot, draaiend, rijd erdoorheen voor extra turbo
  const rings = [];
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd400 });
  const ringInner = new THREE.MeshBasicMaterial({ color: 0xff7a00, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false });
  for (const f of tr.def.rings) {
    const s = f * tr.length;
    const p = tr.at(s, 0);
    const grp = new THREE.Group();
    const torus = new THREE.Mesh(new THREE.TorusGeometry(6, 0.55, 12, 40), ringMat);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(6, 40), ringInner);
    grp.add(torus, disc);
    grp.position.set(p.x, 6.5, p.z);
    grp.rotation.y = Math.atan2(p.tx, p.tz);
    g.add(grp);
    rings.push({ s, lat: 0, mesh: grp, torus });
  }

  // vrije plek? (niet op of vlak naast de weg)
  const free = (x, z, margin) => Math.abs(tr.locate(x, z).lat) > halfW + margin;

  // tribunes met publiek
  const crowd = [];
  const standMat = lam({ color: 0x9aa3b5 }), roofMat = lam({ color: 0xe5262f, side: THREE.DoubleSide });
  const steps = 7, rowH = 0.8, rowD = 1.4;
  const standParts = [];
  for (const [f, side0, len] of tr.def.stands) {
    const s0 = f * tr.length;
    const p = tr.at(s0, 0);
    // kies de kant waar plek is
    let side = side0, base = halfW + 6;
    const ok = sd => [-0.5, 0, 0.5].every(t => { const q = tr.at(s0 + t * len, sd * (base + steps * rowD)); return free(q.x, q.z, 4); });
    if (!ok(side)) side = -side;
    if (!ok(side)) continue;
    const grp = new THREE.Group();
    for (let r = 0; r < steps; r++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(len, rowH * (r + 1), rowD), standMat);
      b.position.set(0, rowH * (r + 1) / 2, base + r * rowD + rowD / 2);
      grp.add(b);
      for (let k = 0; k < len / 0.9 - 1; k++) {
        if (Math.random() < 0.12) continue;
        crowd.push({ grp, x: -len / 2 + 0.6 + k * 0.9 + (Math.random() - 0.5) * 0.2, y: rowH * (r + 1), z: base + r * rowD + rowD * 0.45 });
      }
    }
    const back = new THREE.Mesh(new THREE.BoxGeometry(len, rowH * steps + 4, 0.3), standMat);
    back.position.set(0, (rowH * steps + 4) / 2, base + steps * rowD + 0.2);
    grp.add(back);
    const roof = new THREE.Mesh(new THREE.PlaneGeometry(len + 2, steps * rowD + 3), roofMat);
    roof.rotation.x = Math.PI / 2 - 0.12;
    roof.position.set(0, rowH * steps + 4, base + steps * rowD / 2);
    grp.add(roof);
    for (const x of [-len / 2, 0, len / 2]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, rowH * steps + 4, 8), lam({ color: 0xffffff }));
      post.position.set(x, (rowH * steps + 4) / 2, base + 0.3);
      grp.add(post);
    }
    // de tribune staat met de voorkant naar de weg
    grp.position.set(p.x, 0, p.z);
    grp.rotation.y = Math.atan2(p.tx, p.tz) + (side > 0 ? -Math.PI / 2 : Math.PI / 2);
    // lokaal: x = langs de weg, +z = van de weg af
    grp.updateMatrixWorld();
    g.add(grp);
    standParts.push(grp);
  }
  // publiek: lijfjes en hoofdjes als instanced mesh, springen op en neer via de shader
  const crowdTime = { value: 0 }, crowdExcite = { value: 0.3 };
  function bounce(mat) {
    mat.onBeforeCompile = sh => {
      sh.uniforms.uTime = crowdTime; sh.uniforms.uEx = crowdExcite;
      sh.vertexShader = 'uniform float uTime; uniform float uEx;\n' + sh.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n float ph = float(gl_InstanceID) * 1.731; transformed.y += abs(sin(uTime * (5.0 + mod(ph, 3.0)) + ph)) * (0.08 + uEx * 0.45);');
    };
    return mat;
  }
  if (crowd.length) {
    const bodyGeo = new THREE.CapsuleGeometry(0.22, 0.45, 3, 8); bodyGeo.translate(0, 0.45, 0);
    const headGeo = new THREE.SphereGeometry(0.17, 8, 6); headGeo.translate(0, 1.05, 0);
    const bodies = new THREE.InstancedMesh(bodyGeo, bounce(lam({})), crowd.length);
    const heads = new THREE.InstancedMesh(headGeo, bounce(lam({})), crowd.length);
    const shirt = [0xe5262f, 0x1e6fff, 0xffd400, 0x00b35c, 0xff7a00, 0xffffff, 0x9b30ff, 0xff2bd6, 0x00c2d1];
    const skin = [0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524, 0xffdbac];
    const m4 = new THREE.Matrix4(), v = new THREE.Vector3();
    crowd.forEach((c, i) => {
      v.set(c.x, c.y, c.z).applyMatrix4(c.grp.matrixWorld);
      m4.makeTranslation(v.x, v.y, v.z);
      bodies.setMatrixAt(i, m4); heads.setMatrixAt(i, m4);
      bodies.setColorAt(i, new THREE.Color(shirt[Math.floor(Math.random() * shirt.length)]));
      heads.setColorAt(i, new THREE.Color(skin[Math.floor(Math.random() * skin.length)]));
    });
    bodies.frustumCulled = heads.frustumCulled = false;
    g.add(bodies, heads);
  }

  // bomen (instanced)
  let rnd = 11;
  const rand = () => ((rnd = (rnd * 16807) % 2147483647) / 2147483647);
  const trees = [];
  for (let tries = 0; tries < 4000 && trees.length < 260; tries++) {
    const x = -250 + rand() * 900, z = -560 + rand() * 1000;
    if (!free(x, z, 14)) continue;
    if (standParts.some(sp => sp.position.distanceTo(new THREE.Vector3(x, 0, z)) < 55)) continue;
    trees.push([x, z, 0.8 + rand() * 0.8]);
  }
  const crownGeo = new THREE.IcosahedronGeometry(3.2, 1); crownGeo.translate(0, 6.2, 0);
  const trunkGeo = new THREE.CylinderGeometry(0.35, 0.5, 4, 8); trunkGeo.translate(0, 2, 0);
  const crowns = new THREE.InstancedMesh(crownGeo, lam({ flatShading: true }), trees.length);
  const trunks = new THREE.InstancedMesh(trunkGeo, lam({ color: 0x7a4b2a }), trees.length);
  const q = new THREE.Quaternion(), sv = new THREE.Vector3(), pv = new THREE.Vector3(), m4 = new THREE.Matrix4();
  const greens = [0x2e8b3a, 0x3fa34d, 0x267a33, 0x59b84a];
  trees.forEach(([x, z, s], i) => {
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * 6.28);
    m4.compose(pv.set(x, 0, z), q, sv.set(s, s * (0.9 + rand() * 0.4), s));
    crowns.setMatrixAt(i, m4); trunks.setMatrixAt(i, m4);
    crowns.setColorAt(i, new THREE.Color(greens[i % greens.length]));
  });
  g.add(crowns, trunks);

  // bergen in de verte en wolken
  const hillMat = lam({ color: 0x6f9a6a, flatShading: true });
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2, r = 900 + (k % 3) * 120;
    const h = 120 + ((k * 37) % 5) * 40;
    const hill = new THREE.Mesh(new THREE.ConeGeometry(180 + (k % 4) * 40, h, 7), hillMat);
    hill.position.set(190 + Math.cos(a) * r, h / 2 - 5, -30 + Math.sin(a) * r);
    g.add(hill);
  }
  const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x9aa9c0, flatShading: true });
  for (let k = 0; k < 12; k++) {
    const cl = new THREE.Group();
    for (let j = 0; j < 4; j++) {
      const b = new THREE.Mesh(new THREE.IcosahedronGeometry(14 + rand() * 10, 1), cloudMat);
      b.position.set(j * 18 - 27, rand() * 6, rand() * 10); b.scale.y = 0.55;
      cl.add(b);
    }
    cl.position.set(-400 + rand() * 1200, 160 + rand() * 80, -700 + rand() * 1200);
    g.add(cl);
  }

  return { group: g, boosts, rings, crowdTime, crowdExcite };
}
