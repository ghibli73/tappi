// ambiente-effetti.js — Effetti finali dell'immagine (stesso agente dell'ambiente):
// antialiasing FXAA, bagliore (bloom) sulle cose molto luminose come il tabellone, leggera vignettatura.
// I moduli di three/addons si caricano solo quando servono: finché non sono pronti si disegna senza effetti.
// In qualità 'bassa' gli effetti sono spenti (si disegna direttamente con il renderer); in 'alta' SMAA al posto di FXAA
// e bagliore a risoluzione più alta.

import * as THREE from 'three';

export function creaEffetti(renderer, scene, camera, { qualita = 'media' } = {}) {
  let composer = null, fxaa = null, bloom = null, smaa = null;
  const alta = qualita === 'alta';
  let attivo = qualita !== 'bassa';
  const dim = new THREE.Vector2();
  let ultimaL = 0, ultimaA = 0, ultimoPR = 0;

  if (attivo) {
    Promise.all([
      import('three/addons/postprocessing/EffectComposer.js'),
      import('three/addons/postprocessing/RenderPass.js'),
      import('three/addons/postprocessing/UnrealBloomPass.js'),
      import('three/addons/postprocessing/OutputPass.js'),
      import('three/addons/postprocessing/ShaderPass.js'),
      import('three/addons/shaders/FXAAShader.js'),
      import('three/addons/shaders/VignetteShader.js'),
      alta ? import('three/addons/postprocessing/SMAAPass.js') : Promise.resolve({}),
    ]).then(([{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }, { ShaderPass }, { FXAAShader }, { VignetteShader }, { SMAAPass }]) => {
      const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
      const c = new EffectComposer(renderer, rt);
      c.addPass(new RenderPass(scene, camera));
      // bloom a mezza risoluzione, soglia alta: si accendono solo tabellone e riflessi forti
      bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.45, 0.5, 1.0);
      c.addPass(bloom);
      const vignetta = new ShaderPass(VignetteShader);
      vignetta.uniforms.offset.value = 1.0;
      vignetta.uniforms.darkness.value = 0.9;
      c.addPass(vignetta);
      c.addPass(new OutputPass());
      if (alta && SMAAPass) { smaa = new SMAAPass(); c.addPass(smaa); }
      else { fxaa = new ShaderPass(FXAAShader); c.addPass(fxaa); }
      composer = c;
      ultimaL = 0; // forza il ridimensionamento
    }).catch((e) => { console.warn('ambiente: effetti non disponibili', e); attivo = false; });
  }

  function adegua() {
    renderer.getSize(dim);
    const pr = renderer.getPixelRatio();
    if (dim.x === ultimaL && dim.y === ultimaA && pr === ultimoPR) return;
    ultimaL = dim.x; ultimaA = dim.y; ultimoPR = pr;
    composer.setPixelRatio(pr);
    composer.setSize(dim.x, dim.y);
    const kb = alta ? 0.75 : 0.5;
    bloom.resolution.set(dim.x * pr * kb, dim.y * pr * kb);
    fxaa?.material.uniforms.resolution.value.set(1 / (dim.x * pr), 1 / (dim.y * pr));
    smaa?.setSize(dim.x * pr, dim.y * pr);
  }

  return {
    get attivi() { return !!(attivo && composer); },
    /** Accende o spegne gli effetti (es. se il telefono scatta). */
    imposta(acceso) { attivo = acceso && qualita !== 'bassa'; },
    render() {
      if (attivo && composer) { adegua(); composer.render(); }
      else renderer.render(scene, camera);
    },
    distruggi() { composer?.dispose?.(); },
  };
}
