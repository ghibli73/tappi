// ambiente-premiazione.js — Cerimonia di fine partita: podio, tappi giganti che saltano sui gradini,
// pennoni con le bandiere che salgono durante l'inno, coriandoli, fuochi d'artificio, camera che gira.
// Stesso agente dell'ambiente. Interfaccia in docs/ambiente.md (amb.premiazione).

import * as THREE from 'three';

let modTappi = null;
export const caricaTappi = import('./tappi.js').then((m) => (modTappi = m)).catch(() => null);

const ORO = '#e8b923', ARGENTO = '#c9d1d9', BRONZO = '#c7773a';
const COLORI_FUOCHI = ['#ff3b2f', '#ffe14a', '#3dff6e', '#4fb6ff', '#d07bff', '#ffffff', '#ff9a1f'];

const ease = (p) => 1 - Math.pow(1 - Math.min(1, Math.max(0, p)), 3);
const easeIO = (p) => { p = Math.min(1, Math.max(0, p)); return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; };

function texturaGradino(n, colore) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#f5f2ea'; g.fillRect(0, 0, 128, 128);
  g.fillStyle = colore; g.fillRect(0, 0, 128, 14);
  g.beginPath(); g.arc(64, 72, 38, 0, Math.PI * 2); g.fillStyle = colore; g.fill();
  g.font = 'bold 54px "Lilita One", Impact, "Arial Black", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
  g.fillText(String(n), 64, 75);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function puntoTondo() {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

function canvasBandiera(g) {
  const set = g?.set ?? 'stati', el = g?.stato ?? g?.elemento ?? g?.bandiera ?? 'IT';
  try {
    if (set === 'stati' || set === 'nonRiconosciuti') {
      const c = modTappi?.bandieraCanvas?.(String(el), 192);
      if (c) return c;
    }
    const f = modTappi?.facciaCanvas?.({ set, elemento: el }, 128);
    if (f) { // faccia tonda su un drappo bianco
      const c = document.createElement('canvas'); c.width = 192; c.height = 128;
      const x = c.getContext('2d'); x.fillStyle = '#f4f4f4'; x.fillRect(0, 0, 192, 128); x.drawImage(f, 40, 0, 128, 128);
      return c;
    }
  } catch (e) { /* bandiera non disponibile */ }
  const c = document.createElement('canvas'); c.width = 192; c.height = 128;
  const x = c.getContext('2d'); x.fillStyle = '#888'; x.fillRect(0, 0, 192, 128);
  return c;
}

export function creaTappoGigante(g, raggio) {
  let t = null;
  try {
    const set = g?.set ?? 'stati', el = g?.stato ?? g?.elemento ?? 'IT';
    t = set === 'stati' ? modTappi.creaTappo({ bandiera: el }) : modTappi.creaTappo({ set, elemento: el });
  } catch (e) {
    try { t = modTappi?.creaTappo?.('IT'); } catch (e2) { t = null; }
  }
  const avvolto = new THREE.Group();
  if (t) {
    const s = raggio / t.raggio;
    t.mesh.scale.setScalar(s);
    t.mesh.rotation.set(-Math.PI / 2, Math.PI, 0);          // faccia verso -z (verso il pubblico e la camera)
    t.mesh.position.set(0, 0, t.altezza * s / 2);
    avvolto.add(t.mesh);
  } else {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(raggio, raggio, raggio * 0.4, 32).rotateX(Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: '#c8102e', metalness: 0.7, roughness: 0.3 }));
    avvolto.add(m);
  }
  avvolto.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return { gruppo: avvolto, tappo: t };
}

/**
 * @param {object} o
 * @param {THREE.Object3D} o.radice
 * @param {object} o.PISTA
 * @param {number} o.yPavimento quota della sabbia
 * @param {object} [o.arena] l'arena (pubblico, tabellone) o null
 * @param {THREE.Camera} [o.camera]
 * @param {string} [o.qualita]
 */
export function creaPremiazione({ radice, PISTA, yPavimento, arena = null, camera = null, qualita = 'alta' }) {
  const bassa = qualita === 'bassa';
  const zPod = PISTA.zMuro + 4.2;
  const zPali = zPod + 1.35;
  // il secondo a sinistra e il terzo a destra per chi guarda dalla zona di lancio (sinistra dello schermo = +x)
  const GRADINI = { 1: { x: 0, h: 0.75, col: ORO }, 2: { x: 1.05, h: 0.5, col: ARGENTO }, 3: { x: -1.05, h: 0.32, col: BRONZO } };
  const PALI = { 1: { x: 0, h: 2.6 }, 2: { x: 1.05, h: 2.25 }, 3: { x: -1.05, h: 2.05 } };
  // palco all'altezza della pista: il podio si vede sopra il tavolo di gioco
  const yBase = PISTA.yPiano ?? -0.03;
  const zPalco = zPod + 0.45, profPalco = 2.3;
  const RT = 0.34;            // raggio dei tappi giganti
  const FW = 0.96, FH = 0.64; // bandiere

  let att = null;             // cerimonia in corso o rimasta in scena
  let gruppo = null;

  // --- costruzione della scena della cerimonia ------------------------------
  function costruisci(podio) {
    gruppo = new THREE.Group();
    gruppo.name = 'premiazione';
    radice.add(gruppo);
    const matBianco = new THREE.MeshStandardMaterial({ color: '#f5f2ea', roughness: 0.7 });
    const matPalo = new THREE.MeshStandardMaterial({ color: '#dfe3e8', roughness: 0.25, metalness: 0.9 });
    const hPalco = yBase - yPavimento;
    const palco = new THREE.Mesh(new THREE.BoxGeometry(4.0, hPalco, profPalco), new THREE.MeshStandardMaterial({ color: '#1c2a44', roughness: 0.8 }));
    palco.position.set(0, yPavimento + hPalco / 2, zPalco);
    palco.receiveShadow = true;
    const pedana = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.02, profPalco), new THREE.MeshStandardMaterial({ color: '#b3122e', roughness: 0.95 }));
    pedana.position.set(0, yBase + 0.01, zPalco);
    pedana.receiveShadow = true;
    // fascia dorata sul bordo del palco
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(4.02, 0.08, 0.02), new THREE.MeshStandardMaterial({ color: ORO, metalness: 1, roughness: 0.3 }));
    fascia.position.set(0, yBase - 0.06, zPalco - profPalco / 2 - 0.005);
    gruppo.add(palco, pedana, fascia);
    const posti = podio.filter((p) => GRADINI[p.posto]);
    const voci = [];
    for (const n of [1, 2, 3]) {
      if (n === 3 && !posti.some((p) => p.posto === 3)) continue; // in due: solo primo e secondo gradino
      const G = GRADINI[n];
      const tex = texturaGradino(n, G.col);
      const mats = [matBianco, matBianco, matBianco, matBianco, matBianco, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 })];
      // la faccia -z del box è l'indice 5: numero verso il pubblico
      const b = new THREE.Mesh(new THREE.BoxGeometry(1.0, G.h, 0.9), mats);
      b.position.set(G.x, yBase + 0.02 + G.h / 2, zPod);
      b.castShadow = b.receiveShadow = true;
      gruppo.add(b);
    }
    for (const p of posti) {
      const G = GRADINI[p.posto], P = PALI[p.posto];
      const { gruppo: gt, tappo } = creaTappoGigante(p, RT);
      // parte da terra, davanti al podio
      const da = new THREE.Vector3(G.x * 1.5, yBase + 0.02 + RT, zPod - 0.62);
      const a = new THREE.Vector3(G.x, yBase + 0.02 + G.h + RT, zPod - 0.05);
      gt.position.copy(da);
      gt.visible = false;
      gruppo.add(gt);
      // pennone e bandiera
      const palo = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, P.h, 10), matPalo);
      palo.position.set(P.x, yBase + P.h / 2, zPali);
      const pomo = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), new THREE.MeshStandardMaterial({ color: ORO, metalness: 1, roughness: 0.25 }));
      pomo.position.set(P.x, yBase + P.h + 0.04, zPali);
      gruppo.add(palo, pomo);
      const geo = new THREE.PlaneGeometry(FW, FH, 16, 1).translate(FW / 2, 0, 0);
      const ftex = new THREE.CanvasTexture(canvasBandiera(p)); ftex.colorSpace = THREE.SRGBColorSpace;
      const band = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: ftex, side: THREE.DoubleSide, roughness: 0.85 }));
      band.rotation.y = Math.PI; // si apre verso destra guardando dal lancio
      const yBasso = yBase + 0.3 + FH / 2, yAlto = yBase + P.h - FH / 2 - 0.06;
      band.position.set(P.x - 0.03, yBasso, zPali);
      band.castShadow = true;
      gruppo.add(band);
      voci.push({ p, gt, tappo, da, a, band, geo, base: geo.attributes.position.array.slice(), yBasso, yAlto, atterrato: false });
    }
    // coriandoli (cadono sul podio)
    const N = bassa ? 160 : 360;
    const cori = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.045, 0.07),
      new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }), N);
    cori.frustumCulled = false; cori.count = 0;
    gruppo.add(cori);
    // fuochi d'artificio: un solo Points con tutte le scintille
    const NF = bassa ? 50 : 110, SCOPPI = bassa ? 5 : 8;
    const geoF = new THREE.BufferGeometry();
    const posF = new Float32Array(NF * SCOPPI * 3), colF = new Float32Array(NF * SCOPPI * 3);
    geoF.setAttribute('position', new THREE.BufferAttribute(posF, 3).setUsage(THREE.DynamicDrawUsage));
    geoF.setAttribute('color', new THREE.BufferAttribute(colF, 3).setUsage(THREE.DynamicDrawUsage));
    const fuochi = new THREE.Points(geoF, new THREE.PointsMaterial({ size: 0.5, map: puntoTondo(), vertexColors: true, transparent: true,
      depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }));
    fuochi.frustumCulled = false;
    gruppo.add(fuochi);
    return { voci, cori, N, coriandoli: [], fuochi, posF, colF, NF, SCOPPI, scoppi: [], iScoppio: 0 };
  }

  function togli() {
    if (!gruppo) return;
    radice.remove(gruppo);
    gruppo.traverse((o) => {
      o.geometry?.dispose?.();
      const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      ms.forEach((m) => { m.map?.dispose(); m.dispose(); });
    });
    att?.s?.voci.forEach((v) => v.tappo?.dispose?.());
    gruppo = null;
    att = null;
  }

  // --- effetti ----------------------------------------------------------------
  function lanciaCoriandoli(s, n, { alto = true } = {}) {
    const cols = ['#ffe14a', '#ff3b2f', '#3dff6e', '#4fb6ff', '#ffffff', '#d07bff', ORO];
    for (let i = 0; i < n; i++) {
      if (s.coriandoli.length >= s.N) s.coriandoli.shift();
      const x = (Math.random() - 0.5) * 3.6, z = zPod + (Math.random() - 0.5) * 1.8;
      s.coriandoli.push(alto
        ? { x, y: yBase + 3.0 + Math.random() * 1.5, z, vx: (Math.random() - 0.5) * 0.3, vy: -0.2, vz: 0, t: 0, vita: 6 + Math.random() * 3,
          rx: Math.random() * 6, ry: Math.random() * 6, vr: 3 + Math.random() * 6, col: new THREE.Color(cols[i % cols.length]) }
        : { x: (Math.random() < 0.5 ? -1.9 : 1.9), y: yBase + 0.2, z: zPod - 0.6, vx: 0, vy: 3.5 + Math.random() * 1.5, vz: (Math.random() - 0.2) * 0.8,
          t: 0, vita: 6, rx: Math.random() * 6, ry: Math.random() * 6, vr: 4 + Math.random() * 8, col: new THREE.Color(cols[i % cols.length]) });
      const q = s.coriandoli[s.coriandoli.length - 1];
      if (!alto) q.vx = -Math.sign(q.x) * (0.4 + Math.random() * 0.8);
    }
  }
  const mQ = new THREE.Matrix4(), qQ = new THREE.Quaternion(), eQ = new THREE.Euler(), vQ = new THREE.Vector3(), sQ = new THREE.Vector3(1, 1, 1);
  function aggiornaCoriandoli(s, dt) {
    let j = 0;
    for (let i = s.coriandoli.length - 1; i >= 0; i--) {
      const q = s.coriandoli[i];
      q.t += dt;
      if (q.t > q.vita) { s.coriandoli.splice(i, 1); continue; }
      q.vy = Math.max(q.vy - 3 * dt, -0.45);
      q.vx *= 0.99;
      q.x += (q.vx + Math.sin(q.t * 2 + q.rx) * 0.15) * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      const suolo = Math.abs(q.x) < 2 && Math.abs(q.z - zPalco) < profPalco / 2 ? yBase + 0.03 : yPavimento + 0.03;
      if (q.y < suolo) { q.y = suolo; q.vy = 0; q.vx = 0; q.vz = 0; q.vr = 0; }
      q.rx += q.vr * dt; q.ry += q.vr * 0.6 * dt;
    }
    for (const q of s.coriandoli) {
      eQ.set(q.rx, q.ry, 0); qQ.setFromEuler(eQ); vQ.set(q.x, q.y, q.z);
      s.cori.setMatrixAt(j, mQ.compose(vQ, qQ, sQ)); s.cori.setColorAt(j, q.col); j++;
    }
    s.cori.count = j;
    s.cori.instanceMatrix.needsUpdate = true;
    if (s.cori.instanceColor) s.cori.instanceColor.needsUpdate = true;
  }
  const cF = new THREE.Color();
  function scoppia(s) {
    const k = s.iScoppio++ % s.SCOPPI;
    const c = new THREE.Vector3((Math.random() - 0.5) * 6, yBase + 4.6 + Math.random() * 2.4, PISTA.zMuro + 9 + Math.random() * 4);
    const cols = [COLORI_FUOCHI[Math.floor(Math.random() * COLORI_FUOCHI.length)], COLORI_FUOCHI[Math.floor(Math.random() * COLORI_FUOCHI.length)]];
    const v = 3.2 + Math.random() * 1.8;
    const ps = [];
    for (let i = 0; i < s.NF; i++) {
      // direzioni uniformi sulla sfera
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u);
      const vv = v * (0.85 + Math.random() * 0.3);
      ps.push({ vx: Math.cos(a) * r * vv, vy: u * vv, vz: Math.sin(a) * r * vv, col: new THREE.Color(cols[i % 2]).multiplyScalar(1.7) });
    }
    s.scoppi[k] = { c, ps, t: 0 };
  }
  function aggiornaFuochi(s, dt) {
    for (let k = 0; k < s.SCOPPI; k++) {
      const b = s.scoppi[k];
      for (let i = 0; i < s.NF; i++) {
        const o = (k * s.NF + i) * 3;
        if (!b) { s.colF[o] = s.colF[o + 1] = s.colF[o + 2] = 0; continue; }
        const p = b.ps[i];
        const tt = b.t, smorza = (1 - Math.exp(-1.6 * tt)) / 1.6; // resistenza dell'aria
        s.posF[o] = b.c.x + p.vx * smorza;
        s.posF[o + 1] = b.c.y + p.vy * smorza - 0.9 * tt * tt;
        s.posF[o + 2] = b.c.z + p.vz * smorza;
        const luce = tt < 0.08 ? 1.6 : Math.max(0, 1 - (tt - 0.08) / 1.6) * (0.75 + 0.25 * Math.sin(tt * 40 + i));
        cF.copy(p.col).multiplyScalar(luce);
        s.colF[o] = cF.r; s.colF[o + 1] = cF.g; s.colF[o + 2] = cF.b;
      }
      if (b) { b.t += dt; if (b.t > 1.9) s.scoppi[k] = null; }
    }
    s.fuochi.geometry.attributes.position.needsUpdate = true;
    s.fuochi.geometry.attributes.color.needsUpdate = true;
  }

  // --- camera -----------------------------------------------------------------
  const centro = new THREE.Vector3(0, yBase + 1.25, zPod + 0.5);
  function posaOrbita(f, pos, guarda) {
    const fovV = THREE.MathUtils.degToRad(camera?.fov ?? 50), asp = camera?.aspect ?? 1;
    const tanH = Math.tan(fovV / 2) * asp;
    const r = Math.max(4, 1.9 / tanH);                    // tutto il podio in larghezza, anche in verticale
    const amp = Math.min(0.55, 1.5 / r);                  // senza entrare negli spalti (iniziano a |x| = 2 m)
    const th = -amp + 2 * amp * f;
    pos.set(Math.sin(th) * r, yBase + 1.55, zPod - Math.cos(th) * r);
    guarda.copy(centro);
  }

  // --- ciclo ------------------------------------------------------------------
  function avvia({ podio = [], durata, cue } = {}) {
    if (att) togli();
    const D = Math.max(5, (durata ?? 14000) / 1000);
    let risolvi;
    const promessa = new Promise((r) => { risolvi = r; });
    att = { pronto: false, t: 0, D, cue, risolvi, finito: false, promessa, podio };
    const a = att;
    caricaTappi.then(() => {
      if (att !== a) return;
      const ordinati = [...podio].filter((p) => p && p.posto >= 1 && p.posto <= 3).sort((x, y) => y.posto - x.posto); // 3, 2, 1
      a.s = costruisci(ordinati);
      const salto = Math.min(0.85, D * 0.06);
      const inizi = [0.07, 0.13, 0.2].slice(3 - ordinati.length).map((x) => x * D);
      a.salti = a.s.voci.map((v, i) => ({ v, t0: inizi[i], dur: salto }));
      a.tPodio = (inizi[inizi.length - 1] ?? 0.2 * D) + salto;
      a.tBandiere = a.tPodio + 0.03 * D;
      a.tFineBandiere = 0.92 * D;
      a.prossimoFuoco = a.tPodio;
      a.fatti = new Set();
      a.pos0 = camera ? camera.position.clone() : new THREE.Vector3();
      a.guarda0 = new THREE.Vector3();
      if (camera) camera.getWorldDirection(a.guarda0).multiplyScalar(5).add(a.pos0);
      a.pronto = true;
      arena?.pubblico?.esulta(1);
      arena?.tabellone?.interrompi?.();
      a.s.voci.forEach((v) => { v.band.position.y = v.yBasso; });
    });
    promessa.salta = salta;
    return promessa;
  }

  function chiama(a, nome) {
    try { a.cue?.(nome); } catch (e) { console.warn('ambiente: cue premiazione', e); }
  }

  /** Aggiorna; se la cerimonia guida la camera scrive posizione e punto guardato e ritorna true. */
  function aggiorna(dt, pos, guarda) {
    const a = att;
    if (!a || !a.pronto) return false;
    const s = a.s;
    aggiornaCoriandoli(s, dt);
    aggiornaFuochi(s, dt);
    // bandiere che sventolano
    for (const v of s.voci) {
      const arr = v.geo.attributes.position.array;
      for (let i = 0; i < arr.length; i += 3) {
        const x = v.base[i];
        arr[i + 2] = v.base[i + 2] + Math.sin(x * 7 - a.t * 6) * 0.06 * (x / FW);
        arr[i + 1] = v.base[i + 1] - (x / FW) * 0.04 * (1 + Math.sin(a.t * 2));
      }
      v.geo.attributes.position.needsUpdate = true;
      v.geo.computeVertexNormals();
    }
    if (a.finito) return false;
    a.t += dt;
    const t = a.t;
    // salti dei tappi sui gradini: il primo per ultimo
    for (const sa of a.salti) {
      const v = sa.v, p = (t - sa.t0) / sa.dur;
      if (p < 0) continue;
      v.gt.visible = true;
      if (p < 1) {
        const k = easeIO(p);
        v.gt.position.lerpVectors(v.da, v.a, k);
        v.gt.position.y += Math.sin(Math.PI * p) * (0.9 + (v.a.y - v.da.y) * 0.5);
        v.gt.rotation.y = (1 - k) * Math.PI * 4;
      } else {
        if (!v.atterrato) {
          v.atterrato = true;
          lanciaCoriandoli(s, v.p.posto === 1 ? 90 : 25, { alto: false });
          arena?.pubblico?.applaude(1);
        }
        // atterraggio con un piccolo rimbalzo, poi oscilla piano
        const q = t - sa.t0 - sa.dur;
        v.gt.position.copy(v.a);
        v.gt.position.y += Math.abs(Math.sin(q * 10)) * 0.12 * Math.exp(-q * 5);
        v.gt.rotation.y = Math.sin(q * 1.3) * (v.p.posto === 1 ? 0.35 : 0.2);
      }
    }
    const momento = (nome, quando, f) => { if (t >= quando && !a.fatti.has(nome)) { a.fatti.add(nome); f?.(); chiama(a, nome); } };
    momento('podio', a.tPodio, () => {
      const primo = a.podio.find((p) => p.posto === 1);
      arena?.tabellone?.evento?.({ tipo: 'campione', titolo: 'CAMPIONE', giocatore: primo, sottotitolo: primo?.nome, punti: primo?.punti,
        durata: Math.max(1000, (a.D - a.tPodio) * 1000) });
      arena?.pubblico?.esulta(1);
      lanciaCoriandoli(s, bassa ? 120 : 260);
    });
    momento('bandiere', a.tBandiere);
    // bandiere che salgono durante l'inno
    const kb = easeIO((t - a.tBandiere) / (a.tFineBandiere - a.tBandiere));
    if (t >= a.tBandiere) for (const v of s.voci) v.band.position.y = v.yBasso + (v.yAlto - v.yBasso) * kb;
    // pubblico in piedi per tutta la cerimonia
    if (t > a.tPodio && Math.floor(t) !== Math.floor(t - dt)) arena?.pubblico?.esulta(0.9);
    if (t > 0.62 * a.D && !a.fatti.has('coriandoli2')) { a.fatti.add('coriandoli2'); lanciaCoriandoli(s, bassa ? 100 : 220); }
    // fuochi d'artificio
    if (t >= a.prossimoFuoco && t < 0.96 * a.D) {
      scoppia(s);
      chiama(a, 'fuochi');
      a.prossimoFuoco = t + (bassa ? 1.1 : 0.7) + Math.random() * 0.7;
    }
    // camera: dal punto in cui era entra in orbita, poi gira lenta
    if (camera) {
      posaOrbita(Math.min(1, t / a.D), pos, guarda);
      const k = ease(t / 1.4);
      pos.lerpVectors(a.pos0, pos, k);
      guarda.lerpVectors(a.guarda0, guarda, k);
    }
    if (t >= a.D) {
      a.finito = true;
      chiama(a, 'fine');
      a.risolvi({ saltata: false });
      return false;
    }
    return true;
  }

  function salta() {
    const a = att;
    if (!a) return;
    const giaFinita = a.finito;
    togli();
    arena?.tabellone?.interrompi?.();
    if (!giaFinita) a.risolvi({ saltata: true });
    return true;
  }

  return {
    avvia, aggiorna, salta, togli,
    get attiva() { return !!att && !att.finito; },
    get inScena() { return !!gruppo; },
  };
}
