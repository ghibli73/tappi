// ambiente-tabellone.js — Tabellone in stile display da flipper (DMD a punti luminosi) con animazioni
// che reagiscono al tiro. Stesso agente dell'ambiente. Interfaccia in docs/ambiente.md.
//
// Come funziona: il contenuto si disegna su un canvas piccolo (192×84 "punti"); uno shader lo mostra
// come una griglia di LED tondi con bagliore. Ridisegnare 192×84 pixel a ogni fotogramma costa pochissimo,
// quindi le animazioni girano fluide anche su Android.

import * as THREE from 'three';

const DW = 192, DH = 84;          // coordinate di disegno (unità logiche)
const SR = 2;                     // punti reali per unità: display 384×168, scritte più nitide
const AMBRA = '#ff9a1f', AMBRA_CHIARO = '#ffd27a', ROSSO = '#ff3b2f', VERDE = '#3dff6e',
  BLU = '#4fb6ff', BIANCO = '#fff4dd', GIALLO = '#ffe14a', VIOLA = '#d07bff';

let modBandiere = null, modTappi = null;
import('./tappi-bandiere.js').then((m) => { modBandiere = m; }).catch(() => {});
import('./tappi.js').then((m) => { modTappi = m; }).catch(() => {});

const facce = new Map();
const SET_BANDIERE = new Set(['stati', 'nonRiconosciuti', 'regioniItaliane', 'regioniEuropee', 'statiUsa']);
const proporzioni = (codice) => modBandiere?.proporzioniBandiera?.(codice) ?? 1.5;
/** Immagine del giocatore: codice bandiera (set 'stati') o canvas della faccia del tappo (altri set). */
export function immagine(g) {
  if (!g) return null;
  const set = g.set ?? 'stati', el = g.stato ?? g.elemento ?? g.bandiera;
  if (!el) return null;
  if (set === 'stati' || SET_BANDIERE.has(set)) return String(el); // bandiere: disegnate con le loro proporzioni
  const k = `${set}|${el}`;
  if (!facce.has(k) && modTappi?.facciaCanvas) facce.set(k, modTappi.facciaCanvas({ set, elemento: el }, 64));
  return facce.get(k) ?? null;
}

// ---------------------------------------------------------------------------
// Shader del display: punti tondi, punti spenti appena visibili, bagliore tenue
// ---------------------------------------------------------------------------
function materialeDMD(tex, luce) {
  return new THREE.ShaderMaterial({
    toneMapped: false, fog: false,
    uniforms: { mappa: { value: tex }, ris: { value: new THREE.Vector2(DW * SR, DH * SR) }, luce: { value: luce } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      uniform sampler2D mappa; uniform vec2 ris; uniform float luce; varying vec2 vUv;
      void main(){
        vec2 cella = vUv * ris;
        vec2 f = fract(cella) - 0.5;
        float d = length(f);
        float punto = smoothstep(0.5, 0.3, d);
        // lontano (celle più piccole di un pixel) la griglia si media: niente effetto moiré
        float px = max(fwidth(cella.x), fwidth(cella.y));
        punto = mix(punto, 0.92, smoothstep(0.35, 0.9, px));
        vec3 c = texture2D(mappa, (floor(cella) + 0.5) / ris).rgb;
        // un po' di luce dai punti vicini (bagliore)
        vec3 alone = (texture2D(mappa, (floor(cella) + vec2(1.5, 0.5)) / ris).rgb
                    + texture2D(mappa, (floor(cella) + vec2(-0.5, 0.5)) / ris).rgb
                    + texture2D(mappa, (floor(cella) + vec2(0.5, 1.5)) / ris).rgb
                    + texture2D(mappa, (floor(cella) + vec2(0.5, -0.5)) / ris).rgb) * 0.05;
        vec3 spento = vec3(0.055, 0.03, 0.015);
        vec3 col = (spento + c * luce) * punto + alone * luce;
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

// ---------------------------------------------------------------------------
// Primitive di disegno sul display
// ---------------------------------------------------------------------------
function font(px, peso = 'bold') { return `${peso} ${px}px "Lilita One", Impact, "Arial Black", sans-serif`; }

function tappo(d, x, y, r, rot = 0, img = null, colore = '#c8c8c8') {
  d.save();
  d.translate(x, y); d.rotate(rot);
  // corona a 21 denti
  d.beginPath();
  for (let i = 0; i < 42; i++) {
    const a = (i / 42) * Math.PI * 2, rr = i % 2 ? r * 0.84 : r;
    if (i === 0) d.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); else d.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  d.closePath();
  d.fillStyle = '#9a9a9a'; d.fill();
  d.beginPath(); d.arc(0, 0, r * 0.72, 0, Math.PI * 2); d.closePath();
  d.save(); d.clip();
  if (typeof img === 'string' && modBandiere?.disegnaBandiera) {
    // alta quanto la faccia, larga secondo le sue proporzioni (come sul tappo vero): niente schiacciamenti
    const h = r * 1.44, w = h * Math.min(1.3, proporzioni(img));
    d.fillStyle = '#d8d8d8'; d.fillRect(-r, -r, r * 2, r * 2);
    modBandiere.disegnaBandiera(d, img, -w / 2, -h / 2, w, h);
  }
  else if (img && typeof img === 'object') d.drawImage(img, -r * 0.72, -r * 0.72, r * 1.44, r * 1.44);
  else { d.fillStyle = colore; d.fillRect(-r, -r, r * 2, r * 2); }
  d.restore();
  d.strokeStyle = '#ffffff'; d.globalAlpha *= 0.6; d.lineWidth = 0.8;
  d.beginPath(); d.arc(-r * 0.25, -r * 0.25, r * 0.45, Math.PI * 1.1, Math.PI * 1.6); d.stroke();
  d.restore();
}

/** Il nuovo logo: tappo corona rosso con la T color panna. */
function logoTappo(d, x, y, r, rot = 0) {
  d.save();
  d.translate(x, y); d.rotate(rot);
  d.beginPath();
  for (let i = 0; i < 42; i++) {
    const a = (i / 42) * Math.PI * 2, rr = i % 2 ? r * 0.86 : r;
    if (i === 0) d.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); else d.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  d.closePath(); d.fillStyle = '#b3121a'; d.fill();
  const gr = d.createRadialGradient(-r * 0.25, -r * 0.3, r * 0.05, 0, 0, r * 0.8);
  gr.addColorStop(0, '#ff6a5a'); gr.addColorStop(1, '#d0141e');
  d.beginPath(); d.arc(0, 0, r * 0.76, 0, Math.PI * 2); d.fillStyle = gr; d.fill();
  d.fillStyle = '#f6ecdc';
  d.fillRect(-r * 0.42, -r * 0.46, r * 0.84, r * 0.26);
  d.fillRect(-r * 0.14, -r * 0.3, r * 0.28, r * 0.74);
  d.restore();
}

function bandiera(d, img, x, y, w, h, colore = '#666') {
  if (typeof img === 'string' && modBandiere?.disegnaBandiera) {
    // dentro il riquadro w×h con le proporzioni vere della bandiera, centrata
    const pr = proporzioni(img);
    let bw = w, bh = w / pr;
    if (bh > h) { bh = h; bw = h * pr; }
    if (modBandiere.disegnaBandiera(d, img, x + (w - bw) / 2, y + (h - bh) / 2, bw, bh) !== false) return;
  }
  if (img && typeof img === 'object' && 'width' in img) {
    // faccia tonda del tappo (set senza bandiere): quadrata, mai stirata
    const l = Math.min(w, h) * 1.08;
    tappo(d, x + w / 2, y + h / 2, l / 2, 0, img); return;
  }
  d.fillStyle = colore; d.fillRect(x, y, w, h);
}

function testo(d, t, x, y, { px = 12, col = AMBRA, al = 'center', max, contorno = false } = {}) {
  d.font = font(px);
  d.textAlign = al; d.textBaseline = 'middle';
  if (contorno) { d.lineWidth = Math.max(1, px * 0.18); d.strokeStyle = '#000'; d.strokeText(String(t), x, y, max); }
  d.fillStyle = col;
  d.fillText(String(t), x, y, max);
}

function stella(d, x, y, r, punte = 5, col = GIALLO, rot = 0) {
  d.save(); d.translate(x, y); d.rotate(rot);
  d.beginPath();
  for (let i = 0; i < punte * 2; i++) {
    const a = (i / (punte * 2)) * Math.PI * 2, rr = i % 2 ? r * 0.45 : r;
    if (i === 0) d.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); else d.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  d.closePath(); d.fillStyle = col; d.fill(); d.restore();
}

function raggi(d, x, y, n, r0, r1, rot, col) {
  d.save(); d.translate(x, y); d.rotate(rot);
  d.fillStyle = col;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, w = Math.PI / n * 0.5;
    d.beginPath();
    d.moveTo(Math.cos(a - w) * r0, Math.sin(a - w) * r0);
    d.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
    d.lineTo(Math.cos(a + w) * r0, Math.sin(a + w) * r0);
    d.fill();
  }
  d.restore();
}

const ease = (p) => 1 - Math.pow(1 - Math.min(1, Math.max(0, p)), 3);
const rimb = (p) => { p = Math.min(1, Math.max(0, p)); const n = 7.5625, d1 = 2.75;
  if (p < 1 / d1) return n * p * p; if (p < 2 / d1) return n * (p -= 1.5 / d1) * p + 0.75;
  if (p < 2.5 / d1) return n * (p -= 2.25 / d1) * p + 0.9375; return n * (p -= 2.625 / d1) * p + 0.984375; };

// particelle
function scintille(n, x, y, vel, colori, seme = 1) {
  let s = seme * 9973;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  return Array.from({ length: n }, () => {
    const a = r() * Math.PI * 2, v = vel * (0.3 + r() * 0.9);
    return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - vel * 0.2, col: colori[Math.floor(r() * colori.length)], vita: 0.6 + r() * 0.8 };
  });
}
function disegnaScintille(d, ps, t, gravita = 60) {
  for (const p of ps) {
    if (t > p.vita) continue;
    const x = p.x + p.vx * t, y = p.y + p.vy * t + 0.5 * gravita * t * t;
    d.globalAlpha = 1 - t / p.vita;
    d.fillStyle = p.col; d.fillRect(Math.round(x), Math.round(y), 2, 2);
  }
  d.globalAlpha = 1;
}

// titolo che entra con uno zoom e poi resta, con leggero tremolio opzionale
function titoloZoom(d, t, s, { y = DH * 0.42, px = 30, col = GIALLO, entrata = 0.25, trema = 0 } = {}) {
  const k = ease(t / entrata);
  const sc = t < entrata ? 2.6 - 1.6 * k : 1 + Math.sin(t * 12) * 0.03;
  d.save();
  d.translate(DW / 2 + (trema ? (Math.random() - 0.5) * trema : 0), y + (trema ? (Math.random() - 0.5) * trema : 0));
  d.scale(sc, sc);
  d.globalAlpha = Math.min(1, k * 1.5);
  testo(d, s, 0, 0, { px, col, max: DW / sc - 6, contorno: true });
  d.restore();
  d.globalAlpha = 1;
}

function sotto(d, s, t, { y = DH * 0.82, col = BIANCO, px = 11, ritardo = 0.3 } = {}) {
  if (!s || t < ritardo) return;
  d.globalAlpha = Math.min(1, (t - ritardo) * 4);
  testo(d, s, DW / 2, y, { px, col, max: DW - 8 });
  d.globalAlpha = 1;
}

function cornice(d, t, colori, vel = 10) {
  const c = colori[Math.floor(t * vel) % colori.length];
  d.strokeStyle = c; d.lineWidth = 2;
  d.strokeRect(1, 1, DW - 2, DH - 2);
  // luci che corrono lungo il bordo
  const n = 24, per = 2 * (DW + DH);
  for (let i = 0; i < n; i++) {
    let s = ((i / n) * per + t * 160) % per;
    let x, y;
    if (s < DW) { x = s; y = 1; } else if ((s -= DW) < DH) { x = DW - 2; y = s; }
    else if ((s -= DH) < DW) { x = DW - s; y = DH - 2; } else { s -= DW; x = 1; y = DH - s; }
    d.fillStyle = colori[(i + Math.floor(t * vel)) % colori.length];
    d.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3);
  }
}

// ---------------------------------------------------------------------------
// Animazioni per tipo di evento. Ognuna: (d, t, e, img) → disegna il fotogramma al tempo t (s).
// ---------------------------------------------------------------------------
const ANIM = {
  perfetto: { durata: 2.4, festa: 1, cue: (e) => [['tappo', 0.08, { intensita: 0.5 }], ['colpo', 0.35, { intensita: 1 }], ['esplodi', 0.4], ['scorri', 0.7, { da: 0, a: e.punti ?? 3, durata: 600 }], ...[1.2, 1.5, 1.8].map((t, n) => ['lampeggia', t, { n }])], disegna(d, t, e, img) {
    raggi(d, DW / 2, DH * 0.45, 16, 4, 140, t * 1.5, 'rgba(255,200,60,0.25)');
    cornice(d, t, [GIALLO, BIANCO, AMBRA, ROSSO]);
    const ps = this.ps ??= scintille(60, DW / 2, DH * 0.45, 90, [GIALLO, BIANCO, AMBRA_CHIARO], 3);
    disegnaScintille(d, ps, (t * 1.2) % 1.4, 40);
    tappo(d, DW / 2, DH * 0.45, 13 + Math.sin(t * 8) * 1.5, t * 6, img);
    if (t > 0.35) titoloZoom(d, t - 0.35, e.titolo || 'PERFETTO!', { y: DH * 0.2, px: 22, col: GIALLO });
    sotto(d, e.sottotitolo || [`+${e.punti ?? 3}`, e.giocatore?.nome].filter(Boolean).join('  '), t, { y: DH * 0.82, px: 13, col: AMBRA_CHIARO, ritardo: 0.7 });
  } },
  fascia3: { durata: 1.8, festa: 0.8, cue: (e) => [...[...((e.titolo || 'WOW!').split(' ')[0])].map((c, i) => ['lettera', i * 0.08 + 0.15, { i }]), ['esplodi', 0.5], ['scorri', 0.7, { da: 0, a: e.punti ?? 3, durata: 500 }]], disegna(d, t, e, img) {
    raggi(d, DW / 2, DH * 0.45, 12, 6, 120, -t * 2, 'rgba(255,154,31,0.3)');
    const s = (e.titolo || 'WOW!').split(' ')[0];
    const lettere = [...s];
    d.font = font(36);
    const largh = lettere.map((c) => d.measureText(c).width + 2);
    const tot = largh.reduce((a, b) => a + b, 0);
    let xc = DW / 2 - tot / 2;
    lettere.forEach((c, i) => {
      const x = xc + largh[i] / 2;
      xc += largh[i];
      const p = (t - i * 0.08) / 0.4;
      if (p <= 0) return;
      const dy = (1 - rimb(p)) * -60;
      testo(d, c, x, DH * 0.42 + dy, { px: 36, col: i % 2 ? AMBRA_CHIARO : GIALLO, contorno: true });
    });
    const ps = this.ps ??= scintille(40, DW / 2, DH * 0.4, 80, [GIALLO, ROSSO, BIANCO], 5);
    if (t > 0.5) disegnaScintille(d, ps, t - 0.5);
    if (t > 0.7) { tappo(d, 22, DH * 0.78, 8, t * 4, img); testo(d, `+${e.punti ?? 3}`, DW - 26, DH * 0.8, { px: 18, col: VERDE, contorno: true }); }
    sotto(d, e.sottotitolo || e.giocatore?.nome, t, { y: DH * 0.82, ritardo: 0.8 });
  } },
  scontro: { durata: 1.7, trema: (t) => (t > 0.45 && t < 0.75 ? 3 : 0), cue: (e) => [['tappo', 0.02, { intensita: 0.4 }], ['colpo', 0.45, { intensita: e.intensita ?? 1 }], ['esplodi', 0.48]], disegna(d, t, e, img) {
    const imp = 0.45;
    const p = Math.min(1, t / imp);
    const xa = t < imp ? 10 + (DW / 2 - 22) * ease(p) : DW / 2 - 12 - (t - imp) * 50;
    const xb = t < imp ? DW - 10 - (DW / 2 - 22) * ease(p) : DW / 2 + 12 + (t - imp) * 80;
    tappo(d, xa, DH * 0.6, 11, t * 10, img);
    tappo(d, xb, DH * 0.6, 11, -t * 14, null, '#7aa4c8');
    if (t >= imp && t < imp + 0.08) { d.fillStyle = BIANCO; d.fillRect(0, 0, DW, DH); }
    if (t >= imp) {
      raggi(d, DW / 2, DH * 0.6, 10, 3, 26 + (t - imp) * 30, 0.3, 'rgba(255,240,180,0.7)');
      const ps = this.ps ??= scintille(50, DW / 2, DH * 0.6, 110, [BIANCO, GIALLO, AMBRA], 7);
      disegnaScintille(d, ps, t - imp, 80);
      titoloZoom(d, t - imp, e.titolo || 'CRASH!', { y: DH * 0.22, px: 26, col: ROSSO, trema: t - imp < 0.5 ? 4 : 0 });
    }
    sotto(d, e.sottotitolo, t, { ritardo: 0.9, y: DH * 0.92, px: 10 });
  } },
  carambola: { durata: 2.0, trema: (t) => ([0.3, 0.55, 0.8].some((x) => t > x && t < x + 0.12) ? 2 : 0), cue: () => [['tappo', 0.02, { intensita: 0.4 }], ['colpo', 0.3, { intensita: 0.6 }], ['colpo', 0.55, { intensita: 0.75 }], ['colpo', 0.8, { intensita: 0.9 }], ['esplodi', 0.92]], disegna(d, t, e, img) {
    // il tappo colpisce in catena altri tre tappi
    const pos = [[30, 50], [80, 40], [120, 58], [160, 36]];
    const tempi = [0, 0.3, 0.55, 0.8];
    for (let i = 3; i >= 0; i--) {
      const parte = t - tempi[i];
      let [x, y] = pos[i];
      if (i === 0) { x = 10 + Math.min(1, t / 0.3) * (pos[0][0] + 30); y = pos[1][1] + (t < 0.3 ? 0 : 0); }
      else if (parte > 0) { x += parte * 90; y += (i % 2 ? -1 : 1) * parte * 25; }
      tappo(d, x, y, 9, parte > 0 ? parte * 12 : 0, i === 0 ? img : null, ['#c8c8c8', '#7aa4c8', '#c87a7a', '#8cc87a'][i]);
      if (i > 0 && parte > 0 && parte < 0.07) { d.fillStyle = BIANCO; d.fillRect(pos[i][0] - 10, pos[i][1] - 10, 20, 20); }
    }
    if (t > 0.9) titoloZoom(d, t - 0.9, e.titolo || 'CARAMBOLA!', { y: DH * 0.2, px: 20, col: VIOLA });
    sotto(d, e.sottotitolo || e.giocatore?.nome, t, { ritardo: 1.1, y: DH * 0.9, px: 10 });
  } },
  bocciata: { durata: 1.8, trema: (t) => (t > 0.4 && t < 0.65 ? 3 : 0), cue: () => [['tappo', 0.02, { intensita: 0.4 }], ['colpo', 0.4, { intensita: 1 }], ['tappo', 0.75, { intensita: 0.3 }]], disegna(d, t, e, img) {
    const imp = 0.4;
    const xa = t < imp ? -10 + ease(t / imp) * (DW / 2 + 6) : DW / 2 - 4 + (t - imp) * 8;
    tappo(d, xa, DH * 0.62, 11, t * 9, img);
    const xb = t < imp ? DW / 2 + 18 : DW / 2 + 18 + (t - imp) * 260;
    const yb = t < imp ? DH * 0.62 : DH * 0.62 - (t - imp) * 60 + (t - imp) ** 2 * 120;
    tappo(d, xb, yb, 11, t < imp ? 0 : (t - imp) * 25, null, '#7aa4c8');
    if (t >= imp && t < imp + 0.07) { d.fillStyle = BIANCO; d.fillRect(0, 0, DW, DH); }
    if (t > imp) titoloZoom(d, t - imp, e.titolo || 'BOCCIATA!', { y: DH * 0.22, px: 24, col: AMBRA_CHIARO, trema: t - imp < 0.3 ? 3 : 0 });
    sotto(d, e.sottotitolo || e.giocatore?.nome, t, { ritardo: 0.8, y: DH * 0.92, px: 10 });
  } },
  rimbalzo: { durata: 1.8, cue: (e) => [['tappo', 0.02, { intensita: 0.4 }], ['colpo', 0.35, { intensita: 0.7 }], ...(e.punti ? [['scorri', 0.9, { da: 0, a: e.punti, durata: 400 }]] : [])], disegna(d, t, e, img) {
    // muro di gomma a destra che si deforma
    const imp = 0.35;
    const sch = t > imp && t < imp + 0.25 ? Math.sin((t - imp) / 0.25 * Math.PI) * 6 : 0;
    d.fillStyle = '#333'; d.fillRect(DW - 14 + sch * 0, 4, 12, DH - 8);
    d.fillStyle = AMBRA; d.fillRect(DW - 16 - sch, 4, 3, DH - 8);
    let x;
    if (t < imp) x = 14 + ease(t / imp) * (DW - 44);
    else x = DW - 30 - sch - Math.sin(Math.min(1, (t - imp) / 0.8) * Math.PI / 2) * 60;
    const squash = t > imp && t < imp + 0.2 ? 0.7 : 1;
    d.save(); d.translate(x, DH * 0.6); d.scale(squash, 1 / squash); tappo(d, 0, 0, 11, t * 7, img); d.restore();
    if (t > imp) {
      titoloZoom(d, t - imp, t < imp + 0.6 ? 'BOING!' : (e.titolo || 'RIMBALZO!'), { y: DH * 0.22, px: 22, col: BLU });
    }
    sotto(d, e.sottotitolo || (e.punti ? `+${e.punti}` : ''), t, { ritardo: 0.9, y: DH * 0.9, px: 11, col: VERDE });
  } },
  sponda: { durata: 1.8, cue: (e) => [['tappo', 0.4, { intensita: 0.6 }], ['tappo', 0.8, { intensita: 0.5 }], ['entra', 0.6], ...(e.punti ? [['scorri', 1.0, { da: 0, a: e.punti, durata: 400 }]] : [])], disegna(d, t, e, img) {
    d.fillStyle = AMBRA; d.fillRect(0, 2, DW, 2); d.fillRect(0, DH - 4, DW, 2);
    const p = Math.min(1, t / 1.0);
    const x = 10 + p * (DW - 30);
    const tri = Math.abs(((p * 2.5) % 2) - 1); // zig-zag fra le sponde
    const y = 12 + tri * (DH - 24);
    tappo(d, x, y, 9, t * 10, img);
    if (t > 0.6) titoloZoom(d, t - 0.6, e.titolo || 'DI SPONDA!', { y: DH * 0.42, px: 20, col: AMBRA_CHIARO });
    sotto(d, e.sottotitolo || (e.punti ? `+${e.punti}` : ''), t, { ritardo: 1.0, y: DH * 0.78, px: 11, col: VERDE });
  } },
  sorpasso: { durata: 1.9, cue: () => [['tappo', 0.05, { intensita: 0.3 }], ['colpo', 1.0, { intensita: 0.6 }], ['lampeggia', 1.3, { n: 0 }]], disegna(d, t, e, img) {
    // due tappi in corsa: il nostro rimonta e passa davanti
    const pa = Math.min(1, t / 1.2), pb = Math.min(1, t / 1.5);
    const xa = 10 + ease(pa) * (DW - 30), xb = 30 + pb * (DW - 80);
    d.fillStyle = 'rgba(255,154,31,0.35)';
    for (let i = 0; i < 6; i++) d.fillRect(xa - 14 - i * 6, DH * 0.42 + (i % 2) * 4, 4, 1);
    tappo(d, xb, DH * 0.72, 9, t * 6, null, '#7aa4c8');
    tappo(d, xa, DH * 0.45, 10, t * 9, img);
    if (t > 1.0) titoloZoom(d, t - 1.0, e.titolo || 'SORPASSO!', { y: DH * 0.17, px: 20, col: VERDE });
    sotto(d, e.sottotitolo || e.giocatore?.nome, t, { ritardo: 1.2, y: DH * 0.92, px: 10 });
  } },
  autogol: { durata: 1.9, trema: (t) => (t > 0.4 && t < 0.6 ? 2 : 0), cue: () => [['tappo', 0.02, { intensita: 0.4 }], ['colpo', 0.4, { intensita: 0.7 }]], disegna(d, t, e, img) {
    const imp = 0.4;
    const xa = t < imp ? -10 + ease(t / imp) * (DW / 2 + 6) : DW / 2 - 4;
    tappo(d, xa, DH * 0.62, 11, t * 9, img);
    const xb = t < imp ? DW / 2 + 18 : DW / 2 + 18 + (t - imp) * 200;
    tappo(d, xb, DH * 0.62, 11, (t - imp) * 20, img);
    if (t > imp) {
      titoloZoom(d, t - imp, e.titolo || 'AUTOGOL!', { y: DH * 0.22, px: 24, col: ROSSO });
      // faccina triste
      if (t > 1.0) { d.strokeStyle = AMBRA; d.lineWidth = 1.5; d.beginPath(); d.arc(DW / 2, DH * 0.78, 6, 0, Math.PI * 2); d.stroke();
        d.fillStyle = AMBRA; d.fillRect(DW / 2 - 3, DH * 0.78 - 2, 1.5, 1.5); d.fillRect(DW / 2 + 2, DH * 0.78 - 2, 1.5, 1.5);
        d.beginPath(); d.arc(DW / 2, DH * 0.78 + 4, 3, Math.PI * 1.15, Math.PI * 1.85); d.stroke(); }
    }
  } },
  fuori: { durata: 1.6, cue: () => [['tappo', 0.1, { intensita: 0.5 }], ['tappo', 0.5, { intensita: 0.3 }], ['lampeggia', 0.9, { n: 0 }]], disegna(d, t, e, img) {
    const p = Math.min(1, t / 0.9);
    const x = 40 + p * 90, y = DH * 0.5 + p * p * 60;
    d.globalAlpha = 1 - Math.max(0, (t - 0.9) * 2);
    tappo(d, x, y, 11, t * 12, img);
    d.globalAlpha = 1;
    titoloZoom(d, t, e.titolo || 'FUORI!', { y: DH * 0.3, px: 28, col: ROSSO });
    sotto(d, e.sottotitolo || e.giocatore?.nome, t, { ritardo: 0.5, y: DH * 0.85, px: 10 });
  } },
  corto: { durata: 1.6, cue: () => [['tappo', 0.05, { intensita: 0.3 }], ...[0.9, 1.15, 1.4].map((t, n) => ['lettera', t, { i: n }])], disegna(d, t, e, img) {
    const p = Math.min(1, t / 1.1);
    const x = 12 + (1 - Math.pow(1 - p, 4)) * 70;
    tappo(d, x, DH * 0.65, 10, (1 - Math.pow(1 - p, 4)) * 8, img);
    // il muro lontano lontano
    d.fillStyle = '#333'; d.fillRect(DW - 8, 8, 5, DH - 16);
    if (t > 0.9) { for (let i = 0; i < 3; i++) if ((t * 4 + i) % 3 < 2) testo(d, '.', x + 16 + i * 6, DH * 0.62, { px: 14 }); }
    titoloZoom(d, t, e.titolo || 'CORTO!', { y: DH * 0.25, px: 22, col: AMBRA });
  } },
  cappotto: { durata: 2.4, trema: (t) => (t > 0.35 && t < 0.6 ? 4 : 0), cue: () => [['colpo', 0.35, { intensita: 1 }], ['esplodi', 0.4], ['lampeggia', 1.2, { n: 0 }], ['lampeggia', 1.6, { n: 1 }]], disegna(d, t, e) {
    // un grande zero che viene "timbrato"
    const p = Math.min(1, t / 0.35);
    const sc = 3 - 2 * ease(p);
    d.save(); d.translate(DW * 0.78, DH * 0.55); d.scale(sc, sc); d.rotate(-0.2);
    testo(d, '0', 0, 0, { px: 44, col: ROSSO, contorno: true }); d.restore();
    if (t > 0.35 && t < 0.45) { d.fillStyle = 'rgba(255,255,255,0.5)'; d.fillRect(0, 0, DW, DH); }
    if (t > 0.3) titoloZoom(d, t - 0.3, e.titolo || 'CAPPOTTO!', { y: DH * 0.3, px: 22, col: GIALLO });
    sotto(d, e.sottotitolo || e.giocatore?.nome, t, { ritardo: 0.7, y: DH * 0.8, px: 11 });
  } },
  matchPoint: { durata: 2.2, cue: () => [0.17, 0.87, 1.57].map((t, n) => ['lampeggia', t, { n }]), disegna(d, t, e, img) {
    const battito = 1 + Math.max(0, Math.sin(t * 9)) * 0.12;
    d.save(); d.translate(DW / 2, DH * 0.42); d.scale(battito, battito);
    testo(d, e.titolo || 'MATCH POINT', 0, 0, { px: 22, col: Math.floor(t * 6) % 2 ? ROSSO : GIALLO, max: DW - 10, contorno: true });
    d.restore();
    cornice(d, t, [ROSSO, AMBRA], 6);
    if (img) tappo(d, 18, DH * 0.78, 8, t * 3, img);
    sotto(d, e.sottotitolo || e.giocatore?.nome, t, { ritardo: 0.3, y: DH * 0.8, px: 11 });
  } },
  vittoria: { durata: 4.5, festa: 1, cue: () => [['colpo', 0.05, { intensita: 1 }], ...[0, 0.6, 1.2, 1.8, 2.4, 3.0, 3.6].map((t) => ['esplodi', t + 0.05]), ...[0.5, 1.5, 2.5, 3.5].map((t, n) => ['lampeggia', t, { n }])], disegna(d, t, e, img) {
    // bandiera che sventola a tutto schermo, fuochi d'artificio, scritta che scorre
    if (img) {
      const tmp = this.tmp ??= document.createElement('canvas');
      tmp.width = 96; tmp.height = 64;
      const g = tmp.getContext('2d'); g.clearRect(0, 0, 96, 64);
      bandiera(g, img, 0, 0, 96, 64);
      for (let c = 0; c < 96; c += 2) {
        const dy = Math.sin(c * 0.12 - t * 6) * 3;
        d.globalAlpha = 0.55;
        d.drawImage(tmp, c, 0, 2, 64, 48 + c, 6 + dy, 2, 64);
      }
      d.globalAlpha = 1;
    }
    for (let k = 0; k < 3; k++) {
      const tk = (t + k * 0.6) % 1.8;
      const ps = (this[`f${k}`] ??= scintille(40, 30 + k * 66, 22 + (k % 2) * 10, 70, [[GIALLO, ROSSO, BIANCO], [VERDE, BLU, BIANCO], [VIOLA, AMBRA, BIANCO]][k], 11 + k));
      disegnaScintille(d, ps, tk, 30);
    }
    cornice(d, t, [GIALLO, ROSSO, VERDE, BLU, BIANCO], 8);
    const s = `${e.titolo || 'VINCE'}  ${e.giocatore?.nome ?? ''}  ★  `;
    d.font = font(20);
    const w = d.measureText(s).width;
    const x0 = DW - ((t * 60) % (w + DW));
    testo(d, s, x0, DH * 0.82, { px: 20, col: GIALLO, al: 'left', contorno: true });
    testo(d, s, x0 + w, DH * 0.82, { px: 20, col: GIALLO, al: 'left', contorno: true });
  } },
  jackpot: { durata: 2.6, festa: 1, trema: (t) => (t > 1.45 && t < 1.7 ? 3 : 0),
    cue: () => [['scorri', 0.05, { da: 0, a: 3, durata: 1300 }], ['tappo', 0.8, { intensita: 0.6 }], ['tappo', 1.1, { intensita: 0.7 }],
      ['tappo', 1.4, { intensita: 0.8 }], ['colpo', 1.45, { intensita: 1 }], ['esplodi', 1.5], ...[1.8, 2.05, 2.3].map((t, n) => ['lampeggia', t, { n }])],
    disegna(d, t, e, img) {
      // tre rulli da slot machine con tappi, stelle e bandiere che si fermano uno alla volta
      const stop = [0.8, 1.1, 1.4];
      const simboli = ['tappo', 'stella', 'sette', 'tappo', 'stella'];
      for (let k = 0; k < 3; k++) {
        const x = 36 + k * 60, y = DH * 0.52;
        d.fillStyle = '#1a1208'; d.fillRect(x - 24, 16, 48, DH - 24);
        d.strokeStyle = AMBRA; d.lineWidth = 1; d.strokeRect(x - 24, 16, 48, DH - 24);
        const fermo = t >= stop[k];
        const off = fermo ? 0 : ((t * 140) % 30);
        d.save(); d.beginPath(); d.rect(x - 23, 17, 46, DH - 26); d.clip();
        for (let j = -2; j <= 2; j++) {
          const sym = fermo ? (j === 0 ? 'tappo' : simboli[(j + 5 + k) % 5]) : simboli[(j + 5 + Math.floor(t * 9) + k) % 5];
          const yy = y + j * 30 + off;
          if (sym === 'tappo') tappo(d, x, yy, 10, fermo ? 0 : t * 10, img);
          else if (sym === 'stella') stella(d, x, yy, 10, 5, GIALLO, t);
          else testo(d, '7', x, yy, { px: 22, col: ROSSO, contorno: true });
        }
        d.restore();
        if (fermo && t - stop[k] < 0.1) { d.fillStyle = 'rgba(255,255,255,0.6)'; d.fillRect(x - 24, 16, 48, DH - 24); }
      }
      testo(d, 'SLOT', DW / 2, 8, { px: 9, col: AMBRA });
      if (t > 1.45) {
        d.fillStyle = 'rgba(0,0,0,0.55)'; d.fillRect(0, DH * 0.3, DW, DH * 0.4);
        titoloZoom(d, t - 1.45, e.titolo || 'JACKPOT!', { y: DH * 0.5, px: 28, col: Math.floor(t * 8) % 2 ? GIALLO : ROSSO });
        const ps = this.ps ??= scintille(60, DW / 2, DH * 0.5, 100, [GIALLO, AMBRA_CHIARO, BIANCO], 13);
        disegnaScintille(d, ps, t - 1.45, 70);
        cornice(d, t, [GIALLO, ROSSO, BIANCO], 12);
      }
    } },
  turno: { durata: 1.4, cue: () => [['tappo', 0.35, { intensita: 0.5 }], ['tappo', 0.65, { intensita: 0.3 }]], disegna(d, t, e, img) {
    const p = ease(t / 0.35);
    bandiera(d, img, -60 + p * 72, DH * 0.5 - 18, 54, 36);
    testo(d, 'TOCCA A', 76 + (1 - p) * 120, DH * 0.32, { px: 13, col: AMBRA, al: 'left' });
    testo(d, e.giocatore?.nome ?? e.titolo ?? '', 76 + (1 - p) * 160, DH * 0.62, { px: 22, col: BIANCO, al: 'left', max: DW - 82, contorno: true });
    const yb = DH * 0.88 - Math.abs(Math.sin(t * 8)) * 6 * Math.max(0, 1 - t);
    tappo(d, DW - 16, yb, 7, t * 4, img);
  } },
  fineMano: { durata: 2.2, cue: (e) => [['lampeggia', 0.1, { n: 0 }], ['scorri', 0.6, { da: 0, a: e.punti ?? 0, durata: 800 }]], disegna(d, t, e, img) {
    titoloZoom(d, t, e.titolo || 'FINE MANO', { y: DH * 0.3, px: 24, col: AMBRA_CHIARO });
    if (t > 0.6) {
      const n = Math.min(e.punti ?? 0, Math.floor((t - 0.6) / 0.8 * (e.punti ?? 0) + 0.999));
      if (img) tappo(d, DW / 2 - 40, DH * 0.72, 9, 0, img);
      testo(d, `+${n}`, DW / 2 + 10, DH * 0.72, { px: 22, col: VERDE, contorno: true });
    }
    sotto(d, e.sottotitolo || e.giocatore?.nome, t, { ritardo: 0.4, y: DH * 0.93, px: 9 });
  } },
  generico: { durata: 1.6, cue: () => [['colpo', 0.2, { intensita: 0.5 }]], disegna(d, t, e, img) {
    if (img) tappo(d, 18, DH * 0.5, 10, t * 5, img);
    titoloZoom(d, t, e.titolo || '!', { y: DH * 0.42, px: 24, col: GIALLO });
    sotto(d, e.sottotitolo || e.giocatore?.nome, t, { ritardo: 0.3, y: DH * 0.82, px: 11 });
  } },
  // presentazione dei giocatori: bandiera che entra da sinistra, nome grande, numero del giocatore
  presenta: { durata: 1.6, disegna(d, t, e, img) {
    const ent = ease(t / 0.35);
    const tmp = this.tmp ??= document.createElement('canvas');
    tmp.width = 80; tmp.height = 54;
    const g = tmp.getContext('2d'); g.clearRect(0, 0, 80, 54); bandiera(g, img, 0, 0, 80, 54);
    for (let c = 0; c < 80; c += 2) {
      const dy = Math.sin(c * 0.12 - t * 6) * 2.5 * (c / 80);
      d.drawImage(tmp, c, 0, 2, 54, 6 + c - (1 - ent) * 100, DH * 0.5 - 27 + dy, 2, 54);
    }
    const xT = 6 + 80 + (DW - 86) / 2;
    if (e.sottotitolo) testo(d, e.sottotitolo, xT + (1 - ent) * 140, DH * 0.2, { px: 10, col: AMBRA, max: DW - 92 });
    if (t > 0.2) {
      const k = ease((t - 0.2) / 0.3), sc = 1.8 - 0.8 * k;
      d.save(); d.translate(xT, DH * 0.52); d.scale(sc, sc); d.globalAlpha = k;
      testo(d, e.giocatore?.nome ?? e.titolo ?? '', 0, 0, { px: 20, col: BIANCO, contorno: true, max: (DW - 92) / sc });
      d.restore(); d.globalAlpha = 1;
    }
    if (e.numero) testo(d, `GIOCATORE ${e.numero}`, xT, DH * 0.82, { px: 9, col: BLU });
    cornice(d, t, [AMBRA, BIANCO], 6);
  } },
  // la sfida: bandiere ai lati, VS con lampo in mezzo
  vs: { durata: 2, cue: () => [['colpo', 0.25, { intensita: 1 }], ['esplodi', 0.27]], trema: (t) => (t > 0.25 && t < 0.45 ? 3 : 0), disegna(d, t, e) {
    const g = e.giocatori ?? [];
    if (g.length <= 2) {
      const ent = ease(t / 0.3);
      for (let k = 0; k < 2; k++) {
        const im = immagine(g[k]);
        const x = k ? DW - 66 + (1 - ent) * 80 : 6 - (1 - ent) * 80;
        bandiera(d, im, x, DH * 0.2, 60, 40);
        testo(d, g[k]?.nome ?? '', k ? DW - 36 : 36, DH * 0.82, { px: 10, col: BIANCO, max: 66 });
      }
    } else {
      g.slice(0, 4).forEach((x, k) => { const w = 38; bandiera(d, immagine(x), 8 + k * (w + 8) + (DW - 4 * (w + 8)) / 2, DH * 0.62, w, 26); });
    }
    if (t > 0.25) {
      const k = ease((t - 0.25) / 0.2), sc = 2.4 - 1.4 * k;
      d.save(); d.translate(DW / 2, g.length <= 2 ? DH * 0.45 : DH * 0.3); d.scale(sc, sc);
      testo(d, g.length <= 2 ? 'VS' : 'SFIDA', 0, 0, { px: 30, col: Math.floor(t * 10) % 2 ? GIALLO : ROSSO, contorno: true });
      d.restore();
      const ps = this.ps ??= scintille(50, DW / 2, DH * 0.45, 90, [GIALLO, BIANCO, ROSSO], 41);
      disegnaScintille(d, ps, t - 0.25, 50);
    }
    cornice(d, t, [ROSSO, GIALLO, BIANCO], 10);
  } },
  // premiazione: bandiera del campione che sventola, CAMPIONE che pulsa, nome, scintille a ondate
  campione: { durata: 8, festa: 1, disegna(d, t, e, img) {
    const tmp = this.tmp ??= document.createElement('canvas');
    tmp.width = 72; tmp.height = 48;
    const g = tmp.getContext('2d'); g.clearRect(0, 0, 72, 48);
    bandiera(g, img, 0, 0, 72, 48);
    const ent = ease(t / 0.5);
    for (let c = 0; c < 72; c += 2) {
      const dy = Math.sin(c * 0.13 - t * 5) * 2.5 * (c / 72);
      d.drawImage(tmp, c, 0, 2, 48, 8 + c - (1 - ent) * 90, DH * 0.5 - 24 + dy, 2, 48);
    }
    d.fillStyle = '#ccc'; d.fillRect(6 - (1 - ent) * 90, DH * 0.5 - 28, 2, 58);
    const xT = 8 + 72 + (DW - 80) / 2;
    const batt = 1 + Math.max(0, Math.sin(t * 5)) * 0.06;
    d.save(); d.translate(xT + (1 - ent) * 120, DH * 0.32); d.scale(batt, batt);
    testo(d, e.titolo || 'CAMPIONE', 0, 0, { px: 20, col: Math.floor(t * 4) % 6 === 5 ? BIANCO : GIALLO, contorno: true, max: DW - 86 });
    d.restore();
    if (t > 0.5) {
      d.globalAlpha = Math.min(1, (t - 0.5) * 3);
      testo(d, e.giocatore?.nome ?? e.sottotitolo ?? '', xT, DH * 0.6, { px: 15, col: BIANCO, max: DW - 88, contorno: true });
      if (Number.isFinite(e.punti)) testo(d, `${e.punti} PUNTI`, xT, DH * 0.82, { px: 10, col: AMBRA_CHIARO });
      d.globalAlpha = 1;
    }
    for (let k = 0; k < 2; k++) {
      const tk = (t + k * 0.8) % 1.6;
      const ps = (this[`f${k}`] ??= scintille(30, k ? DW - 30 : xT - 30, 14, 60, k ? [GIALLO, BIANCO] : [ROSSO, AMBRA_CHIARO, BIANCO], 31 + k));
      disegnaScintille(d, ps, tk, 40);
    }
    cornice(d, t, [GIALLO, AMBRA, BIANCO], 8);
  } },
  // intro dell'app: il logo si accende punto per punto come una miccia, scintille, poi BENVENUTI
  intro: { durata: 3.5, disegna(d, t, e) {
    const D = this.D ??= (e.durata ? e.durata / 1000 : 3.5);
    const tAcc = Math.min(1.3, D * 0.3);         // tempo di accensione del logo
    const tBenv = D * 0.42;                       // quando entra BENVENUTI
    if (!this.logo) {
      const lc = document.createElement('canvas'); lc.width = DW * SR; lc.height = DH * SR;
      const g = lc.getContext('2d'); g.scale(SR, SR);
      testo(g, 'TAPPI', DW / 2 + 22, DH * 0.46, { px: 44, col: BIANCO, contorno: true, max: DW - 60 });
      this.logo = lc;
      // ordine di accensione: da sinistra a destra con un po' di disordine (miccia)
      let sd = 4242; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
      const BLK = 2, nx = DW / BLK, ny = DH / BLK;
      this.blk = { BLK, nx, ny, soglia: Float32Array.from({ length: nx * ny }, (_, k) => ((k % nx) / nx) * 0.8 + r() * 0.2) };
      this.ps = [];
    }
    const { BLK, nx, ny, soglia } = this.blk;
    const k = Math.min(1, t / tAcc);
    // spostamento del logo verso l'alto quando arriva BENVENUTI
    const su = ease((t - tBenv) / 0.35) * DH * 0.22;
    const zoom = 1 - ease((t - tBenv) / 0.35) * 0.35;
    d.save();
    d.translate(DW / 2, DH * 0.46 - su); d.scale(zoom, zoom); d.translate(-DW / 2, -DH * 0.46);
    if (k < 1) {
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        if (soglia[j * nx + i] < k) d.drawImage(this.logo, i * BLK * SR, j * BLK * SR, BLK * SR, BLK * SR, i * BLK, j * BLK, BLK, BLK);
      }
      // scintille sul fronte della miccia
      const xf = k * DW * 0.95;
      for (let n = 0; n < 3; n++) this.ps.push({ x: xf, y: DH * 0.3 + Math.random() * DH * 0.35, vx: (Math.random() - 0.3) * 60,
        vy: -Math.random() * 50, t0: t, vita: 0.4 + Math.random() * 0.5, col: [GIALLO, BIANCO, AMBRA_CHIARO][n] });
      d.fillStyle = BIANCO; d.fillRect(Math.round(xf) - 1, DH * 0.2, 2, DH * 0.5);
    } else {
      // lampo bianco che attraversa il logo (solo sulle lettere)
      const tmp = this.tmp ??= document.createElement('canvas');
      tmp.width = DW * SR; tmp.height = DH * SR;
      const g = tmp.getContext('2d'); g.scale(SR, SR);
      g.clearRect(0, 0, DW, DH); g.drawImage(this.logo, 0, 0, DW, DH);
      const xs = ((t - tAcc) * 170) % (DW * 1.6) - 20;
      g.globalCompositeOperation = 'source-atop'; g.fillStyle = BIANCO;
      g.beginPath(); g.moveTo(xs, 0); g.lineTo(xs + 12, 0); g.lineTo(xs - 6, DH); g.lineTo(xs - 18, DH); g.fill();
      g.globalCompositeOperation = 'source-over';
      d.drawImage(tmp, 0, 0, DW, DH);
    }
    // il tappo-logo arriva rotolando da sinistra e si ferma accanto alla scritta
    const pr = Math.min(1, t / Math.max(0.3, tAcc * 0.45));
    const xl = -30 + ease(pr) * 58, rot = (1 - ease(pr)) * -8 + (k >= 1 ? Math.sin(t * 3) * 0.08 : 0);
    logoTappo(d, xl, DH * 0.46 + (pr < 1 ? -Math.abs(Math.sin(pr * 9)) * 6 * (1 - pr) : 0), 24, rot);
    d.restore();
    // esplosione quando il logo è tutto acceso
    if (t >= tAcc) {
      const ex = this.ex ??= scintille(70, DW / 2, DH * 0.45, 110, [GIALLO, ROSSO, BIANCO, AMBRA_CHIARO, VERDE, BLU], 21);
      disegnaScintille(d, ex, t - tAcc, 60);
    }
    for (const p of this.ps) {
      const tp = t - p.t0; if (tp > p.vita) continue;
      d.globalAlpha = 1 - tp / p.vita; d.fillStyle = p.col;
      d.fillRect(Math.round(p.x + p.vx * tp), Math.round(p.y + p.vy * tp + 40 * tp * tp), 1, 1);
    }
    d.globalAlpha = 1;
    if (this.ps.length > 400) this.ps.splice(0, 100);
    if (t > tBenv) {
      const tb = t - tBenv;
      d.save(); d.translate(DW / 2, DH * 0.74);
      const sc = tb < 0.3 ? 2.2 - 1.2 * ease(tb / 0.3) : 1 + Math.sin(tb * 8) * 0.025;
      d.scale(sc, sc); d.globalAlpha = Math.min(1, tb * 4);
      testo(d, 'BENVENUTI', 0, 0, { px: 20, col: Math.floor(tb * 5) % 4 === 3 ? BIANCO : AMBRA_CHIARO, contorno: true, max: (DW - 10) / sc });
      d.restore(); d.globalAlpha = 1;
      cornice(d, tb, [GIALLO, ROSSO, BLU, VERDE, BIANCO], 10);
    }
  } },
};
// --- animazioni spiritose: tipi nuovi e varianti scelte a caso (o con e.variante) -------------------
function lumaca(d, x, y, k, t) {
  d.save(); d.translate(x, y); d.scale(k, k);
  d.fillStyle = '#8fd16a'; d.beginPath(); d.ellipse(0, 4, 13, 3.2, 0, 0, Math.PI * 2); d.fill();
  d.fillRect(9, -4, 3, 8);
  d.strokeStyle = '#8fd16a'; d.lineWidth = 1.2;
  for (const dx of [0, 3]) { d.beginPath(); d.moveTo(10 + dx * 0.4, -4); d.lineTo(11 + dx, -9 + Math.sin(t * 6 + dx) * 0.8); d.stroke();
    d.fillStyle = BIANCO; d.fillRect(10.4 + dx, -10.4 + Math.sin(t * 6 + dx) * 0.8, 1.8, 1.8); }
  d.fillStyle = AMBRA; d.beginPath(); d.arc(-2, -3, 7.5, 0, Math.PI * 2); d.fill();
  d.strokeStyle = '#7a3c00'; d.lineWidth = 1.3; d.beginPath();
  for (let a = 0; a < Math.PI * 5; a += 0.2) { const r = 6.5 * (1 - a / (Math.PI * 5.4)); const px = -2 + Math.cos(a) * r, py = -3 + Math.sin(a) * r; a ? d.lineTo(px, py) : d.moveTo(px, py); }
  d.stroke(); d.restore();
}
function zeta(d, x, y, t, n = 3) {
  for (let i = 0; i < n; i++) {
    const f = (t * 0.8 + i / n) % 1;
    d.globalAlpha = 1 - f;
    testo(d, 'Z', x + i * 4 + Math.sin((t + i) * 3) * 2, y - f * 16, { px: 7 + i * 2 + f * 3, col: BLU });
  }
  d.globalAlpha = 1;
}
function stelleGiro(d, x, y, t, r = 10) {
  for (let i = 0; i < 4; i++) { const a = t * 6 + i * Math.PI / 2; stella(d, x + Math.cos(a) * r, y + Math.sin(a) * r * 0.35, 3, 5, GIALLO, t * 5); }
}
const SPIRITOSE = {
  fuoriParacadute: { durata: 2.2, cue: () => [['tappo', 0.1, { intensita: 0.5 }], ['lampeggia', 1.2, { n: 0 }]], disegna(d, t, e, img) {
    const p = Math.min(1, t / 0.5);
    const x = 30 + p * 110 + Math.max(0, t - 0.5) * 8, y = t < 0.5 ? DH * 0.55 - Math.sin(p * Math.PI) * 30 : DH * 0.2 + (t - 0.5) * 22;
    if (t > 0.5) { // paracadute
      const o = Math.sin(t * 3) * 0.15;
      d.save(); d.translate(x, y); d.rotate(o);
      d.fillStyle = ROSSO; d.beginPath(); d.arc(0, -20, 16, Math.PI, 0); d.fill();
      d.fillStyle = BIANCO; for (const dx of [-8, 8]) { d.beginPath(); d.arc(dx, -20, 4, Math.PI, 0); d.fill(); }
      d.strokeStyle = BIANCO; d.lineWidth = 0.6; d.beginPath();
      for (const dx of [-16, -6, 6, 16]) { d.moveTo(dx, -20); d.lineTo(0, -4); } d.stroke(); d.restore();
    }
    tappo(d, x, y, 8, t < 0.5 ? t * 20 : Math.sin(t * 3) * 0.3, img);
    titoloZoom(d, Math.max(0, t - 0.3), 'BUON VIAGGIO!', { y: DH * 0.82, px: 18, col: ROSSO });
  } },
  fuoriOrbita: { durata: 2.0, cue: () => [['tappo', 0.05, { intensita: 0.5 }], ['esplodi', 0.9]], disegna(d, t, e, img) {
    for (let i = 0; i < 30; i++) { const sx = (i * 53) % DW, sy = (i * 29) % DH; d.globalAlpha = 0.3 + 0.7 * ((Math.sin(t * 5 + i) + 1) / 2); d.fillStyle = BIANCO; d.fillRect(sx, sy, 1, 1); }
    d.globalAlpha = 1;
    const p = Math.min(1, t / 0.9);
    const x = 20 + p * 150, y = DH * 0.85 - p * p * 75, r = 11 * (1 - p * 0.75);
    if (t < 0.9) { d.fillStyle = AMBRA; d.globalAlpha = 0.6; d.beginPath(); d.arc(x - 6, y + 4, r * 0.7, 0, Math.PI * 2); d.fill(); d.globalAlpha = 1; tappo(d, x, y, r, t * 15, img); }
    else stella(d, 170, 10, 3 + Math.sin(t * 14) * 2, 5, GIALLO, t * 4);
    titoloZoom(d, t, 'IN ORBITA!', { y: DH * 0.45, px: 24, col: VIOLA });
    sotto(d, e.sottotitolo || e.giocatore?.nome, t, { ritardo: 0.9, y: DH * 0.78, px: 10 });
  } },
  cortoLumaca: { durata: 2.6, cue: () => [['tappo', 0.05, { intensita: 0.3 }], ['lettera', 1.4, { i: 0 }], ['lettera', 2.0, { i: 1 }]], disegna(d, t, e, img) {
    const p = Math.min(1, t / 0.8);
    const xt = 20 + (1 - Math.pow(1 - p, 4)) * 55;
    tappo(d, xt, DH * 0.7, 9, (1 - Math.pow(1 - p, 4)) * 6, img);
    lumaca(d, -20 + Math.max(0, t - 0.6) * 62, DH * 0.72, 1, t);
    if (t > 1.6) testo(d, 'ciao!', -20 + (t - 0.6) * 62 + 8, DH * 0.42, { px: 8, col: VERDE });
    titoloZoom(d, Math.max(0, t - 0.2), 'LUMACA!', { y: DH * 0.24, px: 22, col: VERDE });
  } },
  cortoSonno: { durata: 2.2, cue: () => [['tappo', 0.05, { intensita: 0.3 }], ...[1.0, 1.4, 1.8].map((t, n) => ['lettera', t, { i: n }])], disegna(d, t, e, img) {
    const p = Math.min(1, t / 0.8);
    const x = 18 + (1 - Math.pow(1 - p, 4)) * 70;
    tappo(d, x, DH * 0.68, 11, (1 - Math.pow(1 - p, 4)) * 7 + (t > 0.8 ? Math.sin(t * 2) * 0.15 : 0), img);
    if (t > 0.8) zeta(d, x + 14, DH * 0.6, t - 0.8);
    titoloZoom(d, t, 'PISOLINO?', { y: DH * 0.24, px: 22, col: BLU });
    sotto(d, e.sottotitolo || 'serve più elastico', t, { ritardo: 1.0, y: DH * 0.9, px: 9 });
  } },
  fuocoAmico: { durata: 2.0, trema: (t) => (t > 0.4 && t < 0.6 ? 2 : 0), cue: () => [['tappo', 0.02, { intensita: 0.4 }], ['colpo', 0.4, { intensita: 0.7 }]], disegna(d, t, e, img) {
    const imp = 0.4;
    const xa = t < imp ? -10 + ease(t / imp) * (DW / 2 + 2) : DW / 2 - 8;
    tappo(d, xa, DH * 0.62, 11, t * 9, img);
    const xb = t < imp ? DW / 2 + 14 : Math.min(DW - 16, DW / 2 + 14 + (t - imp) * 160);
    tappo(d, xb, DH * 0.62, 11, 0, img);
    if (t > imp + 0.2) { // il compagno si arrabbia: sopracciglia e fumetto
      testo(d, '!?#@', xb + 2, DH * 0.32, { px: 10, col: ROSSO });
      stelleGiro(d, xb, DH * 0.62 - 12, t, 9);
    }
    if (t > imp) titoloZoom(d, t - imp, 'FUOCO AMICO!', { y: DH * 0.16, px: 20, col: ROSSO });
  } },
  troppoForte: { durata: 2.2, trema: (t) => (t > 0.32 && t < 0.5 ? 4 : 0), cue: () => [['tappo', 0.02, { intensita: 0.6 }], ['colpo', 0.32, { intensita: 1 }], ['tappo', 0.9, { intensita: 0.4 }]], disegna(d, t, e, img) {
    const imp = 0.32;
    // la gomma del muro che si piega e vibra
    const bolla = t > imp ? Math.exp(-(t - imp) * 4) * Math.sin((t - imp) * 40) * 5 : 0;
    d.fillStyle = '#2b2b2b'; d.beginPath(); d.moveTo(DW - 6, 4); d.quadraticCurveTo(DW - 12 - bolla, DH / 2, DW - 6, DH - 4); d.lineTo(DW, DH - 4); d.lineTo(DW, 4); d.fill();
    const x = t < imp ? 10 + (t / imp) * (DW - 30) : DW - 20 - Math.min(1, (t - imp) / 0.9) * 120;
    const y = DH * 0.62 - (t > imp ? Math.abs(Math.sin((t - imp) * 7)) * 18 * Math.exp(-(t - imp) * 1.5) : 0);
    tappo(d, x, y, 10, t * 14, img);
    if (t > imp + 0.6) stelleGiro(d, x, y - 13, t);
    if (t > imp) titoloZoom(d, t - imp, e.titolo && e.tipo !== 'rimbalzo' ? e.titolo : 'TROPPA FORZA!', { y: DH * 0.2, px: 20, col: ROSSO });
    sotto(d, e.sottotitolo || 'la gomma ringrazia', t, { ritardo: 1.2, y: DH * 0.92, px: 9 });
  } },
  pelo: { durata: 2.4, cue: () => [['tappo', 0.05, { intensita: 0.3 }], ['lampeggia', 1.3, { n: 0 }], ['lettera', 1.6, { i: 0 }]], disegna(d, t, e, img) {
    // la linea della fascia sotto la lente, il tappo si ferma a un pelo
    const cx = DW * 0.55, cy = DH * 0.54, R = 22;
    const p = Math.min(1, t / 1.2);
    const xt = cx - 60 + (1 - Math.pow(1 - p, 3)) * 50;
    d.save(); d.beginPath(); d.arc(cx, cy, R, 0, Math.PI * 2); d.clip();
    d.fillStyle = '#1a1206'; d.fillRect(cx - R, cy - R, R * 2, R * 2);
    d.fillStyle = (t > 1.3 && Math.floor(t * 6) % 2) ? ROSSO : BIANCO; d.fillRect(cx + 6, cy - R, 3, R * 2);
    tappo(d, xt, cy, 13, p * 4, img);
    // il pelo
    d.strokeStyle = BIANCO; d.lineWidth = 0.7; d.beginPath();
    for (let i = 0; i <= 10; i++) { const yy = cy - 12 + i * 2.4, xx = cx + 2 + Math.sin(i * 1.3 + t * 2) * 1.2; i ? d.lineTo(xx, yy) : d.moveTo(xx, yy); } d.stroke();
    d.restore();
    d.strokeStyle = AMBRA_CHIARO; d.lineWidth = 3; d.beginPath(); d.arc(cx, cy, R, 0, Math.PI * 2); d.stroke();
    d.lineWidth = 5; d.beginPath(); d.moveTo(cx + R * 0.72, cy + R * 0.72); d.lineTo(cx + R * 1.5, cy + R * 0.95); d.stroke();
    titoloZoom(d, Math.max(0, t - 1.2), 'PER UN PELO!', { y: DH * 0.16, px: 20, col: GIALLO });
    sotto(d, e.sottotitolo, t, { ritardo: 1.5, y: DH * 0.92, px: 9 });
  } },
  piange: { durata: 2.4, cue: () => [['tappo', 0.05, { intensita: 0.3 }], ['lettera', 0.9, { i: 0 }], ['lettera', 1.5, { i: 1 }]], disegna(d, t, e, img) {
    const p = Math.min(1, t / 0.7);
    const x = 30 + (1 - Math.pow(1 - p, 4)) * 40, y = DH * 0.6;
    tappo(d, x, y, 13, (1 - Math.pow(1 - p, 4)) * 5, img);
    if (t > 0.7) { // occhi tristi e lacrime che schizzano
      d.fillStyle = '#000'; for (const dx of [-4, 4]) { d.beginPath(); d.arc(x + dx, y - 2, 2, 0, Math.PI * 2); d.fill(); }
      d.fillStyle = BLU;
      for (let i = 0; i < 6; i++) { const f = ((t - 0.7) * 1.6 + i / 6) % 1, sx = i % 2 ? 1 : -1;
        d.globalAlpha = 1 - f; d.beginPath(); d.arc(x + sx * (5 + f * 16), y - 1 + f * f * 22 - f * 10, 1.5, 0, Math.PI * 2); d.fill(); }
      d.globalAlpha = 1;
    }
    titoloZoom(d, Math.max(0, t - 0.6), 'SNIFF...', { y: DH * 0.3, px: 22, col: BLU });
    sotto(d, e.sottotitolo || 'neanche un metro', t, { ritardo: 1.2, y: DH * 0.9, px: 9 });
  } },
  pernacchia: { durata: 2.2, trema: (t) => (t > 0.6 && t < 1.6 ? 1 : 0), cue: () => [['tappo', 0.05, { intensita: 0.3 }], ['pernacchia', 0.6, { durata: 900 }], ['colpo', 0.6, { intensita: 0.3 }]], disegna(d, t, e, img) {
    const x = 40, y = DH * 0.55;
    tappo(d, x, y, 14, Math.sin(t * 30) * (t > 0.6 && t < 1.6 ? 0.12 : 0), img);
    if (t > 0.6) { // lingua fuori e PRRR che vibra
      d.fillStyle = '#ff6f8f'; d.beginPath(); d.ellipse(x + 12, y + 4, 6, 3.5, 0.2, 0, Math.PI * 2); d.fill();
      const n = Math.min(6, Math.floor((t - 0.6) * 9));
      testo(d, 'P' + 'R'.repeat(n) + '!', x + 22, y + 2 + Math.sin(t * 40) * 1.5, { px: 16, col: ROSSO, al: 'left' });
    }
    sotto(d, e.sottotitolo || e.giocatore?.nome, t, { ritardo: 1.0, y: DH * 0.15, px: 10, col: AMBRA_CHIARO });
  } },
  ops: { durata: 2.0, cue: () => [0.2, 0.55, 0.85, 1.05].map((t, n) => ['tappo', t, { intensita: 0.6 - n * 0.12 }]), disegna(d, t, e, img) {
    const lettere = ['O', 'P', 'S', '!'];
    lettere.forEach((c, i) => {
      const ti = Math.max(0, t - i * 0.1);
      const yy = DH * 0.5 - (1 - rimb(ti / 1.0)) * 50;
      testo(d, c, DW / 2 - 33 + i * 22, yy, { px: 30, col: i === 3 ? ROSSO : GIALLO, contorno: true });
    });
    tappo(d, DW / 2 + Math.sin(t * 2) * 50, DH * 0.85, 7, t * 6, img);
    sotto(d, e.sottotitolo, t, { ritardo: 1.1, y: DH * 0.9, px: 9 });
  } },
  siluro: { durata: 2.4, festa: 1, trema: (t) => (t > 0.55 && t < 0.85 ? 4 : 0),
    cue: () => [['tappo', 0.02, { intensita: 0.8 }], ['colpo', 0.55, { intensita: 1 }], ['esplodi', 0.58], ['lampeggia', 1.2, { n: 0 }], ['lampeggia', 1.6, { n: 1 }]],
    disegna(d, t, e, img) {
      const st = this, imp = 0.55;
      // linee di velocità
      d.fillStyle = AMBRA_CHIARO;
      for (let i = 0; i < 14; i++) { const yy = (i * 37) % DH, xx = DW - ((t * 600 + i * 71) % (DW + 60)); d.globalAlpha = 0.35; d.fillRect(xx, yy, 30, 1); }
      d.globalAlpha = 1;
      const x = t < imp ? -20 + ease(t / imp * 0.9) * (DW - 6) : DW - 18;
      if (t < imp + 0.1) { // scia di fuoco
        for (let i = 0; i < 10; i++) { d.globalAlpha = 0.8 - i * 0.08; d.fillStyle = i < 3 ? GIALLO : i < 6 ? AMBRA : ROSSO;
          d.beginPath(); d.arc(x - 8 - i * 6, DH * 0.6 + Math.sin(t * 50 + i) * 1.5, 7 - i * 0.5, 0, Math.PI * 2); d.fill(); }
        d.globalAlpha = 1;
      }
      tappo(d, x, DH * 0.6, 11, t * 30, img);
      if (t > imp) {
        st.sc ??= scintille(40, DW - 10, DH * 0.6, 120, [GIALLO, AMBRA, ROSSO, BIANCO], 7);
        disegnaScintille(d, st.sc, t - imp);
        cornice(d, t, [GIALLO, AMBRA, ROSSO]);
        titoloZoom(d, t - imp, e.titolo || 'SILURO!', { y: DH * 0.3, px: 30, col: GIALLO, trema: t < 1 ? 3 : 0 });
        sotto(d, e.sottotitolo || e.giocatore?.nome, t, { ritardo: imp + 0.5, y: DH * 0.82 });
      }
    } },
  dueSuDue: { durata: 2.6, festa: 1, cue: () => [['tappo', 0.15, { intensita: 0.6 }], ['colpo', 0.35, { intensita: 0.7 }], ['tappo', 0.65, { intensita: 0.6 }], ['colpo', 0.85, { intensita: 1 }], ['esplodi', 0.9], ['scorri', 1.2, { da: 0, a: 6, durata: 500 }], ['lampeggia', 1.8, { n: 0 }]],
    disegna(d, t, e, img) {
      const st = this;
      raggi(d, DW / 2, DH * 0.55, 16, 10, 120, t * 0.8, 'rgba(255,225,74,0.12)');
      // n tappi (e.serie, 2 per dueSuDue) che cadono uno dopo l'altro, sempre dentro il display
      const n = Math.max(2, Math.min(8, e.serie ?? 2)), passo = Math.min(52, (DW - 30) / n), r = Math.min(13, passo * 0.42);
      const dt0 = Math.min(0.5, 0.75 / (n - 1)), tFine = 0.1 + dt0 * (n - 1) + 0.25;
      for (let i = 0; i < n; i++) {
        const t0 = 0.1 + i * dt0;
        if (t < t0) continue;
        const x = DW / 2 + (i - (n - 1) / 2) * passo;
        const yy = DH * 0.62 - (1 - rimb((t - t0) / 0.5)) * 60;
        tappo(d, x, yy, r, 0, img);
        if (t > t0 + 0.3) testo(d, '+3', x + r * 1.4, yy - r * 0.7, { px: n > 4 ? 7 : 9, col: GIALLO, contorno: true });
      }
      if (t > tFine) {
        st.sc ??= scintille(50, DW / 2, DH * 0.5, 100, [GIALLO, VERDE, BLU, VIOLA, BIANCO], 3);
        disegnaScintille(d, st.sc, t - tFine);
        cornice(d, t, [GIALLO, VERDE, BLU, VIOLA]);
        titoloZoom(d, t - tFine, e.titolo || 'DUE SU DUE!', { y: DH * 0.25, px: 26, col: GIALLO });
        sotto(d, e.sottotitolo || e.giocatore?.nome, t, { ritardo: 1.2, y: DH * 0.92, px: 10 });
      }
    } },
  pariMillimetro: { durata: 2.4, cue: () => [['tappo', 0.05, { intensita: 0.4 }], ['flash', 0.9], ['colpo', 0.9, { intensita: 0.4 }], ['lampeggia', 1.4, { n: 0 }]], disegna(d, t, e, img) {
    const p = Math.min(1, t / 0.85), xl = DW * 0.62;
    d.fillStyle = BIANCO; d.fillRect(xl, 6, 2, DH - 12);
    const ia = (e.altro && immagine(e.altro)) || img;
    tappo(d, 20 + ease(p) * (xl - 33), DH * 0.36, 11, ease(p) * 6, img);
    tappo(d, 20 + ease(p * 0.98) * (xl - 33.5), DH * 0.7, 11, ease(p) * 6, ia);
    if (t > 0.9 && t < 1.05) { d.fillStyle = '#fff'; d.globalAlpha = 1 - (t - 0.9) / 0.15; d.fillRect(0, 0, DW, DH); d.globalAlpha = 1; }
    if (t > 0.9) {
      titoloZoom(d, t - 0.9, e.titolo || 'FOTOFINISH!', { y: DH * 0.16, px: 18, col: GIALLO });
      testo(d, e.sottotitolo || 'meno di 1 mm', xl + 32, DH * 0.53, { px: 8, col: AMBRA_CHIARO, max: 56 });
    }
  } },
  record: { durata: 2.2, cue: () => [['tappo', 0.05, { intensita: 0.4 }], ['colpo', 0.55, { intensita: 0.6 }], ['lampeggia', 0.9, { n: 0 }], ['lettera', 1.3, { i: 0 }]], disegna(d, t, e) {
    // coppa che entra e viene lucidata da un panno, con il luccichio
    const cx = 34, cy = DH * 0.52 - (1 - rimb(t / 0.55)) * 40;
    d.fillStyle = GIALLO;
    d.beginPath(); d.moveTo(cx - 13, cy - 16); d.lineTo(cx + 13, cy - 16); d.quadraticCurveTo(cx + 12, cy + 2, cx, cy + 4); d.quadraticCurveTo(cx - 12, cy + 2, cx - 13, cy - 16); d.fill();
    d.strokeStyle = GIALLO; d.lineWidth = 2;
    for (const s of [-1, 1]) { d.beginPath(); d.arc(cx + s * 13, cy - 9, 5, s < 0 ? Math.PI * 0.5 : -Math.PI * 0.5, s < 0 ? Math.PI * 1.5 : Math.PI * 0.5); d.stroke(); }
    d.fillRect(cx - 2, cy + 4, 4, 7); d.fillStyle = AMBRA; d.fillRect(cx - 9, cy + 11, 18, 4);
    if (t > 0.6 && t < 1.5) { const px = cx + Math.sin((t - 0.6) * 18) * 9; d.fillStyle = BLU; d.fillRect(px - 5, cy - 12, 10, 7); }
    if (t > 1.2) { stella(d, cx + 7, cy - 11, 2 + Math.abs(Math.sin(t * 9)) * 3, 4, BIANCO, t * 3); }
    d.save(); d.translate(22, 0); d.scale(0.8, 1);  d.translate(DW * 0.1, 0);
    titoloZoom(d, Math.max(0, t - 0.4), e.titolo || 'NUOVO RECORD!', { y: DH * 0.3, px: 15, col: GIALLO });
    d.restore();
    if (t > 0.8) { d.globalAlpha = Math.min(1, (t - 0.8) * 4); testo(d, e.sottotitolo || e.giocatore?.nome || '', DW / 2 + 22, DH * 0.66, { px: 9, col: BIANCO, max: DW - 70 }); d.globalAlpha = 1; }
  } },
};
Object.assign(ANIM, SPIRITOSE);
ANIM.lumaca = SPIRITOSE.cortoLumaca;
ANIM.troppoforte = SPIRITOSE.troppoForte;
ANIM.perunpelo = SPIRITOSE.pelo;
ANIM.boomerang = { ...SPIRITOSE.troppoForte, disegna(d, t, e, img) { SPIRITOSE.troppoForte.disegna.call(this, d, t, { ...e, titolo: e.titolo || 'BOOMERANG!', tipo: 'boomerang' }, img); } };
ANIM.quasi = { ...SPIRITOSE.pelo, disegna(d, t, e, img) {
  const mm = e.mancava_mm ?? e.mancavaMm;
  SPIRITOSE.pelo.disegna.call(this, d, t, { ...e, sottotitolo: e.sottotitolo || (mm != null ? `mancava ${String(Math.round(mm * 10) / 10).replace('.', ',')} mm al 3` : 'a un passo dal 3') }, img);
} };
ANIM.fuoriPista = ANIM.fuori;
ANIM.duesudue = ANIM.dueSuDue;
ANIM.treSuTre = { ...ANIM.dueSuDue, durata: 2.8, cue: (e) => { const n = Math.max(2, Math.min(8, e.serie ?? 3)), dt0 = Math.min(0.5, 0.75 / (n - 1));
  const cs = []; for (let i = 0; i < n; i++) { cs.push(['tappo', 0.12 + i * dt0, { intensita: 0.6 }], ['colpo', 0.32 + i * dt0, { intensita: 0.6 + 0.4 * i / (n - 1) }]); }
  const tf = 0.1 + dt0 * (n - 1) + 0.25; return [...cs, ['esplodi', tf], ['scorri', tf + 0.3, { da: 0, a: 3 * n, durata: 500 }], ['lampeggia', tf + 0.9, { n: 0 }]]; },
  disegna(d, t, e, img) { ANIM.dueSuDue.disegna.call(this, d, t, { ...e, serie: e.serie ?? 3, titolo: e.titolo || 'TRE SU TRE!' }, img); } };
ANIM.tresutre = ANIM.treSuTre; ANIM.parimillimetro = ANIM.pariMillimetro; ANIM.fotofinish = ANIM.pariMillimetro;
const VARIANTI = {
  ciabattata: [SPIRITOSE.cortoLumaca, SPIRITOSE.piange, SPIRITOSE.pernacchia, SPIRITOSE.ops, SPIRITOSE.cortoSonno],
  fuori: [ANIM.fuori, SPIRITOSE.fuoriParacadute, SPIRITOSE.fuoriOrbita, SPIRITOSE.ops],
  corto: [ANIM.corto, SPIRITOSE.cortoLumaca, SPIRITOSE.cortoSonno],
  autogol: [ANIM.autogol, SPIRITOSE.fuocoAmico],
};
let ultimaVariante = {};
function scegliAnimazione(e) {
  const vs = VARIANTI[e.tipo === 'fuoriPista' ? 'fuori' : e.tipo];
  if (!vs) return ANIM[e.tipo] ?? ANIM.generico;
  let i = Number.isInteger(e.variante) ? e.variante % vs.length : Math.floor(Math.random() * vs.length);
  if (!Number.isInteger(e.variante) && i === ultimaVariante[e.tipo]) i = (i + 1) % vs.length; // mai due volte di fila la stessa
  ultimaVariante[e.tipo] = i;
  return vs[i];
}

// alias per nomi che il gioco potrebbe usare
ANIM.wow = ANIM.fascia3;
ANIM.crash = ANIM.scontro;
ANIM.matchpoint = ANIM.matchPoint;
ANIM['fine-mano'] = ANIM.fineMano;
ANIM.finemano = ANIM.fineMano;

// ---------------------------------------------------------------------------
// creaTabellone
// ---------------------------------------------------------------------------
export function creaTabellone({ larghezza = 4.6, altezza = 2.0 } = {}) {
  const c = document.createElement('canvas');
  c.width = DW * SR; c.height = DH * SR;
  let d = c.getContext('2d');
  d.scale(SR, SR);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;

  const LUCE = 1.08; // appena sopra 1: un filo di bagliore senza impastare le scritte
  const mat = materialeDMD(tex, LUCE);
  const gruppo = new THREE.Group();
  gruppo.name = 'tabellone';
  const schermo = new THREE.Mesh(new THREE.PlaneGeometry(larghezza, altezza), mat);
  schermo.rotation.y = Math.PI; // guarda verso la zona di lancio (-z)
  gruppo.add(schermo);
  // cassa del display come quella dei flipper: nera con bordo cromato e due fasce colorate
  const matCassa = new THREE.MeshStandardMaterial({ color: '#141619', roughness: 0.45, metalness: 0.3 });
  const matCromo = new THREE.MeshStandardMaterial({ color: '#d9dde2', roughness: 0.18, metalness: 1 });
  const cassa = new THREE.Mesh(new THREE.BoxGeometry(larghezza + 0.36, altezza + 0.5, 0.22), matCassa);
  cassa.position.set(0, 0.06, 0.12);
  gruppo.add(cassa);
  for (const [w, h, x, y] of [[larghezza + 0.1, 0.05, 0, altezza / 2 + 0.05], [larghezza + 0.1, 0.05, 0, -altezza / 2 - 0.05],
    [0.05, altezza + 0.15, larghezza / 2 + 0.05, 0], [0.05, altezza + 0.15, -larghezza / 2 - 0.05, 0]]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.04), matCromo);
    b.position.set(x, y, -0.01);
    gruppo.add(b);
  }
  // fascia luminosa sopra il display con la scritta del gioco (marquee)
  const mc = document.createElement('canvas'); mc.width = 512; mc.height = 48;
  const mg = mc.getContext('2d');
  const grad = mg.createLinearGradient(0, 0, 512, 0);
  grad.addColorStop(0, '#d62828'); grad.addColorStop(0.5, '#f77f00'); grad.addColorStop(1, '#d62828');
  mg.fillStyle = grad; mg.fillRect(0, 0, 512, 48);
  mg.font = 'bold 34px "Lilita One", Impact, sans-serif'; mg.textAlign = 'center'; mg.textBaseline = 'middle';
  mg.fillStyle = '#fff4dd'; mg.fillText('★  T A P P I  ★', 256, 26);
  const mt = new THREE.CanvasTexture(mc); mt.colorSpace = THREE.SRGBColorSpace;
  const matMarquee = new THREE.MeshBasicMaterial({ map: mt, toneMapped: false });
  matMarquee.color.setScalar(1.2);
  const marquee = new THREE.Mesh(new THREE.PlaneGeometry(larghezza * 0.6, 0.2), matMarquee);
  marquee.rotation.y = Math.PI;
  marquee.position.set(0, altezza / 2 + 0.18, -0.005);
  gruppo.add(marquee);
  const geoPalo = new THREE.BoxGeometry(0.12, 1, 0.12);
  const pali = [-1, 1].map((s) => {
    const p = new THREE.Mesh(geoPalo, matCassa);
    p.position.set(s * larghezza * 0.35, 0, 0.15);
    gruppo.add(p);
    return p;
  });

  const stato = { titolo: 'TAPPI', sottotitolo: '', righe: [], messaggio: null, tMessaggio: 0 };
  const coda = [];
  let anim = null, tAnim = 0, tGlob = 0, sporco = true, esterni = false, risparmio = false;
  const mostrati = new Map();
  let rulla = false, dtUltimo = 0;
  let ascoltatore = null;

  function disegnaClassifica() {
    d.fillStyle = '#000'; d.fillRect(0, 0, DW, DH);
    const righe = stato.righe.slice(0, 4);
    if (!righe.length) { // modalità attesa: scritta che scorre e tappo che rimbalza
      const s = '★ TAPPI ★ CAMPIONATO DEL MONDO ';
      d.font = font(22);
      const w = d.measureText(s).width;
      const x0 = -((tGlob * 40) % w);
      for (let k = 0; k < 3; k++) testo(d, s, x0 + k * w, DH * 0.35, { px: 22, col: AMBRA, al: 'left' });
      const xb = 20 + ((tGlob * 50) % (DW - 40)), yb = DH * 0.78 - Math.abs(Math.sin(tGlob * 4)) * 14;
      logoTappo(d, xb, yb, 9, tGlob * 5);
      return;
    }
    // intestazione
    testo(d, stato.titolo, 3, 6, { px: 10, col: AMBRA, al: 'left', max: 70 });
    if (stato.sottotitolo) testo(d, stato.sottotitolo, DW - 3, 6, { px: 9, col: BLU, al: 'right', max: DW - 78 });
    d.fillStyle = AMBRA; d.fillRect(2, 12, DW - 4, 1);
    const h = Math.min(22, (DH - 15) / righe.length);
    righe.forEach((r, i) => {
      const y = 15 + i * h + h / 2;
      if (r.evidenzia) {
        d.fillStyle = 'rgba(255,60,30,0.35)'; d.fillRect(1, y - h / 2 + 1, DW - 2, h - 2);
        if (Math.floor(tGlob * 2.5) % 2) { d.fillStyle = GIALLO; d.beginPath(); d.moveTo(2, y - 3); d.lineTo(6, y); d.lineTo(2, y + 3); d.fill(); }
      }
      const hb = h * 0.62, wb = hb * 1.5;
      bandiera(d, r.bandiera, 8, y - hb / 2, wb, hb, r.colore);
      const xN = 8 + wb + 4;
      const pall = Number.isFinite(r.rimasti) && r.totale > 0;
      testo(d, r.nome ?? '', xN, pall ? y - h * 0.16 : y, { px: Math.round(h * (pall ? 0.5 : 0.62)), col: BIANCO, al: 'left', max: 108 - xN + 40 });
      if (pall) for (let k = 0; k < r.totale; k++) {
        d.fillStyle = k < r.rimasti ? GIALLO : 'rgba(255,225,74,0.25)';
        d.fillRect(xN + k * 5, y + h * 0.22, 3, 3);
      }
      if (r.distanza) testo(d, r.distanza, 150, y, { px: Math.round(h * 0.42), col: r.fuori ? ROSSO : VERDE, al: 'right', max: 44 });
      // punteggio che "rulla" verso il valore nuovo, con la riga che lampeggia mentre sale
      let pt = r.punti ?? '';
      if (typeof r.punti === 'number') {
        const chiave = r.nome ?? i;
        const prima = mostrati.get(chiave) ?? r.punti;
        const ora = prima < r.punti ? Math.min(r.punti, prima + Math.max(1, r.punti - prima) * 4 * dtUltimo)
          : prima > r.punti ? r.punti : prima;
        mostrati.set(chiave, ora);
        if (ora < r.punti) { rulla = true; if (Math.floor(tGlob * 10) % 2) { d.fillStyle = 'rgba(255,225,74,0.25)'; d.fillRect(1, y - h / 2 + 1, DW - 2, h - 2); } }
        pt = Math.floor(ora + 1e-6);
      }
      testo(d, pt, DW - 4, y, { px: Math.round(h * 0.8), col: AMBRA_CHIARO, al: 'right' });
    });
  }

  function disegnaMessaggio() {
    const m = stato.messaggio;
    d.fillStyle = '#000'; d.fillRect(0, 0, DW, DH);
    const lamp = m.lampeggia && Math.floor(tGlob * 6) % 3 === 0;
    if (!lamp) testo(d, m.testo, DW / 2, m.sotto ? DH * 0.4 : DH / 2, { px: 30, col: m.colore ?? GIALLO, max: DW - 8, contorno: true });
    if (m.sotto) testo(d, m.sotto, DW / 2, DH * 0.8, { px: 13, col: BIANCO, max: DW - 8 });
  }

  // canvas di appoggio per la dissolvenza a pixel verso la classifica
  const c2 = document.createElement('canvas'); c2.width = DW * SR; c2.height = DH * SR;
  const d2 = c2.getContext('2d');
  d2.scale(SR, SR);
  const BL = 4, NX = DW / BL, NY = Math.ceil(DH / BL);
  const soglie = Array.from({ length: NX * NY }, () => Math.random());

  function ridisegna() {
    d.save();
    if (anim) {
      d.fillStyle = '#000'; d.fillRect(0, 0, DW, DH);
      const tr = anim.def.trema?.(tAnim) ?? 0;
      d.save();
      if (tr) d.translate(Math.round((Math.random() - 0.5) * tr * 2), Math.round((Math.random() - 0.5) * tr * 2));
      anim.def.disegna.call(anim.stato, d, tAnim, anim.e, anim.img);
      d.restore();
      // entrata: tendina che si apre dal centro, con lampo
      if (tAnim < 0.14) {
        const k = 1 - tAnim / 0.14, hb = Math.ceil(k * DH / 2);
        d.fillStyle = '#000'; d.fillRect(0, 0, DW, hb); d.fillRect(0, DH - hb, DW, hb);
        d.fillStyle = AMBRA_CHIARO; d.fillRect(0, hb - 1, DW, 1); d.fillRect(0, DH - hb, DW, 1);
      }
      // uscita: dissolvenza a blocchi di pixel verso la classifica
      const restante = anim.durata - tAnim;
      if (restante < 0.3) {
        const k = 1 - restante / 0.3;
        const salva = d;
        d = d2; disegnaClassifica(); d = salva;
        for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
          if (soglie[j * NX + i] < k) d.drawImage(c2, i * BL * SR, j * BL * SR, BL * SR, BL * SR, i * BL, j * BL, BL, BL);
        }
      }
    } else if (stato.messaggio) disegnaMessaggio();
    else disegnaClassifica();
    d.restore();
    tex.needsUpdate = true;
  }

  function prossima() {
    const e = coda.shift();
    if (!e) { anim = null; sporco = true; return; }
    const def = scegliAnimazione(e);
    const durata = e.durata ? Math.max(0.6, e.durata / 1000, VARIANTI[e.tipo] ? def.durata : 0) : def.durata;
    // segnali di tempo per i suoni (e.cue del gameplay): 'entra' subito, poi quelli dell'animazione, 'esci' alla fine
    const cues = [['entra', 0, {}], ...(def.cue?.(e) ?? []).map(([n, t, info]) => [n, Math.min(t, durata - 0.1), info ?? {}]),
      ['esci', Math.max(0, durata - 0.3), {}]].sort((a, b) => a[1] - b[1]);
    anim = { e, def, durata, img: immagine(e.giocatore), stato: {}, cues, iCue: 0 };
    tAnim = 0;
    ascoltatore?.(e, def);
    scattaCue();
  }

  function scattaCue() {
    if (!anim) return;
    while (anim.iCue < anim.cues.length && anim.cues[anim.iCue][1] <= tAnim) {
      const [nome, , info] = anim.cues[anim.iCue++];
      try { anim.e.cue?.(nome, info); } catch (err) { console.warn('tabellone: cue', err); }
    }
  }

  const api = {
    gruppo, pali, schermo,
    /** { titolo, sottotitolo, righe: [{ nome, bandiera, colore, punti, distanza, fuori, evidenzia, rimasti, totale }] } */
    mostra(dati = {}) {
      if ('titolo' in dati) stato.titolo = dati.titolo ?? '';
      if ('sottotitolo' in dati) stato.sottotitolo = dati.sottotitolo ?? '';
      if ('righe' in dati) stato.righe = dati.righe ?? [];
      sporco = true;
    },
    /** Scritta grande per `durata` secondi (0 = finché non la togli). */
    messaggio(t, { sotto = '', colore, durata = 3, lampeggia = true } = {}) {
      stato.messaggio = { testo: t, sotto, colore, lampeggia };
      stato.tMessaggio = durata > 0 ? durata : Infinity;
      sporco = true;
    },
    togliMessaggio() { stato.messaggio = null; sporco = true; },
    /**
     * Animazione da flipper per un evento del tiro (formato del gameplay):
     * { tipo, titolo, sottotitolo, punti, giocatore: { nome, stato, set }, intensita, posizione, durata (ms) }.
     * Gli eventi si accodano e si animano uno alla volta.
     */
    evento(e) {
      if (!e) return;
      esterni = true;
      coda.push(e);
      if (coda.length > 6) coda.splice(0, coda.length - 6);
      if (!anim) prossima();
    },
    /** Animazione d'apertura (logo TAPPI che si accende, poi BENVENUTI) per `durata` ms; svuota la coda. */
    intro(durata = 3500) {
      coda.length = 0;
      coda.push({ tipo: 'intro', durata });
      prossima();
    },
    /** Ferma l'animazione in corso e svuota la coda (torna la classifica). */
    interrompi() { coda.length = 0; anim = null; sporco = true; ridisegna(); },
    impostaRisparmio(v) { risparmio = !!v; },
    get inAnimazione() { return !!anim || coda.length > 0; },
    /** Chiamata quando parte un'animazione: (evento, definizione) => {} (usata dall'arena per il pubblico). */
    set suEvento(f) { ascoltatore = f; },
    get eventiEsterni() { return esterni; },
    get tipiAnimati() { return Object.keys(ANIM); },
    anima(dt) {
      tGlob += dt;
      dtUltimo = dt;
      if (anim) {
        tAnim += dt;
        scattaCue();
        if (tAnim >= anim.durata) prossima();
        ridisegna();
        return;
      }
      if (stato.messaggio) {
        stato.tMessaggio -= dt;
        if (stato.tMessaggio <= 0) stato.messaggio = null;
        ridisegna();
        return;
      }
      // classifica: ridisegno solo quando serve, a ~8 fps per il cursore lampeggiante e la scritta in attesa
      api._t = (api._t ?? 0) + dt;
      if (sporco || rulla || api._t > 0.12) { api._t = 0; sporco = false; rulla = false; ridisegna(); }
    },
  };
  ridisegna();
  return api;
}
