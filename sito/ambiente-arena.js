// ambiente-arena.js — Arena attorno alla pista: cielo, spiaggia, spalti con pubblico animato,
// tabellone luminoso in fondo. Usato da ambiente.js (stesso agente). Interfaccia in docs/ambiente.md.
// Pensato per girare fluido su un telefono Android: pubblico con InstancedMesh (2 draw call),
// tabellone ridisegnato solo quando cambia, nessuna ombra fuori dalla pista.

import * as THREE from 'three';
import { creaTabellone, immagine } from './ambiente-tabellone.js';
import { TEMI } from './ambiente-temi.js';

let disegnaBandiera = null;
import('./tappi-bandiere.js').then((m) => { disegnaBandiera = m.disegnaBandiera; }).catch(() => {});

export function rumore(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// ---------------------------------------------------------------------------
// Cielo a gradiente (sfera interna), riusato anche per la mappa d'ambiente
// ---------------------------------------------------------------------------
export function creaCielo(raggio = 60, colori = {}) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      alto: { value: new THREE.Color(colori.alto ?? '#1565c0') },
      orizzonte: { value: new THREE.Color(colori.orizzonte ?? '#bfe0f5') },
      basso: { value: new THREE.Color(colori.basso ?? '#f2e2bd') },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 alto; uniform vec3 orizzonte; uniform vec3 basso; varying vec3 vDir;
      void main(){ float h = vDir.y;
        vec3 c = h > 0.0 ? mix(orizzonte, alto, pow(clamp(h,0.0,1.0), 0.55)) : mix(orizzonte, basso, clamp(-h*4.0,0.0,1.0));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(raggio, 32, 16), mat);
  m.name = 'cielo';
  m.frustumCulled = false;
  return m;
}

export function textureSabbia() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#e9d3a2';
  g.fillRect(0, 0, 256, 256);
  const r = rumore(3);
  for (let i = 0; i < 5000; i++) {
    const v = r();
    g.fillStyle = v < 0.5 ? `rgba(150,115,60,${0.08 + r() * 0.15})` : `rgba(255,250,235,${0.1 + r() * 0.2})`;
    g.fillRect(r() * 256, r() * 256, 1 + r() * 1.5, 1 + r() * 1.5);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(30, 30);
  return t;
}

// ---------------------------------------------------------------------------
// Spalti e pubblico
// ---------------------------------------------------------------------------
function textureStriscione(st = {}) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 96;
  const g = c.getContext('2d');
  g.fillStyle = st.fondo ?? '#0e5a8a'; g.fillRect(0, 0, 1024, 96);
  g.fillStyle = st.bordo ?? '#fcbf49'; g.fillRect(0, 0, 1024, 8); g.fillRect(0, 88, 1024, 8);
  g.font = 'bold 54px "Lilita One", Nunito, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = st.colore ?? '#ffffff';
  g.fillText(st.testo ?? '★ TAPPI ★ CAMPIONATO DEL MONDO ★ TAPPI ★', 512, 50, 1000);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const MAGLIE = ['#d62828', '#f77f00', '#fcbf49', '#2a9d8f', '#1d70b8', '#ffffff', '#6a4c93', '#e76f51', '#0e5a8a', '#8ac926', '#222222', '#ff5d8f'];
const PELLI = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac', '#a8714a'];

function creaSpalti(radice, { yPavimento, zDa, zA, xInizio, file, riempimento, seme = 5, aspetto = {}, passoPosa = 0 }) {
  const maglie = aspetto.maglie ?? MAGLIE, quotaCappello = aspetto.cappelli ?? 0.5;
  const gruppo = new THREE.Group();
  gruppo.name = 'spalti';
  radice.add(gruppo);
  const passoX = 0.7, alzata = 0.42;
  const lung = zA - zDa, zMid = (zDa + zA) / 2;
  const matGradone = new THREE.MeshStandardMaterial({ color: aspetto.gradone ?? '#e7e2d6', roughness: 0.9 });
  const matSedute = (aspetto.sedute ?? ['#1d70b8', '#f4f4f4']).map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 }));
  const geoSeduta = new THREE.BoxGeometry(passoX * 0.55, 0.06, lung);
  const posti = [];
  const r = rumore(seme);
  for (const s of [-1, 1]) {
    for (let i = 0; i < file; i++) {
      const h = alzata * (i + 1);
      const x = s * (xInizio + passoX * i + passoX / 2);
      const gradone = new THREE.Mesh(new THREE.BoxGeometry(passoX, h, lung), matGradone);
      gradone.position.set(x, yPavimento + h / 2, zMid);
      gruppo.add(gradone);
      const seduta = new THREE.Mesh(geoSeduta, matSedute[i % 2]);
      seduta.position.set(x + s * passoX * 0.15, yPavimento + h + 0.03, zMid);
      gruppo.add(seduta);
      for (let z = zDa + 0.35; z < zA - 0.2; z += 0.55) {
        if (r() > riempimento) continue;
        posti.push({ x: x - s * 0.05 + (r() - 0.5) * 0.08, y: yPavimento + h + 0.06, z: z + (r() - 0.5) * 0.12,
          lato: s, fase: r() * 6.28, freq: 1.5 + r() * 1.5, scala: 0.85 + r() * 0.3 });
      }
    }
    // parapetto in basso, lato pista
    const parapetto = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.9, lung), matSedute[0]);
    parapetto.position.set(s * (xInizio - 0.06), yPavimento + 0.45, zMid);
    gruppo.add(parapetto);
    // striscione sul parapetto, rivolto verso la pista
    const str = new THREE.Mesh(new THREE.PlaneGeometry(lung * 0.9, 0.5), new THREE.MeshLambertMaterial({ map: textureStriscione(aspetto.striscione) }));
    str.position.set(s * (xInizio - 0.105), yPavimento + 0.5, zMid);
    str.rotation.y = s > 0 ? -Math.PI / 2 : Math.PI / 2;
    gruppo.add(str);
    // bandierine colorate appese sopra le tribune
    const nB = Math.floor(lung / 0.45);
    const bandierine = new THREE.InstancedMesh(new THREE.ConeGeometry(0.09, 0.22, 3).rotateX(Math.PI), new THREE.MeshLambertMaterial(), nB);
    const mm = new THREE.Matrix4(), cc = new THREE.Color();
    for (let i = 0; i < nB; i++) {
      mm.makeTranslation(s * (xInizio + passoX * file + 0.2), yPavimento + alzata * file + 1.75, zDa + 0.3 + i * 0.45);
      bandierine.setMatrixAt(i, mm);
      bandierine.setColorAt(i, cc.set(maglie[i % maglie.length]));
    }
    gruppo.add(bandierine);
    const filo = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, lung), new THREE.MeshLambertMaterial({ color: '#555' }));
    filo.position.set(s * (xInizio + passoX * file + 0.2), yPavimento + alzata * file + 1.86, zMid);
    gruppo.add(filo);
    for (const zp of [zDa + 0.1, zA - 0.1]) {
      const pp = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.9, 6), new THREE.MeshLambertMaterial({ color: '#ddd' }));
      pp.position.set(s * (xInizio + passoX * file + 0.2), yPavimento + alzata * file + 0.95, zp);
      gruppo.add(pp);
    }
  }

  // pubblico: corpo + testa + braccia alzate, ciascuno un InstancedMesh
  const n = posti.length;
  const geoCorpo = new THREE.CapsuleGeometry(0.16, 0.34, 3, 8).translate(0, 0.33, 0);
  const geoTesta = new THREE.SphereGeometry(0.11, 10, 8).translate(0, 0.72, 0);
  // un braccio: parte dalla spalla (origine) e sale lungo +Y
  const geoBraccia = new THREE.CapsuleGeometry(0.035, 0.26, 2, 6).translate(0, 0.165, 0);
  const matPersona = new THREE.MeshLambertMaterial();
  const corpi = new THREE.InstancedMesh(geoCorpo, matPersona, n);
  const teste = new THREE.InstancedMesh(geoTesta, matPersona.clone(), n);
  const braccia = new THREE.InstancedMesh(geoBraccia, matPersona.clone(), n * 2);
  const col = new THREE.Color();
  posti.forEach((p, i) => {
    corpi.setColorAt(i, col.set(maglie[Math.floor(r() * maglie.length)]));
    teste.setColorAt(i, col.set(PELLI[Math.floor(r() * PELLI.length)]));
    teste.getColorAt(i, col);
    braccia.setColorAt(2 * i, col);
    braccia.setColorAt(2 * i + 1, col);
  });
  // cappellini per circa metà del pubblico
  const geoCappello = new THREE.CylinderGeometry(0.07, 0.115, 0.07, 10).translate(0, 0.82, 0);
  const cappelli = new THREE.InstancedMesh(geoCappello, matPersona.clone(), n);
  const conCappello = posti.map(() => r() < quotaCappello);
  posti.forEach((p, i) => cappelli.setColorAt(i, col.set(maglie[Math.floor(r() * maglie.length)])));
  for (const im of [corpi, teste, braccia, cappelli]) {
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.frustumCulled = false;
    gruppo.add(im);
  }

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  const nascosto = new THREE.Matrix4().makeScale(0, 0, 0);
  // braccia alzate a V, attaccate alle spalle (coordinate locali della persona)
  const spalle = [-1, 1].map((k) => new THREE.Matrix4().compose(
    new THREE.Vector3(k * 0.15, 0.55, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -k * 0.45)), new THREE.Vector3(1, 1, 1)));
  const mb = new THREE.Matrix4();
  let t = 0, eccitazione = 0, applauso = 0, attesa = 0;
  // ola (onda che fa il giro degli spalti), silenzio prima del tiro, bandiere dei due stati
  let tOla = -99, quiete = 0, quieteObiettivo = 0;
  const zMin = zDa, lungo = zA - zDa;
  const giro = (p) => (p.lato < 0 ? (p.z - zMin) / lungo : 1 + (zA - p.z) / lungo); // 0..2 attorno alla pista
  const portaBandiera = posti.map((_, i) => i % 5 === 2);
  const asta = new THREE.Matrix4().makeTranslation(0.17, 1.02, 0);
  let bandiereIM = [];
  function posa() {
    const fOla = (t - tOla) * 0.55; // giri al secondo
    for (let i = 0; i < n; i++) {
      const p = posti[i];
      const calma = 1 - quiete;
      let salto = eccitazione * calma * Math.max(0, Math.sin(t * p.freq * 3.2 + p.fase)) * 0.22;
      let ola = 0;
      if (fOla >= 0 && fOla < 2.4) { const d = fOla - giro(p); ola = Math.exp(-d * d * 60); salto += ola * 0.3; }
      const dondolo = Math.sin(t * p.freq + p.fase) * 0.04 * calma;
      e.set(0, p.lato > 0 ? -Math.PI / 2 : Math.PI / 2, dondolo);
      q.setFromEuler(e);
      v.set(p.x, p.y + salto, p.z);
      sc.setScalar(p.scala);
      m.compose(v, q, sc);
      corpi.setMatrixAt(i, m);
      teste.setMatrixAt(i, m);
      cappelli.setMatrixAt(i, conCappello[i] ? m : nascosto);
      // braccia: alzate (sopra la testa) quando esultano, applaudono o passa l'ola; giù nel silenzio
      const su = ((eccitazione > 0.15 || applauso > 0.15) && quiete < 0.5) || ola > 0.3;
      if (su) {
        for (let k = 0; k < 2; k++) braccia.setMatrixAt(2 * i + k, mb.multiplyMatrices(m, spalle[k]));
      } else {
        braccia.setMatrixAt(2 * i, nascosto);
        braccia.setMatrixAt(2 * i + 1, nascosto);
      }
    }
    // bandiere sventolate da un tifoso su cinque
    if (bandiereIM.length) {
      const cont = bandiereIM.map(() => 0);
      for (let i = 0; i < n; i++) {
        if (!portaBandiera[i]) continue;
        const k = i % bandiereIM.length, im = bandiereIM[k];
        const p = posti[i];
        const ag = Math.sin(t * 3 + p.fase) * 0.5 * (1 - quiete * 0.8);
        e.set(0, p.lato > 0 ? -Math.PI / 2 : Math.PI / 2, ag);
        q.setFromEuler(e); v.set(p.x, p.y, p.z); sc.setScalar(p.scala);
        m.compose(v, q, sc);
        im.setMatrixAt(cont[k]++, mb.multiplyMatrices(m, asta));
      }
      bandiereIM.forEach((im, k) => { im.count = cont[k]; im.instanceMatrix.needsUpdate = true; });
    }
    corpi.instanceMatrix.needsUpdate = true;
    teste.instanceMatrix.needsUpdate = true;
    braccia.instanceMatrix.needsUpdate = true;
    cappelli.instanceMatrix.needsUpdate = true;
  }
  const geoBand = new THREE.PlaneGeometry(0.34, 0.23).translate(0.17, 0.08, 0);
  function impostaBandiere(codici = [], disegna) {
    for (const im of bandiereIM) { gruppo.remove(im); im.material.map?.dispose(); im.material.dispose(); }
    bandiereIM = [];
    const quanti = posti.filter((_, i) => portaBandiera[i]).length;
    codici.slice(0, 4).forEach((cod) => {
      const c = document.createElement('canvas'); c.width = 96; c.height = 64;
      const g = c.getContext('2d');
      g.fillStyle = '#888'; g.fillRect(0, 0, 96, 64);
      try { disegna?.(g, cod, 0, 0, 96, 64); } catch (er) { /* bandiera non disponibile */ }
      g.fillStyle = '#ddd'; g.fillRect(0, 0, 3, 64); // l'asta
      const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
      const im = new THREE.InstancedMesh(geoBand, new THREE.MeshLambertMaterial({ map: tx, side: THREE.DoubleSide }), Math.ceil(quanti / codici.length) + 1);
      im.frustumCulled = false; im.count = 0;
      gruppo.add(im);
      bandiereIM.push(im);
    });
  }
  posa();

  return {
    gruppo, numero: n,
    /** Il pubblico salta e alza le braccia; intensita 0..1, si calma da solo in qualche secondo. */
    esulta(intensita = 1) { eccitazione = Math.max(eccitazione, Math.min(1, intensita)); },
    /** Applauso (braccia su, senza salti), intensita 0..1. */
    applaude(intensita = 1) { applauso = Math.max(applauso, Math.min(1, intensita)); },
    calma() { eccitazione = 0; applauso = 0; },
    /** Ola: un'onda che fa il giro degli spalti in circa 4 secondi. */
    ola() { tOla = t; },
    /** Silenzio prima del tiro: il pubblico si ferma e abbassa le braccia (false per tornare normale). */
    silenzio(si = true) { quieteObiettivo = si ? 1 : 0; if (si) { eccitazione = 0; applauso = 0; } },
    /** Un tifoso su cinque sventola la bandiera di uno di questi stati (codici, es. ['IT', 'BR']); [] per toglierle. */
    bandiere(codici = []) { impostaBandiere(codici, disegnaBandiera); },
    /** Ogni quanti secondi si aggiorna la posa del pubblico (0 = a ogni fotogramma). */
    impostaPasso(v) { passoPosa = v; },
    /** Posizioni del pubblico (per flash e coriandoli). */
    get posti() { return posti; },
    aggiorna(dt) {
      t += dt;
      quiete += (quieteObiettivo - quiete) * (1 - Math.exp(-dt * 4));
      eccitazione *= Math.exp(-dt * 0.6);
      applauso *= Math.exp(-dt * 0.5);
      // in qualità bassa il pubblico si muove a 20 fotogrammi al secondo: meno lavoro per il telefono
      attesa += dt;
      if (attesa < passoPosa) return;
      attesa = 0;
      posa();
    },
  };
}

// ---------------------------------------------------------------------------
// Torri faro: palo, testa scura e 4×3 lampade luminose (una sola InstancedMesh, brillano col bloom)
// ---------------------------------------------------------------------------
function creaTorriFaro(radice, { yPavimento, punti, centro, altezza = 7 }) {
  const gruppo = new THREE.Group();
  gruppo.name = 'torri-faro';
  radice.add(gruppo);
  const matPalo = new THREE.MeshStandardMaterial({ color: '#9aa1a8', roughness: 0.5, metalness: 0.8 });
  const matTesta = new THREE.MeshStandardMaterial({ color: '#23272c', roughness: 0.6, metalness: 0.4 });
  const COL = 4, RIG = 3, nL = COL * RIG;
  const lampade = new THREE.InstancedMesh(new THREE.CircleGeometry(0.15, 16), new THREE.MeshBasicMaterial({ toneMapped: false, fog: false }), punti.length * nL);
  lampade.frustumCulled = false;
  const m = new THREE.Matrix4(), o = new THREE.Object3D();
  punti.forEach(([x, z, h = altezza], k) => {
    const palo = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.12, h, 10), matPalo);
    palo.position.set(x, yPavimento + h / 2, z);
    const testa = new THREE.Group();
    testa.position.set(x, yPavimento + h + 0.4, z);
    testa.lookAt(centro);
    const cassa = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.1, 0.18), matTesta);
    cassa.position.z = -0.1;
    testa.add(cassa);
    gruppo.add(palo, testa);
    testa.updateMatrixWorld(true);
    for (let i = 0; i < nL; i++) {
      o.position.set(((i % COL) - (COL - 1) / 2) * 0.34, (Math.floor(i / COL) - (RIG - 1) / 2) * 0.34, 0.001);
      o.updateMatrix();
      lampade.setMatrixAt(k * nL + i, m.multiplyMatrices(testa.matrixWorld, o.matrix));
    }
  });
  // le lampade sono in coordinate mondo: la mesh va nella radice senza trasformazioni proprie del gruppo
  gruppo.add(lampade);
  const livello = punti.map(() => 1), obiettivo = punti.map(() => 1), ritardi = punti.map(() => -1);
  const col = new THREE.Color(), CALDO = new THREE.Color('#fff2d0');
  function colora() {
    punti.forEach((_, k) => {
      const l = livello[k];
      col.copy(CALDO).multiplyScalar(0.05 + l * 2.6);
      for (let i = 0; i < nL; i++) lampade.setColorAt(k * nL + i, col);
    });
    lampade.instanceColor.needsUpdate = true;
  }
  colora();
  return {
    gruppo,
    /** Spegne tutte le torri (subito). */
    spegni() { livello.fill(0); obiettivo.fill(0); ritardi.fill(-1); colora(); },
    /** Accende le torri; con `intervallo` (s) una dopo l'altra, con un lampo. */
    accendi({ intervallo = 0.18 } = {}) { punti.forEach((_, k) => { ritardi[k] = k * intervallo; }); },
    aggiorna(dt) {
      let cambia = false;
      for (let k = 0; k < punti.length; k++) {
        if (ritardi[k] >= 0) {
          ritardi[k] -= dt;
          if (ritardi[k] < 0) { ritardi[k] = -1; livello[k] = 1.8; obiettivo[k] = 1; cambia = true; }
        }
        if (Math.abs(livello[k] - obiettivo[k]) > 0.005) { livello[k] += (obiettivo[k] - livello[k]) * (1 - Math.exp(-dt * 4)); cambia = true; }
      }
      if (cambia) colora();
    },
  };
}

// ---------------------------------------------------------------------------
// creaArena
// ---------------------------------------------------------------------------
export function creaArena(radice, PISTA, { renderer = null, yPavimento, qualita = 'media', tema = 'spiaggia', tabellone: tabEsistente = null } = {}) {
  const bassa = qualita === 'bassa';
  const T = TEMI[tema] ?? TEMI.spiaggia;
  const gruppo = new THREE.Group();
  gruppo.name = 'arena';
  radice.add(gruppo);

  const cielo = creaCielo(60, T.cielo);
  gruppo.add(cielo);

  const zDa = PISTA.zInizio - 2.2, zA = PISTA.zMuro + 2.2;
  const zT = PISTA.zMuro + 8;
  const S = T.spalti ?? {};
  const pubblico = creaSpalti(gruppo, {
    yPavimento, zDa, zA, xInizio: 2.0, file: bassa ? (S.fileBassa ?? 4) : (S.file ?? 6) + (qualita === 'alta' ? 2 : 0),
    riempimento: bassa ? 0.6 : qualita === 'alta' ? 0.95 : 0.85, aspetto: S, passoPosa: bassa ? 0.05 : 0,
  });
  // sfondo del tema: terreno, edifici, montagne, mare... (ambiente-temi.js)
  const deco = T.decora(gruppo, { PISTA, yPavimento, zDa, zA, zT, bassa, renderer }) ?? {};

  // --- flash dei telefoni e coriandoli sparati dalle tribune -------------------
  const NF = bassa ? 16 : 40;
  const posFl = new Float32Array(NF * 3), colFl = new Float32Array(NF * 3), vitaFl = new Float32Array(NF);
  const geoFl = new THREE.BufferGeometry();
  geoFl.setAttribute('position', new THREE.BufferAttribute(posFl, 3).setUsage(THREE.DynamicDrawUsage));
  geoFl.setAttribute('color', new THREE.BufferAttribute(colFl, 3).setUsage(THREE.DynamicDrawUsage));
  const flashPunti = new THREE.Points(geoFl, new THREE.PointsMaterial({ size: 9, sizeAttenuation: false, vertexColors: true,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }));
  flashPunti.frustumCulled = false;
  gruppo.add(flashPunti);
  let iFl = 0, flashDaFare = 0;
  function flash(n = 12) { flashDaFare += n; }
  const NC = bassa ? 140 : 360;
  const cori = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.05, 0.035), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }), NC);
  cori.frustumCulled = false; cori.count = 0;
  gruppo.add(cori);
  const coriandoli = [];
  const COLORI_C = ['#ffe14a', '#ff3b2f', '#3dff6e', '#4fb6ff', '#ffffff', '#d07bff', '#ff9a1f'].map((c) => new THREE.Color(c));
  function spara(intensita = 1) {
    const n = Math.round(NC * 0.6 * Math.min(1, intensita));
    for (let i = 0; i < n; i++) {
      if (coriandoli.length >= NC) coriandoli.shift();
      const s = i % 2 ? 1 : -1;
      coriandoli.push({ x: s * 1.95, y: yPavimento + 1.0, z: zDa + 1 + Math.random() * (zA - zDa - 2),
        vx: -s * (1.2 + Math.random() * 1.6), vy: 3 + Math.random() * 2.5, vz: (Math.random() - 0.5) * 0.8,
        rx: Math.random() * 6, ry: Math.random() * 6, vr: 5 + Math.random() * 8, t: 0, vita: 4 + Math.random() * 2, c: COLORI_C[i % COLORI_C.length] });
    }
  }
  const mC = new THREE.Matrix4(), qC = new THREE.Quaternion(), eC = new THREE.Euler(), vC = new THREE.Vector3(), sC = new THREE.Vector3(1, 1, 1);
  function aggiornaEffettiPubblico(dt) {
    // flash: lampi brevissimi in punti a caso fra il pubblico
    const posti = pubblico.posti;
    while (flashDaFare >= 1 && posti.length) {
      flashDaFare -= 1;
      const p = posti[Math.floor(Math.random() * posti.length)];
      posFl.set([p.x, p.y + 0.75, p.z], iFl * 3); vitaFl[iFl] = 0.12 + Math.random() * 0.08;
      iFl = (iFl + 1) % NF;
    }
    if (flashDaFare > 0 && Math.random() < 0.3) flashDaFare = Math.max(0, flashDaFare - 0.5);
    for (let i = 0; i < NF; i++) {
      vitaFl[i] = Math.max(0, vitaFl[i] - dt);
      const k = vitaFl[i] > 0 ? 3 : 0;
      colFl[i * 3] = colFl[i * 3 + 1] = k; colFl[i * 3 + 2] = k * 1.05;
    }
    geoFl.attributes.position.needsUpdate = true; geoFl.attributes.color.needsUpdate = true;
    if (!coriandoli.length && !cori.count) return;
    let j = 0;
    for (let i = coriandoli.length - 1; i >= 0; i--) {
      const q = coriandoli[i];
      q.t += dt;
      if (q.t > q.vita) { coriandoli.splice(i, 1); continue; }
      q.vy = Math.max(q.vy - 4 * dt, -0.5); q.vx *= Math.exp(-dt * 0.8); q.vz *= Math.exp(-dt * 0.8);
      q.x += (q.vx + Math.sin(q.t * 2.3 + q.rx) * 0.2) * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      const suolo = Math.abs(q.x) < 0.8 ? -0.02 : yPavimento + 0.01;
      if (q.y < suolo) { q.y = suolo; q.vx = q.vz = q.vy = q.vr = 0; }
      q.rx += q.vr * dt; q.ry += q.vr * 0.7 * dt;
    }
    for (const q of coriandoli) {
      eC.set(q.rx, q.ry, 0); qC.setFromEuler(eC); vC.set(q.x, q.y, q.z);
      cori.setMatrixAt(j, mC.compose(vC, qC, sC)); cori.setColorAt(j, q.c); j++;
    }
    cori.count = j;
    cori.instanceMatrix.needsUpdate = true;
    if (cori.instanceColor) cori.instanceColor.needsUpdate = true;
  }

  // --- segnapunti a gesso accanto alla tavola ------------------------------------
  const cLav = document.createElement('canvas'); cLav.width = 256; cLav.height = 192;
  const gLav = cLav.getContext('2d');
  const texLav = new THREE.CanvasTexture(cLav); texLav.colorSpace = THREE.SRGBColorSpace;
  function scriviLavagna(gioc = []) {
    const g = gLav;
    g.fillStyle = '#23352b'; g.fillRect(0, 0, 256, 192);
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.06})`; g.fillRect(Math.random() * 256, Math.random() * 192, 6, 2); }
    g.fillStyle = 'rgba(255,255,255,0.92)'; g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 3; g.lineCap = 'round';
    g.font = 'bold 26px "Comic Sans MS", "Segoe Print", "Chalkboard SE", cursive'; g.textBaseline = 'middle';
    g.fillText('PUNTI', 12, 22);
    g.beginPath(); g.moveTo(10, 40); g.lineTo(246, 42); g.stroke();
    gioc.slice(0, 4).forEach((x, i) => {
      const y = 64 + i * 34;
      g.font = 'bold 22px "Comic Sans MS", "Segoe Print", cursive';
      g.fillText(String(x.nome ?? '').slice(0, 10), 12, y, 110);
      // stanghette a gruppi di cinque, come al bar
      const pt = Math.max(0, Math.min(15, x.punti ?? 0));
      for (let k = 0; k < pt; k++) {
        const gr = Math.floor(k / 5), r = k % 5, x0 = 130 + gr * 40;
        g.beginPath();
        if (r < 4) { g.moveTo(x0 + r * 7, y - 11); g.lineTo(x0 + r * 7 + 1, y + 11); }
        else { g.moveTo(x0 - 4, y + 8); g.lineTo(x0 + 26, y - 8); }
        g.stroke();
      }
    });
    texLav.needsUpdate = true;
  }
  scriviLavagna();
  const lavagna = new THREE.Group();
  const matCav = new THREE.MeshStandardMaterial({ color: '#7a5233', roughness: 0.8 });
  const tavolaL = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.5, 0.03), [matCav, matCav, matCav, matCav, matCav,
    new THREE.MeshStandardMaterial({ map: texLav, roughness: 0.95 })]);
  tavolaL.position.y = 1.15; tavolaL.rotation.x = -0.12;
  lavagna.add(tavolaL);
  for (const [x, rz] of [[-0.25, 0.08], [0.25, -0.08]]) {
    const gamba = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1.45, 0.035), matCav);
    gamba.position.set(x, 0.72, 0.05); gamba.rotation.z = rz; gamba.rotation.x = -0.12; lavagna.add(gamba);
  }
  const dietro = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1.4, 0.035), matCav);
  dietro.position.set(0, 0.68, 0.32); dietro.rotation.x = 0.3; lavagna.add(dietro);
  lavagna.position.set(-1.3, yPavimento, -0.25);
  lavagna.rotation.y = -1.33; // rivolta verso la pista e la zona di lancio
  gruppo.add(lavagna);
  let firmaLav = '';

  const tabellone = tabEsistente ?? creaTabellone({ larghezza: 4.6, altezza: 2.0 });
  // il pubblico reagisce alle animazioni del tabellone
  const REAZIONI = { perfetto: 'esulta', fascia3: 'esulta', wow: 'esulta', vittoria: 'esulta', carambola: 'esulta',
    cappotto: 'esulta', campione: 'esulta', scontro: 'applaude', bocciata: 'applaude', rimbalzo: 'applaude', sponda: 'applaude',
    sorpasso: 'applaude', matchPoint: 'applaude' };
  const GRANDI = ['fascia3', 'wow', 'perfetto', 'jackpot', 'vittoria', 'campione', 'cappotto'];
  let ultimaFesta = -9, orologio = 0;
  function festaTribune(k = 1) { if (orologio - ultimaFesta < 1) return; ultimaFesta = orologio; spara(k); flash(30); }
  tabellone.suEvento = (e) => {
    const r = REAZIONI[e.tipo];
    const k = Math.max(0.4, Math.min(1, e.intensita ?? 0.8));
    if (r === 'esulta') pubblico.esulta(k); else if (r === 'applaude') pubblico.applaude(k);
    if (r) flash(r === 'esulta' ? 24 : 10);
    if (GRANDI.includes(e.tipo)) festaTribune(k);
  };

  // formato dati del gameplay (docs/gioco.md, "Tabellone luminoso")
  let ultimoVisto = null, vincitoreVisto = null;
  const faccia = (set, elemento) => immagine({ set, stato: elemento });

  let maxTappi = 0;
  tabellone.aggiorna = (d = {}) => {
    // quanti tappi ha ciascuno in tutto: il massimo dei "rimasti" visti nella mano (o g.totale se arriva)
    if (d.manche === 1 || d.manche == null) maxTappi = 0;
    for (const g of d.giocatori ?? []) if (Number.isFinite(g.rimasti)) maxTappi = Math.max(maxTappi, g.rimasti, g.totale ?? 0);
    const firma = (d.giocatori ?? []).map((g) => `${g.nome}:${g.punti ?? 0}`).join('|');
    if (firma !== firmaLav) { firmaLav = firma; scriviLavagna(d.giocatori ?? []); }
    const righe = (d.giocatori ?? []).map((g) => ({
      nome: g.nome, bandiera: faccia(g.set, g.stato), punti: g.punti ?? 0, evidenzia: !!g.attivo,
      rimasti: g.rimasti, totale: g.totale ?? maxTappi,
      distanza: d.ultimo && d.ultimo.nome === g.nome ? (d.ultimo.testo ?? (d.ultimo.distanza == null ? 'FUORI' : '')) : null,
      fuori: d.ultimo && d.ultimo.nome === g.nome && d.ultimo.distanza == null,
    }));
    tabellone.mostra({
      titolo: d.titolo || 'TAPPI',
      sottotitolo: [d.mano ? `MANO ${d.mano}${d.obiettivo ? ` · A ${d.obiettivo}` : ''}` : '',
        d.extra ? 'LANCI EXTRA' : (d.manche ? `TIRO ${d.manche}/${d.totaleManche ?? 10}` : '')].filter(Boolean).join('  ·  '),
      righe,
    });
    if (tabellone.eventiEsterni) return; // le animazioni arrivano dal gameplay con evento()
    if (d.vincitore && d.vincitore !== vincitoreVisto) {
      vincitoreVisto = d.vincitore;
      tabellone.messaggio('VINCE', { sotto: d.vincitore, durata: 8, colore: '#ffd84a' });
      pubblico.esulta(1);
      return;
    }
    if (!d.vincitore) vincitoreVisto = null;
    const chiave = d.ultimo ? `${d.manche}|${d.ultimo.nome}|${d.ultimo.testo}|${d.ultimo.distanza}` : null;
    if (chiave && chiave !== ultimoVisto) {
      ultimoVisto = chiave;
      const fuori = d.ultimo.distanza == null;
      tabellone.messaggio(fuori ? 'FUORI!' : d.ultimo.testo, { sotto: d.ultimo.nome, durata: 2.5,
        colore: fuori ? '#ff5a4a' : '#5dff7a', grande: fuori ? 140 : 110 });
      if (!fuori && d.ultimo.distanza < 0.05) pubblico.esulta(d.ultimo.distanza < 0.01 ? 1 : 0.7);
      else if (!fuori) pubblico.applaude(0.6);
    }
  };
  // lontano e alto: dalla vista di lancio sta sopra il muro senza coprirlo, anche col telefono in verticale
  const scalaT = 1.0;
  const yBasso = 0.32 + (zT + 1) * Math.tan(3.2 * Math.PI / 180); // ~3° sopra l'orizzonte della vista 'lancio'
  const yCentro = yBasso + 1.0 * scalaT;
  tabellone.gruppo.scale.setScalar(scalaT);
  tabellone.gruppo.position.set(0, yCentro, zT);
  for (const p of tabellone.pali) { p.scale.y = (yCentro - yPavimento) / scalaT; p.position.y = -(yCentro - yPavimento) / scalaT / 2; }
  gruppo.add(tabellone.gruppo);

  // mappa d'ambiente dal cielo: riflessi credibili su tappi e pali di metallo
  let envRT = null;
  if (renderer) {
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const sc = new THREE.Scene();
      sc.add(creaCielo(10, T.cielo));
      const sole = new THREE.Mesh(new THREE.SphereGeometry(0.8, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(...(T.notte ? [3, 3, 3.2] : [12, 11, 9])) }));
      sole.position.set(-4, 7, -3);
      sc.add(sole);
      envRT = pmrem.fromScene(sc, 0.03);
      pmrem.dispose();
    } catch (e) { console.warn('ambiente: mappa d\'ambiente non disponibile', e); }
  }

  // torri faro agli angoli degli spalti: accese di solito, si accendono in sequenza nell'intro
  // (due dietro il tabellone, che si vedono sopra di lui anche col telefono in verticale, e due agli angoli del lancio)
  const torri = creaTorriFaro(gruppo, { yPavimento, punti: [[-2.1, zT + 2.5, 6.6], [2.1, zT + 2.5, 6.6], [-7, zDa - 0.6, 7], [7, zDa - 0.6, 7]],
    centro: new THREE.Vector3(0, 0, (zDa + zA) / 2) });

  return {
    gruppo, pubblico, tabellone, torri, tema: T.id,
    ambienteMappa: envRT?.texture ?? null,
    aggiorna(dt) { orologio += dt; pubblico.aggiorna(dt); tabellone.anima(dt); torri.aggiorna(dt); deco.aggiorna?.(dt); aggiornaEffettiPubblico(dt); },
    /** Coriandoli dalle tribune e flash (colpi da 3, vittorie); non più di una volta al secondo. */
    festa: festaTribune, flash,
    /** Libera tutto tranne il tabellone, che passa all'arena successiva. */
    distruggi() {
      envRT?.dispose();
      gruppo.remove(tabellone.gruppo);
      radice.remove(gruppo);
      gruppo.traverse((o) => {
        o.geometry?.dispose?.();
        const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
        ms.forEach((m) => { for (const k of ['map', 'emissiveMap', 'bumpMap', 'alphaMap']) m[k]?.dispose?.(); m.dispose(); });
      });
      deco.distruggi?.();
    },
  };
}
