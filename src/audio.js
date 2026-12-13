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

  // Een lus van 40 krukasomwentelingen, vier pulsen per omwenteling.
  // Een eigen timbre per cilinderrij, met kleine afwijkingen in ontsteking.
  function bank(phase) {
    const b=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
    const a=b.getChannelData(0);
    for(let i=0;i<80;i++){
      const offset=Math.round((i*2+phase+.023*Math.sin(i*17))*a.length/160);
      const power=[.96,.72,1,.84][(i+phase)%4]*(.92+.08*Math.sin(i*3.1));
      for(let j=0;j<ctx.sampleRate*.066;j++){
        const t=j/ctx.sampleRate, w=t*6.283185;
        a[(offset+j)%a.length]+=power*(
          Math.sin(w*(82+51*Math.exp(-t*205)))*Math.exp(-t*104)
          +.37*Math.sin(w*(168+phase*12))*Math.exp(-t*83)
          +.2*Math.sin(w*(346+phase*27))*Math.exp(-t*144)
          +(Math.random()-.5)*.51*Math.exp(-t*245));
      }
    }
    return b;
  }
  const banks=[bank(0),bank(1)];
  const echo=ctx.createDelay(.3), walls=ctx.createBiquadFilter(), wet=ctx.createGain();
  echo.delayTime.value=.093;walls.frequency.value=3100;wet.gain.value=.18;
  echo.connect(walls).connect(wet).connect(master);
  function layer(buf,pan,frequency,q,type='lowpass'){
    const src=ctx.createBufferSource(), gain=ctx.createGain(), f=ctx.createBiquadFilter();
    const stereo=ctx.createStereoPanner();
    src.buffer=buf;src.loop=true;stereo.pan.value=pan;gain.gain.value=0;
    f.type=type;f.frequency.value=frequency;f.Q.value=q;
    src.connect(f).connect(gain).connect(stereo);stereo.connect(master);stereo.connect(echo);
    src.start(0,Math.random()*.4);
    return {gain:gain.gain,rate:src.playbackRate,freq:f.frequency,pan:stereo.pan};
  }
  engine={motors:banks.map((b,i)=>layer(b,i ? .29:-.29,1800,.61)),
    rivals:banks.map((b,i)=>layer(b,0,1200,.75)),gear:0,shift:0,
    wind:layer(noiseBuf,0,420,.54),roar:layer(noiseBuf,0,830,.8),
    whine:layer(noiseBuf,0,2450,24,'bandpass')};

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
export function updateEngine(speed, drift, on, boosting, crowdLevel=0, race=null) {
  if(!ctx)return;
  const now=ctx.currentTime, p=race?.player, jet=p?.jetT>0;
  const set=(param,v,t=.045)=>param.setTargetAtTime(v,now,t);
  const levels=[0,.29,.47,.645,.81,.975,1.19,1.88];
  let gear=engine.gear;
  if(!on)gear=0;
  else if(speed>levels[gear+1] && gear<6)gear++;
  else if(gear && speed<levels[gear]-.044)gear--;
  if(on && !jet && gear>engine.gear){
    engine.shift=now+.085;
    burst(.117,345,'lowpass',.44,105);
  }
  engine.gear=gear;
  const ratio=Math.max(0,Math.min(1,(speed-levels[gear])/(levels[gear+1]-levels[gear])));
  const rpm=(gear?4.37:1.04)+(gear?1.77:5.1)*ratio+.046*Math.sin(now*31);
  engine.motors.forEach((v,i)=>{
    set(v.rate,rpm*(1+i*.0016),.036);
    set(v.freq,740+rpm*625);
    set(v.gain,on&&!jet?(now<engine.shift? .046:boosting? .335:.255):0,.021);
  });
  set(engine.wind.gain,on? .31*speed*speed:0,.14);
  set(engine.wind.freq,320+speed*480);
  set(engine.roar.gain,on&&jet? .91:0,.15);
  set(engine.whine.gain,on&&jet? .53:0,.24);
  set(engine.whine.freq,1300+speed*1410,.17);
  // Twee dichtstbijzijnde rivalen. Radiale snelheid bepaalt de toonverschuiving.
  let a=null,b=null,da=75,db=75;
  if(on&&p)for(const car of race.cars){
    if(car===p||car.wreckT>0)continue;
    const d=Math.hypot(car.prog-p.prog,car.lat-p.lat);
    if(d<da){b=a;db=da;a=car;da=d;}
    else if(d<db){b=car;db=d;}
  }
  engine.rivals.forEach((v,i)=>{
    const c=i?b:a,d=i?db:da;
    set(v.gain,c? .22/(1+d*.14):0,.067);
    if(!c)return;
    const vr=(c.v-p.v)*(c.prog-p.prog)/Math.max(d,1);
    set(v.rate,(1.13+Math.min(4.6,c.v*.087))*343/(343+vr),.07);
    set(v.pan,Math.max(-1,Math.min(1,(c.lat-p.lat)/Math.max(4,d))),.054);
    set(v.freq,850+3400/(1+d*.13));
  });
  set(screech.sg.gain,on?drift*.21:0);
  set(screech.sf.frequency,1430+Math.sin(now*29)*152+Math.random()*245,.024);
  set(crowd.cg.gain,on ? .028+crowdLevel*.23 : 0,.23);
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
  boost: () => { burst(0.7, 400, 'bandpass', 0.5, 3000); burst(.33,195,'lowpass',.76,57); },
  turbo: () => { burst(1.2, 300, 'bandpass', 0.6, 4000); burst(.81,420,'lowpass',.84,75); },
  wall: () => burst(0.18, 500, 'lowpass', 0.35),
  bump: () => { burst(0.15, 900, 'lowpass', 0.4); tone(90, 0.15, 'sine', 0.3); },
  crash: () => { burst(1.2, 1500, 'lowpass', 0.8, 120); tone(70, 0.6, 'sine', 0.5, 0, 30); },
  rocket: () => { burst(0.5, 1200, 'bandpass', 0.35, 300); burst(.3,240,'lowpass',.5,65); },
  lap: () => { tone(660, 0.12, 'square', 0.1); tone(990, 0.2, 'square', 0.1, 0.12); },
  finish: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i === 3 ? 0.7 : 0.18, 'square', 0.12, i * 0.15)),
};
