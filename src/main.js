import { prize, spin } from './prizes.js';
import * as THREE from '../vendor/three.module.js';
import { TRACKS, buildTrack, buildTrackMesh, drawMiniMap } from './track.js?v=010';
import * as gfx from './gfx.js?v=08';
import { buildCar, COLORS, OPTIONS, DEFAULT_LOOK, randomLook, autoColor2 } from './car.js?v=09';
import { initAudio, updateEngine, sfx, setMuted, isMuted } from './audio.js?v=08';

export const VERSION = '0.10.0';
const $ = id => document.getElementById(id);

// ---------- opslag ----------
const store = {
  get(k, d) { try { const v = localStorage.getItem('tt_' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('tt_' + k, JSON.stringify(v)); } catch { /* geen opslag */ } },
};
let look = Object.assign({}, DEFAULT_LOOK, store.get('look', {}));

// ---------- renderer + beeldkwaliteit ----------
const camera = new THREE.PerspectiveCamera(62, 1, 0.5, 6000);
$('app').appendChild(gfx.renderer.domElement);
let scene = new THREE.Scene();
// v0.5: Super bleek te zwaar voor de tablet -> eenmalig naar Mooi
if (!store.get('q05', false)) { if (store.get('quality', 'mooi') === 'super') store.set('quality', 'mooi'); store.set('q05', true); }
gfx.setQuality(store.get('quality', 'mooi'), scene, camera);
window.addEventListener('resize', () => gfx.resize(camera));

// ---------- circuit + racescène ----------
let trackId = store.get('track', 'tommy');
let track = null, trackMesh = null, sun = null, sky = null;
const smokeGroup = new THREE.Group();
function disposeTree(o) {
  o.traverse(m => {
    if (m.geometry) m.geometry.dispose();
    const ms = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
    for (const mm of ms) { for (const k of ['map', 'normalMap']) if (mm[k] && mm[k] !== smokeTex) mm[k].dispose(); mm.dispose(); }
  });
}
function buildWorld(id) {
  const def = TRACKS.find(t => t.id === id) || TRACKS[0];
  trackId = def.id;
  if (trackMesh) { disposeTree(trackMesh.group); }
  scene = new THREE.Scene();
  track = buildTrack(def);
  const fogCol = new THREE.Color(0xbfd6ee);
  scene.background = fogCol.clone();
  if (gfx.quality !== 'snel') fogCol.multiplyScalar(1.7); // nevel even fel als de horizon (na belichting)
  scene.fog = new THREE.Fog(fogCol, 110, 2280);
  scene.environment = gfx.environment();
  scene.environmentIntensity = gfx.ENV_INTENSITY;
  sky=null;
  if (gfx.quality !== 'snel') { sky = gfx.makeSky(); scene.add(sky); scene.background = null; }
  sun = gfx.addLights(scene);
  trackMesh = buildTrackMesh(track);
  scene.add(trackMesh.group, smokeGroup);
  race = null;
}

// ---------- garagescène ----------
let gScene = null, gCar = null;
function buildGarage() {
  if(gScene){ gScene.background.dispose(); disposeTree(gScene); }
  gScene = new THREE.Scene();
  gScene.background = studio();
  gScene.environment = gfx.environment();
  gScene.environmentIntensity = gfx.ENV_INTENSITY * 1.33;
  const gs = gfx.addLights(gScene);
  gScene.children.forEach(o => { if (o.isHemisphereLight) { o.intensity *= 0.5; o.color.set(0xffffff); } });
  const rim=new THREE.DirectionalLight(0xbdeaff,2.4);
  rim.position.set(3,5,4);gScene.add(rim);
  gs.castShadow = gfx.quality !== 'snel';
  const podium = new THREE.Mesh(new THREE.CylinderGeometry(5, 5.3, 0.4, 64), gfx.mat('metal', { color: 0x18283c, roughness: 0.25, metalness: 0.4 }));
  podium.position.y = -0.2; podium.receiveShadow = true;
  gScene.add(podium);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(5.1, 0.08, 8, 96), new THREE.MeshBasicMaterial({ color: new THREE.Color(0, 1.6, 2.0) }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.02;
  gScene.add(ring);
  gCar = null;
  refreshGarageCar();
}
// auto opruimen: alleen materialen (de vormen worden hergebruikt)
function disposeCar(o) {
  o.traverse(m => { const ms = Array.isArray(m.material) ? m.material : m.material ? [m.material] : []; for (const mm of ms) { if (mm.map) mm.map.dispose(); mm.dispose(); } });
}
function refreshGarageCar() {
  if (gCar) { gScene.remove(gCar); disposeCar(gCar); }
  gCar = buildCar(look);
  gScene.add(gCar);
}

// ---------- invoer ----------
const input = { left: false, right: false, fire: false };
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
const btnFire = $('btnFire');
btnFire.addEventListener('pointerdown', e => { e.preventDefault(); input.fire = true; });
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) btnFire.addEventListener(ev, () => { input.fire = false; });
const keys = {};
window.addEventListener('keydown', e => { keys[e.key] = true; if (e.key === 'Escape' || e.key === 'p') togglePause(); });
window.addEventListener('keyup', e => { keys[e.key] = false; });

// ---------- race ----------
const classes=[
  {id:'f1',name:'F1',speed:62,acc:15,turn:2.04,loss:.045,grip:13,hit:.47,tip:'Scherp door de bocht'},
  {id:'endurance',name:'Endurance',speed:66,acc:14,turn:1.69,loss:.083,grip:10,hit:.55,tip:'Hoogste topsnelheid'},
  {id:'road',name:'Road',speed:58,acc:23,turn:1.86,loss:.062,grip:11,hit:.76,tip:'Snelle start · sterk bij botsingen'}
];
const spec=()=>classes.find(c=>c.id===look.kind)||classes[1];
look.kind=spec().id;
const MAX=58, ACC=16; // referentie voor bots, audio en effecten
function chooseClass(id){
  if(mode==='race'||!classes.some(c=>c.id===id))return;
  look.kind=id;store.set('look',look);previewJet=false;
  $('preview').textContent='Bekijk de straaljager';
  refreshGarageCar();showBest();
}
function classBar(){
  const el=$('classes');el.innerHTML='';
  for(const k of classes){
    const btn=document.createElement('button');btn.textContent=k.name;
    btn.setAttribute('aria-pressed',String(look.kind===k.id));
    btn.onclick=()=>chooseClass(k.id);el.appendChild(btn);
  }
  $('classInfo').textContent=spec().tip+' · '+Math.round(spec().speed*3.6)+' km/u';
}
const CAR_R = 1.7;     // botsstraal
const BOTS = [
  { name: 'Bliksem', skill: 0.99, look: { shape: 'pijl', color: '#1e88ff', color2: 'auto', pattern: 'dubbel', glow: '#00e5ff' } },
  { name: 'Raket', skill: 0.97, look: { shape: 'beest', color: '#7bea00', color2: '#222631', pattern: 'blokjes', glow: '#00ffa3' } },
  { name: 'Turbo Tijger', skill: 0.96, look: { shape: 'bolide', color: '#ff7a00', color2: '#222631', pattern: 'pijlen', glow: 'uit' } },
  { name: 'Komeet', skill: 0.95, look: { shape: 'pijl', color: '#ffffff', color2: '#e5262f', pattern: 'streep', glow: 'uit' } },
  { name: 'Storm', skill: 0.94, look: { shape: 'bolide', color: '#9b30ff', color2: 'auto', pattern: 'geen', glow: '#ff2bd6' } },
  { name: 'Donder', skill: 0.92, look: { shape: 'beest', color: '#222631', color2: '#ffd400', pattern: 'pijlen', glow: '#ffe600' } },
  { name: 'Vlam', skill: 0.9, look: { shape: 'pijl', color: '#ff2bd6', color2: '#ffffff', pattern: 'dubbel', glow: 'uit' } },
  ...['Nova','Orkaan','Racer X','Phoenix'].map((name,i)=>({name,skill:[1,.986,.969,.944][i],
    look:{shape:['pijl','beest','bolide','pijl'][i],color:['#00c7ed','#bb162a','#ffce21','#19ba73'][i],color2:'#15182b',pattern:'dubbel',glow:'uit'}}))
];
BOTS.forEach((bot,i)=>bot.look.kind=classes[i%3].id);
const PLAYER_GRID=6; // zevende van twaalf

// ---------- moeilijkheid: niveau 1 t/m 10, past zich aan na elke race ----------
const MIN_LEVEL = 1, MAX_LEVEL = 10;
let level = store.get('level', 4);
const levelSpeed = lv => 1.115 + (lv-4)*(lv<4 ? .083 : .043); // zonder rondetijd: niveau 4 = de standaard-balans
// Met een eigen snelste ronde op dit circuit: de snelste tegenstander mikt op (snelste ronde x paceFactor).
// Niveau 4 = 3% langzamer dan je snelste ronde (een goede gewone ronde), elk niveau 2% sneller of langzamer.
const paceFactor = lv => 1.035 - (lv-4)*(lv<4 ? .075 : .026);

let race = null;
let mode = 'menu'; // menu | garage | race
let paused = false;

const wrapAng = a => Math.atan2(Math.sin(a), Math.cos(a));
const angOf = (tx, tz) => Math.atan2(tx, tz);

// ---------- rookwolkjes (driften, crashes) ----------
const smokeTex = (() => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d'), gr = g.createRadialGradient(32, 32, 4, 32, 32, 30);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(cv);
})();
const smoke = [];
for (let i = 0; i < 80; i++) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false, color: 0xdddddd }));
  sp.visible = false; smokeGroup.add(sp);
  smoke.push({ sp, life: 0, max: 1, vy: 0, grow: 1 });
}
let smokeIdx = 0;
function puff(progress, x, y, z, size = 1.2, life = 0.9, color = 0xdddddd, vy = 1.2, grow = 2.5) {
  const s = smoke[smokeIdx++ % smoke.length];
  s.sp.position.set(x, y, z); track.frame(progress)?.move(s.sp.position); s.sp.scale.setScalar(size); s.sp.material.color.setHex(color);
  s.life = life; s.max = life; s.vy = vy; s.grow = grow; s.sp.visible = true;
}
function updateSmoke(dt) {
  for (const s of smoke) {
    if (s.life <= 0) continue;
    s.life -= dt;
    if (s.life <= 0) { s.sp.visible = false; continue; }
    s.sp.position.y += s.vy * dt;
    s.sp.scale.multiplyScalar(1 + s.grow * dt);
    s.sp.material.opacity = (s.life / s.max) * 0.7;
  }
}

function startRace(id = trackId) {
  initAudio();
  if (race) {
    for (const c of race.cars) { scene.remove(c.mesh); disposeCar(c.mesh); }
    for (const it of race.items || []) scene.remove(it.mesh);
    for (const r of race.rockets || []) scene.remove(r.mesh);
  }
  if (!track || id !== trackId) buildWorld(id);
  store.set('track', trackId);
  const L = track.length;
  const cars = [];
  const entrants = [{ player: true }, ...BOTS];
  // startopstelling: rijen van 2; speler op plek PLAYER_GRID
  const order = BOTS.map((_, i) => i + 1);
  order.splice(PLAYER_GRID, 0, 0);
  order.forEach((who, slot) => {
    const e = entrants[who];
    const isPlayer = who === 0;
    const prog = -8 - Math.floor(slot / 2) * 11 - (slot % 2) * 4, lat = slot % 2 ? 5 : -5;
    const mesh = buildCar(isPlayer ? look : e.look);
    scene.add(mesh);
    const p = track.at(prog, lat);
    const h = angOf(p.tx, p.tz);
    cars.push({
      tune:isPlayer?spec():classes.find(k=>k.id===e.look.kind), isPlayer, mesh, name: isPlayer ? 'Jij' : e.name, skill: isPlayer ? 1 : e.skill * levelSpeed(level),
      x: p.x, z: p.z, y: p.y, slope: p.slope, h, vh: h, v: 0, steer: 0, hold: 0, drifting: false, driftT: 0, driftDir: 0,
      s: ((prog % L) + L) % L, lat, prog, hint: p.i,
      lane: lat, laneT: 2 + Math.random() * 3, kick: 0, hitT: 0, wreckT: 0,
      boostT: 0, boostMul: 1, wallT: 0, finished: false, time: 0, ringCd: 0, jetT: 0, fireCd: 0, spinT: 0,
    });
  });
  const player = cars.find(c => c.isPlayer);
  // tempo van de tegenstanders afstemmen op Tommy's snelste ronde op dit circuit
  const myBest = bestOf(trackId).lap;
  const paceTarget = myBest ? track.length / (myBest * paceFactor(level)) : null; // gemiddelde snelheid van de snelste tegenstander
  const topSkill = Math.max(...BOTS.map(b => b.skill));
  for (const c of cars) {
    if (c.isPlayer) continue;
    c.rel = c.skill / levelSpeed(level) / topSkill; // 1 = snelste tegenstander
    c.pace = paceTarget ? (paceTarget * c.rel) / (MAX * c.skill) : 1; // eerste schatting, wordt bijgestuurd
    c.paceT = 0; c.paceD = 0;
  }
  $('chain').hidden=true;
  race = { chain:0, chainUntil:0, longest:0, paceTarget, cars, player, t: 0, count: 3.6, lastCount: 4, lap: 0, lapStart: 0, bestLap: null, endT: 0, shake: 0, lastBuzz: 0, lastWall: 0, takedowns: 0, rank: PLAYER_GRID + 1 };
  race.items = []; race.rockets = [];
  for (let k = 0; k < 3; k++) { const it = { mesh: prize('jet'), active: false, respawnT: 0, s: 0, lat: 0 }; scene.add(it.mesh); race.items.push(it); placeItem(it); }
  $('result').hidden = true;
  setMode('race');
  camSnap = true;
}

function curvatureAhead(s) {
  const a = track.at(s), b = track.at(s + 30);
  return Math.abs(wrapAng(angOf(b.tx, b.tz) - angOf(a.tx, a.tz)));
}

function giveBoost(c, t, mul) {
  c.boostT = Math.max(c.boostT, t);
  c.boostMul = Math.max(c.boostT > t ? c.boostMul : 1, mul);
}

// Een tweede klassement voor stunts, onafhankelijk van rondetijd en niveau.
function stunt() {
  const r=race;
  if(r.player.finished || r.count>0) return;
  r.chain=r.t<r.chainUntil ? r.chain+1 : 1;
  r.longest=Math.max(r.longest,r.chain);
  r.chainUntil=r.t+7;
  if(r.chain>1) sfx.combo(r.chain);
  $('chain').hidden=false;
  $('hits').textContent=r.chain===1?'Nog één voor een combo!' : 'COMBO ×'+r.chain;
}
function pickups(c) {
  if (c.ringCd > 0) return;
  for (const b of trackMesh.boosts) {
    let ds = Math.abs(c.s - b.s); ds = Math.min(ds, track.length - ds);
    if (ds < 3.6 && Math.abs(c.lat - b.lat) < 3.5) {
      c.ringCd=.35;if(c.isPlayer)b.flashT=.6;
      if (c.isPlayer && c.boostT < 0.2) { stunt(); sfx.boost(); flash('BOOST!'); }
      giveBoost(c, 1.3, c.isPlayer ? 1.5 : 1.4);
    }
  }
  for (const r of trackMesh.rings) {
    let ds = Math.abs(c.s - r.s); ds = Math.min(ds, track.length - ds);
    if (ds < 3.6 && Math.abs(c.lat - r.lat) < 4.1) {
      c.ringCd = 1;
      giveBoost(c, c.isPlayer ? 2.4 : 1.8, c.isPlayer ? 1.8 : 1.6);
      if (c.isPlayer) { stunt(); sfx.turbo(); flash('TURBO!'); r.flashT = 0.6; }
    }
  }
}

function endDrift(c) {
  if (c.driftT > 0.8 && c.isPlayer && c.v > MAX * 0.4) {
    giveBoost(c, Math.min(1.4, 0.4 + c.driftT * 0.4), 1.35);
    stunt(); sfx.boost(); flash('DRIFT BOOST!');
  }
  c.drifting = false; c.driftT = 0;
}

function updatePlayer(c, dt, racing) {
  const {speed:MAX,acc:ACC,turn:TURN,grip,loss,hit}=c.tune;
  // stuurinput: +1 = links
  let target = 0;
  if (racing && !c.finished) target = (input.left || keys.ArrowLeft || keys.a ? 1 : 0) - (input.right || keys.ArrowRight || keys.d ? 1 : 0);
  if (c.jetT > 0 && racing && (input.fire || keys[' '] || (window.TT?.autopilot && Math.random() < 0.05))) { const tg = pickTarget(c); if (input.fire || keys[' '] || (tg && tg.prog - c.prog < 120)) fireRocket(c); }
  const auto = c.finished || window.TT?.autopilot; // na de finish rijdt de computer
  if (auto && racing) {
    // computerbesturing (na de finish, en voor tests). TT.autopilot = 'knoppen' stuurt alleen met hele knopdrukken, zoals Tommy.
    const a = track.at(c.s + 12 + c.v * 0.35, -c.lat * 0.3);
    const err = wrapAng(angOf(a.x - c.x, a.z - c.z) - c.vh);
    const ap = window.TT?.autopilot;
    if (ap === 'slordig' && !c.finished) {
      // test-speler die niet perfect stuurt: reageert laat en mist soms een bocht
      c.apT = (c.apT || 0) - dt;
      if (c.apT <= 0) { c.apT = 0.25 + Math.random() * 0.3; c.apTarget = Math.random() < 0.2 ? 0 : (Math.abs(err) > 0.15 ? Math.sign(err) : 0); }
      target = c.apTarget;
    } else target = ap === 'knoppen' && !c.finished ? (Math.abs(err) > 0.06 ? Math.sign(err) : 0) : Math.max(-1, Math.min(1, err * 3));
  }
  c.steer += (target - c.steer) * Math.min(1, dt * 8);
  c.ringCd = Math.max(0, c.ringCd - dt);

  // In vlucht regelt het circuit de koers. Besturing kiest de vlieglijn.
  if(c.jetT>0){
    const cruise=c.boostT>0?144:124;
    const goal=THREE.MathUtils.lerp(MAX,cruise,THREE.MathUtils.smoothstep(c.jetT,0,.78));
    c.v+=THREE.MathUtils.clamp(goal-c.v,-104*dt,96*dt);
    c.boostT=Math.max(0,c.boostT-dt);
    c.lat=THREE.MathUtils.clamp((c.lat-c.steer*17*dt)*Math.exp(-dt*(c.jetT<1?1.7:.12)),-track.halfW+2,track.halfW-2);
    advance(c,(c.s+c.v*dt)%track.length);
    const q=track.at(c.s,c.lat),a=track.at(c.s-9),b=track.at(c.s+9);
    c.x=q.x;c.z=q.z;c.hint=q.i;
    c.h=c.vh=angOf(b.x-a.x,b.z-a.z);
    c.y=(a.y+2*q.y+b.y)*.25;c.slope=(b.y-a.y)/18;
    pickups(c);return;
  }
  // driften: lang een kant vasthouden bij hoge snelheid
  c.hold = Math.abs(target) > 0.6 ? c.hold + dt : 0;
  if (!window.TT?.noDrift && !c.drifting && c.hold > 0.3 && c.v > MAX * 0.55) { c.drifting = true; c.driftDir = Math.sign(target); c.driftT = 0; }
  if (c.drifting) {
    c.driftT += dt;
    if (Math.abs(target) < 0.3 || Math.sign(target) !== c.driftDir || c.v < MAX * 0.35) endDrift(c);
  }

  let vt = racing ? MAX * (1 - loss * Math.abs(c.steer) - (c.drifting ? 0.08 : 0)) : 0;
  if (c.boostT > 0) { c.boostT -= dt; vt = MAX * c.boostMul; }
  vt *= 1 - Math.max(-0.2, Math.min(0.2, c.slope * 1.6)); // bergop langzamer, bergaf sneller
  if (c.wallT > 0) { c.wallT -= dt; vt *= hit; }
  if (c.spinT > 0) { c.spinT -= dt; vt = MAX * 0.3; target = 0; c.steer = 0; }
  c.v += Math.max(-ACC * 2 * dt, Math.min(ACC * dt * (c.boostT > 0 ? 3 : 1), vt - c.v));

  // Geef bij correct insturen wat extra stuuruitslag in krappe haarspelden.
  const exit=track.at(c.s+Math.min(31,c.v*.43));
  const bend=wrapAng(angOf(exit.tx,exit.tz)-c.h);
  const assist=1+.64*THREE.MathUtils.smoothstep(bend*c.steer,.21,1.05);
  const turn = TURN * assist * (c.drifting ? 1.3 : 1) * Math.min(1, c.v / 15);
  c.h += c.steer * turn * dt;
  // grip: de rijrichting volgt de neus; tijdens driften glijdt de auto
  c.vh += wrapAng(c.h - c.vh) * Math.min(1, (c.drifting ? 6 : grip) * dt);

  // stuurhulp: zonder input draait de auto rustig mee met de baan
  const tp = track.at(c.s);
  const ta = angOf(tp.tx, tp.tz);
  const toMid = wrapAng(ta + Math.max(-0.35, Math.min(0.35, c.lat * 0.015)) - c.h);
  if (Math.abs(target) < 0.1 && Math.abs(toMid) < 1.5) { c.h += toMid * 1.0 * dt; c.vh += wrapAng(c.h - c.vh) * Math.min(1, 4 * dt); }

  c.x += Math.sin(c.vh) * c.v * dt;
  c.z += Math.cos(c.vh) * c.v * dt;

  const loc = track.locate(c.x, c.z, c.hint);
  c.hint = loc.i;
  const lim = track.halfW - 1.1;
  if (Math.abs(loc.lat) > lim) {
    const lat = Math.sign(loc.lat) * lim;
    const p = track.at(loc.s, lat);
    c.x = p.x; c.z = p.z;
    // Doorschuren langs een vangrail kost meer snelheid dan een tik.
    if(c.wallT>.32)c.v*=Math.exp(-1.85*dt);
    c.wallT = 0.4; // muur raken remt af, maar je blijft niet hangen
    const d = wrapAng(ta - c.h);
    c.h += d * 6 * dt; c.vh += wrapAng(ta - c.vh) * 6 * dt;
    if (c.drifting) { c.drifting = false; c.driftT = 0; }
    race.shake = Math.min(0.6, race.shake + dt * 3);
    if (race.t - race.lastBuzz > 0.35) { if (navigator.vibrate) navigator.vibrate(25); race.lastBuzz = race.t; }
    if (race.t - race.lastWall > 0.5) { sfx.wall(); race.lastWall = race.t; }
    if (Math.random() < 0.5) puff(c.s, c.x, c.y + 0.6, c.z, 1, 0.5, 0xffd27a, 2, 3);
    loc.lat = lat;
  }
  advance(c, loc.s);
  c.lat = loc.lat;
  const gp = track.at(loc.s, loc.lat);
  c.y = gp.y; c.slope = gp.slope;
  pickups(c);

  // rook bij driften
  if (c.drifting && c.driftT > 0.15 && Math.random() < 0.7) {
    const back = -1.6, side = (Math.random() < 0.5 ? -1 : 1) * 0.9;
    puff(c.s, c.x + Math.sin(c.h) * back + Math.cos(c.h) * side, c.y + 0.4, c.z + Math.cos(c.h) * back - Math.sin(c.h) * side, 1.1, 0.8);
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


// ---------- straaljager-upgrade en raketten ----------
const JET_TIME = 10;
function placeItem(it, avoidS = null) {
  // willekeurige plek op de baan, niet vlak bij de start en niet vlak bij de vorige plek
  for (let k = 0; k < 20; k++) {
    const s = track.length * (0.06 + Math.random() * 0.9);
    if (avoidS !== null && Math.abs(s - avoidS) < 150) continue;
    if(trackMesh.boosts.some(b=>Math.abs(b.s-s)<28)||trackMesh.rings.some(b=>Math.abs(b.s-s)<28))continue;
    if (race && race.items.some(o => o !== it && o.active && Math.abs(o.s - s) < 120)) continue;
    it.s = s; break;
  }
  it.lat = (Math.random() * 2 - 1) * (track.halfW - 4);
  it.active = true; it.mesh.visible = true;
}
function updateItems(dt) {
  const t = performance.now() / 1000;
  for (const it of race.items) {
    if (!it.active) {
      it.respawnT -= dt;
      if (it.respawnT <= 0) placeItem(it, it.s);
      continue;
    }
    const p = track.at(it.s, it.lat);
    it.mesh.position.set(p.x, p.y + 2.3 + Math.sin(t * 2.5 + it.s) * 0.35, p.z);
    track.frame(it.s)?.move(it.mesh.position);
    spin(it.mesh,t+it.s,camera);
    if (race.count > 0) continue;
    for (const c of race.cars) {
      if (c.wreckT > 0 || c.jetT > 0 || c.finished) continue;
      let ds = Math.abs(c.s - it.s); ds = Math.min(ds, track.length - ds);
      if (ds < 3.7 && Math.abs(c.lat - it.lat) < 3.2) {
        it.active = false; it.mesh.visible = false; it.respawnT = 5 + Math.random() * 5;
        giveJet(c);
        break;
      }
    }
  }
}
function giveJet(c) {
  c.hold=0;c.spinT=0;c.drifting=false;c.driftT=0;c.wallT=0;c.kick=0;
  if(c.isPlayer)race.shake=0;
  c.jetT = JET_TIME; c.fireCd = 0.6;
  c.mesh.userData.jet.visible = true;
  if (c.isPlayer) { stunt(); flash('STRAALJAGER!'); sfx.turbo(); trackMesh.crowdExcite.value = 0.9; }
}
function pickTarget(c) {
  let best = null, bd = 190;
  for (const o of race.cars) {
    if (o === c || o.wreckT > 0 || (o.spinT || 0) > 0 || Math.abs(o.y - c.y) > 6) continue;
    const ahead = o.prog - c.prog;
    if (ahead > 4 && ahead < bd) { bd = ahead; best = o; }
  }
  return best;
}
const rocketGeo = (() => {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.0, 10), new THREE.MeshStandardMaterial({ color: 0xeeeeee, roughness: 0.3, metalness: 0.6 }));
  body.rotation.x = Math.PI / 2;
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.35, 10), new THREE.MeshBasicMaterial({ color: 0xff3020 }));
  nose.rotation.x = Math.PI / 2; nose.position.z = 0.65;
  const fire = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.9, 10, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.4, 0.3), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
  fire.rotation.x = -Math.PI / 2; fire.position.z = -0.95;
  g.add(body, nose, fire);
  return g;
})();
function fireRocket(c) {
  if (c.fireCd > 0) return;
  c.fireCd = c.isPlayer ? 0.45 : 1.2 + Math.random() * 1.4;
  const mesh = rocketGeo.clone();
  scene.add(mesh);
  race.rockets.push({ owner: c, target: pickTarget(c), prog: c.prog + 2.5, lat: c.lat + (Math.random() < 0.5 ? -1.4 : 1.4), v: c.v + 48, t: 0, mesh });
  if (c.isPlayer) sfx.rocket();
}
function updateRockets(dt) {
  const L = track.length;
  for (let k = race.rockets.length - 1; k >= 0; k--) {
    const r = race.rockets[k];
    r.t += dt;
    const tg = r.target;
    if (tg && (tg.wreckT > 0)) r.target = null;
    r.prog += r.v * dt;
    if (r.target) r.lat += Math.max(-26 * dt, Math.min(26 * dt, r.target.lat - r.lat));
    const s = ((r.prog % L) + L) % L;
    const q = track.at(s, r.lat);
    r.mesh.position.set(q.x, q.y + 1.1, q.z);
    r.mesh.rotation.set(0,Math.atan2(q.tx,q.tz),0);
    const frame=track.frame(s);
    if(frame){frame.move(r.mesh.position);r.mesh.quaternion.premultiply(frame.q);}
    if (Math.random() < 0.6) puff(s, q.x, q.y + 1.1, q.z, 0.7, 0.6, 0xcccccc, 0.5, 2);
    let done = false;
    if (r.target && r.prog >= r.target.prog - 1 && Math.abs(r.lat - r.target.lat) < 2.6) { rocketHit(r, r.target); done = true; }
    else if (r.t > (r.target ? 4 : 1.6)) done = true;
    if (done) {
      for (let i = 0; i < 8; i++) puff(s, q.x + (Math.random() - 0.5) * 2, q.y + 1 + Math.random() * 2, q.z + (Math.random() - 0.5) * 2, 2.2, 1.1, i % 2 ? 0xff8a2a : 0x666666, 2.5, 1.5);
      scene.remove(r.mesh);
      race.rockets.splice(k, 1);
    }
  }
}
function rocketHit(r, tg) {
  tg.jetT=0;
  sfx.crash();
  if (tg.isPlayer) {
    // geraakt: even tollen en snelheid kwijt, maar je ligt er niet uit
    tg.spinT = 1.1; tg.v *= 0.45;
    if (tg.drifting) { tg.drifting = false; tg.driftT = 0; }
    flash('AU, GERAAKT!');
    race.shake = 0.9;
    if (navigator.vibrate) navigator.vibrate([60, 40, 60]);
  } else if (r.owner.isPlayer) {
    tg.kick = (Math.random() < 0.5 ? -1 : 1) * 8;
    takedown(tg);
  } else {
    tg.wreckT = 2.8; tg.v *= 0.5; tg.spinDir = Math.random() < 0.5 ? -1 : 1;
  }
}
function updateJet(c, dt) {
  if (!(c.jetT > 0)) return;
  c.jetT -= dt; c.fireCd -= dt;
  if (!c.isPlayer && !c.finished && race.count <= 0) { const tg = pickTarget(c); if (tg && tg.prog - c.prog < 140 && c.fireCd <= 0) fireRocket(c); }
  if (c.jetT <= 0) { c.jetT = 0; c.mesh.userData.jet.visible = false; }
}

function takedown(b) {
  b.wreckT = 2.8; b.v *= 0.5;
  b.spinDir = Math.sign(b.kick) || 1;
  if (race.player.finished) return;
  race.takedowns++;
  sfx.crash(); stunt(); flash('TAKEDOWN!');
  trackMesh.crowdExcite.value = 1;
  giveBoost(race.player, 1.0, 1.4);
  race.shake = 0.8;
  if (navigator.vibrate) navigator.vibrate([40, 30, 80]);
  for (let i = 0; i < 14; i++) puff(b.s, b.x + (Math.random() - 0.5) * 3, b.y + 0.5 + Math.random() * 2, b.z + (Math.random() - 0.5) * 3, 2, 1.4, i % 3 ? 0x555555 : 0xff8a2a, 3, 1.5);
}

function updateBot(c, dt, racing) {
  const p = race.player;
  c.ringCd = Math.max(0, c.ringCd - dt);
  if (c.wreckT > 0) {
    // gecrasht: tollen, stilvallen en dan weer verder
    c.wreckT -= dt;
    c.v = Math.max(0, c.v - 40 * dt);
    c.prog += c.v * dt; c.s = ((c.s + c.v * dt) % track.length + track.length) % track.length;
    c.lat = Math.max(-track.halfW + 1.5, Math.min(track.halfW - 1.5, c.lat + c.kick * dt * 0.3));
    c.kick *= Math.exp(-4 * dt);
    const q = track.at(c.s, c.lat);
    c.x = q.x; c.z = q.z; c.y = q.y; c.slope = q.slope;
    c.h += c.spinDir * dt * 9 * Math.max(0, c.wreckT - 1.4) / 1.4;
    if (Math.random() < 0.3) puff(c.s, c.x, c.y + 0.8, c.z, 1.4, 1, 0x555555, 2, 1.5);
    if (c.wreckT <= 0) { c.wreckT = 0; c.kick = 0; c.lane = c.lat; }
    return;
  }
  // tempo bijsturen: elke 4 s kijken of de gemiddelde snelheid klopt met het doel
  if (race.paceTarget && racing) {
    c.paceT += dt; c.paceD += c.v * dt;
    if (c.paceT >= 4) {
      const want = race.paceTarget * c.rel, got = c.paceD / c.paceT;
      c.pace = Math.max(0.43, Math.min(1.42, c.pace * Math.max(0.92, Math.min(1.08, 1 + 0.7 * (want - got) / want))));
      c.paceT = 0; c.paceD = 0;
    }
  }
  let vt = racing ? MAX * c.skill * c.pace * (trackId==='tommy' ? .968:1.04) : 0;
  vt *= 1 - Math.min(0.42, curvatureAhead(c.s) * 0.4);
  vt *= 1 - Math.max(-0.2, Math.min(0.2, c.slope * 1.6)); // bergop langzamer, bergaf sneller
  // elastiek: niet eindeloos ver weg rijden, niet te ver achterblijven
  const gap = c.prog - p.prog;
  if(gap>150)vt*=.935;else if(gap< -120)vt*=1.108;
  if (c.boostT > 0) { c.boostT -= dt; vt = MAX * c.boostMul; }
  if(c.jetT>0)vt=c.boostT>0?113:99;
  if(level<4)vt*=.82+.045*level;
  if (c.wallT > 0) { c.wallT -= dt; vt *= 0.6; }
  c.v += Math.max(-ACC * 2 * dt, Math.min((c.jetT>0?80:c.tune.acc) * dt, vt - c.v));

  c.laneT -= dt;
  if (c.laneT < 0) { c.lane = (Math.random() * 2 - 1) * (track.halfW - 4); c.laneT = 2 + Math.random() * 4; }
  // ontwijk de auto vlak voor je
  for (const o of race.cars) {
    if (o === c) continue;
    const ahead = o.prog - c.prog;
    if (ahead > 0 && ahead < 14 && Math.abs(o.lat - c.lat) < 3.5) c.lane = o.lat + (o.lat > 0 ? -6 : 6);
  }
  const dLat = Math.max(-4 * dt, Math.min(4 * dt, c.lane - c.lat)) + c.kick * dt;
  c.kick *= Math.exp(-3 * dt);
  c.hitT = Math.max(0, c.hitT - dt);
  c.lat += dLat;
  const lim = track.halfW - 1.3;
  if (Math.abs(c.lat) > lim) {
    // tegen de muur geduwd door de speler = takedown!
    if (c.hitT > 0 && Math.abs(c.kick) > 5) { c.lat = Math.sign(c.lat) * lim; takedown(c); return; }
    c.lat = Math.sign(c.lat) * lim; c.kick = 0; c.wallT = 0.3;
  }

  const sNew = c.s + c.v * dt;
  c.prog += c.v * dt;
  c.s = ((sNew % track.length) + track.length) % track.length;
  const q = track.at(c.s, c.lat);
  c.x = q.x; c.z = q.z; c.y = q.y; c.slope = q.slope;
  c.h = angOf(q.tx, q.tz) - (c.v > 1 ? Math.atan2(dLat / dt, c.v) : 0);
  c.vh = c.h;
  pickups(c);
}

function collide() {
  const cs = race.cars;
  for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
    const a = cs[i], b = cs[j];
    if (a.jetT>0 || b.jetT>0 || a.wreckT > 0 || b.wreckT > 0 || Math.abs(a.y - b.y) > 3) continue;
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
    if (d <= 0 || d >= CAR_R * 2) continue;
    const ux = dx / d, uz = dz / d, push = CAR_R * 2 - d;
    if (a.isPlayer || b.isPlayer) {
      const p = a.isPlayer ? a : b, o = a.isPlayer ? b : a;
      const sx = p === a ? ux : -ux, sz = p === a ? uz : -uz; // richting speler -> bot
      // hoe hard rijdt de speler op de bot in?
      const tp = track.at(o.s);
      const rel = (Math.sin(p.vh) * p.v - tp.tx * o.v) * sx + (Math.cos(p.vh) * p.v - tp.tz * o.v) * sz;
      const side = Math.sign(o.lat - p.lat) || 1;
      if (rel > 2.5) {
        o.kick += side * rel * 2.2; o.hitT = 1.2;
        p.v *= 0.97;
        sfx.bump(); race.shake = Math.min(0.6, race.shake + 0.25);
        if (navigator.vibrate) navigator.vibrate(30);
        if (rel > 12) { takedown(o); continue; }
      }
      p.x -= sx * push * 0.5; p.z -= sz * push * 0.5;
      o.lat += side * push * 0.6;
    } else {
      const side = Math.sign(b.lat - a.lat) || 1;
      a.lat -= side * push * 0.5; b.lat += side * push * 0.5;
    }
  }
}

let camSnap = true;
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
let camH = 0, camY = 0;

function updateRace(dt) {
  const r = race;
  // Alleen de lichten, de camera en de omgeving lopen tijdens het aftellen.
  if (!$('chain').hidden) {
    $('chain').hidden=r.t>=r.chainUntil;
    $('fuse').style.transform='scaleX('+Math.max(0,(r.chainUntil-r.t)/7)+')';
  }
  if (r.count > 0) {
    r.count = Math.max(0, r.count - dt);
    const n = Math.min(3, Math.ceil(r.count));
    if (n !== r.lastCount) { r.lastCount = n; if (n > 0) sfx.beep(); else sfx.go(); }
    $('count').textContent = n > 0 ? n : 'GO!';
    const lit = r.count <= 0 ? 0 : Math.min(5, Math.floor((3.6 - r.count) / 0.6) + 1);
    trackMesh.startLights.forEach((l, k) => l.material.color.setRGB(k < lit ? 4 : 0.2, k < lit ? 0.15 : 0.05, k < lit ? 0.15 : 0.05));
    $('count').hidden = false;

  } else {
    if (r.count > -1) { r.count -= dt; if (r.count <= -1) $('count').hidden = true; }
  }

  if (r.count <= 0) {
    r.t += dt;
    for (const c of r.cars) {
      (c.isPlayer ? updatePlayer : updateBot)(c, dt, true);
      updateJet(c, dt);
    }
    collide();
    updateItems(dt);
    updateRockets(dt);
  } else {
    updateItems(0);
  }
  $('btnFire').hidden = !(r.player.jetT > 0) || r.player.finished;
  $('jetbar').hidden = !(r.player.jetT > 0);
  if (r.player.jetT > 0) $('jetfill').style.width = (r.player.jetT / JET_TIME * 100) + '%';
  updateSmoke(dt);

  // rondes (speler)
  const p = r.player;
  const L = track.length;
  const lap = Math.floor(p.prog / L);
  if (lap > r.lap && !p.finished) {
    const lt = r.t - r.lapStart;
    r.lapStart = r.t;
    if (r.bestLap === null || lt < r.bestLap) r.bestLap = lt;
    r.lap = lap;
    if (lap >= track.def.laps) finish();
    else { flash(lap === track.def.laps - 1 ? 'LAATSTE RONDE!' : `RONDE ${lap + 1}`); sfx.lap(); trackMesh.crowdExcite.value = 0.8; }
  }
  for (const c of r.cars) if (!c.isPlayer && !c.finished && c.prog >= track.def.laps * L) { c.finished = true; c.time = r.t; }

  // HUD
  const rank = [...r.cars].sort((a, b) => (b.finished && a.finished ? a.time - b.time : b.prog - a.prog)).indexOf(p) + 1;
  if (!p.finished) r.rank = rank;
  $('lap').textContent = `Ronde ${Math.min(track.def.laps, r.lap + 1)}/${track.def.laps}`;
  $('pos').textContent = `P${r.rank}/${r.cars.length}`;
  $('time').textContent = fmt(r.t);
  $('speed').textContent = Math.round(p.v * 3.6);
  $('boost').hidden = !(p.boostT > 0);
  $('tds').textContent = r.takedowns ? `💥 ${r.takedowns}` : '';
  if (p.finished && !r.shown && r.t - r.endT > 1.8) showResult();

  // meshes
  for (const c of r.cars) {
    const ud = c.mesh.userData;
    const far=!c.isPlayer && (c.x-p.x)**2+(c.z-p.z)**2>65*65;
    displayJet(ud,c.jetT>0,far);
    c.mesh.position.set(c.x, c.y, c.z);
    c.mesh.rotation.order = 'YXZ';
    c.mesh.rotation.y = c.h;
    c.mesh.rotation.x = -Math.atan(c.slope);
    if (c.wreckT > 0) {
      const t = 2.8 - c.wreckT; // sprong en salto
      c.mesh.position.y = c.y + Math.max(0, 6 * t - 9 * t * t);
      c.mesh.rotation.z = c.spinDir * Math.min(Math.PI * 2, t * 7);
    } else { c.mesh.rotation.z = 0; }
    if (c.jetT > 0) {
      const tIn = Math.min(1, (JET_TIME - c.jetT) * 3, c.jetT * 2); // in- en uitvliegen
      c.mesh.position.y += tIn * (1.55);
      c.mesh.rotation.z = -c.steer * 0.36 * tIn; // inhellen in de bocht
      ud.jet.scale.set(.36+.64*tIn,1,.65+.35*tIn);
      ud.jetFlame.scale.z = .7 + Math.random()*.6;
    }
    if (c.spinT > 0) c.mesh.rotation.y = c.h + (1.1 - c.spinT) * Math.PI * 2 / 1.1;
    const frame=track.frame(c.s);
    if(frame){frame.move(c.mesh.position);c.mesh.quaternion.premultiply(frame.q);}
    ud.body.rotation.z = -c.steer * 0.06;
    for (const w of ud.wheels) {
      w.children[0].rotation.x += c.v * dt / ud.radius;
      if (w.userData.front) w.rotation.y = c.steer * 0.35;
    }
    ud.flame.visible = c.boostT > 0;
    if (c.boostT > 0) ud.flame.scale.z=.7 + Math.random()*.6*c.boostMul;
  }
  for(const list of [trackMesh.boosts,trackMesh.rings])for(const marker of list){
    const t=r.t+marker.s;
    marker.flashT=Math.max(0,marker.flashT-dt);
    marker.mesh.scale.setScalar(1+marker.flashT*.72);
    marker.mesh.position.y=marker.y+2.32+.25*Math.sin(t*2.5);
    const frame=track.frame(marker.s);
    if(frame){
      const q=track.at(marker.s,marker.lat);
      frame.move(marker.mesh.position.set(q.x,marker.mesh.position.y,q.z));
    }
    spin(marker.mesh,t,camera);
  }
  trackMesh.crowdTime.value += dt;
  trackMesh.crowdExcite.value = Math.max(0.25, trackMesh.crowdExcite.value - dt * 0.3);
  updateEngine(Math.min(1.3, p.v / MAX), p.drifting ? 1 : 0, true, p.boostT > 0, trackMesh.crowdExcite.value - 0.25, r);

  // camera achter de auto: volgt de rijrichting (zo zie je de drift), afstand blijft gelijk
  const flight=Math.min(1,p.jetT*2,Math.max(0,JET_TIME-p.jetT)*3);
  camH = camSnap ? p.vh : camH + wrapAng(p.vh - camH) * Math.min(1, dt * (flight?13:5));
  const dir = new THREE.Vector3(Math.sin(camH), 0, Math.cos(camH));
  const back = 8.5 + p.v * 0.011 + 2.3*flight;
  camY = camSnap ? p.y : camY + (p.y + flight*.92 - camY) * Math.min(1, dt * (flight?12:6));
  camPos.set(p.x, camY + 3.03, p.z).addScaledVector(dir, -back);
  camLook.set(p.x, camY + 1.16, p.z).addScaledVector(dir, 7);

  camSnap = false;
  camera.position.copy(camPos);
  if (r.shake > 0) { camera.position.x += (Math.random() - 0.5) * r.shake; camera.position.y += (Math.random() - 0.5) * r.shake; r.shake = Math.max(0, r.shake - dt * 2); }
  if(flight){
    const ahead=track.at(p.s+20,p.lat);
    camLook.y+=flight*(ahead.y-p.y)*.83;
  }
  camera.up.set(0,1,0);
  const frame=track.frame(p.s);
  if(frame){
    frame.move(camera.position);frame.move(camLook);
    camera.up.applyQuaternion(frame.q);
  }
  const center=p.mesh.position;
  gfx.followSun(sun,center.x,center.y,center.z);
  camera.lookAt(camLook);
  const fov = 62 + Math.min(16, p.v * 0.16) + (p.boostT > 0 ? 8 : 0);
  if (Math.abs(camera.fov - fov) > 0.1) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 4); camera.updateProjectionMatrix(); }
}

function finish() {
  const r = race, p = r.player;
  p.finished = true; p.time = r.t; r.endT = r.t;
  if (p.drifting) { p.drifting = false; p.driftT = 0; }
  flash(r.rank === 1 ? 'GEWONNEN!' : 'FINISH!');
  sfx.finish();
  trackMesh.crowdExcite.value = 1;
  if (navigator.vibrate) navigator.vibrate([60, 60, 120]);
}

function showResult() {
  const r = race;
  r.shown = true;
  $('flash').hidden = true;
  const best = bestOf(trackId);
  let rec = '';
  if (!best.total || r.player.time < best.total) { best.total = r.player.time; rec += '<div class="rec">Nieuw record: snelste race!</div>'; }
  if (!best.lap || r.bestLap < best.lap) { best.lap = r.bestLap; rec += '<div class="rec">Nieuw record: snelste ronde!</div>'; }
  const newChain=r.longest>=2 && r.longest>(best.combo||0);
  best.combo=Math.max(best.combo||0,r.longest);
  saveBest(trackId, best);
  // niveau aanpassen: winnen = moeilijker, buiten de top 3 = makkelijker
  const old = level;
  if (r.rank === 1) level = Math.min(MAX_LEVEL, level + 1);
  else if (r.rank > 3) level = Math.max(MIN_LEVEL, level - 1);
  store.set('level', level);
  const lvTxt = level > old ? `<div class="lvl up">Volgende race: niveau ${level} ⬆ moeilijker!</div>`
    : level < old ? `<div class="lvl">Volgende race: niveau ${level} ⬇ iets makkelijker</div>`
    : `<div class="lvl">Niveau ${level}${level === MAX_LEVEL && r.rank === 1 ? ' (het allermoeilijkste!)' : ''}</div>`;
  const perf = gfx.checkPerformance(); // haperde het? dan beeld een stand lager
  let perfTxt = '';
  if (perf) { store.set('quality', perf); perfTxt = `<div class="lvl">Beeld op ${gfx.QUALITY_LABEL[perf]} gezet, dan loopt het soepeler</div>`; pendingQuality = perf; }
  const medal = ['', ' 🏆', ' 🥈', ' 🥉'][r.rank] || '';
  const place = `${r.rank}e${medal}`;
  $('resTitle').textContent = r.rank === 1 ? 'Je hebt gewonnen!' : `Je werd ${r.rank}e`;
  $('resBody').innerHTML = `<div class="place">${place}</div>
    ${r.longest>=2?`<div class="rec">${newChain?"Nieuw comborecord":"Beste combo"} ×${r.longest}</div>`:""}
    <div>Tijd: <b>${fmt(r.player.time)}</b></div>
    <div>Snelste ronde: <b>${fmt(r.bestLap)}</b></div>
    <div>Takedowns: <b>${r.takedowns}</b></div>${rec}${lvTxt}${perfTxt}`;
  $('result').hidden = false;
}

function fmt(t) {
  if (t == null) return '-';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

let flashTimer = 0;
function flash(txt) {
  if (race && race.shown) return;
  const el = $('flash');
  el.textContent = txt; el.hidden = false;
  el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
  clearTimeout(flashTimer); flashTimer = setTimeout(() => { el.hidden = true; }, 1400);
}

// ---------- schermen ----------
let pendingQuality = null;
function applyPendingQuality() {
  if (!pendingQuality) return;
  gfx.setQuality(pendingQuality, scene, camera);
  pendingQuality = null;
  buildWorld(trackId); buildGarage(); showQuality();
}
function setMode(m) {
  camera.up.set(0,1,0);
  if (m !== 'race') applyPendingQuality();
  mode = m;
  $('menu').hidden = m !== 'menu';
  $('garage').hidden = m !== 'garage';
  $('hud').hidden = m !== 'race';
  if (m !== 'race') { $('pause').hidden = true; paused = false; updateEngine(0, 0, false, false); }
  if (m === 'garage') refreshGarageCar();
  if (m === 'menu') showBest();
}

function togglePause() {
  if (mode !== 'race' || !race || race.shown) return;
  paused = !paused;
  $('pause').hidden = !paused;
  if (paused) updateEngine(0, 0, false, false);
}

function showBest() {
  classBar();
  const b = bestOf(trackId), name = (TRACKS.find(t => t.id === trackId) || TRACKS[0]).name;
  $('best').innerHTML = b.total ? `${name}: record <b>${fmt(b.total)}</b> &nbsp; snelste ronde <b>${fmt(b.lap)}</b>` : 'Nog geen record. Ga racen!';
}

async function goFullscreen() {
  try {
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
    if (screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape');
  } catch { /* niet elke browser mag dit */ }
}

// ---------- geluid aan/uit ----------
setMuted(store.get('muted', false));
function showMute() { for (const id of ['btnMute', 'btnMute2']) $(id).textContent = isMuted() ? '🔇 Geluid uit' : '🔊 Geluid aan'; }
function toggleMute() { initAudio(); setMuted(!isMuted()); store.set('muted', isMuted()); showMute(); }
showMute();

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
  row('Klasse',classes,(b,k)=>{b.textContent=k.name;},k=>k.id===look.kind,k=>{look.kind=k.id;});
  const help=document.createElement('div');help.className='spec';help.textContent=spec().tip+' · '+Math.round(spec().speed*3.6)+' km/u';el.appendChild(help);
  row('Vorm', OPTIONS.shape, (b, o) => { b.textContent = o.label; }, o => look.shape === o.id, o => { look.shape = o.id; });
  row('Kleur', COLORS, sw, c => look.color === c, c => { look.color = c; });
  row('Tweede kleur', ['auto', ...COLORS], (b, c) => {
    if (c === 'auto') { b.className = 'sw auto'; b.textContent = 'Auto'; b.style.background = autoColor2(look.color); } else sw(b, c);
  }, c => look.color2 === c, c => { look.color2 = c; });
  row('Patroon', OPTIONS.pattern, (b, o) => { b.textContent = o.label; }, o => look.pattern === o.id, o => { look.pattern = o.id; });
  row('Neongloed', OPTIONS.glow, (b, c) => { if (c === 'uit') { b.textContent = 'Uit'; } else sw(b, c); }, c => look.glow === c, c => { look.glow = c; });
}

$('btnRace').addEventListener('click', () => { initAudio(); showPicker(); });
$('btnPickBack').addEventListener('click', () => { $('pick').hidden = true; });
$('btnGarage').addEventListener('click', () => { initAudio(); buildGarageUI(); setMode('garage'); });
$('btnGarageDone').addEventListener('click', () => setMode('menu'));
$('btnRandom').addEventListener('click', () => { look = {...randomLook(),kind:look.kind}; store.set('look', look); buildGarageUI(); refreshGarageCar(); });
$('btnPause').addEventListener('click', togglePause);
$('btnResume').addEventListener('click', togglePause);
$('btnQuit').addEventListener('click', () => setMode('menu'));
$('btnAgain').addEventListener('click', () => { applyPendingQuality(); startRace(); });
$('btnToMenu').addEventListener('click', () => setMode('menu'));
$('btnMute').addEventListener('click', toggleMute);
$('btnMute2').addEventListener('click', toggleMute);
document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'race' && !paused) togglePause(); });
$('version').textContent = 'v' + VERSION;

// Draaiend podium in de werkplaats. Lichtbanen in één achtergrondtextuur.
function studio() {
  const cv = document.createElement('canvas');
  cv.width=1280; cv.height=800;
  const c=cv.getContext('2d');
  const g=c.createLinearGradient(0,0,0,800);
  ['#04091d','#163557','#58ccff','#183958','#040818'].forEach((v,i)=>g.addColorStop([0,.31,.52,.53,1][i],v));
  c.fillStyle=g; c.fillRect(0,0,1280,800);
  for(let i=-12;i<12;i++){
    c.fillStyle='#06132aaa';
    c.fillRect(890+i*82,420-45-(i*i*73%123),78,220);
    c.beginPath(); c.moveTo(890+i*85,0); c.lineTo(890+i*51,224);
    c.lineWidth=7; c.strokeStyle='#04142a'; c.stroke();
  }
  c.fillStyle='#081326'; c.fillRect(0,414,1280,386);
  for(const y of [216,225,406,430,480,630]){
    c.shadowColor=y===406?'#ff5000':'#00beff'; c.shadowBlur=20;
    c.fillStyle=y===406?'#ffae46':'#80efff'; c.fillRect(0,y,1280,y===406?6:2);
  }
  const tex=new THREE.CanvasTexture(cv); tex.colorSpace=THREE.SRGBColorSpace;
  return tex;
}
let menuT=0, previewJet=false;
$('preview').onclick=()=>{
  previewJet=!previewJet;
  $('preview').textContent=previewJet?'Bekijk de auto':'Bekijk de straaljager';
};
function showcase(dt) {
  menuT+=dt;
  gCar.rotation.y=(previewJet ? 2.38 : -.83)+.24*Math.sin(menuT*.65);
  displayJet(gCar.userData,previewJet);
  gCar.position.y=previewJet ? .46+.09*Math.sin(menuT*2) : 0;
  const w=innerWidth,h=innerHeight, wide=w/h>1.18;
  const dist=(previewJet?11.6:7.85)*Math.max(1,(wide?1.52:1.23)*h/w);
  camera.position.set(0,1+dist*.30,dist); camera.lookAt(0,.82,0);
  camera.fov=43;
  camera.setViewOffset(w,h,wide?-.204*w:0,wide?-.03*h:-.005*h,w,h);
  gfx.render(gScene,camera);
  camera.clearViewOffset();
}
function displayJet(ud,on,far=false) {
  ud.jet.visible=on;
  ud.body.visible=!on;
  ud.distant.visible=far;
  for(const wheel of ud.wheels) wheel.visible=!on && !far;
}

// ---------- circuit kiezen ----------
const recordKey=id=>look.kind==='endurance'?id:id+'-'+look.kind;
function bestOf(id) {
  const all = store.get('bestPerTrack', null) || { tommy: store.get('best', {}) }; // oude records horen bij Circuit Tommy
  return all[recordKey(id)] || {};
}
function saveBest(id, b) {
  const all = store.get('bestPerTrack', null) || { tommy: store.get('best', {}) };
  all[recordKey(id)] = b; store.set('bestPerTrack', all);
}
function showPicker() {
  const el = $('cards');
  el.innerHTML = '';
  TRACKS.forEach((def, k) => {
    const b = document.createElement('button');
    b.className = 'card' + (def.id === trackId ? ' last' : '');
    const cv = document.createElement('canvas'); cv.width = 320; cv.height = 220;
    const tr = drawMiniMap(cv, def, ['#ffd400', '#00e5ff'][k % 2]);
    const best = bestOf(def.id);
    b.appendChild(cv);
    b.insertAdjacentHTML('beforeend', `<div class="nm">${def.name}</div><div class="sub">${def.sub} · ${(tr.length / 1000).toFixed(1)} km</div>
      <div class="rec">${best.total ? 'Record: ' + fmt(best.total) : 'Nog geen record'}${best.combo>=2?' · Combo ×'+best.combo:''}</div>`);
    b.addEventListener('click', () => { $('pick').hidden = true; goFullscreen(); startRace(def.id); });
    el.appendChild(b);
  });
  $('pickLevel').textContent = `${spec().name} · Niveau ${level}/${MAX_LEVEL} · 11 tegenstanders`;
  $('pick').hidden = false;
}

// ---------- beeldkwaliteit ----------
function showQuality() { $('btnQuality').textContent = '✨ Beeld: ' + gfx.QUALITY_LABEL[gfx.quality]; }
$('btnQuality').addEventListener('click', () => {
  const qs = gfx.QUALITIES;
  const q = qs[(qs.indexOf(gfx.quality) + 1) % qs.length];
  store.set('quality', q);
  gfx.setQuality(q, scene, camera);
  buildWorld(trackId); buildGarage();
  showQuality();
});
showQuality();

// ---------- hoofdlus ----------
let last = performance.now();

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  const elapsed=(now-last)/1000; last = now;
  if (mode === 'menu') showcase(dt);
  else if (mode === 'garage') {
    if (gCar) gCar.rotation.y += dt * 0.7;
    camera.position.set(3.2, 4.2, 11); camera.lookAt(3.2, 0.6, 0);
    if (camera.fov !== 50) { camera.fov = 50; camera.updateProjectionMatrix(); }
    gfx.render(gScene, camera);
  } else {
    let blur = 0;
    if (mode === 'race' && race) {
      if (!paused) { updateRace(dt); gfx.adapt(elapsed); }
      const p = race.player;
      blur = p.boostT > 0 ? 1 : Math.max(0, p.v / MAX - 0.9) * 2;
    } else { if (camera.fov !== 62) { camera.fov = 62; camera.updateProjectionMatrix(); }  }
    if (sky) sky.material.uniforms.time.value = now / 1000;
    if (trackMesh.update) trackMesh.update(dt);
    gfx.render(scene, camera, blur);
  }
  requestAnimationFrame(frame);
}
buildWorld(trackId);
buildGarage();
setMode('menu');
requestAnimationFrame(frame);

// voor tests en screenshots
window.TT = { chooseClass, giveJet: c => giveJet(c || race.player), setLevel: l => { level = l; }, clearRecords: () => { store.set('bestPerTrack', {}); store.set('best', {}); }, get level() { return level; }, autopilot: false, step(dt, n) { for (let i = 0; i < n; i++) updateRace(dt); }, startRace, setMode, showPicker, get race() { return race; }, get track() { return track; }, camera, input, gfx, togglePause };
