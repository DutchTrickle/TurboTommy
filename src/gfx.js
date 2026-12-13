// Grafische instellingen: renderer, lucht, omgevingslicht (reflecties), schaduwen en nabewerking.
// Kwaliteit: 'super' (standaard), 'mooi' of 'snel'.
import * as THREE from '../vendor/three.module.js';
import { Sky } from '../vendor/addons/objects/Sky.js';
import { EffectComposer } from '../vendor/addons/postprocessing/EffectComposer.js';
import { RenderPass } from '../vendor/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../vendor/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from '../vendor/addons/postprocessing/ShaderPass.js';
import { OutputPass } from '../vendor/addons/postprocessing/OutputPass.js';

export const QUALITIES = ['super', 'mooi', 'snel'];
export const QUALITY_LABEL = { super: 'Super', mooi: 'Mooi', snel: 'Snel' };
export let quality = 'mooi';
let resScale = 1, basePR = 1;

export const SUN_DIR = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - 38), THREE.MathUtils.degToRad(215));

// ---- materialen die meeschalen met de kwaliteit ----
// kind: 'paint' (autolak), 'metal', 'std' (gewoon)
export function mat(kind, o = {}) {
  if (quality === 'snel') {
    const p = { color: o.color ?? 0xffffff, map: o.map ?? null, vertexColors: !!o.vertexColors, side: o.side ?? THREE.FrontSide, flatShading: !!o.flatShading };
    if (kind === 'paint' || kind === 'metal') return new THREE.MeshPhongMaterial({ ...p, shininess: kind === 'paint' ? 90 : 60, specular: 0x555555 });
    return new THREE.MeshLambertMaterial(p);
  }
  const base = {
    color: o.color ?? 0xffffff, map: o.map ?? null, vertexColors: !!o.vertexColors, side: o.side ?? THREE.FrontSide, flatShading: !!o.flatShading,
    roughness: o.roughness ?? 0.85, metalness: o.metalness ?? 0, normalMap: o.normalMap ?? null,
  };
  if (o.normalScale) base.normalScale = new THREE.Vector2(o.normalScale, o.normalScale);
  if (kind === 'paint') {
    if (quality === 'super') return new THREE.MeshPhysicalMaterial({ ...base, roughness: 0.35, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.06 });
    return new THREE.MeshStandardMaterial({ ...base, roughness: 0.25, metalness: 0.2 });
  }
  if (kind === 'metal') return new THREE.MeshStandardMaterial({ ...base, roughness: o.roughness ?? 0.3, metalness: o.metalness ?? 0.9 });
  return new THREE.MeshStandardMaterial(base);
}

// ---- renderer ----
export const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

let composer = null, bloom = null, blurPass = null, renderPass = null;
let envTex = null;
const sunLight = new THREE.DirectionalLight(0xffe6c6, 4.7);
const hemi = new THREE.HemisphereLight(0xd8e7ff, 0x625e55, 1.64);
export const EXPOSURE = 0.5;
export const ENV_INTENSITY = 0.72;

// Snelheids-blur: trekt het beeld vanuit het midden uit elkaar bij boost
const RadialBlurShader = {
  uniforms: { tDiffuse: { value: null }, strength: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float strength; varying vec2 vUv;
    void main(){
      vec2 c = vec2(0.5, 0.55); vec2 d = vUv - c; float r = length(d);
      vec4 col = texture2D(tDiffuse, vUv);
      if (strength > 0.001) {
        float k = strength * smoothstep(0.15, 0.7, r);
        vec4 acc = col;
        for (int i = 1; i < 7; i++) acc += texture2D(tDiffuse, vUv - d * k * float(i) * 0.012);
        col = acc / 7.0;
      }
      float v = smoothstep(0.95, 0.35, r); col.rgb *= mix(0.82, 1.0, v); // vignet
      gl_FragColor = col;
    }`,
};

export function makeSky() {
  const sky = new Sky();
  sky.scale.setScalar(4500);
  const u = sky.material.uniforms;
  u.rayleigh.value = 1.4;
  u.mieCoefficient.value = 0.0025;
  u.mieDirectionalG.value = 0.8;
  u.sunPosition.value.copy(SUN_DIR);
  u.cloudCoverage.value = 0.35;
  u.cloudDensity.value = 0.5;
  u.cloudScale.value = 0.00025;
  return sky;
}

// Omgevingslicht (reflecties in lak, metaal en ramen) uit de lucht berekenen
function makeEnv() {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const s = new THREE.Scene();
  const sky = makeSky();
  sky.material.uniforms.cloudCoverage.value = 0; // wolken niet nodig voor reflecties
  sky.material.uniforms.showSunDisc.value = 0;
  s.add(sky);
  // grond in de reflectie: groen-grijs vlak
  const g = new THREE.Mesh(new THREE.CircleGeometry(4000, 16), new THREE.MeshBasicMaterial({ color: 0x353942 }));
  g.rotation.x = -Math.PI / 2; g.position.y = -10;
  s.add(g);
  // Lange heldere reflecties tekenen de bolling van de carrosserie af.
  for(const sign of [-1,1]){
    const panel=new THREE.Mesh(new THREE.PlaneGeometry(130,9),
      new THREE.MeshBasicMaterial({color:new THREE.Color(6,7,8),side:THREE.DoubleSide}));
    panel.position.set(45*sign,17,0);panel.lookAt(0,0,0);s.add(panel);
  }
  const rt = pmrem.fromScene(s, 0, 1, 10000);
  pmrem.dispose();
  s.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
  return rt.texture;
}

// Sluit de lichten aan op een scène
export function addLights(scene) {
  const h = hemi.clone(); if (quality === 'snel') h.intensity = 1.4;
  scene.add(h);
  const sun = sunLight.clone(); if (quality === 'snel') sun.intensity = 2.0;
  sun.position.copy(SUN_DIR).multiplyScalar(200);
  sun.castShadow = quality !== 'snel';
  const ss = quality === 'super' ? 2048 : 1024;
  sun.shadow.mapSize.set(ss, ss);
  const sc = sun.shadow.camera;
  sc.left = -55; sc.right = 55; sc.top = 55; sc.bottom = -55; sc.near = 10; sc.far = 450;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);
  return sun;
}

// Schaduwlamp meeverhuizen met de speler (zo blijven schaduwen scherp)
export function followSun(sun, x, y, z) {
  sun.target.position.set(x, y, z);
  sun.position.copy(SUN_DIR).multiplyScalar(200).add(sun.target.position);
}

export function setQuality(q, scene, camera) {
  quality = QUALITIES.includes(q) ? q : 'super';
  const dpr = window.devicePixelRatio || 1;
  basePR = quality === 'super' ? Math.min(dpr, 2) : quality === 'mooi' ? Math.min(dpr, 1.5) : 1;
  resScale = 1; perf.lowSecs = 0;
  renderer.setPixelRatio(basePR);
  renderer.shadowMap.enabled = quality !== 'snel';
  renderer.toneMapping = quality === 'snel' ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = quality === 'snel' ? 1 : EXPOSURE;
  if (quality !== 'snel' && !envTex) envTex = makeEnv();
  if (composer) { composer.dispose(); composer = null; }
  if (quality === 'super') {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
    composer = new EffectComposer(renderer, rt);
    renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);
    bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.22, 0.35, 3.5); // alleen echt felle dingen gloeien
    composer.addPass(bloom);
    blurPass = new ShaderPass(RadialBlurShader);
    composer.addPass(blurPass);
    composer.addPass(new OutputPass());
  }
  resize(camera);
}

// ---- automatisch aanpassen als het hapert ----
// Tijdens de race: resolutie omlaag (tot 60%) als de framerate zakt, weer omhoog als er ruimte is.
// Blijft het daarna nog haperen, dan adviseert checkPerformance() een lagere beeldstand.
const perf = { t: 0, frames: 0, lowSecs: 0, camera: null };
export function adapt(frameDt) {
  if (!(frameDt > 0) || frameDt > 0.5) return; // tab weg geweest e.d.
  perf.t += frameDt; perf.frames++;
  if (perf.t < 1) return;
  const fps = perf.frames / perf.t;
  perf.t = 0; perf.frames = 0;
  let s = resScale;
  if (fps < 45 && s > 0.6) s = Math.max(0.6, s - 0.1);
  else if (fps > 57 && s < 1) s = Math.min(1, s + 0.05);
  if (fps < 40 && resScale <= 0.6) perf.lowSecs++;
  if (s !== resScale) {
    resScale = s;
    renderer.setPixelRatio(Math.max(0.5, basePR * s));
    if (composer) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(window.innerWidth, window.innerHeight); }
  }
}
export function checkPerformance() {
  const tooSlow = perf.lowSecs >= 8 && quality !== 'snel';
  perf.lowSecs = 0;
  return tooSlow ? QUALITIES[QUALITIES.indexOf(quality) + 1] : null;
}

export const environment = () => (quality === 'snel' ? null : envTex);

export function resize(camera) {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  if (composer) {
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(window.innerWidth, window.innerHeight);
  }
}

export function render(scene, camera, speedBlur = 0) {
  if (composer) {
    renderPass.scene = scene; renderPass.camera = camera;
    blurPass.uniforms.strength.value = speedBlur;
    composer.render();
  } else renderer.render(scene, camera);
}

// ---- procedurele textures (met reliëf via normal maps) ----
let seed = 1234;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

export function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// Maakt een normal map uit een hoogtekaart (grijswaarden-canvas)
export function normalFromHeight(w, h, drawHeight, strength = 2) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  drawHeight(g, w, h);
  const src = g.getImageData(0, 0, w, h).data;
  const out = g.createImageData(w, h);
  const H = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * strength, dy = (H(x, y + 1) - H(x, y - 1)) * strength;
    const l = Math.hypot(dx, dy, 1);
    const i = (y * w + x) * 4;
    out.data[i] = (-dx / l * 0.5 + 0.5) * 255; out.data[i + 1] = (dy / l * 0.5 + 0.5) * 255; out.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; out.data[i + 3] = 255;
  }
  g.putImageData(out, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

export function speckle(g, w, h, n, size, colors) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = colors[Math.floor(rnd() * colors.length)];
    const s = size * (0.5 + rnd());
    g.fillRect(rnd() * w, rnd() * h, s, s);
  }
}
export { rnd };
