import {createSignalEffects} from './signal-effects.js?v=dusk2';
const channels = [
  ['Attention', '#f4c67e', 'Güneş yüksekliği'],
  ['Meditation', '#f4a9c9', 'Lilyum açıklığı'],
  ['Calm', '#9ddbc1', 'Yol sisinin dağılması'],
  ['Arousal', '#ffa27b', 'Duvar yüksekliği']
];

export async function connectRecording(root, setDaylight, setDrive) {
  const response = await fetch(new URL('../assets/scent-session.json', import.meta.url));
  if (!response.ok) throw new Error('Koku kaydı yüklenemedi.');
  const rows = await response.json();
  const get = id => document.getElementById(id);
  const panel = get('recording'), seek = get('rec-seek'), chart = get('rec-chart');
  const draw=createSignalEffects(root);
  // Calibrate visual response against valid readings from the Esas scent interval.
  const reference=rows.filter(r=>r[1] && r[0]>=60 && r[0]<90);
  const limits=channels.map((_,i)=>{
    const values=reference.map(r=>r[i+2]);
    return [Math.min(...values), Math.max(...values)];
  });
  const signals=rows.map(row=>row[1] ? limits.map(([lo,hi],i)=>Math.max(0,Math.min(1,(row[i+2]-lo)/Math.max(1,hi-lo)))) : null);
  // Smooth only the fog response in recording time. The chart shows the original readings.
  let calm=null;
  for(const sample of signals){
    if(!sample){calm=null;continue;}
    calm=calm===null ? sample[2] : calm+.30*(sample[2]-calm);
    sample[2]=calm;
  }
  let state=null, visual=null, playhead=0;
  const mixed=[0,0,0,0];
  const labels = channels.map(([name,color,effect]) => {
    const label = document.createElement('span');
    label.style.color = color;
    label.title = name + ' · ' + effect;
    get('rec-values').append(label);
    return label;
  });
  let start, end, second, running=false, active=false, origin=0, held=null;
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
      'Attention → gündüz / akşam · Meditation → sap ve yapraklar · Calm → yol sisinin dağılması · Arousal → duvarlar';
    state=held ? signals[k] : null;
  }
  function pose(t){
    playhead=t;
    visual=state;
    const next=second<end && rows[second][1] && signals[second+1];
    if(state && next){
      const fraction=t-second;
      const blend=fraction*fraction*(3-2*fraction);
      for(let i=0;i<4;i++)mixed[i]=state[i]+(next[i]-state[i])*blend;
      visual=mixed;
    }
    setDrive(visual ? 2*visual[3]-1 : 0);
    setDaylight(visual?.[0]);
    draw(visual);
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
    else{running=true;if(!active||second>=end)jump(second>=end?start:second);else origin=performance.now()-1000*playhead;}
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
