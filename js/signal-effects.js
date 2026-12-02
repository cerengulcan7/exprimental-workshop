import * as THREE from 'three';
import {RectAreaLightUniformsLib} from 'three/addons/lights/RectAreaLightUniformsLib.js';

import {outerRoutes} from './outer-routes.js';

function addOuterRoutes(root,path) {
  // Sampled on the site terrain, midway between each court's two outer wall traces.
  const positions=[],indices=[];
  for(const ring of outerRoutes){
    const offset=positions.length/3, sections=ring.length/9;
    positions.push(...ring);
    for(let i=0;i<sections;i++)for(let j=0;j<2;j++){
      const a=offset+i*3+j,b=offset+((i+1)%sections)*3+j;
      indices.push(a,a+1,b,b,a+1,b+1);
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  const mesh=new THREE.Mesh(geometry,path.material.clone());
  mesh.name='Outer court promenades';root.add(mesh);return mesh;
}

function createVine(root,base,material){
  const group=new THREE.Group();group.position.y=base;root.add(group);
  function point(u){
    const a=u*Math.PI*2.7,r=Math.sin(u*Math.PI)*1.08;
    return new THREE.Vector3(r*Math.cos(a),8*u,r*Math.sin(a));
  }
  function tube(points,radius,segments){
    const geo=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),segments,radius,8,false);
    const mesh=new THREE.Mesh(geo,material);group.add(mesh);
    return fraction=>{geo.setDrawRange(0,Math.round(segments*fraction)*8*6);};
  }
  const stem=tube(Array.from({length:41},(_,i)=>point(i/40)),.16,80);
  const leafMat=new THREE.MeshStandardMaterial({color:0x748554,side:THREE.DoubleSide,roughness:.69});
  const branches=Array.from({length:7},(_,i)=>{
    const at=.12+i*.105,basePoint=point(at),a=i*2.4;
    const dir=new THREE.Vector3(Math.cos(a),0,Math.sin(a));
    const mid=basePoint.clone().addScaledVector(dir,.65);mid.y+=.55;
    const tip=basePoint.clone().addScaledVector(dir,1.15);tip.y+=1.25;
    const branch=tube([basePoint,mid,tip],.067,18);
    const pos=[],idx=[];
    for(let k=0;k<=12;k++){
      const u=k/12,w=.43*Math.sin(Math.PI*u),h=.62*Math.sin(Math.PI*u)+.48*u;
      pos.push(1.6*u,h,-w,1.6*u,h+.16*Math.sin(Math.PI*u),0,1.6*u,h,w);
      if(k<12)for(let j=0;j<2;j++){const n=k*3+j;idx.push(n,n+3,n+1,n+1,n+3,n+4);}
    }
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setIndex(idx);geo.computeVertexNormals();
    const leaf=new THREE.Mesh(geo,leafMat);leaf.position.copy(tip);leaf.rotation.y=-a;group.add(leaf);
    return g=>{branch(THREE.MathUtils.smoothstep(g,at,at+.15));const size=THREE.MathUtils.smoothstep(g,at+.09,at+.23);leaf.visible=size>.001;leaf.scale.setScalar(size);};
  });
  return g=>{group.visible=g>.001;stem(g);for(const update of branches)update(g);return point(g);};
}

function routeMask(geometry){
  geometry.computeBoundingBox();
  const box=geometry.boundingBox, size=512;
  const bounds=new THREE.Vector4(box.min.x-2,box.min.z-2,box.max.x-box.min.x+4,box.max.z-box.min.z+4);
  const canvas=document.createElement('canvas');canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d'),p=geometry.attributes.position,idx=geometry.index;
  ctx.fillStyle='black';ctx.fillRect(0,0,size,size);
  ctx.fillStyle='white';ctx.beginPath();
  for(let i=0;i<(idx?.count??p.count);i+=3){
    const tri=[0,1,2].map(j=>{
      const k=idx?idx.getX(i+j):i+j;
      return [(p.getX(k)-bounds.x)*size/bounds.z,(p.getZ(k)-bounds.y)*size/bounds.w];
    });
    if((tri[1][0]-tri[0][0])*(tri[2][1]-tri[0][1])<(tri[1][1]-tri[0][1])*(tri[2][0]-tri[0][0]))tri.reverse();
    ctx.moveTo(...tri[0]);ctx.lineTo(...tri[1]);ctx.lineTo(...tri[2]);ctx.closePath();
  }
  ctx.fill();
  const soft=document.createElement('canvas');soft.width=soft.height=size;
  const out=soft.getContext('2d');out.filter='blur(2px)';out.drawImage(canvas,0,0);
  const texture=new THREE.CanvasTexture(soft);texture.flipY=false;
  return {texture,bounds};
}

function routeAtmosphere(path){
  const mask=routeMask(path.geometry);
  const attention={value:0}, mist={value:0};
  const haze=new THREE.Group();
  path.add(haze);
  const layers=24;
  for(let i=0;i<layers;i++){
    const level=(i+.5)/layers;
    const veil=new THREE.ShaderMaterial({
      uniforms:{maskTex:{value:mask.texture},bounds:{value:mask.bounds},mist,routeSun:attention,level:{value:level}},transparent:true,depthWrite:false,side:THREE.DoubleSide,
      vertexShader:`uniform float mist,level;varying vec2 site;varying float viewSlope;
        void main(){site=position.xz;vec3 p=position;p.y+=.02+level*(.24+3.4*mist);vec4 mv=modelViewMatrix*vec4(p,1.);vec3 up=normalize(mat3(viewMatrix)*vec3(0.,1.,0.));vec3 eyeDir=isOrthographic?vec3(0.,0.,1.):normalize(-mv.xyz);viewSlope=abs(dot(eyeDir,up));gl_Position=projectionMatrix*mv;}`,
      fragmentShader:`uniform float mist,level,routeSun;uniform sampler2D maskTex;uniform vec4 bounds;varying vec2 site;varying float viewSlope;
        void main(){
          float edge=smoothstep(.46,.96,texture2D(maskTex,(site-bounds.xy)/bounds.zw).r);
          float falloff=exp(-1.6*level)*(1.-smoothstep(.72,1.,level));
          float density=.092*mist*falloff*edge/max(.50,viewSlope);
          vec3 vapor=mix(vec3(.75,.78,.77),vec3(.91,.86,.70),.12*routeSun);
          gl_FragColor=vec4(vapor,1.-exp(-density));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
    const layer=new THREE.Mesh(path.geometry,veil);
    layer.renderOrder=i+1;haze.add(layer);
  }
  return state=>{
    attention.value=state?.[0]??0;
    mist.value=state ? (1-state[2])**1.35 : 0;
    haze.visible=mist.value>.003;
  };
}

function createCourtLighting(root) {
  RectAreaLightUniformsLib.init();
  const lamps=[];
  // Pair each broad emitter with a depth camera. Three's stock area lights have no shadow map.
  const centers=[[-24,15],[-20,-17],[23,-16],[25,14]];
  for(const [i,[x,z]] of centers.entries()){
    // Use surveyed outer-walk vertices so each source follows its own court's ground height.
    const ring=outerRoutes[i], k=(18+i*25)*9;
    const foot=new THREE.Vector3(ring[k],ring[k+1],ring[k+2]);
    const inward=new THREE.Vector3(x-foot.x,0,z-foot.z).normalize();
    const target=new THREE.Object3D();
    target.position.copy(foot).addScaledVector(inward,5.4);target.position.y+=.05;
    const lamp=new THREE.RectAreaLight(0xffce47,5,5.6,.85);
    lamp.position.copy(foot);lamp.position.y+=1.1;
    lamp.lookAt(target.position);
    const depth=new THREE.SpotLight(0xffffff,0,72,Math.PI*.40,1);
    depth.position.copy(lamp.position);
    depth.target=target;
    depth.castShadow=true;
    depth.shadow.mapSize.set(512,512);
    depth.shadow.bias=-.00055;
    depth.shadow.normalBias=.075;
    depth.shadow.camera.near=.6;
    root.add(target,lamp,depth);
    lamps.push(lamp);
  }
  const chunk=THREE.ShaderChunk.lights_fragment_begin.replace(
    'rectAreaLight = rectAreaLights[ i ];',
    `rectAreaLight = rectAreaLights[ i ];
    #if defined(USE_SHADOWMAP) && NUM_SPOT_LIGHT_SHADOWS == 4 && NUM_RECT_AREA_LIGHTS == 4
      if(receiveShadow){
        SpotLightShadow s = spotLightShadows[ i ];
        rectAreaLight.color *= getShadow(spotShadowMap[ i ],s.shadowMapSize,s.shadowIntensity,s.shadowBias,s.shadowRadius,vSpotLightCoord[ i ]);
      }
    #endif`
  );
  const materials=new Set();
  root.traverse(mesh=>{
    if(!mesh.isMesh || !mesh.material.isMeshStandardMaterial)return;
    mesh.receiveShadow=true;
    mesh.castShadow=!['ground','02 - Pale mineral paths'].includes(mesh.material.name) && mesh.name!=='Outer court promenades';
    materials.add(mesh.material);
  });
  for(const mat of materials){
    mat.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_begin>',chunk);
    };
    mat.customProgramCacheKey=()=>'esas-court-light';
    mat.needsUpdate=true;
  }
  return state=>{
    const a=state?.[0]??0;
    for(const lamp of lamps)lamp.intensity=5+54*a;
  };
}

export function createSignalEffects(root){
  const petals=[];
  let path;
  root.traverse(mesh=>{
    if(!mesh.isMesh)return;
    if(mesh.material.name==='02 - Pale mineral paths')path=mesh;
    if(!mesh.material.name.startsWith('Esas - Lily'))return;
    const g=mesh.geometry,p=g.attributes.position;
    g.computeBoundingBox();
    const box=g.boundingBox,tip=new THREE.Vector2();
    for(let i=0;i<p.count;i++)if(p.getY(i)>box.max.y-1)tip.add(new THREE.Vector2(p.getX(i),p.getZ(i)));
    petals.push({mesh,tip:tip.normalize(),base:box.min.y,matrix:mesh.matrix.clone()});
  });
  const ray=new THREE.Raycaster(), down=new THREE.Vector3(0,-1,0);
  function surface(x,z){
    const origin=path.localToWorld(new THREE.Vector3(x,100,z));
    ray.set(origin,down);
    const hit=ray.intersectObject(path,false)[0];
    return hit ? root.worldToLocal(hit.point.clone()) : null;
  }
  const stemMaterial=new THREE.MeshStandardMaterial({color:0x686d50,roughness:.78});
  const curve=new THREE.CatmullRomCurve3([new THREE.Vector3(),new THREE.Vector3(.09,.35,.02),new THREE.Vector3(-.03,.72,.04),new THREE.Vector3(0,1,0)]);
  const stalk=new THREE.TubeGeometry(curve,12,.085,7,false);
  const flowers=[];
  const base=Math.min(...petals.map(p=>p.base));
  if(petals.length && path){
    const mainStem=new THREE.Mesh(stalk,stemMaterial);
    mainStem.position.y=base-.05;root.add(mainStem);
    flowers.push({blades:petals,stem:mainStem,rise:1.15,central:true});
    // Sample the four modeled crossing paths; offset a little from the walking centreline.
    const seeds=[[1,18,.34,2.4],[-1,-18,.28,1.15],[-24,.9,.25,1.05],[24,1,.27,1.2]];
    seeds.forEach(([x,z,size,rise],i)=>{
      let anchor=null;
      for(const offset of [0,-.8,.8,-1.6,1.6,-2.4,2.4]){
        anchor=surface(x+(Math.abs(z)>10?offset:0),z+(Math.abs(z)>10?0:offset));
        if(anchor)break;
      }
      if(!anchor)return;
      const plant=new THREE.Group();plant.position.copy(anchor);plant.rotation.y=.9*i;root.add(plant);
      const stem=new THREE.Mesh(stalk,stemMaterial);plant.add(stem);
      const crown=new THREE.Group();plant.add(crown);crown.scale.setScalar(size);
      const blades=petals.map(p=>{
        const mesh=new THREE.Mesh(p.mesh.geometry,p.mesh.material);
        crown.add(mesh);return {...p,mesh};
      });
      flowers.push({blades,stem,crown,rise,size,central:false});
    });
  }
  const routes=path?[routeAtmosphere(path),routeAtmosphere(addOuterRoutes(root,path))]:[];
  const vine=petals.length?createVine(root,base,stemMaterial):null;
  const lighting=createCourtLighting(root);
  const transform=new THREE.Matrix4();
  return state=>{
    lighting(state);
    for(const update of routes)update(state);
    const m=state?.[1]??0;
    const grow=THREE.MathUtils.smoothstep(m,0,.78);
    const open=THREE.MathUtils.smoothstep(m,.22,1);
    const head=vine?.(grow);
    for(const flower of flowers){
      const height=(flower.central ? .05 : .32)+flower.rise*grow;
      flower.stem.visible=!flower.central;
      flower.stem.scale.y=height;
      if(flower.crown)flower.crown.position.y=height-base*flower.size;
      for(const {mesh,tip,base:y,matrix} of flower.blades){
        const amount=flower.central?THREE.MathUtils.smoothstep(m,.62,1):open;
        const fan=amount*(flower.central?1.05:.77),vertical=1-amount*.72,wide=1+amount*(flower.central ? .92 : .58);
        transform.set(wide,fan*tip.x,0,-y*fan*tip.x+(flower.central?head.x:0),0,vertical,0,y*(1-vertical)+(flower.central?head.y:0),
          0,fan*tip.y,wide,-y*fan*tip.y+(flower.central?head.z:0),0,0,0,1);
        mesh.matrixAutoUpdate=false;mesh.matrix.multiplyMatrices(matrix,transform);mesh.matrixWorldNeedsUpdate=true;
      }
    }
  };
}
