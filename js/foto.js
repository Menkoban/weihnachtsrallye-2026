// Beweisfoto: verkleinern (längste Kante ≤ 1600 px, JPEG 0,8) und hochladen.
import { anSkript } from './schiedsrichter.js';

/** Zielmaße mit längster Kante höchstens `max`; kleinere Bilder bleiben. */
export function zielGroesse(w, h, max = 1600) {
  const lang = Math.max(w, h);
  if (lang <= max) return { w, h };
  const f = max / lang;
  return { w: Math.max(1, Math.round(w * f)), h: Math.max(1, Math.round(h * f)) };
}

/** Die echten Browser-Bausteine; in Tests wird eine Attrappe übergeben. */
function browserUmgebung() {
  const g = globalThis;
  return {
    createImageBitmap: typeof g.createImageBitmap === 'function' ? g.createImageBitmap.bind(g) : null,
    OffscreenCanvas: typeof g.OffscreenCanvas === 'function' ? g.OffscreenCanvas : null,
    // <img> dreht nach EXIF (WebKit seit iOS 13.4, Chromium, Firefox).
    async ladeImg(file) {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.src = url;
      try { await img.decode(); } catch { URL.revokeObjectURL(url); throw new Error('bild'); }
      return { quelle: img, fertig: () => URL.revokeObjectURL(url) };
    },
    neueCanvas(w, h) {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      return c;
    },
  };
}

async function dekodieren(file, u) {
  if (u.createImageBitmap) {
    try {
      const bm = await u.createImageBitmap(file, { imageOrientation: 'from-image' });
      return { quelle: bm, fertig: () => bm.close?.() };
    } catch { /* weiter mit <img> */ }
  }
  return u.ladeImg(file);
}

async function zeichnenUndKodieren(quelle, w, h, u) {
  if (u.OffscreenCanvas) {
    const c = new u.OffscreenCanvas(w, h);
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.drawImage(quelle, 0, 0, w, h);
      return c.convertToBlob({ type: 'image/jpeg', quality: 0.8 });
    }
  }
  const c = u.neueCanvas(w, h);
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('bild');
  ctx.drawImage(quelle, 0, 0, w, h);
  return new Promise(ja => c.toBlob(ja, 'image/jpeg', 0.8));
}

/**
 * Verkleinert ein Foto auf ≤ 1600 px und liefert ein JPEG (0,8); sonst Error('bild').
 * `u` nur für Tests: Attrappe der Browser-Bausteine.
 */
export async function verkleinern(file, u = browserUmgebung()) {
  const { quelle, fertig } = await dekodieren(file, u);
  try {
    const { w, h } = zielGroesse(quelle.naturalWidth || quelle.width, quelle.naturalHeight || quelle.height);
    const blob = await zeichnenUndKodieren(quelle, w, h, u);
    if (!blob || blob.type !== 'image/jpeg') throw new Error('bild');
    return blob;
  } finally {
    fertig();
  }
}

/** Blob → reines base64 (ohne „data:“-Präfix); läuft im Browser und in Node. */
export async function blobZuBase64(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const STUECK = 0x8000;
  let bin = '';
  for (let i = 0; i < bytes.length; i += STUECK) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + STUECK));
  }
  return btoa(bin);
}

/** Lädt das Foto hoch; wirft Error('netz'|'zeitlimit'|'antwort'|<Fehlertext des Skripts>). */
export async function hochladen({ url, team, station, geraeteId, blob, fetchFn = fetch, zeitlimitMs = 60000 }) {
  const bildBase64 = await blobZuBase64(blob);
  await anSkript({
    url,
    daten: { aktion: 'foto', team, station, geraeteId, bildBase64, mime: 'image/jpeg' },
    fetchFn,
    zeitlimitMs,
  });
}
