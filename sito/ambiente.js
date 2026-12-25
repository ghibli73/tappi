// ambiente.js — Ambiente 3D del gioco dei tappi corona.
// Scena, pista dritta, muro finale, zona di lancio con elastico, luci, telecamera.
// Convenzioni: unità SI (metri), asse Y verso l'alto, pista lungo +Z,
// linea di lancio a z = 0, faccia del muro finale a z = PISTA.zMuro.
// Il piano della pista è a y = 0.
// Interfaccia documentata in docs/ambiente.md.

import * as THREE from 'three';
import { creaArena } from './ambiente-arena.js';
import { TEMI, ARENE } from './ambiente-temi.js';
import { creaLogo3D, creaParticelle } from './ambiente-intro.js';
import { generaTavola } from './ambiente-tavola.js';
export { FASCE_PUNTI } from './ambiente-tavola.js';
import { creaEffetti } from './ambiente-effetti.js';
import { creaPremiazione, creaTappoGigante, caricaTappi } from './ambiente-premiazione.js';

// ---------------------------------------------------------------------------
// Dimensioni (metri)
// ---------------------------------------------------------------------------
// Valori predefiniti: larghezza e lunghezza si cambiano con le opzioni di creaAmbiente.
export const PISTA = Object.freeze({
  larghezza: 0.6,          // larghezza utile fra le sponde (x da -0.3 a +0.3)
  zInizio: -0.6,           // fondo della zona di lancio (dietro la linea)
  zLancio: 0,              // linea di lancio
  zMuro: 3.0,              // faccia interna del muro finale (= lunghezza)
  lunghezza: 3.0,          // dalla linea di lancio al muro (tavola di gioco da 3 m)
  altezzaSponde: 0.04,     // sponde robuste: reggono i rimbalzi
  spessoreSponde: 0.04,
  spessoreMuro: 0.10,
  altezzaMuro: 0.14,
  spessoreBase: 0.03,      // spessore della tavola della pista (sotto y = 0)
  materiale: 'legno',      // superficie della tavola (per suoni e attriti)
  materialeMuro: 'gomma',  // parete di fondo: paracolpi di gomma, il tappo rimbalza
  materialeSponde: 'legno massello',
});

export const ELASTICO = Object.freeze({
  xPali: 0.14,             // pali a x = ±0.14
  zPali: 0,                // sulla linea di lancio
  raggioPali: 0.008,
  altezzaPali: 0.05,
  yElastico: 0.003,        // altezza dell'elastico (metà altezza di un tappo, 6 mm)
  allungamentoMax: 0.45,   // fin dove ha senso tirarlo indietro (z = -0.45)
});

// ---------------------------------------------------------------------------
// Legni della tavola: cambiano colore, venature e nodi (solo aspetto)
// ---------------------------------------------------------------------------
export const LEGNI = Object.freeze([
  { id: 'acero',    nome: 'Acero',    base: '#e3c79a', vena: [150, 105, 55],  sponda: '#8a5a34', venature: 110, ondulazione: 4,  nodi: 1 },
  { id: 'faggio',   nome: 'Faggio',   base: '#dcae7e', vena: [140, 80, 40],   sponda: '#7a4a2a', venature: 150, ondulazione: 5,  nodi: 2 },
  { id: 'rovere',   nome: 'Rovere',   base: '#c99f6a', vena: [105, 70, 35],   sponda: '#5e3c20', venature: 190, ondulazione: 8,  nodi: 4 },
  { id: 'pino',     nome: 'Pino',     base: '#e8c88f', vena: [170, 105, 45],  sponda: '#9a6a3a', venature: 70,  ondulazione: 12, nodi: 9 },
  { id: 'ciliegio', nome: 'Ciliegio', base: '#b8754a', vena: [110, 50, 25],   sponda: '#5a2a16', venature: 130, ondulazione: 6,  nodi: 2 },
  { id: 'noce',     nome: 'Noce',     base: '#7d5638', vena: [50, 30, 15],    sponda: '#3a2414', venature: 170, ondulazione: 10, nodi: 3 },
  // campi speciali (stessi id di MATERIALI_SPECIALI in fisica.js): sbloccabili come premi
  { id: 'rovinato', nome: 'Legno marcio', famiglia: 'legno', creepy: true, base: '#7a6a58', vena: [40, 32, 25], sponda: '#2e2620', venature: 220, ondulazione: 14, nodi: 14,
    fuga: 0.004, profonditaFuga: 0.002, inchiostro: 'rgba(120,20,15,0.55)', speciale: true },
  { id: 'rame',  nome: 'Rame',  famiglia: 'metallo', rgb: [196, 110, 66], rgbChiaro: [255, 190, 140], rgbScuro: [110, 50, 25], martellato: true, rivetti: true, lastra: 1.0, assi: 2,
    sponda: '#8a4a28', metallo: 0.6, ruvido: 95, coloreFuga: 'rgba(60,25,10,0.9)', speciale: true },
  { id: 'oro',   nome: 'Oro',   famiglia: 'metallo', rgb: [240, 196, 84], rgbChiaro: [255, 246, 190], rgbScuro: [140, 95, 20], lastra: 1.5, assi: 3,
    sponda: '#c79a30', metallo: 0.6, ruvido: 70, coloreFuga: 'rgba(90,60,10,0.9)', inchiostro: 'rgba(90,50,0,0.6)', speciale: true },
  { id: 'latta', nome: 'Latta', famiglia: 'metallo', rgb: [180, 186, 192], rgbChiaro: [240, 244, 248], rgbScuro: [100, 104, 110], rivetti: true, lastra: 0.75, assi: 2,
    sponda: '#8e949a', metallo: 0.6, ruvido: 120, coloreFuga: 'rgba(40,42,46,0.9)', speciale: true },
  { id: 'marmo', nome: 'Marmo', famiglia: 'pietra', rgb: [236, 232, 224], rgbChiaro: [255, 255, 252], rgbScuro: [110, 110, 118], lastra: 0.6, assi: 2, fuga: 0.0015, profonditaFuga: 0.0005,
    sponda: '#5d5d63', ruvido: 45, coloreFuga: 'rgba(90,90,90,0.8)', speciale: true },
  { id: 'vetro', nome: 'Vetro', famiglia: 'vetro', rgb: [28, 62, 70], rgbChiaro: [190, 240, 250], rgbScuro: [8, 20, 24], lastra: 1.5, assi: 1, fuga: 0.001, profonditaFuga: 0.0003,
    sponda: '#1c3a40', ruvido: 18, coloreFuga: 'rgba(200,240,250,0.5)', inchiostro: 'rgba(220,250,255,0.55)', speciale: true },
  { id: 'ghiaccio', nome: 'Ghiaccio', famiglia: 'ghiaccio', rgb: [196, 226, 240], rgbChiaro: [255, 255, 255], rgbScuro: [120, 170, 200], giunte: false,
    sponda: '#9fc6dc', ruvido: 30, inchiostro: 'rgba(30,60,110,0.55)', speciale: true },
  { id: 'feltro', nome: 'Panno da biliardo', famiglia: 'tessuto', rgb: [22, 110, 60], rgbChiaro: [80, 170, 110], rgbScuro: [10, 60, 30], giunte: false, varia: 0.03,
    sponda: '#5a3520', ruvido: 245, inchiostro: 'rgba(240,240,220,0.6)', speciale: true },
]);
/** Solo i campi speciali (premi da sbloccare). */
export const CAMPI_SPECIALI = Object.freeze(LEGNI.filter((l) => l.speciale).map((l) => l.id));
const legnoDaId = (id) => LEGNI.find((l) => l.id === id) ?? LEGNI[0];

// ---------------------------------------------------------------------------
// Texture generate su canvas (nessun file esterno)
// ---------------------------------------------------------------------------
function rumore(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function textureGomma() {
  const W = 1024, H = 256;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#1d1d1f';
  g.fillRect(0, 0, W, H);
  // grana fine della gomma
  const r = rumore(11);
  for (let i = 0; i < 9000; i++) {
    const v = 20 + r() * 30;
    g.fillStyle = `rgba(${v},${v},${v + 2},0.5)`;
    g.fillRect(r() * W, r() * H, 1 + r() * 2, 1 + r() * 2);
  }
  // nervature orizzontali del paracolpi
  for (let y = 24; y < H; y += 40) {
    g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(0, y, W, 6);
    g.fillStyle = 'rgba(255,255,255,0.06)'; g.fillRect(0, y + 6, W, 3);
  }
  // fascia bianca centrale (il "bersaglio")
  g.fillStyle = 'rgba(235,235,235,0.9)';
  g.fillRect(W / 2 - 10, 0, 20, H);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function textureEtichetta(testo, colore = '#ffffff', sfondo = 'rgba(20,20,20,0.75)') {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = sfondo;
  const r = 18;
  g.beginPath();
  g.roundRect(2, 2, 252, 60, r);
  g.fill();
  g.fillStyle = colore;
  g.font = 'bold 32px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(testo, 128, 34);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------------------------------------------------------------------------
// Helper geometrici
// ---------------------------------------------------------------------------
const ASSE_Y = new THREE.Vector3(0, 1, 0);
function posaSegmento(mesh, a, b) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = Math.max(dir.length(), 1e-5);
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.scale.set(1, len, 1);
  mesh.quaternion.setFromUnitVectors(ASSE_Y, dir.divideScalar(len));
}

function v3(p) {
  if (p instanceof THREE.Vector3) return p.clone();
  if (Array.isArray(p)) return new THREE.Vector3(p[0], p[1] ?? 0, p[2] ?? 0);
  return new THREE.Vector3(p.x ?? 0, p.y ?? 0, p.z ?? 0);
}

// ---------------------------------------------------------------------------
// Viste predefinite della telecamera
// ---------------------------------------------------------------------------
function calcolaViste(PISTA) {
  const L = PISTA.zMuro;
  return {
    lancio: { pos: [0, 0.32, -1.0],               guarda: [0, 0, L * 0.35] },
    pista:  { pos: [1.4, 1.9, -0.9],               guarda: [0, 0, L * 0.5] },
    muro:   { pos: [0.25, 0.55, L - 0.9],          guarda: [0, 0, L - 0.2] },
    alto:   { pos: [0, 1.1, L - 0.42],             guarda: [0, 0, L - 0.4] },
    arena:  { pos: [0, 1.7, -2.4],                guarda: [0, 0.8, L + 4] },
  };
}

/**
 * Applica al renderer le impostazioni con cui l'ambiente è pensato
 * (ombre morbide, tone mapping). Facoltativa.
 */
export function configuraRenderer(renderer) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  return renderer;
}


// ---------------------------------------------------------------------------
// Qualità grafica
// ---------------------------------------------------------------------------
const LIVELLI = ['bassa', 'media', 'alta'];
const DIM_OMBRA = { bassa: 1024, media: 2048, alta: 4096 };
const PR_MAX = { bassa: 1, media: 2, alta: 2.75 };

const PR_RISPARMIO = 1.35; // in risparmio energetico: sotto questa densità la differenza a occhio è piccola, i pixel da colorare quasi la metà
function applicaPixelRatio(renderer, q, risparmio = false) {
  if (!renderer || typeof devicePixelRatio === 'undefined') return;
  const pr = Math.min(devicePixelRatio || 1, PR_MAX[q] ?? 2, risparmio ? PR_RISPARMIO : Infinity);
  if (renderer.getPixelRatio() !== pr) {
    renderer.setPixelRatio(pr);
    const c = renderer.domElement;
    if (c?.clientWidth && c?.clientHeight) renderer.setSize(c.clientWidth, c.clientHeight, false);
  }
}

/** Livello consigliato per questo dispositivo: dalla GPU (WEBGL_debug_renderer_info), memoria e processori. */
export function stimaQualita(renderer) {
  let gpu = '';
  try {
    const gl = renderer?.getContext?.();
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    gpu = String((ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) || gl?.getParameter(gl.RENDERER) || '');
  } catch (e) { /* niente informazioni */ }
  let q = 'media';
  const adreno = gpu.match(/Adreno[^0-9]*(\d{3})/i), mali = gpu.match(/Mali-G(\d+)/i);
  if (/swiftshader|llvmpipe|software/i.test(gpu)) q = 'bassa';
  else if (adreno) { const n = +adreno[1]; q = n >= 730 ? 'alta' : n >= 640 ? 'media' : 'bassa'; }
  else if (/Immortalis/i.test(gpu)) q = 'alta';
  else if (mali) { const n = +mali[1]; q = n >= 710 ? 'alta' : n >= 76 && n < 100 ? 'media' : n >= 600 ? 'media' : 'bassa'; }
  else if (/PowerVR|Vivante|Tegra/i.test(gpu)) q = 'bassa';
  else if (/Apple|NVIDIA|GeForce|Radeon|RTX|Iris Xe/i.test(gpu)) q = 'alta';
  const mem = typeof navigator !== 'undefined' ? navigator.deviceMemory : undefined;
  const cpu = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : undefined;
  if (mem && mem <= 3) q = 'bassa';
  else if ((mem && mem <= 4) || (cpu && cpu <= 4)) q = q === 'alta' ? 'media' : q;
  return q;
}

// ---------------------------------------------------------------------------
// creaAmbiente
// ---------------------------------------------------------------------------
/**
 * Costruisce l'ambiente dentro una scena Three.js esistente.
 * Renderer e camera restano del chiamante (gioco.js).
 * @param {THREE.Scene} scene
 * @param {object} [opzioni]
 * @param {number}  [opzioni.lunghezza=3]       metri dalla linea di lancio al muro (zMuro = lunghezza)
 * @param {number}  [opzioni.larghezza=0.6]     metri fra le sponde
 * @param {THREE.Camera} [opzioni.camera]       se passata, l'ambiente la muove (viste e inseguimento) in aggiorna(dt)
 * @param {THREE.WebGLRenderer} [opzioni.renderer] facoltativo: serve solo per l'anisotropia delle texture
 * @param {boolean} [opzioni.ombre=true]
 * @param {boolean} [opzioni.decorazioni=true]  tavolo, bottiglie, cassa
 * @param {string}  [opzioni.vista='lancio']    vista iniziale della camera
 * @param {string}  [opzioni.legno='acero']     id del legno della tavola (vedi LEGNI)
 * @param {boolean|string} [opzioni.arena=true] ambientazione: 'spiaggia' (= true), 'stadio', 'piazza', 'montagna'; false = sala scura
 * @param {string}  [opzioni.qualita='media']   'bassa' (leggera), 'media' (normale), 'alta' (telefoni potenti), 'auto' (decide l'ambiente)
 */
export function creaAmbiente(scene, opzioni = {}) {
  const {
    lunghezza = PISTA.lunghezza, larghezza = PISTA.larghezza,
    camera = null, renderer = null,
    ombre = true, decorazioni = true, vista = 'lancio', legno = 'acero',
    arena = true, qualita = 'media',
  } = opzioni;
  // dimensioni effettive di questa pista (ombreggiano le costanti predefinite)
  const PISTA_ = { ...PISTA, lunghezza, larghezza, zMuro: lunghezza };
  const ELASTICO_ = { ...ELASTICO, xPali: Math.min(ELASTICO.xPali, larghezza / 2 - 0.04) };
  return costruisci(scene, PISTA_, ELASTICO_, { camera, renderer, ombre, decorazioni, vista, legno, arena, qualita });
}

function costruisci(scene, PISTA, ELASTICO, { camera, renderer, ombre, decorazioni, vista, legno, arena, qualita: qualitaVoluta }) {
  if (!LIVELLI.includes(qualitaVoluta) && qualitaVoluta !== 'auto') qualitaVoluta = 'media';
  let qualita = qualitaVoluta === 'auto' ? stimaQualita(renderer) : qualitaVoluta;
  applicaPixelRatio(renderer, qualita);
  const VISTE = calcolaViste(PISTA);
  const sfondoPrecedente = scene.background;
  const nebbiaPrecedente = scene.fog;
  const ambientePrecedente = scene.environment;
  const intensitaAmbPrecedente = scene.environmentIntensity;
  let temaId = arena ? (TEMI[arena] ? arena : arena === 'caso' ? ARENE[Math.floor(Math.random() * ARENE.length)].id : 'spiaggia') : null;
  if (arena) {
    const T = TEMI[temaId];
    scene.background = new THREE.Color(T.sfondo);
    scene.fog = new THREE.Fog(T.sfondo, ...T.nebbia);
  } else {
    scene.background = new THREE.Color('#2b2522');
    scene.fog = new THREE.Fog('#2b2522', PISTA.zMuro + 2, PISTA.zMuro + 10);
  }

  const radice = new THREE.Group();
  radice.name = 'ambiente';
  scene.add(radice);

  // --- luci ---------------------------------------------------------------
  const emisfera = arena
    ? new THREE.HemisphereLight(...TEMI[temaId].emisfera, 0.6)
    : new THREE.HemisphereLight('#fff4e0', '#3a2e28', 0.9);
  radice.add(emisfera);

  const sole = new THREE.DirectionalLight('#fff1d6', arena ? 2.2 : 2.4);
  sole.position.set(1.2, 4.0, PISTA.zMuro * 0.2);
  sole.target.position.set(0, 0, PISTA.zMuro * 0.45);
  sole.castShadow = ombre;
  sole.shadow.mapSize.setScalar(DIM_OMBRA[qualita]);
  const sc = sole.shadow.camera;
  const mezzaL = (PISTA.zMuro - PISTA.zInizio) / 2 + 0.8;
  sc.left = -1.2; sc.right = 1.2; sc.top = mezzaL; sc.bottom = -mezzaL; sc.near = 0.5; sc.far = 10;
  sole.shadow.bias = -0.0004;
  sole.shadow.normalBias = 0.01;
  radice.add(sole, sole.target);

  // faretto caldo sul muro finale
  const faretto = new THREE.SpotLight('#ffd49a', arena ? 2 : 6, 3, Math.PI / 7, 0.5, 1.5);
  faretto.position.set(0, 1.1, PISTA.zMuro - 0.6);
  faretto.target.position.set(0, 0, PISTA.zMuro);
  radice.add(faretto, faretto.target);

  // --- pista --------------------------------------------------------------
  const anis = renderer ? renderer.capabilities.getMaxAnisotropy() : 4;
  const lunghezzaTot = PISTA.zMuro - PISTA.zInizio;
  const zCentro = (PISTA.zMuro + PISTA.zInizio) / 2;
  const gruppoPista = new THREE.Group();
  gruppoPista.name = 'pista';
  radice.add(gruppoPista);

  let legnoAttuale = legnoDaId(legno);
  let tavola = generaTavola(PISTA, legnoAttuale, 7, { qualita });
  const preparaTex = (t) => { t.anisotropy = anis; return t; };
  preparaTex(tavola.mappa); preparaTex(tavola.rilievo);
  // ruotata di 180° così le scritte si leggono dalla zona di lancio
  const piano = new THREE.Mesh(
    new THREE.PlaneGeometry(PISTA.larghezza, lunghezzaTot).rotateZ(Math.PI),
    new THREE.MeshStandardMaterial({
      map: tavola.mappa, bumpMap: tavola.rilievo, bumpScale: 1.2,
      roughnessMap: tavola.ruvidita, roughness: 1, metalness: 0,
    }),
  );
  piano.rotation.x = -Math.PI / 2;
  piano.position.set(0, 0, zCentro);
  piano.receiveShadow = true;
  piano.name = 'pianoPista';
  gruppoPista.add(piano);

  const legnoScuro = new THREE.MeshStandardMaterial({ color: legnoAttuale.sponda, roughness: 0.55 });
  // metalli, vetro, ghiaccio: lucentezza del piano e delle sponde (le sponde sono dello stesso materiale, come in fisica)
  function applicaSuperficie() {
    const m = legnoAttuale, met = m.metallo ?? 0;
    piano.material.metalness = met;
    piano.material.bumpScale = m.famiglia === 'tessuto' ? 0.4 : m.famiglia && m.famiglia !== 'legno' ? 0.6 : 1.2;
    piano.material.envMapIntensity = met ? 1.6 : 1;
    legnoScuro.color.set(m.famiglia === 'tessuto' ? m.sponda : m.sponda);
    legnoScuro.metalness = met;
    legnoScuro.roughness = met ? 0.3 : m.famiglia === 'vetro' ? 0.08 : m.famiglia === 'ghiaccio' ? 0.15 : m.famiglia === 'pietra' ? 0.25 : 0.55;
    legnoScuro.envMapIntensity = met ? 1.6 : 1;
    legnoScuro.needsUpdate = true;
  }
  applicaSuperficie();
  const legnoArredo = new THREE.MeshStandardMaterial({ color: '#5a3520', roughness: 0.6 });
  const legnoBase = new THREE.MeshStandardMaterial({ color: '#8a5a34', roughness: 0.7 });

  const largTot = PISTA.larghezza + 2 * PISTA.spessoreSponde;
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(largTot, PISTA.spessoreBase, lunghezzaTot + PISTA.spessoreMuro + PISTA.spessoreSponde),
    legnoBase,
  );
  base.position.set(0, -PISTA.spessoreBase / 2 - 0.0005, zCentro + (PISTA.spessoreMuro - PISTA.spessoreSponde) / 2);
  base.receiveShadow = true; base.castShadow = true;
  gruppoPista.add(base);

  const collisori = [
    { nome: 'pianoPista', tipo: 'piano', normale: [0, 1, 0], y: 0,
      limiti: { xMin: -PISTA.larghezza / 2, xMax: PISTA.larghezza / 2, zMin: PISTA.zInizio, zMax: PISTA.zMuro } },
  ];
  const aggiungiBox = (nome, centro, dim, mat) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(dim[0], dim[1], dim[2]), mat);
    m.position.set(...centro);
    m.castShadow = true; m.receiveShadow = true; m.name = nome;
    gruppoPista.add(m);
    collisori.push({ nome, tipo: 'box', centro: [...centro], meta: dim.map((d) => d / 2) });
    return m;
  };

  const xS = PISTA.larghezza / 2 + PISTA.spessoreSponde / 2;
  const hS = PISTA.altezzaSponde;
  aggiungiBox('spondaSinistra', [-xS, hS / 2, zCentro], [PISTA.spessoreSponde, hS, lunghezzaTot], legnoScuro);
  aggiungiBox('spondaDestra',   [ xS, hS / 2, zCentro], [PISTA.spessoreSponde, hS, lunghezzaTot], legnoScuro);
  aggiungiBox('fondoLancio', [0, hS / 2, PISTA.zInizio - PISTA.spessoreSponde / 2],
    [largTot, hS, PISTA.spessoreSponde], legnoScuro);

  // dettagli delle sponde: bordo superiore smussato più chiaro, viti d'ottone, angolari di metallo
  const matBordo = new THREE.MeshStandardMaterial({ color: '#d9b88a', roughness: 0.45 });
  for (const s of [-1, 1]) {
    const bordo = new THREE.Mesh(new THREE.BoxGeometry(PISTA.spessoreSponde * 0.7, 0.004, lunghezzaTot), matBordo);
    bordo.position.set(s * xS, hS + 0.002, zCentro);
    gruppoPista.add(bordo);
  }
  {
    const matOttone = new THREE.MeshStandardMaterial({ color: '#c9a548', metalness: 0.9, roughness: 0.3 });
    const geoVite = new THREE.CylinderGeometry(0.0035, 0.0035, 0.0015, 10);
    const passi = Math.floor(lunghezzaTot / 0.25);
    const viti = new THREE.InstancedMesh(geoVite, matOttone, passi * 2);
    const m4 = new THREE.Matrix4();
    let k = 0;
    for (const s of [-1, 1]) for (let i = 0; i < passi; i++) {
      m4.makeTranslation(s * xS, hS + 0.0045, PISTA.zInizio + 0.125 + i * 0.25);
      viti.setMatrixAt(k++, m4);
    }
    gruppoPista.add(viti);
    const matAcciaio = new THREE.MeshStandardMaterial({ color: '#aeb3ba', metalness: 0.9, roughness: 0.35 });
    for (const s of [-1, 1]) for (const z of [PISTA.zInizio, PISTA.zMuro]) {
      const ang = new THREE.Mesh(new THREE.BoxGeometry(PISTA.spessoreSponde + 0.006, hS + 0.006, 0.05), matAcciaio);
      ang.position.set(s * xS, hS / 2, z + (z === PISTA.zMuro ? -0.025 : 0.025));
      ang.castShadow = true;
      gruppoPista.add(ang);
    }
  }

  // muro finale: paracolpi di gomma nera sulla faccia rivolta verso il lancio
  const texM = textureGomma();
  texM.anisotropy = anis;
  // parete di gomma (paracolpi): il rimbalzo lo calcola fisica.js
  const matGommaFronte = new THREE.MeshStandardMaterial({ map: texM, bumpMap: texM, bumpScale: 2, roughness: 0.85, metalness: 0 });
  const matMuro = new THREE.MeshStandardMaterial({ color: '#222224', roughness: 0.92 });
  const muro = aggiungiBox('muro',
    [0, PISTA.altezzaMuro / 2, PISTA.zMuro + PISTA.spessoreMuro / 2],
    [largTot, PISTA.altezzaMuro, PISTA.spessoreMuro], matMuro);
  // BoxGeometry: gruppi materiali +x,-x,+y,-y,+z,-z → la faccia -z guarda il lancio
  muro.material = [matMuro, matMuro, matMuro, matMuro, matMuro, matGommaFronte];
  collisori[collisori.length - 1].materiale = 'gomma';
  // listello di legno sopra la gomma
  const cimasa = new THREE.Mesh(new THREE.BoxGeometry(largTot + 0.02, 0.012, PISTA.spessoreMuro + 0.02), legnoScuro);
  cimasa.position.set(0, PISTA.altezzaMuro + 0.006, PISTA.zMuro + PISTA.spessoreMuro / 2);
  cimasa.castShadow = true;
  gruppoPista.add(cimasa);

  // --- elastico e pali ----------------------------------------------------
  // pali torniti in acciaio: flangia avvitata alla tavola, gola dove passa l'elastico, pomello in cima
  const matPalo = new THREE.MeshStandardMaterial({ color: '#d4d7dc', metalness: 0.95, roughness: 0.22 });
  const rP = ELASTICO.raggioPali, hP = ELASTICO.altezzaPali;
  const profiloPalo = [
    [0, 0], [rP * 2.1, 0], [rP * 2.1, 0.0025], [rP * 1.4, 0.004], [rP, 0.006],
    [rP * 0.72, ELASTICO.yElastico + 0.001], [rP * 0.72, ELASTICO.yElastico + 0.004], [rP, 0.012],
    [rP, hP - 0.006], [rP * 1.25, hP - 0.004], [rP * 1.45, hP], [rP * 1.25, hP + 0.006], [rP * 0.6, hP + 0.009], [0, hP + 0.0095],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const geoPalo = new THREE.LatheGeometry(profiloPalo, 28);
  const pali = [-1, 1].map((s) => {
    const p = new THREE.Mesh(geoPalo, matPalo);
    p.position.set(s * ELASTICO.xPali, 0, ELASTICO.zPali);
    p.castShadow = true;
    gruppoPista.add(p);
    collisori.push({ nome: s < 0 ? 'paloSinistro' : 'paloDestro', tipo: 'cilindro',
      centro: [p.position.x, hP / 2, p.position.z], raggio: ELASTICO.raggioPali,
      altezza: ELASTICO.altezzaPali });
    return p;
  });

  const matElastico = new THREE.MeshStandardMaterial({ color: '#e0b21b', roughness: 0.6 });
  const geoTratto = new THREE.CylinderGeometry(0.0022, 0.0022, 1, 8);
  const tratti = [new THREE.Mesh(geoTratto, matElastico), new THREE.Mesh(geoTratto, matElastico)];
  tratti.forEach((t) => { t.castShadow = true; gruppoPista.add(t); });
  const sacchetto = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.008, 0.006),
    new THREE.MeshStandardMaterial({ color: '#4a2a17', roughness: 0.9 }));
  sacchetto.castShadow = true;
  gruppoPista.add(sacchetto);

  const ancoraggi = [-1, 1].map((s) => new THREE.Vector3(s * ELASTICO.xPali, ELASTICO.yElastico, ELASTICO.zPali));
  const riposo = new THREE.Vector3(0, ELASTICO.yElastico, ELASTICO.zPali);
  const statoEl = { punto: riposo.clone(), vel: new THREE.Vector3(), libero: true };

  function disegnaElastico(p) {
    posaSegmento(tratti[0], ancoraggi[0], p);
    posaSegmento(tratti[1], ancoraggi[1], p);
    for (const t of tratti) { const k = t.userData.spessore ?? 1; t.scale.x = k; t.scale.z = k; }
    sacchetto.position.copy(p);
    // il sacchetto resta ortogonale alla direzione di tiro
    const dir = new THREE.Vector3(riposo.x - p.x, 0, riposo.z - p.z);
    sacchetto.rotation.set(0, dir.lengthSq() > 1e-8 ? Math.atan2(dir.x, dir.z) : 0, 0);
  }
  disegnaElastico(riposo);

  const elastico = {
    ancoraggi: ancoraggi.map((a) => a.clone()),
    riposo: riposo.clone(),
    /** Porta il centro dell'elastico in `punto` (x,z; y ignorata). */
    tendi(punto) {
      const p = v3(punto);
      p.y = ELASTICO.yElastico;
      statoEl.punto.copy(p);
      statoEl.vel.set(0, 0, 0);
      statoEl.libero = false;
      disegnaElastico(p);
    },
    /** Lascia andare: l'elastico torna a riposo con una vibrazione smorzata. */
    rilascia() { statoEl.libero = true; },
    /** Vettore dal centro tirato alla posizione di riposo (direzione di lancio) e allungamento in metri. */
    tensione() {
      const d = new THREE.Vector3().subVectors(riposo, statoEl.punto);
      d.y = 0;
      return { direzione: d.clone().normalize(), allungamento: d.length() };
    },
    get punto() { return statoEl.punto.clone(); },
    /**
     * Cambia l'aspetto dell'elastico (es. per le 5 durezze): colore CSS e/o spessore relativo
     * (1 = normale, 2 = doppio). Es.: impostaAspetto({ colore: '#c0262d', spessore: 1.6 }).
     */
    impostaAspetto({ colore, spessore } = {}) {
      if (colore !== undefined) matElastico.color.set(colore);
      if (spessore !== undefined) tratti.forEach((t) => { t.userData.spessore = spessore; });
      disegnaElastico(statoEl.punto);
    },
  };

  function aggiornaElastico(dt) {
    if (!statoEl.libero) return;
    const k = 900, c = 14; // molla visiva (non è la fisica del lancio)
    const off = new THREE.Vector3().subVectors(statoEl.punto, riposo);
    if (off.lengthSq() < 1e-10 && statoEl.vel.lengthSq() < 1e-8) return;
    const passi = Math.ceil(dt / 0.004);
    const h = dt / passi;
    for (let i = 0; i < passi; i++) {
      off.subVectors(statoEl.punto, riposo);
      statoEl.vel.addScaledVector(off, -k * h).multiplyScalar(Math.exp(-c * h));
      statoEl.punto.addScaledVector(statoEl.vel, h);
    }
    disegnaElastico(statoEl.punto);
  }

  // --- tavolo, pavimento e decorazioni ------------------------------------
  const ambienteDeco = new THREE.Group();
  ambienteDeco.name = 'decorazioni';
  radice.add(ambienteDeco);

  const yTavolo = -PISTA.spessoreBase;
  const tavolo = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.05, 5.6),
    new THREE.MeshStandardMaterial({ color: arena ? '#1f6fa5' : '#3d5a3f', roughness: 0.8 })); // piano del tavolo
  tavolo.position.set(0, yTavolo - 0.025, zCentro);
  tavolo.receiveShadow = true;
  ambienteDeco.add(tavolo);
  const bordoTavolo = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.08, 5.7), legnoArredo);
  bordoTavolo.position.set(0, yTavolo - 0.07, zCentro);
  ambienteDeco.add(bordoTavolo);
  const geoGamba = new THREE.BoxGeometry(0.08, 0.72, 0.08);
  for (const gx of [-0.75, 0.75]) for (const gz of [zCentro - 2.7, zCentro + 2.7]) {
    const g = new THREE.Mesh(geoGamba, legnoArredo);
    g.position.set(gx, yTavolo - 0.11 - 0.36, gz);
    ambienteDeco.add(g);
  }
  const pavimento = new THREE.Mesh(new THREE.PlaneGeometry(30, 30),
    new THREE.MeshStandardMaterial({ color: '#4a3b32', roughness: 1 }));
  pavimento.rotation.x = -Math.PI / 2;
  pavimento.position.y = yTavolo - 0.83;
  pavimento.receiveShadow = true;
  if (!arena) ambienteDeco.add(pavimento);

  // arena: cielo, spiaggia, spalti con pubblico, tabellone luminoso
  let risparmioVoluto = 'auto', risparmioAttivo = false;
  let ar = arena ? creaArena(radice, PISTA, { renderer, yPavimento: yTavolo - 0.83, qualita, tema: temaId }) : null;
  const tabelloneUnico = ar?.tabellone ?? null;
  /**
   * Cambia ambientazione fra una partita e l'altra (non durante il tiro): libera l'arena di prima e costruisce la nuova.
   * Pista, tavola, luce sulla pista e tabellone restano gli stessi. Ritorna una Promise risolta con l'id dell'arena.
   */
  function impostaArena(id) {
    if (!ar) return Promise.resolve(null);
    if (id === 'caso') id = ARENE[Math.floor(Math.random() * ARENE.length)].id;
    if (!TEMI[id]) return Promise.reject(new Error(`Arena sconosciuta: ${id}. Arene: ${ARENE.map((a) => a.id).join(', ')}`));
    if (id === temaId) return Promise.resolve(id);
    return new Promise((risolvi) => requestAnimationFrame(() => {
      prem?.togli();
      ar.distruggi();
      temaId = id;
      const T = TEMI[id];
      ar = creaArena(radice, PISTA, { renderer, yPavimento: yTavolo - 0.83, qualita, tema: id, tabellone: tabelloneUnico });
      scene.background = new THREE.Color(T.sfondo);
      scene.fog = new THREE.Fog(T.sfondo, ...T.nebbia);
      emisfera.color.set(T.emisfera[0]); emisfera.groundColor.set(T.emisfera[1]);
      if (!hdriRT && ar.ambienteMappa) scene.environment = ar.ambienteMappa;
      risolvi(id);
    }));
  }
  if (ar?.ambienteMappa) {
    scene.environment = ar.ambienteMappa;
    scene.environmentIntensity = 0.4;
  }
  // luce e riflessi da una foto HDRI a 360° (quarry_01 di Poly Haven, CC0), caricata in background
  let hdriRT = null, distrutto = false;
  if (arena && renderer) {
    // l'HDRI è salvata come due PNG (mantissa RGB + esponente), perché il server degli artifact non serve .hdr
    const carica = (nome) => new Promise((ok, ko) => {
      const im = new Image();
      im.onload = () => ok(im); im.onerror = ko;
      im.src = new URL(`./asset/hdri/${nome}`, import.meta.url).href;
    });
    const pixel = (im) => {
      const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(im, 0, 0);
      return g.getImageData(0, 0, im.width, im.height).data;
    };
    Promise.all([carica('quarry_01_1k_rgb.png'), carica('quarry_01_1k_exp.png')]).then(([imM, imE]) => {
      const w = imM.width, h = imM.height, m = pixel(imM), e = pixel(imE);
      const dati = new Uint16Array(w * h * 4);
      const half = THREE.DataUtils.toHalfFloat;
      const uno = half(1);
      for (let i = 0, n = w * h; i < n; i++) {
        const ex = e[i * 4];
        const f = ex === 0 ? 0 : Math.pow(2, ex - 128) / 256;
        dati[i * 4] = half(Math.min(65000, (m[i * 4] + 0.5) * f));
        dati[i * 4 + 1] = half(Math.min(65000, (m[i * 4 + 1] + 0.5) * f));
        dati[i * 4 + 2] = half(Math.min(65000, (m[i * 4 + 2] + 0.5) * f));
        dati[i * 4 + 3] = uno;
      }
      const hdr = new THREE.DataTexture(dati, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
      hdr.mapping = THREE.EquirectangularReflectionMapping;
      hdr.colorSpace = THREE.LinearSRGBColorSpace;
      hdr.magFilter = hdr.minFilter = THREE.LinearFilter;
      hdr.flipY = true;
      hdr.needsUpdate = true;
      return hdr;
    }).then((hdr) => {
      if (distrutto) { hdr.dispose(); return; }
      const pmrem = new THREE.PMREMGenerator(renderer);
      hdriRT = pmrem.fromEquirectangular(hdr);
      hdr.dispose(); pmrem.dispose();
      scene.environment = hdriRT.texture;
      scene.environmentIntensity = 0.55;
    }).catch((e) => console.warn('ambiente: HDRI non caricato, uso il cielo', e));
  }

  if (decorazioni) {
    // bottiglie di birra in vetro con etichetta e tappo corona: da dove arrivano i tappi
    const pts = [[0, 0.002], [0.028, 0], [0.0305, 0.003], [0.031, 0.012], [0.031, 0.14], [0.029, 0.162], [0.02, 0.19],
      [0.0135, 0.215], [0.0125, 0.25], [0.0135, 0.252], [0.0135, 0.258], [0.012, 0.26], [0, 0.26]];
    const geoBott = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 40);
    const geoEtich = new THREE.CylinderGeometry(0.0313, 0.0313, 0.07, 40, 1, true);
    const geoTappo = new THREE.CylinderGeometry(0.0145, 0.0155, 0.006, 21);
    const etichetta = (colore, testo) => {
      const c = document.createElement('canvas'); c.width = 256; c.height = 96;
      const g = c.getContext('2d');
      g.fillStyle = colore; g.fillRect(0, 0, 256, 96);
      g.fillStyle = '#f5e6c4'; g.fillRect(0, 10, 256, 76);
      g.fillStyle = colore; g.font = 'bold 34px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(testo, 128, 50);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    };
    const tipi = [['#1f4d1c', '#b3202a', 'BIRRA'], ['#5a2e0c', '#1d4f91', 'BIONDA'], ['#1f4d1c', '#c8962d', 'ROSSA']];
    const posizioni = [[0.5, PISTA.zMuro + 0.05], [0.58, PISTA.zMuro - 0.1], [-0.52, PISTA.zMuro - 0.02]];
    posizioni.forEach(([x, z], i) => {
      const [vetro, colEt, testo] = tipi[i];
      const gb = new THREE.Group();
      const b = new THREE.Mesh(geoBott, new THREE.MeshPhysicalMaterial({
        color: vetro, roughness: 0.06, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05,
        transparent: true, opacity: 0.88, envMapIntensity: 1.5,
      }));
      b.castShadow = true;
      const et = new THREE.Mesh(geoEtich, new THREE.MeshStandardMaterial({ map: etichetta(colEt, testo), roughness: 0.7 }));
      et.position.y = 0.085;
      const tp = new THREE.Mesh(geoTappo, new THREE.MeshStandardMaterial({ color: colEt, metalness: 0.8, roughness: 0.3 }));
      tp.position.y = 0.26;
      gb.add(b, et, tp);
      gb.position.set(x, yTavolo, z);
      gb.rotation.y = i * 1.7;
      ambienteDeco.add(gb);
    });
  }

  // --- telecamera ---------------------------------------------------------
  const cam = {
    pos: new THREE.Vector3(), guarda: new THREE.Vector3(),
    posObiettivo: new THREE.Vector3(), guardaObiettivo: new THREE.Vector3(),
    modalita: vista, bersaglio: null,
    offsetSegui: new THREE.Vector3(0, 0.28, -0.55),
    anticipoSegui: 0.5,
    rapidita: 4,
  };

  // vista 'tabellone': il display riempie la larghezza dello schermo (anche in verticale), con muro e pubblico sotto
  const vT = new THREE.Vector3();
  function calcolaVistaTabellone() {
    if (!ar?.tabellone) return false;
    ar.tabellone.gruppo.getWorldPosition(vT);
    const sc = ar.tabellone.gruppo.getWorldScale(new THREE.Vector3()).x;
    const mezzaL = (4.6 + 0.5) / 2 * sc, mezzaA = (2.0 + 0.9) / 2 * sc;
    const fovV = THREE.MathUtils.degToRad(camera?.fov ?? 50);
    const asp = camera?.aspect ?? 1;
    const fovH = 2 * Math.atan(Math.tan(fovV / 2) * asp);
    const dist = Math.max(mezzaL / Math.tan(fovH / 2), mezzaA / Math.tan(fovV / 2) * 1.6);
    // un po' più in basso del centro: sotto si vedono il muro e la gente
    cam.posObiettivo.set(0, vT.y - 0.35, vT.z - dist);
    cam.guardaObiettivo.set(0, vT.y - 0.25, vT.z);
    return true;
  }

  function impostaVista(nome, { istantanea = false } = {}) {
    if (nome === 'tabellone') {
      if (!calcolaVistaTabellone()) return impostaVista('arena', { istantanea });
      cam.modalita = nome; cam.bersaglio = null; cam.rapiditaVista = 10; // stacco deciso, ~0,4 s
      if (istantanea) { cam.pos.copy(cam.posObiettivo); cam.guarda.copy(cam.guardaObiettivo); applicaCamera(); }
      return;
    }
    cam.rapiditaVista = cam.modalita === 'tabellone' ? 7 : null; // anche il ritorno è svelto
    const v = VISTE[nome];
    if (!v) throw new Error(`Vista sconosciuta: ${nome}. Viste: ${Object.keys(VISTE).join(', ')}, segui`);
    cam.modalita = nome;
    cam.bersaglio = null;
    cam.posObiettivo.set(...v.pos);
    cam.guardaObiettivo.set(...v.guarda);
    if (istantanea) { cam.pos.copy(cam.posObiettivo); cam.guarda.copy(cam.guardaObiettivo); applicaCamera(); }
  }

  /** Segue un Object3D (o qualunque oggetto con .position, o una funzione che restituisce {x,y,z}). */
  function segui(bersaglio, { offset, anticipo } = {}) {
    cam.modalita = 'segui';
    cam.rapiditaVista = null;
    cam.bersaglio = bersaglio;
    if (offset) cam.offsetSegui.copy(v3(offset));
    if (anticipo !== undefined) cam.anticipoSegui = anticipo;
  }

  // --- camere della moviola -------------------------------------------------------
  // amb.telecamera.moviola(tipo, mesh, { taglio, lato }): 'dietro', 'laterale', 'muro', 'alto', 'tv' o 'auto' (regia che stacca da sola).
  // Il tappo resta al centro dell'immagine, così regge anche il ritaglio 9:16 del Reel.
  const TIPI_MOVIOLA = ['auto', 'dietro', 'laterale', 'muro', 'alto', 'tv'];
  const mv = { tipo: 'dietro', auto: false, lato: 1, tInq: 0, fermo: 0, prec: new THREE.Vector3(), haPrec: false, vel: 0, suStacco: null };
  let latoMoviola = 1;
  function moviola(tipo = 'auto', bersaglio, { taglio = true, lato, suStacco } = {}) {
    if (!TIPI_MOVIOLA.includes(tipo)) throw new Error(`Camera moviola sconosciuta: ${tipo}. Tipi: ${TIPI_MOVIOLA.join(', ')}`);
    const nuova = cam.modalita !== 'moviola' || bersaglio !== cam.bersaglio;
    cam.modalita = 'moviola'; cam.rapiditaVista = null;
    if (bersaglio !== undefined) cam.bersaglio = bersaglio;
    if (suStacco !== undefined) mv.suStacco = suStacco;
    if (nuova || mv.tipo === 'alto') { mv.haPrec = false; mv.fermo = 0; mv.vel = 0; mv.mosso = false; }
    if (nuova) latoMoviola = -latoMoviola;
    mv.lato = lato ?? latoMoviola;
    mv.auto = tipo === 'auto';
    cambiaInquadratura(mv.auto ? sceltaAuto(posizioneBersaglio()) : tipo, taglio);
  }
  function cambiaInquadratura(tipo, taglio) {
    const cambio = tipo !== mv.tipo;
    mv.tipo = tipo; mv.tInq = 0;
    const p = posizioneBersaglio();
    if (p) obiettivoMoviola(p, 0);
    if (taglio && p) { cam.pos.copy(cam.posObiettivo); cam.guarda.copy(cam.guardaObiettivo); applicaCamera(); }
    if (cambio || taglio) mv.suStacco?.(tipo);
  }
  function sceltaAuto(p) {
    if (!p) return 'dietro';
    const L = PISTA.zMuro;
    if (mv.fermo > 0.35 && mv.haPrec) return 'alto';
    if (p.z > L - 0.75) return 'muro';
    if (p.z > 0.75) return 'laterale';
    return 'dietro';
  }
  const vFov = () => THREE.MathUtils.degToRad(camera?.fov ?? 50);
  function obiettivoMoviola(p, t) {
    const L = PISTA.zMuro, s = mv.lato;
    // larghezza visibile: in verticale il campo orizzontale è stretto, si arretra quanto serve
    const asp = Math.min(camera?.aspect ?? 0.5, 9 / 16);
    const fovH = 2 * Math.atan(Math.tan(vFov() / 2) * asp);
    const distPer = (largo) => (largo / 2) / Math.tan(fovH / 2);
    switch (mv.tipo) {
      case 'dietro':
        cam.posObiettivo.set(p.x * 0.6, 0.16, Math.min(p.z - 0.55, L - 0.6));
        cam.guardaObiettivo.set(p.x, 0.0, Math.min(p.z + 0.45, L));
        break;
      case 'laterale': {
        const fovL = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(Math.min(camera?.fov ?? 50, 40)) / 2) * asp);
        const d = Math.max(0.4, 0.13 / Math.tan(fovL / 2));
        cam.posObiettivo.set(s * d, 0.24, p.z - 0.1);
        cam.guardaObiettivo.set(p.x, 0, p.z + 0.05);
        break;
      }
      case 'muro':
        // camera appoggiata sul muro, davanti alla gomma: guarda indietro il tappo che arriva
        cam.posObiettivo.set(s * 0.12, PISTA.altezzaMuro + 0.16, L - 0.03);
        cam.guardaObiettivo.set(p.x * 0.8, 0, Math.min(p.z - 0.12, L - 0.2));
        break;
      case 'alto': {
        // drone: scende piano e gira attorno al tappo, si vedono le fasce sul legno
        const h = 0.75 - 0.35 * Math.min(1, t / 2.5), a = 0.35 * t * s;
        cam.posObiettivo.set(p.x + Math.sin(a) * 0.12, h, p.z - Math.cos(a) * 0.12);
        cam.guardaObiettivo.set(p.x, 0, p.z);
        break;
      }
      case 'tv': {
        // fissa in tribuna, lontana; lo zoom (fov) stringe sul tappo
        cam.posObiettivo.set(s * 2.6, 1.7, L * 0.45);
        cam.guardaObiettivo.set(p.x, 0, p.z);
        break;
      }
    }
  }
  let fovBase = null;
  function aggiornaMoviola(dt) {
    const p = posizioneBersaglio();
    if (!p) return;
    if (mv.haPrec && dt > 0) {
      const v = p.distanceTo(mv.prec) / dt;
      mv.vel += (v - mv.vel) * Math.min(1, dt * 8);
      if (mv.vel > 0.15) mv.mosso = true; // 'fermo' conta solo dopo che il tappo si è mosso
      mv.fermo = mv.mosso && mv.vel < 0.03 ? mv.fermo + dt : 0;
    }
    mv.prec.copy(p); mv.haPrec = true;
    mv.tInq += dt;
    if (mv.auto) {
      const nuovo = sceltaAuto(p);
      const minimo = nuovo === 'alto' ? 0.2 : 0.7;
      if (nuovo !== mv.tipo && mv.tInq > minimo && (mv.tipo !== 'alto' || mv.vel > 0.3)) cambiaInquadratura(nuovo, true);
    }
    obiettivoMoviola(p, mv.tInq);
    if (camera) {
      if (fovBase === null) fovBase = camera.fov;
      let fov = fovBase;
      if (mv.tipo === 'tv') fov = THREE.MathUtils.radToDeg(2 * Math.atan(0.22 / cam.pos.distanceTo(p)));
      else if (mv.tipo === 'laterale') fov = Math.min(fovBase, 40);
      if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 6); camera.updateProjectionMatrix(); }
    }
  }
  function ripristinaFov() {
    if (camera && fovBase !== null && camera.fov !== fovBase) { camera.fov = fovBase; camera.updateProjectionMatrix(); }
    fovBase = null;
  }

  function posizioneBersaglio() {
    const b = cam.bersaglio;
    if (!b) return null;
    if (typeof b === 'function') return v3(b());
    if (b.position) return v3(b.position);
    return v3(b);
  }

  function applicaCamera() {
    if (!camera) return;
    camera.position.copy(cam.pos);
    camera.lookAt(cam.guarda);
  }

  function aggiornaCamera(dt) {
    if (!camera) return;
    if (cam.modalita === 'segui') {
      const p = posizioneBersaglio();
      if (p) {
        // non oltrepassare il muro
        const zCam = Math.min(p.z + cam.offsetSegui.z, PISTA.zMuro - 0.35);
        cam.posObiettivo.set(p.x * 0.5 + cam.offsetSegui.x, cam.offsetSegui.y, zCam);
        cam.guardaObiettivo.set(p.x * 0.5, 0, Math.min(p.z + cam.anticipoSegui, PISTA.zMuro));
      }
    }
    if (cam.modalita === 'tabellone') calcolaVistaTabellone();
    if (cam.modalita === 'moviola') aggiornaMoviola(dt); else if (fovBase !== null) ripristinaFov();
    const a = 1 - Math.exp(-(cam.modalita === 'moviola' ? 9 : (cam.rapiditaVista ?? cam.rapidita)) * dt);
    cam.pos.lerp(cam.posObiettivo, a);
    cam.guarda.lerp(cam.guardaObiettivo, a);
    applicaCamera();
  }

  impostaVista(VISTE[vista] ? vista : 'lancio', { istantanea: true });

  // --- intro dell'app ------------------------------------------------------------
  // Completa (~7 s): un tappo salta da una bottiglia sulla tavola ('stappo'), rotola sul legno fino al muro ('rotola'),
  // rimbalza sulla gomma e crescendo diventa il tappo-logo ('logo') che vola in cima al tabellone ('tabellone'),
  // torri faro e fuochi ('luci'), poi la camera scende lungo la pista ('pista') fino alla vista 'lancio' ('arrivo').
  // Breve (~3,5 s, breve: true): il logo cade sul tabellone che si accende, poi giù alla vista 'lancio'.
  let introAtt = null;
  const R_TAPPO = 0.016;
  function intro({ durata, breve = false, cue } = {}) {
    if (introAtt) chiudiIntro(true);
    const D = Math.max(breve ? 2 : 4, (durata ?? (breve ? 3500 : 7000)) / 1000);
    const L = PISTA.zMuro;
    let pT, gT;
    if (calcolaVistaTabellone()) { pT = cam.posObiettivo.clone(); gT = cam.guardaObiettivo.clone(); }
    else { pT = new THREE.Vector3(0, 1.6, L - 2.5); gT = new THREE.Vector3(0, 1.4, L + 6); }
    const vl = VISTE.lancio;
    let risolvi;
    const promessa = new Promise((r) => { risolvi = r; });
    const a = introAtt = { t: 0, D, breve, cue, risolvi, iM: 0, pT, gT, cresta: posizioneCresta(new THREE.Vector3()) };
    if (breve) {
      a.momenti = [['logo', 0], ['tabellone', 0.3], ['arrivo', 1]];
      a.fuochi = [0.33, 0.45].map((x) => x * D);
      a.K = [[0.55, pT.toArray(), gT.toArray()], [0.8, [0, 0.95, L * 0.55], [0, 0.05, L + 0.2]], [1, vl.pos, vl.guarda]];
    } else {
      // bottiglia sulla tavola, poco oltre la linea di lancio
      a.bottiglia = creaBottiglia();
      a.bottiglia.position.set(0, 0, 0.5);
      gruppoSegni.add(a.bottiglia);
      a.tPop = 0.064 * D;
      a.tVolo = 0.5;                                  // volo del tappo (secondi veri)
      a.tMuro = 0.30 * D;
      a.z1 = 0.5 + 0.55 * a.tVolo;                    // dove atterra
      const T = Math.max(0.4, a.tMuro - a.tPop - a.tVolo), d = L - R_TAPPO - a.z1, vEnd = 1.1;
      a.v0 = Math.max(vEnd, 2 * d / T - vEnd); a.dec = (a.v0 - vEnd) / T; a.Troll = T;
      a.momenti = [['stappo', a.tPop / D], ['rotola', (a.tPop + a.tVolo) / D], ['logo', 0.3], ['pubblico', 0.38],
        ['tabellone', 0.46], ['luci', 0.56], ['pista', 0.79], ['arrivo', 1]];
      a.fuochi = [0.57, 0.62, 0.67, 0.72, 0.77].map((x) => x * D);
      // la camera, dopo aver seguito il tappo fino al muro, sale verso il tabellone
      const muro = new THREE.Vector3(0, R_TAPPO, L - R_TAPPO);
      a.K = [
        [0.30, [muro.x + 0.16, 0.09, muro.z - 0.42], [0, 0.05, L + 0.3]],
        [0.38, [0.25, 0.75, L - 1.1], [0, 1.6, L + 4]],
        [0.48, pT.toArray().map((v, k) => (k === 2 ? v - 2.6 : v)), gT.toArray()],
        [0.62, pT.toArray().map((v, k) => (k === 2 ? v - 1.5 : v)), gT.toArray()],
        [0.79, pT.toArray(), gT.toArray()],
        [0.90, [0, 0.95, L * 0.55], [0, 0.05, L + 0.2]],
        [1.00, vl.pos, vl.guarda],
      ];
      a.curvaLogo = new THREE.CatmullRomCurve3([muro.clone(), new THREE.Vector3(0, 0.9, L + 0.6), new THREE.Vector3(0.4, 2.9, L + 3.6), a.cresta],
        false, 'centripetal');
    }
    a.curvaP = new THREE.CatmullRomCurve3(a.K.map((k) => new THREE.Vector3(...k[1])), false, 'centripetal');
    a.curvaG = new THREE.CatmullRomCurve3(a.K.map((k) => new THREE.Vector3(...k[2])), false, 'centripetal');
    if (breve) ar?.torri?.accendi({ intervallo: 0 }); else ar?.torri?.spegni();
    ar?.pubblico?.calma?.();
    ar?.tabellone?.interrompi?.();
    cam.modalita = 'intro';
    if (camera && camera.far < 160) { a.far = camera.far; camera.far = 160; camera.updateProjectionMatrix(); }
    aggiornaIntro(0);
    promessa.salta = salta;
    return promessa;
  }

  function creaBottiglia() {
    const g = new THREE.Group();
    const profilo = [[0, 0], [0.031, 0], [0.033, 0.01], [0.033, 0.13], [0.03, 0.155], [0.015, 0.195], [0.013, 0.225], [0.015, 0.232], [0.012, 0.236], [0, 0.236]]
      .map(([x, y]) => new THREE.Vector2(x, y));
    const vetro = new THREE.MeshStandardMaterial({ color: '#4a2a0c', roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.88 });
    const b = new THREE.Mesh(new THREE.LatheGeometry(profilo, 24), vetro);
    b.castShadow = true;
    g.add(b);
    const et = document.createElement('canvas'); et.width = 256; et.height = 64;
    const x = et.getContext('2d');
    x.fillStyle = '#f2e6c8'; x.fillRect(0, 0, 256, 64); x.fillStyle = '#c8102e'; x.fillRect(0, 0, 256, 10); x.fillRect(0, 54, 256, 10);
    x.font = 'bold 30px "Lilita One", Impact, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#c8102e';
    x.fillText('TAPPI', 128, 33);
    const tx = new THREE.CanvasTexture(et); tx.colorSpace = THREE.SRGBColorSpace;
    const etichetta = new THREE.Mesh(new THREE.CylinderGeometry(0.0335, 0.0335, 0.06, 24, 1, true), new THREE.MeshStandardMaterial({ map: tx, roughness: 0.7 }));
    etichetta.position.y = 0.075;
    g.add(etichetta);
    return g;
  }

  // --- ostacoli: bottiglie ferme in pista (da 0 a 3, le posizioni le sceglie il gameplay) ------------------
  // Base di raggio 0,033 m (= cilindro della fisica), alta 23,6 cm. colpita(id, intensita) la fa tremare.
  // misura reale di una bottiglia di birra da 33 cl: base 6 cm, alta 23 cm (il tappo è largo 3,2 cm); raggio = cilindro della fisica
  const OST = { raggio: 0.030, altezza: 0.23, max: 3 };
  // tipi in scala reale, senza marchi né forme registrate. raggio = base, la fisica usa questo cilindro.
  const TIPI_OST = { // stessi id, misure e masse di TIPI_BOTTIGLIA in fisica.js (vetro vuoto); marchi tutti inventati
    birra33: { nome: 'Birra 33 cl', raggio: 0.030, altezza: 0.23, massa: 0.200, spalla: 0.58, collo: 0.013, vetro: '#5b3410', liquido: '#7a4310', tappo: '#c9a227',
      marchio: { nome: 'Birra del Tappo', tipo: 'BIONDA LANCIATA', nota: 'Birra chiara · 4,8% vol', dal: 'dal 1923', fondo: '#f3e7c9', inchiostro: '#a3121c', oro: '#c9a227', stemma: 'tappo' } },
    birra25: { nome: 'Birra 25 cl', raggio: 0.0285, altezza: 0.195, massa: 0.160, spalla: 0.55, collo: 0.0125, vetro: '#5b3410', liquido: '#8a4c12', tappo: '#1d4f91',
      marchio: { nome: 'Fascia Tre', tipo: 'LAGER', nota: 'Bassa fermentazione · 4,5% vol', dal: 'dal 1958', fondo: '#1d3f7a', inchiostro: '#f6ecd6', oro: '#e0b84a', stemma: 'tre' } },
    steinie: { nome: 'Birra 33 cl bassa', raggio: 0.032, altezza: 0.165, massa: 0.230, spalla: 0.5, collo: 0.0135, vetro: '#3b2008', liquido: '#5a1e08', tappo: '#7a1a12', tozza: true,
      marchio: { nome: 'Muro di Gomma', tipo: 'ROSSA DOPPIO MALTO', nota: 'Birra ambrata · 6,2% vol', dal: 'dal 1911', fondo: '#2a1a12', inchiostro: '#f0c36a', oro: '#d9a441', stemma: 'muro' } },
    birra66: { nome: 'Birra 66 cl', raggio: 0.0365, altezza: 0.29, massa: 0.380, spalla: 0.6, collo: 0.0135, vetro: '#24532a', liquido: '#9a6a1a', tappo: '#d8d8d8',
      marchio: { nome: 'Gran Sponda', tipo: 'SPECIALE', nota: 'Birra da tavola · 5,1% vol', dal: 'dal 1936', fondo: '#f6f1e2', inchiostro: '#1f4d1c', oro: '#b8932a', stemma: 'spighe' } },
    cola20:  { nome: 'Bibita 20 cl', raggio: 0.026, altezza: 0.185, massa: 0.250, spalla: 0.62, collo: 0.0125, vetro: '#d8f0e2', chiaro: true, liquido: '#160602', tappo: '#b3121a', costine: true,
      marchio: { nome: 'Spuma Nera', tipo: 'BIBITA FRIZZANTE', nota: 'gusto cola · con zucchero', dal: 'dal 1949', fondo: '#b3121a', inchiostro: '#ffffff', oro: '#ffd27a', stemma: 'bolle' } },
    cola33:  { nome: 'Bibita 33 cl', raggio: 0.0305, altezza: 0.215, massa: 0.320, spalla: 0.62, collo: 0.013, vetro: '#d8f0e2', chiaro: true, liquido: '#160602', tappo: '#111111', costine: true,
      marchio: { nome: 'Nerella', tipo: 'COLA DEL BAR', nota: 'bibita analcolica · 33 cl', dal: 'dal 1962', fondo: '#111111', inchiostro: '#ff4a3a', oro: '#e8e8e8', stemma: 'stella' } },
  };
  // il vetro "da bibita" è dritto con costine: nessuna forma sagomata di marca

  // etichetta elaborata (canvas avvolto attorno al vetro): carta, cornici, stemma, nome, medaglie, testo piccolo, codice a barre
  function disegnaEtichetta(m, cl, collarino = false) {
    const W = collarino ? 512 : 1024, H = collarino ? 96 : 320;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = m.fondo; g.fillRect(0, 0, W, H);
    // grana della carta
    for (let i = 0; i < W * H / 60; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},${Math.random() * 0.05})`; g.fillRect(Math.random() * W, Math.random() * H, 2, 2); }
    const serif = (px, peso = 'bold') => `${peso} ${px}px Georgia, "Times New Roman", serif`;
    const testo = (s, x, y, px, col, { peso = 'bold', al = 'center', max, contorno } = {}) => {
      g.font = serif(px, peso); g.textAlign = al; g.textBaseline = 'middle';
      if (contorno) { g.lineWidth = px * 0.12; g.strokeStyle = contorno; g.strokeText(s, x, y, max); }
      g.fillStyle = col; g.fillText(s, x, y, max);
    };
    if (collarino) {
      g.strokeStyle = m.oro; g.lineWidth = 6; g.strokeRect(6, 6, W - 12, H - 12);
      testo(m.nome.toUpperCase(), W / 2, H / 2 - 4, 34, m.inchiostro, { max: W - 60 });
      testo(m.dal, W / 2, H - 22, 16, m.oro, { peso: 'italic' });
      return c;
    }
    // il fronte è al centro (x = W/2), il retro con ingredienti e codice a barre ai lati
    const cx = W / 2;
    g.strokeStyle = m.oro; g.lineWidth = 10; g.strokeRect(5, 5, W - 10, H - 10);
    g.lineWidth = 2; g.strokeRect(18, 18, W - 36, H - 36);
    // fregi agli angoli del riquadro centrale
    const x0 = cx - 230, x1 = cx + 230;
    g.fillStyle = m.oro;
    for (const [x, y] of [[x0, 30], [x1, 30], [x0, H - 30], [x1, H - 30]]) { g.beginPath(); g.arc(x, y, 7, 0, Math.PI * 2); g.fill(); }
    g.beginPath(); g.moveTo(x0, 30); g.lineTo(x1, 30); g.moveTo(x0, H - 30); g.lineTo(x1, H - 30); g.strokeStyle = m.oro; g.lineWidth = 3; g.stroke();
    // stemma
    const sy = 96;
    g.save(); g.translate(cx, sy);
    g.fillStyle = m.oro; g.beginPath(); g.ellipse(0, 0, 70, 52, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = m.fondo; g.beginPath(); g.ellipse(0, 0, 62, 45, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = m.inchiostro; g.strokeStyle = m.inchiostro; g.lineWidth = 3;
    if (m.stemma === 'tappo') { g.beginPath(); for (let i = 0; i < 42; i++) { const a = i / 42 * Math.PI * 2, r = i % 2 ? 26 : 31; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill(); g.fillStyle = m.fondo; g.fillRect(-14, -14, 28, 7); g.fillRect(-4, -14, 8, 28); }
    else if (m.stemma === 'tre') { testo('3', 0, 3, 64, m.inchiostro, { contorno: m.oro }); }
    else if (m.stemma === 'muro') { for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) g.fillRect(-36 + k * 18 + (r % 2) * 9, -24 + r * 12, 16, 10); }
    else if (m.stemma === 'spighe') { for (const s of [-1, 1]) for (let k = 0; k < 6; k++) { g.beginPath(); g.ellipse(s * (10 + k * 3), 22 - k * 9, 5, 9, s * 0.5, 0, Math.PI * 2); g.fill(); } g.fillRect(-2, -30, 4, 60); }
    else if (m.stemma === 'bolle') { for (let k = 0; k < 9; k++) { g.beginPath(); g.arc(Math.sin(k * 2.3) * 28, 25 - k * 6, 4 + (k % 3) * 3, 0, Math.PI * 2); g.stroke(); } }
    else if (m.stemma === 'stella') { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 14 : 34; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill(); }
    g.restore();
    // nastro con il nome
    const ny = 190;
    g.fillStyle = m.inchiostro; g.beginPath(); g.moveTo(cx - 260, ny - 34); g.lineTo(cx + 260, ny - 34); g.lineTo(cx + 240, ny); g.lineTo(cx + 260, ny + 34); g.lineTo(cx - 260, ny + 34); g.lineTo(cx - 240, ny); g.fill();
    testo(m.nome, cx, ny + 2, 50, m.fondo, { max: 460 });
    testo(m.tipo, cx, 246, 24, m.inchiostro, { max: 420 });
    testo(m.nota, cx, 276, 17, m.inchiostro, { peso: 'italic', max: 420 });
    // medaglie ai lati del nome
    for (const s of [-1, 1]) {
      const mx = cx + s * 175, my = 92;
      g.fillStyle = m.oro; g.beginPath(); g.arc(mx, my, 30, 0, Math.PI * 2); g.fill();
      g.strokeStyle = m.fondo; g.lineWidth = 2; g.beginPath(); g.arc(mx, my, 24, 0, Math.PI * 2); g.stroke();
      testo(s < 0 ? 'ORO' : m.dal.replace('dal ', ''), mx, my, 15, m.fondo);
    }
    testo(m.dal, cx, 150, 16, m.oro, { peso: 'italic' });
    // retro: ingredienti, volume e codice a barre (ai due lati, si vede girando la bottiglia)
    const righe = ['Ingredienti: acqua, ' + (m.tipo.includes('BIBITA') || m.tipo.includes('COLA') ? 'zucchero, anidride carbonica, aromi' : 'malto d\'orzo, luppolo'), 'Conservare in luogo fresco e asciutto', `${cl} — vuoto a rendere`, 'Prodotto nel Campionato dei Tappi'];
    righe.forEach((r, i) => testo(r, 130, 80 + i * 26, 14, m.inchiostro, { peso: 'normal', max: 200 }));
    g.fillStyle = '#fff'; g.fillRect(W - 230, 200, 170, 80);
    g.fillStyle = '#000'; for (let x = 0; x < 150; x += 3) if ((x * 7919) % 5 < 3) g.fillRect(W - 220 + x, 206, (x % 4) + 1, 60);
    testo('8 012345 678905', W - 145, 273, 11, '#000', { peso: 'normal' });
    testo(cl, W - 145, 120, 40, m.inchiostro);
    return c;
  }
  const texDa = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  function creaOstacolo(t) {
    const g = new THREE.Group();
    const R = t.raggio, H = t.altezza, c = t.collo, hs = H * t.spalla;
    const punti = t.tozza
      ? [[0, 0.004], [R * 0.6, 0.002], [R * 0.93, 0], [R, R * 0.3], [R, hs], [R * 0.75, hs + H * 0.12], [c * 1.2, H * 0.78], [c, H * 0.93], [c * 1.2, H * 0.955], [c * 1.15, H * 0.985], [c * 0.95, H], [0, H]]
      : [[0, 0.004], [R * 0.6, 0.002], [R * 0.93, 0], [R, R * 0.3], [R, hs], [R * 0.9, hs + H * 0.05], [c * 1.15, H * 0.82], [c, H * 0.95], [c * 1.2, H * 0.965], [c * 1.15, H * 0.985], [c * 0.95, H], [0, H]];
    // vetro: lucido, riflessi dell'ambiente, colore e trasparenza del vetro vero (chiaro per le bibite, ambra o verde per le birre)
    const vetro = new THREE.MeshPhysicalMaterial({
      color: t.vetro, roughness: 0.04, metalness: 0, ior: 1.5, clearcoat: 1, clearcoatRoughness: 0.03,
      transparent: true, opacity: t.chiaro ? 0.16 : 0.6, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.6,
      specularIntensity: 1, sheen: 0,
    });
    const corpo = new THREE.Mesh(new THREE.LatheGeometry(punti.map(([x, y]) => new THREE.Vector2(x, y)), 40), vetro);
    corpo.renderOrder = 3; g.add(corpo);
    // liquido (le bottiglie sono piene e tappate): fino al collo, con l'aria sotto il tappo
    const k = 0.9, livello = H * (t.tozza ? 0.84 : 0.86);
    const pl = punti.filter(([, y]) => y < livello).map(([x, y]) => [x * k, Math.max(0.003, y)]);
    pl.push([c * k, livello], [0, livello]);
    const liq = new THREE.Mesh(new THREE.LatheGeometry(pl.map(([x, y]) => new THREE.Vector2(x, y)), 28),
      new THREE.MeshStandardMaterial({ color: t.liquido, roughness: 0.15, transparent: !t.chiaro, opacity: t.chiaro ? 1 : 0.92 }));
    liq.renderOrder = 2; g.add(liq);
    // fondo spesso, più scuro
    const fondo = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.92, R * 0.92, 0.006, 32), new THREE.MeshStandardMaterial({ color: t.vetro, roughness: 0.1, transparent: true, opacity: 0.85 }));
    fondo.position.y = 0.003; g.add(fondo);
    if (t.costine) for (let i = 0; i < 12; i++) { // costine verticali del vetro da bibita
      const a = (i / 12) * Math.PI * 2, cs = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0012, hs * 0.5, 6), vetro);
      cs.position.set(Math.cos(a) * R * 1.01, R * 0.35 + hs * 0.25, Math.sin(a) * R * 1.01); g.add(cs);
    }
    // etichetta principale (avvolge 3/4 del vetro) e collarino
    const cl = t.nome.match(/\d+ cl/)?.[0] ?? '33 cl';
    const hE = t.costine ? hs * 0.28 : hs * 0.5, yE = t.costine ? hs * 0.86 : hs * 0.48;
    const giro = Math.PI * 1.5;
    const et = new THREE.Mesh(new THREE.CylinderGeometry(R * 1.012, R * 1.012, hE, 40, 1, true, -giro / 2 + Math.PI, giro),
      new THREE.MeshStandardMaterial({ map: texDa(disegnaEtichetta(t.marchio, cl)), roughness: 0.55, side: THREE.DoubleSide }));
    et.position.y = yE; et.renderOrder = 4; g.add(et);
    const rc = c * 1.12, yC = H * 0.86;
    const coll = new THREE.Mesh(new THREE.CylinderGeometry(rc, rc * 1.08, H * 0.05, 28, 1, true),
      new THREE.MeshStandardMaterial({ map: texDa(disegnaEtichetta(t.marchio, cl, true)), roughness: 0.5, metalness: 0.2 }));
    coll.position.y = yC; coll.renderOrder = 4; g.add(coll);
    // tappo corona: 21 denti, metallo verniciato, con il bordo crespato
    const tp = new THREE.Mesh(geoTappoOst, new THREE.MeshStandardMaterial({ color: t.tappo, metalness: 0.75, roughness: 0.32 }));
    tp.position.y = H + 0.002; g.add(tp);
    const top = new THREE.Mesh(new THREE.CircleGeometry(0.0128, 24).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: t.tappo, metalness: 0.6, roughness: 0.25 }));
    top.position.y = H + 0.0052; g.add(top);
    for (const m of [corpo, liq, fondo, et, tp]) m.castShadow = true;
    return g;
  }
  const ORDINE_OST = Object.keys(TIPI_OST);
  const ostacoli = new Map();
  const gruppoOstacoli = new THREE.Group(); gruppoOstacoli.name = 'ostacoli'; radice.add(gruppoOstacoli);
  const geoTappoOst = new THREE.CylinderGeometry(0.0135, 0.0162, 0.0065, 21, 1, true);
  function togliOstacoli() {
    for (const o of ostacoli.values()) { gruppoOstacoli.remove(o.g); o.g.traverse((m) => { if (m.isMesh) { m.geometry !== geoTappoOst && m.geometry.dispose(); m.material.map?.dispose(); m.material.dispose(); } }); }
    ostacoli.clear();
  }
  function togliTutto() { togliOstacoli(); if (avvallamenti.length) impostaAvvallamenti([]); }
  // tappo di spumante aperto (a fungo): sughero agglomerato in testa, gambo schiacciato, capsula di latta e gabbietta.
  // Misure come SUGHERO_DEFAULT della fisica: testa Ø 30 mm, alto 40 mm (testa 16, gambo Ø 21), circa 7 g.
  // Origine al centro della base (la capsula, il sughero sta in piedi sulla testa), Y in alto: posa() riceve x, y, z, rotX, rotY, rotZ
  // direttamente da fis.statoOstacolo (y = quota della base, rotX/rotZ = inclinazione, rotY = rotazione su sé stesso).
  const SUGHERO = { raggioTesta: 0.015, altezzaTesta: 0.016, raggioGambo: 0.0105, lunghezza: 0.040, massa: 0.007 };
  let texSughero = null;
  function trama() {
    if (texSughero) return texSughero;
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#b07f4a'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) { // granuli del sughero agglomerato
      const v = Math.random(); g.fillStyle = v < 0.4 ? `rgba(120,80,40,${0.3 + Math.random() * 0.4})` : v < 0.8 ? `rgba(225,190,140,${0.3 + Math.random() * 0.4})` : 'rgba(70,45,20,0.6)';
      g.beginPath(); g.ellipse(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 3, 1 + Math.random() * 2, Math.random() * 3, 0, Math.PI * 2); g.fill();
    }
    texSughero = new THREE.CanvasTexture(c); texSughero.colorSpace = THREE.SRGBColorSpace; texSughero.wrapS = texSughero.wrapT = THREE.RepeatWrapping;
    return texSughero;
  }
  function creaSughero() {
    const g = new THREE.Group(), S = SUGHERO, L = S.lunghezza, y0 = -L / 2;
    const yT = y0 + L - S.altezzaTesta;
    // profilo a fungo: gambo un po' svasato in fondo (si è riallargato), testa bombata
    const prof = [[0, y0], [S.raggioGambo * 1.08, y0], [S.raggioGambo * 1.12, y0 + 0.003], [S.raggioGambo * 0.98, y0 + 0.012], [S.raggioGambo * 0.92, yT - 0.002],
      [S.raggioTesta * 0.92, yT], [S.raggioTesta, yT + 0.004], [S.raggioTesta, yT + S.altezzaTesta * 0.7], [S.raggioTesta * 0.9, y0 + L - 0.001], [0, y0 + L]];
    const matS = new THREE.MeshStandardMaterial({ map: trama(), roughness: 0.95, bumpMap: trama(), bumpScale: 0.6 });
    const corpo = new THREE.Mesh(new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 28), matS);
    corpo.castShadow = true; corpo.receiveShadow = true; g.add(corpo);
    // dischi di sughero naturale in fondo al gambo (le due rondelle più chiare)
    const ron = new THREE.MeshStandardMaterial({ color: '#e0c08a', roughness: 0.9 });
    for (const dy of [0.0015, 0.0055]) { const d = new THREE.Mesh(new THREE.CylinderGeometry(S.raggioGambo * 1.1, S.raggioGambo * 1.1, 0.0035, 24), ron); d.position.y = y0 + dy; g.add(d); }
    // capsula di latta dorata sulla testa e gabbietta di filo (muselet)
    const caps = new THREE.Mesh(new THREE.CylinderGeometry(S.raggioTesta * 0.88, S.raggioTesta * 0.9, 0.0012, 28), new THREE.MeshStandardMaterial({ color: '#d4af37', metalness: 0.85, roughness: 0.3 }));
    caps.position.y = y0 + L + 0.0006; caps.castShadow = true; g.add(caps);
    const filo = new THREE.MeshStandardMaterial({ color: '#c8ccd2', metalness: 0.9, roughness: 0.35 });
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      const curva = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, y0 + L + 0.0013, 0),
        new THREE.Vector3(Math.cos(a) * S.raggioTesta * 0.7, y0 + L + 0.0008, Math.sin(a) * S.raggioTesta * 0.7),
        new THREE.Vector3(Math.cos(a) * S.raggioTesta * 1.02, yT + S.altezzaTesta * 0.5, Math.sin(a) * S.raggioTesta * 1.02),
        new THREE.Vector3(Math.cos(a) * S.raggioGambo * 1.05, yT - 0.004, Math.sin(a) * S.raggioGambo * 1.05)]);
      const w = new THREE.Mesh(new THREE.TubeGeometry(curva, 12, 0.00045, 5), filo); w.castShadow = true; g.add(w);
    }
    const anello = new THREE.Mesh(new THREE.TorusGeometry(S.raggioGambo * 1.04, 0.0006, 5, 24).rotateX(Math.PI / 2), filo);
    anello.position.y = yT - 0.004; g.add(anello);
    // origine alla base, come per la fisica: il sughero sta in piedi sulla testa (capsula sul piano), Y verso l'alto
    const esterno = new THREE.Group();
    g.rotation.x = Math.PI; g.position.y = L / 2 + 0.0012;
    esterno.add(g);
    return esterno;
  }

  // avvallamenti: conche nel piano (disegnate nella texture della tavola, la tavola si rigenera quando cambiano)
  let avvallamenti = [];
  function impostaAvvallamenti(lista) {
    const nuovi = lista.map((a) => ({ x: a.x ?? 0, z: a.z ?? 1.5, raggio: a.raggio ?? 0.08, raggioX: a.raggioX ?? a.raggio ?? 0.08, raggioZ: a.raggioZ ?? a.raggio ?? 0.08, profondita: a.profondita ?? 0.002, id: a.id }));
    if (JSON.stringify(nuovi) === JSON.stringify(avvallamenti)) return;
    avvallamenti = nuovi;
    impostaLegno(legnoAttuale.id, semeLegno);
  }
  const categoriaDi = (o) => o.categoria ?? (o.tipo === 'sughero' ? 'sughero' : o.tipo === 'avvallamento' ? 'avvallamento' : 'bottiglia');

  function impostaOstacoli(lista = []) {
    togliOstacoli();
    lista = lista.slice(0, OST.max);
    impostaAvvallamenti(lista.filter((o) => categoriaDi(o) === 'avvallamento'));
    lista.forEach((o, i) => {
      const cat = categoriaDi(o);
      if (cat === 'avvallamento') return;
      if (cat === 'sughero') {
        const g = creaSughero();
        g.userData.tipo = 'sughero'; g.userData.categoria = 'sughero';
        g.userData.misure = { raggio: SUGHERO.raggioTesta, raggioTesta: SUGHERO.raggioTesta, raggioGambo: SUGHERO.raggioGambo, lunghezza: SUGHERO.lunghezza, massa: o.massa ?? SUGHERO.massa };
        // in piedi sulla testa, come lo mette la fisica (poi la posa arriva da fis.statoOstacolo via posa())
        g.rotation.set(0, (i * 1.3) % 1, 0);
        g.position.set(o.x ?? 0, o.y ?? 0, o.z ?? 1.5);
        gruppoOstacoli.add(g);
        ostacoli.set(o.id ?? i, { g, t: 9, a: 0, dir: 0, rotY: 0, mobile: true });
        return;
      }
      let tipo = o.tipo;
      if (tipo === 'caso') tipo = ORDINE_OST[Math.floor(Math.random() * ORDINE_OST.length)];
      if (!TIPI_OST[tipo]) tipo = 'birra33'; // anche 'bottiglia'
      const base = TIPI_OST[tipo];
      const t = (o.raggio || o.altezza) ? { ...base, raggio: o.raggio ?? base.raggio, altezza: o.altezza ?? base.altezza } : base;
      const g = creaOstacolo(t);
      g.userData.tipo = tipo; g.userData.misure = { raggio: t.raggio, altezza: t.altezza, massa: o.massa ?? base.massa };
      g.rotation.y = ((i * 0.37) % 0.6) - 0.3; // etichetta verso la zona di lancio, un po' girata
      g.position.set(o.x ?? 0, 0, o.z ?? 1.5);
      gruppoOstacoli.add(g);
      g.userData.categoria = 'bottiglia';
      ostacoli.set(o.id ?? i, { g, t: 9, a: 0, dir: 0, rotY: g.rotation.y });
    });
    return [...ostacoli.keys(), ...avvallamenti.map((a, k) => a.id ?? `avvallamento${k}`)];
  }
  /** Posa di un ostacolo mobile (sughero) dalla fisica: { x, y, z, rotX, rotY, rotZ } oppure { quaternion: {x,y,z,w} }. */
  function posaOstacolo(id, p = {}) {
    const o = ostacoli.get(id); if (!o) return;
    if (p.x !== undefined) o.g.position.set(p.x, p.y ?? o.g.position.y, p.z ?? o.g.position.z);
    if (p.quaternion) o.g.quaternion.set(p.quaternion.x, p.quaternion.y, p.quaternion.z, p.quaternion.w);
    else if (p.rotX !== undefined || p.rotY !== undefined || p.rotZ !== undefined) o.g.rotation.set(p.rotX ?? o.g.rotation.x, p.rotY ?? o.g.rotation.y, p.rotZ ?? o.g.rotation.z);
    if (p.visibile !== undefined) o.g.visible = !!p.visibile;
  }
  function colpitaOstacolo(id, intensita = 0.5, da) {
    const o = ostacoli.get(id); if (!o || o.mobile) return;
    // forma della fisica: colpita(id, { spinta m/s (~0,01-0,06), direzione {x,z} }); oppure intensita 0..1 e {x,z} del tappo
    let k = intensita, dir = null;
    if (intensita && typeof intensita === 'object') {
      k = (intensita.spinta ?? 0.03) / 0.06;
      const d = intensita.direzione; if (d && (d.x || d.z)) dir = Math.atan2(d.x, d.z);
    }
    o.t = 0; o.a = 0.025 + 0.11 * Math.min(1, Math.max(0, k));
    // si inclina nel verso della spinta (o dalla parte opposta al tappo)
    o.dir = dir ?? (da ? Math.atan2(o.g.position.x - da.x, o.g.position.z - da.z) : Math.random() * Math.PI * 2);
  }
  function aggiornaOstacoli(dt) {
    for (const o of ostacoli.values()) {
      if (o.t > 3 || o.mobile) continue;
      o.t += dt;
      const ang = o.a * Math.exp(-o.t * 3.2) * Math.sin(o.t * 22);
      o.g.rotation.set(Math.cos(o.dir) * ang, o.rotY, -Math.sin(o.dir) * ang);
    }
  }

  // posa del tappo-logo e della camera all'istante t (s) dell'intro
  const vA = new THREE.Vector3(), vB = new THREE.Vector3();
  function posaIntro(a) {
    const t = a.t, f = Math.min(1, t / a.D), s0 = R_TAPPO / 0.55;
    const L = PISTA.zMuro;
    if (a.breve) {
      if (logo) {
        const k = Math.min(1, f / 0.3);
        logoARiposo(0);
        if (k < 1) {
          logo.gruppo.position.y += (1 - k * k) * 5;
          logo.gruppo.rotation.set(0, (1 - k) * Math.PI * 4, 0);
        } else {
          const q = t - 0.3 * a.D;
          logo.gruppo.position.y += Math.abs(Math.sin(q * 9)) * 0.4 * Math.exp(-q * 4);
        }
      }
      posaCurva(a, Math.max(f, 0.55), f < 0.55);
      return;
    }
    // 1) tappo sulla bottiglia, 2) volo, 3) rotola sul legno, 4) rimbalzo sul muro e volo da logo
    let p = vA, rx = 0, ry = 0, rz = 0, scala = s0;
    if (t < a.tPop) {
      p.set(0, 0.236 + 0.004, 0.5); rx = Math.PI / 2;
      p.y += t > a.tPop - 0.15 ? Math.sin(t * 90) * 0.0015 : 0; // trema un attimo prima di saltare
    } else if (t < a.tPop + a.tVolo) {
      const u = t - a.tPop;
      const yf = R_TAPPO, y0 = 0.24, vy = (yf - y0 + 4.9 * a.tVolo * a.tVolo) / a.tVolo;
      p.set(0, y0 + vy * u - 4.9 * u * u, 0.5 + 0.55 * u);
      rx = Math.PI / 2 + u * 22; rz = u * 9;
    } else if (t < a.tMuro) {
      const u = t - a.tPop - a.tVolo;
      const z = a.z1 + a.v0 * u - 0.5 * a.dec * u * u;
      p.set(Math.sin(u * 5) * 0.01, R_TAPPO + Math.abs(Math.sin(u * 14)) * 0.004 * Math.exp(-u * 3), Math.min(z, L - R_TAPPO));
      ry = Math.PI / 2; rx = (z - a.z1) / R_TAPPO; rz = Math.sin(u * 3) * 0.08;
    } else if (logo) {
      const u = Math.min(1, (f - 0.3) / 0.16);
      a.curvaLogo.getPoint(ease(u), p);
      scala = s0 + (1 - s0) * Math.pow(u, 0.8);
      ry = (1 - u) * (1 - u) * Math.PI * 5; rz = Math.sin(u * Math.PI * 2) * 0.3;
    }
    if (logo) {
      if (f < 0.46) {
        logo.gruppo.position.copy(p);
        logo.gruppo.rotation.set(rx, ry, rz);
        logo.gruppo.scale.setScalar(scala);
      } else {
        const q = t - 0.46 * a.D;
        logoARiposo(0);
        logo.gruppo.position.y += Math.abs(Math.sin(q * 9)) * 0.5 * Math.exp(-q * 4);
        const sq = 1 + 0.18 * Math.exp(-q * 6) * Math.sin(q * 30);
        logo.gruppo.scale.set(sq, 2 - sq, 1);
      }
    }
    // camera: primo piano sulla bottiglia, poi segue il tappo, poi la curva verso il tabellone
    if (f < 0.3) {
      const pMacro = vB.set(0.2, 0.17, 0.22), gMacro = new THREE.Vector3(0, 0.2, 0.5);
      const cp = logo ? logo.gruppo.position : p;
      const pSegui = new THREE.Vector3(cp.x + 0.16, 0.09, Math.max(cp.z - 0.42, 0.05));
      const gSegui = new THREE.Vector3(cp.x, 0.03, cp.z + 0.35);
      const k = ease((t - a.tPop) / (a.tVolo + 0.35));
      cam.pos.lerpVectors(pMacro, pSegui, t < a.tPop ? 0 : k);
      cam.guarda.lerpVectors(gMacro, gSegui, t < a.tPop ? 0 : k);
      applicaCamera();
    } else posaCurva(a, f, false);
  }
  function posaCurva(a, f, ferma) {
    const { K, curvaP, curvaG } = a;
    let i = 0;
    while (i < K.length - 2 && f > K[i + 1][0]) i++;
    let loc = ferma ? 0 : (f - K[i][0]) / (K[i + 1][0] - K[i][0]);
    if (i === K.length - 2) loc = 1 - Math.pow(1 - Math.max(0, loc), 2.2);
    const u = Math.min(1, (i + Math.max(0, Math.min(1, loc))) / (K.length - 1));
    curvaP.getPoint(u, cam.pos);
    curvaG.getPoint(u, cam.guarda);
    applicaCamera();
  }
  const ease = (x) => { x = Math.min(1, Math.max(0, x)); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  function eseguiMomento(nome) {
    const a = introAtt;
    if (nome === 'stappo' && schiuma) {
      // schiuma che esce dal collo della bottiglia (gocce piccole, la camera è vicina)
      for (let k = 0; k < (qualita === 'bassa' ? 50 : 140); k++) {
        vB.set((Math.random() - 0.5) * 0.35, 0.5 + Math.random() * 1.1, (Math.random() - 0.3) * 0.35);
        schiuma.emetti(vA.set(0, 0.24, 0.5), vB, ['#f4e7c4', '#ffe9a8', '#ffffff'][k % 3], 0.5 + Math.random() * 0.5);
      }
    }
    if (nome === 'logo' && scintille && logo && !a.breve) scintille.scoppio(logo.gruppo.position, { n: 50, velocita: 1.6, colori: ['#ffffff', '#ffe14a'], durata: 0.6 });
    if (nome === 'pubblico') { ar?.pubblico?.esulta(1); ar?.flash?.(20); }
    if (nome === 'tabellone') {
      ar?.tabellone?.intro?.((1 - (a.breve ? 0.3 : 0.46)) * a.D * 1000);
      if (logo) scintille.scoppio(logo.gruppo.position, { n: qualita === 'bassa' ? 60 : 140, velocita: 3, colori: ['#ffe14a', '#ffffff', '#ff3b2f'], durata: 1.2 });
      ar?.flash?.(25);
    }
    if (nome === 'luci') { ar?.torri?.accendi({ intervallo: Math.min(0.25, a.D * 0.025) }); ar?.pubblico?.applaude(1); }
    try { a.cue?.(nome); } catch (err) { console.warn('ambiente: cue intro', err); }
  }
  function aggiornaIntro(dt) {
    const a = introAtt;
    a.t += dt;
    const f = Math.min(1, a.t / a.D);
    posaIntro(a);
    // scia di scintille dietro il logo in volo
    if (logo && !a.breve && f > 0.3 && f < 0.46) {
      for (let k = 0; k < (qualita === 'bassa' ? 2 : 5); k++) {
        vB.set((Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6 + 0.2, (Math.random() - 0.5) * 0.6);
        scintille.emetti(logo.gruppo.position, vB, ['#ffe14a', '#ffffff', '#ff9a1f', '#ff3b2f'][k % 4], 0.6 + Math.random() * 0.5);
      }
    }
    while (a.fuochi.length && a.t >= a.fuochi[0]) {
      a.fuochi.shift();
      const c = new THREE.Vector3((Math.random() - 0.5) * 6, 5.5 + Math.random() * 2.5, PISTA.zMuro + 10 + Math.random() * 3);
      const col = [['#ff3b2f', '#ffe14a'], ['#4fb6ff', '#ffffff'], ['#3dff6e', '#ffe14a'], ['#d07bff', '#ff9a1f']][Math.floor(Math.random() * 4)];
      scintille?.scoppio(c, { n: qualita === 'bassa' ? 70 : 150, velocita: 4.2, colori: col, durata: 1.7 });
    }
    while (a.iM < a.momenti.length && a.momenti[a.iM][1] <= f) eseguiMomento(a.momenti[a.iM++][0]);
    if (f >= 1) chiudiIntro(false);
  }
  function chiudiIntro(saltata) {
    const a = introAtt;
    if (!a) return;
    introAtt = null;
    if (a.far && camera) { camera.far = a.far; camera.updateProjectionMatrix(); }
    if (a.bottiglia) {
      gruppoSegni.remove(a.bottiglia);
      a.bottiglia.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); });
    }
    logoARiposo(0);
    if (saltata) {
      ar?.torri?.accendi({ intervallo: 0 });
      ar?.tabellone?.interrompi?.();
    }
    impostaVista('lancio', { istantanea: true });
    a.risolvi({ saltata });
  }
  /** Salta l'intro: camera subito in vista 'lancio', luci accese; la Promise si risolve con { saltata: true }. Nessuna cue. */
  function salta() { if (introAtt) chiudiIntro(true); }
  intro.salta = salta;
  Object.defineProperty(intro, 'attiva', { get: () => !!introAtt });

  // --- tappo-logo 3D: nell'intro nasce dal tappo della bottiglia e poi resta in cima al tabellone --
  const logo = ar ? creaLogo3D(0.55) : null;
  const scintille = ar ? creaParticelle(radice, { max: qualita === 'bassa' ? 700 : 1600, dimensione: 0.22 }) : null;
  const schiuma = ar ? creaParticelle(radice, { max: 160, dimensione: 0.01, gravita: 4, attrito: 2 }) : null;
  if (logo) radice.add(logo.gruppo);
  function posizioneCresta(v) {
    if (!tabelloneUnico) return v.set(0, 4, PISTA.zMuro + 8);
    tabelloneUnico.gruppo.getWorldPosition(v);
    return v.set(0, v.y + 1.28 + 0.55 + 0.05, v.z - 0.1);
  }
  let tLogo = 0;
  function logoARiposo(dt) {
    if (!logo) return;
    tLogo += dt;
    posizioneCresta(logo.gruppo.position);
    logo.gruppo.scale.setScalar(1);
    logo.gruppo.rotation.set(0, Math.sin(tLogo * 0.7) * 0.28, 0);
  }

  // --- riflettore che segue il tappo in corsa -------------------------------------
  const riflettore = new THREE.SpotLight('#fff4dc', 0, 5, Math.PI / 14, 0.65, 1.2);
  riflettore.position.set(0, 2.4, 0);
  riflettore.visible = qualita !== 'bassa';
  radice.add(riflettore, riflettore.target);
  let bersaglioLuce = null;
  const vLuce = new THREE.Vector3();
  function aggiornaRiflettore(dt) {
    riflettore.visible = qualita !== 'bassa';
    const b = bersaglioLuce ?? ((cam.modalita === 'segui' || cam.modalita === 'moviola') ? cam.bersaglio : null);
    let p = null;
    if (b) p = typeof b === 'function' ? v3(b()) : b.position ? vLuce.copy(b.position) : v3(b);
    const obiettivo = p ? 3.2 : 0;
    riflettore.intensity += (obiettivo - riflettore.intensity) * (1 - Math.exp(-dt * (p ? 6 : 2.5)));
    if (p) {
      riflettore.target.position.lerp(p, 1 - Math.exp(-dt * 12));
      riflettore.position.set(riflettore.target.position.x * 0.5, 2.4, riflettore.target.position.z - 0.7);
    }
  }

  // --- presentazione dei giocatori prima della partita (come in TV) ------------------
  let presAtt = null;
  function presentazione({ giocatori = [], durata = 6000, cue, titolo } = {}) {
    if (presAtt) chiudiPresentazione(true);
    const g = giocatori.slice(0, 4);
    let risolvi;
    const promessa = new Promise((r) => { risolvi = r; });
    promessa.salta = salta2;
    if (!g.length || !ar) { risolvi({ saltata: true }); return promessa; }
    if (introAtt) chiudiIntro(true);
    const D = Math.max(3, durata / 1000), n = g.length, L = PISTA.zMuro;
    const R = n <= 2 ? 0.115 : 0.07, passo = n <= 2 ? 0.28 : 0.15;
    const a = presAtt = { t: 0, D, n, g, cue, risolvi, titolo, caps: [], fatti: new Set(), pronto: false };
    ar.pubblico?.bandiere?.(g.map((x) => x.stato ?? x.bandiera).filter(Boolean));
    ar.tabellone?.interrompi?.();
    cam.modalita = 'presentazione';
    a.slot = (D * 0.6) / n;
    a.tVs = 0.1 * D + n * a.slot;
    caricaTappi.then(() => {
      if (presAtt !== a) return;
      g.forEach((x, i) => {
        const { gruppo, tappo } = creaTappoGigante({ set: x.set ?? 'stati', stato: x.stato ?? x.bandiera }, R);
        const xC = ((n - 1) / 2 - i) * passo; // il primo a sinistra guardando dal lancio, come sul tabellone
        gruppo.visible = false;
        gruppoSegni.add(gruppo);
        a.caps.push({ gruppo, tappo, x: xC, R, t0: 0.1 * D + i * a.slot });
      });
      a.pronto = true;
    });
    return promessa;
  }
  function aggiornaPresentazione(dt) {
    const a = presAtt;
    if (!a.pronto) return;
    a.t += dt;
    const t = a.t, L = PISTA.zMuro, zC = L - 0.42;
    const chiama = (nome, info) => { try { a.cue?.(nome, info); } catch (e) { console.warn(e); } };
    let focus = null;
    for (const [i, c] of a.caps.entries()) {
      const u = t - c.t0;
      if (u < 0) continue;
      c.gruppo.visible = true;
      // cade dall'alto girando, rimbalza e si ferma dritto con la faccia verso la camera
      const k = Math.min(1, u / 0.45);
      const y = c.R + (1 - k * k) * 1.4 + (k >= 1 ? Math.abs(Math.sin((u - 0.45) * 12)) * 0.05 * Math.exp(-(u - 0.45) * 5) : 0);
      c.gruppo.position.set(c.x, y, zC);
      c.gruppo.rotation.set(0, (1 - k) * Math.PI * 6 + (k >= 1 ? Math.sin(u * 2) * 0.15 : 0), 0);
      if (t > a.D - 0.6) { const s = Math.max(0.001, (a.D - t) / 0.6); c.gruppo.scale.setScalar(s); c.gruppo.position.y += (1 - s) * 0.6; }
      if (k >= 1 && !a.fatti.has(`e${i}`)) {
        a.fatti.add(`e${i}`);
        chiama('entra', { i });
        ar.pubblico?.esulta(0.9); ar.flash?.(16);
        for (let k = 0; k < 60; k++) schiuma?.emetti(c.gruppo.position, vB.set((Math.random() - 0.5) * 1.2, Math.random() * 1.2, (Math.random() - 0.5) * 1.2), ['#ffffff', '#ffe14a'][k % 2], 0.7);
        ar.tabellone?.evento?.({ tipo: 'presenta', giocatore: a.g[i], numero: a.n > 1 ? i + 1 : null, sottotitolo: a.titolo,
          durata: Math.max(900, a.slot * 1000 - 100) });
      }
      if (u >= 0 && t < a.tVs) focus = c;
    }
    if (t >= a.tVs && !a.fatti.has('vs')) {
      a.fatti.add('vs');
      chiama('vs');
      ar.pubblico?.ola?.(); ar.flash?.(30);
      ar.tabellone?.interrompi?.();
      ar.tabellone?.evento?.({ tipo: 'vs', giocatori: a.g, durata: Math.max(1200, (a.D - a.tVs) * 1000) });
    }
    // camera: primo piano sul tappo appena entrato, poi indietro su tutti con il tabellone dietro
    if (focus && t < a.tVs) {
      cam.posObiettivo.set(focus.x * 0.9 + 0.04, 0.13, zC - 0.62);
      cam.guardaObiettivo.set(focus.x * 0.8, 0.11, zC);
    } else {
      cam.posObiettivo.set(0, 0.42, L - 2.0);
      cam.guardaObiettivo.set(0, 0.55, L + 3);
    }
    const kk = 1 - Math.exp(-dt * 5);
    cam.pos.lerp(cam.posObiettivo, kk); cam.guarda.lerp(cam.guardaObiettivo, kk);
    applicaCamera();
    if (t >= a.D) { chiama('fine'); chiudiPresentazione(false); }
  }
  function chiudiPresentazione(saltata) {
    const a = presAtt;
    if (!a) return;
    presAtt = null;
    for (const c of a.caps) { gruppoSegni.remove(c.gruppo); c.tappo?.dispose?.(); }
    if (saltata) ar?.tabellone?.interrompi?.();
    impostaVista('lancio', { istantanea: saltata });
    a.risolvi({ saltata });
  }
  function salta2() { if (presAtt) chiudiPresentazione(true); }
  presentazione.salta = salta2;
  Object.defineProperty(presentazione, 'attiva', { get: () => !!presAtt });

  // --- premiazione di fine partita (ambiente-premiazione.js) ---------------------
  const vPremP = new THREE.Vector3(), vPremG = new THREE.Vector3();
  const arenaViva = { get pubblico() { return ar?.pubblico; }, get tabellone() { return ar?.tabellone; }, get torri() { return ar?.torri; } };
  const prem = ar ? creaPremiazione({ radice, PISTA, yPavimento: yTavolo - 0.83, arena: arenaViva, camera, qualita }) : null;
  /** Cerimonia: podio, tappi giganti, bandiere e inno, fuochi. Promise risolta a fine cerimonia ({ saltata }). */
  function premiazione({ podio = [], durata, cue } = {}) {
    if (!prem) { const p = Promise.resolve({ saltata: true }); p.salta = () => {}; return p; }
    if (introAtt) chiudiIntro(true);
    cam.modalita = 'premiazione'; cam.bersaglio = null;
    const p = prem.avvia({ podio, durata, cue });
    // a fine cerimonia la camera resta ferma dov'è finché il gioco non chiede un'altra vista
    p.then(({ saltata }) => {
      if (saltata) impostaVista('arena');
      else if (cam.modalita === 'premiazione') { cam.posObiettivo.copy(cam.pos); cam.guardaObiettivo.copy(cam.guarda); }
    });
    return p;
  }
  premiazione.salta = () => { prem?.salta(); };
  premiazione.togli = () => { prem?.togli(); };
  Object.defineProperty(premiazione, 'attiva', { get: () => !!prem?.attiva });

  // --- misure e segnaposto ------------------------------------------------
  const gruppoSegni = new THREE.Group();
  gruppoSegni.name = 'segni';
  radice.add(gruppoSegni);

  /** Distanza (m) del bordo anteriore di un oggetto di raggio `raggio` dal muro. */
  function distanzaDalMuro(posizione, raggio = 0) {
    return PISTA.zMuro - v3(posizione).z - raggio;
  }

  function formattaDistanza(d) {
    if (d < 0) d = 0;
    // tre decimali, come chiesto dalla persona: 6,103 cm / 1,253 m
    return d < 1 ? `${(d * 100).toFixed(3).replace('.', ',')} cm` : `${d.toFixed(3).replace('.', ',')} m`;
  }

  /**
   * Mostra una linea dal punto al muro con un'etichetta della distanza.
   * Restituisce { aggiorna(posizione), rimuovi(), distanza }.
   */
  function mostraMisura(posizione, { raggio = 0, colore = '#ffffff', testo } = {}) {
    const g = new THREE.Group();
    const matLinea = new THREE.LineDashedMaterial({ color: colore, dashSize: 0.01, gapSize: 0.006, depthTest: false });
    const geoLinea = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const linea = new THREE.Line(geoLinea, matLinea);
    linea.renderOrder = 10;
    const mat = new THREE.SpriteMaterial({ depthTest: false, transparent: true });
    const etichetta = new THREE.Sprite(mat);
    etichetta.scale.set(0.16, 0.04, 1);
    etichetta.renderOrder = 11;
    g.add(linea, etichetta);
    gruppoSegni.add(g);
    const h = {
      distanza: 0,
      aggiorna(pos) {
        const p = v3(pos);
        const a = new THREE.Vector3(p.x, 0.003, p.z + raggio);
        const b = new THREE.Vector3(p.x, 0.003, PISTA.zMuro);
        geoLinea.setFromPoints([a, b]);
        linea.computeLineDistances();
        h.distanza = distanzaDalMuro(p, raggio);
        mat.map?.dispose();
        mat.map = textureEtichetta(testo ?? formattaDistanza(h.distanza), colore);
        mat.needsUpdate = true;
        // etichetta appena dietro il tappo (verso il lancio), così è chiaro di chi è
        const zEt = p.z - raggio - 0.03;
        etichetta.position.set(Math.max(-PISTA.larghezza / 2 + 0.08, Math.min(PISTA.larghezza / 2 - 0.08, p.x)), 0.02, zEt);
        return h;
      },
      rimuovi() {
        gruppoSegni.remove(g);
        geoLinea.dispose(); matLinea.dispose(); mat.map?.dispose(); mat.dispose();
      },
    };
    return h.aggiorna(posizione);
  }

  /** Anello colorato sulla pista (es. posizione finale di un tappo). Restituisce { mesh, rimuovi() }. */
  function segnaPosizione(posizione, { colore = '#ffffff', raggio = 0.018 } = {}) {
    const p = v3(posizione);
    const m = new THREE.Mesh(new THREE.RingGeometry(raggio, raggio + 0.003, 40),
      new THREE.MeshBasicMaterial({ color: colore, transparent: true, opacity: 0.9, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(p.x, 0.0008, p.z);
    gruppoSegni.add(m);
    return { mesh: m, rimuovi() { gruppoSegni.remove(m); m.geometry.dispose(); m.material.dispose(); } };
  }

  function pulisciSegni() {
    for (const o of [...gruppoSegni.children]) {
      gruppoSegni.remove(o);
      o.traverse((x) => { x.geometry?.dispose(); if (x.material) { x.material.map?.dispose(); x.material.dispose(); } });
    }
  }

  // --- legno della tavola ---------------------------------------------------
  /** Cambia il legno della tavola (id da LEGNI). `seme` cambia la disposizione di venature e nodi. */
  let semeLegno = 7;
  function impostaLegno(id, seme = 7) {
    legnoAttuale = legnoDaId(id);
    const vecchia = tavola;
    semeLegno = seme;
    tavola = generaTavola(PISTA, legnoAttuale, seme, { qualita, avvallamenti });
    preparaTex(tavola.mappa); preparaTex(tavola.rilievo);
    piano.material.map = tavola.mappa;
    piano.material.bumpMap = tavola.rilievo;
    piano.material.roughnessMap = tavola.ruvidita;
    applicaSuperficie();
    piano.material.needsUpdate = true;
    vecchia.mappa.dispose(); vecchia.rilievo.dispose(); vecchia.ruvidita.dispose();
    return legnoAttuale;
  }

  // --- ombre di contatto (morbide, sotto i tappi) ----------------------------
  const texOmbra = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(0,0,0,0.75)'); gr.addColorStop(0.45, 'rgba(0,0,0,0.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const geoOmbra = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const ombreContatto = new Set();
  const vOmbra = new THREE.Vector3();
  /**
   * Ombra morbida di contatto che segue `oggetto` (Object3D) sul piano della pista.
   * Restituisce { rimuovi() }. Si sbiadisce se l'oggetto si alza o esce dalla pista.
   */
  function ombraSotto(oggetto, { raggio = 0.016 } = {}) {
    const m = new THREE.Mesh(geoOmbra, new THREE.MeshBasicMaterial({ map: texOmbra, transparent: true, depthWrite: false, opacity: 1 }));
    m.scale.setScalar(raggio * 2.6);
    m.renderOrder = 1;
    m.userData = { oggetto, raggio };
    gruppoSegni.add(m);
    ombreContatto.add(m);
    aggiornaOmbra(m);
    return { mesh: m, rimuovi() { ombreContatto.delete(m); gruppoSegni.remove(m); m.material.dispose(); } };
  }
  function aggiornaOmbra(m) {
    const o = m.userData.oggetto;
    if (!o.parent) { m.visible = false; return; }
    o.getWorldPosition(vOmbra);
    m.position.set(vOmbra.x, 0.0006, vOmbra.z);
    const fuori = Math.abs(vOmbra.x) > PISTA.larghezza / 2 || vOmbra.z < PISTA.zInizio || vOmbra.z > PISTA.zMuro;
    const alto = Math.max(0, vOmbra.y - 0.004);
    m.visible = o.visible && !fuori && alto < 0.05;
    m.material.opacity = Math.max(0, 1 - alto * 25);
  }

  // --- festeggiamenti in pista: coriandoli e onda luminosa sopra il tappo -----
  const MAX_CORI = qualita === 'bassa' ? 90 : 220;
  const cori = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.008, 0.012),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }), MAX_CORI);
  cori.frustumCulled = false;
  cori.count = 0;
  gruppoSegni.add(cori);
  const particelle = [];
  const onde = [];
  const COLORI_FESTA = {
    perfetto: ['#ffe14a', '#ffffff', '#ffb000'], fascia3: ['#ff3b2f', '#ffe14a', '#ffffff'], vittoria: ['#ff3b2f', '#3dff6e', '#4fb6ff', '#ffe14a', '#d07bff'],
    carambola: ['#d07bff', '#4fb6ff', '#ffffff'], scontro: ['#ffffff', '#ffd27a'], cappotto: ['#ffe14a', '#ff3b2f'],
  };
  const mQ = new THREE.Matrix4(), qQ = new THREE.Quaternion(), eQ = new THREE.Euler(), vQ = new THREE.Vector3(), sQ = new THREE.Vector3(1, 1, 1), cQ = new THREE.Color();
  /**
   * Effetto in pista per un evento del tiro (stesso formato di tabellone.evento):
   * coriandoli che esplodono sopra e.posizione {x, z} e un'onda luminosa sul legno.
   */
  function festeggia(e = {}) {
    if (['fascia3', 'wow', 'perfetto', 'jackpot', 'vittoria', 'cappotto'].includes(e.tipo)) ar?.festa?.(Math.max(0.5, e.intensita ?? 1));
    const p = e.posizione ?? { x: 0, z: PISTA.zMuro - 0.1 };
    const col = COLORI_FESTA[e.tipo] ?? ['#ffe14a', '#ffffff'];
    const k = Math.max(0.3, Math.min(1, e.intensita ?? 0.8));
    const n = Math.round((e.tipo === 'vittoria' || e.tipo === 'perfetto' ? 1 : 0.5) * MAX_CORI * k);
    for (let i = 0; i < n; i++) {
      if (particelle.length >= MAX_CORI) particelle.shift();
      const a = Math.random() * Math.PI * 2, v = 0.3 + Math.random() * 0.6;
      particelle.push({
        x: p.x, y: 0.02, z: p.z, vx: Math.cos(a) * v * 0.5, vy: 0.9 + Math.random() * 0.9 * k, vz: Math.sin(a) * v * 0.5,
        rx: Math.random() * 6, ry: Math.random() * 6, vr: 6 + Math.random() * 10, vita: 1.8 + Math.random(), t: 0,
        col: col[i % col.length],
      });
    }
    if (['perfetto', 'fascia3', 'vittoria', 'rimbalzo', 'sponda', 'carambola'].includes(e.tipo)) {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 48).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: col[0], transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false }));
      m.position.set(p.x, 0.001, p.z);
      m.scale.setScalar(0.02);
      gruppoSegni.add(m);
      onde.push({ m, t: 0 });
    }
  }
  function aggiornaFesta(dt) {
    for (let i = onde.length - 1; i >= 0; i--) {
      const o = onde[i];
      o.t += dt;
      o.m.scale.setScalar(0.02 + o.t * 0.35);
      o.m.material.opacity = Math.max(0, 0.9 - o.t * 1.2);
      if (o.t > 0.8) { gruppoSegni.remove(o.m); o.m.geometry.dispose(); o.m.material.dispose(); onde.splice(i, 1); }
    }
    if (!particelle.length && cori.count === 0) return;
    let j = 0;
    for (let i = particelle.length - 1; i >= 0; i--) {
      const q = particelle[i];
      q.t += dt;
      if (q.t > q.vita) { particelle.splice(i, 1); continue; }
      q.vy -= 2.2 * dt; // gravità attenuata: i coriandoli planano
      q.vx *= 0.985; q.vz *= 0.985; q.vy = Math.max(q.vy, -0.35);
      q.x += q.vx * dt; q.y = Math.max(0.001, q.y + q.vy * dt); q.z += q.vz * dt;
      q.rx += q.vr * dt; q.ry += q.vr * 0.7 * dt;
    }
    for (const q of particelle) {
      if (j >= MAX_CORI) break;
      eQ.set(q.rx, q.ry, 0); qQ.setFromEuler(eQ);
      vQ.set(q.x, q.y, q.z);
      mQ.compose(vQ, qQ, sQ);
      cori.setMatrixAt(j, mQ);
      cori.setColorAt(j, cQ.set(q.col));
      j++;
    }
    cori.count = j;
    cori.instanceMatrix.needsUpdate = true;
    if (cori.instanceColor) cori.instanceColor.needsUpdate = true;
  }

  // --- input: punto sulla pista sotto il puntatore -------------------------
  const raycaster = new THREE.Raycaster();
  const pianoY = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  /**
   * Da un evento puntatore (o {clientX, clientY}) al punto sul piano orizzontale a quota y, o null.
   * Servono la camera e l'elemento canvas del renderer.
   */
  function puntoSuPista(evento, cameraUsata = camera, elemento = renderer?.domElement, y = 0) {
    if (!cameraUsata || !elemento) return null;
    const r = elemento.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((evento.clientX - r.left) / r.width) * 2 - 1,
      -((evento.clientY - r.top) / r.height) * 2 + 1,
    );
    raycaster.setFromCamera(ndc, cameraUsata);
    pianoY.constant = -y;
    const out = new THREE.Vector3();
    return raycaster.ray.intersectPlane(pianoY, out) ? out : null;
  }

  /** Vero se (x, z) è sopra il piano della pista, fra le sponde e prima del muro. */
  function dentroPista(posizione, raggio = 0) {
    const p = v3(posizione);
    return Math.abs(p.x) <= PISTA.larghezza / 2 - raggio && p.z >= PISTA.zInizio + raggio && p.z <= PISTA.zMuro - raggio;
  }

  // --- ciclo ----------------------------------------------------------------
  /** Da chiamare a ogni frame: anima l'elastico e, se gestita, la camera. */
  function aggiorna(dt) {
    controllaFps(dt);
    dt = Math.min(dt, 0.1);
    aggiornaElastico(dt);
    scintille?.aggiorna(dt);
    schiuma?.aggiorna(dt);
    if (!introAtt) logoARiposo(dt);
    aggiornaRiflettore(dt);
    aggiornaOstacoli(dt);
    if (introAtt) aggiornaIntro(dt);
    else if (presAtt) aggiornaPresentazione(dt);
    else if (prem?.aggiorna(dt, vPremP, vPremG) && cam.modalita === 'premiazione') {
      cam.pos.copy(vPremP); cam.guarda.copy(vPremG); cam.posObiettivo.copy(vPremP); cam.guardaObiettivo.copy(vPremG); applicaCamera();
    } else aggiornaCamera(dt);
    ar?.aggiorna(dt);
    for (const m of ombreContatto) aggiornaOmbra(m);
    aggiornaFesta(dt);
  }

  // --- effetti finali (antialiasing, bagliore, vignettatura) ------------------
  let effetti = renderer && camera ? creaEffetti(renderer, scene, camera, { qualita }) : null;

  // --- qualità grafica: cambio al volo e scelta automatica -----------------------
  let suQualita = null;
  const misura = { t: 0, n: 0, somma: 0, avvio: 0 };
  /**
   * Cambia la qualità grafica senza ricaricare: 'bassa' | 'media' | 'alta' | 'auto'.
   * Ricostruisce effetti, tavola, ombre e arena (fra una partita e l'altra). Promise con il livello effettivo.
   */
  function impostaQualita(q) {
    if (!LIVELLI.includes(q) && q !== 'auto') return Promise.reject(new Error(`Qualità sconosciuta: ${q}. Valori: auto, ${LIVELLI.join(', ')}`));
    qualitaVoluta = q;
    misura.avvio = 0; misura.n = 0; misura.somma = 0;
    return applicaLivello(q === 'auto' ? stimaQualita(renderer) : q);
  }
  function applicaLivello(nuova) {
    if (nuova === qualita) { applicaPixelRatio(renderer, qualita); return Promise.resolve(qualita); }
    return new Promise((risolvi) => requestAnimationFrame(() => {
      qualita = nuova;
      applicaPixelRatio(renderer, qualita);
      if (renderer) renderer.shadowMap.type = qualita === 'bassa' ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
      sole.shadow.mapSize.setScalar(DIM_OMBRA[qualita]);
      sole.shadow.map?.dispose(); sole.shadow.map = null;
      effetti?.distruggi();
      effetti = renderer && camera ? creaEffetti(renderer, scene, camera, { qualita }) : null;
      impostaLegno(legnoAttuale.id, semeLegno);
      if (ar) {
        prem?.togli();
        ar.distruggi();
        ar = creaArena(radice, PISTA, { renderer, yPavimento: yTavolo - 0.83, qualita, tema: temaId, tabellone: tabelloneUnico });
        if (!hdriRT && ar.ambienteMappa) scene.environment = ar.ambienteMappa;
      }
      risolvi(qualita);
    }));
  }
  // in 'auto': se per 4 s il telefono sta sotto i 38 fps, scende di un livello (mai durante intro e premiazione)
  function controllaFps(dtVero) {
    if (qualitaVoluta !== 'auto' || qualita === 'bassa' || introAtt || presAtt || prem?.attiva) return;
    if (document.hidden || dtVero > 0.5) return;
    misura.avvio += dtVero;
    if (misura.avvio < 3) return;
    misura.somma += dtVero; misura.n++;
    if (misura.somma < 4) return;
    const fps = misura.n / misura.somma;
    misura.somma = 0; misura.n = 0;
    if (fps < 38) {
      const giu = qualita === 'alta' ? 'media' : 'bassa';
      misura.avvio = 0;
      applicaLivello(giu).then((q) => { try { suQualita?.(q); } catch (e) { console.warn(e); } });
    }
  }
  /** Disegna il fotogramma con gli effetti (usalo al posto di renderer.render(scene, camera)). */
  // --- ottimizzazioni invisibili (la persona non vuole cali di qualità durante il gioco) ----------------
  // Ombre: la mappa delle ombre (fino a 4096²) si ricalcola solo se un oggetto che fa ombra si è mosso o
  // ruotato (somma di controllo delle matrici), altrimenti si riusa quella del fotogramma prima: identica.
  // amb.risparmio resta per compatibilità ma non taglia più niente di visibile.
  let suRisparmio = null, casters = [], tCasters = 9, firmaOmbre = NaN;
  function firmaCasters() {
    let f = 0;
    for (const o of casters) { if (!o.visible) { f += 7.77; continue; } const e = o.matrixWorld.elements; for (let k = 0; k < 16; k++) f += e[k] * (k + 1); }
    return f;
  }
  function inMovimento() {
    return !!(introAtt || presAtt || prem?.attiva || cam.modalita === 'segui' || cam.modalita === 'moviola' || cam.modalita === 'intro'
      || ar?.tabellone?.inAnimazione || cam.pos.distanceToSquared(cam.posObiettivo) > 1e-6);
  }
  function render(dt = 1 / 60) {
    if (renderer && renderer.shadowMap.enabled) {
      tCasters += dt;
      if (tCasters > 1) { // l'elenco si aggiorna ogni secondo (tappi nuovi, bottiglie, arena cambiata)
        tCasters = 0; casters = [];
        scene.traverse((o) => { if (o.isMesh && o.castShadow) casters.push(o); });
        firmaOmbre = NaN;
      }
      scene.updateMatrixWorld();
      const f = firmaCasters() + casters.length;
      renderer.shadowMap.autoUpdate = false;
      if (f !== firmaOmbre || prem?.attiva || introAtt) { renderer.shadowMap.needsUpdate = true; firmaOmbre = f; }
    }
    if (effetti) effetti.render();
    else if (renderer && camera) renderer.render(scene, camera);
  }

  /** Toglie tutto dalla scena e libera la memoria GPU. */
  function distruggi() {
    togliOstacoli();
    scene.remove(radice);
    radice.traverse((o) => {
      o.geometry?.dispose();
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      mats.forEach((m) => { m.map?.dispose(); m.dispose(); });
    });
    scene.background = sfondoPrecedente;
    scene.fog = nebbiaPrecedente;
    scene.environment = ambientePrecedente;
    scene.environmentIntensity = intensitaAmbPrecedente;
    prem?.togli();
    ar?.distruggi();
    effetti?.distruggi();
    distrutto = true;
    hdriRT?.dispose();
  }

  const vIniziale = VISTE[VISTE[vista] ? vista : 'lancio'];
  return {
    // interfaccia attesa da gioco.js
    zMuro: PISTA.zMuro,
    larghezza: PISTA.larghezza,
    lunghezza: PISTA.lunghezza,
    aggiorna,
    camera: { posizione: [...vIniziale.pos], guarda: [...vIniziale.guarda] },
    // extra
    get dimensioni() { return Object.freeze({ ...PISTA, legno: legnoAttuale.id, nodi: tavola.nodi.map((n) => ({ ...n })) }); },
    elasticoDimensioni: Object.freeze({ ...ELASTICO }),
    viste: VISTE,
    radice, pista: gruppoPista, segni: gruppoSegni, decorazioni: ambienteDeco,
    luci: { emisfera, sole, faretto },
    collisori,
    elastico,
    telecamera: {
      impostaVista, segui, moviola,
      tipiMoviola: TIPI_MOVIOLA,
      get inquadratura() { return cam.modalita === 'moviola' ? mv.tipo : null; },
      get modalita() { return cam.modalita; },
      set rapidita(v) { cam.rapidita = v; },
      get rapidita() { return cam.rapidita; },
    },
    distanzaDalMuro, formattaDistanza, mostraMisura, segnaPosizione, pulisciSegni,
    puntoSuPista, dentroPista,
    render, ombraSotto, festeggia, intro, premiazione, presentazione,
    /** Compatibilità: le ottimizzazioni sono sempre attive e invisibili; non si taglia più la qualità. */
    get risparmio() { return risparmioVoluto; },
    set risparmio(v) { risparmioVoluto = v === 'auto' ? 'auto' : !!v; },
    get risparmioAttivo() { return false; },
    set suRisparmio(fn) { suRisparmio = fn; },
    /** 60 durante il gioco: la qualità non cala mai. (Il gioco può fermare il ciclo quando l'app è in secondo piano.) */
    get fpsConsigliati() { return 60; },
    get inMovimento() { return inMovimento(); },
    /** Bottiglie-ostacolo: imposta([{ id, x, z }]) (max 3), togli(), colpita(id, intensita 0..1, {x,z} del tappo). */
    ostacoli: {
      imposta: impostaOstacoli, togli: togliTutto, colpita: colpitaOstacolo, posa: posaOstacolo,
      categorie: [{ id: 'bottiglia', nome: 'Bottiglia' }, { id: 'sughero', nome: 'Tappo di spumante' }, { id: 'avvallamento', nome: 'Avvallamento' }],
      sughero: { ...SUGHERO },
      get avvallamenti() { return avvallamenti.map((a) => ({ ...a })); },
      get lista() { return [...ostacoli.entries()].map(([id, o]) => ({ id, categoria: o.g.userData.categoria, tipo: o.g.userData.tipo, x: o.g.position.x, y: o.g.position.y, z: o.g.position.z, ...o.g.userData.misure })); },
      /** [{ id, nome, marchio, raggio, altezza (m), massa (kg) }], stessi id di TIPI_BOTTIGLIA in fisica.js */
      tipi: Object.entries(TIPI_OST).map(([id, t]) => ({ id, nome: t.nome, marchio: t.marchio.nome, raggio: t.raggio, altezza: t.altezza, massa: t.massa })),
      raggio: OST.raggio, altezza: OST.altezza, max: OST.max,
    },
    /** Riflettore che segue il tappo: parte da solo con telecamera.segui; segui(oggetto | null) per guidarlo a mano. */
    riflettore: { segui(o) { bersaglioLuce = o ?? null; }, luce: riflettore },
    get effetti() { return effetti; },
    /** Qualità scelta ('auto', 'bassa', 'media', 'alta') e quella in uso. */
    get qualita() { return qualitaVoluta; },
    get qualitaEffettiva() { return qualita; },
    impostaQualita,
    /** Chiamata quando 'auto' abbassa la qualità da solo: (livello) => {}. */
    set suQualita(f) { suQualita = f; },
    get pubblico() { return ar?.pubblico ?? null; },
    tabellone: tabelloneUnico,
    /** Ambientazioni disponibili: [{ id, nome, icona }]. */
    arene: ARENE,
    /** Id dell'ambientazione attuale (null con arena: false). */
    get arena() { return ar ? temaId : null; },
    impostaArena,
    impostaLegno,
    get legno() { return legnoAttuale.id; },
    /** Nodi visibili della tavola, in coordinate mondo: [{ x, z, raggio, raggioX, raggioZ }]. */
    get nodi() { return tavola.nodi.map((n) => ({ ...n })); },
    /**
     * Irregolarità visibili della tavola, in coordinate mondo (le stesse disegnate):
     * { legno, nodi:[{x,z,raggio,raggioX,raggioZ}], zone:[{tipo:'usura'|'macchia',x,z,raggio,raggioX,raggioZ}],
     *   scanalature:[{tipo:'longitudinale',x,zDa,zA,larghezza,profondita} | {tipo:'trasversale',z,xDa,xA,larghezza,profondita}] }
     */
    get irregolarita() {
      return {
        legno: legnoAttuale.id,
        nodi: tavola.nodi.map((n) => ({ ...n })),
        zone: tavola.zone.map((n) => ({ ...n })),
        scanalature: tavola.scanalature.map((n) => ({ ...n })),
        avvallamenti: avvallamenti.map((a) => ({ ...a })),
      };
    },
    distruggi,
  };
}
