// Hülle um localStorage: übersteht privaten Modus und volle Speicher still.
// Team kommt bevorzugt aus der Adresse (#<teamkey>), sonst aus dem Speicher.
// Das gespeicherte Team trägt sein Datum: am Feiertag gilt ein Team aus dem Probelauf nicht mehr.
import { TEAMS, KONFIG } from './daten.js';

const PREFIX = 'rallye2026:';
const ZEICHEN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

// Schon der Zugriff auf globalThis.localStorage kann im privaten Modus werfen.
function standardSpeicher() {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

/** '#komet' → 5; alles andere (unbekannt, leer, mit Anhang) → null. */
export function teamAusHash(hash) {
  if (typeof hash !== 'string') return null;
  const m = /^#([A-Za-z]+)$/.exec(hash);
  if (!m) return null;
  const i = TEAMS.findIndex(t => t.key === m[1].toLowerCase());
  return i === -1 ? null : i;
}

function neueId() {
  // 62 Zeichen: Ablehnung oberhalb 248 vermeidet Schieflage.
  let id = '';
  const puffer = new Uint8Array(32);
  while (id.length < 16) {
    globalThis.crypto.getRandomValues(puffer);
    for (const b of puffer) {
      if (b < 248 && id.length < 16) id += ZEICHEN[b % 62];
    }
  }
  return id;
}

/** Kalendertag in Berlin als 'JJJJ-MM-TT'. */
export function berlinerDatum(d = new Date()) {
  const w = {};
  for (const t of new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(d)) w[t.type] = t.value;
  return `${w.year}-${w.month}-${w.day}`;
}

const gueltigesTeam = (v) => (Number.isInteger(v) && v >= 0 && v < TEAMS.length ? v : null);

/**
 * Liefert die Speicherfunktionen über einem Speicher-Objekt (getItem/setItem).
 * Ohne Argument: localStorage, bei jedem Zugriff neu und abgesichert geholt.
 */
export function mitSpeicher(speicher) {
  const holen = arguments.length === 0 ? standardSpeicher : () => speicher;
  let idSitzung = null;

  function lies(k) {
    try {
      const roh = holen()?.getItem(PREFIX + k);
      return roh == null ? null : JSON.parse(roh);
    } catch { return null; }
  }

  function schreib(k, v) {
    try { holen()?.setItem(PREFIX + k, JSON.stringify(v)); } catch { /* still */ }
  }

  function geraeteId() {
    if (idSitzung) return idSitzung;
    const gespeichert = lies('geraeteId');
    if (typeof gespeichert === 'string' && /^[A-Za-z0-9]{16}$/.test(gespeichert)) return (idSitzung = gespeichert);
    idSitzung = neueId();
    schreib('geraeteId', idSitzung);
    return idSitzung;
  }

  function teamMerken(i, heute = berlinerDatum()) { schreib('team', { team: i, datum: heute }); }

  function gemerktesTeam(hash = aktuellerHash(), heute = berlinerDatum()) {
    const ausHash = teamAusHash(hash);
    if (ausHash !== null) return ausHash;
    const g = lies('team');
    // alte Form (nur die Zahl) oder { team, datum }
    const team = g !== null && typeof g === 'object' ? g.team : g;
    const datum = g !== null && typeof g === 'object' ? g.datum : null;
    if (heute === KONFIG.datum && datum !== heute) return null;  // Team aus dem Probelauf
    return gueltigesTeam(team);
  }

  return { lies, schreib, geraeteId, teamMerken, gemerktesTeam };
}

function aktuellerHash() {
  try { return globalThis.location?.hash ?? ''; } catch { return ''; }
}

export const { lies, schreib, geraeteId, teamMerken, gemerktesTeam } = mitSpeicher();
