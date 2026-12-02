import * as THREE from 'three';

function routeAtmosphere(path){
  const attention={value:0}, mist={value:0};
  const mat=path.material;
  mat.onBeforeCompile=shader=>{
    shader.uniforms.routeSun=attention;
    shader.fragmentShader='uniform float routeSun;\n'+shader.fragmentShader.replace('#include <lights_fragment_end>',
      '#include <lights_fragment_end>\n reflectedLight.directDiffuse *= vec3(1.) + routeSun * vec3(4.6,3.72,2.83);\n reflectedLight.directSpecular *= 1.+2.*routeSun;');
  };
  mat.customProgramCacheKey=()=>'esas-route-sun';
  mat.needsUpdate=true;
  const haze=new THREE.Group();
  path.add(haze);
  for(let i=0;i<5;i++){
    const level=(i+.5)/5;
    const veil=new THREE.ShaderMaterial({
      uniforms:{mist,level:{value:level}},transparent:true,depthWrite:false,side:THREE.DoubleSide,
      vertexShader:`uniform float mist,level;varying vec2 site;
        void main(){site=position.xz;vec3 p=position;p.y+=.02+level*(.05+.52*mist);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
      fragmentShader:`uniform float mist,level;varying vec2 site;
        float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
          return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
        void main(){float cloud=.65*noise(site*.31)+.35*noise(site*.83+level*.23);
          gl_FragColor=vec4(.78,.82,.80,mist*(1.-.6*level)*smoothstep(.12,.83,cloud)*.39);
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
  const atmosphere=path?routeAtmosphere(path):()=>{};
  const transform=new THREE.Matrix4();
  return state=>{
    atmosphere(state);
    const m=state?.[1]??0;
    const grow=THREE.MathUtils.smoothstep(m,0,.78);
    const open=THREE.MathUtils.smoothstep(m,.22,1);
    for(const flower of flowers){
      const height=(flower.central ? .05 : .32)+flower.rise*grow;
      flower.stem.scale.y=height;
      if(flower.crown)flower.crown.position.y=height-base*flower.size;
      for(const {mesh,tip,base:y,matrix} of flower.blades){
        const fan=open*(flower.central?1.05:.77),vertical=1-open*.72,wide=1+open*(flower.central ? .92 : .58);
        transform.set(wide,fan*tip.x,0,-y*fan*tip.x,0,vertical,0,y*(1-vertical)+(flower.central?height-.05:0),
          0,fan*tip.y,wide,-y*fan*tip.y,0,0,0,1);
        mesh.matrixAutoUpdate=false;mesh.matrix.multiplyMatrices(matrix,transform);mesh.matrixWorldNeedsUpdate=true;
      }
    }
  };
}
