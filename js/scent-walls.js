const initial = [57, 95, 90, 26];

export function prepareWalls(root, buffer) {
  const view = new DataView(buffer);
  const length = view.getUint32(0, true);
  const groups = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length)));
  const meshes = new Map();
  root.traverse(node => { if (node.isMesh) meshes.set(node.material.name, node); });
  const changes = initial.map(() => new Map());
  let offset = 4 + length;
  for (const [name, count, entries] of groups) {
    const geometry = meshes.get(name)?.geometry;
    const positions = geometry?.attributes.position;
    if (positions?.count !== count) throw new Error('Scent map does not match the model.');
    for (let i = 0; i < entries; i++, offset += 7) {
      const vertex = view.getUint32(offset, true);
      const scent = view.getUint8(offset + 4);
      const metresPerUnit = view.getUint16(offset + 5, true) / 100000;
      if (vertex >= count || scent >= initial.length) throw new Error('Invalid scent map.');
      if (!changes[scent].has(geometry)) changes[scent].set(geometry, []);
      changes[scent].get(geometry).push([vertex, positions.getY(vertex), metresPerUnit]);
    }
  }
  if (offset !== buffer.byteLength) throw new Error('Incomplete scent map.');
  return (scent, value) => {
    const delta = Math.max(0, Math.min(150, value)) - initial[scent];
    for (const [geometry, vertices] of changes[scent]) {
      const positions = geometry.attributes.position;
      for (const [vertex, height, rate] of vertices) positions.setY(vertex, height + delta * rate);
      positions.needsUpdate = true;
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
      geometry.computeBoundingBox();
    }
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
    const target = Math.round(base * (1 + drive * .5));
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