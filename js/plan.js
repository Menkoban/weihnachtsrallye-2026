// Plan der Rallye: welche drei Stationen jedes Team läuft und welche Texte jede Station hat.
// Das Orga-Team kann ihn im Orga-Bereich ändern (gespeichert im Google-Skript). Rein: kein DOM, kein Netz.
// Eingebaut gilt der Ring aus takt.js mit den Texten aus daten.js – immer dann, wenn nichts Gültiges da ist.
// Gleiche Regeln wie pruefePlan in skript/kern.js (gemeinsame Fälle: skript/test/planfaelle.json).
import { TEAMS, STATIONEN } from './daten.js';
import { stationenFuerTeam } from './takt.js';
import * as wege from './wege.js';

export const MAX = { aufgabe: 600, motiv: 160, gutZuWissen: 700 };
export const FELDER = ['aufgabe', 'motiv', 'gutZuWissen'];
export const UHRZEITEN = ['10:35', '11:00', '11:25'];
// Eingeplante Zeit für den Weg zwischen zwei Stationen (10:50–11:00 und 11:15–11:25).
export const WEG_EINGEPLANT_MIN = 10;

export function eingebauterPlan() {
  const texte = {};
  for (const s of STATIONEN) texte[String(s.nr)] = { aufgabe: s.aufgabe, motiv: s.motiv, gutZuWissen: s.gutZuWissen };
  return { routen: TEAMS.map((t) => stationenFuerTeam(t.start)), texte, gespeichert: null };
}

const istObjekt = (x) => !!x && typeof x === 'object' && !Array.isArray(x);

/** Fehlertext oder null. Doppelte Belegung zwischen Teams ist erlaubt (nur Warnung). */
export function planFehler(p) {
  if (!istObjekt(p)) return 'Kein Plan.';
  if (!Array.isArray(p.routen) || p.routen.length !== TEAMS.length) return 'Es braucht 9 Routen.';
  for (const [i, r] of p.routen.entries()) {
    if (!Array.isArray(r) || r.length !== 3) return `${TEAMS[i].name}: genau 3 Stationen wählen.`;
    if (!r.every((n) => Number.isInteger(n) && n >= 1 && n <= STATIONEN.length)) return `${TEAMS[i].name}: Station ungültig.`;
    if (new Set(r).size !== 3) return `${TEAMS[i].name}: eine Station kommt doppelt vor.`;
  }
  if (!istObjekt(p.texte)) return 'Texte fehlen.';
  for (const s of STATIONEN) {
    const t = p.texte[String(s.nr)];
    if (!istObjekt(t)) return `Station ${s.nr}: Texte fehlen.`;
    for (const f of FELDER) {
      if (typeof t[f] !== 'string' || t[f].trim() === '') return `Station ${s.nr}: ein Feld ist leer.`;
      if (t[f].length > MAX[f]) return `Station ${s.nr}: ein Text ist zu lang.`;
    }
  }
  return null;
}

/** Zwei oder mehr Teams zur selben Uhrzeit an derselben Station: [{schritt, uhr, station, teams}]. */
export function doppelteBelegung(plan) {
  const liste = [];
  for (let schritt = 0; schritt < 3; schritt++) {
    const je = new Map();
    plan.routen.forEach((r, team) => je.set(r[schritt], [...(je.get(r[schritt]) ?? []), team]));
    for (const [station, teams] of [...je].sort((a, b) => a[0] - b[0])) {
      if (teams.length > 1) liste.push({ schritt, uhr: UHRZEITEN[schritt], station, teams });
    }
  }
  return liste;
}

/** Wege zwischen zwei Stationen einer Route, die länger sind als eingeplant: [{team, von, nach, min}]. */
export function zuLangeWege(plan, minuten = wege.WEG_MIN ?? {}) {
  const liste = [];
  plan.routen.forEach((r, team) => {
    for (let i = 0; i < 2; i++) {
      const min = minuten[`${r[i]}-${r[i + 1]}`];
      if (Number.isFinite(min) && min > WEG_EINGEPLANT_MIN) liste.push({ team, von: r[i], nach: r[i + 1], min });
    }
  });
  return liste;
}

let aktuell = eingebauterPlan();

/** Gültiger Plan gilt (als Kopie), alles andere → eingebauter Plan. */
export function planSetzen(p) {
  aktuell = p && planFehler(p) === null ? structuredClone(p) : eingebauterPlan();
  return aktuell;
}

export function aktuellerPlan() { return aktuell; }
export function routeVon(team) { return aktuell.routen[team]; }
export function texteVon(nr) { return aktuell.texte[String(nr)]; }

const berlin = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Berlin', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit',
});

/** Am Rallyetag ab 10:00 (Berliner Zeit) wird nichts mehr geändert – wie im Skript. */
export function planGesperrt(jetzt, tag) {
  const w = {};
  for (const { type, value } of berlin.formatToParts(jetzt)) w[type] = value;
  return `${w.year}-${w.month}-${w.day}` === tag && Number(w.hour) >= 10;
}

function aufzaehlen(namen) {
  return namen.length < 2 ? namen.join('') : `${namen.slice(0, -1).join(', ')} und ${namen.at(-1)}`;
}

/** Warnsätze für den Orga-Bereich: doppelte Belegung und zu lange Wege. Speichern bleibt möglich. */
export function warnungen(plan, minuten = wege.WEG_MIN ?? {}) {
  const name = (nr) => STATIONEN[nr - 1].name;
  return [
    ...doppelteBelegung(plan).map((d) => `${d.uhr}: ${aufzaehlen(d.teams.map((i) => TEAMS[i].name))} sind ${d.teams.length > 2 ? 'alle' : 'beide'} an Station ${d.station} · ${name(d.station)}.`),
    ...zuLangeWege(plan, minuten).map((w) => `${TEAMS[w.team].name}: Weg ${name(w.von)} → ${name(w.nach)} etwa ${w.min} Min, eingeplant sind ${WEG_EINGEPLANT_MIN}.`),
  ];
}
