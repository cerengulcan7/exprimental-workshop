import * as THREE from 'three';

export function createSignalEffects(root) {
  const petals=[];
  let pathMaterial, originalColor, originalIntensity;
  root.traverse(mesh=>{
    if(!mesh.isMesh)return;
    if(mesh.material.name==='02 - Pale mineral paths'){
      pathMaterial=mesh.material;
      originalColor=pathMaterial.emissive.clone();
      originalIntensity=pathMaterial.emissiveIntensity;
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
  return state=>{
    const m=state?.[1]??0;
    if(pathMaterial){
      if(state){
        pathMaterial.emissive.setHex(0xffdbac);
        pathMaterial.emissiveIntensity=.38*state[0];
      }else{
        pathMaterial.emissive.copy(originalColor);
        pathMaterial.emissiveIntensity=originalIntensity;
      }
    }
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
