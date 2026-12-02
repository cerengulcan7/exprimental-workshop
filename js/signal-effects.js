import * as THREE from 'three';
import {MeshSurfaceSampler} from 'three/addons/math/MeshSurfaceSampler.js';

export function createSignalEffects(root) {
  const petals=[];
  let paths;
  root.traverse(mesh=>{
    if(!mesh.isMesh)return;
    if(mesh.material.name==='02 - Pale mineral paths') paths=mesh;
    if(!mesh.material.name.startsWith('Esas - Lily'))return;
    const g=mesh.geometry;
    g.computeBoundingBox();
    const box=g.boundingBox, p=g.attributes.position;
    const tip=new THREE.Vector2();
    for(let i=0;i<p.count;i++){
      if(p.getY(i)>box.max.y-1)tip.add(new THREE.Vector2(p.getX(i),p.getZ(i)));
    }
    tip.normalize();
    petals.push({mesh,tip,base:box.min.y,matrix:mesh.matrix.clone()});
  });
  const display=new THREE.Group();
  display.visible=false;
  root.add(display);
  // Three broad wavefronts open around the lily as the recorded calm rises.
  const waves=Array.from({length:3},(_,i)=>{
    const mesh=new THREE.Mesh(new THREE.TorusGeometry(1,.014,8,160),
      new THREE.MeshBasicMaterial({color:i===1?0xaeffe1:0x42e4ca,transparent:true,opacity:.8,depthWrite:false,toneMapped:false}));
    mesh.rotation.x=Math.PI/2;
    display.add(mesh);
    return mesh;
  });
  let beams,stars;
  const anchors=[],object=new THREE.Object3D();
  let seed=814;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  if(paths){
    const sample=new MeshSurfaceSampler(paths).setRandomGenerator(random).build();
    for(let i=0;i<72;i++) {
      const v=new THREE.Vector3();
      sample.sample(v);
      anchors.push(v.applyMatrix4(paths.matrix));
    }
    const glow=new THREE.ShaderMaterial({
      uniforms:{strength:{value:1}},
      vertexShader:'varying vec2 st; void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}',
      fragmentShader:'varying vec2 st;uniform float strength;void main(){float fade=pow(1.-st.y,1.4);gl_FragColor=vec4(1.,.83,.46,fade*strength);}',
      side:THREE.DoubleSide,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false
    });
    beams=new THREE.InstancedMesh(new THREE.CylinderGeometry(.32,1,1,16,1,true),glow,anchors.length);
    stars=new THREE.InstancedMesh(new THREE.OctahedronGeometry(1),new THREE.MeshBasicMaterial({color:0xfff4bd,toneMapped:false}),anchors.length*4);
    beams.frustumCulled=stars.frustumCulled=false;
    display.add(beams,stars);
  }
  const material=paths?.material, emission=material?.emissive.clone(), intensity=material?.emissiveIntensity;
  const transform=new THREE.Matrix4();
  return (state,t)=>{
    display.visible=!!state;
    const [a,m,c]=state??[0,0,0];
    for(const {mesh,tip,base,matrix} of petals){
      // Hinge the upper blade outwards while keeping its root at its recorded elevation.
      const fan=m*1.05, vertical=1-.76*m, wide=1+.92*m;
      transform.set(wide,fan*tip.x,0,-base*fan*tip.x, 0,vertical,0,base*(1-vertical),
        0,fan*tip.y,wide,-base*fan*tip.y, 0,0,0,1);
      mesh.matrixAutoUpdate=false;
      mesh.matrix.multiplyMatrices(matrix,transform);
      mesh.matrixWorldNeedsUpdate=true;
    }
    if(material){
      if(state){material.emissive.setHex(0xffcd72);material.emissiveIntensity=.08+2.3*a*a;}
      else{material.emissive.copy(emission);material.emissiveIntensity=intensity;}
    }
    if(!state)return;
    waves.forEach((wave,i)=>{
      const radius=2.4+(i+1)*(1+10*c)+.45*Math.sin(t*1.4+i);
      wave.scale.setScalar(radius);
      wave.position.y=3.8+8*c+i*.8;
      wave.material.opacity=.34+.58*c;
    });
    if(!beams)return;
    beams.count=2+Math.round(a*(anchors.length-2));
    stars.count=beams.count*4;
    beams.material.uniforms.strength.value=.18+.68*a;
    for(let i=0;i<beams.count;i++){
      const p=anchors[i],height=3+14*a+2*Math.sin(i*5.4);
      object.position.set(p.x,p.y+.15+height/2,p.z);
      object.scale.set(.65+.8*a,height,.65+.8*a);
      object.updateMatrix();beams.setMatrixAt(i,object.matrix);
      for(let j=0;j<4;j++){
        const phase=(t*.15+j*.25+i*.618)%1, angle=i+j*2+t*.6;
        object.position.set(p.x+.65*Math.cos(angle),p.y+.3+height*phase,p.z+.65*Math.sin(angle));
        const size=.09+.22*a+.09*Math.sin(phase*Math.PI);
        object.scale.set(size,size*2.4,size);
        object.updateMatrix();stars.setMatrixAt(i*4+j,object.matrix);
      }
    }
    beams.instanceMatrix.needsUpdate=stars.instanceMatrix.needsUpdate=true;
  };
}
