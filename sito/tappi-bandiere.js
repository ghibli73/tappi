// tappi-bandiere.js — Bandiere per la faccia dei tappi (stati, nazioni non riconosciute,
// regioni italiane ed europee, stati USA).
// Due livelli: le bandiere vere, disegni SVG con licenza libera in bandiere/ (vedi
// bandiere/CREDITI.txt), caricate quando servono; e i disegni stilizzati fatti a mano
// su canvas qui sotto, usati come riserva finché la vera non è pronta o se manca.
// Copre i 193 stati membri dell'ONU più i due osservatori (Città del Vaticano, Palestina).
// Parte del modulo tappi.js (stesso agente). Interfaccia in docs/tappi.md.
import * as INDICE from './bandiere/indice.js';
const BANDIERE_VERE = INDICE.BANDIERE_VERE ?? {};
// stemmi dei capoluoghi: { file, lato, colonne, celle: { codice: [posizione, larghezza, altezza, coloreGonna] } }
const STEMMI = INDICE.STEMMI_CAPOLUOGHI ?? null;

// ---------------------------------------------------------------------------
// Colori ricorrenti
// ---------------------------------------------------------------------------
const W = '#ffffff', K = '#000000';

// ---------------------------------------------------------------------------
// Motore di disegno: ogni bandiera è una lista di operazioni.
// Coordinate x, y in frazioni (0..1) della larghezza/altezza della bandiera;
// raggi, spessori e lati in frazioni dell'ALTEZZA.
// ---------------------------------------------------------------------------
function stella(g, x, y, r, punte = 5, interno = 0.382, rot = -Math.PI / 2) {
  g.beginPath();
  for (let i = 0; i < punte * 2; i++) {
    const rr = i % 2 ? r * interno : r, a = rot + i * Math.PI / punte;
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath(); g.fill();
}

function poligono(g, pts) {
  g.beginPath(); pts.forEach(([x, y]) => g.lineTo(x, y)); g.closePath(); g.fill();
}

function unionJack(g, x, y, w, h) {
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = '#012169'; g.fillRect(x, y, w, h);
  const linea = (c, lw, x1, y1, x2, y2) => {
    g.strokeStyle = c; g.lineWidth = lw; g.lineCap = 'butt';
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
  };
  linea(W, h * 0.2, x, y, x + w, y + h); linea(W, h * 0.2, x + w, y, x, y + h);
  linea('#c8102e', h * 0.067, x, y, x + w, y + h); linea('#c8102e', h * 0.067, x + w, y, x, y + h);
  g.fillStyle = W;
  g.fillRect(x + w / 2 - h * 0.167, y, h * 0.333, h); g.fillRect(x, y + h * 0.333, w, h * 0.333);
  g.fillStyle = '#c8102e';
  g.fillRect(x + w / 2 - h * 0.1, y, h * 0.2, h); g.fillRect(x, y + h * 0.4, w, h * 0.2);
  g.restore();
}

function scudo(g, x, y, r) {
  g.beginPath();
  g.moveTo(x - r * 0.75, y - r);
  g.lineTo(x + r * 0.75, y - r);
  g.lineTo(x + r * 0.75, y + r * 0.1);
  g.quadraticCurveTo(x + r * 0.7, y + r * 0.8, x, y + r);
  g.quadraticCurveTo(x - r * 0.7, y + r * 0.8, x - r * 0.75, y + r * 0.1);
  g.closePath(); g.fill();
}

const ACERO = [[0, -1], [0.12, -0.75], [0.3, -0.82], [0.25, -0.4], [0.55, -0.6], [0.6, -0.45], [0.9, -0.5],
  [0.8, -0.25], [0.95, -0.15], [0.55, 0.2], [0.6, 0.35], [0.08, 0.3], [0.1, 0.75], [-0.1, 0.75], [-0.08, 0.3],
  [-0.6, 0.35], [-0.55, 0.2], [-0.95, -0.15], [-0.8, -0.25], [-0.9, -0.5], [-0.6, -0.45], [-0.55, -0.6],
  [-0.25, -0.4], [-0.3, -0.82], [-0.12, -0.75]];

function esegui(g, ops, X, Y, Wd, H) {
  const px = (x) => X + x * Wd, py = (y) => Y + y * H, L = (l) => l * H;
  const P = (pts) => pts.map(([x, y]) => [px(x), py(y)]);
  for (const op of ops) {
    const [tipo, c] = op;
    g.fillStyle = c; g.strokeStyle = c;
    switch (tipo) {
      case 'h': case 'v': {
        const cols = op[1], pesi = op[2] ?? cols.map(() => 1);
        const tot = pesi.reduce((a, b) => a + b, 0);
        let acc = 0;
        cols.forEach((col, i) => {
          g.fillStyle = col;
          const a = acc / tot, b = (acc + pesi[i]) / tot; acc += pesi[i];
          // +0.5 px evita fessure fra le strisce
          if (tipo === 'h') g.fillRect(X, py(a), Wd, (b - a) * H + 0.5);
          else g.fillRect(px(a), Y, (b - a) * Wd + 0.5, H);
        });
        break;
      }
      case 'strisce': { // [, c1, c2, n] strisce orizzontali alternate
        const n = op[3];
        for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? op[2] : c; g.fillRect(X, py(i / n), Wd, H / n + 0.5); }
        break;
      }
      case 'rect': g.fillRect(px(op[2]), py(op[3]), op[4] * Wd, op[5] * H); break;
      case 'poly': poligono(g, P(op[2])); break;
      case 'tri': poligono(g, P([[0, 0], [op[2], 0.5], [0, 1]])); break;
      case 'disc': g.beginPath(); g.arc(px(op[2]), py(op[3]), L(op[4]), 0, Math.PI * 2); g.fill(); break;
      case 'ellisse': g.beginPath(); g.ellipse(px(op[2]), py(op[3]), L(op[4]), L(op[5]), 0, 0, Math.PI * 2); g.fill(); break;
      case 'anello':
        g.lineWidth = L(op[5]); g.beginPath(); g.arc(px(op[2]), py(op[3]), L(op[4]), 0, Math.PI * 2); g.stroke(); break;
      case 'stella': stella(g, px(op[2]), py(op[3]), L(op[4]), op[5] ?? 5, op[6] ?? 0.382, op[7] ?? -Math.PI / 2); break;
      case 'stelle': for (const [x, y] of op[2]) stella(g, px(x), py(y), L(op[3]), op[4] ?? 5); break;
      case 'cerchioStelle': { // [, c, x, y, R, n, r]
        for (let i = 0; i < op[5]; i++) {
          const a = -Math.PI / 2 + i * 2 * Math.PI / op[5];
          stella(g, px(op[2]) + Math.cos(a) * L(op[4]), py(op[3]) + Math.sin(a) * L(op[4]), L(op[6]));
        }
        break;
      }
      case 'luna': { // [, c, x, y, r, sfondo, angolo apertura (rad, 0 = verso destra), spostamento]
        const x = px(op[2]), y = py(op[3]), r = L(op[4]), a = op[6] ?? 0, s = op[7] ?? 0.25;
        g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
        g.fillStyle = op[5];
        g.beginPath(); g.arc(x + Math.cos(a) * r * s, y + Math.sin(a) * r * s, r * 0.82, 0, Math.PI * 2); g.fill();
        break;
      }
      case 'croce': { // [, c, cx, spessore] croce nordica o centrale
        const t = L(op[3]);
        g.fillRect(px(op[2]) - t / 2, Y, t, H); g.fillRect(X, py(0.5) - t / 2, Wd, t); break;
      }
      case 'crocetta': { // [, c, x, y, lato]
        const s = L(op[4]), t = s * 0.32, x = px(op[2]), y = py(op[3]);
        g.fillRect(x - s / 2, y - t / 2, s, t); g.fillRect(x - t / 2, y - s / 2, t, s); break;
      }
      case 'banda': { // [, c, x1, y1, x2, y2, spessore]
        const x1 = px(op[2]), y1 = py(op[3]), x2 = px(op[4]), y2 = py(op[5]);
        const dx = x2 - x1, dy = y2 - y1, k = 0.5;
        g.lineWidth = L(op[6]); g.lineCap = 'butt';
        g.beginPath(); g.moveTo(x1 - dx * k, y1 - dy * k); g.lineTo(x2 + dx * k, y2 + dy * k); g.stroke(); break;
      }
      case 'x': // [, c, spessore] croce di Sant'Andrea
        g.lineWidth = L(op[2]); g.lineCap = 'square';
        g.beginPath(); g.moveTo(X, Y); g.lineTo(X + Wd, Y + H); g.moveTo(X + Wd, Y); g.lineTo(X, Y + H); g.stroke(); break;
      case 'linea': { // [, c, spessore, punti]
        g.lineWidth = L(op[2]); g.lineJoin = 'miter'; g.lineCap = 'square';
        g.beginPath(); P(op[3]).forEach(([x, y]) => g.lineTo(x, y)); g.stroke(); break;
      }
      case 'sole': { // [, c, x, y, r, raggi]
        const x = px(op[2]), y = py(op[3]), r = L(op[4]), n = op[5] ?? 16;
        stella(g, x, y, r, n, 0.62, 0);
        g.beginPath(); g.arc(x, y, r * 0.55, 0, Math.PI * 2); g.fill(); break;
      }
      case 'raggiera': { // [, c, x, y, n, ampiezza(rad)]
        const x = px(op[2]), y = py(op[3]), n = op[4], w = op[5] ?? 0.18, R = Wd + H;
        for (let i = 0; i < n; i++) {
          const a = i * 2 * Math.PI / n;
          poligono(g, [[x, y], [x + Math.cos(a - w) * R, y + Math.sin(a - w) * R], [x + Math.cos(a + w) * R, y + Math.sin(a + w) * R]]);
        }
        break;
      }
      case 'scudo': scudo(g, px(op[2]), py(op[3]), L(op[4])); break;
      case 'ruota': { // [, c, x, y, r]
        const x = px(op[2]), y = py(op[3]), r = L(op[4]);
        g.lineWidth = r * 0.12; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke();
        g.lineWidth = r * 0.05;
        for (let i = 0; i < 24; i++) {
          const a = i * Math.PI / 12;
          g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); g.stroke();
        }
        break;
      }
      case 'davide': { // [, c, x, y, r, spessore]
        const x = px(op[2]), y = py(op[3]), r = L(op[4]);
        g.lineWidth = L(op[5]);
        for (const rot of [-Math.PI / 2, Math.PI / 2]) {
          g.beginPath();
          for (let i = 0; i < 3; i++) { const a = rot + i * 2 * Math.PI / 3; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
          g.closePath(); g.stroke();
        }
        break;
      }
      case 'pentagramma': { // [, c, x, y, r, spessore]
        const x = px(op[2]), y = py(op[3]), r = L(op[4]);
        g.lineWidth = L(op[5]); g.beginPath();
        for (let i = 0; i <= 5; i++) { const a = -Math.PI / 2 + i * 4 * Math.PI / 5; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
        g.closePath(); g.stroke(); break;
      }
      case 'scacchi': { // [, c1, c2, x, y, lato, n]
        const s = L(op[5]), n = op[6], x0 = px(op[3]) - s / 2, y0 = py(op[4]) - s / 2, q = s / n;
        for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
          g.fillStyle = (i + j) % 2 ? op[2] : c; g.fillRect(x0 + i * q, y0 + j * q, q + 0.5, q + 0.5);
        }
        break;
      }
      case 'onde': { // [, c, y, n, ampiezza, spessore, passo]
        g.lineWidth = L(op[5]);
        for (let k = 0; k < op[3]; k++) {
          const yy = py(op[2]) + k * L(op[6] ?? 0.12);
          g.beginPath();
          for (let i = 0; i <= 40; i++) { const xx = X + Wd * i / 40; g.lineTo(xx, yy + Math.sin(i / 40 * Math.PI * 6) * L(op[4])); }
          g.stroke();
        }
        break;
      }
      case 'acero': { // [, c, x, y, r]
        const x = px(op[2]), y = py(op[3]), r = L(op[4]);
        poligono(g, ACERO.map(([a, b]) => [x + a * r, y + b * r])); break;
      }
      case 'albero': { // [, c, x, y, r] cedro stilizzato
        const x = px(op[2]), y = py(op[3]), r = L(op[4]);
        for (let i = 0; i < 3; i++) {
          const yt = y - r + i * r * 0.5, w = r * (0.45 + i * 0.3);
          poligono(g, [[x, yt], [x + w, yt + r * 0.7], [x - w, yt + r * 0.7]]);
        }
        g.fillRect(x - r * 0.08, y + r * 0.6, r * 0.16, r * 0.4); break;
      }
      case 'uj': unionJack(g, px(op[1]), py(op[2]), op[3] * Wd, op[4] * H); break;
      case 'griglia': { // [, c, x, y, w, h, righe, colonne, r] stelle sfalsate (stile USA)
        const [x0, y0, w, h, righe, col, r] = [px(op[2]), py(op[3]), op[4] * Wd, op[5] * H, op[6], op[7], L(op[8])];
        for (let i = 0; i < righe; i++) {
          const n = i % 2 ? col - 1 : col, off = i % 2 ? w / col : w / col / 2;
          for (let j = 0; j < n; j++) stella(g, x0 + off + j * w / col, y0 + (i + 0.5) * h / righe, r);
        }
        break;
      }
      case 'taeguk': { // [, x, y, r]
        const x = px(op[1]), y = py(op[2]), r = L(op[3]), a = Math.atan2(2, 3);
        g.save(); g.translate(x, y); g.rotate(a);
        g.fillStyle = '#cd2e3a'; g.beginPath(); g.arc(0, 0, r, Math.PI, 0); g.fill();
        g.fillStyle = '#0047a0'; g.beginPath(); g.arc(0, 0, r, 0, Math.PI); g.fill();
        g.beginPath(); g.arc(-r / 2, 0, r / 2, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#cd2e3a'; g.beginPath(); g.arc(r / 2, 0, r / 2, 0, Math.PI * 2); g.fill();
        g.restore();
        // trigrammi
        g.fillStyle = K;
        const tri = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
        for (const [sx, sy] of tri) {
          g.save(); g.translate(x + sx * r * 1.75, y + sy * r * 1.2); g.rotate(sx * sy > 0 ? a : -a);
          for (let k = 0; k < 3; k++) g.fillRect(-r * 0.25, -r * 0.45 + k * r * 0.33, r * 0.5, r * 0.2);
          g.restore();
        }
        break;
      }
      case 'sagoma': { // [, c, nome, x, y, r, specchio]
        const pts = SAGOME[op[2]]; if (!pts) break;
        const x = px(op[3]), y = py(op[4]), r = L(op[5]), sx = op[6] ? -1 : 1;
        poligono(g, pts.map(([a, b]) => [x + sx * a * r, y + b * r])); break;
      }
      case 'testo': { // [, c, testo, x, y, altezza]
        g.font = `bold ${L(op[5])}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(op[2], px(op[3]), py(op[4]), Wd * 0.94); break;
      }
      case 'arco': // [, c, x, y, r, spessore, a0, a1]
        g.lineWidth = L(op[5]); g.lineCap = 'butt';
        g.beginPath(); g.arc(px(op[2]), py(op[3]), L(op[4]), op[6], op[7]); g.stroke(); break;
      case 'cerchioDischi': // [, c, x, y, R, n, r]
        for (let i = 0; i < op[5]; i++) {
          const a = -Math.PI / 2 + i * 2 * Math.PI / op[5];
          g.beginPath(); g.arc(px(op[2]) + Math.cos(a) * L(op[4]), py(op[3]) + Math.sin(a) * L(op[4]), L(op[6]), 0, Math.PI * 2); g.fill();
        }
        break;
      case 'losanghe': { // [, c1, c2, colonne] losanghe diagonali (stile Baviera)
        const n = op[3], q = Wd / n;
        g.fillStyle = op[2]; g.fillRect(X, Y, Wd, H);
        g.fillStyle = c;
        for (let i = -1; i <= n + 1; i++) for (let j = -1; j <= Math.ceil(2 * H / q) + 1; j++) {
          const cx = X + (i + (j % 2 ? 0.5 : 0)) * q, cy = Y + j * q * 0.5;
          poligono(g, [[cx, cy - q * 0.5], [cx + q * 0.5, cy], [cx, cy + q * 0.5], [cx - q * 0.5, cy]]);
        }
        break;
      }
      case 'sigillo': { // [, anello, interno, x, y, r] sigillo stilizzato (stati USA)
        const x = px(op[3]), y = py(op[4]), r = L(op[5]);
        g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
        g.fillStyle = op[2]; g.beginPath(); g.arc(x, y, r * 0.8, 0, Math.PI * 2); g.fill();
        g.save(); g.beginPath(); g.arc(x, y, r * 0.8, 0, Math.PI * 2); g.clip();
        g.fillStyle = '#3f7d3a'; g.fillRect(x - r, y + r * 0.2, r * 2, r);
        g.fillStyle = '#e0b84a'; g.beginPath(); g.arc(x, y + r * 0.2, r * 0.3, Math.PI, 0); g.fill();
        g.restore(); break;
      }
      case 'palma': { // [, c, x, y, r]
        const x = px(op[2]), y = py(op[3]), r = L(op[4]);
        poligono(g, [[x - r * 0.08, y + r], [x + r * 0.08, y + r], [x + r * 0.04, y - r * 0.4], [x - r * 0.04, y - r * 0.4]]);
        for (let i = 0; i < 7; i++) {
          const a = Math.PI + i * Math.PI / 6;
          g.lineWidth = r * 0.14; g.lineCap = 'round';
          g.beginPath(); g.moveTo(x, y - r * 0.45);
          g.quadraticCurveTo(x + Math.cos(a) * r * 0.5, y - r * 0.45 + Math.sin(a) * r * 0.6 - r * 0.15, x + Math.cos(a) * r * 0.8, y - r * 0.45 + Math.sin(a) * r * 0.5 + r * 0.25);
          g.stroke();
        }
        break;
      }
      case 'nave': { // [, c, x, y, r]
        const x = px(op[2]), y = py(op[3]), r = L(op[4]);
        poligono(g, [[x - r * 0.9, y + r * 0.2], [x + r * 0.9, y + r * 0.2], [x + r * 0.6, y + r * 0.6], [x - r * 0.6, y + r * 0.6]]);
        poligono(g, [[x, y - r * 0.9], [x, y + r * 0.1], [x + r * 0.6, y + r * 0.1]]);
        poligono(g, [[x - r * 0.08, y - r * 0.75], [x - r * 0.08, y + r * 0.1], [x - r * 0.6, y + r * 0.1]]);
        break;
      }
      case 'ancora': { // [, c, x, y, r]
        const x = px(op[2]), y = py(op[3]), r = L(op[4]);
        g.lineWidth = r * 0.16; g.lineCap = 'round';
        g.beginPath(); g.moveTo(x, y - r * 0.7); g.lineTo(x, y + r * 0.85); g.stroke();
        g.beginPath(); g.moveTo(x - r * 0.35, y - r * 0.4); g.lineTo(x + r * 0.35, y - r * 0.4); g.stroke();
        g.beginPath(); g.arc(x, y + r * 0.2, r * 0.65, 0.2, Math.PI - 0.2); g.stroke();
        g.beginPath(); g.arc(x, y - r * 0.85, r * 0.17, 0, Math.PI * 2); g.stroke(); break;
      }
      case 'zia': { // [, c, x, y, r] simbolo del sole Zia (Nuovo Messico)
        const x = px(op[2]), y = py(op[3]), r = L(op[4]);
        g.beginPath(); g.arc(x, y, r * 0.38, 0, Math.PI * 2); g.fill();
        g.lineWidth = r * 0.07; g.lineCap = 'butt';
        for (let k = 0; k < 4; k++) {
          const a = k * Math.PI / 2, ux = Math.cos(a), uy = Math.sin(a), vx = -uy, vy = ux;
          for (let j = -1.5; j <= 1.5; j++) {
            const l = Math.abs(j) > 1 ? 0.8 : 1;
            g.beginPath();
            g.moveTo(x + ux * r * 0.48 + vx * j * r * 0.14, y + uy * r * 0.48 + vy * j * r * 0.14);
            g.lineTo(x + ux * r * l + vx * j * r * 0.14, y + uy * r * l + vy * j * r * 0.14); g.stroke();
          }
        }
        break;
      }
      case 'trinacria': { // [, x, y, r] testa e tre gambe
        const x = px(op[1]), y = py(op[2]), r = L(op[3]);
        g.strokeStyle = '#f1c27d'; g.lineWidth = r * 0.16; g.lineCap = 'round'; g.lineJoin = 'round';
        for (let k = 0; k < 3; k++) {
          const a = -Math.PI / 2 + k * 2 * Math.PI / 3, b = a + 0.9;
          g.beginPath(); g.moveTo(x, y);
          g.lineTo(x + Math.cos(a) * r * 0.65, y + Math.sin(a) * r * 0.65);
          g.lineTo(x + Math.cos(a) * r * 0.65 + Math.cos(b) * r * 0.4, y + Math.sin(a) * r * 0.65 + Math.sin(b) * r * 0.4);
          g.stroke();
        }
        g.fillStyle = '#f1c27d'; g.beginPath(); g.arc(x, y, r * 0.3, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#c99a2e'; g.lineWidth = r * 0.06;
        for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; g.beginPath(); g.arc(x + Math.cos(a) * r * 0.32, y + Math.sin(a) * r * 0.32, r * 0.07, 0, Math.PI * 2); g.stroke(); }
        break;
      }
      case 'moro': { // [, x, y, r] testa di moro con benda bianca (Sardegna, Corsica)
        const x = px(op[1]), y = py(op[2]), r = L(op[3]);
        g.fillStyle = '#111'; g.beginPath(); g.ellipse(x, y, r * 0.8, r, 0, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.arc(x + r * 0.75, y + r * 0.1, r * 0.2, 0, Math.PI * 2); g.fill();
        g.fillStyle = W; g.fillRect(x - r * 0.82, y - r * 0.45, r * 1.75, r * 0.25); break;
      }
      case 'pastorale': { // [, c, x, y, r] bastone vescovile (Basilea, Giura)
        const x = px(op[2]), y = py(op[3]), r = L(op[4]);
        g.lineWidth = r * 0.16; g.lineCap = 'butt';
        g.beginPath(); g.moveTo(x, y + r); g.lineTo(x, y - r * 0.3); g.stroke();
        g.beginPath(); g.arc(x + r * 0.25, y - r * 0.3, r * 0.25, Math.PI, Math.PI * 2.6); g.stroke();
        g.fillRect(x - r * 0.25, y + r * 0.1, r * 0.5, r * 0.18); break;
      }
      case 'chiave': { // [, c, x, y, r]
        const x = px(op[2]), y = py(op[3]), r = L(op[4]);
        g.lineWidth = r * 0.14;
        g.beginPath(); g.arc(x, y - r * 0.65, r * 0.28, 0, Math.PI * 2); g.stroke();
        g.fillRect(x - r * 0.07, y - r * 0.4, r * 0.14, r * 1.3);
        g.fillRect(x, y + r * 0.6, r * 0.35, r * 0.12); g.fillRect(x, y + r * 0.78, r * 0.3, r * 0.12); break;
      }
      default: break;
    }
  }
}

// Sagome stilizzate in coordinate [-1, 1] (y verso il basso), per gli emblemi più riconoscibili.
const SAGOME = {
  leone: [[-0.3, -1], [0.1, -0.9], [0.2, -0.6], [0.5, -0.7], [0.6, -0.5], [0.35, -0.35], [0.4, 0], [0.7, 0.3], [0.9, 0.1], [1, 0.3], [0.75, 0.55], [0.5, 0.5], [0.45, 0.7], [0.6, 1], [0.3, 1], [0.15, 0.6], [-0.1, 0.7], [-0.15, 1], [-0.4, 1], [-0.3, 0.5], [-0.45, 0.1], [-0.8, -0.1], [-0.9, -0.35], [-0.6, -0.3], [-0.45, -0.5], [-0.7, -0.6], [-0.5, -0.85]],
  aquila: [[0, -1], [0.12, -0.85], [0.1, -0.6], [0.35, -0.7], [0.6, -0.85], [1, -0.9], [0.85, -0.6], [0.95, -0.45], [0.7, -0.35], [0.85, -0.2], [0.5, -0.15], [0.25, 0.1], [0.3, 0.5], [0.5, 0.9], [0.2, 0.75], [0, 1], [-0.2, 0.75], [-0.5, 0.9], [-0.3, 0.5], [-0.25, 0.1], [-0.5, -0.15], [-0.85, -0.2], [-0.7, -0.35], [-0.95, -0.45], [-0.85, -0.6], [-1, -0.9], [-0.6, -0.85], [-0.35, -0.7], [-0.1, -0.6], [-0.12, -0.85]],
  orso: [[-1, 0.1], [-0.9, -0.3], [-0.5, -0.5], [0.2, -0.5], [0.5, -0.4], [0.7, -0.55], [0.85, -0.45], [1, -0.3], [0.85, -0.2], [0.65, -0.15], [0.6, 0.2], [0.6, 0.55], [0.45, 0.55], [0.4, 0.25], [0.1, 0.25], [0, 0.55], [-0.15, 0.55], [-0.2, 0.25], [-0.5, 0.25], [-0.6, 0.55], [-0.75, 0.55], [-0.8, 0.25]],
  bisonte: [[-1, -0.1], [-0.8, -0.35], [-0.2, -0.45], [0.2, -0.75], [0.6, -0.7], [0.85, -0.4], [1, 0], [0.85, 0.1], [0.65, 0.05], [0.6, 0.6], [0.45, 0.6], [0.4, 0.2], [-0.4, 0.2], [-0.5, 0.6], [-0.65, 0.6], [-0.7, 0.15], [-0.95, 0.2]],
  pegaso: [[-0.9, 0.1], [-0.6, -0.1], [-0.1, -0.1], [0.1, -0.6], [-0.2, -0.95], [0.3, -0.7], [0.35, -0.2], [0.5, -0.4], [0.65, -0.7], [0.9, -0.55], [0.75, -0.35], [0.6, 0], [0.55, 0.25], [0.7, 0.6], [0.55, 0.65], [0.35, 0.3], [-0.3, 0.3], [-0.45, 0.7], [-0.6, 0.65], [-0.55, 0.3], [-0.8, 0.4]],
  drago: [[-1, -0.3], [-0.8, -0.5], [-0.6, -0.4], [-0.5, -0.1], [-0.2, -0.1], [0, -0.8], [0.3, -0.5], [0.6, -0.9], [0.5, -0.2], [0.7, 0], [0.9, -0.2], [1, 0.1], [0.75, 0.2], [0.6, 0.6], [0.45, 0.6], [0.4, 0.3], [-0.2, 0.3], [-0.3, 0.65], [-0.45, 0.65], [-0.45, 0.25], [-0.7, -0.1], [-0.85, -0.2]],
  gallo: [[-0.6, -0.9], [-0.4, -1], [-0.3, -0.8], [-0.2, -0.5], [0.1, -0.3], [0.4, -0.6], [0.8, -0.9], [0.9, -0.4], [0.7, 0.1], [0.3, 0.35], [0.2, 0.8], [0.35, 1], [0, 1], [0, 0.4], [-0.3, 0.2], [-0.5, -0.3], [-0.75, -0.55], [-0.55, -0.6]],
  pellicano: [[-0.9, -0.5], [-0.4, -0.6], [-0.3, -0.9], [-0.1, -0.95], [0, -0.7], [-0.15, -0.4], [0.5, -0.3], [0.9, 0], [0.6, 0.2], [0.1, 0.3], [0, 0.7], [-0.1, 0.3], [-0.4, 0.1], [-0.45, -0.45]],
  uccello: [[-1, 0], [-0.4, -0.3], [-0.1, -0.7], [0.2, -0.75], [0.1, -0.35], [0.5, -0.3], [0.8, -0.5], [1, -0.3], [0.6, 0], [0.2, 0.2], [-0.3, 0.15]],
  castello: [[-0.8, 1], [-0.8, -0.2], [-0.9, -0.2], [-0.9, -0.6], [-0.7, -0.6], [-0.7, -0.4], [-0.5, -0.4], [-0.5, -0.6], [-0.3, -0.6], [-0.3, -0.2], [-0.2, -0.2], [-0.2, -0.8], [-0.25, -0.8], [-0.25, -1], [-0.1, -1], [-0.1, -0.9], [0.1, -0.9], [0.1, -1], [0.25, -1], [0.25, -0.8], [0.2, -0.8], [0.2, -0.2], [0.3, -0.2], [0.3, -0.6], [0.5, -0.6], [0.5, -0.4], [0.7, -0.4], [0.7, -0.6], [0.9, -0.6], [0.9, -0.2], [0.8, -0.2], [0.8, 1]],
  arpa: [[-0.6, -0.9], [-0.3, -1], [0.2, -0.85], [0.6, -0.5], [0.7, -0.1], [0.5, 0.3], [0.2, 0.6], [-0.3, 1], [-0.5, 1], [-0.45, 0.8], [-0.55, -0.6]],
  corona: [[-1, 1], [-1, -0.6], [-0.5, 0], [0, -1], [0.5, 0], [1, -0.6], [1, 1]],
  giglio: [[0, -1], [0.15, -0.6], [0.1, -0.2], [0.5, -0.6], [0.8, -0.3], [0.55, 0], [0.25, 0.05], [0.25, 0.25], [0.6, 0.25], [0.6, 0.4], [0.15, 0.4], [0.25, 1], [-0.25, 1], [-0.15, 0.4], [-0.6, 0.4], [-0.6, 0.25], [-0.25, 0.25], [-0.25, 0.05], [-0.55, 0], [-0.8, -0.3], [-0.5, -0.6], [-0.1, -0.2], [-0.15, -0.6]],
};

// ---------------------------------------------------------------------------
// Dati: codice ISO 3166-1 alfa-2, nome italiano, operazioni di disegno.
// ---------------------------------------------------------------------------
const B = [
  ['AF', 'Afghanistan', [['v', [K, '#d32011', '#007a36']], ['scudo', W, 0.5, 0.5, 0.18]]],
  ['AL', 'Albania', [['h', ['#e41e20']], ['scudo', K, 0.5, 0.5, 0.3]]],
  ['DZ', 'Algeria', [['v', ['#006233', W]], ['luna', '#d21034', 0.5, 0.5, 0.25, W, 0, 0.3], ['stella', '#d21034', 0.55, 0.5, 0.11, 5, 0.382, Math.PI]]],
  ['AD', 'Andorra', [['v', ['#10069f', '#fedf00', '#d50032']], ['scudo', '#c7b37f', 0.5, 0.5, 0.16]]],
  ['AO', 'Angola', [['h', ['#cc092f', K]], ['luna', '#ffcb00', 0.5, 0.5, 0.18, '#cc092f', -0.8], ['stella', '#ffcb00', 0.48, 0.42, 0.06]]],
  ['AG', 'Antigua e Barbuda', [['h', ['#ce1126']], ['poly', K, [[0, 0], [1, 0], [0.5, 1]]], ['poly', '#0072c6', [[0.17, 0.33], [0.83, 0.33], [0.73, 0.55], [0.27, 0.55]]], ['poly', W, [[0.27, 0.55], [0.73, 0.55], [0.5, 1]]], ['sole', '#fcd116', 0.5, 0.28, 0.17, 14]]],
  ['SA', 'Arabia Saudita', [['h', ['#006c35']], ['rect', W, 0.25, 0.35, 0.5, 0.12], ['rect', W, 0.3, 0.62, 0.4, 0.04]]],
  ['AR', 'Argentina', [['h', ['#74acdf', W, '#74acdf']], ['sole', '#f6b40e', 0.5, 0.5, 0.13]]],
  ['AM', 'Armenia', [['h', ['#d90012', '#0033a0', '#f2a800']]]],
  ['AU', 'Australia', [['h', ['#012169']], ['uj', 0, 0, 0.5, 0.5], ['stella', W, 0.25, 0.75, 0.13, 7], ['stelle', W, [[0.75, 0.83], [0.62, 0.45], [0.75, 0.17], [0.87, 0.38]], 0.06, 7]]],
  ['AT', 'Austria', [['h', ['#ed2939', W, '#ed2939']]]],
  ['AZ', 'Azerbaigian', [['h', ['#00b5e2', '#ef3340', '#509e2f']], ['luna', W, 0.47, 0.5, 0.13, '#ef3340', 0, 0.25], ['stella', W, 0.55, 0.5, 0.06, 8]]],
  ['BS', 'Bahamas', [['h', ['#00778b', '#ffc72c', '#00778b']], ['tri', K, 0.4]]],
  ['BH', 'Bahrein', [['h', ['#ce1126']], ['poly', W, [[0, 0], [0.25, 0], [0.35, 0.1], [0.25, 0.2], [0.35, 0.3], [0.25, 0.4], [0.35, 0.5], [0.25, 0.6], [0.35, 0.7], [0.25, 0.8], [0.35, 0.9], [0.25, 1], [0, 1]]]]],
  ['BD', 'Bangladesh', [['h', ['#006a4e']], ['disc', '#f42a41', 0.45, 0.5, 0.3]]],
  ['BB', 'Barbados', [['v', ['#00267f', '#ffc726', '#00267f']], ['poly', K, [[0.44, 0.3], [0.47, 0.35], [0.485, 0.35], [0.5, 0.25], [0.515, 0.35], [0.53, 0.35], [0.56, 0.3], [0.55, 0.55], [0.51, 0.6], [0.51, 0.75], [0.49, 0.75], [0.49, 0.6], [0.45, 0.55]]]]],
  ['BY', 'Bielorussia', [['h', ['#c8313e', '#4aa657'], [2, 1]], ['rect', W, 0, 0, 0.11, 1], ['stelle', '#c8313e', [[0.055, 0.12], [0.055, 0.37], [0.055, 0.62], [0.055, 0.87]], 0.07, 4]]],
  ['BE', 'Belgio', [['v', [K, '#fdda24', '#ef3340']]]],
  ['BZ', 'Belize', [['h', ['#ce1126', '#003f87', '#ce1126'], [1, 8, 1]], ['disc', W, 0.5, 0.5, 0.32], ['scudo', '#2e7d32', 0.5, 0.5, 0.18]]],
  ['BJ', 'Benin', [['h', ['#fcd116', '#e8112d']], ['rect', '#008751', 0, 0, 0.4, 1]]],
  ['BT', 'Bhutan', [['h', ['#ff4e12']], ['poly', '#ffd520', [[0, 0], [1, 0], [0, 1]]], ['ellisse', W, 0.5, 0.5, 0.3, 0.12]]],
  ['BO', 'Bolivia', [['h', ['#d52b1e', '#f9e300', '#007934']]]],
  ['BA', 'Bosnia ed Erzegovina', [['h', ['#002395']], ['poly', '#fecb00', [[0.27, 0], [0.78, 0], [0.78, 1]]], ['stelle', W, [[0.2, 0.06], [0.27, 0.2], [0.34, 0.34], [0.41, 0.48], [0.48, 0.62], [0.55, 0.76], [0.62, 0.9]], 0.06]]],
  ['BW', 'Botswana', [['h', ['#75aadb']], ['rect', W, 0, 0.36, 1, 0.28], ['rect', K, 0, 0.4, 1, 0.2]]],
  ['BR', 'Brasile', [['h', ['#009c3b']], ['poly', '#ffdf00', [[0.085, 0.5], [0.5, 0.085], [0.915, 0.5], [0.5, 0.915]]], ['disc', '#002776', 0.5, 0.5, 0.25], ['banda', W, 0.36, 0.45, 0.64, 0.55, 0.04]]],
  ['BN', 'Brunei', [['h', ['#f7e017']], ['poly', W, [[0, 0.2], [1, 0.6], [1, 0.75], [0, 0.35]]], ['poly', K, [[0, 0.35], [1, 0.75], [1, 0.88], [0, 0.48]]], ['scudo', '#cf1126', 0.5, 0.5, 0.2]]],
  ['BG', 'Bulgaria', [['h', [W, '#00966e', '#d62612']]]],
  ['BF', 'Burkina Faso', [['h', ['#ef2b2d', '#009e49']], ['stella', '#fcd116', 0.5, 0.5, 0.17]]],
  ['BI', 'Burundi', [['h', ['#ce1126']], ['poly', '#1eb53a', [[0, 0], [0.5, 0.5], [0, 1]]], ['poly', '#1eb53a', [[1, 0], [0.5, 0.5], [1, 1]]], ['x', W, 0.15], ['disc', W, 0.5, 0.5, 0.3], ['stelle', '#ce1126', [[0.5, 0.38], [0.43, 0.58], [0.57, 0.58]], 0.08, 6]]],
  ['KH', 'Cambogia', [['h', ['#032ea1', '#e00025', '#032ea1'], [1, 2, 1]], ['poly', W, [[0.33, 0.68], [0.67, 0.68], [0.64, 0.5], [0.58, 0.5], [0.55, 0.32], [0.5, 0.3], [0.45, 0.32], [0.42, 0.5], [0.36, 0.5]]]]],
  ['CM', 'Camerun', [['v', ['#007a5e', '#ce1126', '#fcd116']], ['stella', '#fcd116', 0.5, 0.5, 0.16]]],
  ['CA', 'Canada', [['v', ['#d52b1e', W, '#d52b1e'], [1, 2, 1]], ['acero', '#d52b1e', 0.5, 0.5, 0.33]]],
  ['CV', 'Capo Verde', [['h', ['#003893']], ['rect', W, 0, 0.5, 1, 0.25], ['rect', '#cf2027', 0, 0.583, 1, 0.083], ['cerchioStelle', '#f7d116', 0.375, 0.625, 0.25, 10, 0.05]]],
  ['CZ', 'Cechia', [['h', [W, '#d7141a']], ['tri', '#11457e', 0.5]]],
  ['CF', 'Repubblica Centrafricana', [['h', ['#003082', W, '#289728', '#ffce00']], ['rect', '#d21034', 0.43, 0, 0.14, 1], ['stella', '#ffce00', 0.1, 0.12, 0.1]]],
  ['TD', 'Ciad', [['v', ['#002664', '#fecb00', '#c60c30']]]],
  ['CL', 'Cile', [['h', [W, '#d52b1e']], ['rect', '#0039a6', 0, 0, 0.333, 0.5], ['stella', W, 0.167, 0.25, 0.13]]],
  ['CN', 'Cina', [['h', ['#ee1c25']], ['stella', '#ffff00', 0.167, 0.25, 0.15], ['stelle', '#ffff00', [[0.333, 0.1], [0.4, 0.2], [0.4, 0.35], [0.333, 0.45]], 0.05]]],
  ['CY', 'Cipro', [['h', [W]], ['ellisse', '#d57800', 0.5, 0.42, 0.25, 0.1], ['ellisse', '#4e5b31', 0.5, 0.68, 0.16, 0.05]]],
  ['CO', 'Colombia', [['h', ['#fcd116', '#003893', '#ce1126'], [2, 1, 1]]]],
  ['KM', 'Comore', [['h', ['#ffc61e', W, '#ce1126', '#3a75c4']], ['tri', '#3d8e33', 0.4], ['luna', W, 0.13, 0.5, 0.18, '#3d8e33', 0, 0.3], ['stelle', W, [[0.17, 0.36], [0.19, 0.45], [0.19, 0.55], [0.17, 0.64]], 0.03]]],
  ['CG', 'Congo', [['h', ['#fbde4a']], ['poly', '#009543', [[0, 0], [0.6, 0], [0, 1]]], ['poly', '#dc241f', [[1, 0], [1, 1], [0.4, 1]]]]],
  ['CD', 'Repubblica Democratica del Congo', [['h', ['#007fff']], ['banda', '#f7d618', 0, 1, 1, 0, 0.32], ['banda', '#ce1021', 0, 1, 1, 0, 0.22], ['stella', '#f7d618', 0.15, 0.22, 0.14]]],
  ['KP', 'Corea del Nord', [['h', ['#024fa2', W, '#ed1c27', W, '#024fa2'], [6, 1, 15, 1, 6]], ['disc', W, 0.35, 0.5, 0.2], ['stella', '#ed1c27', 0.35, 0.5, 0.19]]],
  ['KR', 'Corea del Sud', [['h', [W]], ['taeguk', 0.5, 0.5, 0.25]]],
  ['CI', "Costa d'Avorio", [['v', ['#f77f00', W, '#009e60']]]],
  ['CR', 'Costa Rica', [['h', ['#002b7f', W, '#ce1126', W, '#002b7f'], [1, 1, 2, 1, 1]]]],
  ['HR', 'Croazia', [['h', ['#ff0000', W, '#171796']], ['scacchi', '#ff0000', W, 0.5, 0.5, 0.3, 5]]],
  ['CU', 'Cuba', [['h', ['#002a8f', W, '#002a8f', W, '#002a8f']], ['tri', '#cf142b', 0.43], ['stella', W, 0.14, 0.5, 0.14]]],
  ['DK', 'Danimarca', [['h', ['#c8102e']], ['croce', W, 0.375, 0.14]]],
  ['DM', 'Dominica', [['h', ['#006b3f']], ['croce', '#fcd116', 0.5, 0.2], ['croce', K, 0.5, 0.13], ['croce', W, 0.5, 0.06], ['disc', '#d41c30', 0.5, 0.5, 0.22], ['cerchioStelle', '#006b3f', 0.5, 0.5, 0.16, 10, 0.03], ['disc', '#9461c9', 0.5, 0.5, 0.07]]],
  ['DO', 'Repubblica Dominicana', [['h', [W]], ['rect', '#002d62', 0, 0, 0.5, 0.5], ['rect', '#ce1126', 0.5, 0, 0.5, 0.5], ['rect', '#ce1126', 0, 0.5, 0.5, 0.5], ['rect', '#002d62', 0.5, 0.5, 0.5, 0.5], ['croce', W, 0.5, 0.16], ['scudo', '#00843d', 0.5, 0.5, 0.07]]],
  ['EC', 'Ecuador', [['h', ['#ffdd00', '#034ea2', '#ed1c24'], [2, 1, 1]], ['scudo', '#7a5230', 0.5, 0.48, 0.15]]],
  ['EG', 'Egitto', [['h', ['#ce1126', W, K]], ['scudo', '#c09300', 0.5, 0.5, 0.12]]],
  ['SV', 'El Salvador', [['h', ['#0047ab', W, '#0047ab']], ['disc', '#ffd700', 0.5, 0.5, 0.12], ['disc', W, 0.5, 0.5, 0.09], ['poly', '#00843d', [[0.45, 0.55], [0.5, 0.44], [0.55, 0.55]]]]],
  ['AE', 'Emirati Arabi Uniti', [['h', ['#00732f', W, K]], ['rect', '#ff0000', 0, 0, 0.25, 1]]],
  ['ER', 'Eritrea', [['h', ['#12ad2b', '#4189dd']], ['poly', '#ea0437', [[0, 0], [1, 0.5], [0, 1]]], ['anello', '#ffc726', 0.22, 0.5, 0.15, 0.04]]],
  ['EE', 'Estonia', [['h', ['#0072ce', K, W]]]],
  ['SZ', 'Eswatini', [['h', ['#3e5eb9', '#ffd900', '#b10c0c', '#ffd900', '#3e5eb9'], [3, 1, 6, 1, 3]], ['ellisse', W, 0.5, 0.5, 0.3, 0.13], ['poly', K, [[0.5, 0.37], [0.71, 0.5], [0.5, 0.63]]]]],
  ['ET', 'Etiopia', [['h', ['#078930', '#fcdd09', '#da121a']], ['disc', '#0f47af', 0.5, 0.5, 0.25], ['stella', '#fcdd09', 0.5, 0.5, 0.17]]],
  ['FJ', 'Figi', [['h', ['#68bfe5']], ['uj', 0, 0, 0.5, 0.5], ['scudo', W, 0.75, 0.55, 0.2], ['rect', '#ce1126', 0.6, 0.38, 0.3, 0.06]]],
  ['PH', 'Filippine', [['h', ['#0038a8', '#ce1126']], ['tri', W, 0.43], ['sole', '#fcd116', 0.14, 0.5, 0.12, 16], ['stelle', '#fcd116', [[0.04, 0.1], [0.04, 0.9], [0.36, 0.5]], 0.04]]],
  ['FI', 'Finlandia', [['h', [W]], ['croce', '#002f6c', 0.37, 0.27]]],
  ['FR', 'Francia', [['v', ['#002654', W, '#ce1126']]]],
  ['GA', 'Gabon', [['h', ['#009e60', '#fcd116', '#3a75c4']]]],
  ['GM', 'Gambia', [['h', ['#ce1126', W, '#0c1c8c', W, '#3a7728'], [6, 1, 4, 1, 6]]]],
  ['GE', 'Georgia', [['h', [W]], ['croce', '#ff0000', 0.5, 0.2], ['crocetta', '#ff0000', 0.2, 0.2, 0.18], ['crocetta', '#ff0000', 0.8, 0.2, 0.18], ['crocetta', '#ff0000', 0.2, 0.8, 0.18], ['crocetta', '#ff0000', 0.8, 0.8, 0.18]]],
  ['DE', 'Germania', [['h', [K, '#dd0000', '#ffce00']]]],
  ['GH', 'Ghana', [['h', ['#ce1126', '#fcd116', '#006b3f']], ['stella', K, 0.5, 0.5, 0.17]]],
  ['JM', 'Giamaica', [['h', ['#009b3a']], ['poly', K, [[0, 0], [0.5, 0.5], [0, 1]]], ['poly', K, [[1, 0], [0.5, 0.5], [1, 1]]], ['x', '#fed100', 0.14]]],
  ['JP', 'Giappone', [['h', [W]], ['disc', '#bc002d', 0.5, 0.5, 0.3]]],
  ['DJ', 'Gibuti', [['h', ['#6ab2e7', '#12ad2b']], ['tri', W, 0.43], ['stella', '#d7141a', 0.14, 0.5, 0.11]]],
  ['JO', 'Giordania', [['h', [K, W, '#007a3d']], ['tri', '#ce1126', 0.5], ['stella', W, 0.17, 0.5, 0.08, 7]]],
  ['GR', 'Grecia', [['strisce', '#0d5eaf', W, 9], ['rect', '#0d5eaf', 0, 0, 0.37, 0.555], ['rect', W, 0, 0.222, 0.37, 0.111], ['rect', W, 0.148, 0, 0.074, 0.555]]],
  ['GD', 'Grenada', [['h', ['#ce1126']], ['rect', '#007a5e', 0.095, 0.143, 0.81, 0.714], ['poly', '#fcd116', [[0.095, 0.143], [0.905, 0.143], [0.5, 0.5]]], ['poly', '#fcd116', [[0.095, 0.857], [0.905, 0.857], [0.5, 0.5]]], ['disc', '#ce1126', 0.5, 0.5, 0.15], ['stella', '#fcd116', 0.5, 0.5, 0.12], ['stelle', '#fcd116', [[0.3, 0.07], [0.5, 0.07], [0.7, 0.07], [0.3, 0.93], [0.5, 0.93], [0.7, 0.93]], 0.05]]],
  ['GT', 'Guatemala', [['v', ['#4997d0', W, '#4997d0']], ['anello', '#6c9a3a', 0.5, 0.5, 0.17, 0.04], ['disc', '#4ca64c', 0.5, 0.45, 0.06]]],
  ['GN', 'Guinea', [['v', ['#ce1126', '#fcd116', '#009460']]]],
  ['GW', 'Guinea-Bissau', [['h', ['#fcd116', '#009e49']], ['rect', '#ce1126', 0, 0, 0.333, 1], ['stella', K, 0.167, 0.5, 0.17]]],
  ['GQ', 'Guinea Equatoriale', [['h', ['#3e9a00', W, '#e32118']], ['tri', '#0073ce', 0.2], ['scudo', '#9a9a9a', 0.5, 0.5, 0.13]]],
  ['GY', 'Guyana', [['h', ['#009e49']], ['poly', W, [[0, 0], [1, 0.5], [0, 1]]], ['poly', '#fcd116', [[0, 0.04], [0.94, 0.5], [0, 0.96]]], ['poly', K, [[0, 0], [0.5, 0.5], [0, 1]]], ['poly', '#ce1126', [[0, 0.05], [0.45, 0.5], [0, 0.95]]]]],
  ['HT', 'Haiti', [['h', ['#00209f', '#d21034']], ['rect', W, 0.36, 0.3, 0.28, 0.4], ['albero', '#016a16', 0.5, 0.48, 0.13]]],
  ['HN', 'Honduras', [['h', ['#0073cf', W, '#0073cf']], ['stelle', '#0073cf', [[0.5, 0.5], [0.38, 0.42], [0.38, 0.58], [0.62, 0.42], [0.62, 0.58]], 0.05]]],
  ['IN', 'India', [['h', ['#ff9933', W, '#138808']], ['ruota', '#000080', 0.5, 0.5, 0.14]]],
  ['ID', 'Indonesia', [['h', ['#ce1126', W]]]],
  ['IR', 'Iran', [['h', ['#239f40', W, '#da0000']], ['poly', '#da0000', [[0.47, 0.38], [0.5, 0.6], [0.53, 0.38], [0.5, 0.45]]], ['anello', '#da0000', 0.5, 0.5, 0.1, 0.03]]],
  ['IQ', 'Iraq', [['h', ['#ce1126', W, K]], ['rect', '#007a3d', 0.35, 0.46, 0.3, 0.06], ['rect', '#007a3d', 0.37, 0.38, 0.04, 0.1], ['rect', '#007a3d', 0.59, 0.38, 0.04, 0.1]]],
  ['IE', 'Irlanda', [['v', ['#169b62', W, '#ff883e']]]],
  ['IS', 'Islanda', [['h', ['#02529c']], ['croce', W, 0.36, 0.29], ['croce', '#dc1e35', 0.36, 0.14]]],
  ['IL', 'Israele', [['h', [W]], ['rect', '#0038b8', 0, 0.1, 1, 0.15], ['rect', '#0038b8', 0, 0.75, 1, 0.15], ['davide', '#0038b8', 0.5, 0.5, 0.2, 0.04]]],
  ['IT', 'Italia', [['v', ['#009246', W, '#ce2b37']]]],
  ['KZ', 'Kazakistan', [['h', ['#00afca']], ['sole', '#fec50c', 0.5, 0.45, 0.22, 32], ['rect', '#fec50c', 0.03, 0, 0.05, 1]]],
  ['KE', 'Kenya', [['h', [K, W, '#bb0000', W, '#006600'], [6, 1, 6, 1, 6]], ['ellisse', K, 0.5, 0.5, 0.13, 0.36], ['ellisse', '#bb0000', 0.5, 0.5, 0.08, 0.3], ['rect', W, 0.49, 0.25, 0.013, 0.5]]],
  ['KG', 'Kirghizistan', [['h', ['#e8112d']], ['sole', '#ffef00', 0.5, 0.5, 0.3, 40], ['disc', '#e8112d', 0.5, 0.5, 0.12], ['anello', '#ffef00', 0.5, 0.5, 0.1, 0.03]]],
  ['KI', 'Kiribati', [['h', ['#ce1126', '#003f87']], ['sole', '#fcd116', 0.5, 0.5, 0.18, 17], ['rect', '#003f87', 0, 0.5, 1, 0.5], ['onde', W, 0.58, 3, 0.03, 0.05, 0.14], ['poly', '#fcd116', [[0.32, 0.22], [0.5, 0.15], [0.68, 0.22], [0.5, 0.26]]]]],
  ['KW', 'Kuwait', [['h', ['#007a3d', W, '#ce1126']], ['poly', K, [[0, 0], [0.25, 0.333], [0.25, 0.667], [0, 1]]]]],
  ['LA', 'Laos', [['h', ['#ce1126', '#002868', '#ce1126'], [1, 2, 1]], ['disc', W, 0.5, 0.5, 0.2]]],
  ['LS', 'Lesotho', [['h', ['#00209f', W, '#009543'], [3, 4, 3]], ['poly', K, [[0.44, 0.6], [0.56, 0.6], [0.52, 0.5], [0.5, 0.4], [0.48, 0.5]]]]],
  ['LV', 'Lettonia', [['h', ['#9e3039', W, '#9e3039'], [2, 1, 2]]]],
  ['LB', 'Libano', [['h', ['#ed1c24', W, '#ed1c24'], [1, 2, 1]], ['albero', '#00a651', 0.5, 0.5, 0.22]]],
  ['LR', 'Liberia', [['strisce', '#bf0a30', W, 11], ['rect', '#002868', 0, 0, 0.3, 0.455], ['stella', W, 0.15, 0.227, 0.15]]],
  ['LY', 'Libia', [['h', ['#e70013', K, '#239e46'], [1, 2, 1]], ['luna', W, 0.48, 0.5, 0.15, K, 0, 0.25], ['stella', W, 0.55, 0.5, 0.07]]],
  ['LI', 'Liechtenstein', [['h', ['#002b7f', '#ce1126']], ['poly', '#ffd83d', [[0.15, 0.32], [0.35, 0.32], [0.35, 0.2], [0.3, 0.25], [0.25, 0.12], [0.2, 0.25], [0.15, 0.2]]]]],
  ['LT', 'Lituania', [['h', ['#fdb913', '#006a44', '#c1272d']]]],
  ['LU', 'Lussemburgo', [['h', ['#ed2939', W, '#00a1de']]]],
  ['MK', 'Macedonia del Nord', [['h', ['#d20000']], ['raggiera', '#ffe600', 0.5, 0.5, 8, 0.12], ['disc', '#d20000', 0.5, 0.5, 0.17], ['disc', '#ffe600', 0.5, 0.5, 0.14]]],
  ['MG', 'Madagascar', [['h', ['#fc3d32', '#007e3a']], ['rect', W, 0, 0, 0.333, 1]]],
  ['MW', 'Malawi', [['h', [K, '#ce1126', '#339e35']], ['sole', '#ce1126', 0.5, 0.36, 0.22, 31], ['rect', '#ce1126', 0, 0.333, 1, 0.334], ['rect', '#339e35', 0, 0.667, 1, 0.333]]],
  ['MV', 'Maldive', [['h', ['#d21034']], ['rect', '#007e3a', 0.167, 0.25, 0.667, 0.5], ['luna', W, 0.52, 0.5, 0.17, '#007e3a', 0, 0.35]]],
  ['MY', 'Malesia', [['strisce', '#cc0001', W, 14], ['rect', '#010066', 0, 0, 0.5, 0.571], ['luna', '#ffcc00', 0.2, 0.285, 0.2, '#010066', 0, 0.25], ['stella', '#ffcc00', 0.33, 0.285, 0.12, 14, 0.45]]],
  ['ML', 'Mali', [['v', ['#14b53a', '#fcd116', '#ce1126']]]],
  ['MT', 'Malta', [['v', [W, '#cf142b']], ['crocetta', '#9a9a9a', 0.1, 0.15, 0.16]]],
  ['MA', 'Marocco', [['h', ['#c1272d']], ['pentagramma', '#006233', 0.5, 0.5, 0.25, 0.04]]],
  ['MH', 'Isole Marshall', [['h', ['#003893']], ['banda', '#dd7500', 0, 0.97, 1, 0.25, 0.1], ['banda', W, 0, 0.87, 1, 0.08, 0.1], ['stella', W, 0.2, 0.3, 0.16, 24, 0.5]]],
  ['MR', 'Mauritania', [['h', ['#d01c1f', '#00a95c', '#d01c1f'], [1, 4, 1]], ['luna', '#ffd700', 0.5, 0.48, 0.22, '#00a95c', -Math.PI / 2, 0.35], ['stella', '#ffd700', 0.5, 0.35, 0.08]]],
  ['MU', 'Mauritius', [['h', ['#ea2839', '#1a206d', '#ffd500', '#00a551']]]],
  ['MX', 'Messico', [['v', ['#006847', W, '#ce1126']], ['ellisse', '#8c5b2b', 0.5, 0.48, 0.1, 0.14], ['ellisse', '#2e7d32', 0.5, 0.65, 0.12, 0.04]]],
  ['FM', 'Micronesia', [['h', ['#75b2dd']], ['stelle', W, [[0.5, 0.25], [0.5, 0.75], [0.33, 0.5], [0.67, 0.5]], 0.1]]],
  ['MD', 'Moldavia', [['v', ['#0046ae', '#ffd200', '#cc092f']], ['scudo', '#8c5b2b', 0.5, 0.5, 0.16]]],
  ['MC', 'Monaco', [['h', ['#ce1126', W]]]],
  ['MN', 'Mongolia', [['v', ['#da2032', '#015197', '#da2032']], ['disc', '#ffd900', 0.167, 0.3, 0.06], ['rect', '#ffd900', 0.12, 0.4, 0.094, 0.05], ['rect', '#ffd900', 0.12, 0.5, 0.094, 0.22], ['rect', '#ffd900', 0.12, 0.76, 0.094, 0.05]]],
  ['ME', 'Montenegro', [['h', ['#d4af37']], ['rect', '#c40308', 0.035, 0.05, 0.93, 0.9], ['scudo', '#d4af37', 0.5, 0.5, 0.25]]],
  ['MZ', 'Mozambico', [['h', ['#007168', W, K, W, '#fce100'], [5, 1, 5, 1, 5]], ['tri', '#d21034', 0.4], ['stella', '#fce100', 0.13, 0.5, 0.17]]],
  ['MM', 'Myanmar', [['h', ['#fecb00', '#34b233', '#ea2839']], ['stella', W, 0.5, 0.53, 0.38]]],
  ['NA', 'Namibia', [['h', ['#009543']], ['poly', '#003580', [[0, 0], [1, 0], [0, 1]]], ['banda', W, 0, 1, 1, 0, 0.4], ['banda', '#d21034', 0, 1, 1, 0, 0.3], ['sole', '#ffce00', 0.2, 0.25, 0.14, 12]]],
  ['NR', 'Nauru', [['h', ['#002b7f']], ['rect', '#ffc61e', 0, 0.46, 1, 0.08], ['stella', W, 0.25, 0.73, 0.13, 12, 0.5]]],
  ['NP', 'Nepal', [['h', [W]], ['poly', '#003893', [[0.25, 0], [0.8, 0.48], [0.45, 0.48], [0.8, 1], [0.25, 1]]], ['poly', '#dc143c', [[0.29, 0.06], [0.68, 0.44], [0.37, 0.44], [0.68, 0.95], [0.29, 0.95]]], ['sole', W, 0.4, 0.76, 0.1, 12], ['luna', W, 0.4, 0.28, 0.1, '#dc143c', -Math.PI / 2, 0.45]]],
  ['NI', 'Nicaragua', [['h', ['#0067c6', W, '#0067c6']], ['poly', '#0067c6', [[0.45, 0.58], [0.55, 0.58], [0.5, 0.42]]], ['anello', '#c8a400', 0.5, 0.52, 0.12, 0.02]]],
  ['NE', 'Niger', [['h', ['#e05206', W, '#0db02b']], ['disc', '#e05206', 0.5, 0.5, 0.13]]],
  ['NG', 'Nigeria', [['v', ['#008751', W, '#008751']]]],
  ['NO', 'Norvegia', [['h', ['#ba0c2f']], ['croce', W, 0.36, 0.29], ['croce', '#00205b', 0.36, 0.14]]],
  ['NZ', 'Nuova Zelanda', [['h', ['#012169']], ['uj', 0, 0, 0.5, 0.5], ['stelle', W, [[0.75, 0.78], [0.66, 0.42], [0.84, 0.36], [0.75, 0.17]], 0.075], ['stelle', '#c8102e', [[0.75, 0.78], [0.66, 0.42], [0.84, 0.36], [0.75, 0.17]], 0.05]]],
  ['NL', 'Paesi Bassi', [['h', ['#ae1c28', W, '#21468b']]]],
  ['OM', 'Oman', [['h', [W, '#db161b', '#008000']], ['rect', '#db161b', 0, 0, 0.25, 1], ['crocetta', W, 0.09, 0.15, 0.15]]],
  ['PK', 'Pakistan', [['h', ['#01411c']], ['rect', W, 0, 0, 0.25, 1], ['luna', W, 0.62, 0.5, 0.3, '#01411c', -0.7, 0.22], ['stella', W, 0.7, 0.36, 0.09]]],
  ['PW', 'Palau', [['h', ['#4aadd6']], ['disc', '#ffde00', 0.45, 0.5, 0.3]]],
  ['PS', 'Palestina', [['h', [K, W, '#007a3d']], ['tri', '#ce1126', 0.33]]],
  ['PA', 'Panama', [['h', [W]], ['rect', '#da121a', 0.5, 0, 0.5, 0.5], ['rect', '#072357', 0, 0.5, 0.5, 0.5], ['stella', '#072357', 0.25, 0.25, 0.1], ['stella', '#da121a', 0.75, 0.75, 0.1]]],
  ['PG', 'Papua Nuova Guinea', [['h', ['#ce1126']], ['poly', K, [[0, 0], [1, 1], [0, 1]]], ['ellisse', '#fcd116', 0.7, 0.3, 0.17, 0.07], ['stelle', W, [[0.25, 0.5], [0.18, 0.65], [0.32, 0.65], [0.25, 0.85], [0.2, 0.75]], 0.04]]],
  ['PY', 'Paraguay', [['h', ['#d52b1e', W, '#0038a8']], ['anello', '#0038a8', 0.5, 0.5, 0.12, 0.02], ['stella', '#fedf00', 0.5, 0.5, 0.05]]],
  ['PE', 'Perù', [['v', ['#d91023', W, '#d91023']]]],
  ['PL', 'Polonia', [['h', [W, '#dc143c']]]],
  ['PT', 'Portogallo', [['v', ['#046a38', '#da291c'], [2, 3]], ['anello', '#ffe900', 0.4, 0.5, 0.21, 0.07], ['scudo', '#da291c', 0.4, 0.5, 0.15], ['scudo', W, 0.4, 0.5, 0.09]]],
  ['QA', 'Qatar', [['h', ['#8a1538']], ['poly', W, [[0, 0], [0.3, 0], [0.4, 0.056], [0.3, 0.111], [0.4, 0.167], [0.3, 0.222], [0.4, 0.278], [0.3, 0.333], [0.4, 0.389], [0.3, 0.444], [0.4, 0.5], [0.3, 0.556], [0.4, 0.611], [0.3, 0.667], [0.4, 0.722], [0.3, 0.778], [0.4, 0.833], [0.3, 0.889], [0.4, 0.944], [0.3, 1], [0, 1]]]]],
  ['GB', 'Regno Unito', [['uj', 0, 0, 1, 1]]],
  ['RO', 'Romania', [['v', ['#002b7f', '#fcd116', '#ce1126']]]],
  ['RW', 'Ruanda', [['h', ['#00a1de', '#fad201', '#20603d'], [2, 1, 1]], ['sole', '#e5be01', 0.83, 0.25, 0.13, 24]]],
  ['RU', 'Russia', [['h', [W, '#0039a6', '#d52b1e']]]],
  ['KN', 'Saint Kitts e Nevis', [['h', ['#ce1126']], ['poly', '#009e49', [[0, 0], [1, 0], [0, 1]]], ['banda', '#fcd116', 0, 1, 1, 0, 0.38], ['banda', K, 0, 1, 1, 0, 0.26], ['stelle', W, [[0.38, 0.6], [0.62, 0.4]], 0.08]]],
  ['LC', 'Santa Lucia', [['h', ['#66ccff']], ['poly', W, [[0.5, 0.1], [0.72, 0.9], [0.28, 0.9]]], ['poly', K, [[0.5, 0.17], [0.67, 0.9], [0.33, 0.9]]], ['poly', '#fcd116', [[0.5, 0.5], [0.72, 0.9], [0.28, 0.9]]]]],
  ['VC', 'Saint Vincent e Grenadine', [['v', ['#002674', '#fcd116', '#009e60'], [1, 2, 1]], ['poly', '#009e60', [[0.4, 0.3], [0.45, 0.42], [0.4, 0.54], [0.35, 0.42]]], ['poly', '#009e60', [[0.6, 0.3], [0.65, 0.42], [0.6, 0.54], [0.55, 0.42]]], ['poly', '#009e60', [[0.5, 0.46], [0.55, 0.58], [0.5, 0.7], [0.45, 0.58]]]]],
  ['WS', 'Samoa', [['h', ['#ce1126']], ['rect', '#002b7f', 0, 0, 0.5, 0.5], ['stelle', W, [[0.25, 0.1], [0.15, 0.22], [0.35, 0.2], [0.25, 0.4], [0.3, 0.3]], 0.05]]],
  ['SM', 'San Marino', [['h', [W, '#5eb6e4']], ['scudo', '#5eb6e4', 0.5, 0.5, 0.16], ['anello', '#c8a400', 0.5, 0.5, 0.2, 0.03]]],
  ['ST', 'São Tomé e Príncipe', [['h', ['#12ad2b', '#ffce00', '#12ad2b'], [2, 3, 2]], ['tri', '#d21034', 0.25], ['stelle', K, [[0.45, 0.5], [0.7, 0.5]], 0.11]]],
  ['SN', 'Senegal', [['v', ['#00853f', '#fdef42', '#e31b23']], ['stella', '#00853f', 0.5, 0.5, 0.15]]],
  ['RS', 'Serbia', [['h', ['#c6363c', '#0c4076', W]], ['scudo', '#c6363c', 0.33, 0.45, 0.22], ['crocetta', W, 0.33, 0.43, 0.16]]],
  ['SC', 'Seychelles', [['h', ['#007a3d']], ['poly', '#003f87', [[0, 1], [0, 0], [0.333, 0]]], ['poly', '#fcd856', [[0, 1], [0.333, 0], [0.667, 0]]], ['poly', '#d62828', [[0, 1], [0.667, 0], [1, 0], [1, 0.333]]], ['poly', W, [[0, 1], [1, 0.333], [1, 0.667]]]]],
  ['SL', 'Sierra Leone', [['h', ['#1eb53a', W, '#0072c6']]]],
  ['SG', 'Singapore', [['h', ['#ef3340', W]], ['luna', W, 0.2, 0.25, 0.17, '#ef3340', 0, 0.3], ['cerchioStelle', W, 0.3, 0.25, 0.09, 5, 0.035]]],
  ['SY', 'Siria', [['h', ['#007a3d', W, K]], ['stelle', '#ce1126', [[0.33, 0.5], [0.5, 0.5], [0.67, 0.5]], 0.1]]],
  ['SK', 'Slovacchia', [['h', [W, '#0b4ea2', '#ee1c25']], ['scudo', W, 0.33, 0.5, 0.27], ['scudo', '#ee1c25', 0.33, 0.5, 0.24], ['crocetta', W, 0.33, 0.45, 0.25], ['crocetta', W, 0.33, 0.38, 0.17]]],
  ['SI', 'Slovenia', [['h', [W, '#005da4', '#ed1c24']], ['scudo', '#ed1c24', 0.27, 0.38, 0.17], ['scudo', '#005da4', 0.27, 0.37, 0.14], ['poly', W, [[0.2, 0.43], [0.27, 0.3], [0.34, 0.43]]]]],
  ['SB', 'Isole Salomone', [['h', ['#215b33']], ['poly', '#0051ba', [[0, 0], [1, 0], [0, 1]]], ['banda', '#fcd116', 0, 1, 1, 0, 0.1], ['stelle', W, [[0.08, 0.12], [0.28, 0.12], [0.18, 0.25], [0.08, 0.38], [0.28, 0.38]], 0.06]]],
  ['SO', 'Somalia', [['h', ['#4189dd']], ['stella', W, 0.5, 0.5, 0.25]]],
  ['ES', 'Spagna', [['h', ['#aa151b', '#f1bf00', '#aa151b'], [1, 2, 1]], ['scudo', '#aa151b', 0.33, 0.5, 0.17], ['rect', '#c8a400', 0.29, 0.31, 0.08, 0.04]]],
  ['LK', 'Sri Lanka', [['h', ['#ffbe29']], ['rect', '#00534e', 0.04, 0.07, 0.12, 0.86], ['rect', '#eb7400', 0.16, 0.07, 0.12, 0.86], ['rect', '#8d153a', 0.31, 0.07, 0.65, 0.86], ['ellisse', '#ffbe29', 0.63, 0.5, 0.22, 0.25], ['ellisse', '#8d153a', 0.63, 0.5, 0.17, 0.2]]],
  ['US', 'Stati Uniti', [['strisce', '#b22234', W, 13], ['rect', '#3c3b6e', 0, 0, 0.4, 0.538], ['griglia', W, 0, 0, 0.4, 0.538, 9, 6, 0.025]]],
  ['ZA', 'Sudafrica', [['h', ['#de3831', '#002395']], ['linea', W, 0.333, [[-0.1, -0.13], [0.375, 0.5], [1.1, 0.5]]], ['linea', W, 0.333, [[-0.1, 1.13], [0.375, 0.5]]], ['linea', '#007a4d', 0.2, [[-0.1, -0.13], [0.375, 0.5], [1.1, 0.5]]], ['linea', '#007a4d', 0.2, [[-0.1, 1.13], [0.375, 0.5]]], ['poly', '#ffb612', [[0, 0.13], [0.29, 0.5], [0, 0.87]]], ['poly', K, [[0, 0.2], [0.24, 0.5], [0, 0.8]]]]],
  ['SS', 'Sud Sudan', [['h', [K, W, '#da121a', W, '#078930'], [6, 1, 6, 1, 6]], ['tri', '#0f47af', 0.35], ['stella', '#fcdd09', 0.11, 0.5, 0.13]]],
  ['SD', 'Sudan', [['h', ['#d21034', W, K]], ['tri', '#007229', 0.33]]],
  ['SR', 'Suriname', [['h', ['#377e3f', W, '#b40a2d', W, '#377e3f'], [2, 1, 4, 1, 2]], ['stella', '#ecc81d', 0.5, 0.5, 0.2]]],
  ['SE', 'Svezia', [['h', ['#006aa7']], ['croce', '#fecc02', 0.36, 0.2]]],
  ['CH', 'Svizzera', [['h', ['#da291c']], ['crocetta', W, 0.5, 0.5, 0.62]]],
  ['TJ', 'Tagikistan', [['h', ['#cc0000', W, '#006600'], [2, 3, 2]], ['poly', '#f8c300', [[0.44, 0.55], [0.56, 0.55], [0.56, 0.47], [0.53, 0.5], [0.5, 0.43], [0.47, 0.5], [0.44, 0.47]]], ['cerchioStelle', '#f8c300', 0.5, 0.52, 0.15, 7, 0.025]]],
  ['TZ', 'Tanzania', [['h', ['#1eb53a']], ['poly', '#00a3dd', [[1, 0], [1, 1], [0, 1]]], ['banda', '#fcd116', 0, 1, 1, 0, 0.38], ['banda', K, 0, 1, 1, 0, 0.27]]],
  ['TH', 'Thailandia', [['h', ['#a51931', W, '#2d2a4a', W, '#a51931'], [1, 1, 2, 1, 1]]]],
  ['TL', 'Timor Est', [['h', ['#dc241f']], ['tri', '#ffc726', 0.5], ['tri', K, 0.33], ['stella', W, 0.11, 0.5, 0.12, 5, 0.382, -0.4]]],
  ['TG', 'Togo', [['h', ['#006a4e', '#ffce00', '#006a4e', '#ffce00', '#006a4e']], ['rect', '#d21034', 0, 0, 0.4, 0.6], ['stella', W, 0.2, 0.3, 0.18]]],
  ['TO', 'Tonga', [['h', ['#c10000']], ['rect', W, 0, 0, 0.42, 0.5], ['crocetta', '#c10000', 0.21, 0.25, 0.3]]],
  ['TT', 'Trinidad e Tobago', [['h', ['#ce1126']], ['banda', W, 0, 0, 1, 1, 0.38], ['banda', K, 0, 0, 1, 1, 0.27]]],
  ['TN', 'Tunisia', [['h', ['#e70013']], ['disc', W, 0.5, 0.5, 0.25], ['luna', '#e70013', 0.5, 0.5, 0.19, W, 0, 0.28], ['stella', '#e70013', 0.53, 0.5, 0.11, 5, 0.382, Math.PI]]],
  ['TR', 'Turchia', [['h', ['#e30a17']], ['luna', W, 0.38, 0.5, 0.25, '#e30a17', 0, 0.25], ['stella', W, 0.5, 0.5, 0.12, 5, 0.382, Math.PI]]],
  ['TM', 'Turkmenistan', [['h', ['#00843d']], ['rect', '#d22630', 0.1, 0, 0.14, 1], ['luna', W, 0.34, 0.22, 0.12, '#00843d', 0, 0.35], ['stelle', W, [[0.44, 0.13], [0.48, 0.22], [0.44, 0.31]], 0.035]]],
  ['TV', 'Tuvalu', [['h', ['#00a0e3']], ['uj', 0, 0, 0.5, 0.5], ['stelle', '#ffce00', [[0.6, 0.75], [0.7, 0.85], [0.7, 0.6], [0.8, 0.45], [0.88, 0.2], [0.9, 0.7], [0.62, 0.35], [0.8, 0.88], [0.94, 0.45]], 0.045]]],
  ['UA', 'Ucraina', [['h', ['#0057b7', '#ffd700']]]],
  ['UG', 'Uganda', [['h', [K, '#fcdc04', '#d90000', K, '#fcdc04', '#d90000']], ['disc', W, 0.5, 0.5, 0.2], ['ellisse', '#9ca69c', 0.5, 0.5, 0.08, 0.14]]],
  ['HU', 'Ungheria', [['h', ['#ce2939', W, '#477050']]]],
  ['UY', 'Uruguay', [['strisce', W, '#0038a8', 9], ['rect', W, 0, 0, 0.333, 0.555], ['sole', '#fcd116', 0.167, 0.278, 0.2, 16]]],
  ['UZ', 'Uzbekistan', [['h', ['#0099b5', '#ce1126', W, '#ce1126', '#1eb53a'], [10, 1, 9, 1, 10]], ['luna', W, 0.12, 0.17, 0.1, '#0099b5', 0, 0.35], ['stelle', W, [[0.24, 0.1], [0.3, 0.1], [0.36, 0.1], [0.3, 0.22], [0.36, 0.22]], 0.025]]],
  ['VU', 'Vanuatu', [['h', ['#d21034', '#009543']], ['linea', K, 0.3, [[-0.1, -0.13], [0.4, 0.5], [1.1, 0.5]]], ['linea', K, 0.3, [[-0.1, 1.13], [0.4, 0.5]]], ['linea', '#fdce12', 0.12, [[-0.1, -0.13], [0.4, 0.5], [1.1, 0.5]]], ['linea', '#fdce12', 0.12, [[-0.1, 1.13], [0.4, 0.5]]], ['poly', K, [[0, 0.17], [0.27, 0.5], [0, 0.83]]], ['anello', '#fdce12', 0.11, 0.5, 0.1, 0.03]]],
  ['VA', 'Città del Vaticano', [['v', ['#ffe000', W]], ['banda', '#c8a400', 0.65, 0.35, 0.85, 0.7, 0.035], ['banda', '#b0b0b0', 0.85, 0.35, 0.65, 0.7, 0.035], ['ellisse', '#c8a400', 0.75, 0.3, 0.06, 0.08]]],
  ['VE', 'Venezuela', [['h', ['#ffcc00', '#00247d', '#cf142b']], ['stelle', W, [[0.33, 0.6], [0.36, 0.5], [0.41, 0.42], [0.47, 0.38], [0.53, 0.38], [0.59, 0.42], [0.64, 0.5], [0.67, 0.6]], 0.04]]],
  ['VN', 'Vietnam', [['h', ['#da251d']], ['stella', '#ffff00', 0.5, 0.5, 0.3]]],
  ['YE', 'Yemen', [['h', ['#ce1126', W, K]]]],
  ['ZM', 'Zambia', [['h', ['#198a00']], ['rect', '#de2010', 0.74, 0.33, 0.087, 0.67], ['rect', K, 0.827, 0.33, 0.087, 0.67], ['rect', '#ef7d00', 0.913, 0.33, 0.087, 0.67], ['poly', '#ef7d00', [[0.77, 0.2], [0.87, 0.26], [0.97, 0.2], [0.87, 0.14]]]]],
  ['ZW', 'Zimbabwe', [['h', ['#006400', '#ffd200', '#d40000', K, '#d40000', '#ffd200', '#006400']], ['tri', K, 0.47], ['tri', W, 0.43], ['stella', '#d40000', 0.14, 0.5, 0.14]]],
];

// Aiuti per bandiere a griglia
function scacchiera(c1, c2, col, righe) {
  const o = [['h', [c2]]];
  for (let i = 0; i < col; i++) for (let j = 0; j < righe; j++) if ((i + j) % 2 === 0) o.push(['rect', c1, i / col, j / righe, 1 / col, 1 / righe]);
  return o;
}
function gironato(c1, c2, n) {
  const o = [['h', [c2]]];
  const bordo = (t) => { const a = t * Math.PI * 2; const k = 1.2 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))); return [0.5 + Math.cos(a) * k * 0.5, 0.5 + Math.sin(a) * k * 0.5]; };
  for (let i = 0; i < n; i += 2) o.push(['poly', c1, [[0.5, 0.5], bordo(i / n), bordo((i + 0.5) / n), bordo((i + 1) / n)]]);
  return o;
}
function wiphala() { // Wiphala: 7×7 quadrati in diagonali dei sette colori
  const c = ['#d21034', '#f47920', '#ffd700', W, '#00843d', '#0055a4', '#6a2c91'];
  const o = [];
  for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) o.push(['rect', c[(((i - j + 3) % 7) + 7) % 7], i / 7, j / 7, 1 / 7 + 0.002, 1 / 7 + 0.002]);
  return o;
}

// Nazioni non riconosciute (riconoscimento limitato o nullo, non membri ONU) che oggi
// controllano un territorio e si dichiarano stati. Codici: XK e TW d'uso comune,
// EH ISO; gli altri sono codici interni del gioco (iniziano con X).
const B_NR = [
  ['XK', 'Kosovo', [['h', ['#244aa5']], ['poly', '#d0a650', [[0.4, 0.42], [0.46, 0.36], [0.54, 0.36], [0.6, 0.43], [0.62, 0.55], [0.56, 0.66], [0.49, 0.7], [0.43, 0.63], [0.38, 0.53]]], ['stelle', W, [[0.33, 0.3], [0.39, 0.24], [0.46, 0.2], [0.54, 0.2], [0.61, 0.24], [0.67, 0.3]], 0.04]]],
  ['TW', 'Taiwan', [['h', ['#fe0000']], ['rect', '#000095', 0, 0, 0.5, 0.5], ['sole', W, 0.25, 0.25, 0.18, 12], ['disc', '#000095', 0.25, 0.25, 0.09], ['disc', W, 0.25, 0.25, 0.075]]],
  ['EH', 'Sahara Occidentale', [['h', [K, W, '#007a3d']], ['tri', '#c4111b', 0.33], ['luna', '#c4111b', 0.5, 0.5, 0.13, W, 0, 0.3], ['stella', '#c4111b', 0.55, 0.5, 0.07, 5, 0.382, Math.PI]]],
  ['XNC', 'Cipro del Nord', [['h', [W]], ['rect', '#e30a17', 0, 0.1, 1, 0.08], ['rect', '#e30a17', 0, 0.82, 1, 0.08], ['luna', '#e30a17', 0.46, 0.5, 0.2, W, 0, 0.25], ['stella', '#e30a17', 0.56, 0.5, 0.09, 5, 0.382, Math.PI]]],
  ['XAB', 'Abcasia', [['strisce', '#00a651', W, 7], ['rect', '#d52b1e', 0, 0, 0.42, 0.571], ['ellisse', W, 0.21, 0.31, 0.06, 0.09], ['rect', W, 0.175, 0.18, 0.07, 0.1], ['cerchioStelle', W, 0.21, 0.3, 0.2, 7, 0.03]]],
  ['XOS', 'Ossezia del Sud', [['h', [W, '#d52b1e', '#ffcc00']]]],
  ['XTR', 'Transnistria', [['h', ['#d52b1e', '#00a651', '#d52b1e'], [3, 2, 3]], ['luna', '#ffd700', 0.1, 0.17, 0.07, '#d52b1e', -0.8, 0.35], ['stella', '#ffd700', 0.1, 0.06, 0.035]]],
  ['XSL', 'Somaliland', [['h', ['#009a44', W, '#d52b1e']], ['rect', W, 0.3, 0.13, 0.4, 0.05], ['stella', K, 0.5, 0.5, 0.13]]],
  // Squadre dei tornei di calcio per nazioni non riconosciute (CONIFA), 2026-12-20
  ['XN-PAD', 'Padania', [['h', [W]], ['anello', '#009246', 0.5, 0.5, 0.3, 0.05], ['stella', '#009246', 0.5, 0.5, 0.24, 6, 0.3], ['disc', W, 0.5, 0.5, 0.04]]],
  ['XN-SAP', 'Sápmi', [['v', ['#d61010', '#007d3c', '#ffce00', '#0035ad'], [7, 1, 1, 9]], ['arco', '#0035ad', 0.42, 0.5, 0.25, 0.06, Math.PI / 2, Math.PI * 1.5], ['arco', '#d61010', 0.42, 0.5, 0.25, 0.06, -Math.PI / 2, Math.PI / 2]]],
  ['XN-SZE', 'Terra dei Siculi', [['h', ['#0055a4']], ['rect', '#f2c230', 0, 0.45, 1, 0.1], ['stella', '#f2c230', 0.15, 0.2, 0.11, 8], ['luna', '#d9d9d9', 0.15, 0.78, 0.1, '#0055a4', -0.6, 0.35]]],
  ['XN-KAR', 'Kárpátalja', [['h', ['#0057b8', '#ffd700']], ['scudo', W, 0.5, 0.5, 0.25], ['sagoma', '#d21034', 'orso', 0.5, 0.5, 0.15]]],
  ['XN-RAE', 'Raetia', [['h', ['#0055a4', W, '#00843d']]]],
  ['XN-DSI', 'Due Sicilie', [['h', [W]], ['scudo', '#f2c230', 0.5, 0.5, 0.28], ['scudo', '#0055a4', 0.5, 0.5, 0.2], ['sagoma', '#f2c230', 'giglio', 0.5, 0.5, 0.1]]],
  ['XN-NIZ', 'Contea di Nizza', [['h', [W]], ['sagoma', '#d21034', 'aquila', 0.5, 0.45, 0.3], ['poly', '#d21034', [[0.3, 0.9], [0.4, 0.75], [0.5, 0.82], [0.6, 0.75], [0.7, 0.9]]]]],
  ['XN-YOR', 'Yorkshire', [['h', ['#0072c6']], ['cerchioDischi', W, 0.5, 0.5, 0.12, 5, 0.1], ['disc', W, 0.5, 0.5, 0.12], ['disc', '#f2c230', 0.5, 0.5, 0.05]]],
  ['XN-FRA', 'Franconia', [['h', ['#d21034', W]], ['poly', W, [[0, 0.5], [0.166, 0.28], [0.333, 0.5], [0.5, 0.28], [0.666, 0.5], [0.833, 0.28], [1, 0.5]]]]],
  ['XN-HEL', 'Helgoland', [['h', ['#00843d', '#d21034', W]]]],
  ['XN-ELB', 'Isola d\'Elba', [['h', [W]], ['banda', '#d21034', 0, 0, 1, 1, 0.3], ['stelle', '#f2c230', [[0.3, 0.3], [0.5, 0.5], [0.7, 0.7]], 0.06, 6]]],
  ['XN-ROM', 'Popolo rom', [['h', ['#0055a4', '#00843d']], ['ruota', '#d21034', 0.5, 0.5, 0.25]]],
  ['XN-KUR', 'Kurdistan', [['h', ['#ed2024', W, '#278e43']], ['sole', '#febd11', 0.5, 0.5, 0.22, 21]]],
  ['XN-TIB', 'Tibet', [['h', ['#d21034']], ['raggiera', '#0b4ea2', 0.5, 0.62, 12, 0.13], ['poly', W, [[0.12, 1], [0.5, 0.55], [0.88, 1]]], ['sole', '#f2c230', 0.5, 0.52, 0.13, 12], ['rect', '#f2c230', 0.96, 0, 0.04, 1], ['rect', '#f2c230', 0, 0.95, 1, 0.05]]],
  ['XN-TUR', 'Turkestan Orientale', [['h', ['#75aadb']], ['luna', W, 0.3, 0.5, 0.25, '#75aadb', 0, 0.25], ['stella', W, 0.42, 0.5, 0.12]]],
  ['XN-KAS', 'Kashmir', [['h', ['#007a3d']], ['rect', '#ff9933', 0, 0, 0.25, 1], ['rect', W, 0.25, 0.5, 0.75, 0.08], ['rect', W, 0.25, 0.66, 0.75, 0.08], ['rect', W, 0.25, 0.82, 0.75, 0.08], ['luna', W, 0.55, 0.25, 0.12, '#007a3d', 0, 0.3], ['stella', W, 0.63, 0.25, 0.05]]],
  ['XN-KHA', 'Khalistan', [['h', ['#fcb000']], ['anello', '#0b3d91', 0.5, 0.5, 0.18, 0.05], ['rect', '#0b3d91', 0.485, 0.15, 0.03, 0.7], ['arco', '#0b3d91', 0.5, 0.55, 0.28, 0.04, Math.PI * 0.15, Math.PI * 0.85]]],
  ['XN-TAM', 'Tamil Eelam', [['h', ['#d21034']], ['disc', '#f2c230', 0.5, 0.5, 0.33], ['disc', '#d21034', 0.5, 0.5, 0.29], ['ellisse', '#f2c230', 0.5, 0.52, 0.17, 0.2], ['disc', K, 0.44, 0.45, 0.03], ['disc', K, 0.56, 0.45, 0.03]]],
  ['XN-COR', 'Coreani uniti in Giappone', [['h', [W]], ['poly', '#4a8fd8', [[0.45, 0.1], [0.6, 0.18], [0.58, 0.35], [0.62, 0.5], [0.58, 0.7], [0.5, 0.9], [0.42, 0.85], [0.44, 0.6], [0.38, 0.45], [0.42, 0.28], [0.36, 0.2]]]]],
  ['XN-KAB', 'Cabilia', [['h', ['#0072c6', '#3a9b35', '#fcd116']], ['linea', '#d21034', 0.05, [[0.5, 0.2], [0.5, 0.8]]], ['linea', '#d21034', 0.05, [[0.42, 0.22], [0.44, 0.35], [0.5, 0.4], [0.56, 0.35], [0.58, 0.22]]], ['linea', '#d21034', 0.05, [[0.42, 0.78], [0.44, 0.65], [0.5, 0.6], [0.56, 0.65], [0.58, 0.78]]]]],
  ['XN-BIA', 'Biafra', [['h', ['#ce1126', K, '#009e49']], ['sole', '#f2c230', 0.5, 0.64, 0.17, 11], ['rect', '#ce1126', 0, 0, 1, 0.333], ['rect', '#009e49', 0, 0.667, 1, 0.333]]],
  ['XN-CHA', 'Isole Chagos', [['h', [W]], ['onde', '#0055a4', 0.15, 7, 0.03, 0.06, 0.12], ['palma', '#00843d', 0.5, 0.5, 0.28]]],
  ['XN-KAT', 'Katanga', [['h', ['#00843d']], ['poly', '#d21034', [[0, 0], [1, 0], [0, 1]]], ['banda', W, 0, 1, 1, 0, 0.35], ['crocetta', '#d21034', 0.38, 0.62, 0.1], ['crocetta', '#d21034', 0.5, 0.5, 0.1], ['crocetta', '#d21034', 0.62, 0.38, 0.1]]],
  ['XN-ZAN', 'Zanzibar', [['h', ['#0099cc', K, '#1eb53a']], ['rect', '#1eb53a', 0, 0, 0.25, 0.333], ['poly', '#00a3dd', [[0.25, 0], [0.25, 0.333], [0, 0.333]]], ['linea', '#fcd116', 0.06, [[0, 0.333], [0.25, 0]]], ['linea', K, 0.035, [[0, 0.333], [0.25, 0]]]]],
  ['XN-CAS', 'Cascadia', [['h', ['#0081c8', W, '#00a650']], ['albero', '#4a3a2a', 0.5, 0.48, 0.4]]],
  ['XN-QUE', 'Québec', [['h', ['#003da5']], ['croce', W, 0.5, 0.17], ['sagoma', W, 'giglio', 0.23, 0.25, 0.13], ['sagoma', W, 'giglio', 0.77, 0.25, 0.13], ['sagoma', W, 'giglio', 0.23, 0.75, 0.13], ['sagoma', W, 'giglio', 0.77, 0.75, 0.13]]],
  ['XN-PAP', 'Papua Occidentale', [['strisce', '#2f61a8', W, 13], ['rect', '#d21034', 0, 0, 0.25, 1], ['stella', W, 0.125, 0.5, 0.12]]],
  ['XN-RAP', 'Rapa Nui', [['h', [W]], ['arco', '#d21034', 0.5, 0.25, 0.3, 0.1, Math.PI * 0.15, Math.PI * 0.85], ['disc', '#d21034', 0.2, 0.42, 0.06], ['disc', '#d21034', 0.8, 0.42, 0.06]]],
  ['XN-AYM', 'Aymara', wiphala()],
  // Popoli e regioni storiche con identità e bandiera propria (2026-12-20)
  ['XN-FRI', 'Friuli', [['h', ['#2b67b4']], ['sagoma', '#f2c230', 'aquila', 0.5, 0.5, 0.34]]],
  ['XN-LAD', 'Ladinia', [['h', ['#0055a4', W, '#00843d']]]],
  ['XN-STI', 'Sudtirolo', [['h', [W, '#d21034']], ['scudo', W, 0.5, 0.5, 0.2], ['sagoma', '#d21034', 'aquila', 0.5, 0.48, 0.15]]],
  ['XN-VEN', 'Repubblica di Venezia', [['h', ['#a3122a']], ['sagoma', '#f2c230', 'leone', 0.5, 0.5, 0.33, true]]],
  ['XN-GEN', 'Repubblica di Genova', [['h', [W]], ['croce', '#d21034', 0.5, 0.2]]],
  ['XN-DAL', 'Dalmazia', [['h', ['#0055a4']], ['sagoma', '#f2c230', 'leone', 0.3, 0.33, 0.14, true], ['sagoma', '#f2c230', 'leone', 0.7, 0.33, 0.14, true], ['sagoma', '#f2c230', 'leone', 0.5, 0.7, 0.14, true]]],
  ['XN-LUS', 'Lusazia', [['h', ['#0055a4', '#d21034', W]]]],
  ['XN-KSZ', 'Casciubia', [['h', ['#fcd116', K]]]],
  ['XN-SLA', 'Alta Slesia', [['h', ['#fcd116', '#0055a4']]]],
  ['XN-MOR', 'Moravia', [['h', ['#fcd116', '#d21034']]]],
  ['XN-BOE', 'Boemia', [['h', [W, '#d21034']], ['sagoma', W, 'leone', 0.2, 0.72, 0.1, true]]],
  ['XN-TRS', 'Transilvania', [['h', ['#0055a4', '#d21034', '#fcd116']]]],
  ['XN-GAG', 'Gagauzia', [['h', ['#0055a4', W, '#d21034'], [3, 1, 1]], ['stelle', '#fcd116', [[0.3, 0.3], [0.45, 0.3], [0.6, 0.3]], 0.08]]],
  ['XN-CRI', 'Tatari di Crimea', [['h', ['#00a3dd']], ['linea', '#f2c230', 0.04, [[0.13, 0.12], [0.13, 0.3]]], ['linea', '#f2c230', 0.04, [[0.07, 0.12], [0.07, 0.22], [0.19, 0.22], [0.19, 0.12]]], ['linea', '#f2c230', 0.04, [[0.09, 0.3], [0.17, 0.3]]]]],
  ['XN-CIR', 'Circassia', [['h', ['#00843d']], ['cerchioStelle', '#f2c230', 0.5, 0.55, 0.32, 12, 0.04], ['banda', '#f2c230', 0.4, 0.4, 0.6, 0.7, 0.03], ['banda', '#f2c230', 0.6, 0.4, 0.4, 0.7, 0.03], ['rect', '#f2c230', 0.49, 0.38, 0.02, 0.34]]],
  ['XN-TAT', 'Tatarstan', [['h', ['#00843d', W, '#d21034'], [10, 1, 10]]]],
  ['XN-BAS', 'Baschiria', [['h', ['#0055a4', W, '#00843d']], ['stella', '#f2c230', 0.5, 0.5, 0.13, 7, 0.5]]],
  ['XN-KRL', 'Carelia', [['h', ['#d21034', '#0055a4', '#00843d']]]],
  ['XN-ASR', 'Assiria', [['h', [W]], ['banda', '#0055a4', 0.5, 0.5, 1, 0, 0.06], ['banda', '#d21034', 0.5, 0.5, 1, 1, 0.06], ['banda', '#0055a4', 0.5, 0.5, 0, 1, 0.06], ['banda', '#d21034', 0.5, 0.5, 0, 0, 0.06], ['disc', '#f2c230', 0.5, 0.5, 0.2], ['stella', '#0055a4', 0.5, 0.5, 0.17, 4, 0.35, 0]]],
  ['XN-ACA', 'Acadia', [['v', ['#002654', W, '#ce1126']], ['stella', '#f2c230', 0.167, 0.25, 0.11]]],
  ['XN-PRI', 'Porto Rico', [['strisce', '#ed0000', W, 5], ['tri', '#0050f0', 0.45], ['stella', W, 0.15, 0.5, 0.13]]],
];

// ---------------------------------------------------------------------------
// API
// ---------------------------------------------------------------------------
const OPS = new Map([...B, ...B_NR].map(([c, , ops]) => [c, ops]));

// ---------------------------------------------------------------------------
// Set aggiuntivi: regioni italiane, regioni europee, stati USA (bandiere stilizzate).
// ---------------------------------------------------------------------------
const ORO = '#f2c230', BLU_USA = '#002868', ROSSO_USA = '#bf0a30';

const B_IT = [
  ['IT-ABR', 'Abruzzo', [['h', [W]], ['scudo', '#1a4f9c', 0.5, 0.5, 0.3], ['scudo', '#2e8b3d', 0.5, 0.5, 0.22], ['scudo', W, 0.5, 0.5, 0.13]]],
  ['IT-BAS', 'Basilicata', [['h', [W]], ['scudo', '#1f5fa8', 0.5, 0.5, 0.32], ['scudo', W, 0.5, 0.5, 0.27], ['onde', '#1f5fa8', 0.33, 4, 0.025, 0.04, 0.11]]],
  ['IT-CAL', 'Calabria', [['h', ['#1d3f8f']], ['scudo', W, 0.5, 0.5, 0.3], ['albero', '#2e7d32', 0.43, 0.45, 0.11], ['crocetta', '#1d3f8f', 0.57, 0.42, 0.14], ['rect', ORO, 0.4, 0.62, 0.2, 0.05]]],
  ['IT-CAM', 'Campania', [['h', [W]], ['scudo', '#c9a227', 0.5, 0.5, 0.31], ['scudo', W, 0.5, 0.5, 0.27], ['linea', '#d21034', 0.09, [[0.42, 0.28], [0.58, 0.68]]], ['sagoma', K, 'pegaso', 0.5, 0.55, 0.08]]],
  ['IT-EMR', 'Emilia-Romagna', [['h', [W]], ['arco', '#2e8b3d', 0.5, 0.5, 0.26, 0.07, Math.PI * 0.7, Math.PI * 2.3], ['arco', '#d21034', 0.5, 0.5, 0.16, 0.06, Math.PI * 1.2, Math.PI * 2.8], ['disc', '#2e8b3d', 0.5, 0.5, 0.05]]],
  ['IT-FVG', 'Friuli-Venezia Giulia', [['h', ['#2b67b4']], ['sagoma', ORO, 'aquila', 0.5, 0.5, 0.34]]],
  ['IT-LAZ', 'Lazio', [['h', ['#1d3f8f']], ['scudo', W, 0.5, 0.5, 0.3], ['scudo', '#d21034', 0.43, 0.4, 0.08], ['scudo', '#2e8b3d', 0.57, 0.4, 0.08], ['scudo', ORO, 0.43, 0.6, 0.08], ['scudo', '#1d3f8f', 0.57, 0.6, 0.08]]],
  ['IT-LIG', 'Liguria', [['h', [W]], ['scudo', '#1f5fa8', 0.5, 0.5, 0.3], ['nave', ORO, 0.5, 0.52, 0.2], ['crocetta', '#d21034', 0.53, 0.4, 0.12]]],
  ['IT-LOM', 'Lombardia', [['h', [W]], ['cerchioDischi', '#009246', 0.5, 0.5, 0.25, 9, 0.045], ['anello', '#009246', 0.5, 0.5, 0.17, 0.04], ['disc', '#009246', 0.5, 0.5, 0.05]]],
  ['IT-MAR', 'Marche', [['h', [W]], ['disc', '#2e8b3d', 0.5, 0.5, 0.3], ['disc', W, 0.5, 0.5, 0.25], ['sagoma', '#2e8b3d', 'uccello', 0.5, 0.52, 0.2], ['disc', '#d21034', 0.6, 0.4, 0.03]]],
  ['IT-MOL', 'Molise', [['h', ['#a3122a']], ['scudo', '#d21034', 0.5, 0.5, 0.3], ['linea', W, 0.09, [[0.41, 0.27], [0.59, 0.7]]], ['stella', W, 0.6, 0.35, 0.07, 8]]],
  ['IT-PIE', 'Piemonte', [['h', ['#d21034']], ['croce', W, 0.5, 0.2], ['rect', '#1f5fa8', 0.12, 0.04, 0.76, 0.08], ['rect', '#1f5fa8', 0.25, 0.1, 0.06, 0.1], ['rect', '#1f5fa8', 0.47, 0.1, 0.06, 0.1], ['rect', '#1f5fa8', 0.69, 0.1, 0.06, 0.1]]],
  ['IT-PUG', 'Puglia', [['v', ['#009246', W, W, W, W, W, '#d21034']], ['scudo', '#1f5fa8', 0.5, 0.5, 0.3], ['rect', W, 0.44, 0.3, 0.12, 0.25], ['albero', '#2e8b3d', 0.5, 0.65, 0.09]]],
  ['IT-SAR', 'Sardegna', [['h', [W]], ['croce', '#d21034', 0.5, 0.17], ['moro', 0.24, 0.23, 0.14], ['moro', 0.76, 0.23, 0.14], ['moro', 0.24, 0.77, 0.14], ['moro', 0.76, 0.77, 0.14]]],
  ['IT-SIC', 'Sicilia', [['h', ['#fcd116']], ['poly', '#d21034', [[0, 0], [1, 0], [0, 1]]], ['trinacria', 0.5, 0.5, 0.33]]],
  ['IT-TOS', 'Toscana', [['h', [W]], ['sagoma', '#d21034', 'pegaso', 0.5, 0.5, 0.33]]],
  ['IT-TAA', 'Trentino-Alto Adige', [['h', [W]], ['scudo', K, 0.38, 0.5, 0.22], ['scudo', '#d21034', 0.62, 0.5, 0.22], ['sagoma', ORO, 'aquila', 0.38, 0.47, 0.12], ['sagoma', ORO, 'aquila', 0.62, 0.47, 0.12]]],
  ['IT-UMB', 'Umbria', [['h', ['#1f5fa8']], ['scudo', W, 0.5, 0.5, 0.3], ['rect', '#d21034', 0.39, 0.33, 0.05, 0.35], ['rect', '#d21034', 0.475, 0.28, 0.05, 0.4], ['rect', '#d21034', 0.56, 0.33, 0.05, 0.35]]],
  ['IT-VDA', "Valle d'Aosta", [['v', [K, '#d21034']]]],
  ['IT-VEN', 'Veneto', [['h', ['#a3122a']], ['sagoma', ORO, 'leone', 0.5, 0.42, 0.28, true], ['rect', '#1f5fa8', 0.12, 0.82, 0.1, 0.12], ['rect', ORO, 0.23, 0.82, 0.1, 0.12], ['rect', '#2e8b3d', 0.34, 0.82, 0.1, 0.12], ['rect', W, 0.45, 0.82, 0.1, 0.12], ['rect', '#d21034', 0.56, 0.82, 0.1, 0.12], ['rect', ORO, 0.67, 0.82, 0.1, 0.12], ['rect', '#1f5fa8', 0.78, 0.82, 0.1, 0.12]]],
];

const B_EU = [
  ['ES-AN', 'Andalusia', [['h', ['#007a3d', W, '#007a3d']]]],
  ['PT-20', 'Azzorre', [['v', ['#1f4fa0', W], [2, 3]], ['sagoma', '#a0825a', 'aquila', 0.45, 0.45, 0.2], ['arco', ORO, 0.45, 0.45, 0.3, 0.04, Math.PI * 1.15, Math.PI * 1.85]]],
  ['DE-BY', 'Baviera', [['losanghe', '#0098d4', W, 7]]],
  ['ES-PV', 'Paesi Baschi', [['h', ['#d52b1e']], ['x', '#009b48', 0.13], ['croce', W, 0.5, 0.1]]],
  ['FR-BRE', 'Bretagna', [['strisce', K, W, 9], ['rect', W, 0, 0, 0.44, 0.555], ['stelle', K, [[0.08, 0.12], [0.22, 0.12], [0.36, 0.12], [0.15, 0.28], [0.29, 0.28], [0.08, 0.44], [0.22, 0.44], [0.36, 0.44]], 0.05, 3]]],
  ['ES-CN', 'Canarie', [['v', [W, '#0768a9', '#ffcc00']]]],
  ['ES-CT', 'Catalogna', [['strisce', '#fcdd09', '#da121a', 9]]],
  ['FR-COR', 'Corsica', [['h', [W]], ['moro', 0.5, 0.5, 0.32]]],
  ['FO', 'Isole Fær Øer', [['h', [W]], ['croce', '#003897', 0.36, 0.29], ['croce', '#ef303e', 0.36, 0.14]]],
  ['BE-VLG', 'Fiandre', [['h', ['#fde02a']], ['sagoma', K, 'leone', 0.5, 0.5, 0.36]]],
  ['NL-FR', 'Frisia', [['h', [W]], ['banda', '#0062b8', 0, 0.05, 1, 0.45, 0.09], ['banda', '#0062b8', 0, 0.3, 1, 0.7, 0.09], ['banda', '#0062b8', 0, 0.55, 1, 0.95, 0.09], ['stelle', '#e02020', [[0.2, 0.25], [0.5, 0.35], [0.8, 0.45], [0.2, 0.5], [0.5, 0.6], [0.8, 0.7], [0.5, 0.85]], 0.04, 3]]],
  ['ES-GA', 'Galizia', [['h', [W]], ['banda', '#0099cc', 0, 0, 1, 1, 0.25]]],
  ['GB-WLS', 'Galles', [['h', [W, '#00b140']], ['sagoma', '#d30731', 'drago', 0.5, 0.5, 0.4]]],
  ['GB-ENG', 'Inghilterra', [['h', [W]], ['croce', '#ce1124', 0.5, 0.2]]],
  ['PT-30', 'Madeira', [['v', ['#1f4fa0', '#ffcc00', '#1f4fa0']], ['crocetta', W, 0.5, 0.5, 0.42], ['crocetta', '#d21034', 0.5, 0.5, 0.34]]],
  ['FR-NOR', 'Normandia', [['h', ['#d21034']], ['sagoma', ORO, 'leone', 0.5, 0.3, 0.2, true], ['sagoma', ORO, 'leone', 0.5, 0.72, 0.2, true]]],
  ['GB-SCT', 'Scozia', [['h', ['#005eb8']], ['x', W, 0.2]]],
  ['AT-7', 'Tirolo', [['h', [W, '#ed2939']]]],
  ['BE-WAL', 'Vallonia', [['h', ['#fde02a']], ['sagoma', '#d21034', 'gallo', 0.5, 0.5, 0.36]]],
  ['AX', 'Åland', [['h', ['#0064ae']], ['croce', '#ffd300', 0.36, 0.29], ['croce', '#da0e15', 0.36, 0.14]]],
  // ampliamento (2026-12-20)
  ['ES-VC', 'Comunità Valenciana', [['strisce', '#fcdd09', '#da121a', 9], ['rect', '#0057b8', 0, 0, 0.22, 1], ['sagoma', ORO, 'corona', 0.11, 0.14, 0.08]]],
  ['ES-AR', 'Aragona', [['strisce', '#fcdd09', '#da121a', 9], ['scudo', '#da121a', 0.28, 0.5, 0.25], ['crocetta', W, 0.28, 0.45, 0.2]]],
  ['ES-IB', 'Isole Baleari', [['strisce', '#fcdd09', '#da121a', 9], ['rect', '#6f2c91', 0, 0, 0.42, 0.555], ['sagoma', W, 'castello', 0.21, 0.28, 0.17]]],
  ['ES-NC', 'Navarra', [['h', ['#d52b1e']], ['scudo', ORO, 0.5, 0.5, 0.28], ['scudo', '#d52b1e', 0.5, 0.5, 0.23], ['crocetta', ORO, 0.5, 0.48, 0.3]]],
  ['ES-AS', 'Asturie', [['h', ['#0066b3']], ['rect', ORO, 0.47, 0.18, 0.06, 0.64], ['rect', ORO, 0.38, 0.32, 0.24, 0.06]]],
  ['ES-CL', 'Castiglia e León', [['h', ['#c8102e']], ['rect', W, 0.5, 0, 0.5, 0.5], ['rect', W, 0, 0.5, 0.5, 0.5], ['rect', '#c8102e', 0.5, 0.5, 0.5, 0.5], ['sagoma', ORO, 'castello', 0.25, 0.25, 0.17], ['sagoma', ORO, 'castello', 0.75, 0.75, 0.17], ['sagoma', '#6f2c91', 'leone', 0.75, 0.25, 0.18, true], ['sagoma', '#6f2c91', 'leone', 0.25, 0.75, 0.18, true]]],
  ['ES-CM', 'Castiglia-La Mancia', [['v', ['#c60b1e', W]], ['sagoma', ORO, 'castello', 0.25, 0.5, 0.25]]],
  ['ES-MD', 'Comunità di Madrid', [['h', ['#c8102e']], ['stelle', W, [[0.3, 0.38], [0.43, 0.38], [0.57, 0.38], [0.7, 0.38], [0.37, 0.62], [0.5, 0.62], [0.63, 0.62]], 0.07]]],
  ['ES-MC', 'Regione di Murcia', [['h', ['#9b1b30']], ['sagoma', ORO, 'castello', 0.12, 0.13, 0.07], ['sagoma', ORO, 'castello', 0.24, 0.13, 0.07], ['sagoma', ORO, 'castello', 0.12, 0.33, 0.07], ['sagoma', ORO, 'castello', 0.24, 0.33, 0.07], ['cerchioDischi', ORO, 0.8, 0.72, 0.15, 7, 0.035]]],
  ['ES-CB', 'Cantabria', [['h', [W, '#d52b1e']]]],
  ['ES-EX', 'Estremadura', [['h', ['#00843d', W, K]]]],
  ['ES-RI', 'La Rioja', [['h', ['#d52b1e', W, '#00843d', '#fcdd09']], ['scudo', W, 0.5, 0.5, 0.2], ['sagoma', '#d52b1e', 'castello', 0.5, 0.5, 0.1]]],
  ['GB-CORN', 'Cornovaglia', [['h', [K]], ['croce', W, 0.5, 0.2]]],
  ['IM', 'Isola di Man', [['h', ['#cf142b']], ['trinacria', 0.5, 0.5, 0.35]]],
  ['JE', 'Jersey', [['h', [W]], ['x', '#df112d', 0.16], ['scudo', '#df112d', 0.5, 0.3, 0.13], ['sagoma', ORO, 'corona', 0.5, 0.12, 0.05]]],
  ['GG', 'Guernsey', [['h', [W]], ['croce', '#e8112d', 0.5, 0.25], ['crocetta', ORO, 0.5, 0.5, 0.2]]],
  ['GB-ZET', 'Shetland', [['h', ['#0081c8']], ['croce', W, 0.36, 0.2]]],
  ['GB-ORK', 'Orcadi', [['h', ['#d21034']], ['croce', '#0055a4', 0.36, 0.25], ['croce', ORO, 0.36, 0.12]]],
  ['FR-ALS', 'Alsazia', [['h', ['#e2001a', W]]]],
  ['FR-SAV', 'Savoia', [['h', ['#d21034']], ['croce', W, 0.5, 0.22]]],
  ['FR-OCC', 'Occitania', [['h', ['#d21034']], ['crocetta', ORO, 0.5, 0.5, 0.6], ['cerchioDischi', ORO, 0.5, 0.5, 0.34, 4, 0.06]]],
  ['FR-LOR', 'Lorena', [['h', ['#fcd116']], ['banda', '#d21034', 0, 0, 1, 1, 0.22], ['stelle', W, [[0.33, 0.33], [0.5, 0.5], [0.67, 0.67]], 0.05, 4]]],
  ['FR-AQU', 'Aquitania', [['h', ['#d21034']], ['sagoma', ORO, 'leone', 0.5, 0.5, 0.33, true]]],
  ['DE-BE', 'Berlino', [['h', ['#e2001a', W, '#e2001a'], [1, 3, 1]], ['sagoma', K, 'orso', 0.45, 0.5, 0.2]]],
  ['DE-HH', 'Amburgo', [['h', ['#e2001a']], ['sagoma', W, 'castello', 0.5, 0.5, 0.33]]],
  ['DE-HB', 'Brema', [['strisce', '#e2001a', W, 8], ['scacchi', '#e2001a', W, 0.05, 0.5, 1.0, 8]]],
  ['DE-SN', 'Sassonia', [['h', [W, '#009b3a']]]],
  ['DE-BW', 'Baden-Württemberg', [['h', [K, '#fcd116']]]],
  ['DE-NW', 'Renania Settentrionale-Vestfalia', [['h', ['#009b3a', W, '#e2001a']]]],
  ['DE-HE', 'Assia', [['h', ['#e2001a', W]]]],
  ['DE-SH', 'Schleswig-Holstein', [['h', ['#003c8f', W, '#e2001a']]]],
  ['DE-NI', 'Bassa Sassonia', [['h', [K, '#dd0000', '#ffce00']], ['scudo', '#dd0000', 0.5, 0.5, 0.25], ['sagoma', W, 'pegaso', 0.5, 0.5, 0.15]]],
  ['AT-9', 'Vienna', [['h', ['#e2001a', W]]]],
  ['AT-2', 'Carinzia', [['h', ['#fcd116', '#e2001a', W]]]],
  ['AT-6', 'Stiria', [['h', [W, '#009b3a']]]],
  ['AT-5', 'Salisburgo', [['h', ['#e2001a', W]]]],
  ['CH-TI', 'Canton Ticino', [['h', ['#d52b1e', '#0057b8']]]],
  ['CH-BE', 'Canton Berna', [['h', ['#d52b1e']], ['banda', ORO, 0, 0, 1, 1, 0.3], ['sagoma', K, 'orso', 0.5, 0.5, 0.25]]],
  ['CH-GE', 'Canton Ginevra', [['v', [ORO, '#d52b1e']], ['sagoma', K, 'aquila', 0.25, 0.5, 0.25], ['ancora', ORO, 0.75, 0.5, 0.25]]],
  ['CH-VS', 'Canton Vallese', [['v', [W, '#d52b1e']], ['stelle', '#d52b1e', [[0.15, 0.15], [0.35, 0.15], [0.15, 0.32], [0.35, 0.32], [0.15, 0.5], [0.35, 0.5], [0.15, 0.68], [0.35, 0.68], [0.15, 0.85], [0.35, 0.85]], 0.05], ['stelle', W, [[0.65, 0.3], [0.85, 0.3], [0.75, 0.6]], 0.06]]],
  ['CH-ZH', 'Canton Zurigo', [['h', [W]], ['poly', '#0065bd', [[1, 0], [1, 1], [0, 1]]]]],
  ['BE-BRU', 'Bruxelles', [['h', ['#0055a4']], ['stella', '#fcd116', 0.5, 0.45, 0.25, 3, 0.35], ['rect', '#fcd116', 0.47, 0.5, 0.06, 0.3]]],
  ['GL', 'Groenlandia', [['h', [W, '#d00c33']], ['disc', '#d00c33', 0.37, 0.5, 0.3], ['arco', W, 0.37, 0.5, 0.15, 0.3, 0, Math.PI]]],
  ['SE-M', 'Scania', [['h', ['#d21034']], ['croce', ORO, 0.36, 0.2]]],
  ['IE-M', 'Munster', [['h', ['#0055a4']], ['sagoma', ORO, 'corona', 0.5, 0.25, 0.1], ['sagoma', ORO, 'corona', 0.35, 0.65, 0.1], ['sagoma', ORO, 'corona', 0.65, 0.65, 0.1]]],
  ['IE-L', 'Leinster', [['h', ['#009a49']], ['sagoma', ORO, 'arpa', 0.5, 0.5, 0.33]]],
  ['IE-U', 'Ulster', [['h', [ORO]], ['croce', '#d21034', 0.5, 0.18], ['scudo', W, 0.5, 0.5, 0.18], ['ellisse', '#d21034', 0.5, 0.5, 0.06, 0.1]]],
  // completamento regioni di primo livello (2026-12-20)
  ['CH-LU', 'Canton Lucerna', [['v', ['#248bcc', W]]]],
  ['CH-UR', 'Canton Uri', [['h', ['#ffd700']], ['sagoma', K, 'bisonte', 0.5, 0.5, 0.3], ['anello', '#d21034', 0.8, 0.5, 0.05, 0.02]]],
  ['CH-SZ', 'Canton Svitto', [['h', ['#d21034']], ['crocetta', W, 0.2, 0.22, 0.2]]],
  ['CH-OW', 'Canton Obvaldo', [['h', ['#d21034', W]], ['chiave', W, 0.5, 0.25, 0.18], ['chiave', '#d21034', 0.5, 0.72, 0.18]]],
  ['CH-NW', 'Canton Nidvaldo', [['h', ['#d21034']], ['chiave', W, 0.44, 0.5, 0.3], ['chiave', W, 0.58, 0.5, 0.3]]],
  ['CH-GL', 'Canton Glarona', [['h', ['#d21034']], ['ellisse', K, 0.5, 0.58, 0.12, 0.26], ['disc', '#f1c27d', 0.5, 0.25, 0.07], ['rect', '#c8a400', 0.6, 0.25, 0.02, 0.6]]],
  ['CH-ZG', 'Canton Zugo', [['h', [W, '#0065bd', W]]]],
  ['CH-FR', 'Canton Friburgo', [['h', [K, W]]]],
  ['CH-SO', 'Canton Soletta', [['h', ['#d21034', W]]]],
  ['CH-BS', 'Canton Basilea Città', [['h', [W]], ['pastorale', K, 0.47, 0.5, 0.35]]],
  ['CH-BL', 'Canton Basilea Campagna', [['h', [W]], ['pastorale', '#d21034', 0.47, 0.5, 0.35]]],
  ['CH-SH', 'Canton Sciaffusa', [['h', ['#ffd700']], ['sagoma', K, 'bisonte', 0.5, 0.5, 0.35]]],
  ['CH-AR', 'Canton Appenzello Esterno', [['h', [W]], ['sagoma', K, 'orso', 0.5, 0.55, 0.33], ['testo', K, 'V R', 0.5, 0.15, 0.14]]],
  ['CH-AI', 'Canton Appenzello Interno', [['h', [W]], ['sagoma', K, 'orso', 0.5, 0.5, 0.33]]],
  ['CH-SG', 'Canton San Gallo', [['h', ['#00843d']], ['rect', W, 0.47, 0.18, 0.06, 0.64], ['poly', W, [[0.53, 0.18], [0.68, 0.26], [0.53, 0.36]]]]],
  ['CH-GR', 'Canton Grigioni', [['v', ['#9a9a9a', '#fcd116', '#0055a4']], ['rect', W, 0, 0, 0.333, 0.5], ['sagoma', K, 'bisonte', 0.5, 0.5, 0.13], ['crocetta', '#fcd116', 0.833, 0.5, 0.25]]],
  ['CH-AG', 'Canton Argovia', [['v', [K, '#5ebfee']], ['linea', W, 0.04, [[0, 0.4], [0.1, 0.34], [0.2, 0.4], [0.3, 0.34], [0.4, 0.4], [0.5, 0.34]]], ['linea', W, 0.04, [[0, 0.62], [0.1, 0.56], [0.2, 0.62], [0.3, 0.56], [0.4, 0.62], [0.5, 0.56]]], ['stelle', W, [[0.75, 0.25], [0.65, 0.65], [0.85, 0.65]], 0.08]]],
  ['CH-TG', 'Canton Turgovia', [['h', ['#00843d']], ['poly', W, [[0, 0], [1, 0], [0, 1]]], ['sagoma', '#fcd116', 'leone', 0.28, 0.3, 0.17, true], ['sagoma', '#fcd116', 'leone', 0.72, 0.7, 0.17, true]]],
  ['CH-VD', 'Canton Vaud', [['h', [W, '#00843d']], ['testo', '#c8a400', 'LIBERTÉ ET PATRIE', 0.5, 0.25, 0.09]]],
  ['CH-NE', 'Canton Neuchâtel', [['v', ['#00843d', W, '#d21034']], ['crocetta', W, 0.83, 0.2, 0.18]]],
  ['CH-JU', 'Canton Giura', [['h', [W]], ...[0, 2, 4, 6].map((i) => ['rect', '#d21034', 0.5, i / 7, 0.5, 1 / 7]), ['pastorale', '#d21034', 0.23, 0.5, 0.33]]],
  ['DE-BB', 'Brandeburgo', [['h', ['#e2001a', W]], ['scudo', W, 0.5, 0.5, 0.25], ['sagoma', '#e2001a', 'aquila', 0.5, 0.48, 0.18]]],
  ['DE-MV', 'Meclemburgo-Pomerania Anteriore', [['h', ['#003c8f', W, '#fcd116', W, '#e2001a'], [4, 1, 2, 1, 4]]]],
  ['DE-RP', 'Renania-Palatinato', [['h', [K, '#dd0000', '#ffce00']], ['scudo', W, 0.28, 0.38, 0.17], ['crocetta', '#dd0000', 0.28, 0.33, 0.14]]],
  ['DE-SL', 'Saarland', [['h', [K, '#dd0000', '#ffce00']], ['scudo', '#0055a4', 0.5, 0.5, 0.22], ['crocetta', W, 0.5, 0.45, 0.12]]],
  ['DE-ST', 'Sassonia-Anhalt', [['h', ['#fcd116', K]], ['scudo', W, 0.5, 0.5, 0.22], ['rect', '#00843d', 0.38, 0.47, 0.24, 0.06]]],
  ['DE-TH', 'Turingia', [['h', [W, '#e2001a']]]],
  ['AT-1', 'Burgenland', [['h', ['#e2001a', '#fcd116']]]],
  ['AT-3', 'Bassa Austria', [['h', ['#0055a4', '#fcd116']]]],
  ['AT-4', 'Alta Austria', [['h', [W, '#e2001a']]]],
  ['AT-8', 'Vorarlberg', [['h', ['#e2001a', W]]]],
  ['ES-CE', 'Ceuta', [...gironato(K, W, 8), ['scudo', '#0055a4', 0.5, 0.5, 0.18]]],
  ['ES-ML', 'Melilla', [['h', ['#4fa6e0']], ['scudo', '#d21034', 0.5, 0.5, 0.24], ['sagoma', ORO, 'castello', 0.5, 0.48, 0.12]]],
  ['GI', 'Gibilterra', [['h', [W, '#da000c'], [2, 1]], ['sagoma', '#da000c', 'castello', 0.5, 0.38, 0.25], ['chiave', ORO, 0.5, 0.78, 0.1]]],
  ['IE-C', 'Connacht', [['v', [W, '#0055a4']], ['sagoma', K, 'aquila', 0.25, 0.5, 0.25], ['rect', W, 0.62, 0.45, 0.25, 0.08], ['rect', '#c0c0c0', 0.7, 0.15, 0.03, 0.35]]],
  ['NL-NB', 'Brabante Settentrionale', scacchiera('#d21034', W, 6, 4)],
  ['NL-GE', 'Gheldria', [['h', ['#0055a4', '#ffd700', K]]]],
  ['NL-ZH', 'Olanda Meridionale', [['h', ['#ffd700']], ['sagoma', '#d21034', 'leone', 0.5, 0.5, 0.36, true]]],
  ['NL-NH', 'Olanda Settentrionale', [['h', ['#ffd700', '#d21034', '#0055a4']]]],
  ['NL-ZE', 'Zelanda', [['h', [W]], ['onde', '#0055a4', 0.55, 4, 0.03, 0.06, 0.12], ['sagoma', '#d21034', 'leone', 0.5, 0.3, 0.22, true]]],
  ['NL-UT', 'Utrecht', [['h', [W, '#d21034']], ['rect', '#d21034', 0, 0, 0.4, 0.5], ['crocetta', W, 0.2, 0.25, 0.3]]],
  ['NL-OV', 'Overijssel', [['h', ['#d21034', '#ffd700']], ['onde', '#0055a4', 0.5, 1, 0.04, 0.16]]],
  ['NL-GR', 'Groninga', [['h', [W]], ['rect', '#d21034', 0, 0, 0.5, 0.5], ['rect', '#0055a4', 0.5, 0, 0.5, 0.5], ['rect', '#0055a4', 0, 0.5, 0.5, 0.5], ['rect', '#d21034', 0.5, 0.5, 0.5, 0.5], ['croce', W, 0.5, 0.3], ['croce', '#00843d', 0.5, 0.15]]],
  ['NL-DR', 'Drenthe', [['h', [W]], ['rect', '#d21034', 0, 0.2, 1, 0.1], ['rect', '#d21034', 0, 0.7, 1, 0.1], ['stelle', '#d21034', [[0.4, 0.5], [0.55, 0.5], [0.7, 0.5], [0.85, 0.5], [0.4, 0.08], [0.85, 0.92]], 0.05], ['sagoma', K, 'castello', 0.18, 0.5, 0.13]]],
  ['NL-LI', 'Limburgo (Paesi Bassi)', [['h', [W, '#0055a4', '#ffd700']], ['sagoma', '#d21034', 'leone', 0.5, 0.5, 0.33, true]]],
  ['NL-FL', 'Flevoland', [['h', ['#0055a4', '#ffd700', '#00843d'], [4, 1, 4]], ['sagoma', W, 'giglio', 0.2, 0.22, 0.13]]],
  ['PL-26', 'Santacroce', [['h', ['#0055a4', W, '#d21034']], ['rect', '#ffd700', 0, 0, 0.08, 1], ['scudo', '#d21034', 0.5, 0.5, 0.12]]],
  ['PL-04', 'Cuiavia-Pomerania', [['h', ['#d21034', W, K], [1, 2, 1]]]],
  ['PL-10', 'Łódź', [['v', ['#d21034', '#ffd700', '#d21034', '#ffd700', '#d21034']]]],
  ['PL-12', 'Piccola Polonia', [['h', [W, '#ffd700', '#d21034'], [2, 1, 2]]]],
  ['PL-02', 'Bassa Slesia', [['h', ['#ffd700']], ['sagoma', K, 'aquila', 0.5, 0.5, 0.36], ['luna', W, 0.5, 0.5, 0.08, K, -Math.PI / 2, 0.4]]],
  ['PL-06', 'Lublino', [['h', [W, '#d21034', '#ffd700'], [2, 1, 2]], ['scudo', '#d21034', 0.25, 0.5, 0.15]]],
  ['PL-08', 'Lubusz', [['h', ['#ffd700', W, '#d21034', '#00843d'], [2, 1, 1, 2]], ['scudo', '#d21034', 0.25, 0.5, 0.15]]],
  ['PL-14', 'Masovia', [['h', ['#d21034']], ['sagoma', W, 'aquila', 0.3, 0.5, 0.3]]],
  ['PL-16', 'Opole', [['h', ['#ffd700', '#0055a4'], [2, 1]], ['scudo', '#0055a4', 0.2, 0.33, 0.14]]],
  ['PL-20', 'Podlachia', [['h', [W, '#d21034', '#ffd700', '#0055a4']]]],
  ['PL-22', 'Pomerania', [['h', ['#ffd700']], ['sagoma', K, 'leone', 0.5, 0.5, 0.36, true]]],
  ['PL-24', 'Slesia', [['h', ['#0055a4', '#ffd700', '#0055a4'], [2, 1, 2]]]],
  ['PL-18', 'Precarpazia', [['v', ['#0055a4', W, '#0055a4'], [1, 2, 1]], ['scudo', '#d21034', 0.5, 0.5, 0.15]]],
  ['PL-30', 'Grande Polonia', [['v', ['#d21034', W]], ['sagoma', W, 'aquila', 0.25, 0.5, 0.2]]],
  ['PL-28', 'Varmia-Masuria', [['h', [W]], ['rect', '#d21034', 0.05, 0.07, 0.9, 0.86], ['sagoma', W, 'aquila', 0.5, 0.5, 0.28]]],
  ['PL-32', 'Pomerania Occidentale', [['v', [W, '#d21034']]]],
  ['FR-ARA', 'Alvernia-Rodano-Alpi', [['v', ['#fcd116', '#d21034']], ['poly', '#d21034', [[0.15, 0.2], [0.38, 0.2], [0.38, 0.6], [0.3, 0.8], [0.27, 0.6], [0.22, 0.8], [0.15, 0.6]]], ['crocetta', W, 0.75, 0.5, 0.4]]],
  ['FR-BFC', 'Borgogna-Franca Contea', [['h', ['#0055a4']], ['banda', '#fcd116', 0, 0.2, 0.5, 0.8, 0.08], ['banda', '#fcd116', 0, 0, 0.5, 0.6, 0.08], ['rect', '#0055a4', 0.5, 0, 0.5, 1], ['sagoma', '#fcd116', 'leone', 0.75, 0.5, 0.25, true], ['rect', '#d21034', 0, 0, 0.5, 0.04], ['rect', '#d21034', 0, 0.96, 0.5, 0.04]]],
  ['FR-CVL', 'Centro-Valle della Loira', [['h', ['#0055a4']], ['sagoma', '#fcd116', 'giglio', 0.3, 0.3, 0.14], ['sagoma', '#fcd116', 'giglio', 0.7, 0.3, 0.14], ['sagoma', '#fcd116', 'giglio', 0.5, 0.7, 0.14]]],
  ['FR-GES', 'Grand Est', [['v', ['#fcd116', '#d21034']], ['banda', '#d21034', 0, 0, 0.5, 1, 0.16], ['rect', W, 0.5, 0.5, 0.5, 0.5]]],
  ['FR-HDF', 'Alta Francia', [['v', ['#fcd116', '#0055a4']], ['sagoma', K, 'leone', 0.25, 0.5, 0.25, true], ['sagoma', '#fcd116', 'giglio', 0.68, 0.3, 0.1], ['sagoma', '#fcd116', 'giglio', 0.85, 0.3, 0.1], ['sagoma', '#fcd116', 'giglio', 0.76, 0.65, 0.1]]],
  ['FR-IDF', 'Île-de-France', [['h', ['#0055a4']], ['sagoma', '#fcd116', 'giglio', 0.25, 0.25, 0.12], ['sagoma', '#fcd116', 'giglio', 0.5, 0.25, 0.12], ['sagoma', '#fcd116', 'giglio', 0.75, 0.25, 0.12], ['sagoma', '#fcd116', 'giglio', 0.375, 0.65, 0.12], ['sagoma', '#fcd116', 'giglio', 0.625, 0.65, 0.12]]],
  ['FR-PDL', 'Paesi della Loira', [['h', ['#d21034']], ['rect', '#0055a4', 0.05, 0.08, 0.9, 0.84], ['sagoma', '#fcd116', 'giglio', 0.3, 0.3, 0.13], ['sagoma', '#fcd116', 'giglio', 0.7, 0.3, 0.13], ['sagoma', '#fcd116', 'giglio', 0.5, 0.68, 0.13]]],
  ['FR-PAC', "Provenza-Alpi-Costa Azzurra", [['v', ['#fcd116', '#d21034', '#fcd116', '#d21034', '#fcd116', '#d21034', '#fcd116', '#d21034', '#fcd116']]]],
];

// Maryland: quarti Calvert (pali oro e neri) e Crossland (rosso e argento)
function calvert(x, y) {
  const o = [];
  for (let i = 0; i < 6; i++) o.push(['rect', i % 2 ? K : ORO, x + i * 0.0834, y, 0.0834, 0.5]);
  return o;
}
function crossland(x, y) {
  return [['rect', W, x, y, 0.25, 0.25], ['rect', ROSSO_USA, x + 0.25, y, 0.25, 0.25], ['rect', ROSSO_USA, x, y + 0.25, 0.25, 0.25], ['rect', W, x + 0.25, y + 0.25, 0.25, 0.25]];
}
const sigilloBlu = (testo, extra = []) => [['h', [BLU_USA]], ['sigillo', ORO, '#a7d3f0', 0.5, 0.47, 0.28], ...extra, ...(testo ? [['testo', ORO, testo, 0.5, 0.88, 0.1]] : [])];

const B_US = [
  ['US-AL', 'Alabama', [['h', [W]], ['x', ROSSO_USA, 0.18]]],
  ['US-AK', 'Alaska', [['h', ['#0f204b']], ['stelle', '#ffb612', [[0.2, 0.55], [0.3, 0.5], [0.38, 0.55], [0.47, 0.6], [0.5, 0.75], [0.62, 0.78], [0.62, 0.6]], 0.05], ['stella', '#ffb612', 0.82, 0.22, 0.08]]],
  ['US-AZ', 'Arizona', [['h', ['#ce1126']], ['raggiera', '#fed700', 0.5, 0.5, 26, 0.06], ['rect', BLU_USA, 0, 0.5, 1, 0.5], ['stella', '#c37d50', 0.5, 0.5, 0.24]]],
  ['US-AR', 'Arkansas', [['h', [ROSSO_USA]], ['poly', BLU_USA, [[0.5, 0.07], [0.88, 0.5], [0.5, 0.93], [0.12, 0.5]]], ['poly', W, [[0.5, 0.14], [0.82, 0.5], [0.5, 0.86], [0.18, 0.5]]], ['testo', BLU_USA, 'ARKANSAS', 0.5, 0.5, 0.1], ['stelle', BLU_USA, [[0.5, 0.3], [0.42, 0.66], [0.58, 0.66]], 0.05]]],
  ['US-CA', 'California', [['h', [W]], ['rect', ROSSO_USA, 0, 0.86, 1, 0.14], ['sagoma', '#6b4a2b', 'orso', 0.5, 0.47, 0.24], ['rect', '#4b8b3b', 0.28, 0.6, 0.44, 0.03], ['stella', ROSSO_USA, 0.13, 0.17, 0.09], ['testo', '#6b4a2b', 'CALIFORNIA REPUBLIC', 0.5, 0.74, 0.08]]],
  ['US-CO', 'Colorado', [['h', [BLU_USA, W, BLU_USA]], ['arco', ROSSO_USA, 0.42, 0.5, 0.25, 0.16, 0.8, Math.PI * 2 - 0.8], ['disc', '#ffd700', 0.42, 0.5, 0.15]]],
  ['US-CT', 'Connecticut', [['h', ['#0b3b8c']], ['scudo', W, 0.5, 0.45, 0.28], ['cerchioDischi', '#2e7d32', 0.5, 0.45, 0.1, 3, 0.06], ['rect', W, 0.32, 0.78, 0.36, 0.08]]],
  ['US-DE', 'Delaware', [['h', ['#00539b']], ['poly', '#d1b480', [[0.5, 0.12], [0.8, 0.5], [0.5, 0.88], [0.2, 0.5]]], ['scudo', '#00539b', 0.5, 0.5, 0.15]]],
  ['US-FL', 'Florida', [['h', [W]], ['x', ROSSO_USA, 0.16], ['disc', '#ffd700', 0.5, 0.5, 0.18], ['disc', '#4c9ed9', 0.5, 0.5, 0.15], ['palma', '#2e7d32', 0.5, 0.5, 0.12]]],
  ['US-GA', 'Georgia', [['h', [ROSSO_USA, W, ROSSO_USA]], ['rect', BLU_USA, 0, 0, 0.33, 0.667], ['cerchioStelle', W, 0.165, 0.33, 0.22, 13, 0.025], ['disc', '#ffd700', 0.165, 0.33, 0.13]]],
  ['US-HI', 'Hawaii', [['h', [W, ROSSO_USA, BLU_USA, W, ROSSO_USA, BLU_USA, W, ROSSO_USA]], ['uj', 0, 0, 0.42, 0.5]]],
  ['US-ID', 'Idaho', sigilloBlu('IDAHO', [['rect', ROSSO_USA, 0.3, 0.8, 0.4, 0.06]])],
  ['US-IL', 'Illinois', [['h', [W]], ['sagoma', '#6b4a2b', 'aquila', 0.5, 0.42, 0.26], ['ellisse', '#2e7d32', 0.5, 0.67, 0.28, 0.05], ['testo', BLU_USA, 'ILLINOIS', 0.5, 0.86, 0.12]]],
  ['US-IN', 'Indiana', [['h', ['#00308f']], ['cerchioStelle', ORO, 0.5, 0.55, 0.32, 13, 0.035], ['rect', ORO, 0.485, 0.38, 0.03, 0.38], ['poly', ORO, [[0.45, 0.38], [0.55, 0.38], [0.5, 0.24]]], ['stella', ORO, 0.5, 0.13, 0.07]]],
  ['US-IA', 'Iowa', [['v', [BLU_USA, W, ROSSO_USA]], ['sagoma', '#4b5ea8', 'aquila', 0.5, 0.42, 0.22], ['testo', ROSSO_USA, 'IOWA', 0.5, 0.72, 0.12]]],
  ['US-KS', 'Kansas', sigilloBlu('KANSAS', [['sole', ORO, 0.5, 0.13, 0.07, 12]])],
  ['US-KY', 'Kentucky', sigilloBlu('KENTUCKY')],
  ['US-LA', 'Louisiana', [['h', ['#002f87']], ['sagoma', W, 'pellicano', 0.5, 0.45, 0.28], ['testo', W, 'UNION JUSTICE CONFIDENCE', 0.5, 0.86, 0.065]]],
  ['US-ME', 'Maine', [['h', [BLU_USA]], ['scudo', '#87ceeb', 0.5, 0.48, 0.24], ['albero', '#2e7d32', 0.5, 0.5, 0.15], ['stella', ORO, 0.5, 0.13, 0.07], ['testo', W, 'MAINE', 0.5, 0.86, 0.1]]],
  ['US-MD', 'Maryland', [['h', [W]], ...calvert(0, 0), ...crossland(0.5, 0), ...crossland(0, 0.5), ...calvert(0.5, 0.5)]],
  ['US-MA', 'Massachusetts', [['h', [W]], ['scudo', '#00539b', 0.5, 0.5, 0.3], ['stella', W, 0.58, 0.35, 0.06], ['rect', ORO, 0.47, 0.4, 0.06, 0.3]]],
  ['US-MI', 'Michigan', [['h', [BLU_USA]], ['scudo', '#87ceeb', 0.5, 0.5, 0.25], ['sole', ORO, 0.5, 0.48, 0.1, 12], ['sagoma', '#6b4a2b', 'aquila', 0.5, 0.15, 0.1], ['rect', W, 0.3, 0.8, 0.4, 0.06]]],
  ['US-MN', 'Minnesota', [['h', ['#5d9cd8']], ['poly', '#002d5d', [[0, 0], [0.33, 0], [0.4, 0.5], [0.33, 1], [0, 1]]], ['stella', W, 0.17, 0.5, 0.17, 8, 0.45]]],
  ['US-MS', 'Mississippi', [['v', [ROSSO_USA, BLU_USA, ROSSO_USA], [1, 4, 1]], ['rect', ORO, 0.163, 0, 0.015, 1], ['rect', ORO, 0.822, 0, 0.015, 1], ['cerchioStelle', W, 0.5, 0.5, 0.32, 20, 0.022], ['stella', ORO, 0.5, 0.12, 0.05], ['stella', W, 0.5, 0.5, 0.2, 5, 0.6], ['disc', ORO, 0.5, 0.5, 0.05]]],
  ['US-MO', 'Missouri', [['h', [ROSSO_USA, W, BLU_USA]], ['disc', BLU_USA, 0.5, 0.5, 0.22], ['disc', W, 0.5, 0.5, 0.19], ['cerchioStelle', W, 0.5, 0.5, 0.205, 24, 0.012], ['scudo', '#a7d3f0', 0.5, 0.5, 0.12]]],
  ['US-MT', 'Montana', [['h', [BLU_USA]], ['sigillo', ORO, '#a7d3f0', 0.5, 0.52, 0.28], ['testo', ORO, 'MONTANA', 0.5, 0.13, 0.12]]],
  ['US-NE', 'Nebraska', sigilloBlu(null)],
  ['US-NV', 'Nevada', [['h', [BLU_USA]], ['stella', W, 0.16, 0.2, 0.09], ['testo', ORO, 'NEVADA', 0.16, 0.36, 0.06], ['arco', ORO, 0.16, 0.22, 0.14, 0.025, 0.3, Math.PI - 0.3]]],
  ['US-NH', 'New Hampshire', [['h', [BLU_USA]], ['disc', ORO, 0.5, 0.5, 0.3], ['disc', '#a7d3f0', 0.5, 0.5, 0.24], ['nave', '#6b4a2b', 0.5, 0.5, 0.18], ['cerchioStelle', ORO, 0.5, 0.5, 0.36, 9, 0.025]]],
  ['US-NJ', 'New Jersey', [['h', ['#e8c57e']], ['scudo', '#3a5ba0', 0.5, 0.5, 0.28], ['rect', W, 0.42, 0.38, 0.16, 0.2]]],
  ['US-NM', 'New Mexico', [['h', ['#ffd700']], ['zia', '#bf0a30', 0.5, 0.5, 0.38]]],
  ['US-NY', 'New York', [['h', [BLU_USA]], ['scudo', '#a7d3f0', 0.5, 0.5, 0.26], ['sole', ORO, 0.5, 0.42, 0.1, 12], ['ellisse', '#2e7d32', 0.5, 0.62, 0.17, 0.05], ['sagoma', '#6b4a2b', 'aquila', 0.5, 0.15, 0.1]]],
  ['US-NC', 'North Carolina', [['h', [ROSSO_USA, W]], ['rect', BLU_USA, 0, 0, 0.333, 1], ['stella', W, 0.167, 0.5, 0.12], ['testo', ORO, 'N', 0.08, 0.5, 0.14], ['testo', ORO, 'C', 0.255, 0.5, 0.14]]],
  ['US-ND', 'North Dakota', [['h', [BLU_USA]], ['sagoma', '#3a2a1a', 'aquila', 0.5, 0.45, 0.33], ['rect', ROSSO_USA, 0.3, 0.8, 0.4, 0.07]]],
  ['US-OH', 'Ohio', [['h', [ROSSO_USA, W, ROSSO_USA, W, ROSSO_USA]], ['tri', BLU_USA, 0.5], ['disc', W, 0.18, 0.5, 0.13], ['disc', ROSSO_USA, 0.18, 0.5, 0.08], ['cerchioStelle', W, 0.18, 0.5, 0.28, 17, 0.025]]],
  ['US-OK', 'Oklahoma', [['h', ['#5e9fd3']], ['disc', '#b78a52', 0.5, 0.48, 0.24], ['anello', W, 0.5, 0.48, 0.24, 0.025], ['crocetta', W, 0.5, 0.48, 0.12], ['testo', W, 'OKLAHOMA', 0.5, 0.88, 0.12]]],
  ['US-OR', 'Oregon', [['h', ['#002a86']], ['sigillo', ORO, '#a7d3f0', 0.5, 0.52, 0.26], ['testo', ORO, 'STATE OF OREGON', 0.5, 0.15, 0.09], ['testo', ORO, '1859', 0.5, 0.9, 0.08]]],
  ['US-PA', 'Pennsylvania', [['h', [BLU_USA]], ['scudo', '#a7d3f0', 0.5, 0.48, 0.24], ['nave', K, 0.5, 0.4, 0.09], ['sagoma', '#6b4a2b', 'aquila', 0.5, 0.15, 0.1], ['sagoma', K, 'pegaso', 0.27, 0.5, 0.13], ['sagoma', K, 'pegaso', 0.73, 0.5, 0.13, true]]],
  ['US-RI', 'Rhode Island', [['h', [W]], ['cerchioStelle', ORO, 0.5, 0.45, 0.32, 13, 0.035], ['ancora', ORO, 0.5, 0.45, 0.2], ['rect', BLU_USA, 0.38, 0.82, 0.24, 0.08], ['testo', ORO, 'HOPE', 0.5, 0.86, 0.07]]],
  ['US-SC', 'South Carolina', [['h', ['#002f6c']], ['palma', W, 0.5, 0.55, 0.33], ['luna', W, 0.16, 0.2, 0.1, '#002f6c', -2.2, 0.4]]],
  ['US-SD', 'South Dakota', [['h', ['#3f8fd2']], ['sole', ORO, 0.5, 0.5, 0.35, 24], ['disc', W, 0.5, 0.5, 0.2], ['disc', '#a7d3f0', 0.5, 0.5, 0.17], ['testo', ORO, 'SOUTH DAKOTA', 0.5, 0.92, 0.08]]],
  ['US-TN', 'Tennessee', [['h', ['#cc0000']], ['disc', W, 0.47, 0.5, 0.29], ['disc', BLU_USA, 0.47, 0.5, 0.26], ['stelle', W, [[0.47, 0.34], [0.39, 0.6], [0.55, 0.6]], 0.07], ['rect', W, 0.925, 0, 0.012, 1], ['rect', BLU_USA, 0.937, 0, 0.063, 1]]],
  ['US-TX', 'Texas', [['h', [W, ROSSO_USA]], ['rect', BLU_USA, 0, 0, 0.333, 1], ['stella', W, 0.167, 0.5, 0.15]]],
  ['US-UT', 'Utah', [['h', ['#1e3a72', W, '#b5412b']], ['poly', W, [[0, 0.333], [0.15, 0.24], [0.3, 0.32], [0.45, 0.2], [0.6, 0.3], [0.75, 0.22], [0.9, 0.31], [1, 0.27], [1, 0.4], [0, 0.4]]], ['poly', '#1e3a72', [[0.5, 0.18], [0.65, 0.34], [0.65, 0.66], [0.5, 0.82], [0.35, 0.66], [0.35, 0.34]]], ['ellisse', ORO, 0.5, 0.56, 0.09, 0.12], ['stella', ORO, 0.5, 0.32, 0.05]]],
  ['US-VT', 'Vermont', [['h', [BLU_USA]], ['scudo', '#a7d3f0', 0.5, 0.47, 0.25], ['albero', '#2e7d32', 0.5, 0.44, 0.16], ['rect', ROSSO_USA, 0.3, 0.8, 0.4, 0.07], ['testo', W, 'VERMONT', 0.5, 0.835, 0.05]]],
  ['US-VA', 'Virginia', [['h', [BLU_USA]], ['disc', W, 0.5, 0.5, 0.3], ['anello', ORO, 0.5, 0.5, 0.3, 0.03], ['disc', '#a7d3f0', 0.5, 0.5, 0.22], ['testo', BLU_USA, 'VIRGINIA', 0.5, 0.25, 0.06]]],
  ['US-WA', 'Washington', [['h', ['#00843d']], ['disc', ORO, 0.5, 0.5, 0.32], ['disc', W, 0.5, 0.5, 0.27], ['ellisse', '#3a3a3a', 0.5, 0.48, 0.11, 0.14], ['ellisse', '#3a3a3a', 0.5, 0.66, 0.17, 0.08]]],
  ['US-WV', 'West Virginia', [['h', ['#00539b']], ['rect', W, 0.04, 0.06, 0.92, 0.88], ['sigillo', ORO, '#a7d3f0', 0.5, 0.45, 0.24], ['rect', ROSSO_USA, 0.3, 0.76, 0.4, 0.07]]],
  ['US-WI', 'Wisconsin', [['h', [BLU_USA]], ['sigillo', ORO, '#a7d3f0', 0.5, 0.5, 0.25], ['testo', W, 'WISCONSIN', 0.5, 0.14, 0.11], ['testo', W, '1848', 0.5, 0.88, 0.1]]],
  ['US-WY', 'Wyoming', [['h', [ROSSO_USA]], ['rect', W, 0.04, 0.06, 0.92, 0.88], ['rect', BLU_USA, 0.07, 0.11, 0.86, 0.78], ['sagoma', W, 'bisonte', 0.5, 0.5, 0.33], ['disc', BLU_USA, 0.47, 0.53, 0.08]]],
];

// ---------------------------------------------------------------------------
// Capoluoghi di provincia italiani (set 'capoluoghi'): [codice, nome, regione].
// Codice IT-<sigla della provincia> (Barletta-Andria-Trani ha tre capoluoghi: IT-BT, IT-BTA, IT-BTT).
// La faccia vera è lo stemma della città, preso da un unico file (bandiere/capoluoghi.webp,
// posizioni in bandiere/indice.js); finché non è caricato si vede uno scudo neutro col nome.
// ---------------------------------------------------------------------------
const AVORIO = '#f4efe2';
const B_CP = [
  ['IT-AG', 'Agrigento', 'IT-SIC'],
  ['IT-AL', 'Alessandria', 'IT-PIE'],
  ['IT-AN', 'Ancona', 'IT-MAR'],
  ['IT-AO', 'Aosta', 'IT-VDA'],
  ['IT-AP', 'Ascoli Piceno', 'IT-MAR'],
  ['IT-AQ', "L'Aquila", 'IT-ABR'],
  ['IT-AR', 'Arezzo', 'IT-TOS'],
  ['IT-AT', 'Asti', 'IT-PIE'],
  ['IT-AV', 'Avellino', 'IT-CAM'],
  ['IT-BA', 'Bari', 'IT-PUG'],
  ['IT-BG', 'Bergamo', 'IT-LOM'],
  ['IT-BI', 'Biella', 'IT-PIE'],
  ['IT-BL', 'Belluno', 'IT-VEN'],
  ['IT-BN', 'Benevento', 'IT-CAM'],
  ['IT-BO', 'Bologna', 'IT-EMR'],
  ['IT-BR', 'Brindisi', 'IT-PUG'],
  ['IT-BS', 'Brescia', 'IT-LOM'],
  ['IT-BT', 'Barletta', 'IT-PUG'],
  ['IT-BTA', 'Andria', 'IT-PUG'],
  ['IT-BTT', 'Trani', 'IT-PUG'],
  ['IT-BZ', 'Bolzano', 'IT-TAA'],
  ['IT-CA', 'Cagliari', 'IT-SAR'],
  ['IT-CB', 'Campobasso', 'IT-MOL'],
  ['IT-CE', 'Caserta', 'IT-CAM'],
  ['IT-CH', 'Chieti', 'IT-ABR'],
  ['IT-CL', 'Caltanissetta', 'IT-SIC'],
  ['IT-CN', 'Cuneo', 'IT-PIE'],
  ['IT-CO', 'Como', 'IT-LOM'],
  ['IT-CR', 'Cremona', 'IT-LOM'],
  ['IT-CS', 'Cosenza', 'IT-CAL'],
  ['IT-CT', 'Catania', 'IT-SIC'],
  ['IT-CZ', 'Catanzaro', 'IT-CAL'],
  ['IT-EN', 'Enna', 'IT-SIC'],
  ['IT-FC', 'Forlì', 'IT-EMR'],
  ['IT-FE', 'Ferrara', 'IT-EMR'],
  ['IT-FG', 'Foggia', 'IT-PUG'],
  ['IT-FI', 'Firenze', 'IT-TOS'],
  ['IT-FM', 'Fermo', 'IT-MAR'],
  ['IT-FR', 'Frosinone', 'IT-LAZ'],
  ['IT-GE', 'Genova', 'IT-LIG'],
  ['IT-GO', 'Gorizia', 'IT-FVG'],
  ['IT-GR', 'Grosseto', 'IT-TOS'],
  ['IT-IM', 'Imperia', 'IT-LIG'],
  ['IT-IS', 'Isernia', 'IT-MOL'],
  ['IT-KR', 'Crotone', 'IT-CAL'],
  ['IT-LC', 'Lecco', 'IT-LOM'],
  ['IT-LE', 'Lecce', 'IT-PUG'],
  ['IT-LI', 'Livorno', 'IT-TOS'],
  ['IT-LO', 'Lodi', 'IT-LOM'],
  ['IT-LT', 'Latina', 'IT-LAZ'],
  ['IT-LU', 'Lucca', 'IT-TOS'],
  ['IT-MB', 'Monza', 'IT-LOM'],
  ['IT-MC', 'Macerata', 'IT-MAR'],
  ['IT-ME', 'Messina', 'IT-SIC'],
  ['IT-MI', 'Milano', 'IT-LOM'],
  ['IT-MN', 'Mantova', 'IT-LOM'],
  ['IT-MO', 'Modena', 'IT-EMR'],
  ['IT-MS', 'Massa', 'IT-TOS'],
  ['IT-MT', 'Matera', 'IT-BAS'],
  ['IT-NA', 'Napoli', 'IT-CAM'],
  ['IT-NO', 'Novara', 'IT-PIE'],
  ['IT-NU', 'Nuoro', 'IT-SAR'],
  ['IT-OR', 'Oristano', 'IT-SAR'],
  ['IT-PA', 'Palermo', 'IT-SIC'],
  ['IT-PC', 'Piacenza', 'IT-EMR'],
  ['IT-PD', 'Padova', 'IT-VEN'],
  ['IT-PE', 'Pescara', 'IT-ABR'],
  ['IT-PG', 'Perugia', 'IT-UMB'],
  ['IT-PI', 'Pisa', 'IT-TOS'],
  ['IT-PN', 'Pordenone', 'IT-FVG'],
  ['IT-PO', 'Prato', 'IT-TOS'],
  ['IT-PR', 'Parma', 'IT-EMR'],
  ['IT-PT', 'Pistoia', 'IT-TOS'],
  ['IT-PU', 'Pesaro', 'IT-MAR'],
  ['IT-PV', 'Pavia', 'IT-LOM'],
  ['IT-PZ', 'Potenza', 'IT-BAS'],
  ['IT-RA', 'Ravenna', 'IT-EMR'],
  ['IT-RC', 'Reggio Calabria', 'IT-CAL'],
  ['IT-RE', 'Reggio Emilia', 'IT-EMR'],
  ['IT-RG', 'Ragusa', 'IT-SIC'],
  ['IT-RI', 'Rieti', 'IT-LAZ'],
  ['IT-RM', 'Roma', 'IT-LAZ'],
  ['IT-RN', 'Rimini', 'IT-EMR'],
  ['IT-RO', 'Rovigo', 'IT-VEN'],
  ['IT-SA', 'Salerno', 'IT-CAM'],
  ['IT-SI', 'Siena', 'IT-TOS'],
  ['IT-SO', 'Sondrio', 'IT-LOM'],
  ['IT-SP', 'La Spezia', 'IT-LIG'],
  ['IT-SR', 'Siracusa', 'IT-SIC'],
  ['IT-SS', 'Sassari', 'IT-SAR'],
  ['IT-SU', 'Carbonia', 'IT-SAR'],
  ['IT-SV', 'Savona', 'IT-LIG'],
  ['IT-TA', 'Taranto', 'IT-PUG'],
  ['IT-TE', 'Teramo', 'IT-ABR'],
  ['IT-TN', 'Trento', 'IT-TAA'],
  ['IT-TO', 'Torino', 'IT-PIE'],
  ['IT-TP', 'Trapani', 'IT-SIC'],
  ['IT-TR', 'Terni', 'IT-UMB'],
  ['IT-TS', 'Trieste', 'IT-FVG'],
  ['IT-TV', 'Treviso', 'IT-VEN'],
  ['IT-UD', 'Udine', 'IT-FVG'],
  ['IT-VA', 'Varese', 'IT-LOM'],
  ['IT-VB', 'Verbania', 'IT-PIE'],
  ['IT-VC', 'Vercelli', 'IT-PIE'],
  ['IT-VE', 'Venezia', 'IT-VEN'],
  ['IT-VI', 'Vicenza', 'IT-VEN'],
  ['IT-VR', 'Verona', 'IT-VEN'],
  ['IT-VT', 'Viterbo', 'IT-LAZ'],
  ['IT-VV', 'Vibo Valentia', 'IT-CAL'],
];

const ordina = (lista) => Object.freeze(lista.map(([codice, nome]) => Object.freeze({ codice, nome }))
  .sort((a, b) => a.nome.localeCompare(b.nome, 'it')));
/** Regioni italiane, regioni europee, stati USA: [{ codice, nome }] in ordine alfabetico. */
export const REGIONI_ITALIANE = ordina(B_IT);
export const REGIONI_EUROPEE = ordina([...B_EU, ...B_IT]); // comprende anche le 20 regioni italiane
export const STATI_USA = ordina(B_US);
for (const [c, , ops] of [...B_IT, ...B_EU, ...B_US]) OPS.set(c, ops);
/** Capoluoghi di provincia: [{ codice, nome, regione }] in ordine alfabetico (regione = codice IT-XXX del set regioni). */
export const CAPOLUOGHI = Object.freeze(B_CP.map(([codice, nome, regione]) => Object.freeze({ codice, nome, regione }))
  .sort((a, b) => a.nome.localeCompare(b.nome, 'it')));
// Finché manca lo stemma vero, ogni città ha un colore suo (tinte sparse con l'angolo aureo),
// così due capoluoghi in pista non si confondono mai.
function hslHex(h, s, l) {
  const a = s * Math.min(l, 1 - l);
  const f = (n) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); };
  return `#${f(0)}${f(8)}${f(4)}`;
}
const COLORE_CAPOLUOGO = new Map(B_CP.map(([c], i) => [c, hslHex((i * 137.508) % 360, 0.62, 0.4 + 0.1 * (i % 3))]));
for (const [c, n] of B_CP) {
  const col = COLORE_CAPOLUOGO.get(c);
  OPS.set(c, [['h', [col]], ['scudo', AVORIO, 0.5, 0.42, 0.32], ['scudo', col, 0.5, 0.42, 0.24], ['testo', W, n.toUpperCase(), 0.5, 0.86, 0.11]]);
}

/** Elenco degli stati in ordine alfabetico italiano: [{ codice, nome }] */
export const STATI = Object.freeze(
  B.map(([codice, nome]) => Object.freeze({ codice, nome }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'it')));

/** Nazioni non riconosciute: [{ codice, nome }], alfabetico. Le loro bandiere funzionano con tutte le funzioni sotto. */
export const NAZIONI_NON_RICONOSCIUTE = Object.freeze(
  B_NR.map(([codice, nome]) => Object.freeze({ codice, nome }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'it')));

/** True se esiste la bandiera per il codice ISO alfa-2 dato (maiuscolo o minuscolo). */
export function haBandiera(codice) { return OPS.has(String(codice).toUpperCase()); }

/** Nome italiano dello stato, o null. */
export function nomeStato(codice) {
  const c = String(codice).toUpperCase();
  return [...STATI, ...NAZIONI_NON_RICONOSCIUTE, ...REGIONI_ITALIANE, ...REGIONI_EUROPEE, ...STATI_USA, ...CAPOLUOGHI].find((s) => s.codice === c)?.nome ?? null;
}

// ---------------------------------------------------------------------------
// Bandiere vere: disegni vettoriali (SVG) di pubblico dominio o con licenza libera,
// nella cartella bandiere/ (licenze in bandiere/CREDITI.txt). Si caricano quando
// servono; finché non sono pronte si usa il disegno stilizzato qui sopra.
// ---------------------------------------------------------------------------
const CARTELLA_VERE = new URL('./bandiere/', import.meta.url);
const vere = new Map();           // codice -> { img, pronta, promessa }
const ascoltatori = new Set();
let usaVere = true;

/** True se per il codice c'è il disegno vero (SVG) nella cartella bandiere/. */
export function haBandieraVera(codice) {
  const c = String(codice).toUpperCase();
  return Object.hasOwn(BANDIERE_VERE, c) || !!STEMMI?.celle && Object.hasOwn(STEMMI.celle, c);
}

/** Proporzioni larghezza/altezza della bandiera vera (o 1,5 per quelle stilizzate). */
export function proporzioniBandiera(codice) {
  const c = String(codice).toUpperCase();
  return BANDIERE_VERE[c] ?? (OPS_CAPOLUOGO.has(c) ? 1 : 1.5);
}
const OPS_CAPOLUOGO = new Set(B_CP.map(([c]) => c));

/** Accende o spegne le bandiere vere (spente: solo disegni stilizzati, più leggeri). */
export function impostaBandiereVere(attive = true) { usaVere = !!attive; }
export function bandiereVereAttive() { return usaVere; }

/** True se la bandiera vera è già caricata e verrà usata nei disegni. */
export function bandieraVeraPronta(codice) { return usaVere && !!vere.get(String(codice).toUpperCase())?.pronta; }

/**
 * Carica la bandiera vera del codice. Risolve true quando è pronta, false se non c'è
 * o non si è potuta caricare (in quel caso resta lo stilizzato). Non fallisce mai.
 */
export function caricaBandiera(codice) {
  const c = String(codice).toUpperCase();
  if (!usaVere || !haBandieraVera(c) || typeof Image === 'undefined') return Promise.resolve(false);
  let v = vere.get(c);
  if (!v && OPS_CAPOLUOGO.has(c)) { v = caricaAtlante(); vere.set(c, v); return v.promessa.then((ok) => ok && !!STEMMI.celle[c]); }
  if (!v) {
    v = { img: new Image(), pronta: false };
    v.img.decoding = 'async';
    v.promessa = new Promise((ok) => {
      v.img.onload = () => {
        (v.img.decode ? v.img.decode().catch(() => {}) : Promise.resolve()).then(() => {
          v.pronta = true;
          for (const f of ascoltatori) { try { f(c); } catch (e) { console.error(e); } }
          ok(true);
        });
      };
      v.img.onerror = () => ok(false);
    });
    v.img.src = new URL(`${c}.svg`, CARTELLA_VERE).href;
    vere.set(c, v);
  }
  return v.promessa;
}

// un solo file per tutti gli stemmi dei capoluoghi (il sito ha un tetto al numero di file)
let atlante = null;
function caricaAtlante() {
  if (atlante) return atlante;
  atlante = { img: new Image(), pronta: false, atlante: true };
  atlante.img.decoding = 'async';
  atlante.promessa = new Promise((ok) => {
    atlante.img.onload = () => {
      (atlante.img.decode ? atlante.img.decode().catch(() => {}) : Promise.resolve()).then(() => {
        atlante.pronta = true;
        for (const c of Object.keys(STEMMI.celle)) for (const f of ascoltatori) { try { f(c); } catch (e) { console.error(e); } }
        ok(true);
      });
    };
    atlante.img.onerror = () => ok(false);
  });
  atlante.img.src = new URL(STEMMI.file, CARTELLA_VERE).href;
  return atlante;
}

// stemma del capoluogo su fondo avorio, col nome sotto se c'è spazio
function disegnaStemma(g, c, img, x, y, w, h) {
  const cella = STEMMI.celle[c];
  g.fillStyle = AVORIO; g.fillRect(x, y, w, h);
  if (!cella) return;
  const [i, cw, ch] = cella, L = STEMMI.lato, col = STEMMI.colonne;
  const sx = (i % col) * L + (L - cw) / 2, sy = Math.floor(i / col) * L + (L - ch) / 2;
  const conNome = h >= 90;
  const maxH = h * (conNome ? 0.66 : 0.8), maxW = w * 0.8;
  const k = Math.min(maxH / ch, maxW / cw);
  const dw = cw * k, dh = ch * k, cy = y + h * (conNome ? 0.42 : 0.5);
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, sx, sy, cw, ch, x + (w - dw) / 2, cy - dh / 2, dw, dh);
  if (conNome) {
    const nome = (CAPOLUOGHI.find((s) => s.codice === c)?.nome ?? '').toUpperCase();
    g.fillStyle = '#3a3a3a'; g.font = `bold ${Math.round(h * 0.085)}px sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(nome, x + w / 2, y + h * 0.85, w * 0.62);
  }
}

/** Carica più bandiere vere insieme (per esempio tutto un set prima di aprire un menu). */
export function caricaBandiere(codici) { return Promise.all([...codici].map(caricaBandiera)); }

/** Chiama fn(codice) ogni volta che una bandiera vera diventa pronta. Ritorna la funzione per smettere. */
export function suBandieraPronta(fn) { ascoltatori.add(fn); return () => ascoltatori.delete(fn); }

/**
 * Disegna la bandiera dentro il rettangolo (x, y, larghezza, altezza) di un contesto 2D:
 * la bandiera vera se è caricata, altrimenti quella stilizzata (e intanto avvia il caricamento).
 * Ritorna false se il codice non esiste.
 */
export function disegnaBandiera(g, codice, x, y, larghezza, altezza) {
  const c = String(codice).toUpperCase();
  const ops = OPS.get(c);
  if (!ops) return false;
  const v = usaVere ? vere.get(c) : null;
  if (usaVere && !v) caricaBandiera(c);
  g.save();
  g.beginPath(); g.rect(x, y, larghezza, altezza); g.clip();
  if (v?.pronta && v.atlante) disegnaStemma(g, c, v.img, x, y, larghezza, altezza);
  else if (v?.pronta) {
    g.imageSmoothingQuality = 'high';
    g.drawImage(v.img, x, y, larghezza, altezza);
  } else esegui(g, ops, x, y, larghezza, altezza);
  g.restore();
  return true;
}

/**
 * Canvas con la bandiera rettangolare (3:2), per menu e HUD.
 * Nel DOM: document.body.append(bandieraCanvas('IT', 96)).
 */
export function bandieraCanvas(codice, larghezza = 96) {
  const h = Math.round(larghezza * 2 / 3);
  const cv = document.createElement('canvas');
  cv.width = larghezza; cv.height = h;
  disegnaBandiera(cv.getContext('2d'), codice, 0, 0, larghezza, h);
  return cv;
}

/** Colore principale della bandiera (primo colore disegnato), utile per la gonna del tappo. */
export function coloreBandiera(codice) {
  const cc = String(codice).toUpperCase();
  if (OPS_CAPOLUOGO.has(cc)) return STEMMI?.celle?.[cc]?.[3] ?? COLORE_CAPOLUOGO.get(cc);
  const ops = OPS.get(cc);
  if (!ops) return null;
  const [tipo, c] = ops[0];
  return (tipo === 'h' || tipo === 'v') ? c[0] : (tipo === 'uj' ? '#012169' : c);
}

// ---------------------------------------------------------------------------
// Icone "tappo in 3D": tappo corona visto dall'alto, in rilievo, con la bandiera
// stampata. Solo canvas 2D (niente Three.js), per menu, classifiche e tabelloni.
// ---------------------------------------------------------------------------
function mescola(hex, verso, k) {
  const n = parseInt(hex.slice(1), 16), m = parseInt(verso.slice(1), 16);
  const c = (s) => Math.round(((n >> s) & 255) * (1 - k) + ((m >> s) & 255) * k);
  return `rgb(${c(16)},${c(8)},${c(0)})`;
}

function normalizzaHex(c) {
  if (/^#[0-9a-f]{6}$/i.test(c)) return c;
  if (/^#[0-9a-f]{3}$/i.test(c)) return '#' + [...c.slice(1)].map((x) => x + x).join('');
  return '#b8b8b8';
}

/**
 * Disegna l'icona di un tappo in un contesto 2D, centrata in (cx, cy), diametro d (denti compresi).
 * faccia: codice ISO, oppure funzione (g, N) che riempie il quadrato N×N (per altri set).
 */
export function disegnaIconaTappo(g, faccia, cx, cy, d, { colore, ombra = true } = {}) {
  const R = d / 2, denti = 21;
  const base = normalizzaHex(colore ?? (typeof faccia === 'string' ? coloreBandiera(faccia) : null) ?? '#b8b8b8');
  g.save();
  // ombra morbida sotto il tappo
  if (ombra) {
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.45)'; g.shadowBlur = d * 0.08; g.shadowOffsetX = d * 0.02; g.shadowOffsetY = d * 0.05;
    g.fillStyle = '#000'; g.beginPath(); g.arc(cx, cy, R * 0.94, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  // gonna con i 21 denti
  g.beginPath();
  for (let i = 0; i <= 210; i++) {
    const a = i / 210 * Math.PI * 2, c = Math.cos(denti * a);
    const r = R * (1 - 0.075 * (1 - Math.sign(c) * Math.pow(Math.abs(c), 0.6)) / 2);
    g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  g.closePath();
  const lin = g.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
  lin.addColorStop(0, mescola(base, '#ffffff', 0.55));
  lin.addColorStop(0.45, base);
  lin.addColorStop(1, mescola(base, '#000000', 0.6));
  g.fillStyle = lin; g.fill();
  // pieghe: raggi chiari e scuri alternati sulla gonna
  g.save(); g.clip();
  for (let i = 0; i < denti; i++) {
    const a = (i + 0.5) / denti * Math.PI * 2;
    const luce = 0.5 + 0.5 * Math.cos(a + Math.PI * 0.75); // luce da in alto a sinistra
    g.strokeStyle = `rgba(0,0,0,${0.12 + 0.2 * (1 - luce)})`; g.lineWidth = d * 0.018;
    g.beginPath(); g.moveTo(cx + Math.cos(a) * R * 0.8, cy + Math.sin(a) * R * 0.8);
    g.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); g.stroke();
  }
  g.restore();
  // spalla arrotondata: anello lucido
  const rs = R * 0.83;
  const anello = g.createLinearGradient(cx - rs, cy - rs, cx + rs, cy + rs);
  anello.addColorStop(0, 'rgba(255,255,255,0.95)');
  anello.addColorStop(0.35, mescola(base, '#ffffff', 0.25));
  anello.addColorStop(0.7, mescola(base, '#000000', 0.35));
  anello.addColorStop(1, 'rgba(0,0,0,0.85)');
  g.strokeStyle = anello; g.lineWidth = R * 0.11;
  g.beginPath(); g.arc(cx, cy, rs, 0, Math.PI * 2); g.stroke();
  // faccia stampata
  const rf = R * 0.77;
  g.save();
  g.beginPath(); g.arc(cx, cy, rf, 0, Math.PI * 2); g.clip();
  if (typeof faccia === 'function') {
    g.translate(cx - rf, cy - rf); g.scale(rf * 2 / 512, rf * 2 / 512); faccia(g, 512);
    g.setTransform(1, 0, 0, 1, 0, 0);
  } else {
    const w = rf * 2 * Math.min(1.3, proporzioniBandiera(faccia));
    if (!disegnaBandiera(g, faccia, cx - w / 2, cy - rf, w, rf * 2)) { g.fillStyle = base; g.fillRect(cx - rf, cy - rf, rf * 2, rf * 2); }
  }
  g.restore();
  g.save();
  g.beginPath(); g.arc(cx, cy, rf, 0, Math.PI * 2); g.clip();
  // leggera bombatura: bordi più scuri
  const cupola = g.createRadialGradient(cx - rf * 0.2, cy - rf * 0.25, rf * 0.2, cx, cy, rf);
  cupola.addColorStop(0, 'rgba(255,255,255,0.10)'); cupola.addColorStop(0.75, 'rgba(0,0,0,0)'); cupola.addColorStop(1, 'rgba(0,0,0,0.35)');
  g.fillStyle = cupola; g.fillRect(cx - rf, cy - rf, rf * 2, rf * 2);
  // riflesso della vernice lucida
  const lux = g.createLinearGradient(cx - rf, cy - rf, cx, cy);
  lux.addColorStop(0, 'rgba(255,255,255,0.55)'); lux.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = lux;
  g.beginPath(); g.ellipse(cx - rf * 0.3, cy - rf * 0.38, rf * 0.62, rf * 0.3, -Math.PI / 5, 0, Math.PI * 2); g.fill();
  g.restore();
  // bordo sottile fra faccia e spalla
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = Math.max(1, d * 0.012);
  g.beginPath(); g.arc(cx, cy, rf, 0, Math.PI * 2); g.stroke();
  g.restore();
}

/**
 * Canvas quadrato con l'icona del tappo. lato in pixel CSS; disegna a risoluzione doppia
 * per schermi nitidi (il canvas ha già style.width/height = lato).
 */
export function iconaTappo(faccia, lato = 48, opzioni = {}) {
  const k = opzioni.nitidezza ?? Math.min(3, Math.max(2, (typeof devicePixelRatio !== 'undefined' && devicePixelRatio) || 2));
  const cv = document.createElement('canvas');
  cv.width = cv.height = Math.round(lato * k);
  cv.style.width = cv.style.height = `${lato}px`;
  const g = cv.getContext('2d');
  const d = cv.width * (opzioni.ombra === false ? 1 : 0.9);
  const disegna = () => {
    g.clearRect(0, 0, cv.width, cv.height);
    disegnaIconaTappo(g, faccia, cv.width / 2, cv.width / 2 - (opzioni.ombra === false ? 0 : cv.width * 0.02), d, opzioni);
  };
  disegna();
  // se la bandiera vera arriva dopo, l'icona si ridisegna da sola nello stesso canvas
  if (typeof faccia === 'string' && haBandieraVera(faccia) && !bandieraVeraPronta(faccia)) caricaBandiera(faccia).then((ok) => ok && disegna());
  return cv;
}

const cacheIcone = new Map();
/**
 * Data URL dell'icona (per <img src>), in cache per codice e lato. Solo per i codici con bandiera.
 * Se la bandiera vera non è ancora pronta ritorna l'icona stilizzata e ne avvia il caricamento:
 * con suBandieraPronta() si può aggiornare l'immagine quando arriva.
 */
export function iconaTappoURL(codice, lato = 48, opzioni = {}) {
  const c = String(codice).toUpperCase();
  const chiave = `${c}|${lato}|${opzioni.ombra !== false}|${bandieraVeraPronta(c) ? 'v' : 's'}`;
  if (!cacheIcone.has(chiave)) cacheIcone.set(chiave, iconaTappo(c, lato, opzioni).toDataURL('image/png'));
  return cacheIcone.get(chiave);
}

// Nel browser, a riposo, si caricano in anticipo le bandiere vere degli stati (il set più usato):
// così menu e icone le trovano già pronte. Gli altri set si caricano quando servono.
if (typeof window !== 'undefined' && typeof Image !== 'undefined') {
  const precarica = () => caricaBandiere(STATI.map((s) => s.codice));
  if (typeof requestIdleCallback === 'function') requestIdleCallback(precarica, { timeout: 3000 });
  else setTimeout(precarica, 500);
}
