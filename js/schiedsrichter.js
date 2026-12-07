// Verbindung zum Apps-Script-Schiedsrichter.
// POST mit Text-Body und OHNE headers-Objekt → kein CORS-Preflight.

/**
 * Schickt `daten` als JSON an das Skript und liefert die Antwort bei ok:true.
 * Fehler: 'zeitlimit', 'netz', 'antwort' oder der Fehlertext des Skripts.
 */
export async function anSkript({ url, daten, fetchFn = fetch, zeitlimitMs }) {
  const abbruch = new AbortController();
  let uhr;
  const zeitlimit = new Promise((_, nein) => {
    uhr = setTimeout(() => { abbruch.abort(); nein(new Error('zeitlimit')); }, zeitlimitMs);
  });
  try {
    const anfrage = (async () => {
      let res;
      try {
        res = await fetchFn(url, { method: 'POST', body: JSON.stringify(daten), signal: abbruch.signal });
      } catch {
        throw new Error(abbruch.signal.aborted ? 'zeitlimit' : 'netz');
      }
      let json;
      try { json = JSON.parse(await res.text()); } catch {
        throw new Error(abbruch.signal.aborted ? 'zeitlimit' : 'antwort');
      }
      if (!json || typeof json !== 'object') throw new Error('antwort');
      if (json.ok !== true) throw new Error(typeof json.fehler === 'string' && json.fehler ? json.fehler : 'antwort');
      return json;
    })();
    return await Promise.race([anfrage, zeitlimit]);
  } finally {
    clearTimeout(uhr);
  }
}

const VERSUCHE = 3;

/**
 * Lost ein Team aus (dasselbe Gerät bekommt immer dasselbe Team).
 * Google lässt einzelne Anfragen hängen (Lasttest 07.12.2026: etwa jede zehnte). Deshalb
 * bis zu drei Versuche, jeder mit einem Drittel von zeitlimitMs. Wiederholen ist sicher:
 * dieselbe Geräte-Kennung wird im Skript nie doppelt gezählt.
 */
export async function teamAuslosen({ url, geraeteId, fetchFn = fetch, zeitlimitMs = 25000 }) {
  const daten = { aktion: 'auslosen', geraeteId };
  let json;
  for (let v = 1; ; v++) {
    try {
      json = await anSkript({ url, daten, fetchFn, zeitlimitMs: zeitlimitMs / VERSUCHE });
      break;
    } catch (e) {
      if (v >= VERSUCHE || !['zeitlimit', 'netz'].includes(e.message)) throw e;
    }
  }
  const team = json.team;
  if (!Number.isInteger(team) || team < 0 || team > 8) throw new Error('antwort');
  // Das Skript gibt den aktuellen Plan mit (null = eingebaut); fehlt er, behält das Handy seinen.
  return 'plan' in json ? { team, plan: json.plan } : { team };
}
