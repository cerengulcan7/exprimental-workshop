import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
const scentColors = {
 '04 - Chios Gum': 0xf1ae1c,
 '05 - Rose': 0xe93b82,
 '06 - Orange': 0xfc641b,
 '07 - Laurel': 0x38ab72
};
function colorEsas(root) {
 const anchors = ['04 - Chios Gum','06 - Orange','05 - Rose','07 - Laurel'].map(name => new THREE.Color(scentColors[name]));
 root.traverse(node => {
  if (!node.isMesh) return;
  const m = node.material;
  const petal = /^Esas - Lily (0[1-9]|1[0-2])$/.exec(m.name);
  if (petal) {
   const i = Number(petal[1]) - 1;
   const k = Math.floor(i / 3);
   m.color.copy(anchors[k]).lerp(anchors[(k+1)%4], (i%3)/3);
   m.opacity = .92;
  } else if (Object.hasOwn(scentColors,m.name)) {
   m.color.setHex(scentColors[m.name]);
   m.opacity = .83;
  } else return;
  m.emissive.copy(m.color);
  m.emissiveIntensity = .09;
 });
}
export function createArchitecturalScene(scene){
 const group=new THREE.Group();scene.add(group);
 const materials={floor:new THREE.MeshStandardMaterial({color:0xc2c3b9,roughness:.9}),wall:new THREE.MeshStandardMaterial({color:0xdad6c8,roughness:.9}),wood:new THREE.MeshStandardMaterial({color:0x9b6d49}),accent:new THREE.MeshStandardMaterial({color:0x398a7b}),glass:new THREE.MeshStandardMaterial({color:0xa0cde1,transparent:true,opacity:.32,metalness:.2})};
 const box=(w,h,d,x,y,z,mat=materials.wall)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);group.add(m);return m;};
 box(40,.16,40,0,-.08,0,materials.floor);
 const grid=new THREE.GridHelper(40,40,0x8b9a9b,0xb4b9b8);grid.position.y=.005;group.add(grid);
 // Full-size architectural floor plan. Door openings are explicit gaps.
 box(.18,3.1,24,-9,1.55,0);
 box(.18,3.1,24,9,1.55,0);
 box(18,.18,3,0,1.55,-12); // back wall with horizontal guides
 box(7,3.1,.2,-5.5,1.55,-10);
 box(7,3.1,.2,5.5,1.55,-10);
 box(4,3.1,.18,-7,1.55,4);
 box(4,3.1,.18,7,1.55,4);
 box(.18,3.1,6,-2,1.55,-4);
 box(.18,3.1,6,3,1.55,-4);
 box(2,.04,1,0,.02,3,materials.accent); // walking arrow guide
 for(let i=0;i<5;i++){box(.9,.35+i*.35,.9,-5+i*2.3,.175+i*.175,-2,materials.wood);}
 for(let i=0;i<3;i++){box(1,.1,1,-4+i*3,.05,7,materials.accent);}
 const door=box(1.7,2.1,.045,0,1.05,-10,materials.glass);door.name='Sample Door';
 const axes=new THREE.AxesHelper(2);axes.position.set(0,.02,0);group.add(axes);
 const sky=new THREE.HemisphereLight(0xfff3e6,0x685c77,1.8);
 const sun=new THREE.DirectionalLight(0xffead0,2.1);
 sun.position.set(25,45,12);
 scene.add(sky,sun);
 const probe=new THREE.Raycaster();
 let terrain=null,lastX=Infinity,lastZ=Infinity,height=0;
 function groundHeight(x,z){
  if(!terrain)return 0;
  if(Math.hypot(x-lastX,z-lastZ)<.025)return height;
  lastX=x;lastZ=z;
  probe.ray.origin.set(x,100,z);probe.ray.direction.set(0,-1,0);
  const hit=probe.intersectObject(terrain,false)[0];
  height=hit?.point.y??0;
  return height;
 }
 const loader=new GLTFLoader();const loaded=[];
 async function loadArchitecturalModel(url,{units='real'}={}){
  const gltf=await loader.loadAsync(url);const root=gltf.scene;
  // Asset in real metres: keep 1:1 within XR metre scene. Miniature asset:
  // inverse its 1/70 authoring scale to get life-size visitor perspective.
  if(root.getObjectByName('ground') && root.children.some(o=>o.material?.name==='Esas - Lily 01')) colorEsas(root);
  root.scale.setScalar(units==='miniature'?70:1);
  scene.add(root);root.updateMatrixWorld(true);terrain=root.getObjectByName('ground')||null;group.visible=false;loaded.push(root);return root;
 }
 function dispose(){scene.remove(sky,sun);for(const root of loaded){scene.remove(root);root.traverse(o=>{o.geometry?.dispose();if(o.material){(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>m.dispose());}});}group.traverse(o=>{o.geometry?.dispose();});Object.values(materials).forEach(m=>m.dispose());scene.remove(group);}
 return {loadArchitecturalModel,groundHeight,dispose};
}
