// Zeitlogik der Rallye. Rein: kein DOM, keine eigene Uhr — "jetzt" kommt immer von außen.
// Die Feier ist im Dezember, also Winterzeit (MEZ, UTC+01:00).

const ZONE = '+01:00';

// Feste Phasen laut Takt: [von, bis, phase, schritt]
const TAKT = [
  ['10:00', '10:15', 'auslosen', null],
  ['10:15', '10:35', 'anmarsch', 0],
  ['10:35', '10:50', 'station', 0],
  ['10:50', '11:00', 'weg', 1],
  ['11:00', '11:15', 'station', 1],
  ['11:15', '11:25', 'weg', 2],
  ['11:25', '11:40', 'station', 2],
  ['11:40', '12:00', 'lagerhalle', null],
];

const MINUTE = 60000;
const berlinFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit',
});

// Datum in Europe/Berlin als JJJJ-MM-TT, unabhängig von Gebietsschema-Daten.
function berlinDatum(d) {
  const teil = {};
  for (const { type, value } of berlinFormat.formatToParts(d)) teil[type] = value;
  return `${teil.year}-${teil.month}-${teil.day}`;
}

function zeitpunkt(tag, hhmm) {
  return new Date(`${tag}T${hhmm}:00${ZONE}`);
}

// Team mit Startstation n läuft n, n+1, n+2 (Ring über 9 Stationen).
export function stationenFuerTeam(start) {
  return [start, (start % 9) + 1, ((start + 1) % 9) + 1];
}

export function ablauf(tag) {
  return TAKT.map(([von, bis, phase, schritt]) => ({
    von: zeitpunkt(tag, von),
    bis: zeitpunkt(tag, bis),
    phase,
    schritt,
  }));
}

function restMinuten(bis, t) {
  return Math.max(0, Math.ceil((bis.getTime() - t) / MINUTE));
}

// Am Feiertag (Datum in Europe/Berlin) gilt die echte Uhr, danach ist alles vorbei.
// Vor dem Feiertag Probemodus: virtuelle Zeit = 10:00 am Feiertag + (jetzt − probeBeginn) × faktor.
export function stand(jetzt, tag, { probeBeginn, faktor = 1 } = {}) {
  const datum = berlinDatum(jetzt);
  if (datum > tag) return { phase: 'danach', schritt: null, restMin: 0, probe: false };
  const probe = datum !== tag;
  const phasen = ablauf(tag);
  const beginn = phasen[0].von.getTime();
  const t = probe
    ? beginn + (jetzt.getTime() - (probeBeginn ?? jetzt).getTime()) * faktor
    : jetzt.getTime();

  if (t < beginn) {
    return { phase: 'vorher', schritt: null, restMin: restMinuten(phasen[0].von, t), probe };
  }
  const p = phasen.find(x => t >= x.von.getTime() && t < x.bis.getTime());
  if (!p) return { phase: 'danach', schritt: null, restMin: 0, probe };
  return { phase: p.phase, schritt: p.schritt, restMin: restMinuten(p.bis, t), probe };
}
