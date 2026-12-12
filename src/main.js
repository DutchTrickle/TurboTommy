import * as THREE from '../vendor/three.module.js';
import { TRACK, buildTrack, buildTrackMesh } from './track.js';
import { buildCar, COLORS, OPTIONS, DEFAULT_LOOK, randomLook, autoColor2 } from './car.js';

export const VERSION = '0.2';
const $ = id => document.getElementById(id);

// ---------- opslag ----------
const store = {
  get(k, d) { try { const v = localStorage.getItem('tt_' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('tt_' + k, JSON.stringify(v)); } catch { /* geen opslag */ } },
};
let look = Object.assign({}, DEFAULT_LOOK, store.get('look', {}));

// ---------- renderer ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
$('app').appendChild(renderer.domElement);
const camera = new THREE.PerspectiveCamera(62, 1, 0.5, 1500);
function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

function lights(scene) {
  scene.add(new THREE.HemisphereLight(0xbfd9ff, 0x40206a, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(50, 100, 30);
  scene.add(sun);
}

// ---------- circuit + racescène ----------
const track = buildTrack(TRACK);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x12062e);
scene.fog = new THREE.Fog(0x12062e, 120, 650);
lights(scene);
const trackMesh = buildTrackMesh(track);
scene.add(trackMesh.group);

// ---------- garagescène ----------
const gScene = new THREE.Scene();
gScene.background = new THREE.Color(0x1a0b3d);
lights(gScene);
const podium = new THREE.Mesh(new THREE.CylinderGeometry(5, 5.3, 0.4, 48), new THREE.MeshLambertMaterial({ color: 0x2c1a66 }));
podium.position.y = -0.2;
gScene.add(podium);
const ring = new THREE.Mesh(new THREE.TorusGeometry(5.1, 0.08, 6, 64), new THREE.MeshBasicMaterial({ color: 0x00e5ff }));
ring.rotation.x = Math.PI / 2; ring.position.y = 0.02;
gScene.add(ring);
let gCar = null;
function refreshGarageCar() {
  if (gCar) gScene.remove(gCar);
  gCar = buildCar(look);
  gScene.add(gCar);
}

// ---------- invoer ----------
const input = { left: false, right: false };
const touches = new Map();
function updateTouch() {
  input.left = input.right = false;
  for (const side of touches.values()) input[side] = true;
  $('btnL').classList.toggle('on', input.left);
  $('btnR').classList.toggle('on', input.right);
}
const hud = $('hud');
hud.addEventListener('pointerdown', e => {
  if (e.target.closest('button')) return;
  touches.set(e.pointerId, e.clientX < window.innerWidth / 2 ? 'left' : 'right');
  updateTouch();
});
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) hud.addEventListener(ev, e => { touches.delete(e.pointerId); updateTouch(); });
const keys = {};
window.addEventListener('keydown', e => { keys[e.key] = true; if (e.key === 'Escape' || e.key === 'p') togglePause(); });
window.addEventListener('keyup', e => { keys[e.key] = false; });

// ---------- race ----------
const MAX = 58;        // topsnelheid m/s (~210 km/u)
const ACC = 16;        // optrekken
const TURN = 1.75;     // draaisnelheid rad/s
const CAR_R = 1.6;     // botsstraal
const BOT_LOOKS = [
  { shape: 'pijl', color: '#1e88ff', color2: 'auto', pattern: 'dubbel', glow: '#00e5ff' },
  { shape: 'beest', color: '#7bea00', color2: '#222631', pattern: 'blokjes', glow: '#00ffa3' },
  { shape: 'bolide', color: '#ffd400', color2: '#9b30ff', pattern: 'pijlen', glow: 'uit' },
];
const BOT_NAMES = ['Bliksem', 'Raket', 'Turbo Tijger'];

let race = null;
let mode = 'menu'; // menu | garage | race
let paused = false;

const wrapAng = a => Math.atan2(Math.sin(a), Math.cos(a));
const angOf = (tx, tz) => Math.atan2(tx, tz);

function startRace() {
  if (race) for (const c of race.cars) scene.remove(c.mesh);
  const L = track.length;
  const grid = [
    { prog: -10, lat: -5 }, { prog: -10, lat: 5 }, { prog: -24, lat: -5 }, { prog: -24, lat: 5 },
  ];
  const cars = [];
  const order = [1, 2, 0, 3]; // speler start als 3e
  for (let k = 0; k < 4; k++) {
    const isPlayer = k === 0;
    const gp = grid[order.indexOf(k)];
    const mesh = buildCar(isPlayer ? look : BOT_LOOKS[k - 1]);
    scene.add(mesh);
    const p = track.at(gp.prog, gp.lat);
    cars.push({
      isPlayer, mesh, name: isPlayer ? 'Jij' : BOT_NAMES[k - 1],
      x: p.x, z: p.z, h: angOf(p.tx, p.tz), v: 0, steer: 0,
      s: ((gp.prog % L) + L) % L, lat: gp.lat, prog: gp.prog, hint: p.i,
      skill: [1, 0.9, 0.94, 0.86][k], lane: gp.lat, laneT: 2 + Math.random() * 3, boostT: 0, finished: false, time: 0,
    });
  }
  race = { cars, player: cars[0], t: 0, count: 3.6, lap: 0, lapStart: 0, bestLap: null, finished: false, endT: 0, shake: 0, lastBuzz: 0 };
  $('result').hidden = true;
  setMode('race');
  camSnap = true;
}

function curvatureAhead(s) {
  const a = track.at(s), b = track.at(s + 30);
  return Math.abs(wrapAng(angOf(b.tx, b.tz) - angOf(a.tx, a.tz)));
}

function updatePlayer(c, dt, racing) {
  // stuurinput: +1 = links
  let target = 0;
  if (c.finished || !racing) target = 0;
  else target = (input.left || keys.ArrowLeft || keys.a ? 1 : 0) - (input.right || keys.ArrowRight || keys.d ? 1 : 0);
  const auto = c.finished || window.TT?.autopilot; // na de finish rijdt de computer
  if (auto) { const a = track.at(c.s + 20, 0); target = Math.max(-1, Math.min(1, wrapAng(angOf(a.x - c.x, a.z - c.z) - c.h) * 2)); }
  c.steer += (target - c.steer) * Math.min(1, dt * 8);

  // lang doorsturen = vanzelf wat gas terug, zodat je ook scherpe bochten haalt
  c.hold = Math.abs(target) > 0.6 ? (c.hold || 0) + dt : 0;
  let vt = racing ? MAX * (1 - 0.1 * Math.abs(c.steer) - Math.min(0.4, Math.max(0, c.hold - 0.35) * 0.5)) : 0;
  if (c.wallT > 0) { c.wallT -= dt; vt *= 0.55; }
  if (c.boostT > 0) { c.boostT -= dt; vt = MAX * 1.4; }
  c.v += Math.max(-ACC * 2 * dt, Math.min(ACC * dt * (c.boostT > 0 ? 3 : 1), vt - c.v));
  c.h += c.steer * TURN * Math.min(1, c.v / 15) * dt;

  // stuurhulp: zonder input draait de auto rustig mee met de baan
  // (en trekt een beetje naar het midden van de weg)
  const tp = track.at(c.s);
  const diff = wrapAng(angOf(tp.tx, tp.tz) - c.h);
  const toMid = wrapAng(angOf(tp.tx, tp.tz) + Math.max(-0.35, Math.min(0.35, c.lat * 0.015)) - c.h);
  if (Math.abs(target) < 0.1 && Math.abs(toMid) < 1.5) c.h += toMid * 1.0 * dt;

  c.x += Math.sin(c.h) * c.v * dt;
  c.z += Math.cos(c.h) * c.v * dt;

  const loc = track.locate(c.x, c.z, c.hint);
  c.hint = loc.i;
  const lim = track.halfW - 1.1;
  if (Math.abs(loc.lat) > lim) {
    const lat = Math.sign(loc.lat) * lim;
    const p = track.at(loc.s, lat);
    c.x = p.x; c.z = p.z;
    c.wallT = 0.4; // muur raken remt af, maar je blijft niet hangen
    c.h += diff * 6 * dt;
    if (c.isPlayer) {
      race.shake = Math.min(0.6, race.shake + dt * 3);
      if (race.t - race.lastBuzz > 0.35 && navigator.vibrate) { navigator.vibrate(25); race.lastBuzz = race.t; }
    }
    loc.lat = lat;
  }
  advance(c, loc.s);
  c.lat = loc.lat;
  for (const b of trackMesh.boosts) {
    let ds = Math.abs(c.s - b.s); ds = Math.min(ds, track.length - ds);
    if (ds < 6 && Math.abs(c.lat) < 4.5) c.boostT = 1.0;
  }
}

function advance(c, sNew) {
  let d = sNew - c.s;
  const L = track.length;
  if (d < -L / 2) d += L;
  if (d > L / 2) d -= L;
  c.prog += d;
  c.s = sNew;
}

function updateBot(c, dt, racing) {
  const p = race.player;
  let vt = racing ? MAX * c.skill : 0;
  vt *= 1 - Math.min(0.3, curvatureAhead(c.s) * 0.45);
  // elastiek: niet te ver weg rijden, niet te ver achterblijven
  const gap = c.prog - p.prog;
  if (gap > 120) vt *= 0.92; else if (gap < -60) vt *= 1.15;
  if (c.boostT > 0) { c.boostT -= dt; vt = MAX * 1.35; }
  c.v += Math.max(-ACC * 2 * dt, Math.min(ACC * dt, vt - c.v));

  c.laneT -= dt;
  if (c.laneT < 0) { c.lane = (Math.random() * 2 - 1) * (track.halfW - 4); c.laneT = 2 + Math.random() * 4; }
  // ontwijk de speler als die vlak voor je rijdt
  const ahead = p.prog - c.prog;
  if (ahead > 0 && ahead < 14 && Math.abs(p.lat - c.lat) < 3.5) c.lane = p.lat + (p.lat > 0 ? -6 : 6);
  const dLat = Math.max(-4 * dt, Math.min(4 * dt, c.lane - c.lat));
  c.lat += dLat;
  c.lat = Math.max(-track.halfW + 1.5, Math.min(track.halfW - 1.5, c.lat));

  const sNew = c.s + c.v * dt;
  c.prog += c.v * dt;
  c.s = ((sNew % track.length) + track.length) % track.length;
  const q = track.at(c.s, c.lat);
  c.x = q.x; c.z = q.z;
  c.h = angOf(q.tx, q.tz) + (c.v > 1 ? Math.atan2(dLat / dt, c.v) : 0) * -1;
  for (const b of trackMesh.boosts) {
    let ds = Math.abs(c.s - b.s); ds = Math.min(ds, track.length - ds);
    if (ds < 6 && Math.abs(c.lat) < 4.5) c.boostT = 0.8;
  }
}

function collide() {
  const cs = race.cars;
  for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
    const a = cs[i], b = cs[j];
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
    if (d > 0 && d < CAR_R * 2) {
      const push = (CAR_R * 2 - d) / 2;
      // botsen gebeurt zijwaarts: duw lat uit elkaar
      const side = Math.sign(b.lat - a.lat) || 1;
      for (const [c, sgn] of [[a, -side], [b, side]]) {
        if (c.isPlayer) { c.x += track.nx(c.hint) * sgn * push * 1.2; c.z += track.nz(c.hint) * sgn * push * 1.2; c.v *= 0.995; race.shake = Math.min(0.4, race.shake + 0.1); }
        else { c.lat += sgn * push * 1.2; c.lane = c.lat + sgn * 3; }
      }
    }
  }
}

let camSnap = true;
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
let camH = 0;

function updateRace(dt) {
  const r = race;
  const racing = r.count <= 0;
  if (r.count > 0) {
    r.count -= dt;
    const n = Math.ceil(r.count - 0.6);
    $('count').textContent = n > 0 ? n : 'GO!';
    $('count').hidden = false;
    if (r.count <= 0) r.lapStart = 0;
  } else {
    r.t += dt;
    if (r.count > -1) { r.count -= dt; if (r.count <= -1) $('count').hidden = true; }
  }

  for (const c of r.cars) (c.isPlayer ? updatePlayer : updateBot)(c, dt, racing);
  if (racing) collide();

  // rondes (speler)
  const p = r.player;
  const L = track.length;
  const lap = Math.floor(p.prog / L);
  if (lap > r.lap && !p.finished) {
    const lt = r.t - r.lapStart;
    r.lapStart = r.t;
    if (r.bestLap === null || lt < r.bestLap) r.bestLap = lt;
    r.lap = lap;
    if (lap >= TRACK.laps) finish();
    else flash(lap === TRACK.laps - 1 ? 'LAATSTE RONDE!' : `RONDE ${lap + 1}`);
  }
  for (const c of r.cars) if (!c.isPlayer && !c.finished && c.prog >= TRACK.laps * L) { c.finished = true; c.time = r.t; }

  // HUD
  const rank = [...r.cars].sort((a, b) => (b.finished && a.finished ? a.time - b.time : b.prog - a.prog)).indexOf(p) + 1;
  if (!p.finished) r.rank = rank;
  $('lap').textContent = `Ronde ${Math.min(TRACK.laps, r.lap + 1)}/${TRACK.laps}`;
  $('pos').textContent = `P${r.rank}`;
  $('time').textContent = fmt(r.t);
  $('speed').textContent = Math.round(p.v * 3.6);
  $('boost').hidden = !(p.boostT > 0);
  if (p.finished && !r.shown && r.t - r.endT > 1.8) showResult();

  // meshes
  for (const c of r.cars) {
    c.mesh.position.set(c.x, 0, c.z);
    c.mesh.rotation.y = c.h;
    c.mesh.userData.body.rotation.z = -c.steer * 0.06;
    for (const w of c.mesh.userData.wheels) w.children.forEach(m => { m.rotation.x += c.v * dt / c.mesh.userData.radius; });
  }

  // camera achter de auto: volgt de rijrichting met een klein beetje vertraging, afstand blijft gelijk
  camH = camSnap ? p.h : camH + wrapAng(p.h - camH) * Math.min(1, dt * 6);
  const dir = new THREE.Vector3(Math.sin(camH), 0, Math.cos(camH));
  const back = 8.5 + p.v * 0.02;
  camPos.set(p.x, 3.4, p.z).addScaledVector(dir, -back);
  camLook.set(p.x, 1.2, p.z).addScaledVector(dir, 7);
  camSnap = false;
  camera.position.copy(camPos);
  if (r.shake > 0) { camera.position.x += (Math.random() - 0.5) * r.shake; camera.position.y += (Math.random() - 0.5) * r.shake; r.shake = Math.max(0, r.shake - dt * 2); }
  camera.lookAt(camLook);
  const fov = 62 + Math.min(16, p.v * 0.18) + (p.boostT > 0 ? 6 : 0);
  if (Math.abs(camera.fov - fov) > 0.1) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 4); camera.updateProjectionMatrix(); }
}

function finish() {
  const r = race, p = r.player;
  p.finished = true; p.time = r.t; r.endT = r.t;
  flash(r.rank === 1 ? 'GEWONNEN!' : 'FINISH!');
  if (navigator.vibrate) navigator.vibrate([60, 60, 120]);
}

function showResult() {
  const r = race;
  r.shown = true;
  $('flash').hidden = true;
  const best = store.get('best', {});
  let rec = '';
  if (!best.total || r.player.time < best.total) { best.total = r.player.time; rec += '<div class="rec">Nieuw record: snelste race!</div>'; }
  if (!best.lap || r.bestLap < best.lap) { best.lap = r.bestLap; rec += '<div class="rec">Nieuw record: snelste ronde!</div>'; }
  store.set('best', best);
  const place = ['', '1e 🏆', '2e 🥈', '3e 🥉', '4e'][r.rank];
  $('resTitle').textContent = r.rank === 1 ? 'Je hebt gewonnen!' : `Je werd ${place}`;
  $('resBody').innerHTML = `<div class="place">${place}</div>
    <div>Tijd: <b>${fmt(r.player.time)}</b></div>
    <div>Snelste ronde: <b>${fmt(r.bestLap)}</b></div>${rec}`;
  $('result').hidden = false;
}

function fmt(t) {
  if (t == null) return '-';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

let flashTimer = 0;
function flash(txt) {
  const el = $('flash');
  el.textContent = txt; el.hidden = false;
  el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
  clearTimeout(flashTimer); flashTimer = setTimeout(() => { el.hidden = true; }, 1600);
}

// ---------- schermen ----------
function setMode(m) {
  mode = m;
  $('menu').hidden = m !== 'menu';
  $('garage').hidden = m !== 'garage';
  $('hud').hidden = m !== 'race';
  if (m !== 'race') { $('pause').hidden = true; paused = false; }
  if (m === 'garage') refreshGarageCar();
  if (m === 'menu') showBest();
}

function togglePause() {
  if (mode !== 'race' || !race || race.shown) return;
  paused = !paused;
  $('pause').hidden = !paused;
}

function showBest() {
  const b = store.get('best', {});
  $('best').innerHTML = b.total ? `Record race: <b>${fmt(b.total)}</b> &nbsp; Snelste ronde: <b>${fmt(b.lap)}</b>` : 'Nog geen record. Ga racen!';
}

async function goFullscreen() {
  try {
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
    if (screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape');
  } catch { /* niet elke browser mag dit */ }
}

// ---------- garage-UI ----------
function buildGarageUI() {
  const el = $('opts');
  el.innerHTML = '';
  const row = (title, items, render, isOn, onPick) => {
    const r = document.createElement('div'); r.className = 'row';
    r.innerHTML = `<h3>${title}</h3>`;
    const wrap = document.createElement('div'); wrap.className = 'items';
    for (const it of items) {
      const b = document.createElement('button');
      render(b, it);
      if (isOn(it)) b.classList.add('on');
      b.addEventListener('click', () => { onPick(it); store.set('look', look); buildGarageUI(); refreshGarageCar(); });
      wrap.appendChild(b);
    }
    r.appendChild(wrap); el.appendChild(r);
  };
  const sw = (b, c) => { b.className = 'sw'; b.style.background = c; };
  row('Vorm', OPTIONS.shape, (b, o) => { b.textContent = o.label; }, o => look.shape === o.id, o => { look.shape = o.id; });
  row('Kleur', COLORS, sw, c => look.color === c, c => { look.color = c; });
  row('Tweede kleur', ['auto', ...COLORS], (b, c) => {
    if (c === 'auto') { b.className = 'sw auto'; b.textContent = 'Auto'; b.style.background = autoColor2(look.color); } else sw(b, c);
  }, c => look.color2 === c, c => { look.color2 = c; });
  row('Patroon', OPTIONS.pattern, (b, o) => { b.textContent = o.label; }, o => look.pattern === o.id, o => { look.pattern = o.id; });
  row('Neongloed', OPTIONS.glow, (b, c) => { if (c === 'uit') { b.textContent = 'Uit'; } else sw(b, c); }, c => look.glow === c, c => { look.glow = c; });
}

$('btnRace').addEventListener('click', () => { goFullscreen(); startRace(); });
$('btnGarage').addEventListener('click', () => { buildGarageUI(); setMode('garage'); });
$('btnGarageDone').addEventListener('click', () => setMode('menu'));
$('btnRandom').addEventListener('click', () => { look = randomLook(); store.set('look', look); buildGarageUI(); refreshGarageCar(); });
$('btnPause').addEventListener('click', togglePause);
$('btnResume').addEventListener('click', togglePause);
$('btnQuit').addEventListener('click', () => setMode('menu'));
$('btnAgain').addEventListener('click', startRace);
$('btnToMenu').addEventListener('click', () => setMode('menu'));
document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'race' && !paused) togglePause(); });
$('version').textContent = 'v' + VERSION;

// ---------- menu-achtergrond: camera draait rond ----------
let menuT = 0;
function updateMenuCam(dt) {
  menuT += dt * 0.05;
  const p = track.at(menuT * track.length * 0.3, 0);
  camera.position.set(p.x - 60, 45, p.z - 60);
  camera.lookAt(p.x, 0, p.z);
}

// ---------- hoofdlus ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (mode === 'garage') {
    if (gCar) gCar.rotation.y += dt * 0.7;
    camera.position.set(3.2, 4.2, 11); camera.lookAt(3.2, 0.6, 0);
    if (camera.fov !== 50) { camera.fov = 50; camera.updateProjectionMatrix(); }
    renderer.render(gScene, camera);
  } else {
    if (mode === 'race' && race) { if (!paused) updateRace(dt); }
    else { if (camera.fov !== 62) { camera.fov = 62; camera.updateProjectionMatrix(); } updateMenuCam(dt); }
    renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);
}
setMode('menu');
requestAnimationFrame(frame);

// voor tests en screenshots
window.TT = { autopilot: false, step(dt, n) { for (let i = 0; i < n; i++) updateRace(dt); }, startRace, setMode, get race() { return race; }, input, frame: dt => { last -= dt * 1000; } };
