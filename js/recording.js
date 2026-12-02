const channels = [
  ['Attention', '#f4c67e', 'Yol ışığı'],
  ['Meditation', '#f4a9c9', 'Lilyum açıklığı'],
  ['Calm', '#9ddbc1', 'Görüş derinliği'],
  ['Arousal', '#ffa27b', 'Duvar yüksekliği']
];

export async function connectRecording(root, scene, setDrive) {
  const response = await fetch(new URL('../assets/scent-session.json', import.meta.url));
  if (!response.ok) throw new Error('Koku kaydı yüklenemedi.');
  const rows = await response.json();
  const get = id => document.getElementById(id);
  const panel = get('recording'), seek = get('rec-seek'), chart = get('rec-chart');
  const petals = [];
  let path;
  root.traverse(mesh => {
    const name = mesh.material?.name ?? '';
    if (name.startsWith('Esas - Lily')) petals.push({mesh, scale:mesh.scale.clone()});
    if (name === '02 - Pale mineral paths') path = mesh.material;
  });
  const fog = scene.fog, density = fog.density;
  const emission = path?.emissive.clone(), intensity = path?.emissiveIntensity;
  const labels = channels.map(([name,color,effect]) => {
    const label = document.createElement('span');
    label.style.color = color;
    label.title = name + ' · ' + effect;
    get('rec-values').append(label);
    return label;
  });
  let start, end, second, running=false, active=false, origin=0, held=null;
  let opening=1;
  const x = t => 600*(t-start)/(end-start);
  function graph() {
    const paths = channels.map(([,color],i) => {
      let d='', pen=false;
      for (const row of rows.slice(start,end+1)) {
        if (!row[1]) { pen=false; continue; }
        d += (pen?'L':'M')+x(row[0]).toFixed(2)+' '+(51-row[i+2]*.5).toFixed(2)+' ';
        pen=true;
      }
      return '<path d="'+d+'" fill="none" stroke="'+color+'" stroke-width="1.4" vector-effect="non-scaling-stroke"/>';
    });
    chart.innerHTML=paths.join('')+'<line id="rec-cursor" y1="0" y2="52" stroke="white" opacity=".75"/>';
  }
  function show(t) {
    second=t; seek.value=t;
    const row=rows[t];
    // Seeking across a gap uses the same last good reading as sequential playback.
    let k=t;
    while (k>=start && !rows[k][1]) k--;
    held=active && k>=start ? rows[k] : null;
    const cursor=get('rec-cursor');
    cursor.setAttribute('x1',x(t)); cursor.setAttribute('x2',x(t));
    get('rec-time').textContent=t+' sn';
    seek.setAttribute('aria-valuetext',t+' saniye');
    labels.forEach((label,i)=>{label.textContent=channels[i][0]+' '+(row[1]?row[i+2].toFixed(1):'—');});
    get('rec-note').textContent=!row[1]?'Sinyal boşluğu · son geçerli sahne korunuyor.':
      'Attention → yol ışığı · Meditation → lilyum · Calm → görüş · Arousal → duvarlar';
    const [a,m,c,r]=held ? held.slice(2).map(v=>v/100) : [0,0,0,0];
    setDrive(held ? Math.max(-1,Math.min(1,(r-.5)*4)) : 0);
    opening=held ? .72+.65*m : 1;
    fog.density=held ? density*(2.3-2*c) : density;
    if(path){
      if(held){path.emissive.setHex(0xf5c481);path.emissiveIntensity=a*a*1.6;}
      else {path.emissive.copy(emission);path.emissiveIntensity=intensity;}
    }
  }
  function pose(t) {
    const breath=held ? .028*Math.sin(t*.9) : 0;
    for(const {mesh,scale} of petals){
      mesh.scale.set(scale.x*(opening+breath),scale.y*(2-opening-breath),scale.z*(opening+breath));
    }
  }
  function playLabel(){get('rec-play').textContent=running?'Duraklat':active&&second<end?'Devam et':'Kaydı oynat';}
  function reset(){
    running=false;active=false;
    start=get('rec-range').value==='ours'?60:0;
    end=start===60?89:rows.length-1;
    seek.min=start;seek.max=end;graph();show(start);pose(start);playLabel();
  }
  function jump(t){
    active=true;show(Math.max(start,Math.min(end,t)));pose(second);
    origin=performance.now()-1000*second;playLabel();
  }
  get('rec-range').onchange=reset;
  get('rec-reset').onclick=reset;
  get('rec-play').onclick=()=>{
    if(running)running=false;
    else{running=true;jump(second>=end?start:second);}
    playLabel();
  };
  seek.oninput=()=>jump(Number(seek.value));
  chart.onclick=event=>{
    const rect=chart.getBoundingClientRect();
    jump(Math.round(start+(event.clientX-rect.left)/rect.width*(end-start)));
  };
  reset();panel.hidden=false;
  return ()=>{
    if(!running)return;
    const t=Math.min(end,(performance.now()-origin)/1000);
    if(Math.floor(t)!==second)show(Math.floor(t));
    pose(t);
    if(t>=end){running=false;playLabel();}
  };
}
