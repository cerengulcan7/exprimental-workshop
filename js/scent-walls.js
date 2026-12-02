import {BufferAttribute} from 'three';
const initial = [57, 95, 90, 26];

export function prepareWalls(root, buffer) {
  const view = new DataView(buffer);
  const length = view.getUint32(0, true);
  const groups = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length)));
  const meshes = new Map();
  root.traverse(node => { if (node.isMesh) meshes.set(node.material.name, node); });
  const animated = [];
  let offset = 4 + length;
  for (const [name, count, entries] of groups) {
    const mesh=meshes.get(name);
    const geometry=mesh?.geometry;
    const positions = geometry?.attributes.position;
    if (positions?.count !== count) throw new Error('Scent map does not match the model.');
    const targets=initial.map(()=>new Float32Array(count*3));
    for (let i = 0; i < entries; i++, offset += 7) {
      const vertex = view.getUint32(offset, true);
      const scent = view.getUint8(offset + 4);
      const metresPerUnit = view.getUint16(offset + 5, true) / 100000;
      if (vertex >= count || scent >= initial.length) throw new Error('Invalid scent map.');
      targets[scent][vertex*3+1]=metresPerUnit*100;
    }
    geometry.morphTargetsRelative=true;
    geometry.morphAttributes.position=targets.map(data=>new BufferAttribute(data,3));
    mesh.updateMorphTargets();
    mesh.frustumCulled=false;
    animated.push(mesh);
  }
  if (offset !== buffer.byteLength) throw new Error('Incomplete scent map.');
  return (scent, value) => {
    const delta = Math.max(0, Math.min(220, value)) - initial[scent];
    for(const mesh of animated) mesh.morphTargetInfluences[scent]=delta/100;
  };
}

export async function connectScentPanel(root) {
  const response = await fetch(new URL('../assets/wall-response.bin', import.meta.url));
  if (!response.ok) throw new Error('Wall controls could not load.');
  const apply = prepareWalls(root, await response.arrayBuffer());
  const panel = document.getElementById('scent-panel');
  const inputs = [...panel.querySelectorAll('input')];
  let drive = 0;
  const last = initial.slice();
  function update(scent) {
    const base = inputs[scent].valueAsNumber;
    const target = base * (1 + drive * (drive > 0 ? 1.20 : .50));
    if (target !== last[scent]) { apply(scent,target); last[scent]=target; }
  }
  inputs.forEach((input, scent) => {
    const output = document.getElementById(input.id + '-value');
    input.value = initial[scent];
    output.value = input.value;
    let frame = 0;
    input.addEventListener('input', () => {
      output.value = input.value;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => update(scent));
    });
  });
  panel.hidden = false;
  return value => { drive=value; inputs.forEach((_,scent)=>update(scent)); };
}