import * as T from '../vendor/three.module.js';

// De binnenkern en het gebroken lichtspoor draaien, het pictogram blijft leesbaar.
const gem=new T.OctahedronGeometry(1.48);
const orbit=new T.TorusGeometry(1.78,.084,6,36,Math.PI*1.65);
const styles={boost:['#00e7ff','#005cc7'],turbo:['#ffda14','#ee5400'],jet:['#ef94ff','#7122db']};
const cache={};
function style(type){
  if(cache[type])return cache[type];
  const [light,dark]=styles[type];
  const cv=document.createElement('canvas');cv.width=cv.height=192;
  const c=cv.getContext('2d');c.translate(96,96);
  const halo=c.createRadialGradient(0,0,20,0,0,95);
  halo.addColorStop(0,dark);halo.addColorStop(.51,dark+'ba');halo.addColorStop(1,light+'00');
  c.fillStyle=halo;c.fillRect(-96,-96,192,192);
  c.fillStyle='white';c.shadowBlur=6;c.shadowColor='#030727';
  const fill=pts=>{c.beginPath();for(const [x,y] of pts)c.lineTo(x,y);c.closePath();c.fill();};
  if(type==='jet')fill([[0,-55],[9,-14],[47,12],[47,23],[9,9],[7,32],[19,43],[19,50],[0,44],[-19,50],[-19,43],[-7,32],[-9,9],[-47,23],[-47,12],[-9,-14]]);
  if(type==='turbo')fill([[3,-52],[-35,6],[-6,6],[-17,52],[36,-11],[8,-11],[25,-52]]);
  if(type==='boost')for(const y of [-12,22])fill([[-39,y], [0,y-27],[39,y],[39,y+19],[0,y-7],[-39,y+19]]);
  const tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace;
  return cache[type]=[
    new T.MeshStandardMaterial({color:light,emissive:dark,emissiveIntensity:1.55,roughness:.18,metalness:.41,flatShading:true}),
    new T.MeshBasicMaterial({color:new T.Color(light).multiplyScalar(2.4)}),
    new T.SpriteMaterial({map:tex,depthWrite:false,toneMapped:false})
  ];
}
export function prize(type){
  const [core,rim,label]=style(type),m=new T.Group();
  const crystal=new T.Mesh(gem,core),ring=new T.Mesh(orbit,rim),icon=new T.Sprite(label);
  icon.scale.setScalar(4.05);
  m.add(crystal,ring,icon);m.userData={crystal,ring,icon};
  return m;
}
const dir=new T.Vector3();
export function spin(m,t,cam){
  const {crystal,ring,icon}=m.userData;
  crystal.rotation.set(.43,t*2.7,.24);
  ring.rotation.set(1.08+.43*Math.sin(t*2),t*1.89,t*1.33);
  icon.position.copy(dir.subVectors(cam.position,m.position).normalize()).multiplyScalar(1.57);
}
