// TT-08 | Bosranden. Alle bomen lezen uit dezelfde gegenereerde atlas.
// Kruisvlakken houden ook van opzij hun silhouet. Geen rotatie per frame.
import * as T from '../vendor/three.module.js';
import { quality } from './gfx.js?v=08';

export function forest(group, tr, samples, rand) {
  const atlas = new T.TextureLoader().load(new URL('../assets/forest.png', import.meta.url).href);
  atlas.colorSpace = T.SRGBColorSpace;
  atlas.anisotropy = 2;
  const island = tr.def.id==='eiland';
  const trees=[[],[],[],[]];
  const add=([x,y,z,s])=>{
    const i=island?3:rand()<.44?1:rand()<.7?0:2;
    trees[i].push([x,y,z,s*(i===1?15:12)]);
  };
  samples.forEach(add);
  const wood = new T.MeshBasicMaterial({map:atlas, side:T.DoubleSide, alphaTest:.39, toneMapped:false});
  for(let i=0;i<4;i++){
    if(!trees[i].length) continue;
    const geo=new T.PlaneGeometry(1,1);
    geo.translate(0,.485,0);
    const uv=geo.attributes.uv;
    for(let k=0;k<uv.count;k++){
      uv.setXY(k,(i%2)*.5+.004+uv.getX(k)*.492,(i<2 ? .506 : .004)+uv.getY(k)*.49);
    }
    const mesh=new T.InstancedMesh(geo,wood,trees[i].length*2);
    mesh.castShadow=quality!=='snel';
    const obj=new T.Object3D();
    trees[i].forEach(([x,y,z,h],j)=>{
      obj.position.set(x,y-.22,z);
      obj.rotation.y=rand()*Math.PI;
      obj.scale.set(h*(.84+rand()*.32),h,1);
      const tint=new T.Color().setRGB(.78+rand()*.28,.79+rand()*.2,.75+rand()*.38);
      for(let k=0;k<2;k++){
        obj.rotation.y+=Math.PI/2; obj.updateMatrix();
        mesh.setMatrixAt(2*j+k,obj.matrix);mesh.setColorAt(2*j+k,tint);
      }
    });
    group.add(mesh);
  }
  if(quality==='snel')return;
  // Analytische integratie van een kwadratische dichtheid in een ellipsoïde.
  // Eerst de kijkstraal naar lokale ruimte, dan snijden met de eenheidsbol.
  // Gebruik de voorzijde als begrenzing en laat de waas bij de camera vervagen.
  const mist=new T.ShaderMaterial({
    uniforms:{hue:{value:new T.Color(island?0xffce96:0xd9edff)}},
    transparent:true,depthWrite:false,side:T.FrontSide,
    vertexShader:`
      varying vec3 localPos, eye;
      varying float distanceToEye;
      void main(){
        mat4 m=modelMatrix*instanceMatrix;
        vec4 world=m*vec4(position,1.);
        localPos=position;
        eye=(inverse(m)*vec4(cameraPosition,1.)).xyz;
        distanceToEye=length(world.xyz-cameraPosition);
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader:`
      varying vec3 localPos,eye;
      varying float distanceToEye;
      uniform vec3 hue;
      void main(){
        vec3 dir=normalize(localPos-eye);
        float b=dot(eye,dir);
        float d=max(0.,1.-dot(eye,eye)+b*b);
        float tau=1.33333*d*sqrt(d);
        float fade=smoothstep(8.,30.,distanceToEye)*(1.-smoothstep(145.,290.,distanceToEye));
        gl_FragColor=vec4(hue,(1.-exp(-.235*tau))*fade);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const n=Math.floor(tr.length/70);
  const volumes=new T.InstancedMesh(new T.SphereGeometry(1,12,8),mist,n*2);
  const o=new T.Object3D();
  for(let i=0;i<n;i++){
    const p=tr.at(i*70,(i%2?1:-1)*(tr.halfW+3));
    o.position.set(p.x,p.y+2,p.z);o.scale.set(30,5,21);o.rotation.z=0;
    o.updateMatrix();volumes.setMatrixAt(i*2,o.matrix);
    o.position.y+=11;o.scale.set(3.2,22,4);o.rotation.z=-.66;
    o.updateMatrix();volumes.setMatrixAt(i*2+1,o.matrix);
  }
  group.add(volumes);
}
