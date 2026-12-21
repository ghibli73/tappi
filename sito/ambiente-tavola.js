// ambiente-tavola.js — Superficie della tavola di gioco: assi di legno con fughe (scanalature),
// giunte di testa, nodi, invecchiamento (corsia lucidata dai lanci, macchie, graffi, ammaccature, sporco ai bordi).
// Genera tre texture (colore, rilievo, ruvidità) e, nelle stesse posizioni, i dati delle irregolarità
// in coordinate mondo per fisica.js. Usato da ambiente.js (stesso agente). Interfaccia in docs/ambiente.md.

import * as THREE from 'three';

function rumore(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

// fasce dei punti (distanza dal muro del bordo anteriore del tappo, metri) — regola del gameplay
export const FASCE_PUNTI = Object.freeze([
  { punti: 3, da: 0, a: 0.05, tinta: 'rgba(200,30,40,0.55)' },
  { punti: 2, da: 0.05, a: 0.20, tinta: 'rgba(30,100,200,0.42)' },
  { punti: 1, da: 0.20, a: 0.50, tinta: 'rgba(40,150,70,0.36)' },
]);

const ASSI = 4;                 // assi affiancate lungo la pista
const FUGA_LARGHEZZA = 0.0025;  // m
const FUGA_PROFONDITA = 0.0012; // m
const GIUNTA_LARGHEZZA = 0.002;
const GIUNTA_PROFONDITA = 0.001;

/**
 * @returns {{ mappa, rilievo, ruvidita, nodi, zone, scanalature }}
 */
export function generaTavola(PISTA, legno, seme = 7, { qualita = 'media' } = {}) {
  const bassa = qualita === 'bassa', alta = qualita === 'alta';
  const zMin = PISTA.zInizio, zMax = PISTA.zMuro, L = zMax - zMin, larg = PISTA.larghezza;
  const H = bassa ? 2048 : 4096;                       // ≤ 4096: limite sicuro sui telefoni
  const W = bassa ? 384 : alta ? 1024 : 640;
  const pxM = W / larg;                                // px per metro lungo x
  const pyM = H / L;                                   // px per metro lungo z
  // canvas y=0 → z = zMuro; canvas x=0 → x = +larg/2 (la geometria è ruotata di 180°)
  const zy = (z) => ((zMax - z) / L) * H;
  const xp = (x) => ((larg / 2 - x) / larg) * W;
  const zDaY = (y) => zMax - (y / H) * L;
  const xDaP = (p) => larg / 2 - (p / W) * larg;

  const r = rumore(seme * 7919 + legno.id.length * 31);
  const cC = canvas(W, H), g = cC.getContext('2d');           // colore
  const kb = 0.5;                                             // rilievo a metà risoluzione
  const cB = canvas(Math.round(W * kb), Math.round(H * kb)), b = cB.getContext('2d');
  const kr = 0.125;                                           // ruvidità a 1/8
  const cR = canvas(Math.round(W * kr), Math.round(H * kr)), q = cR.getContext('2d');
  b.scale(kb, kb);
  q.scale(kr, kr);

  b.fillStyle = 'rgb(128,128,128)'; b.fillRect(0, 0, W, H);
  q.fillStyle = 'rgb(150,150,150)'; q.fillRect(0, 0, W, H);   // ruvidità di base ~0,59

  const [vr, vg, vb] = legno.vena;
  const scanalature = [];
  const zone = [];
  const nodi = [];

  // --- assi e giunte di testa ------------------------------------------------
  const lAsse = W / ASSI;
  const segmenti = []; // { x0, x1 (px), y0, y1 (px) }
  for (let a = 0; a < ASSI; a++) {
    let z = zMin;
    let primo = 0.3 + r() * 1.0;
    while (z < zMax) {
      const lung = primo || 0.9 + r() * 0.8;
      primo = 0;
      const z2 = Math.min(zMax, z + lung);
      segmenti.push({ x0: a * lAsse, x1: (a + 1) * lAsse, y0: zy(z2), y1: zy(z), seme: r() * 1000 });
      if (z2 < zMax - 0.05) {
        scanalature.push({ tipo: 'trasversale', z: z2, xDa: xDaP((a + 1) * lAsse), xA: xDaP(a * lAsse),
          larghezza: GIUNTA_LARGHEZZA, profondita: GIUNTA_PROFONDITA });
      }
      z = z2;
    }
  }
  for (let a = 1; a < ASSI; a++) {
    scanalature.push({ tipo: 'longitudinale', x: xDaP(a * lAsse), zDa: zMin, zA: zMax,
      larghezza: FUGA_LARGHEZZA, profondita: FUGA_PROFONDITA });
  }

  // nodi (prima, perché le venature ci girano attorno)
  const nNodi = Math.round(legno.nodi * (L / 4) * (0.8 + r() * 0.5));
  const nodiPx = [];
  for (let i = 0; i < nNodi; i++) {
    const rx = 5 + r() * 12, ry = rx * (1.6 + r() * 1.4);
    nodiPx.push({ x: 16 + r() * (W - 32), y: r() * H, rx: rx * (W / 512), ry: ry * (W / 512) });
  }
  const deviazione = (x0, y) => {
    let dx = 0;
    for (const n of nodiPx) {
      const ex = (x0 - n.x) / (n.rx * 3), ey = (y - n.y) / (n.ry * 2.2);
      const f = Math.exp(-(ex * ex + ey * ey));
      dx += Math.sign(x0 - n.x || 1) * n.rx * 2.2 * f;
    }
    return dx;
  };

  // ogni segmento d'asse: tinta propria e venature proprie (discontinue alle giunte)
  for (const s of segmenti) {
    const rs = rumore(Math.floor(s.seme * 1e3));
    g.save();
    g.beginPath(); g.rect(s.x0, s.y0, s.x1 - s.x0, s.y1 - s.y0); g.clip();
    g.fillStyle = legno.base;
    g.fillRect(s.x0, s.y0, s.x1 - s.x0, s.y1 - s.y0);
    const t = rs() - 0.5;
    g.fillStyle = t > 0 ? `rgba(255,245,225,${t * 0.16})` : `rgba(40,20,0,${-t * 0.18})`;
    g.fillRect(s.x0, s.y0, s.x1 - s.x0, s.y1 - s.y0);
    const nV = Math.round(legno.venature / ASSI * (W / 512) * 1.2);
    for (let i = 0; i < nV; i++) {
      const x0 = s.x0 + rs() * (s.x1 - s.x0), w = 0.5 + rs() * 2.4, fase = rs() * 6.28, freq = 0.0006 + rs() * 0.002;
      g.strokeStyle = `rgba(${vr},${vg},${vb},${0.1 + rs() * 0.3})`;
      g.lineWidth = w;
      g.beginPath();
      for (let y = s.y0 - 12; y <= s.y1 + 12; y += 10) {
        const x = x0 + Math.sin(y * freq + fase) * legno.ondulazione + deviazione(x0, y);
        if (y === s.y0 - 12) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
      if (i % 3 === 0) { // venature anche nel rilievo, appena accennate
        b.strokeStyle = `rgba(90,90,90,${0.12 + rs() * 0.1})`;
        b.lineWidth = w;
        b.save(); b.beginPath(); b.rect(s.x0, s.y0, s.x1 - s.x0, s.y1 - s.y0); b.clip();
        b.beginPath();
        for (let y = s.y0 - 12; y <= s.y1 + 12; y += 14) {
          const x = x0 + Math.sin(y * freq + fase) * legno.ondulazione + deviazione(x0, y);
          if (y === s.y0 - 12) b.moveTo(x, y); else b.lineTo(x, y);
        }
        b.stroke(); b.restore();
      }
    }
    // fiamme (venatura a "cattedrale") su qualche asse
    if (rs() < 0.5) {
      const cx = s.x0 + (s.x1 - s.x0) * (0.3 + rs() * 0.4), cy = s.y0 + (s.y1 - s.y0) * rs();
      for (let k = 1; k < 7; k++) {
        g.strokeStyle = `rgba(${vr},${vg},${vb},${0.12 + rs() * 0.1})`;
        g.lineWidth = 1 + rs();
        g.beginPath();
        g.ellipse(cx, cy, k * 4 * (W / 512), k * 26 * (W / 512), 0, Math.PI * 0.05, Math.PI * 0.95);
        g.stroke();
      }
    }
    // bordi dell'asse leggermente smussati e più scuri
    const gr = g.createLinearGradient(s.x0, 0, s.x1, 0);
    gr.addColorStop(0, 'rgba(50,25,5,0.22)'); gr.addColorStop(0.06, 'rgba(50,25,5,0)');
    gr.addColorStop(0.94, 'rgba(50,25,5,0)'); gr.addColorStop(1, 'rgba(50,25,5,0.22)');
    g.fillStyle = gr;
    g.fillRect(s.x0, s.y0, s.x1 - s.x0, s.y1 - s.y0);
    g.restore();
  }

  // nodi: anelli scuri, cuore scuro, leggero rilievo e un po' più lisci
  for (const n of nodiPx) {
    for (let k = 5; k >= 1; k--) {
      g.strokeStyle = `rgba(${vr * 0.55},${vg * 0.55},${vb * 0.55},${0.2 + 0.1 * (5 - k)})`;
      g.lineWidth = 1.2 * (W / 512);
      g.beginPath(); g.ellipse(n.x, n.y, n.rx * k / 3.75, n.ry * k / 3.75, 0, 0, Math.PI * 2); g.stroke();
    }
    const gr = g.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.rx * 0.8);
    gr.addColorStop(0, `rgba(${vr * 0.35},${vg * 0.35},${vb * 0.35},0.95)`);
    gr.addColorStop(1, `rgba(${vr * 0.5},${vg * 0.5},${vb * 0.5},0)`);
    g.fillStyle = gr;
    g.beginPath(); g.ellipse(n.x, n.y, n.rx * 0.8, n.ry * 0.6, 0, 0, Math.PI * 2); g.fill();
    // crepa nel cuore del nodo
    g.strokeStyle = 'rgba(20,10,0,0.7)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(n.x, n.y - n.ry * 0.4); g.lineTo(n.x + n.rx * 0.15, n.y + n.ry * 0.35); g.stroke();
    b.fillStyle = 'rgba(175,175,175,0.8)';
    b.beginPath(); b.ellipse(n.x, n.y, n.rx * 1.2, n.ry * 1.1, 0, 0, Math.PI * 2); b.fill();
    b.fillStyle = 'rgba(70,70,70,0.9)';
    b.beginPath(); b.ellipse(n.x, n.y, n.rx * 0.35, n.ry * 0.3, 0, 0, Math.PI * 2); b.fill();
    q.fillStyle = 'rgba(115,115,115,0.9)';
    q.beginPath(); q.ellipse(n.x, n.y, n.rx * 1.3, n.ry * 1.2, 0, 0, Math.PI * 2); q.fill();
    const mPerPx = 1 / pxM;
    const nm = {
      x: xDaP(n.x), z: zDaY(n.y),
      raggio: ((n.rx + n.ry) / 2) * (4 / 3) * mPerPx,
      raggioX: n.rx * (4 / 3) * mPerPx,
      raggioZ: n.ry * (4 / 3) / pyM,
    };
    if (nm.z >= zMin && nm.z <= zMax) nodi.push(nm);
  }

  // --- segnature dipinte (un po' consumate) -----------------------------------
  const sc = W / 512;
  g.textBaseline = 'middle';
  for (let d = 1.0; d < PISTA.lunghezza - 0.01; d += 0.5) {
    const y = zy(PISTA.zMuro - d);
    g.fillStyle = 'rgba(40,25,10,0.5)';
    g.fillRect(0, y - 2 * sc, W, 4 * sc);
    g.font = `bold ${Math.round(34 * sc)}px sans-serif`;
    g.textAlign = 'left';
    g.fillStyle = 'rgba(40,25,10,0.62)';
    g.fillText(`${d.toFixed(1).replace('.', ',')} m`, 12 * sc, y - 26 * sc);
  }
  // fasce dei punti davanti al muro (bordo anteriore del tappo): < 5 cm = 3, < 20 cm = 2, < 50 cm = 1
  for (const f of FASCE_PUNTI) {
    const y0 = zy(PISTA.zMuro - f.da), y1 = zy(PISTA.zMuro - f.a); // y0 più vicino al muro
    g.fillStyle = f.tinta;
    g.fillRect(0, y0, W, y1 - y0);
    g.fillStyle = 'rgba(250,246,236,0.9)';
    g.fillRect(0, y1 - 2.5 * sc, W, 5 * sc);               // linea di confine dipinta
    const hF = y1 - y0;
    const fs = Math.min(hF * 0.85, 150 * sc);
    g.font = `900 ${Math.round(fs)}px "Lilita One", Impact, sans-serif`;
    g.textAlign = 'center';
    g.fillStyle = 'rgba(255,255,255,0.88)';
    g.strokeStyle = 'rgba(40,20,5,0.55)'; g.lineWidth = Math.max(1, fs * 0.05);
    for (const xf of f.da === 0 ? [0.5] : [0.25, 0.75]) {
      g.strokeText(String(f.punti), W * xf, (y0 + y1) / 2 + fs * 0.04);
      g.fillText(String(f.punti), W * xf, (y0 + y1) / 2 + fs * 0.04);
    }
    if (hF > 60 * sc) {
      g.font = `bold ${Math.round(22 * sc)}px sans-serif`;
      g.fillStyle = 'rgba(255,255,255,0.8)';
      g.fillText(f.punti === 1 ? 'PUNTO' : 'PUNTI', W * 0.5, (y0 + y1) / 2);
    }
  }
  g.fillStyle = '#b8232a';
  g.fillRect(0, zy(0) - 5 * sc, W, 10 * sc);
  g.font = `bold ${Math.round(30 * sc)}px sans-serif`;
  g.textAlign = 'center';
  g.fillText('LANCIO', W / 2, zy(0) + 32 * sc);

  // --- invecchiamento ---------------------------------------------------------
  // patina: chiazze larghe e tenui
  for (let i = 0; i < 60; i++) {
    const x = r() * W, y = r() * H, rr = (30 + r() * 90) * sc;
    const gr = g.createRadialGradient(x, y, 0, x, y, rr);
    const scuro = r() < 0.6;
    gr.addColorStop(0, scuro ? `rgba(60,35,10,${0.05 + r() * 0.06})` : `rgba(255,240,210,${0.04 + r() * 0.05})`);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(x - rr, y - rr, rr * 2, rr * 2);
  }
  // corsia centrale lucidata e schiarita dal passaggio dei tappi (più consumata vicino al lancio)
  {
    const zA = PISTA.zMuro - 0.15, zDa = -0.05;
    const cx = xp(0), lx = 0.09 * pxM;
    for (let y = zy(zA); y < zy(zDa); y += 4) {
      const f = (y - zy(zA)) / (zy(zDa) - zy(zA)); // 0 al muro, 1 al lancio
      const gr = g.createLinearGradient(cx - lx, 0, cx + lx, 0);
      const a = 0.05 + 0.1 * f;
      gr.addColorStop(0, 'rgba(255,248,230,0)'); gr.addColorStop(0.5, `rgba(255,248,230,${a})`); gr.addColorStop(1, 'rgba(255,248,230,0)');
      g.fillStyle = gr;
      g.fillRect(cx - lx, y, lx * 2, 4);
    }
    const gq = q.createLinearGradient(cx - lx, 0, cx + lx, 0);
    gq.addColorStop(0, 'rgba(95,95,95,0)'); gq.addColorStop(0.5, 'rgba(95,95,95,0.85)'); gq.addColorStop(1, 'rgba(95,95,95,0)');
    q.fillStyle = gq;
    q.fillRect(cx - lx, zy(zA), lx * 2, zy(zDa) - zy(zA));
    zone.push({ tipo: 'usura', x: 0, z: (zA + zDa) / 2, raggioX: 0.09, raggioZ: (zA - zDa) / 2, raggio: (0.09 + (zA - zDa) / 2) / 2 });
  }
  // macchie (birra secca, sporco): alone scuro con bordo più marcato, più ruvide
  const nMacchie = 3 + Math.floor(r() * 4);
  for (let i = 0; i < nMacchie; i++) {
    const zc = 0.15 + r() * (PISTA.zMuro - 0.4), xc = (r() - 0.5) * (larg - 0.1);
    const rX = 0.02 + r() * 0.04, rZ = rX * (0.8 + r() * 0.7);
    const x = xp(xc), y = zy(zc), rxp = rX * pxM, ryp = rZ * pyM;
    g.save();
    g.translate(x, y);
    for (let k = 0; k < 6; k++) {
      const ox = (r() - 0.5) * rxp * 0.6, oy = (r() - 0.5) * ryp * 0.6;
      g.fillStyle = `rgba(${70 + r() * 30},${40 + r() * 20},10,${0.08 + r() * 0.08})`;
      g.beginPath(); g.ellipse(ox, oy, rxp * (0.5 + r() * 0.5), ryp * (0.5 + r() * 0.5), r() * 3, 0, Math.PI * 2); g.fill();
    }
    g.strokeStyle = 'rgba(60,30,5,0.25)'; g.lineWidth = 1.5 * sc;
    g.beginPath(); g.ellipse(0, 0, rxp, ryp, r(), 0, Math.PI * 2); g.stroke();
    g.restore();
    q.fillStyle = 'rgba(205,205,205,0.85)';
    q.beginPath(); q.ellipse(x, y, rxp, ryp, 0, 0, Math.PI * 2); q.fill();
    zone.push({ tipo: 'macchia', x: xc, z: zc, raggioX: rX, raggioZ: rZ, raggio: (rX + rZ) / 2 });
  }
  // graffi: per lo più lungo la pista
  for (let i = 0; i < (bassa ? 70 : 140); i++) {
    const x = r() * W, y = r() * H, len = (8 + r() * 50) * sc, ang = (r() - 0.5) * (r() < 0.8 ? 0.4 : 3);
    const chiaro = r() < 0.6;
    g.strokeStyle = chiaro ? `rgba(255,245,225,${0.15 + r() * 0.25})` : `rgba(50,25,5,${0.15 + r() * 0.2})`;
    g.lineWidth = 0.6 + r() * 0.8;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(ang) * len, y + Math.cos(ang) * len); g.stroke();
    b.strokeStyle = 'rgba(80,80,80,0.6)'; b.lineWidth = 1.2;
    b.beginPath(); b.moveTo(x, y); b.lineTo(x + Math.sin(ang) * len, y + Math.cos(ang) * len); b.stroke();
  }
  // ammaccature: piccole conche scure con riflesso chiaro
  for (let i = 0; i < (bassa ? 25 : 50); i++) {
    const x = r() * W, y = r() * H, rr = (1.5 + r() * 3.5) * sc;
    g.fillStyle = `rgba(60,30,8,${0.2 + r() * 0.2})`;
    g.beginPath(); g.ellipse(x, y, rr, rr * (0.7 + r() * 0.6), r() * 3, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,250,235,0.25)';
    g.beginPath(); g.arc(x - rr * 0.3, y - rr * 0.3, rr * 0.35, 0, Math.PI * 2); g.fill();
    const gb = b.createRadialGradient(x, y, 0, x, y, rr * 1.6);
    gb.addColorStop(0, 'rgba(40,40,40,0.9)'); gb.addColorStop(1, 'rgba(128,128,128,0)');
    b.fillStyle = gb; b.fillRect(x - rr * 2, y - rr * 2, rr * 4, rr * 4);
  }
  // sporco lungo le sponde e nella zona di lancio
  for (const lato of [0, W]) {
    const gr = g.createLinearGradient(lato, 0, lato === 0 ? 22 * sc : W - 22 * sc, 0);
    gr.addColorStop(0, 'rgba(40,22,5,0.35)'); gr.addColorStop(1, 'rgba(40,22,5,0)');
    g.fillStyle = gr;
    g.fillRect(lato === 0 ? 0 : W - 22 * sc, 0, 22 * sc, H);
  }
  g.fillStyle = 'rgba(50,28,8,0.1)';
  g.fillRect(0, zy(0), W, H - zy(0));

  // --- fughe e giunte (sopra a tutto: sono incise) -------------------------------
  const fugaPx = Math.max(1.5, FUGA_LARGHEZZA * pxM);
  for (const sN of scanalature) {
    if (sN.tipo === 'longitudinale') {
      const x = xp(sN.x);
      g.fillStyle = 'rgba(30,15,3,0.85)'; g.fillRect(x - fugaPx / 2, 0, fugaPx, H);
      g.fillStyle = 'rgba(255,240,210,0.18)'; g.fillRect(x + fugaPx / 2, 0, 1, H);
      b.fillStyle = 'rgb(10,10,10)'; b.fillRect(x - fugaPx, 0, fugaPx * 2, H);
      q.fillStyle = 'rgb(220,220,220)'; q.fillRect(x - fugaPx, 0, fugaPx * 2, H);
    } else {
      const y = zy(sN.z), x0 = xp(sN.xA), x1 = xp(sN.xDa);
      const gh = Math.max(1.5, GIUNTA_LARGHEZZA * pyM);
      g.fillStyle = 'rgba(30,15,3,0.8)'; g.fillRect(x0, y - gh / 2, x1 - x0, gh);
      b.fillStyle = 'rgb(20,20,20)'; b.fillRect(x0, y - gh, x1 - x0, gh * 2);
    }
  }

  const mappa = new THREE.CanvasTexture(cC);
  mappa.colorSpace = THREE.SRGBColorSpace;
  const rilievo = new THREE.CanvasTexture(cB);
  const ruvidita = new THREE.CanvasTexture(cR);
  return { mappa, rilievo, ruvidita, nodi, zone, scanalature };
}
