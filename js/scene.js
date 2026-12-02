import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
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
 const sky=new THREE.HemisphereLight(0xfff3e6,0xa59b91,1.25);
 const sun=new THREE.DirectionalLight(0xffead0,1.55);
 sun.position.set(40,66,30);
 sun.castShadow=true;
 Object.assign(sun.shadow.camera,{left:-70,right:70,top:62,bottom:-62,near:1,far:175});
 sun.shadow.camera.updateProjectionMatrix();
 sun.shadow.mapSize.set(1024,1024);
 sun.shadow.normalBias=.07;
 sun.shadow.bias=-.00035;
 scene.add(sky,sun);
 const sunrise=new THREE.Color(0xffaa70), midday=new THREE.Color(0xffc478);
 const duskTop=new THREE.Color(0x071532), dayTop=new THREE.Color(0x83b4d8);
 const duskHorizon=new THREE.Color(0x11244b), dayHorizon=new THREE.Color(0xe2e5dc);
 const eveningFill=new THREE.Color(0xe3ded9), dayFill=new THREE.Color(0xfff5e3);
 const skyUniforms={solar:{value:new THREE.Vector3()},topColor:{value:new THREE.Color()},
   horizonColor:{value:new THREE.Color()},sunColor:{value:new THREE.Color()}};
 const dome=new THREE.Mesh(new THREE.SphereGeometry(320,48,24),new THREE.ShaderMaterial({
   uniforms:skyUniforms,side:THREE.BackSide,depthWrite:false,depthTest:false,
   vertexShader:`varying vec3 direction;
     void main(){direction=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}`,
   fragmentShader:`varying vec3 direction;uniform vec3 solar,topColor,horizonColor,sunColor;
     void main(){vec3 d=normalize(direction);float s=max(dot(d,solar),0.);
       vec3 sky=mix(horizonColor,topColor,pow(clamp(d.y,0.,1.),.55));
       float disk=smoothstep(.99991,.99996,s);
       gl_FragColor=vec4(sky+sunColor*(.27*pow(s,26.)+.42*pow(s,320.)+4.*disk),1.);
       #include <tonemapping_fragment>
       #include <colorspace_fragment>
     }`
 }));
 dome.frustumCulled=false;dome.renderOrder=-1000;scene.add(dome);
 function setDaylight(value){
   const a=value??.55, elevation=THREE.MathUtils.degToRad(9+44*a), azimuth=THREE.MathUtils.degToRad(-103+34*a);
   const dir=skyUniforms.solar.value.set(Math.cos(azimuth)*Math.cos(elevation),Math.sin(elevation),Math.sin(azimuth)*Math.cos(elevation));
   sun.position.copy(dir).multiplyScalar(100);
   sun.color.copy(sunrise).lerp(midday,a);sun.intensity=.86+5.1*a;
   sky.color.copy(eveningFill).lerp(dayFill,a);sky.intensity=1.48+.12*a;
   const skyBlend=THREE.MathUtils.smoothstep(a,.20,.95);
   skyUniforms.topColor.value.copy(duskTop).lerp(dayTop,skyBlend);
   skyUniforms.horizonColor.value.copy(duskHorizon).lerp(dayHorizon,skyBlend);
   skyUniforms.sunColor.value.copy(sun.color);
 }
 setDaylight(null);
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
  root.scale.setScalar(units==='miniature'?70:1);
  scene.add(root);root.updateMatrixWorld(true);terrain=root.getObjectByName('ground')||null;group.visible=false;loaded.push(root);return root;
 }
 function dispose(){scene.remove(sky,sun,dome);dome.geometry.dispose();dome.material.dispose();sun.shadow.dispose();for(const root of loaded){scene.remove(root);root.traverse(o=>{o.geometry?.dispose();if(o.material){(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>m.dispose());}});}group.traverse(o=>{o.geometry?.dispose();});Object.values(materials).forEach(m=>m.dispose());scene.remove(group);}
 return {loadArchitecturalModel,groundHeight,setDaylight,dispose};
}
