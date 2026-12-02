import * as THREE from 'three';

export function createSignalEffects(root) {
  const petals=[];
  const uniforms={
    time:{value:0}, attention:{value:0}, calm:{value:0}
  };
  root.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const mat=mesh.material;
    if(mat.isMeshStandardMaterial){
      const isPath=mat.name==='02 - Pale mineral paths';
      const previous=mat.onBeforeCompile;
      mat.onBeforeCompile=function(shader,renderer){
        previous.call(this,shader,renderer);
        Object.assign(shader.uniforms,{waveClock:uniforms.time,waveAttention:uniforms.attention,waveCalm:uniforms.calm});
        shader.vertexShader='varying vec3 vSurfacePos;\n'+shader.vertexShader.replace('#include <project_vertex>',
          '#include <project_vertex>\n vSurfacePos=(modelMatrix*vec4(transformed,1.0)).xyz;');
        shader.fragmentShader='varying vec3 vSurfacePos; uniform float waveClock,waveAttention,waveCalm;\n'+
          shader.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
          vec2 site=vSurfacePos.xz;
          float phase=site.x*.093+site.y*.065 + .85*sin(site.y*.106-waveClock*.18);
          float drift=.5+.5*sin(phase-waveClock*.42);
          float swell=.5+.5*cos(length(site*vec2(.88,1.0))*.19-waveClock*.58+.45*sin(phase));
          float wash=smoothstep(.08,.96,drift);
          float tide=smoothstep(.18,.95,swell);
          vec3 daylight=vec3(1.,.82,.65)*wash*(.10+${isPath?'1.85':'.36'}*waveAttention);
          vec3 sea=vec3(.50,.85,.81)*tide*(.12+.68*waveCalm);
          reflectedLight.indirectDiffuse+=(daylight+sea)*mix(diffuseColor.rgb,vec3(1.),.16);`);
      };
      mat.customProgramCacheKey=()=>isPath?'esas-wave-path':'esas-wave-surface';
      mat.needsUpdate=true;
    }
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
  const transform=new THREE.Matrix4();
  return (state,t)=>{
    uniforms.time.value=t;
    uniforms.attention.value=state?.[0]??0;
    uniforms.calm.value=state?.[2]??0;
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
  };
}
