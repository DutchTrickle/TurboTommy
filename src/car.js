// Auto-model uit simpele blokjes, plus de keuzes voor de garage.
import * as THREE from '../vendor/three.module.js';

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

// Tweede kleur die goed bij de hoofdkleur past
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
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const g = cv.getContext('2d');
  g.fillStyle = c1; g.fillRect(0, 0, 128, 128);
  g.fillStyle = c2; g.strokeStyle = c2;
  if (pattern === 'streep') g.fillRect(48, 0, 32, 128);
  if (pattern === 'dubbel') { g.fillRect(30, 0, 18, 128); g.fillRect(80, 0, 18, 128); }
  if (pattern === 'blokjes') for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if ((x + y) % 2) g.fillRect(x * 16, y * 16, 16, 16);
  if (pattern === 'pijlen') {
    g.lineWidth = 12;
    for (let y = -10; y < 140; y += 44) { g.beginPath(); g.moveTo(14, y + 34); g.lineTo(64, y); g.lineTo(114, y + 34); g.stroke(); }
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const carbon = new THREE.MeshLambertMaterial({ color: 0x1b1d24 });
const tyre = new THREE.MeshLambertMaterial({ color: 0x111111 });
const glass = new THREE.MeshLambertMaterial({ color: 0x0b1a33, emissive: 0x0a2a55 });

// Bouwt een auto. Voorkant wijst naar +z. Ongeveer 5 m lang.
export function buildCar(look) {
  const L = Object.assign({}, DEFAULT_LOOK, look);
  const c2 = L.color2 === 'auto' ? autoColor2(L.color) : L.color2;
  const main = new THREE.MeshLambertMaterial({ color: L.color });
  const second = new THREE.MeshLambertMaterial({ color: c2 });
  const patterned = new THREE.MeshLambertMaterial({ map: patternTexture(L.pattern, L.color, c2) });
  const dims = {
    pijl: { len: 3.4, nose: 1.8, pod: 0.42, wheel: 0.42, w: 1.9 },
    bolide: { len: 3.0, nose: 1.5, pod: 0.55, wheel: 0.46, w: 2.0 },
    beest: { len: 2.8, nose: 1.2, pod: 0.75, wheel: 0.55, w: 2.3 },
  }[L.shape] || {};

  const car = new THREE.Group();
  const body = new THREE.Group();
  car.add(body);
  const box = (w, h, l, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), mat); m.position.set(x, y, z); body.add(m); return m; };

  // romp: bovenkant met patroon
  box(0.9, 0.5, dims.len, [main, main, patterned, main, main, main], 0, 0.55, 0);
  // neus
  const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.42, dims.nose, 8), main);
  nose.rotation.x = Math.PI / 2; nose.scale.set(1, 1, 0.6);
  nose.position.set(0, 0.48, dims.len / 2 + dims.nose / 2 - 0.05);
  body.add(nose);
  // zijbakken
  box(dims.pod, 0.42, 1.6, [second, second, patterned, second, second, second], 0.45 + dims.pod / 2, 0.45, -0.2);
  box(dims.pod, 0.42, 1.6, [second, second, patterned, second, second, second], -0.45 - dims.pod / 2, 0.45, -0.2);
  // cockpit + luchtinlaat
  const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), glass);
  cockpit.scale.set(1, 0.9, 1.6); cockpit.position.set(0, 0.8, 0.35);
  body.add(cockpit);
  box(0.45, 0.45, 0.9, main, 0, 1.0, -0.55);
  // voorvleugel
  const fz = dims.len / 2 + dims.nose - 0.2;
  box(dims.w, 0.08, 0.5, second, 0, 0.25, fz);
  box(0.06, 0.3, 0.5, carbon, dims.w / 2, 0.35, fz);
  box(0.06, 0.3, 0.5, carbon, -dims.w / 2, 0.35, fz);
  // achtervleugel
  const rz = -dims.len / 2 - 0.15;
  box(0.08, 0.6, 0.3, carbon, 0.35, 1.0, rz);
  box(0.08, 0.6, 0.3, carbon, -0.35, 1.0, rz);
  box(1.7, 0.1, 0.55, second, 0, 1.35, rz);
  box(0.06, 0.5, 0.6, main, 0.85, 1.2, rz);
  box(0.06, 0.5, 0.6, main, -0.85, 1.2, rz);
  // achterlicht
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.15, 0.05), new THREE.MeshBasicMaterial({ color: 0xff2040 }));
  tail.position.set(0, 0.45, -dims.len / 2 - 0.02);
  body.add(tail);

  // wielen
  const r = dims.wheel;
  const wheelGeo = new THREE.CylinderGeometry(r, r, 0.45, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(r * 0.55, r * 0.55, 0.47, 10);
  rimGeo.rotateZ(Math.PI / 2);
  const wheels = [];
  const wx = dims.w / 2 - 0.1 + (L.shape === 'beest' ? 0.1 : 0);
  for (const [x, z] of [[wx, dims.len / 2 - 0.1], [-wx, dims.len / 2 - 0.1], [wx, -dims.len / 2 + 0.3], [-wx, -dims.len / 2 + 0.3]]) {
    const w = new THREE.Group();
    w.add(new THREE.Mesh(wheelGeo, tyre), new THREE.Mesh(rimGeo, second));
    w.position.set(x, r, z);
    car.add(w); wheels.push(w);
  }

  // neongloed onder de auto (plat vlak met verloop, geen echte lamp = snel)
  if (L.glow !== 'uit') {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const g = cv.getContext('2d'), grd = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    grd.addColorStop(0, L.glow); grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 7), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.rotation.x = -Math.PI / 2; glow.position.y = 0.08;
    car.add(glow);
  }
  // schaduw
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 5.4), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.06;
  car.add(sh);

  car.userData = { wheels, body, radius: r };
  return car;
}
