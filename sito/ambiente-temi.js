// ambiente-temi.js — Ambientazioni dell'arena (stesso agente dell'ambiente). Interfaccia in docs/ambiente.md.
// Ogni tema cambia solo quello che sta attorno alla pista: cielo, terreno, edifici, spalti, colori, luci di contorno.
// Pista, tavola, sponde, muro, fasce, tabellone e luce sulla pista restano identici in tutte le arene.

import * as THREE from 'three';
import { rumore, textureSabbia } from './ambiente-arena.js';

// --- piccoli aiuti -------------------------------------------------------------
function tela(w, h, disegna) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  disegna(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function terreno(gruppo, yPavimento, mappa, { raggio = 40, ripeti = 30 } = {}) {
  mappa.wrapS = mappa.wrapT = THREE.RepeatWrapping;
  mappa.repeat.set(ripeti, ripeti);
  const m = new THREE.Mesh(new THREE.CircleGeometry(raggio, 48), new THREE.MeshLambertMaterial({ map: mappa }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = yPavimento;
  gruppo.add(m);
  return m;
}
/** Fili di lampadine fra coppie di punti, con una catenaria; lampade luminose (bloom) in una sola InstancedMesh. */
function lucine(gruppo, fili, { passo = 0.45, colori = ['#ffd27a'], luce = 2.2, raggio = 0.045 } = {}) {
  const punti = [];
  const filiGeo = [];
  for (const [a, b, freccia = 0.8] of fili) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
    const n = Math.max(2, Math.round(A.distanceTo(B) / passo));
    const tratto = [];
    for (let i = 0; i <= n; i++) {
      const k = i / n, p = A.clone().lerp(B, k);
      p.y -= Math.sin(Math.PI * k) * freccia;
      tratto.push(p);
      if (i > 0 && i < n) punti.push(p);
    }
    filiGeo.push(new THREE.BufferGeometry().setFromPoints(tratto));
  }
  const matFilo = new THREE.LineBasicMaterial({ color: '#222' });
  for (const g of filiGeo) gruppo.add(new THREE.Line(g, matFilo));
  const im = new THREE.InstancedMesh(new THREE.SphereGeometry(raggio, 8, 6), new THREE.MeshBasicMaterial({ toneMapped: false, fog: false }), punti.length);
  const m = new THREE.Matrix4(), c = new THREE.Color();
  punti.forEach((p, i) => { im.setMatrixAt(i, m.makeTranslation(p.x, p.y, p.z)); im.setColorAt(i, c.set(colori[i % colori.length]).multiplyScalar(luce)); });
  im.frustumCulled = false;
  gruppo.add(im);
  return im;
}

// --- 1) spiaggia d'estate, di giorno -------------------------------------------------
function decoraSpiaggia(gruppo, { PISTA, yPavimento }) {
  terreno(gruppo, yPavimento, textureSabbia());
  const mare = new THREE.Mesh(new THREE.PlaneGeometry(200, 120),
    new THREE.MeshStandardMaterial({ color: '#1a78b8', roughness: 0.15, metalness: 0.1 }));
  mare.rotation.x = -Math.PI / 2;
  mare.position.set(0, yPavimento + 0.01, PISTA.zMuro + 10 + 60);
  gruppo.add(mare);
  // ombrelloni a lato del tabellone
  const geoTelo = new THREE.ConeGeometry(0.9, 0.35, 12, 1, true);
  const geoAsta = new THREE.CylinderGeometry(0.025, 0.025, 2.1, 6);
  const matAsta = new THREE.MeshLambertMaterial({ color: '#dddddd' });
  [['#d62828', -3.6], ['#fcbf49', 3.6], ['#2a9d8f', -3.4], ['#1d70b8', 3.4]].forEach(([c, x], i) => {
    const z = PISTA.zMuro + (i < 2 ? 7.4 : -0.5);
    const telo = new THREE.Mesh(geoTelo, new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide }));
    telo.position.set(x, yPavimento + 2.2, z);
    const asta = new THREE.Mesh(geoAsta, matAsta);
    asta.position.set(x, yPavimento + 1.05, z);
    gruppo.add(telo, asta);
  });
  return {};
}

// --- 2) stadio di notte ----------------------------------------------------------------
function decoraStadio(gruppo, { PISTA, yPavimento, zDa, zA, zT, bassa }) {
  // prato a strisce
  terreno(gruppo, yPavimento, tela(256, 256, (g) => {
    g.fillStyle = '#1f6b2e'; g.fillRect(0, 0, 256, 256);
    g.fillStyle = '#25793a'; g.fillRect(0, 0, 256, 128);
    const r = rumore(7);
    for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '10,40,15' : '90,170,90'},${0.15 + r() * 0.2})`; g.fillRect(r() * 256, r() * 256, 1, 2); }
  }), { ripeti: 14 });
  // catino dello stadio: un anello alto di tribune lontane (texture con folla e luci), poche facce
  const catino = tela(2048, 256, (g, w, h) => {
    g.fillStyle = '#10141f'; g.fillRect(0, 0, w, h);
    const r = rumore(11);
    for (let fila = 0; fila < 22; fila++) {
      const y = 40 + fila * 9;
      g.fillStyle = fila % 2 ? '#1b2233' : '#161c2a'; g.fillRect(0, y, w, 8);
      for (let x = 0; x < w; x += 5) if (r() < 0.8) {
        g.fillStyle = ['#d62828', '#ffffff', '#1d70b8', '#fcbf49', '#2a9d8f', '#e76f51', '#888'][Math.floor(r() * 7)];
        g.globalAlpha = 0.55 + r() * 0.4; g.fillRect(x, y + 1, 3, 5);
      }
      g.globalAlpha = 1;
    }
    // flash dei telefoni e bordo del tetto
    for (let i = 0; i < 260; i++) { g.fillStyle = '#fff'; g.fillRect(r() * w, 40 + r() * 200, 2, 2); }
    g.fillStyle = '#2b3550'; g.fillRect(0, 0, w, 36);
    g.fillStyle = '#ffe9b0'; for (let x = 20; x < w; x += 64) g.fillRect(x, 26, 30, 6);
  });
  catino.wrapS = THREE.RepeatWrapping; catino.repeat.set(3, 1);
  const anello = new THREE.Mesh(new THREE.CylinderGeometry(30, 22, 16, 48, 1, true),
    new THREE.MeshBasicMaterial({ map: catino, side: THREE.BackSide, fog: false }));
  anello.position.set(0, yPavimento + 8, (zDa + zT) / 2);
  gruppo.add(anello);
  // cartelloni LED a bordo campo dietro gli spalti e dietro il muro
  const led = tela(1024, 64, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, 0);
    gr.addColorStop(0, '#0a2a6b'); gr.addColorStop(0.5, '#1d70b8'); gr.addColorStop(1, '#0a2a6b');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.font = 'bold 40px "Lilita One", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#fff'; g.fillText('TAPPI  ★  FINALISSIMA  ★  TAPPI  ★  FINALISSIMA', w / 2, 34, w - 10);
  });
  const matLed = new THREE.MeshBasicMaterial({ map: led, toneMapped: false });
  matLed.color.setScalar(1.3);
  const cart = new THREE.Mesh(new THREE.PlaneGeometry(9, 0.55), matLed);
  cart.rotation.y = Math.PI;
  cart.position.set(0, yPavimento + 0.3, zT - 1.2);
  gruppo.add(cart);
  // stelle
  const n = bassa ? 250 : 600, pos = new Float32Array(n * 3), r = rumore(17);
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, el = 0.25 + r() * 1.2, R = 55;
    pos.set([Math.cos(a) * Math.cos(el) * R, yPavimento + Math.sin(el) * R, Math.sin(a) * Math.cos(el) * R], i * 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  gruppo.add(new THREE.Points(g, new THREE.PointsMaterial({ color: '#cfe0ff', size: 1.6, sizeAttenuation: false, fog: false })));
  return {};
}

// --- 3) piazza italiana al tramonto -----------------------------------------------------
function facciata(colore, { piani = 3, portico = true, seme = 1 } = {}) {
  return tela(512, 512, (g, w, h) => {
    const r = rumore(seme);
    g.fillStyle = colore; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${r() * 0.06})`; g.fillRect(r() * w, r() * h, 3, 3); }
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 0, w, 14); // cornicione
    const hp = (h - (portico ? 150 : 0)) / piani;
    for (let p = 0; p < piani; p++) for (let k = 0; k < 4; k++) {
      const x = 40 + k * 120, y = 30 + p * hp;
      g.fillStyle = '#3d2a1e'; g.fillRect(x, y + 10, 50, hp * 0.55);
      g.fillStyle = r() < 0.45 ? '#ffcf7a' : '#2a2a30'; g.fillRect(x + 8, y + 18, 34, hp * 0.55 - 16); // finestre accese al tramonto
      g.fillStyle = '#2f6b3a'; g.fillRect(x - 14, y + 10, 12, hp * 0.55); g.fillRect(x + 52, y + 10, 12, hp * 0.55); // persiane
    }
    if (portico) {
      g.fillStyle = 'rgba(0,0,0,0.15)'; g.fillRect(0, h - 160, w, 10);
      for (let k = 0; k < 4; k++) {
        const x = k * 128 + 14;
        g.fillStyle = '#2a1c14';
        g.beginPath(); g.moveTo(x, h); g.lineTo(x, h - 95); g.arc(x + 50, h - 95, 50, Math.PI, 0); g.lineTo(x + 100, h); g.fill();
        g.fillStyle = 'rgba(255,190,110,0.35)'; g.fillRect(x + 30, h - 70, 40, 40);
      }
    }
  });
}
function decoraPiazza(gruppo, { PISTA, yPavimento, zDa, zA, zT, bassa }) {
  terreno(gruppo, yPavimento, tela(256, 256, (g) => {
    g.fillStyle = '#9b8f80'; g.fillRect(0, 0, 256, 256);
    const r = rumore(23);
    for (let y = 0; y < 256; y += 32) for (let x = (y / 32) % 2 ? -16 : 0; x < 256; x += 32) {
      const v = 135 + Math.floor(r() * 40);
      g.fillStyle = `rgb(${v + 20},${v + 10},${v - 5})`; g.fillRect(x + 1, y + 1, 30, 30);
    }
  }), { ripeti: 22 });
  const colori = ['#d9a066', '#c8794a', '#e3c07a', '#b65f3a', '#e8d2a6', '#cf8f5a'];
  const quinta = (x, z, w, h, ry, i) => {
    const t = facciata(colori[i % colori.length], { piani: h > 9 ? 4 : 3, seme: 31 + i });
    const mats = [new THREE.MeshLambertMaterial({ color: colori[i % colori.length] }), new THREE.MeshLambertMaterial({ map: t })];
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 4), [mats[0], mats[0], mats[0], mats[0], mats[1], mats[1]]);
    b.position.set(x, yPavimento + h / 2, z); b.rotation.y = ry;
    gruppo.add(b);
    const tetto = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.3, 4.4), new THREE.MeshLambertMaterial({ color: '#8c3b26' }));
    tetto.position.set(x, yPavimento + h + 0.15, z); tetto.rotation.y = ry;
    gruppo.add(tetto);
  };
  // palazzi ai due lati (dietro gli spalti) e in fondo, dietro il tabellone
  let i = 0;
  for (const s of [-1, 1]) for (let z = zDa - 2; z < zT + 10; z += 7.5) quinta(s * 11, z + 3.5, 7.4, 8 + ((i * 37) % 4), s > 0 ? -Math.PI / 2 : Math.PI / 2, i++);
  for (const x of [-9, -1.5]) quinta(x, zT + 14, 7.4, 9 + ((i * 13) % 3), Math.PI, i++);
  // campanile
  const torre = new THREE.Group();
  const matTorre = new THREE.MeshLambertMaterial({ color: '#b9714a' });
  const fusto = new THREE.Mesh(new THREE.BoxGeometry(2.4, 16, 2.4), matTorre);
  fusto.position.y = 8; torre.add(fusto);
  const cella = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.6, 2.6), new THREE.MeshLambertMaterial({
    map: tela(128, 128, (g) => { g.fillStyle = '#c98458'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#1a120c';
      for (const x of [18, 70]) { g.beginPath(); g.moveTo(x, 120); g.lineTo(x, 50); g.arc(x + 20, 50, 20, Math.PI, 0); g.lineTo(x + 40, 120); g.fill(); } }) }));
  cella.position.y = 17.3; torre.add(cella);
  const cuspide = new THREE.Mesh(new THREE.ConeGeometry(1.9, 3.2, 4), new THREE.MeshLambertMaterial({ color: '#7a3220' }));
  cuspide.position.y = 20.2; cuspide.rotation.y = Math.PI / 4; torre.add(cuspide);
  torre.position.set(-6.5, yPavimento, zT + 18);
  gruppo.add(torre);
  // lucine appese sopra la piazza, da un lato all'altro
  const yF = yPavimento + 5.2, fili = [];
  for (let z = zDa; z <= zT + 2; z += bassa ? 3.6 : 2.4) fili.push([[-8.5, yF, z], [8.5, yF, z + 1.2], 1.1]);
  lucine(gruppo, fili, { passo: bassa ? 0.7 : 0.45, colori: ['#ffd27a', '#ffb347', '#fff1c1'], luce: 2.4 });
  return {};
}

// --- 4) baita in montagna d'inverno --------------------------------------------------------
function decoraMontagna(gruppo, { PISTA, yPavimento, zDa, zA, zT, bassa }) {
  terreno(gruppo, yPavimento, tela(256, 256, (g) => {
    g.fillStyle = '#eef3f8'; g.fillRect(0, 0, 256, 256);
    const r = rumore(41);
    for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(${r() < 0.6 ? '170,190,215' : '255,255,255'},${0.15 + r() * 0.3})`; g.fillRect(r() * 256, r() * 256, 2, 2); }
  }), { ripeti: 18 });
  // montagne lontane innevate (vertex color: roccia in basso, neve in alto)
  const r = rumore(43);
  const geoMonte = new THREE.ConeGeometry(1, 1, 7, 4);
  const col = [], p = geoMonte.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) + 0.5;
    const c = new THREE.Color(y > 0.55 ? '#f4f8fc' : y > 0.4 ? '#c9d6e4' : '#5d6b7d');
    col.push(c.r, c.g, c.b);
    if (y > 0.05 && y < 0.95) p.setXYZ(i, p.getX(i) * (0.85 + r() * 0.3), p.getY(i), p.getZ(i) * (0.85 + r() * 0.3));
  }
  geoMonte.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geoMonte.computeVertexNormals();
  const matMonte = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  for (let k = 0; k < 9; k++) {
    const a = -Math.PI / 2 + (k - 4) * 0.42 + (r() - 0.5) * 0.2, R = 40 + r() * 8;
    const m = new THREE.Mesh(geoMonte, matMonte);
    const h = 14 + r() * 14;
    m.scale.set(10 + r() * 8, h, 10 + r() * 8);
    m.position.set(Math.cos(a) * R, yPavimento + h / 2 - 1, (zDa + zT) / 2 - Math.sin(a) * R);
    gruppo.add(m);
  }
  // abeti (tronco + due coni innevati) in una InstancedMesh per parte
  const posti = [];
  for (let k = 0; k < (bassa ? 40 : 90); k++) {
    const x = (r() < 0.5 ? -1 : 1) * (7.5 + r() * 14), z = zDa - 6 + r() * (zT - zDa + 18);
    posti.push([x, z, 0.8 + r() * 0.8]);
  }
  for (let k = 0; k < 12; k++) posti.push([(r() - 0.5) * 16, zT + 4 + r() * 10, 0.9 + r() * 0.7]);
  const mFn = (geo, mat, dy) => {
    const im = new THREE.InstancedMesh(geo, mat, posti.length), m = new THREE.Matrix4();
    posti.forEach(([x, z, s], i) => im.setMatrixAt(i, m.compose(new THREE.Vector3(x, yPavimento + dy * s, z), new THREE.Quaternion(), new THREE.Vector3(s, s, s))));
    gruppo.add(im);
  };
  mFn(new THREE.CylinderGeometry(0.12, 0.16, 0.8, 6), new THREE.MeshLambertMaterial({ color: '#5a3d2b' }), 0.4);
  mFn(new THREE.ConeGeometry(1.2, 2.2, 8), new THREE.MeshLambertMaterial({ color: '#1f4d36' }), 1.7);
  mFn(new THREE.ConeGeometry(0.85, 1.8, 8), new THREE.MeshLambertMaterial({ color: '#2a5e43' }), 2.9);
  mFn(new THREE.ConeGeometry(0.45, 0.7, 8), new THREE.MeshLambertMaterial({ color: '#f2f6fa' }), 3.75);
  // baita in fondo a sinistra: legno caldo, tetto innevato, finestre accese
  const baita = new THREE.Group();
  const legno = tela(256, 256, (g) => { for (let y = 0; y < 256; y += 16) { g.fillStyle = y % 32 ? '#7a4a2a' : '#6b3f23'; g.fillRect(0, y, 256, 15); g.fillStyle = '#3d2414'; g.fillRect(0, y + 15, 256, 1); } });
  const corpo = new THREE.Mesh(new THREE.BoxGeometry(6, 3.2, 5), new THREE.MeshLambertMaterial({ map: legno }));
  corpo.position.y = 1.6; baita.add(corpo);
  const falda = new THREE.BoxGeometry(3.6, 0.25, 6);
  for (const s of [-1, 1]) {
    const t = new THREE.Mesh(falda, new THREE.MeshLambertMaterial({ color: '#f4f8fc' }));
    t.position.set(s * 1.45, 4.1, 0); t.rotation.z = -s * 0.62; baita.add(t);
  }
  const tri = new THREE.Shape([new THREE.Vector2(-3, 0), new THREE.Vector2(3, 0), new THREE.Vector2(0, 1.95)]);
  const timpano = new THREE.Mesh(new THREE.ExtrudeGeometry(tri, { depth: 4.9, bevelEnabled: false }).translate(0, 0, -2.45), new THREE.MeshLambertMaterial({ color: '#6b3f23' }));
  timpano.position.y = 3.2; baita.add(timpano);
  for (const x of [-1.6, 1.6]) {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffc46b').multiplyScalar(1.6), toneMapped: false }));
    f.position.set(x, 1.8, -2.51); f.rotation.y = Math.PI; baita.add(f);
  }
  const camino = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.6, 0.6), new THREE.MeshLambertMaterial({ color: '#7d7d84' }));
  camino.position.set(1.6, 4.6, 1); baita.add(camino);
  baita.position.set(-7.5, yPavimento, zT + 6);
  baita.rotation.y = 0.35;
  gruppo.add(baita);
  // neve che cade attorno alla pista
  const n = bassa ? 350 : 900, pos = new Float32Array(n * 3);
  const box = { x: 14, y: 9, z0: zDa - 4, z1: zT + 6 };
  for (let i = 0; i < n; i++) pos.set([(r() - 0.5) * 2 * box.x, yPavimento + r() * box.y, box.z0 + r() * (box.z1 - box.z0)], i * 3);
  const gN = new THREE.BufferGeometry(); gN.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  const fiocco = tela(32, 32, (g) => { const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, '#fff'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); });
  const neve = new THREE.Points(gN, new THREE.PointsMaterial({ map: fiocco, size: 0.07, transparent: true, depthWrite: false, color: '#ffffff' }));
  neve.frustumCulled = false;
  gruppo.add(neve);
  let t = 0;
  return {
    aggiorna(dt) {
      t += dt;
      for (let i = 0; i < n; i++) {
        let y = pos[i * 3 + 1] - dt * (0.5 + (i % 7) * 0.06);
        if (y < yPavimento) y += box.y;
        pos[i * 3 + 1] = y;
        pos[i * 3] += Math.sin(t * 0.8 + i) * dt * 0.15;
      }
      gN.attributes.position.needsUpdate = true;
    },
  };
}

// --- tabella dei temi -------------------------------------------------------------------
export const TEMI = {
  spiaggia: {
    id: 'spiaggia', nome: 'Spiaggia', icona: '🏖️',
    cielo: { alto: '#1565c0', orizzonte: '#bfe0f5', basso: '#f2e2bd' },
    sfondo: '#d6ecf8', nebbia: [30, 70], emisfera: ['#d4ecff', '#e6cf9c'],
    spalti: {},
    decora: decoraSpiaggia,
  },
  stadio: {
    id: 'stadio', nome: 'Stadio di notte', icona: '🏟️', notte: true,
    cielo: { alto: '#03060f', orizzonte: '#1b2a4a', basso: '#0b1220' },
    sfondo: '#070b16', nebbia: [35, 80], emisfera: ['#9fb4e0', '#1f3a26'],
    spalti: { file: 9, fileBassa: 5, gradone: '#3a4050', sedute: ['#c8102e', '#1d1d1d'],
      striscione: { fondo: '#111', bordo: '#c8102e', colore: '#ffe14a', testo: '★ TAPPI ★ LA GRANDE FINALE ★ TAPPI ★' } },
    decora: decoraStadio,
  },
  piazza: {
    id: 'piazza', nome: 'Piazza al tramonto', icona: '⛲',
    cielo: { alto: '#33407a', orizzonte: '#ff9d5c', basso: '#b46a4a' },
    sfondo: '#f3a875', nebbia: [30, 75], emisfera: ['#ffd2a8', '#9a7a5e'],
    spalti: { gradone: '#b98e64', sedute: ['#8a5a3a', '#a06a44'], cappelli: 0.3,
      striscione: { fondo: '#009246', bordo: '#ce2b37', colore: '#fff', testo: '★ TAPPI ★ COPPA TRICOLORE ★ TAPPI ★' } },
    decora: decoraPiazza,
  },
  montagna: {
    id: 'montagna', nome: 'Baita in montagna', icona: '🏔️',
    cielo: { alto: '#6f8fb8', orizzonte: '#dbe5ef', basso: '#eef2f6' },
    sfondo: '#dfe7ef', nebbia: [30, 72], emisfera: ['#dbe8ff', '#c9d3de'],
    spalti: { gradone: '#7a4a2a', sedute: ['#9b2226', '#5a3d2b'], cappelli: 0.95,
      maglie: ['#9b2226', '#1d3557', '#2a9d8f', '#e9c46a', '#264653', '#f4f1de', '#6d597a', '#bc4749'],
      striscione: { fondo: '#9b2226', bordo: '#f4f1de', colore: '#f4f1de', testo: '★ TAPPI ★ COPPA DELLE NEVI ★ TAPPI ★' } },
    decora: decoraMontagna,
  },
};
export const ARENE = Object.values(TEMI).map(({ id, nome, icona }) => ({ id, nome, icona }));
