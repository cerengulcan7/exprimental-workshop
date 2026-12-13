import * as T from 'three';
const V=T.Vector3, up=new V(0,1,0), $=id=>document.getElementById(id);
const sphere=new T.SphereGeometry(1,12,8);
function part(parent,color){
 const m=new T.Mesh(sphere,new T.MeshStandardMaterial({color,roughness:.65,emissive:color,emissiveIntensity:.25}));
 parent.add(m);return m;
}
function link(m,a,b,r){
 m.position.lerpVectors(a,b,.5);
 m.scale.set(r,a.distanceTo(b)/2+r*.68,r);
 m.quaternion.setFromUnitVectors(up,new V().subVectors(b,a).normalize());
}
function avatarHand(root){
 const g=new T.Group();root.add(g);
 const bones=Array.from({length:24},()=>part(g,0x9ddbc1));
 const palm=part(g,0x457985),tip=part(g,0xffcb83);
 return {g,update(frame,ref,hand){
  const points=[];
  for(const space of hand.values()){
   const joint=frame.getJointPose(space,ref);
   if(!joint)return;
   points.push(new V().copy(joint.transform.position));
  }
  if(points.length!==25)return;
  g.visible=true;
  // WebXR order: wrist, four thumb joints, then four five-joint fingers.
  for(let i=1;i<25;i++){
   const base=i>=5&&(i-5)%5===0;
   link(bones[i-1],points[base?0:i-1],points[i],i<=2||base ? .012:.009);
  }
  const width=new V().subVectors(points[6],points[21]);
  const axis=new V().subVectors(points[11],points[0]).normalize();
  const normal=width.clone().cross(axis).normalize();
  palm.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(axis.clone().cross(normal),axis,normal));
  palm.position.lerpVectors(points[0],points[11],.55);
  palm.scale.set(width.length()*.62,points[11].distanceTo(points[0])*.55,.018);
  tip.position.copy(points[9]);tip.scale.setScalar(.010);
  return points;
 }};
}
function legs(root){
 const body=new T.Group();root.add(body);
 const pairs=[-1,1].map(side=>({side,upper:part(body,0x304c61),lower:part(body,0x426479),shoe:part(body,0x83c9b8)}));
 let phase=0,stride=0,last;
 return (head,q,floor,walking,dt)=>{
  const dir=new V(0,0,-1).applyQuaternion(q);
  body.position.set(head.x,floor,head.z);
  if(Math.hypot(dir.x,dir.z)>.18)body.rotation.y=Math.atan2(-dir.x,-dir.z);
  const distance=last?last.distanceTo(body.position):0;last=body.position.clone();
  stride=T.MathUtils.damp(stride,walking||distance>dt*.18?1:0,12,dt);
  phase+=dt*8*stride;
  const h=T.MathUtils.clamp((head.y-floor)*.53,.36,1.12);
  for(const {side,upper,lower,shoe} of pairs){
   const x=side*.112,z=-Math.sin(phase)*side*.19*stride;
   const lift=Math.max(0,Math.cos(phase)*side)*.082*stride;
   const ankle=new V(x,.104+lift,z),knee=new V(x,h*.54+lift,z*.5-.065-Math.max(0,.78-h)*.45);
   link(upper,new V(x,h,.07),knee,.087);link(lower,knee,ankle,.064);
   shoe.scale.set(.064,.057,.14);shoe.position.set(x,.058+lift,z-.059);shoe.rotation.y=-side*.1;
  }
 };
}
export class ImmersiveUI{
 constructor(rig,exit){
  this.exit=exit;
  this.root=new T.Group();rig.add(this.root);
  this.hands=[avatarHand(this.root),avatarHand(this.root)];
  this.step=legs(this.root);
  const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=768;
  this.ctx=canvas.getContext('2d');
  this.map=new T.CanvasTexture(canvas);this.map.colorSpace=T.SRGBColorSpace;
  this.map.generateMipmaps=false;this.map.minFilter=T.LinearFilter;
  this.panel=new T.Mesh(new T.PlaneGeometry(.64,.48),new T.MeshBasicMaterial({map:this.map,transparent:true,depthTest:false,depthWrite:false,toneMapped:false}));
  this.panel.renderOrder=999;this.root.add(this.panel);
  this.reset();
 }
 reset(){
  this.root.visible=false;this.height=0;this.open=true;this.lock=false;
  this.flightTime=0;this.flight=false;this.key=null;this.cool=0;this.trigger=false;
 }
 controls(){
  const items=[['exit',864,64,100,84,'×'],['toggle',60,64,220,84,this.open?'−  EEG':'+  EEG']];
  if(this.open&&!$('recording').hidden)items.push(
   ['play',90,615,265,76,$('rec-play').textContent],['reset',368,615,204,76,'Sıfırla'],
   ['range',585,615,349,76,$('rec-range').value==='ours'?'60–90 sn':'Tüm oturum'],
   ['seek',90,492,844,110,'']);
  return items;
 }
 activate(id,x){
  if(id==='exit')this.exit();
  if(id==='toggle')this.open=!this.open;
  if(id==='play'||id==='reset')$('rec-'+id).click();
  if(id==='range'){
   const r=$('rec-range');r.value=r.value==='ours'?'all':'ours';r.dispatchEvent(new Event('change'));
  }
  if(id==='seek'){
   const s=$('rec-seek');s.value=Math.round(+s.min+(s.max-s.min)*(x-90)/844);s.dispatchEvent(new Event('input'));
  }
 }
 update(frame,ref,pose,dt,localY,walking){
  this.root.visible=true;
  const head=new V().copy(pose.transform.position),q=new T.Quaternion().copy(pose.transform.orientation);
  const inv=q.clone().invert();
  this.panel.position.set(0,0,-.45).applyQuaternion(q).add(head);this.panel.quaternion.copy(q);
  const items=this.controls();
  let hit,near=false,pinch=false,cursor,pressed=false;
  const test=(p,touch)=>{
   const x=512+p.x*1600,y=384-p.y*1600;
   const button=items.find(([,a,b,w,h])=>x>=a&&x<=a+w&&y>=b&&y<=b+h);
   if(button&&(!hit||touch)){cursor=[x,y];near=true;if(touch)hit=[button[0],x];}
   else if(!cursor&&!hit&&x>=0&&x<=1024&&y>=0&&y<=768)cursor=[x,y];
  };
  for(const h of this.hands)h.g.visible=false;
  for(const source of frame.session.inputSources){
   if(source.hand){
    const points=this.hands[Number(source.handedness==='right')].update(frame,ref,source.hand);
    if(!points)continue;
    const d=points[4].distanceTo(points[14]);
    if(d<(this.flight ? .037:.026)&&[9,19,24].every(i=>points[4].distanceTo(points[i])>d+.005))pinch=true;
    const p=points[9].clone().sub(head).applyQuaternion(inv);
    if(p.z<-.31&&!pinch)test(p,p.z<=-.438);
   }else if(source.gamepad){
    const ray=frame.getPose(source.targetRaySpace,ref);
    if(!ray)continue;
    const origin=new V().copy(ray.transform.position).sub(head).applyQuaternion(inv);
    const dir=new V(0,0,-1).applyQuaternion(ray.transform.orientation).applyQuaternion(inv);
    const down=source.gamepad.buttons[0]?.pressed;
    pressed||=down;
    if(dir.z<-.01&&origin.z>-.45)test(origin.addScaledVector(dir,(-.45-origin.z)/dir.z),down&&!this.trigger);
   }
  }
  this.trigger=pressed;
  if(hit&&!this.lock){this.activate(...hit);this.cool=.32;}
  this.lock=!!hit;
  this.cool=Math.max(0,this.cool-dt);
  this.flightTime=pinch&&!hit?this.flightTime+dt:0;
  this.flight=this.flightTime>.15;
  this.height=T.MathUtils.clamp(this.height+dt*(this.flight ? .85:-.68),0,6);
  this.step(head,q,-localY,walking&&!near&&!pinch,dt);
  this.draw(cursor);
  return near||pinch||this.cool>0;
 }
 draw(cursor){
  const ready=!$('recording').hidden;
  const items=this.controls();
  const key=JSON.stringify([items,ready,$('rec-time').textContent,this.flight,Math.round(this.height*10),cursor?.map(n=>Math.round(n/5))]);
  if(key===this.key)return;
  this.key=key;
  const c=this.ctx;
  c.clearRect(0,0,1024,768);
  function box(x,y,w,h,color){
   c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,22);c.fill();
  }
  function label(s,x,y,size=28,color='#ecf9fa'){
   c.font='600 '+size+'px system-ui';c.textAlign='center';c.textBaseline='middle';c.fillStyle=color;c.fillText(s,x,y);
  }
  if(this.open){
   box(60,388,904,364,'rgba(9,27,38,.92)');
   if(ready){
    label('LUMIND   /   KOKU KAYDI',300,420,26,'#a5e7d4');
    label($('rec-time').textContent,838,420);
    Array.from($('rec-values').children).forEach((el,i)=>label(el.textContent,196+i*211,464,23,el.style.color));
    box(90,492,844,110,'#172f40');
    c.save();c.translate(90,504);c.scale(844/600,86/52);
    for(const path of $('rec-chart').querySelectorAll('path')){
     c.strokeStyle=path.getAttribute('stroke');c.lineWidth=1.7;c.stroke(new Path2D(path.getAttribute('d')));
    }
    c.fillStyle='white';c.fillRect(+$('rec-cursor').getAttribute('x1'),0,2,52);c.restore();
   }else label('Kayıt verisi bekleniyor',512,545);
   label('İşaret parmağınla dokun   ·   Uçuş için baş ve orta parmağını birleştir',512,720,23,'#b6d6dd');
  }
  for(const [id,x,y,w,h,s] of items){
   if(id==='seek')continue;
   const over=cursor&&cursor[0]>=x&&cursor[0]<=x+w&&cursor[1]>=y&&cursor[1]<=y+h;
   box(x,y,w,h,over?'#238679':id==='exit'?'#a93749':id==='play'?'#186962':'#203c50');
   label(s,x+w/2,y+h/2,id==='exit'?60:29);
  }
  if(this.height>0){
   box(347,77,330,58,'#132c40');label((this.flight?'Uçuş':'İniş')+'  ·  '+this.height.toFixed(1)+' m',512,106);
  }
  if(cursor){c.beginPath();c.arc(...cursor,12,0,Math.PI*2);c.fillStyle='#ffd894';c.fill();}
  this.map.needsUpdate=true;
 }
 dispose(){this.root.traverse(m=>{if(m.isMesh){m.geometry.dispose();m.material.dispose();}});this.map.dispose();}
}
