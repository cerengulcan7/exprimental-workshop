import * as THREE from 'three';

export function createViews() {
  const nav = document.querySelector('#model-views');
  const section = document.querySelector('#section-depth');
  const zoom=document.querySelector('#axon-zoom');
  const recording = document.querySelector('#recording');
  const camera = new THREE.OrthographicCamera();
  const bounds = new THREE.Box3();
  const center = new THREE.Vector3();
  const corner = new THREE.Vector3();
  const directions = {
    axon: new THREE.Vector3(1, 1, 1).normalize(),
    plan: new THREE.Vector3(0, 1, 0),
    section: new THREE.Vector3(0, 0, 1)
  };
  let mode = 'walk';
  function fit() {
    if (mode === 'walk' || bounds.isEmpty()) return;
    const width = window.innerWidth, height = window.innerHeight;
    const top = Math.min(height * .44, nav.getBoundingClientRect().bottom + 10);
    const bottom = recording.hidden ? height - 12 : Math.max(top + 20, recording.getBoundingClientRect().top - 10);
    const distance = bounds.min.distanceTo(bounds.max) * 1.3;
    camera.position.copy(center).addScaledVector(directions[mode], distance);
    camera.up.set(0, mode === 'plan' ? 0 : 1, mode === 'plan' ? -1 : 0);
    camera.lookAt(center);
    camera.updateMatrixWorld();
    let halfX = 0, halfY = 0;
    for (const x of [bounds.min.x, bounds.max.x])
      for (const y of [bounds.min.y, bounds.max.y])
        for (const z of [bounds.min.z, bounds.max.z]) {
          corner.set(x,y,z).applyMatrix4(camera.matrixWorldInverse);
          halfX = Math.max(halfX, Math.abs(corner.x));
          halfY = Math.max(halfY, Math.abs(corner.y));
        }
    const units = 1.1 / (mode==='axon' ? zoom.valueAsNumber/100 : 1) * Math.max(2*halfX / width, 2*halfY / (bottom-top));
    const middle = (top + bottom) / 2;
    camera.left = -width * units / 2;
    camera.right = -camera.left;
    camera.top = middle * units;
    camera.bottom = (middle-height) * units;
    const cutZ = THREE.MathUtils.lerp(bounds.min.z, bounds.max.z, section.valueAsNumber/100);
    camera.near = mode === 'section' ? camera.position.z-cutZ : .01;
    camera.far = distance * 2.5;
    camera.updateProjectionMatrix();
  }
  function select(next) {
    mode = next;
    document.body.classList.toggle('drawing-view', mode !== 'walk');
    zoom.parentElement.hidden=mode!=='axon';
    section.parentElement.hidden = mode !== 'section';
    nav.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===mode)));
    fit();
  }
  nav.addEventListener('click',event=>{
    const button=event.target.closest('button[data-view]');
    if(button)select(button.dataset.view);
  });
  zoom.addEventListener('input',fit);
  section.addEventListener('input',fit);
  const observer = new ResizeObserver(fit);
  observer.observe(nav);
  observer.observe(recording);
  window.addEventListener('resize',fit);
  return {
    attach(root) {
      bounds.setFromObject(root);
      if(bounds.isEmpty())return;
      bounds.max.y += Math.max(1,(bounds.max.y-bounds.min.y)*.35);
      bounds.getCenter(center);
      nav.hidden=false;
      select('walk');
    },
    walk:()=>select('walk'),
    get active(){return mode!=='walk';},
    render(renderer,scene,walkCamera) {
      if(mode==='walk'){renderer.render(scene,walkCamera);return;}
      const density=scene.fog.density;
      scene.fog.density=density*.1;
      try {renderer.render(scene,camera);} finally {scene.fog.density=density;}
    }
  };
}
