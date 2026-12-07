// Orga-Überblick: wo stehen die Teams laut ihrer Beweisfotos? (reine Logik, kein DOM)
// Quelle ist allein die Antwort von aktion 'ueberblick' – keine Standorte von Personen.
import { TEAMS, STATIONEN, ORTE } from './daten.js';
import { stationenFuerTeam } from './takt.js';

const ABSTAND_PX = 30; // Mindestabstand der Marker-Mitten, wenn mehrere am selben Ort stehen

/** Hat die Antwort die erwartete Form {teams:[{team:0–8, stationen:[{nr:1–9, anzahl, zuletzt, zuletztMs}]}]}? */
export function ueberblickGueltig(r) {
  if (!r || !Array.isArray(r.teams)) return false;
  return r.teams.every((t) => t && Number.isInteger(t.team) && t.team >= 0 && t.team < TEAMS.length
    && Array.isArray(t.stationen)
    && t.stationen.every((s) => s && Number.isInteger(s.nr) && s.nr >= 1 && s.nr <= STATIONEN.length
      && Number.isInteger(s.anzahl) && s.anzahl >= 0
      && (s.zuletzt === null || /^\d{2}:\d{2}$/.test(s.zuletzt))
      && (s.zuletztMs === null || Number.isFinite(s.zuletztMs))));
}

function stationenVon(teams, i) {
  return teams.find((t) => t.team === i)?.stationen ?? [];
}

// Jüngstes Foto nach Zeitpunkt (zuletztMs, also mit Datum); gleich → spätere Station der eigenen Runde.
function juengste(stationen, runde) {
  let beste = null;
  for (const s of stationen) {
    if (!(s.anzahl > 0) || !s.zuletzt || !Number.isFinite(s.zuletztMs)) continue;
    const rang = [s.zuletztMs, runde.indexOf(s.nr), s.nr];
    if (!beste || vergleiche(rang, beste.rang) > 0) beste = { s, rang };
  }
  return beste?.s ?? null;
}

function vergleiche(a, b) {
  for (let i = 0; i < a.length; i++) {
    if (a[i] < b[i]) return -1;
    if (a[i] > b[i]) return 1;
  }
  return 0;
}

// n Marker am selben Ort: auf einem Kreis verteilt, Nachbarn mindestens ABSTAND_PX auseinander.
function versatz(k, n) {
  if (n <= 1) return [0, 0];
  const radius = Math.max(ABSTAND_PX / 2, ABSTAND_PX / (2 * Math.sin(Math.PI / n)));
  const winkel = -Math.PI / 2 + (2 * Math.PI * k) / n;
  return [Math.round(radius * Math.cos(winkel)), Math.round(radius * Math.sin(winkel))];
}

/**
 * Ein Eintrag je Team: {team, nr|null, zuletzt|null, ort:{lat,lng}, text, versatz:[dx,dy]}.
 * Ohne Foto steht das Team an der Bergkirche.
 */
export function teamOrte(teams) {
  const orte = TEAMS.map((t, i) => {
    const s = juengste(stationenVon(teams, i), stationenFuerTeam(t.start));
    if (!s) {
      return { team: i, nr: null, zuletzt: null, text: `${t.name} · noch kein Foto`,
        ort: { lat: ORTE.bergkirche.lat, lng: ORTE.bergkirche.lng } };
    }
    const st = STATIONEN[s.nr - 1];
    return { team: i, nr: s.nr, zuletzt: s.zuletzt, text: `${t.name} · Station ${s.nr} · seit ${s.zuletzt}`,
      ort: { lat: st.lat, lng: st.lng } };
  });
  const gruppen = new Map();
  for (const o of orte) {
    const g = gruppen.get(o.nr) ?? [];
    g.push(o);
    gruppen.set(o.nr, g);
  }
  for (const g of gruppen.values()) g.forEach((o, k) => { o.versatz = versatz(k, g.length); });
  return orte;
}

/** Tabelle Team × eigene drei Stationen: {team, zellen:[{nr, text:'✓ 10:42'|'–', erledigt}], fotos}. */
export function tabellenZeilen(teams) {
  return TEAMS.map((t, i) => {
    const stationen = stationenVon(teams, i);
    const zellen = stationenFuerTeam(t.start).map((nr) => {
      const s = stationen.find((x) => x.nr === nr);
      const erledigt = !!s && s.anzahl > 0;
      return { nr, text: erledigt ? `✓ ${s.zuletzt ?? ''}`.trim() : '–', erledigt };
    });
    const fotos = stationen.reduce((summe, s) => summe + (Number(s.anzahl) || 0), 0);
    return { team: i, zellen, fotos };
  });
}
