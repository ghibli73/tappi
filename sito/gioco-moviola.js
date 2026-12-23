// gioco-moviola.js — moviola al rallentatore e video da condividere (thread gameplay).
// Durante ogni tiro registra posizione e rotazione di tutti i tappi in pista (un fotogramma per passo).
// Tiene l'ultimo tiro e il più spettacolare della mano (in base agli eventi del tabellone).
// riproduci() rimette i tappi nelle posizioni registrate al rallentatore; video() registra la stessa
// riproduzione dal canvas (MediaRecorder) e restituisce un Blob mp4 o webm.

const PESI = { jackpot: 8, perfetto: 6, carambola: 5, bocciata: 5, cappotto: 4, fascia3: 3, sorpasso: 2, autogol: 2, rimbalzo: 1, sponda: 1, scontro: 1 };

export function punteggioEventi(eventi = []) {
  return eventi.reduce((s, e) => s + (PESI[e?.tipo] ?? 0) + (e?.grande ? 2 : 0), 0);
}

export function creaMoviola() {
  let reg = null;          // registrazione in corso
  let ultima = null, migliore = null;
  let play = null;         // riproduzione in corso

  return {
    get ultima() { return ultima; },
    get migliore() { return migliore; },
    get inRiproduzione() { return !!play; },

    /** Nuova mano: si butta via il "più bello" (i tappi delle mani passate non sono più in pista). */
    azzera() { reg = null; ultima = null; migliore = null; },

    /** Inizio del tiro: attivo = id del tappo lanciato. */
    inizia(attivo, info = {}) { reg = { attivo, info, t: 0, fotogrammi: [] }; },

    /** Un passo del ciclo: tappi = [{id, mesh}] */
    registra(dt, tappi) {
      if (!reg) return;
      reg.t += dt;
      if (reg.fotogrammi.length > 1800) return; // al massimo ~30 s
      const s = [];
      for (const t of tappi) {
        if (!t.mesh) continue;
        const p = t.mesh.position, q = t.mesh.quaternion;
        s.push([t.id, p.x, p.y, p.z, q.x, q.y, q.z, q.w, t.mesh.visible ? 1 : 0]);
      }
      reg.fotogrammi.push({ t: reg.t, s });
    },

    /** Fine del tiro: eventi = quelli riconosciuti dal tabellone. */
    fine(eventi = [], info = {}) {
      if (!reg || reg.fotogrammi.length < 4) { reg = null; return null; }
      const clip = { ...reg, info: { ...reg.info, ...info }, punteggio: punteggioEventi(eventi), eventi: eventi.map((e) => e.tipo) };
      reg = null;
      ultima = clip;
      if (!migliore || clip.punteggio >= migliore.punteggio) migliore = clip;
      return clip;
    },

    /**
     * Rimette in scena una registrazione. mesh(id) -> Object3D. velocita 0.35 = rallentatore.
     * Ritorna una Promise che si risolve alla fine (o con ferma()).
     */
    riproduci(clip, { mesh, velocita = 0.35, attesaIniziale = 0.4, attesaFinale = 1.0, aOgniPasso = null } = {}) {
      if (!clip) return Promise.resolve();
      this.ferma();
      return new Promise((fine) => { play = { clip, mesh, velocita, t: -attesaIniziale, coda: attesaFinale, i: 0, fine, aOgniPasso }; this.passo(0); });
    },

    /** Da chiamare a ogni fotogramma del ciclo mentre è in riproduzione. */
    passo(dt) {
      if (!play) return;
      const { clip } = play;
      play.t += dt * play.velocita;
      const f = clip.fotogrammi;
      const durata = f[f.length - 1].t;
      const t = Math.max(0, Math.min(play.t, durata));
      while (play.i < f.length - 2 && f[play.i + 1].t < t) play.i++;
      const a = f[play.i], b = f[Math.min(play.i + 1, f.length - 1)];
      const k = b.t > a.t ? Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))) : 0;
      const inB = new Map(b.s.map((r) => [r[0], r]));
      for (const ra of a.s) {
        const m = play.mesh(ra[0]); if (!m) continue;
        const rb = inB.get(ra[0]) || ra;
        m.visible = !!(k < 0.5 ? ra[8] : rb[8]);
        m.position.set(ra[1] + (rb[1] - ra[1]) * k, ra[2] + (rb[2] - ra[2]) * k, ra[3] + (rb[3] - ra[3]) * k);
        m.quaternion.set(ra[4], ra[5], ra[6], ra[7]);
        if (k > 0) { const qb = m.quaternion.clone().set(rb[4], rb[5], rb[6], rb[7]); m.quaternion.slerp(qb, k); }
      }
      try { play.aOgniPasso?.(play.t, durata, clip); } catch (e) { console.error(e); }
      if (play && play.t >= durata + play.coda) { const f2 = play.fine; play = null; f2(); }
    },

    ferma() { if (play) { const f = play.fine; play = null; f(); } },

    /** Registra in video la riproduzione: canvas del renderer, ritorna { blob, estensione } o null. */
    async video(canvas, clip, opz = {}) {
      if (typeof MediaRecorder !== 'function' || !canvas?.captureStream) return null;
      const tipi = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
      const tipo = tipi.find((t) => MediaRecorder.isTypeSupported?.(t));
      if (!tipo) return null;
      const flusso = canvas.captureStream(30);
      const rec = new MediaRecorder(flusso, { mimeType: tipo, videoBitsPerSecond: 4_000_000 });
      const pezzi = [];
      rec.ondataavailable = (e) => { if (e.data?.size) pezzi.push(e.data); };
      const finito = new Promise((r) => { rec.onstop = r; });
      rec.start(250);
      await this.riproduci(clip, opz);
      rec.stop();
      await finito;
      flusso.getTracks().forEach((t) => t.stop());
      const mime = tipo.split(';')[0];
      return { blob: new Blob(pezzi, { type: mime }), estensione: mime === 'video/mp4' ? 'mp4' : 'webm' };
    },
  };
}

// ---------------------------------------------------------------- Reel verticale (9:16) per Instagram
// Compone a ogni fotogramma il canvas 3D ritagliato in verticale con le scritte (logo, giocatore, camera,
// rallentatore, distanza, evento), aggiunge l'audio del gioco e registra un mp4 (o webm dove l'mp4 non c'è).
const NOMI_EVENTI = { jackpot: 'JACKPOT!', perfetto: 'PERFETTO!', carambola: 'CARAMBOLA!', bocciata: 'BOCCIATA!', cappotto: 'CAPPOTTO!',
  fascia3: '3 PUNTI!', sorpasso: 'SORPASSO!', autogol: 'AUTOGOL!', rimbalzo: 'RIMBALZO!', sponda: 'DI SPONDA!', scontro: 'SCONTRO!' };
export const nomeEvento = (tipi = []) => { for (const k of Object.keys(NOMI_EVENTI)) if (tipi.includes(k)) return NOMI_EVENTI[k]; return ''; };

export function creaReel({ sorgente, larghezza = 1080, altezza = 1920, logo, audio, semplice = false } = {}) {
  const c = document.createElement('canvas'); c.width = larghezza; c.height = altezza;
  const g = c.getContext('2d');
  const W = larghezza, H = altezza, u = W / 1080;
  let img = null; if (logo) { img = new Image(); img.src = logo; }
  const testo = (t, x, y, px, { colore = '#fff', allinea = 'center', font = '"Lilita One",Impact,sans-serif', ombra = true, contorno = 0 } = {}) => {
    g.font = `${px * u}px ${font}`; g.textAlign = allinea; g.textBaseline = 'middle';
    if (contorno) { g.lineWidth = contorno * u; g.strokeStyle = '#1d1a17'; g.lineJoin = 'round'; g.strokeText(t, x, y); }
    if (ombra) { g.fillStyle = '#0009'; g.fillText(t, x + 3 * u, y + 5 * u); }
    g.fillStyle = colore; g.fillText(t, x, y);
  };
  const targa = (x, y, w, h, fondo, bordo) => {
    g.fillStyle = fondo; g.strokeStyle = bordo; g.lineWidth = 6 * u;
    g.beginPath(); g.roundRect(x, y, w, h, 22 * u); g.fill(); g.stroke();
  };
  /** Disegna un fotogramma. stato = { fase:'apertura'|'moviola'|'chiusura', k (0..1 della fase), info, camera, evento } */
  function disegna(stato) {
    const s = sorgente;
    // 3D ritagliato "a riempire" in 9:16
    const rs = s.width / s.height, rd = W / H;
    let sw = s.width, sh = s.height, sx = 0, sy = 0;
    if (rs > rd) { sw = s.height * rd; sx = (s.width - sw) / 2; } else { sh = s.width / rd; sy = (s.height - sh) / 2; }
    try { g.drawImage(s, sx, sy, sw, sh, 0, 0, W, H); } catch { g.fillStyle = '#3a2412'; g.fillRect(0, 0, W, H); }
    const { info = {}, fase, k = 0 } = stato;
    if (semplice) {
      // video del gioco: solo le immagini e, a tappi fermi, la misura del tappo più vicino al muro
      if (stato.misura) {
        const a = Math.min(1, stato.kMisura ?? 1);
        g.globalAlpha = a;
        const k = (W / 700) / u; // nel video semplice la targa si misura sulla larghezza del video
        g.font = `${44 * k * u}px "Lilita One",Impact,sans-serif`;
        const t = stato.misura, w = g.measureText(t).width + 60 * k * u, h = 80 * k * u, x = (W - w) / 2, y = H - h - 90 * k * u;
        targa(x, y, w, h, '#f6edd6', '#c8221d');
        testo(t, W / 2, y + h / 2 + 2 * u, 44 * k, { colore: '#1d1a17', ombra: false });
        g.globalAlpha = 1;
      }
      return;
    }
    // sfumature sopra e sotto per leggere le scritte
    let gr = g.createLinearGradient(0, 0, 0, 360 * u); gr.addColorStop(0, '#000a'); gr.addColorStop(1, '#0000'); g.fillStyle = gr; g.fillRect(0, 0, W, 360 * u);
    gr = g.createLinearGradient(0, H - 520 * u, 0, H); gr.addColorStop(0, '#0000'); gr.addColorStop(1, '#000c'); g.fillStyle = gr; g.fillRect(0, H - 520 * u, W, 520 * u);
    // logo e marchio
    if (img?.complete) g.drawImage(img, 48 * u, 64 * u, 130 * u, 130 * u);
    testo('TAPPI', 196 * u, 132 * u, 92, { allinea: 'left', colore: '#fff6de', contorno: 10 });
    if (fase === 'moviola') {
      // REC + titolo (IN DIRETTA / MOVIOLA ×0,35) e nome della camera, sotto il marchio
      const tit = stato.titolo || 'MOVIOLA ×0,35';
      g.font = `800 ${38 * u}px Nunito,sans-serif`;
      const lw = g.measureText(tit).width + 96 * u;
      g.fillStyle = '#000b'; g.beginPath(); g.roundRect(48 * u, 226 * u, lw, 64 * u, 32 * u); g.fill();
      g.fillStyle = (performance.now() / 500 | 0) % 2 ? '#ff3b30' : '#ff3b3066'; g.beginPath(); g.arc(84 * u, 258 * u, 14 * u, 0, Math.PI * 2); g.fill();
      testo(tit, 116 * u, 259 * u, 38, { allinea: 'left', font: '800 Nunito,sans-serif', ombra: false });
      if (stato.camera) testo(stato.camera, 56 * u, 330 * u, 36, { allinea: 'left', colore: '#ffd84a' });
      // giocatore
      if (info.nome) { targa(48 * u, H - 330 * u, W - 96 * u, 120 * u, '#f6edd6', '#c8221d'); testo(info.nome.toUpperCase(), W / 2, H - 270 * u, 62, { colore: '#1d1a17', ombra: false }); }
      if (stato.evento) { const sc = 1 + Math.max(0, 0.25 - (stato.tEvento || 0)) * 2; g.save(); g.translate(W / 2, H * 0.62); g.scale(sc, sc); testo(stato.evento, 0, 0, 120, { colore: '#ffd84a', contorno: 14 }); g.restore(); }
    }
    if (fase === 'apertura' || fase === 'chiusura') {
      const a = fase === 'apertura' ? Math.min(1, (1 - k) * 3) : Math.min(1, k * 3);
      g.fillStyle = `rgba(20,10,4,${0.75 * a})`; g.fillRect(0, 0, W, H);
      g.globalAlpha = a;
      if (fase === 'apertura') {
        testo('TIRO DI', W / 2, H * 0.42, 70, { colore: '#e9b44c' });
        testo((info.nome || '').toUpperCase(), W / 2, H * 0.5, 120, { colore: '#fff6de', contorno: 12 });
      } else {
        if (info.testoDistanza) { targa(W * 0.12, H * 0.36, W * 0.76, 230 * u, '#0d4f7a', '#f6edd6'); testo(info.testoDistanza, W / 2, H * 0.36 + 115 * u, 110, { colore: '#fff6de' }); }
        testo(info.evento || 'DAL MURO', W / 2, H * 0.53, 84, { colore: '#ffd84a', contorno: 12 });
        testo('Gioca anche tu a TAPPI', W / 2, H * 0.62, 48, { font: '800 Nunito,sans-serif' });
      }
      g.globalAlpha = 1;
    }
  }
  /** Registra: esegui(disegnaFotogramma) deve far partire la sequenza e risolversi alla fine. */
  async function registra(esegui) {
    if (typeof MediaRecorder !== 'function' || !c.captureStream) return null;
    const tipi = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
    const tipo = tipi.find((t) => MediaRecorder.isTypeSupported?.(t));
    if (!tipo) return null;
    const v = c.captureStream(30);
    let dest = null;
    try { if (audio?.ctx && audio?.uscita) { dest = audio.ctx.createMediaStreamDestination(); audio.uscita.connect(dest); } } catch { dest = null; }
    const flusso = new MediaStream([...v.getVideoTracks(), ...(dest ? dest.stream.getAudioTracks() : [])]);
    const rec = new MediaRecorder(flusso, { mimeType: tipo, videoBitsPerSecond: 8_000_000 });
    const pezzi = []; rec.ondataavailable = (e) => { if (e.data?.size) pezzi.push(e.data); };
    const finito = new Promise((r) => { rec.onstop = r; });
    rec.start(250);
    try { await esegui(disegna); } finally {
      rec.stop(); await finito;
      flusso.getTracks().forEach((t) => t.stop());
      try { if (dest) audio.uscita.disconnect(dest); } catch {}
    }
    const mime = tipo.split(';')[0];
    return { blob: new Blob(pezzi, { type: mime }), estensione: mime === 'video/mp4' ? 'mp4' : 'webm', mp4: mime === 'video/mp4' };
  }
  return { canvas: c, disegna, registra };
}
