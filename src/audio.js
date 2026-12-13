// Alle geluiden worden live gemaakt met de Web Audio API (geen geluidsbestanden nodig).
let ctx = null, master = null, noiseBuf = null;
let engine = null, screech = null, crowd = null;
let muted = false;

export function setMuted(m) {
  muted = m;
  if (master) master.gain.setTargetAtTime(m ? 0 : 0.9, ctx.currentTime, 0.05);
}
export const isMuted = () => muted;

// Moet na een tik van de speler gebeuren (browserregel)
export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.9;
  const comp = ctx.createDynamicsCompressor();
  master.connect(comp).connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

  // motor: zaagtand + blok, door een filter
  const o1 = ctx.createOscillator(), o2 = ctx.createOscillator();
  o1.type = 'sawtooth'; o2.type = 'square';
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; f.Q.value = 4;
  const g = ctx.createGain(); g.gain.value = 0;
  const g2 = ctx.createGain(); g2.gain.value = 0.5;
  o1.connect(f); o2.connect(g2).connect(f); f.connect(g).connect(master);
  o1.start(); o2.start();
  engine = { o1, o2, f, g };

  // piepende banden bij driften
  const sn = noiseSrc(true);
  const sf = ctx.createBiquadFilter(); sf.type = 'bandpass'; sf.frequency.value = 2200; sf.Q.value = 6;
  const sg = ctx.createGain(); sg.gain.value = 0;
  sn.connect(sf).connect(sg).connect(master); sn.start();
  screech = { sg, sf };

  // publiek: zacht geruis dat harder wordt bij juichen
  const cn = noiseSrc(true);
  const cf = ctx.createBiquadFilter(); cf.type = 'bandpass'; cf.frequency.value = 900; cf.Q.value = 0.7;
  const cg = ctx.createGain(); cg.gain.value = 0;
  cn.connect(cf).connect(cg).connect(master); cn.start();
  crowd = { cg };
}

function noiseSrc(loop = false) {
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf; s.loop = loop;
  return s;
}

// elke frame: snelheid 0..1+, drift 0..1, aan/uit
export function updateEngine(speed01, drift01, on, boosting, crowdLevel = 0) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const base = 55 + speed01 * 150 + (boosting ? 30 : 0);
  engine.o1.frequency.setTargetAtTime(base, t, 0.05);
  engine.o2.frequency.setTargetAtTime(base * 0.5, t, 0.05);
  engine.f.frequency.setTargetAtTime(500 + speed01 * 1800, t, 0.08);
  engine.g.gain.setTargetAtTime(on ? 0.09 + speed01 * 0.05 : 0, t, 0.1);
  screech.sg.gain.setTargetAtTime(on ? drift01 * 0.12 : 0, t, 0.05);
  screech.sf.frequency.setTargetAtTime(1900 + Math.random() * 600, t, 0.02);
  crowd.cg.gain.setTargetAtTime(on ? 0.03 + crowdLevel * 0.25 : 0, t, 0.3);
}

function tone(freq, dur, type = 'square', vol = 0.15, when = 0, slideTo = null) {
  if (!ctx) return;
  const t = ctx.currentTime + when;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.02);
}

function burst(dur, freq, type = 'lowpass', vol = 0.4, sweepTo = null) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const s = noiseSrc(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  f.type = type; f.frequency.setValueAtTime(freq, t);
  if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + dur + 0.05);
}

export const sfx = {
  combo: n => {
    const f=[523,659,784,1047,1319,1568][Math.min(5,n-2)];
    tone(f,.14,'sine',.13); tone(f*1.5,.19,'sine',.085,.08);
  },
  beep: () => tone(440, 0.25, 'square', 0.12),
  go: () => tone(880, 0.6, 'square', 0.14),
  boost: () => { burst(0.7, 400, 'bandpass', 0.5, 3000); tone(300, 0.5, 'sawtooth', 0.06, 0, 900); },
  turbo: () => { burst(1.2, 300, 'bandpass', 0.6, 4000); tone(200, 0.9, 'sawtooth', 0.08, 0, 1200); },
  wall: () => burst(0.18, 500, 'lowpass', 0.35),
  bump: () => { burst(0.15, 900, 'lowpass', 0.4); tone(90, 0.15, 'sine', 0.3); },
  crash: () => { burst(1.2, 1500, 'lowpass', 0.8, 120); tone(70, 0.6, 'sine', 0.5, 0, 30); },
  rocket: () => { burst(0.5, 1200, 'bandpass', 0.35, 300); tone(500, 0.3, 'sawtooth', 0.05, 0, 150); },
  lap: () => { tone(660, 0.12, 'square', 0.1); tone(990, 0.2, 'square', 0.1, 0.12); },
  finish: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i === 3 ? 0.7 : 0.18, 'square', 0.12, i * 0.15)),
};
