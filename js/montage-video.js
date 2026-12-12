// Réalisateur de vidéos : fabrication du fichier vidéo à partir de `dessiner(ctx, t)`.
// Voie principale : WebCodecs (encodeur du téléphone, H.264 de préférence) + mp4-muxer
// (vendor/) -> fichier .mp4, image après image, plus vite que la durée de la vidéo.
// Voie de secours (WebCodecs absent) : MediaRecorder sur un canvas, en temps réel.
// Pas de son : la musique se met dans Instagram / YouTube au moment de publier.
import { Muxer, ArrayBufferTarget } from '../vendor/mp4-muxer.mjs';

const CODECS = [
  ['avc1.640028', 'avc'], ['avc1.4d0028', 'avc'], ['avc1.42001f', 'avc'], ['vp09.00.10.08', 'vp9'],
];

export const encodageRapide = () => typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined' && typeof VideoEncoder.isConfigSupported === 'function';
export const encodageEnDirect = () => typeof MediaRecorder !== 'undefined' && typeof HTMLCanvasElement !== 'undefined' && !!HTMLCanvasElement.prototype.captureStream;
export const videoPossible = () => encodageRapide() || encodageEnDirect();

export const debitConseille = (l, h, fps) => Math.min(12e6, Math.max(1.5e6, Math.round(l * h * fps * 0.1)));

async function choisirCodec(l, h, fps, debit) {
  for (const [codec, muxer] of CODECS) {
    try {
      const r = await VideoEncoder.isConfigSupported({ codec, width: l, height: h, bitrate: debit, framerate: fps });
      if (r.supported) return { codec, muxer };
    } catch { /* codec inconnu de ce navigateur : suivant */ }
  }
  return null;
}

const rendreLaMain = () => new Promise((r) => setTimeout(r, 0));

/**
 * @param {{l: number, h: number, fps: number, dureeS: number, dessiner: (ctx: CanvasRenderingContext2D, t: number) => void,
 *   progression?: (part: number) => void, signal?: AbortSignal}} o
 * @returns {Promise<{blob: Blob, type: string, extension: string, methode: 'rapide'|'direct', codec: string}>}
 */
export async function fabriquerVideo(o) {
  if (encodageRapide()) {
    const debit = debitConseille(o.l, o.h, o.fps);
    const choix = await choisirCodec(o.l, o.h, o.fps, debit);
    if (choix) return fabriquerRapide(o, choix, debit);
  }
  if (encodageEnDirect()) return fabriquerEnDirect(o);
  throw new Error('ce navigateur ne sait pas fabriquer de vidéo');
}

async function fabriquerRapide({ l, h, fps, dureeS, dessiner, progression = () => {}, signal }, choix, debit) {
  const canvas = document.createElement('canvas');
  canvas.width = l; canvas.height = h;
  const ctx = canvas.getContext('2d', { alpha: false });
  const total = Math.max(1, Math.round(dureeS * fps));
  const muxer = new Muxer({ target: new ArrayBufferTarget(), video: { codec: choix.muxer, width: l, height: h, frameRate: fps }, fastStart: 'in-memory' });
  let erreur = null;
  const encodeur = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (e) => { erreur = e; },
  });
  encodeur.configure({ codec: choix.codec, width: l, height: h, bitrate: debit, framerate: fps, ...(choix.muxer === 'avc' ? { avc: { format: 'avc' } } : {}) });
  try {
    for (let i = 0; i < total; i++) {
      if (signal?.aborted) throw new DOMException('annulé', 'AbortError');
      if (erreur) throw erreur;
      dessiner(ctx, i / fps);
      const image = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / fps), duration: Math.round(1e6 / fps) });
      encodeur.encode(image, { keyFrame: i % (fps * 2) === 0 });
      image.close();
      while (encodeur.encodeQueueSize > 8) await new Promise((r) => setTimeout(r, 4));
      if (i % 6 === 0) { progression(i / total); await rendreLaMain(); }
    }
    await encodeur.flush();
    if (erreur) throw erreur;
    muxer.finalize();
  } finally {
    try { encodeur.close(); } catch { /* déjà fermé */ }
  }
  progression(1);
  return { blob: new Blob([muxer.target.buffer], { type: 'video/mp4' }), type: 'video/mp4', extension: 'mp4', methode: 'rapide', codec: choix.codec };
}

async function fabriquerEnDirect({ l, h, fps, dureeS, dessiner, progression = () => {}, signal }) {
  const canvas = document.createElement('canvas');
  canvas.width = l; canvas.height = h;
  const ctx = canvas.getContext('2d', { alpha: false });
  const mime = ['video/mp4;codecs=avc1', 'video/webm;codecs=vp9', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m));
  if (!mime) throw new Error('aucun format vidéo disponible');
  dessiner(ctx, 0);
  const flux = canvas.captureStream(fps);
  const enr = new MediaRecorder(flux, { mimeType: mime, videoBitsPerSecond: debitConseille(l, h, fps) });
  const morceaux = [];
  enr.ondataavailable = (e) => { if (e.data?.size) morceaux.push(e.data); };
  const fini = new Promise((ok) => { enr.onstop = ok; });
  enr.start(500);
  const debut = performance.now();
  await new Promise((ok, ko) => {
    const pas = () => {
      if (signal?.aborted) { ko(new DOMException('annulé', 'AbortError')); return; }
      const t = (performance.now() - debut) / 1000;
      dessiner(ctx, Math.min(t, dureeS));
      flux.getVideoTracks()[0]?.requestFrame?.();
      progression(Math.min(1, t / dureeS));
      if (t >= dureeS) ok(); else setTimeout(pas, 1000 / fps);
    };
    pas();
  }).catch((e) => { enr.state !== 'inactive' && enr.stop(); throw e; });
  enr.stop();
  await fini;
  const type = mime.split(';')[0];
  return { blob: new Blob(morceaux, { type }), type, extension: type === 'video/mp4' ? 'mp4' : 'webm', methode: 'direct', codec: mime };
}
