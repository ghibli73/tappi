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
    riproduci(clip, { mesh, velocita = 0.35, attesaIniziale = 0.4, attesaFinale = 1.0 } = {}) {
      if (!clip) return Promise.resolve();
      this.ferma();
      return new Promise((fine) => { play = { clip, mesh, velocita, t: -attesaIniziale, coda: attesaFinale, i: 0, fine }; this.passo(0); });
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
      if (play.t >= durata + play.coda) { const f2 = play.fine; play = null; f2(); }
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
