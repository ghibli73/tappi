// ambiente-intro.js — Pezzi 3D dell'intro (stesso agente dell'ambiente): il tappo-logo gigante (tappo corona rosso
// con la T del nuovo logo), la scia di scintille e i fuochi d'artificio. Il volo lo comanda ambiente.js (amb.intro).

import * as THREE from 'three';

const ROSSO = '#d0141e';

function texturaFaccia() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(200, 180, 20, 256, 256, 260);
  gr.addColorStop(0, '#ff6a5a'); gr.addColorStop(0.55, '#e0201e'); gr.addColorStop(1, '#a50d14');
  g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
  // anello in rilievo vicino al bordo
  g.strokeStyle = 'rgba(90,0,0,0.55)'; g.lineWidth = 14; g.beginPath(); g.arc(256, 256, 236, 0, Math.PI * 2); g.stroke();
  // la T color panna con ombra
  const T = (dx, dy, col) => {
    g.fillStyle = col;
    const r = 18;
    const rr = (x, y, w, h) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); g.fill(); };
    rr(120 + dx, 118 + dy, 272, 92); rr(208 + dx, 150 + dy, 96, 250);
  };
  T(8, 12, 'rgba(70,0,0,0.45)');
  T(0, 0, '#f6ecdc');
  // riflesso in alto
  g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 16; g.lineCap = 'round';
  g.beginPath(); g.arc(256, 256, 200, Math.PI * 1.15, Math.PI * 1.55); g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.center.set(0.5, 0.5); t.rotation = Math.PI; // con le due rotazioni del disco la T resta dritta
  return t;
}

/**
 * Tappo-logo 3D: faccia verso -z (verso la zona di lancio). Origine al centro della faccia.
 * @returns {{ gruppo: THREE.Group, interno: THREE.Group, raggio: number, dispose(): void }}
 */
export function creaLogo3D(raggio = 1) {
  const R = raggio;
  const gruppo = new THREE.Group();
  gruppo.name = 'logo-tappo';
  const interno = new THREE.Group(); // ruota per le piroette; il tappo ha la faccia verso +y qui dentro
  interno.rotation.x = -Math.PI / 2;
  gruppo.add(interno);
  const mat = new THREE.MeshStandardMaterial({ color: ROSSO, metalness: 0.55, roughness: 0.28, envMapIntensity: 1.2 });
  const matDentro = new THREE.MeshStandardMaterial({ color: '#d9c9a8', roughness: 0.8, side: THREE.BackSide });
  const tex = texturaFaccia();
  const faccia = new THREE.Mesh(new THREE.CircleGeometry(R, 64).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: tex, metalness: 0.35, roughness: 0.3 }));
  faccia.position.y = 0.001;
  interno.add(faccia);
  const bordo = new THREE.Mesh(new THREE.TorusGeometry(R, R * 0.07, 10, 64).rotateX(Math.PI / 2), mat);
  bordo.position.y = -R * 0.03;
  interno.add(bordo);
  // gonna a 21 pieghe
  const H = R * 0.32;
  const gonna = new THREE.CylinderGeometry(R * 1.06, R * 1.2, H, 21 * 6, 2, true);
  const p = gonna.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x);
    const k = 1 + 0.06 * Math.cos(a * 21) * (0.5 - p.getY(i) / H + 0.5);
    p.setX(i, x * k); p.setZ(i, z * k);
  }
  gonna.computeVertexNormals();
  const mG = new THREE.Mesh(gonna, mat);
  mG.position.y = -H / 2 - R * 0.05;
  interno.add(mG);
  const mD = new THREE.Mesh(gonna, matDentro);
  mD.position.copy(mG.position);
  interno.add(mD);
  gruppo.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  return {
    gruppo, interno, raggio: R,
    dispose() { gruppo.traverse((o) => { o.geometry?.dispose(); }); mat.dispose(); matDentro.dispose(); faccia.material.dispose(); tex.dispose(); },
  };
}

function puntoTondo() {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

/**
 * Particelle luminose (scia e fuochi) in un solo Points: emetti(posizione, velocità, colore, vita) e aggiorna(dt).
 */
export function creaParticelle(radice, { max = 1200, dimensione = 0.25, gravita = 1.2, attrito = 1.4 } = {}) {
  const pos = new Float32Array(max * 3), col = new Float32Array(max * 3);
  const vel = new Float32Array(max * 3), base = new Float32Array(max * 3), vita = new Float32Array(max), eta = new Float32Array(max);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.PointsMaterial({ size: dimensione, map: puntoTondo(), vertexColors: true, transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false });
  const punti = new THREE.Points(geo, mat);
  punti.frustumCulled = false;
  radice.add(punti);
  let i0 = 0, vive = 0;
  const c = new THREE.Color();
  return {
    punti,
    emetti(p, v, colore, durata = 1) {
      const i = i0; i0 = (i0 + 1) % max;
      pos.set([p.x, p.y, p.z], i * 3); vel.set([v.x, v.y, v.z], i * 3);
      c.set(colore); base.set([c.r * 2, c.g * 2, c.b * 2], i * 3);
      vita[i] = durata; eta[i] = 0; vive = max;
    },
    /** Esplosione sferica di n scintille. */
    scoppio(centro, { n = 90, velocita = 4, colori = ['#ffe14a', '#ff3b2f'], durata = 1.6 } = {}) {
      const v = new THREE.Vector3();
      for (let k = 0; k < n; k++) {
        const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u), s = velocita * (0.8 + Math.random() * 0.35);
        v.set(Math.cos(a) * r * s, u * s, Math.sin(a) * r * s);
        this.emetti(centro, v, colori[k % colori.length], durata * (0.8 + Math.random() * 0.4));
      }
    },
    aggiorna(dt) {
      if (!vive) return;
      const sm = Math.exp(-attrito * dt);
      for (let i = 0; i < max; i++) {
        const o = i * 3;
        if (eta[i] >= vita[i]) { col[o] = col[o + 1] = col[o + 2] = 0; continue; }
        eta[i] += dt;
        vel[o] *= sm; vel[o + 1] = vel[o + 1] * sm - gravita * dt; vel[o + 2] *= sm;
        pos[o] += vel[o] * dt; pos[o + 1] += vel[o + 1] * dt; pos[o + 2] += vel[o + 2] * dt;
        const k = Math.max(0, 1 - eta[i] / vita[i]) * (0.8 + 0.2 * Math.sin(eta[i] * 40 + i));
        col[o] = base[o] * k; col[o + 1] = base[o + 1] * k; col[o + 2] = base[o + 2] * k;
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
    },
    distruggi() { radice.remove(punti); geo.dispose(); mat.map.dispose(); mat.dispose(); },
  };
}
