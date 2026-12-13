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
 const bones=Array.from({length:24},()=>part(g,0xff9ec9));
 const palm=part(g,0xf05c9c),tip=part(g,0xffcce4);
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
function avatar(root){
 const body=new T.Group();root.add(body);
 const rose=0xf05c9c,light=0xffa2ce,berry=0xce397c;
 const hips=part(body,berry),chest=part(body,rose),waist=part(body,rose);
 const pairs=[-1,1].map(side=>({side,upper:part(body,rose),lower:part(body,berry),shoe:part(body,light),
  arm:part(body,rose),forearm:part(body,light),shoulder:part(body,rose),wrist:new V(),bend:new V()}));
 let phase=0,stride=0,last,air=0;
 return (head,q,floor,walking,dt,wrists,height,fresh)=>{
  const dir=new V(0,0,-1).applyQuaternion(q);
  body.position.set(head.x,floor,head.z);
  const yaw=Math.atan2(-dir.x,-dir.z);
  const delta=yaw-body.rotation.y;
  if(fresh||Math.hypot(dir.x,dir.z)>.22)
   body.rotation.y+=Math.atan2(Math.sin(delta),Math.cos(delta))*(fresh?1:1-Math.exp(-7*dt));
  const distance=!fresh&&last?last.distanceTo(body.position):0;last=body.position.clone();
  const damp=T.MathUtils.damp;
  air=damp(air,Math.min(1,height*2),5,dt);
  stride=damp(stride,walking||distance>dt*.22?1:0,9,dt);
  phase+=dt*8*stride;
  const size=T.MathUtils.clamp(head.y-floor,.55,2.1);
  const sway=Math.sin(phase)*stride*(1-air);
  const h=size*.53+.012*sway*sway;
  const top=Math.max(h+.04,size-.21);
  const length=top-h;
  hips.position.set(.018*sway,h,.089);hips.scale.set(.185,.144,.119);
  waist.position.set(.012*sway,h+.29*length,.093);waist.scale.set(.154,length*.36+.052,.106);
  chest.position.set(0,h+.69*length,.094);chest.scale.set(.2,length*.35+.03,.128);
  const inverse=body.quaternion.clone().invert();
  pairs.forEach(({side,upper,lower,shoe,arm,forearm,shoulder,wrist,bend},i)=>{
   const x=side*.105,z=-sway*side*.18+air*(.21+.05*side);
   const lift=Math.max(0,Math.cos(phase)*side)*.08*stride*(1-air)+air*(.12+.045*side);
   const ankle=new V(x,.104+lift,z),knee=new V(x,h*.54+lift,z*.5-.065-Math.max(0,.78-h)*.45-air*.1);
   link(upper,new V(x+.018*sway,h,.079),knee,.092);link(lower,knee,ankle,.067);
   shoe.scale.set(.064,.057,.14);shoe.position.set(x,.058+lift,z-.059);shoe.rotation.set(-air*.55,-side*.1,0);
   const start=shoulder.position.set(side*.19,top-.055,.084);
   shoulder.scale.setScalar(.075);
   const tracked=wrists[i];
   if(tracked)wrist.copy(tracked).sub(body.position).applyQuaternion(inverse);
   else{
    const rest=new V(side*.265,start.y-.53,.035+side*.16*sway);
    wrist.lerp(rest,fresh?1:1-Math.exp(-7*dt));
   }
   // Choose an outward, downward elbow pole perpendicular to the shoulder-wrist line.
   const axis=wrist.clone().sub(start),reach=axis.length();axis.normalize();
   const pole=new V(side*.55,-1,.46);
   pole.addScaledVector(axis,-pole.dot(axis)).normalize();
   const target=start.clone().lerp(wrist,.51).addScaledVector(pole,Math.sqrt(Math.max(.001,.31**2-reach**2/4)));
   bend.lerp(target,fresh?1:1-Math.exp(-18*dt));
   link(arm,start,bend,.062);link(forearm,bend,wrist,.048);
  });
 };
}

function drawing(panel){
 const camera=new T.OrthographicCamera(),bounds=new T.Box3(),center=new V();
 const target=new T.WebGLRenderTarget(1200,600);
 const board=new T.Mesh(new T.PlaneGeometry(.58,.29),new T.MeshBasicMaterial({
  map:target.texture,transparent:true,depthTest:false,depthWrite:false
 }));
 board.visible=false;board.renderOrder=998;panel.add(board);
 let last=-Infinity,previous='';
 return {
  attach(model){
   bounds.setFromObject(model);
   if(bounds.isEmpty())return;
   bounds.max.y+=Math.max(1,(bounds.max.y-bounds.min.y)*.35);
   bounds.getCenter(center);
  },
  render(renderer,scene,mode,value,now,open){
   board.visible=['axon','plan','section'].includes(mode)&&!bounds.isEmpty()&&!open;
   if(!board.visible)return;
   const key=mode+value;
   if(key===previous&&now-last<100)return;
   previous=key;last=now;
   const direction=mode==='plan'?new V(0,1,0):mode==='section'?new V(0,0,1):new V(1,1,1).normalize();
   const distance=bounds.getSize(new V()).length()*1.3;
   camera.position.copy(center).addScaledVector(direction,distance);
   camera.up.set(0,mode==='plan'?0:1,mode==='plan'?-1:0);
   camera.lookAt(center);camera.updateMatrixWorld();
   const span=bounds.clone().applyMatrix4(camera.matrixWorldInverse).getSize(new V());
   const half=Math.max(span.x/4,span.y/2)*1.08/(mode==='axon'?value/100:1);
   camera.left=-2*half;camera.right=2*half;camera.top=half;camera.bottom=-half;
   camera.near=mode==='section'?camera.position.z-T.MathUtils.lerp(bounds.min.z,bounds.max.z,value/100):.01;
   camera.far=distance*2.5;camera.updateProjectionMatrix();
   const old=renderer.getRenderTarget(),xr=renderer.xr.enabled,rig=panel.parent.parent;
   const visible=rig.visible;
   try{
    rig.visible=false;renderer.xr.enabled=false;
    renderer.setRenderTarget(target);renderer.render(scene,camera);
   }finally{
    renderer.setRenderTarget(old);renderer.xr.enabled=xr;rig.visible=visible;
   }
  },
  dispose(){target.dispose();}
 };
}
// Test the fold and thumb position in hand-local coordinates for either hand.
function handSign(p,held){
 const width=p[6].distanceTo(p[21]);
 if(width<.035)return '';
 const curls=[6,11,16,21].map(i=>{
  const first=p[i+1].clone().sub(p[i]).normalize();
  const last=p[i+3].clone().sub(p[i+1]).normalize();
  const bend=first.dot(last);
  const reach=p[i+3].distanceTo(p[0])-p[i+1].distanceTo(p[0]);
  if(bend<.25&&reach<.08*width)return -1;
  return bend>.65&&reach>.26*width?1:0;
 });
 const [index,middle,ring,pinky]=curls;
 const thumbOut=p[4].distanceTo(p[6])>.58*width && p[4].distanceTo(p[14])>.48*width;
 if(index===1&&pinky===1&&middle===-1&&ring===-1)return thumbOut?'quit':'';
 if(curls.every(c=>c===-1)){
  const center=p[6].clone().lerp(p[21],.5);
  const normal=p[21].clone().sub(p[6]).cross(center.clone().sub(p[0])).normalize();
  if(normal.dot(p[9].clone().sub(center))<0)normal.negate();
  const offset=p[4].clone().sub(center);
  return offset.dot(normal)>-.14*width&&offset.length()<1.15*width?'down':'';
 }
 const d=p[4].distanceTo(p[14]);
 return d<(held ? .037:.026)&&[9,19,24].every(i=>p[4].distanceTo(p[i])>d+.005)?'up':'';
}
export class ImmersiveUI{
 constructor(rig,exit,quit=exit){
  this.quit=quit;
  this.exit=exit;
  this.root=new T.Group();rig.add(this.root);
  this.hands=[avatarHand(this.root),avatarHand(this.root)];
  this.step=avatar(this.root);
  const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=768;
  this.ctx=canvas.getContext('2d');
  this.map=new T.CanvasTexture(canvas);this.map.colorSpace=T.SRGBColorSpace;
  this.map.generateMipmaps=false;this.map.minFilter=T.LinearFilter;
  this.panel=new T.Mesh(new T.PlaneGeometry(.64,.48),new T.MeshBasicMaterial({map:this.map,transparent:true,depthTest:false,depthWrite:false,toneMapped:false}));
  this.panel.renderOrder=999;this.root.add(this.panel);
  this.drawing=drawing(this.panel);
  this.reset();
 }
 reset(){
  this.root.visible=false;this.ground=null;this.height=0;this.open=false;this.mode="walk";this.menu=false;this.speed=0;this.zoom=100;this.cut=50;this.lock=false;
  this.landHint=0;this.quitTime=0;this.quitHand=null;this.quitting=false;this.fistTime=0;this.down=false;this.flightTime=0;this.flight=false;this.key=null;this.cool=0;this.trigger=false;
 }
 controls(){
  const modes={walk:'Walk',fly:'Fly',axon:'Aksonometri',plan:'Plan',section:'Kesit'};
  const items=[['exit',890,32,90,76,'×'],['toggle',42,32,130,76,this.open?'− EEG':'+ EEG']];
  if(this.menu){
   Object.entries(modes).forEach(([id,name],i)=>items.push([id,185+i*139,32,132,76,name]));
  }else items.push(['menu',185,32,214,76,modes[this.mode]+' ▾']);
  if(!this.open&&['axon','section'].includes(this.mode)){
   const zoom=this.mode==='axon';
   items.push(['less',269,641,96,78,'−'],['more',659,641,96,78,'+'],
    ['value',378,641,268,78,(zoom?'Ölçek  ':'Kesit  ')+(zoom?this.zoom:this.cut)+'%']);
  }
  if(this.open&&!$('recording').hidden)items.push(
   ['play',90,615,265,76,$('rec-play').textContent],['reset',368,615,204,76,'Sıfırla'],
   ['range',585,615,349,76,$('rec-range').value==='ours'?'60–90 sn':'Tüm oturum'],
   ['seek',90,492,844,110,'']);
  return items;
 }
 activate(id,x){
  if(id==='exit')this.exit();
  if(id==='toggle'){this.open=!this.open;this.menu=false;}
  if(id==='menu')this.menu=!this.menu;
  if(['walk','fly','axon','plan','section'].includes(id)){
   if(id==='walk'&&this.height>0){this.menu=false;this.landHint=2;return;}
   this.mode=id;this.menu=false;this.open=false;this.speed=0;
  }
  if(id==='less'||id==='more'){
   const step=id==='more'?10:-10;
   if(this.mode==='axon')this.zoom=T.MathUtils.clamp(this.zoom+step,50,300);
   else this.cut=T.MathUtils.clamp(this.cut+step,1,99);
  }
  if(id==='play'||id==='reset'){
   $('rec-'+id).click();
   if(id==='play'&&$('rec-play').textContent==='Duraklat')this.open=false;
  }
  if(id==='range'){
   const r=$('rec-range');r.value=r.value==='ours'?'all':'ours';r.dispatchEvent(new Event('change'));
  }
  if(id==='seek'){
   const s=$('rec-seek');s.value=Math.round(+s.min+(s.max-s.min)*(x-90)/844);s.dispatchEvent(new Event('input'));
  }
 }
 update(frame,ref,pose,dt,localY,walking){
  const fresh=!this.root.visible,wrists=[];
  this.root.visible=true;
  const head=new V().copy(pose.transform.position),q=new T.Quaternion().copy(pose.transform.orientation);
  const inv=q.clone().invert();
  this.panel.position.set(0,0,-.45).applyQuaternion(q).add(head);this.panel.quaternion.copy(q);
  const items=this.controls();
  let hit,near=false,pinch=false,fist=false,quitHand=null,cursor,pressed=false;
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
    wrists[Number(source.handedness==='right')]=points[0];
    const sign=handSign(points,this.flight);
    if(sign==='quit'){quitHand=source.handedness;continue;}
    if(sign==='down'){fist=true;continue;}
    if(this.mode==='fly'&&sign==='up'){pinch=true;continue;}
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
  if(quitHand!==this.quitHand||!quitHand)this.quitTime=0;
  this.quitHand=quitHand;
  if(quitHand){
   hit=null;pinch=false;fist=false;
   this.quitTime+=dt;
   if(this.quitTime>=2&&!this.quitting){
    this.quitting=true;
    Promise.resolve(this.quit()).catch(()=>{this.quitting=false;this.quitTime=0;});
   }
  }
  if(hit&&!this.lock){this.activate(...hit);this.cool=.32;}
  this.lock=!!hit;
  this.landHint=Math.max(0,this.landHint-dt);
  this.cool=Math.max(0,this.cool-dt);
  this.flightTime=this.mode==='fly'&&pinch&&!fist&&!hit?this.flightTime+dt:0;
  this.flight=this.flightTime>.15;
  const moving=this.mode==='walk'||this.mode==='fly';
  this.fistTime=moving&&this.height>0&&fist&&!pinch&&!hit?this.fistTime+dt:0;
  this.down=this.fistTime>.16;
  const target=quitHand?0:this.flight?2.6:this.down?-1.85:0;
  this.speed=target?T.MathUtils.damp(this.speed,target,5,dt):0;
  if(moving)this.height=Math.max(0,this.height+dt*this.speed);
  if(this.height===0)this.speed=0;
  this.step(head,q,-localY,moving&&walking&&!near&&!pinch&&!fist&&!quitHand,dt,wrists,this.height,fresh);
  this.draw(cursor);
  return !moving||!!quitHand||fist||near||pinch||this.cool>0;
 }
 // Keep world altitude fixed over changing terrain until touchdown.
 floorLevel(ground){
  if(this.height>0&&this.ground!==null){
   this.height=Math.max(0,this.ground+this.height-ground);
  }
  this.ground=ground;
  return ground+this.height;
 }
 draw(cursor){
  const ready=!$('recording').hidden;
  const items=this.controls();
  const key=JSON.stringify([this.landHint>0,items,ready,this.down,Math.ceil(this.quitTime*10),$('rec-time').textContent,this.flight,Math.round(this.height*10),cursor?.map(n=>Math.round(n/5))]);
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
   label('Oynatma başlayınca panel kapanır   ·   Açmak için + EEG',512,720,23,'#b6d6dd');
  }
  for(const [id,x,y,w,h,s] of items){
   if(id==='seek')continue;
   const over=cursor&&cursor[0]>=x&&cursor[0]<=x+w&&cursor[1]>=y&&cursor[1]<=y+h;
   box(x,y,w,h,over?'#238679':id==='exit'?'#a93749':id==='play'?'#186962':'#203c50');
   label(s,x+w/2,y+h/2,id==='exit'?54:id==='axon'?18:26);
  }
  if((this.mode==='fly'||this.mode==='walk')&&this.height>0&&!this.menu){
   box(428,40,320,58,'#132c40');label((this.flight?'Uçuş':this.down?'İniş':'Sabit')+'  ·  '+this.height.toFixed(1)+' m',588,69);
  }
  if(this.landHint>0&&this.height>0&&!this.quitTime){
   box(175,178,674,70,'#132c40');label('Walk için önce yumrukla yere in',512,213);
  }
  if(this.quitTime>0){
   box(180,200,664,100,'#892a49');
   label('Program kapanıyor  ·  '+Math.max(0,2-this.quitTime).toFixed(1)+' sn',512,232);
   label('İptal etmek için işareti bırak',512,271,23);
  }
  if(cursor){c.beginPath();c.arc(...cursor,12,0,Math.PI*2);c.fillStyle='#ffd894';c.fill();}
  this.map.needsUpdate=true;
 }
 dispose(){this.drawing.dispose();this.root.traverse(m=>{if(m.isMesh){m.geometry.dispose();m.material.dispose();}});this.map.dispose();}
}
