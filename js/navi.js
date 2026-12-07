// Navigation, rein: welcher Fußweg gilt gerade, wie weit ist es noch? Kein DOM, kein Standortdienst.
import { TEAMS, STATIONEN, ORTE } from './daten.js';
import { stationenFuerTeam } from './takt.js';
import { abstandM } from './geo.js';
import { WEGE } from './wege.js';

const zielVon = (o, name = o.name) => ({ name, lat: o.lat, lng: o.lng });

// Weg für den Takt-Stand des Teams; null, wenn gerade niemand läuft (an der Station, vor dem Abmarsch).
export function wegFuer(team, phase, schritt) {
  const t = typeof team === 'number' ? TEAMS[team] : team;
  const nrn = stationenFuerTeam(t.start);
  switch (phase) {
    case 'anmarsch':
      return { key: `kirche-${nrn[0]}`, ziel: zielVon(STATIONEN[nrn[0] - 1]) };
    case 'weg': {
      const von = nrn[schritt - 1];
      return { key: `ring-${von}`, ziel: zielVon(STATIONEN[nrn[schritt] - 1]) };
    }
    case 'lagerhalle':
    case 'danach':
      return { key: `${nrn[2]}-lagerhalle`, ziel: zielVon(ORTE.lagerhalle) };
    default:
      return null;
  }
}

// Ebene Näherung um den Punkt herum (Meter), für kurze Strecken in der Altstadt genau genug.
function eben(bezug) {
  const kx = 111320 * Math.cos((bezug.lat * Math.PI) / 180);
  const ky = 110540;
  return ([lat, lng]) => [(lng - bezug.lng) * kx, (lat - bezug.lat) * ky];
}

// Nächster Punkt auf dem Abschnitt i → i+1: Anteil f (0…1) und Abstand in Metern.
function lot(weg, i, pos) {
  const xy = eben(pos);
  const [ax, ay] = xy(weg[i]);
  const [bx, by] = xy(weg[i + 1]);
  const dx = bx - ax;
  const dy = by - ay;
  const ll = dx * dx + dy * dy;
  const f = ll === 0 ? 0 : Math.min(1, Math.max(0, -(ax * dx + ay * dy) / ll));
  return { f, abstand: Math.hypot(ax + f * dx, ay + f * dy) };
}

function naechsterAbschnitt(weg, pos) {
  let best = { i: 0, f: 0, abstand: Infinity };
  for (let i = 0; i < weg.length - 1; i++) {
    const l = lot(weg, i, pos);
    if (l.abstand < best.abstand) best = { i, ...l };
  }
  return best;
}

const punkt = ([lat, lng]) => ({ lat, lng });

export function naechsterPunktIndex(weg, pos) {
  let best = 0;
  let min = Infinity;
  weg.forEach((p, i) => {
    const d = abstandM(punkt(p), pos);
    if (d < min) { min = d; best = i; }
  });
  return best;
}

// Abstand vom Standort zur gezeichneten Linie in Metern.
export function abstandZumWeg(weg, pos) {
  if (weg.length < 2) return weg.length ? abstandM(punkt(weg[0]), pos) : Infinity;
  return naechsterAbschnitt(weg, pos).abstand;
}

// Restlänge entlang des Weges ab dem Abschnitt, der dem Standort am nächsten liegt
// (ab dem Lotpunkt auf diesem Abschnitt bis zum Ende).
export function restMeter(weg, pos) {
  if (weg.length < 2) return 0;
  const { i, f } = naechsterAbschnitt(weg, pos);
  let rest = (1 - f) * abstandM(punkt(weg[i]), punkt(weg[i + 1]));
  for (let k = i + 1; k < weg.length - 1; k++) rest += abstandM(punkt(weg[k]), punkt(weg[k + 1]));
  return rest;
}

// Anzeige „noch ca. X m bis …“: auf 10 m gerundet, nie unter 10 m.
export function rundeMeter(m) {
  return Math.max(10, Math.round(m / 10) * 10);
}

// Abseits der Linie (> 150 m, z. B. verlaufen oder ungenaues GPS) zählt die Luftlinie.
export const ABSEITS_M = 150;

// Text unter der Karte; leer, wenn kein Weg gilt oder kein Standort da ist.
export function naviText(weg, pos) {
  if (!weg || !pos) return '';
  const linie = WEGE[weg.key];
  if (!linie || abstandZumWeg(linie, pos) > ABSEITS_M) {
    return `noch ca. ${rundeMeter(abstandM(pos, weg.ziel))} m Luftlinie bis ${weg.ziel.name}`;
  }
  return `noch ca. ${rundeMeter(restMeter(linie, pos))} m bis ${weg.ziel.name}`;
}
