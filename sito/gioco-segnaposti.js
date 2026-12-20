// Segnaposti del thread gameplay: stessa interfaccia descritta in docs/gioco.md.
// gioco.js li usa solo se il modulo vero (ambiente.js, fisica.js, ...) manca o non ha gli export attesi.
import * as THREE from 'three';

// ---------- ambiente ----------
export function creaAmbiente(scene, { lunghezza = 4, larghezza = 0.6 } = {}) {
  scene.background = new THREE.Color(0x8fc6e8);
  scene.fog = new THREE.Fog(0x8fc6e8, 6, 18);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a6a40, 1.2));
  const sole = new THREE.DirectionalLight(0xffffff, 2);
  sole.position.set(1.5, 4, -1);
  sole.castShadow = true;
  sole.shadow.mapSize.set(2048, 2048);
  Object.assign(sole.shadow.camera, { left: -1.5, right: 1.5, top: 3, bottom: -3, near: 0.5, far: 10 });
  sole.target.position.set(0, 0, lunghezza / 2);
  scene.add(sole, sole.target);

  const sabbia = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshStandardMaterial({ color: 0xe3c88f, roughness: 1 }));
  sabbia.rotation.x = -Math.PI / 2; sabbia.position.set(0, -0.04, lunghezza / 2); sabbia.receiveShadow = true;
  scene.add(sabbia);

  const pista = new THREE.Mesh(new THREE.BoxGeometry(larghezza, 0.04, lunghezza + 0.6),
    new THREE.MeshStandardMaterial({ color: 0xc9a36b, roughness: 0.6 }));
  pista.position.set(0, -0.02, lunghezza / 2 - 0.3); pista.receiveShadow = true;
  scene.add(pista);

  const riga = (z, colore, spessore = 0.008) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(larghezza, spessore), new THREE.MeshBasicMaterial({ color: colore }));
    m.rotation.x = -Math.PI / 2; m.position.set(0, 0.0005, z); scene.add(m);
  };
  riga(0, 0xffffff, 0.012);
  for (let z = 1; z < lunghezza; z += 1) riga(z, 0x8a6a40, 0.004);

  const muro = new THREE.Mesh(new THREE.BoxGeometry(larghezza + 0.1, 0.12, 0.06),
    new THREE.MeshStandardMaterial({ color: 0xb2382c, roughness: 0.8 }));
  muro.position.set(0, 0.04, lunghezza + 0.03); muro.castShadow = muro.receiveShadow = true;
  scene.add(muro);
  return { zMuro: lunghezza, larghezza, lunghezza };
}

// ---------- tappi ----------
export const TIPI_TAPPO = [
  { id: 'rosso', nome: 'Rosso classico', colore: '#d62828' },
  { id: 'oro', nome: 'Oro', colore: '#e9b44c' },
  { id: 'verde', nome: 'Verde birra', colore: '#2a9d4b' },
  { id: 'blu', nome: 'Blu', colore: '#2864d6' },
  { id: 'argento', nome: 'Argento', colore: '#c9ced6' },
  { id: 'nero', nome: 'Nero', colore: '#2b2b2b' },
];

// Bandiere semplificate (strisce), solo finché tappi.js non porta le sue.
export const STATI = [
  ['IT', 'Italia', 'v', '#009246,#ffffff,#ce2b37'], ['FR', 'Francia', 'v', '#0055a4,#ffffff,#ef4135'],
  ['DE', 'Germania', 'o', '#000000,#dd0000,#ffce00'], ['ES', 'Spagna', 'o', '#aa151b,#f1bf00,#f1bf00,#aa151b'],
  ['BE', 'Belgio', 'v', '#000000,#fdda24,#ef3340'], ['IE', 'Irlanda', 'v', '#169b62,#ffffff,#ff883e'],
  ['NL', 'Paesi Bassi', 'o', '#ae1c28,#ffffff,#21468b'], ['AT', 'Austria', 'o', '#ed2939,#ffffff,#ed2939'],
  ['RU', 'Russia', 'o', '#ffffff,#0039a6,#d52b1e'], ['PL', 'Polonia', 'o', '#ffffff,#dc143c'],
  ['UA', 'Ucraina', 'o', '#0057b7,#ffd700'], ['HU', 'Ungheria', 'o', '#ce2939,#ffffff,#477050'],
  ['RO', 'Romania', 'v', '#002b7f,#fcd116,#ce1126'], ['BG', 'Bulgaria', 'o', '#ffffff,#00966e,#d62612'],
  ['EE', 'Estonia', 'o', '#0072ce,#000000,#ffffff'], ['LT', 'Lituania', 'o', '#fdb913,#006a44,#c1272d'],
  ['NG', 'Nigeria', 'v', '#008751,#ffffff,#008751'], ['ML', 'Mali', 'v', '#14b53a,#fcd116,#ce1126'],
  ['CI', "Costa d'Avorio", 'v', '#f77f00,#ffffff,#009e60'], ['CO', 'Colombia', 'o', '#fcd116,#fcd116,#003893,#ce1126'],
  ['AR', 'Argentina', 'o', '#74acdf,#ffffff,#74acdf'], ['PE', 'Perù', 'v', '#d91023,#ffffff,#d91023'],
  ['JP', 'Giappone', 'c', '#ffffff,#bc002d'], ['BD', 'Bangladesh', 'c', '#006a4e,#f42a41'],
].map(([codice, nome, forma, colori]) => ({ codice, nome, forma, colori: colori.split(',') }));

export function disegnaBandiera(codice, w = 96, h = 64) {
  const st = STATI.find(s => s.codice === codice) || STATI[0];
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const x = cv.getContext('2d'), n = st.colori.length;
  if (st.forma === 'c') {
    x.fillStyle = st.colori[0]; x.fillRect(0, 0, w, h);
    x.fillStyle = st.colori[1]; x.beginPath(); x.arc(w / 2, h / 2, h * 0.3, 0, 7); x.fill();
  } else st.colori.forEach((c, i) => {
    x.fillStyle = c;
    if (st.forma === 'v') x.fillRect(i * w / n, 0, w / n + 1, h); else x.fillRect(0, i * h / n, w, h / n + 1);
  });
  return cv;
}

export function creaTappo(opz) {
  if (typeof opz === 'string') opz = { variante: opz };
  opz = opz || {};
  const tipo = TIPI_TAPPO.find(t => t.id === opz.variante) || TIPI_TAPPO[0];
  const raggio = 0.0135, altezza = 0.006;
  const mat = new THREE.MeshStandardMaterial({ color: tipo.colore, metalness: 0.7, roughness: 0.35 });
  const g = new THREE.Group();
  // gonna con 21 pieghe
  const gonna = new THREE.Mesh(new THREE.CylinderGeometry(raggio, raggio * 1.04, altezza, 21, 1, true), mat);
  gonna.position.y = altezza / 2;
  const top = new THREE.Mesh(new THREE.CircleGeometry(raggio * 0.98, 32), mat);
  top.rotation.x = -Math.PI / 2; top.position.y = altezza;
  const tex = opz.bandiera ? new THREE.CanvasTexture(disegnaBandiera(opz.bandiera)) : null;
  if (tex) tex.colorSpace = THREE.SRGBColorSpace;
  const logo = new THREE.Mesh(new THREE.CircleGeometry(raggio * 0.8, 24), new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex, metalness: 0.2, roughness: 0.5 }));
  logo.rotation.x = -Math.PI / 2; logo.position.y = altezza + 0.0002;
  g.add(gonna, top, logo);
  g.traverse(o => { o.castShadow = true; });
  return { mesh: g, raggio, altezza, massa: 0.0025, tipo };
}

// ---------- fisica (2D semplice sul piano della pista) ----------
export const DUREZZE_ELASTICO = [
  { id: 1, nome: 'Morbido', f: 0.85 }, { id: 2, nome: 'Leggero', f: 0.92 }, { id: 3, nome: 'Medio', f: 1 },
  { id: 4, nome: 'Duro', f: 1.1 }, { id: 5, nome: 'Durissimo', f: 1.22 },
];
export function creaFisica({ zMuro = 4, larghezza = 0.6 } = {}) {
  const corpi = new Map();
  const ATTRITO = 3.5;          // decelerazione m/s²
  const V_MIN = 0.8, V_MAX = 7; // velocità dell'elastico
  const RIMBALZO_MURO = 0.35, RIMBALZO_TAPPI = 0.8;
  return {
    aggiungi(id, { raggio, massa, x = 0, z = 0 }) {
      corpi.set(id, { x, z, y: 0, vx: 0, vz: 0, vy: 0, r: raggio, m: massa, rotY: Math.random() * 6, spin: 0, fermo: true, fuori: false });
    },
    rimuovi(id) { corpi.delete(id); },
    svuota() { corpi.clear(); },
    impostaElastico(id, durezza) { const c = corpi.get(id); if (c) c.durezza = durezza; },
    lancia(id, { tensione, angolo, durezza }) {
      const c = corpi.get(id); if (!c) return;
      const f = (DUREZZE_ELASTICO.find(d => d.id === Number(durezza ?? c.durezza ?? 3)) || DUREZZE_ELASTICO[2]).f;
      const v = (V_MIN + Math.max(0, Math.min(1, tensione)) * (V_MAX - V_MIN)) * f;
      c.vx = Math.sin(angolo) * v; c.vz = Math.cos(angolo) * v; c.spin = (Math.random() - 0.5) * 30; c.fermo = false;
    },
    passo(dt) {
      const N = 8, h = Math.min(dt, 0.05) / N, lista = [...corpi.values()];
      for (let k = 0; k < N; k++) {
        for (const c of lista) {
          if (c.fuori) { if (c.y > -0.3) { c.vy -= 9.8 * h; c.y += c.vy * h; c.x += c.vx * h; c.z += c.vz * h; } continue; }
          if (c.fermo) continue;
          const v = Math.hypot(c.vx, c.vz);
          const nv = Math.max(0, v - ATTRITO * h);
          if (nv < 0.01) { c.vx = c.vz = 0; c.fermo = true; continue; }
          c.vx *= nv / v; c.vz *= nv / v; c.spin *= 0.995;
          c.x += c.vx * h; c.z += c.vz * h; c.rotY += c.spin * h;
          if (c.z + c.r > zMuro) { c.z = zMuro - c.r; c.vz = -Math.abs(c.vz) * RIMBALZO_MURO; c.vx *= 0.8; }
          if (Math.abs(c.x) > larghezza / 2) { c.fuori = true; c.fermo = true; }
        }
        for (let i = 0; i < lista.length; i++) for (let j = i + 1; j < lista.length; j++) {
          const a = lista[i], b = lista[j];
          if (a.fuori || b.fuori) continue;
          const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), min = a.r + b.r;
          if (d === 0 || d >= min) continue;
          const nx = dx / d, nz = dz / d, sov = (min - d) / 2;
          a.x -= nx * sov; a.z -= nz * sov; b.x += nx * sov; b.z += nz * sov;
          const rel = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
          if (rel >= 0) continue;
          const imp = -(1 + RIMBALZO_TAPPI) * rel / (1 / a.m + 1 / b.m);
          a.vx -= imp * nx / a.m; a.vz -= imp * nz / a.m; b.vx += imp * nx / b.m; b.vz += imp * nz / b.m;
          a.fermo = b.fermo = false;
        }
      }
    },
    stato(id) {
      const c = corpi.get(id); if (!c) return null;
      return { x: c.x, y: c.y, z: c.z, rotX: 0, rotY: c.rotY, rotZ: 0, fermo: c.fermo && (!c.fuori || c.y <= -0.3), fuori: c.fuori };
    },
    tuttiFermi() { return [...corpi.keys()].every(id => this.stato(id).fermo); },
  };
}

// ---------- bot ----------
export const LIVELLI_BOT = [
  { id: 'facile', nome: 'Principiante' },
  { id: 'medio', nome: 'Intermedio' },
  { id: 'difficile', nome: 'Esperto' },
  { id: 'campione', nome: 'Campione' },
];
const ERRORE = { facile: [0.12, 0.12], medio: [0.06, 0.06], difficile: [0.03, 0.03], campione: [0.012, 0.012] };
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 0.5;

export function creaBot(livelloId) {
  if (typeof livelloId === 'object' && livelloId) livelloId = livelloId.livello;
  const livello = LIVELLI_BOT.find(l => l.id === livelloId) || LIVELLI_BOT[1];
  const [eT, eA] = ERRORE[livello.id];
  return {
    nome: 'Bot ' + livello.nome, livello: livello.id,
    scegliLancio({ zMuro, tappi }) {
      // tarato sulla fisica segnaposto: d = v² / (2·3.5)
      const r = tappi[0]?.raggio ?? 0.0135;
      const v = Math.sqrt(2 * 3.5 * (zMuro - r - 0.005));
      const tensione = (v - 0.8) / (7 - 0.8);
      return { tensione: Math.max(0, Math.min(1, tensione + gauss() * eT)), angolo: gauss() * eA, durezza: 3 };
    },
  };
}

// ---------- classifiche ----------
const CHIAVE = 'tappi-segnaposto-partite';
const leggi = () => { try { return JSON.parse(localStorage.getItem(CHIAVE)) || []; } catch { return []; } };
export function registraLancio() {}
export function registraPartita(e) {
  const p = leggi(); p.push(e);
  try { localStorage.setItem(CHIAVE, JSON.stringify(p.slice(-200))); } catch {}
}
export function mostraClassifica(el) {
  const vittorie = {};
  for (const p of leggi()) vittorie[p.vincitore] = (vittorie[p.vincitore] || 0) + 1;
  const righe = Object.entries(vittorie).sort((a, b) => b[1] - a[1]);
  el.replaceChildren();
  const h = document.createElement('p');
  h.textContent = righe.length ? 'Vittorie per giocatore (classifica provvisoria)' : 'Nessuna partita giocata finora.';
  el.append(h);
  for (const [nome, n] of righe) {
    const r = document.createElement('div'); r.className = 'riga';
    r.textContent = `${nome}: ${n}`; el.append(r);
  }
}
