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
export function generaTavola(PISTA, legno, seme = 7, { qualita = 'media', avvallamenti = [] } = {}) {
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

  const [vr, vg, vb] = legno.vena ?? legno.rgbScuro ?? [80, 80, 80];
  const scanalature = [];
  const zone = [];
  const nodi = [];

  // --- assi e giunte di testa ------------------------------------------------
  const segmenti = []; // { x0, x1 (px), y0, y1 (px) }
  const nAssi = legno.assi ?? ASSI;
  const lAsse = W / nAssi;
  for (let a = 0; a < nAssi; a++) {
    let z = zMin;
    let primo = legno.lastra ? 0 : 0.3 + r() * 1.0;
    while (z < zMax) {
      const lung = primo || (legno.lastra ? legno.lastra * (0.9 + r() * 0.2) : 0.9 + r() * 0.8);
      primo = 0;
      const z2 = Math.min(zMax, z + lung);
      segmenti.push({ x0: a * lAsse, x1: (a + 1) * lAsse, y0: zy(z2), y1: zy(z), seme: r() * 1000 });
      if (z2 < zMax - 0.05 && legno.giunte !== false) {
        scanalature.push({ tipo: 'trasversale', z: z2, xDa: xDaP((a + 1) * lAsse), xA: xDaP(a * lAsse),
          larghezza: GIUNTA_LARGHEZZA, profondita: GIUNTA_PROFONDITA });
      }
      z = z2;
    }
  }
  if (legno.giunte !== false) for (let a = 1; a < nAssi; a++) {
    scanalature.push({ tipo: 'longitudinale', x: xDaP(a * lAsse), zDa: zMin, zA: zMax,
      larghezza: legno.fuga ?? FUGA_LARGHEZZA, profondita: legno.profonditaFuga ?? FUGA_PROFONDITA });
  }

  // nodi (prima, perché le venature ci girano attorno)
  const nNodi = legno.famiglia && legno.famiglia !== 'legno' ? 0 : Math.round(legno.nodi * (L / 4) * (0.8 + r() * 0.5));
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

  const speciale = legno.famiglia && legno.famiglia !== 'legno';
  if (speciale) superficieSpeciale({ legno, g, b, q, W, H, r, segmenti, nodi, zone, scanalature, xp, zy, xDaP, zDaY, pxM, pyM, zMin, zMax, larg, sc0: W / 512 });
  // ogni segmento d'asse: tinta propria e venature proprie (discontinue alle giunte)
  if (!speciale) for (const s of segmenti) {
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
  if (!speciale) for (const n of nodiPx) {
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
    g.fillStyle = legno.inchiostro ?? 'rgba(40,25,10,0.5)';
    g.fillRect(0, y - 2 * sc, W, 4 * sc);
    g.font = `bold ${Math.round(34 * sc)}px sans-serif`;
    g.textAlign = 'left';
    g.fillStyle = legno.inchiostro ?? 'rgba(40,25,10,0.62)';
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
  if (!speciale) for (let i = 0; i < 60; i++) {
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
  const nMacchie = speciale ? 0 : 3 + Math.floor(r() * 4);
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
  for (let i = 0; i < (speciale ? 0 : bassa ? 70 : 140); i++) {
    const x = r() * W, y = r() * H, len = (8 + r() * 50) * sc, ang = (r() - 0.5) * (r() < 0.8 ? 0.4 : 3);
    const chiaro = r() < 0.6;
    g.strokeStyle = chiaro ? `rgba(255,245,225,${0.15 + r() * 0.25})` : `rgba(50,25,5,${0.15 + r() * 0.2})`;
    g.lineWidth = 0.6 + r() * 0.8;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(ang) * len, y + Math.cos(ang) * len); g.stroke();
    b.strokeStyle = 'rgba(80,80,80,0.6)'; b.lineWidth = 1.2;
    b.beginPath(); b.moveTo(x, y); b.lineTo(x + Math.sin(ang) * len, y + Math.cos(ang) * len); b.stroke();
  }
  // ammaccature: piccole conche scure con riflesso chiaro
  for (let i = 0; i < (speciale ? 0 : bassa ? 25 : 50); i++) {
    const x = r() * W, y = r() * H, rr = (1.5 + r() * 3.5) * sc;
    g.fillStyle = `rgba(60,30,8,${0.2 + r() * 0.2})`;
    g.beginPath(); g.ellipse(x, y, rr, rr * (0.7 + r() * 0.6), r() * 3, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,250,235,0.25)';
    g.beginPath(); g.arc(x - rr * 0.3, y - rr * 0.3, rr * 0.35, 0, Math.PI * 2); g.fill();
    const gb = b.createRadialGradient(x, y, 0, x, y, rr * 1.6);
    gb.addColorStop(0, 'rgba(40,40,40,0.9)'); gb.addColorStop(1, 'rgba(128,128,128,0)');
    b.fillStyle = gb; b.fillRect(x - rr * 2, y - rr * 2, rr * 4, rr * 4);
  }
  if (legno.creepy) legnoRovinato({ g, b, q, W, H, r, nodi, zone, scanalature, xp, zy, xDaP, zDaY, pxM, pyM, zMin, zMax, larg, sc, bassa });
  // sporco lungo le sponde e nella zona di lancio
  if (!speciale) for (const lato of [0, W]) {
    const gr = g.createLinearGradient(lato, 0, lato === 0 ? 22 * sc : W - 22 * sc, 0);
    gr.addColorStop(0, 'rgba(40,22,5,0.35)'); gr.addColorStop(1, 'rgba(40,22,5,0)');
    g.fillStyle = gr;
    g.fillRect(lato === 0 ? 0 : W - 22 * sc, 0, 22 * sc, H);
  }
  if (!speciale) { g.fillStyle = 'rgba(50,28,8,0.1)'; g.fillRect(0, zy(0), W, H - zy(0)); }

  // --- avvallamenti: conche leggere (1-3 mm) consumate nel piano ---------------------
  // Colore: legno più chiaro e opaco al centro (consumato), il bordo verso la luce (sole da +x, davanti) un filo
  // più scuro e quello opposto più chiaro, come con la luce radente; rilievo: conca morbida; ruvidità: più liscia.
  for (const a of avvallamenti) {
    // profilo (1−q)² come in fisica: il gradiente del rilievo lo segue con tre tappe
    const x = xp(a.x), y = zy(a.z), rx = (a.raggioX ?? a.raggio) * pxM, ry = (a.raggioZ ?? a.raggio) * pyM, k = Math.min(1, (a.profondita ?? 0.002) / 0.003);
    g.save(); g.translate(x, y); g.scale(1, ry / rx);
    const gc = g.createRadialGradient(0, 0, 0, 0, 0, rx);
    gc.addColorStop(0, `rgba(255,246,225,${0.16 * k})`); gc.addColorStop(0.55, `rgba(255,246,225,${0.08 * k})`); gc.addColorStop(1, 'rgba(255,246,225,0)');
    g.fillStyle = gc; g.beginPath(); g.arc(0, 0, rx, 0, Math.PI * 2); g.fill();
    // ombra morbida sul lato verso la luce (la parete interna che non la vede) e riflesso sul lato opposto
    const go = g.createRadialGradient(rx * 0.35, 0, rx * 0.2, rx * 0.2, 0, rx);
    go.addColorStop(0, 'rgba(60,35,15,0)'); go.addColorStop(0.7, `rgba(60,35,15,${0.22 * k})`); go.addColorStop(1, 'rgba(60,35,15,0)');
    g.fillStyle = go; g.beginPath(); g.arc(0, 0, rx, 0, Math.PI * 2); g.fill();
    const gl = g.createRadialGradient(-rx * 0.35, 0, rx * 0.2, -rx * 0.2, 0, rx);
    gl.addColorStop(0, 'rgba(255,250,235,0)'); gl.addColorStop(0.72, `rgba(255,250,235,${0.18 * k})`); gl.addColorStop(1, 'rgba(255,250,235,0)');
    g.fillStyle = gl; g.beginPath(); g.arc(0, 0, rx, 0, Math.PI * 2); g.fill();
    // venature consumate: qualche graffio circolare lasciato dai tappi che ci girano dentro
    for (let i = 0; i < 6; i++) { g.strokeStyle = `rgba(255,245,225,${0.08 + r() * 0.08})`; g.lineWidth = 0.8; g.beginPath(); g.arc(0, 0, rx * (0.3 + r() * 0.5), r() * 6, r() * 6 + 1.5); g.stroke(); }
    g.restore();
    b.save(); b.translate(x, y); b.scale(1, ry / rx);
    const gb = b.createRadialGradient(0, 0, 0, 0, 0, rx);
    const dz = Math.round(60 * k);
    for (const [q0, h] of [[0, 1], [0.3, 0.83], [0.5, 0.56], [0.7, 0.26], [0.85, 0.08], [1, 0]]) { const v = Math.round(128 - dz * h); gb.addColorStop(q0, `rgba(${v},${v},${v},${h > 0 ? 1 : 0})`); }
    b.fillStyle = gb; b.beginPath(); b.arc(0, 0, rx, 0, Math.PI * 2); b.fill(); b.restore();
    q.save(); q.translate(x, y); q.scale(1, ry / rx);
    const gq = q.createRadialGradient(0, 0, 0, 0, 0, rx);
    gq.addColorStop(0, 'rgba(105,105,105,0.7)'); gq.addColorStop(1, 'rgba(105,105,105,0)');
    q.fillStyle = gq; q.beginPath(); q.arc(0, 0, rx, 0, Math.PI * 2); q.fill(); q.restore();
  }

  // --- fughe e giunte (sopra a tutto: sono incise) -------------------------------
  const fugaPx = Math.max(1.5, (legno.fuga ?? FUGA_LARGHEZZA) * pxM);
  for (const sN of scanalature) {
    if (sN.tipo === 'longitudinale') {
      const x = xp(sN.x);
      g.fillStyle = legno.coloreFuga ?? 'rgba(30,15,3,0.85)'; g.fillRect(x - fugaPx / 2, 0, fugaPx, H);
      g.fillStyle = 'rgba(255,240,210,0.18)'; g.fillRect(x + fugaPx / 2, 0, 1, H);
      b.fillStyle = 'rgb(10,10,10)'; b.fillRect(x - fugaPx, 0, fugaPx * 2, H);
      q.fillStyle = 'rgb(220,220,220)'; q.fillRect(x - fugaPx, 0, fugaPx * 2, H);
    } else {
      const y = zy(sN.z), x0 = xp(sN.xA), x1 = xp(sN.xDa);
      const gh = Math.max(1.5, GIUNTA_LARGHEZZA * pyM);
      g.fillStyle = legno.coloreFuga ?? 'rgba(30,15,3,0.8)'; g.fillRect(x0, y - gh / 2, x1 - x0, gh);
      b.fillStyle = 'rgb(20,20,20)'; b.fillRect(x0, y - gh, x1 - x0, gh * 2);
    }
  }

  const mappa = new THREE.CanvasTexture(cC);
  mappa.colorSpace = THREE.SRGBColorSpace;
  const rilievo = new THREE.CanvasTexture(cB);
  const ruvidita = new THREE.CanvasTexture(cR);
  return { mappa, rilievo, ruvidita, nodi, zone, scanalature };
}


// ---------------------------------------------------------------------------
// Superfici speciali (metalli, pietra, vetro, ghiaccio, panno): stessi dati per la fisica
// (scanalature = giunte fra lastre, nodi = rivetti o bolle, zone = ossido, neve, gesso).
// ---------------------------------------------------------------------------
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
function nodoM(o, x, y, rx, ry) {
  const n = { x: o.xDaP(x), z: o.zDaY(y), raggioX: rx / o.pxM, raggioZ: ry / o.pyM };
  n.raggio = (n.raggioX + n.raggioZ) / 2;
  if (n.z >= o.zMin && n.z <= o.zMax) o.nodi.push(n);
  return n;
}
function zonaM(o, tipo, xc, zc, rX, rZ, extra = {}) { o.zone.push({ tipo, x: xc, z: zc, raggioX: rX, raggioZ: rZ, raggio: (rX + rZ) / 2, ...extra }); }

function superficieSpeciale(o) {
  const { legno: m, g, b, q, W, H, r, segmenti, sc0: sc } = o;
  const base = m.rgb, chiaro = m.rgbChiaro ?? base, scuro = m.rgbScuro ?? base;
  q.fillStyle = `rgb(${m.ruvido ?? 150},${m.ruvido ?? 150},${m.ruvido ?? 150})`; q.fillRect(0, 0, W, H);
  for (const s of segmenti) {
    const rs = rumore(Math.floor(s.seme * 1e3));
    const w = s.x1 - s.x0, h = s.y1 - s.y0;
    g.save(); g.beginPath(); g.rect(s.x0, s.y0, w, h); g.clip();
    // tinta di fondo della lastra, con una leggera sfumatura
    const t = (rs() - 0.5) * (m.varia ?? 0.12);
    const gr = g.createLinearGradient(s.x0, s.y0, s.x1, s.y1);
    const mix = (c, k) => c.map((v) => Math.max(0, Math.min(255, Math.round(v * (1 + k)))));
    gr.addColorStop(0, rgba(mix(base, t + 0.06), 1)); gr.addColorStop(0.5, rgba(mix(base, t), 1)); gr.addColorStop(1, rgba(mix(base, t - 0.08), 1));
    g.fillStyle = gr; g.fillRect(s.x0, s.y0, w, h);
    if (m.famiglia === 'metallo') {
      // spazzolatura lungo la pista
      for (let i = 0; i < w * 1.6; i++) {
        const x = s.x0 + rs() * w;
        g.fillStyle = rs() < 0.5 ? rgba(chiaro, 0.05 + rs() * 0.12) : rgba(scuro, 0.05 + rs() * 0.12);
        g.fillRect(x, s.y0, 0.6 + rs(), h);
      }
      // riflessi larghi (lamiera non perfettamente piana)
      for (let k = 0; k < 3; k++) {
        const y = s.y0 + rs() * h, hh = (60 + rs() * 200) * sc;
        const gl = g.createLinearGradient(0, y - hh, 0, y + hh);
        gl.addColorStop(0, rgba(chiaro, 0)); gl.addColorStop(0.5, rgba(chiaro, 0.18)); gl.addColorStop(1, rgba(chiaro, 0));
        g.fillStyle = gl; g.fillRect(s.x0, y - hh, w, hh * 2);
      }
      if (m.martellato) for (let i = 0; i < (w * h) / (900 * sc * sc); i++) { // rame martellato: tante piccole conche
        const x = s.x0 + rs() * w, y = s.y0 + rs() * h, rr = (4 + rs() * 6) * sc;
        const gm = g.createRadialGradient(x - rr * 0.3, y - rr * 0.3, 0, x, y, rr);
        gm.addColorStop(0, rgba(chiaro, 0.35)); gm.addColorStop(0.7, rgba(scuro, 0.12)); gm.addColorStop(1, rgba(scuro, 0));
        g.fillStyle = gm; g.beginPath(); g.arc(x, y, rr, 0, Math.PI * 2); g.fill();
        const gb = b.createRadialGradient(x, y, 0, x, y, rr);
        gb.addColorStop(0, 'rgba(105,105,105,0.6)'); gb.addColorStop(1, 'rgba(128,128,128,0)');
        b.fillStyle = gb; b.fillRect(x - rr, y - rr, rr * 2, rr * 2);
      }
      // bordo della lamiera ripiegato e rivetti lungo le giunte
      g.fillStyle = rgba(scuro, 0.5); g.fillRect(s.x0, s.y0, w, 3 * sc); g.fillRect(s.x0, s.y1 - 3 * sc, w, 3 * sc);
      if (m.rivetti) for (const y of [s.y0 + 9 * sc, s.y1 - 9 * sc]) for (let i = 0; i < 2; i++) {
        const x = s.x0 + w * (0.1 + i * 0.8), rr = 4 * sc;
        const gv = g.createRadialGradient(x - rr * 0.35, y - rr * 0.35, 0, x, y, rr);
        gv.addColorStop(0, rgba(chiaro, 1)); gv.addColorStop(1, rgba(scuro, 1));
        g.fillStyle = gv; g.beginPath(); g.arc(x, y, rr, 0, Math.PI * 2); g.fill();
        b.fillStyle = 'rgba(200,200,200,0.9)'; b.beginPath(); b.arc(x, y, rr, 0, Math.PI * 2); b.fill();
        nodoM(o, x, y, rr, rr);
      }
    } else if (m.famiglia === 'pietra') {
      // marmo: venature a zig-zag sfumate
      for (let k = 0; k < 7; k++) {
        let x = s.x0 + rs() * w, y = s.y0 - 20;
        const ang = (rs() - 0.5) * 1.2, spessore = 0.6 + rs() * 2.2;
        g.strokeStyle = rgba(scuro, 0.18 + rs() * 0.35); g.lineWidth = spessore * sc * 1.5;
        g.beginPath(); g.moveTo(x, y);
        while (y < s.y1 + 20) { x += Math.sin(ang) * 30 * sc + (rs() - 0.5) * 26 * sc; y += 18 * sc + rs() * 30 * sc; g.lineTo(x, y); }
        g.stroke();
        if (rs() < 0.5) { g.strokeStyle = rgba(chiaro, 0.4); g.lineWidth = 0.6; g.stroke(); }
      }
      for (let k = 0; k < 40; k++) { // nuvole di colore
        const x = s.x0 + rs() * w, y = s.y0 + rs() * h, rr = (20 + rs() * 60) * sc;
        const gn = g.createRadialGradient(x, y, 0, x, y, rr);
        gn.addColorStop(0, rgba(rs() < 0.5 ? scuro : chiaro, 0.06)); gn.addColorStop(1, rgba(base, 0));
        g.fillStyle = gn; g.fillRect(x - rr, y - rr, rr * 2, rr * 2);
      }
    } else if (m.famiglia === 'vetro') {
      // vetro scuro: profondità, bolle e riflessi in diagonale
      for (let k = 0; k < 5; k++) {
        const y = s.y0 + rs() * h;
        g.save(); g.translate(s.x0 + w / 2, y); g.rotate(-0.5);
        const gl = g.createLinearGradient(0, -30 * sc, 0, 30 * sc);
        gl.addColorStop(0, rgba(chiaro, 0)); gl.addColorStop(0.5, rgba(chiaro, 0.14)); gl.addColorStop(1, rgba(chiaro, 0));
        g.fillStyle = gl; g.fillRect(-w, -30 * sc, w * 2, 60 * sc); g.restore();
      }
      for (let k = 0; k < w * h / (2500 * sc * sc); k++) { g.fillStyle = rgba(chiaro, 0.25); g.beginPath(); g.arc(s.x0 + rs() * w, s.y0 + rs() * h, (0.6 + rs() * 1.6) * sc, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = rgba(chiaro, 0.35); g.fillRect(s.x0, s.y0, 1.5 * sc, h); // bordo molato
    } else if (m.famiglia === 'ghiaccio') {
      for (let k = 0; k < 60; k++) { // nuvole bianche congelate
        const x = s.x0 + rs() * w, y = s.y0 + rs() * h, rr = (15 + rs() * 70) * sc;
        const gn = g.createRadialGradient(x, y, 0, x, y, rr);
        gn.addColorStop(0, rgba(chiaro, 0.12 + rs() * 0.12)); gn.addColorStop(1, rgba(chiaro, 0));
        g.fillStyle = gn; g.fillRect(x - rr, y - rr, rr * 2, rr * 2);
      }
      for (let k = 0; k < w * h / (1800 * sc * sc); k++) { g.fillStyle = 'rgba(255,255,255,0.5)'; g.beginPath(); g.arc(s.x0 + rs() * w, s.y0 + rs() * h, (0.5 + rs() * 1.5) * sc, 0, Math.PI * 2); g.fill(); }
      // crepe: segmenti bianchi ramificati (solo disegno e rilievo leggero)
      for (let k = 0; k < 3; k++) {
        let x = s.x0 + rs() * w, y = s.y0 + rs() * h;
        g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 0.8 * sc;
        b.strokeStyle = 'rgba(90,90,90,0.7)'; b.lineWidth = 1;
        g.beginPath(); g.moveTo(x, y); b.beginPath(); b.moveTo(x, y);
        for (let j = 0; j < 8; j++) { x += (rs() - 0.5) * 50 * sc; y += (rs() - 0.5) * 50 * sc; g.lineTo(x, y); b.lineTo(x, y); }
        g.stroke(); b.stroke();
      }
      // grumi di ghiaccio che sporgono: frenano un poco (nodi)
      for (let k = 0; k < 2; k++) {
        const x = s.x0 + 12 * sc + rs() * (w - 24 * sc), y = s.y0 + rs() * h, rx = (5 + rs() * 5) * sc;
        g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.ellipse(x, y, rx, rx * 1.4, 0, 0, Math.PI * 2); g.fill();
        b.fillStyle = 'rgba(185,185,185,0.9)'; b.beginPath(); b.ellipse(x, y, rx, rx * 1.4, 0, 0, Math.PI * 2); b.fill();
        nodoM(o, x, y, rx, rx * 1.4);
      }
    } else if (m.famiglia === 'tessuto') {
      // panno: puntinato fitto e pelo che va in una direzione
      for (let i = 0; i < w * h / (6 * sc * sc); i++) {
        g.fillStyle = rs() < 0.5 ? rgba(chiaro, 0.18) : rgba(scuro, 0.2);
        g.fillRect(s.x0 + rs() * w, s.y0 + rs() * h, 1.2, 1.2);
      }
      b.fillStyle = 'rgba(128,128,128,1)';
    }
    g.restore();
  }
  // corsia: lucidata sui metalli e sul marmo, segnata sul panno e sul ghiaccio (la zona 'usura' la aggiunge il codice comune)
  const cx = o.xp(0);
  if (m.famiglia === 'tessuto') { // segni di gesso blu
    for (let i = 0; i < 5; i++) {
      const xc = (r() - 0.5) * (o.larg - 0.12), zc = 0.4 + r() * (o.zMax - 1.0), rr = 0.012 + r() * 0.012;
      g.fillStyle = 'rgba(90,150,230,0.35)'; g.beginPath(); g.ellipse(o.xp(xc), o.zy(zc), rr * o.pxM, rr * o.pyM, 0, 0, Math.PI * 2); g.fill();
      zonaM(o, 'macchia', xc, zc, rr, rr, { fattore: 1.05 });
    }
  }
  if (m.id === 'rame') for (let i = 0; i < 4; i++) { // ossido verde (verderame): un po' più ruvido
    const xc = (r() - 0.5) * (o.larg - 0.1), zc = 0.3 + r() * (o.zMax - 0.8), rX = 0.025 + r() * 0.03, rZ = rX * (1 + r());
    const x = o.xp(xc), y = o.zy(zc);
    for (let k = 0; k < 7; k++) { g.fillStyle = `rgba(${60 + r() * 40},${150 + r() * 40},${120 + r() * 30},${0.12 + r() * 0.12})`;
      g.beginPath(); g.ellipse(x + (r() - 0.5) * rX * o.pxM, y + (r() - 0.5) * rZ * o.pyM, rX * o.pxM * (0.4 + r() * 0.6), rZ * o.pyM * (0.4 + r() * 0.6), r() * 3, 0, Math.PI * 2); g.fill(); }
    q.fillStyle = 'rgba(200,200,200,0.8)'; q.beginPath(); q.ellipse(x, y, rX * o.pxM, rZ * o.pyM, 0, 0, Math.PI * 2); q.fill();
    zonaM(o, 'macchia', xc, zc, rX, rZ);
  }
  if (m.id === 'latta') for (let i = 0; i < 4; i++) { // ruggine
    const xc = (r() - 0.5) * (o.larg - 0.1), zc = 0.3 + r() * (o.zMax - 0.8), rX = 0.015 + r() * 0.025, rZ = rX * (0.8 + r() * 0.8);
    const x = o.xp(xc), y = o.zy(zc);
    for (let k = 0; k < 8; k++) { g.fillStyle = `rgba(${130 + r() * 40},${55 + r() * 25},${20},${0.15 + r() * 0.2})`;
      g.beginPath(); g.ellipse(x + (r() - 0.5) * rX * o.pxM, y + (r() - 0.5) * rZ * o.pyM, rX * o.pxM * (0.3 + r() * 0.6), rZ * o.pyM * (0.3 + r() * 0.6), r() * 3, 0, Math.PI * 2); g.fill(); }
    q.fillStyle = 'rgba(220,220,220,0.85)'; q.beginPath(); q.ellipse(x, y, rX * o.pxM, rZ * o.pyM, 0, 0, Math.PI * 2); q.fill();
    zonaM(o, 'macchia', xc, zc, rX, rZ);
  }
  if (m.id === 'ghiaccio') for (let i = 0; i < 3; i++) { // neve: frena
    const xc = (r() - 0.5) * (o.larg - 0.12), zc = 0.4 + r() * (o.zMax - 1.0), rX = 0.02 + r() * 0.03, rZ = rX * (1 + r());
    const x = o.xp(xc), y = o.zy(zc);
    const gn = g.createRadialGradient(x, y, 0, x, y, Math.max(rX * o.pxM, rZ * o.pyM));
    gn.addColorStop(0, 'rgba(255,255,255,0.85)'); gn.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gn; g.beginPath(); g.ellipse(x, y, rX * o.pxM, rZ * o.pyM, 0, 0, Math.PI * 2); g.fill();
    q.fillStyle = 'rgba(235,235,235,0.9)'; q.beginPath(); q.ellipse(x, y, rX * o.pxM, rZ * o.pyM, 0, 0, Math.PI * 2); q.fill();
    zonaM(o, 'macchia', xc, zc, rX, rZ);
  }
  // corsia centrale più liscia (comune: la zona usura arriva dopo con il codice dei legni)
  void cx;
}

// Legno marcio "creepy": tavole grigie e spaccate, muffa, chiodi arrugginiti, graffi a tre artigli, tarli.
// Per la fisica: tanti nodi, fughe profonde e qualche spacco, solo macchie piccole (la corsia resta percorribile).
function legnoRovinato(o) {
  const { g, b, q, W, H, r, sc } = o;
  // ingrigimento generale e venature aperte
  g.fillStyle = 'rgba(70,70,70,0.25)'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 260; i++) {
    const x = r() * W, y = r() * H, len = (40 + r() * 260) * sc;
    g.strokeStyle = `rgba(15,10,5,${0.25 + r() * 0.35})`; g.lineWidth = 0.6 + r() * 1.4;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 6 * sc, y + len); g.stroke();
  }
  // spacchi lunghi lungo le fibre: scanalature vere
  for (let i = 0; i < 3; i++) {
    const xc = (r() - 0.5) * (o.larg - 0.12), zDa = o.zMin + 0.3 + r() * (o.zMax - 1.6), zA = zDa + 0.3 + r() * 0.6;
    const x = o.xp(xc), larghezza = 0.0018 + r() * 0.0015;
    const wpx = Math.max(1.5, larghezza * o.pxM);
    g.fillStyle = 'rgba(5,3,0,0.9)'; b.fillStyle = 'rgb(10,10,10)';
    for (let y = o.zy(zA); y < o.zy(zDa); y += 3) { const w = wpx * Math.sin(Math.PI * (y - o.zy(zA)) / (o.zy(zDa) - o.zy(zA))) + 0.6; g.fillRect(x - w / 2, y, w, 3); b.fillRect(x - w, y, w * 2, 3); }
    o.scanalature.push({ tipo: 'longitudinale', x: xc, zDa, zA, larghezza, profondita: 0.0018 });
  }
  // muffa e marciume: chiazze verdi e nere (solo aspetto, piccole macchie nella fisica)
  for (let i = 0; i < 26; i++) {
    const vicinoBordo = r() < 0.7;
    const x = vicinoBordo ? (r() < 0.5 ? r() * 0.15 : 0.85 + r() * 0.15) * W : r() * W, y = r() * H, rr = (14 + r() * 60) * sc;
    const gm = g.createRadialGradient(x, y, 0, x, y, rr);
    const verde = r() < 0.5;
    gm.addColorStop(0, verde ? `rgba(60,80,30,${0.35 + r() * 0.3})` : `rgba(10,8,5,${0.4 + r() * 0.3})`);
    gm.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gm; g.fillRect(x - rr, y - rr, rr * 2, rr * 2);
    for (let k = 0; k < 12; k++) { g.fillStyle = verde ? 'rgba(140,160,80,0.35)' : 'rgba(0,0,0,0.4)'; g.fillRect(x + (r() - 0.5) * rr, y + (r() - 0.5) * rr, 1.5 * sc, 1.5 * sc); }
  }
  for (let i = 0; i < 4; i++) {
    const xc = (r() - 0.5) * (o.larg - 0.1), zc = 0.4 + r() * (o.zMax - 1.0), rr = 0.012 + r() * 0.015;
    zonaM(o, 'macchia', xc, zc, rr, rr * 1.3, { fattore: 1.12 });
    q.fillStyle = 'rgba(225,225,225,0.9)'; q.beginPath(); q.ellipse(o.xp(xc), o.zy(zc), rr * o.pxM, rr * 1.3 * o.pyM, 0, 0, Math.PI * 2); q.fill();
  }
  // macchie scure rossastre (vecchia vernice? meglio non chiedere)
  for (let i = 0; i < 5; i++) {
    const x = r() * W, y = r() * H, rr = (6 + r() * 16) * sc;
    g.fillStyle = `rgba(${70 + r() * 30},10,8,${0.3 + r() * 0.25})`;
    g.beginPath(); g.ellipse(x, y, rr, rr * (0.6 + r()), r() * 3, 0, Math.PI * 2); g.fill();
    for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(x + (r() - 0.5) * rr * 3, y + (r() - 0.5) * rr * 3, (1 + r() * 2.5) * sc, 0, Math.PI * 2); g.fill(); }
  }
  // graffi a tre artigli
  for (let i = 0; i < 6; i++) {
    const x = r() * W, y = r() * H, ang = (r() - 0.5) * 1.4, len = (40 + r() * 70) * sc;
    for (let k = 0; k < 3; k++) {
      const ox = k * 7 * sc;
      g.strokeStyle = 'rgba(15,8,3,0.75)'; g.lineWidth = 1.6 * sc;
      g.beginPath(); g.moveTo(x + ox, y); g.quadraticCurveTo(x + ox + Math.sin(ang) * len * 0.5 + 4 * sc, y + len * 0.5, x + ox + Math.sin(ang) * len, y + Math.cos(ang) * len); g.stroke();
      g.strokeStyle = 'rgba(220,200,170,0.25)'; g.lineWidth = 0.6; g.stroke();
      b.strokeStyle = 'rgba(40,40,40,0.9)'; b.lineWidth = 2;
      b.beginPath(); b.moveTo(x + ox, y); b.lineTo(x + ox + Math.sin(ang) * len, y + Math.cos(ang) * len); b.stroke();
    }
  }
  // tarli: forellini neri
  for (let i = 0; i < (o.bassa ? 120 : 260); i++) { g.fillStyle = 'rgba(0,0,0,0.8)'; g.beginPath(); g.arc(r() * W, r() * H, (0.8 + r() * 1.2) * sc, 0, Math.PI * 2); g.fill(); }
  // chiodi arrugginiti lungo le giunte, con la colatura di ruggine: sporgono (nodi)
  for (let i = 0; i < 10; i++) {
    const x = (r() < 0.5 ? 0.25 : 0.75) * W + (r() - 0.5) * 20 * sc, y = r() * H, rr = 3.5 * sc;
    const gr = g.createLinearGradient(x, y, x, y + 40 * sc);
    gr.addColorStop(0, 'rgba(120,50,15,0.6)'); gr.addColorStop(1, 'rgba(120,50,15,0)');
    g.fillStyle = gr; g.fillRect(x - rr, y, rr * 2, 40 * sc);
    g.fillStyle = '#3a2a20'; g.beginPath(); g.arc(x, y, rr, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(160,80,30,0.8)'; g.beginPath(); g.arc(x - rr * 0.3, y - rr * 0.3, rr * 0.5, 0, Math.PI * 2); g.fill();
    b.fillStyle = 'rgba(210,210,210,1)'; b.beginPath(); b.arc(x, y, rr, 0, Math.PI * 2); b.fill();
    nodoM(o, x, y, rr, rr);
  }
  // bordi neri e vignettatura
  for (const lato of [0, W]) {
    const gr = g.createLinearGradient(lato, 0, lato === 0 ? 50 * sc : W - 50 * sc, 0);
    gr.addColorStop(0, 'rgba(5,5,5,0.7)'); gr.addColorStop(1, 'rgba(5,5,5,0)');
    g.fillStyle = gr; g.fillRect(lato === 0 ? 0 : W - 50 * sc, 0, 50 * sc, H);
  }
  q.globalAlpha = 0.5; q.fillStyle = 'rgb(225,225,225)'; q.fillRect(0, 0, W, H); q.globalAlpha = 1;
}
