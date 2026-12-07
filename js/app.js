// Oberfläche: Bildschirmwechsel und Verdrahtung der Bausteine.
// Genau ein <section data-screen> ist sichtbar. Die Adresse trägt nur das Team (#komet) oder #admin;
// Schalter für Probe und Tests stehen in der Abfrage (?probe=schnell, ?zeitlimit=…, ?skript=…).
import { TEAMS, STATIONEN, ORTE, KONFIG } from './daten.js';
import { stand } from './takt.js';
import { routeVon, texteVon, planSetzen, planFehler, aktuellerPlan, eingebauterPlan, planGesperrt } from './plan.js';
import { formularBauen, formularFuellen, formularLesen, formularPruefen } from './orgaplan.js';
import { geraeteId, teamMerken, gemerktesTeam, lies, schreib } from './speicher.js';
import { teamAuslosen, anSkript } from './schiedsrichter.js';
import { verkleinern, hochladen } from './foto.js';
import { textAufFarbe } from './farbe.js';
import { karteZeigen, standortVerfolgen, standortBeenden, standortEinpassen, letzterStandort, ueberblickKarteZeigen } from './karte.js';
import { teamOrte, tabellenZeilen, ueberblickGueltig } from './ueberblick.js';
import { naviText } from './navi.js';

// ---------------------------------------------------------------- Einstellungen

const abfrage = new URLSearchParams(location.search);
const LOKAL = ['localhost', '127.0.0.1', '[::1]', '::1'].includes(location.hostname);
const EINST = {
  // Fremde Skript-Adresse nur beim lokalen Testen, damit kein Link Fotos umleiten kann.
  skriptUrl: (LOKAL && abfrage.get('skript')) || KONFIG.skriptUrl,
  zeitlimitMs: positiv(abfrage.get('zeitlimit')) ?? 25000,
  faktor: abfrage.get('probe') === 'schnell' ? 60 : 1,
};
const RUHIG = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
const PROBE_SCHLUESSEL = 'rallye2026:probeBeginn';
// Läuft als Startbildschirm-App? (iPhone: eigener, anfangs leerer Speicher)
const alsApp = () => globalThis.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;

function positiv(text) {
  const n = Number(text);
  return Number.isFinite(n) && n > 0 ? n : null;
}

// Beginn des Probelaufs: beim ersten Öffnen im Tab gemerkt, damit Neuladen weiterläuft.
function probeBeginnHolen(neu = false) {
  const jetzt = Date.now();
  if (!neu) {
    try {
      const v = Number(sessionStorage.getItem(PROBE_SCHLUESSEL));
      if (v > 0 && v <= jetzt) return new Date(v);
    } catch { /* kein Speicher: Probe beginnt bei jedem Laden neu */ }
  }
  try { sessionStorage.setItem(PROBE_SCHLUESSEL, String(jetzt)); } catch { /* still */ }
  return new Date(jetzt);
}

// ---------------------------------------------------------------- Zustand

const z = {
  team: null,            // Index in TEAMS
  bildschirm: null,
  station: null,         // gewählte Stationsnummer für Aufgabe und Foto
  datenschutzOk: lies('datenschutzOk') === true,
  datenschutzWeiter: 'foto',
  datenschutzZurueck: 'unterwegs',
  handwahlZurueck: null,
  auslosenLaeuft: false,
  // Fotos je Station: station → {station, datei, blob, url, zustand, status, art, detail}.
  // zustand: gewaehlt | laeuft | fehler | ok. Was noch nicht angekommen ist, bleibt bei seiner
  // Station liegen, auch wenn das Team weitergeht; Angekommenes wird beim Stationswechsel geleert.
  fotos: new Map(),
  kennwort: '',
  letztePhase: null,
  weg: null,             // aktueller Fußweg {key, ziel} oder null
  probeBeginn: probeBeginnHolen(),
};

const jetztStand = () => stand(new Date(), KONFIG.datum, { probeBeginn: z.probeBeginn, faktor: EINST.faktor });

// ---------------------------------------------------------------- DOM-Helfer

const $ = (sel, wurzel = document) => wurzel.querySelector(sel);
const $$ = (sel, wurzel = document) => [...wurzel.querySelectorAll(sel)];
const sektion = (name) => $(`section[data-screen="${name}"]`);
const rolle = (name, wurzel = document) => $$(`[data-rolle="${name}"]`, wurzel);
const warte = (ms) => new Promise(ja => setTimeout(ja, ms));

function text(el, inhalt) { if (el) el.textContent = inhalt; }
function rentierBild(i) { return `img/rentiere/${TEAMS[i].key}.svg`; }
function stationNamen(nr) { return `Station ${nr} · ${STATIONEN[nr - 1].name}`; }
function mapsLink({ lat, lng }) {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=walking`;
}
function minuten(n) {
  if (n < 60) return `noch ${n} Min`;
  const h = Math.floor(n / 60);
  const m = n % 60;
  return m ? `noch ${h} Std ${m} Min` : `noch ${h} Std`;
}

// ---------------------------------------------------------------- Team

function teamSetzen(i) {
  z.team = i;
  teamMerken(i);
  // Team in die Adresse: ein danach angelegtes Startbildschirm-Symbol nimmt es mit.
  try { history.replaceState(null, '', `#${TEAMS[i].key}`); } catch { location.hash = TEAMS[i].key; }
  teamfarbeSetzen(i);
}

function teamfarbeSetzen(i) {
  const stil = document.documentElement.style;
  stil.setProperty('--team', TEAMS[i].farbe);
  stil.setProperty('--team-text', textAufFarbe(TEAMS[i].farbe));
}

function teamFuellen() {
  if (z.team === null) return;
  const t = TEAMS[z.team];
  teamfarbeSetzen(z.team);
  for (const el of rolle('teamname')) el.textContent = t.name;
  for (const img of rolle('rentier-bild')) { img.src = rentierBild(z.team); img.alt = `Rentier ${t.name}`; }
}

// Wo steht das Team? aktiv: −1 vor dem Abmarsch, 0–2 Station, 3 Lagerhalle.
function fortschritt(s) {
  if (s.phase === 'vorher' || s.phase === 'auslosen') return -1;
  if (s.phase === 'lagerhalle' || s.phase === 'danach') return 3;
  return s.schritt;
}

function eigeneStationen() { return routeVon(z.team); }

function standardStation(s = jetztStand()) {
  const nrn = eigeneStationen();
  const a = fortschritt(s);
  return nrn[Math.min(Math.max(a, 0), 2)];
}

// ---------------------------------------------------------------- Bildschirme

function sollBildschirm(s = jetztStand()) {
  if (location.hash === '#admin') return 'admin';
  if (s.phase === 'lagerhalle' || s.phase === 'danach') return 'ziel';
  if (z.team === null) return 'auslosen';
  if (s.phase === 'vorher' || s.phase === 'auslosen') return 'start';
  return 'unterwegs';
}

// Wie zeige(sollBildschirm()), aber die Startbildschirm-App lost nie neu aus: ohne bekanntes Team
// (iPhone-App mit leerem Speicher, Adresse ohne #team) wählt das Team sein Rentier von Hand,
// sonst zählte der Schiedsrichter es doppelt.
function zeigeSoll(s = jetztStand()) {
  const soll = sollBildschirm(s);
  if (soll === 'auslosen' && alsApp()) zeigeHandwahl('app');
  else zeige(soll);
}

const ZEICHNEN = {
  auslosen: zeichneAuslosen,
  start: zeichneStart,
  unterwegs: zeichneUnterwegs,
  aufgabe: zeichneAufgabe,
  foto: zeichneFoto,
  ziel: zeichneZiel,
  handwahl: () => {},
  datenschutz: () => {},
  admin: zeichneAdmin,
};

function zeige(name) {
  for (const s of $$('section[data-screen]')) s.hidden = s.dataset.screen !== name;
  if (name !== 'unterwegs') standortBeenden();
  if (name !== 'admin') ueberblickStoppen();
  const wechsel = z.bildschirm !== name;
  z.bildschirm = name;
  teamFuellen();
  ZEICHNEN[name]?.(jetztStand());
  if (wechsel) window.scrollTo(0, 0);
}

// ---------------------------------------------------------------- Auslosen

function zeichneAuslosen(s) {
  const status = rolle('auslosen-status')[0];
  if (z.auslosenLaeuft) return;
  text(status, s.phase === 'vorher' ? `Auslosen ab 10:00 – ${minuten(s.restMin)}` : '');
}

function zeigeKarussell(i) {
  const img = $('[data-test="karussell"]');
  img.src = rentierBild(i);
}

function karussellStarten() {
  const box = $('.karussell');
  const name = rolle('karussell-name')[0];
  const beginn = Date.now();
  let i = 0;
  let uhr = null;
  text(name, ' ');
  name.classList.remove('gesetzt');
  box.classList.remove('gelandet');
  if (!RUHIG) {
    box.classList.add('dreht');
    uhr = setInterval(() => {
      i = (i + 1) % TEAMS.length;
      zeigeKarussell(i);
      if (Date.now() - beginn >= 2000) {  // höchstens 2 s drehen, dann ruhig warten
        clearInterval(uhr); uhr = null;
        box.classList.remove('dreht');
      }
    }, 120);
  }
  return {
    async landen(team) {
      if (!RUHIG) {
        const rest = 1100 - (Date.now() - beginn);
        if (rest > 0) await warte(rest);
      }
      if (uhr) clearInterval(uhr);
      box.classList.remove('dreht');
      if (team === null) return;
      zeigeKarussell(team);
      teamfarbeSetzen(team);
      text(name, TEAMS[team].name);
      name.classList.add('gesetzt');
      if (!RUHIG) { box.classList.add('gelandet'); await warte(700); }
    },
  };
}

async function auslosenTippen() {
  if (z.auslosenLaeuft) return;
  if (!EINST.skriptUrl) { zeigeHandwahl('ohne-skript'); return; }
  z.auslosenLaeuft = true;
  const knopf = $('[data-test="auslosen"]');
  const status = rolle('auslosen-status')[0];
  knopf.disabled = true;
  text(status, 'Der Schiedsrichter würfelt …');
  const karussell = karussellStarten();
  let team = null;
  let fehler = null;
  try {
    const nr = ++planAbruf.gesendet;
    const r = await teamAuslosen({ url: EINST.skriptUrl, geraeteId: geraeteId(), zeitlimitMs: EINST.zeitlimitMs });
    team = r.team;
    if ('plan' in r) planAntwort(nr, r.plan, false);
  } catch (e) { fehler = e; }
  await karussell.landen(team);
  z.auslosenLaeuft = false;
  knopf.disabled = false;
  text(status, '');
  if (fehler) { zeigeHandwahl(['zeitlimit', 'netz'].includes(fehler.message) ? 'kein-netz' : 'fehler'); return; }
  teamSetzen(team);
  zeige('start');
}

// ---------------------------------------------------------------- Handwahl (Notfallweg)

const HANDWAHL_HINWEIS = {
  'ohne-skript': 'Das Auslosen ist gerade nicht eingerichtet. Kein Problem: Geht zum Rentier-Schild mit den wenigsten Leuten und tippt dieses Rentier an.',
  'kein-netz': 'Das Auslosen hat gerade nicht geklappt – vermutlich ist das Netz zu schwach. Geht zum Rentier-Schild mit den wenigsten Leuten und tippt dieses Rentier an.',
  fehler: 'Das Auslosen hat gerade nicht geklappt. Geht zum Rentier-Schild mit den wenigsten Leuten und tippt dieses Rentier an.',
  wechseln: 'Tippt das Rentier an, zu dem ihr gehört.',
  app: 'Wählt das Rentier, das ihr vorhin ausgelost habt.',
};

function handwahlBauen() {
  const gitter = rolle('rentier-gitter')[0];
  gitter.replaceChildren(...TEAMS.map((t, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'wahl';
    b.dataset.test = `wahl-${t.key}`;
    b.style.setProperty('--wahl-farbe', t.farbe);
    const img = document.createElement('img');
    img.src = rentierBild(i); img.alt = ''; img.width = 64; img.height = 64;
    const name = document.createElement('span');
    name.textContent = t.name;
    b.append(img, name);
    // Handwahl: kein Auslosen hat den Plan mitgebracht, also jetzt holen.
    b.addEventListener('click', () => { teamSetzen(i); zeige('start'); planHolen(); });
    return b;
  }));
}

function zeigeHandwahl(grund) {
  z.handwahlZurueck = z.team !== null && z.bildschirm && z.bildschirm !== 'handwahl' ? z.bildschirm : null;
  text($('[data-test="hinweis"]'), HANDWAHL_HINWEIS[grund]);
  $('[data-test="nochmal-auslosen"]').hidden = !EINST.skriptUrl || z.team !== null || alsApp();
  $('[data-test="handwahl-zurueck"]').hidden = z.handwahlZurueck === null;
  zeige('handwahl');
}

// ---------------------------------------------------------------- Start

const fmtZeit = (d) => d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' });

function zeichneStart(s) {
  if (z.team === null) return;
  const t = TEAMS[z.team];
  const nrn = eigeneStationen();
  text(rolle('start-hinweis')[0],
    s.phase === 'vorher' || s.phase === 'auslosen'
      ? `Sucht das ${t.name}-Schild vor der Bergkirche. Um 10:15 lauft ihr gemeinsam los.`
      : `Eure Rallye läuft schon – auf geht's!`);
  const plan = [
    ['10:15', 'Abmarsch an der Bergkirche', false],
    ['10:35', stationNamen(nrn[0]), true],
    ['11:00', stationNamen(nrn[1]), true],
    ['11:25', stationNamen(nrn[2]), true],
    ['12:00', 'Lagerhalle, Rolandsmauer 26', false],
  ];
  rolle('zeitplan')[0].replaceChildren(...plan.map(([uhr, was, eigen]) => {
    const li = document.createElement('li');
    const zeit = document.createElement('time');
    zeit.textContent = uhr;
    const span = document.createElement('span');
    span.textContent = was;
    if (eigen) span.className = 'eigen';
    li.append(zeit, span);
    return li;
  }));
}

// ---------------------------------------------------------------- Unterwegs

const GESCHENK_SVG = '<svg viewBox="0 0 64 64" aria-hidden="true"><rect x="8" y="26" width="48" height="32" rx="3" fill="#E00030"/><rect x="4" y="18" width="56" height="12" rx="3" fill="#C4002A"/><rect x="28" y="18" width="8" height="40" fill="#F2BA28"/><path d="M32 18 C22 4 10 10 18 18 Z M32 18 C42 4 54 10 46 18 Z" fill="none" stroke="#F2BA28" stroke-width="5" stroke-linejoin="round"/></svg>';

// Rückfallweg ohne Leaflet: die Route als Liste. Mit Leaflet liegt die Karte darüber.
function stationslisteFuellen() {
  const karte = $('#karte');
  if (karte.dataset.team === String(z.team)) return;
  karte.dataset.team = String(z.team);
  const nrn = eigeneStationen();
  const ol = document.createElement('ol');
  ol.className = 'karte-liste';
  const zeile = (marke, klasse, inhalt) => {
    const li = document.createElement('li');
    const m = document.createElement('span');
    m.className = `marke ${klasse}`;
    if (marke === GESCHENK_SVG) m.innerHTML = GESCHENK_SVG; else m.textContent = marke;
    const t = document.createElement('span');
    t.textContent = inhalt;
    li.append(m, t);
    return li;
  };
  ol.append(
    zeile('★', 'grau', `${ORTE.bergkirche.name} (Start)`),
    ...nrn.map((nr) => zeile(String(nr), '', stationNamen(nr))),
    zeile(GESCHENK_SVG, 'gold', `${ORTE.lagerhalle.name} (Ziel)`),
  );
  $('.karte-liste', karte)?.remove();
  karte.prepend(ol);
}

// Restweg unter der Karte: nur unterwegs, nur mit Standort, nie an der Station.
function naviZeigen() {
  const el = rolle('navi-rest', sektion('unterwegs'))[0];
  const inhalt = naviText(z.weg, letzterStandort());
  // Nur bei neuem (gerundetem) Wert schreiben: aria-live soll nicht jede Sekunde vorlesen.
  if (el.textContent !== inhalt) el.textContent = inhalt;
  el.hidden = !inhalt;
  if (inhalt.includes('Luftlinie')) standortEinpassen();
}

function zeichneUnterwegs(s) {
  if (z.team === null) return;
  const nrn = eigeneStationen();
  const a = fortschritt(s);
  const punkte = $$('[data-test="punkt"]', sektion('unterwegs'));
  punkte.forEach((p, i) => {
    const zustand = i < a ? 'erledigt' : i === a ? 'jetzt' : 'kommt';
    p.dataset.zustand = zustand;
    if (i === 3) {
      if (!p.firstElementChild) p.innerHTML = GESCHENK_SVG;
      p.setAttribute('aria-label', `Lagerhalle: ${zustand === 'jetzt' ? 'jetzt' : 'kommt noch'}`);
    } else {
      p.textContent = zustand === 'erledigt' ? '✓' : String(nrn[i]);
      p.setAttribute('aria-label', `${stationNamen(nrn[i])}: ${zustand === 'erledigt' ? 'geschafft' : zustand === 'jetzt' ? 'jetzt' : 'kommt noch'}`);
    }
  });
  stationslisteFuellen();
  z.weg = karteZeigen($('#karte'), z.team, s.phase, s.schritt);
  // GPS nur auf der Karte und nur, solange gelaufen wird (nicht an der Station, nicht nach 12:00).
  if (s.phase === 'station' || s.phase === 'danach') standortBeenden();
  else standortVerfolgen(naviZeigen);
  naviZeigen();
  // Auf dem Weg zur Lagerhalle gibt es keine Aufgabe mehr; Beweisfoto bleibt für Nachzügler.
  $('[data-test="aufgabe"]', sektion('unterwegs')).hidden = s.phase === 'lagerhalle';

  let was = '';
  let ort = '';
  let rest = minuten(s.restMin);
  let ziel = STATIONEN[nrn[0] - 1];
  switch (s.phase) {
    case 'vorher':
      was = 'Treffpunkt'; ort = 'Bergkirche · Auslosen ab 10:00'; break;
    case 'auslosen':
      was = 'Gleich geht\'s los'; ort = 'Abmarsch um 10:15 an der Bergkirche'; break;
    case 'anmarsch':
      was = 'Auf dem Weg zu'; ort = stationNamen(nrn[0]); break;
    case 'station':
      was = 'Jetzt'; ort = stationNamen(nrn[s.schritt]); ziel = STATIONEN[nrn[s.schritt] - 1]; break;
    case 'weg':
      was = 'Gemütlich weiter zu'; ort = stationNamen(nrn[s.schritt]); ziel = STATIONEN[nrn[s.schritt] - 1]; break;
    default:
      was = s.phase === 'danach' ? 'Geschafft' : 'Ab in die'; ort = `${ORTE.lagerhalle.name} · ${ORTE.lagerhalle.adresse}`;
      ziel = ORTE.lagerhalle;
      if (s.phase === 'danach') rest = 'Die Rallye ist vorbei';
  }
  const u = sektion('unterwegs');
  text(rolle('takt-was', u)[0], was);
  text(rolle('takt-ort', u)[0], ort);
  text(rolle('takt-rest', u)[0], rest);
  rolle('google-maps', u)[0].href = mapsLink(ziel);
}

// ---------------------------------------------------------------- Aufgabe und Foto

function reiterFuellen(wurzel, beiWahl, zusatz = () => '') {
  const nrn = eigeneStationen();
  const leiste = rolle('reiter', wurzel)[0];
  leiste.replaceChildren(...nrn.map((nr) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.test = `station-${nr}`;
    b.textContent = `Station ${nr}`;
    const extra = zusatz(nr);
    if (extra) {
      const s = document.createElement('span');
      s.className = 'wartet';
      s.textContent = extra;
      b.append(s);
    }
    b.setAttribute('aria-pressed', String(nr === z.station));
    b.addEventListener('click', () => { z.station = nr; beiWahl(); });
    return b;
  }));
}

function feld(el, inhalt, ersatz) {
  el.textContent = inhalt || ersatz;
  el.classList.toggle('leer', !inhalt);
}

function zeichneAufgabe() {
  if (z.team === null) return;
  if (!eigeneStationen().includes(z.station)) z.station = standardStation();
  const w = sektion('aufgabe');
  reiterFuellen(w, () => zeichneAufgabe());
  const st = texteVon(z.station);
  text(rolle('aufgabe-titel', w)[0], stationNamen(z.station));
  feld(rolle('aufgabe-text', w)[0], st.aufgabe, 'Die Aufgabe für diese Station steht hier bald.');
  feld(rolle('motiv', w)[0], st.motiv, 'Das Fotomotiv steht hier bald.');
  feld(rolle('gut-zu-wissen', w)[0], st.gutZuWissen, 'Die kleine Geschichte zum Ort steht hier bald.');
}

const fotoWartet = (f) => f && (f.zustand === 'gewaehlt' || f.zustand === 'fehler');

function zeichneFoto() {
  if (z.team === null) return;
  if (!eigeneStationen().includes(z.station)) z.station = standardStation();
  // Angekommene Fotos anderer Stationen braucht niemand mehr: leeren.
  for (const [nr, f] of z.fotos) {
    if (nr !== z.station && f.zustand === 'ok') fotoEntfernen(nr);
  }
  const w = sektion('foto');
  reiterFuellen(w, () => zeichneFoto(),
    (nr) => (nr !== z.station && fotoWartet(z.fotos.get(nr)) ? '1 Foto wartet' : ''));
  const st = texteVon(z.station);
  text(rolle('foto-fuer', w)[0], `Für ${stationNamen(z.station)}${st.motiv ? ` – Motiv: ${st.motiv}` : ''}`);
  fotoZeigen(z.fotos.get(z.station) ?? null);
}

function fotoEntfernen(nr) {
  const f = z.fotos.get(nr);
  if (f?.url) URL.revokeObjectURL(f.url);
  z.fotos.delete(nr);
}

// Zeigt den Stand eines Fotos (oder den leeren Bildschirm) für die gewählte Station.
function fotoZeigen(f) {
  const vorschau = $('[data-test="vorschau"]');
  const knopf = $('[data-test="hochladen"]');
  const nochmal = $('[data-test="nochmal"]');
  if (f) vorschau.src = f.url; else vorschau.removeAttribute('src');
  vorschau.hidden = !f;
  knopf.hidden = !f || !(f.zustand === 'gewaehlt' || f.zustand === 'laeuft');
  knopf.disabled = f?.zustand === 'laeuft';
  nochmal.hidden = f?.zustand !== 'fehler';
  fotoStatus(f?.status ?? '', f?.art ?? '', f?.detail ?? '');
  fotoSperren(f?.zustand === 'laeuft');
}

// Während Verkleinern/Hochladen: keine neue Datei, kein Stationswechsel.
function fotoSperren(an) {
  const w = sektion('foto');
  $('[data-test="foto-datei"]').disabled = an;
  $('.dateiwahl', w).classList.toggle('gesperrt', an);
  for (const b of $$('.reiter button', w)) b.disabled = an;
}

function fotoStatus(inhalt, art = '', detail = '') {
  const el = $('[data-test="foto-status"]');
  el.textContent = inhalt;
  el.className = `status ${art}`.trim();
  text(rolle('foto-detail')[0], detail);
}

function fotoGewaehlt(eingabe) {
  const datei = eingabe.files?.[0];
  eingabe.value = '';  // dieselbe Datei darf noch einmal gewählt werden
  if (!datei || z.fotos.get(z.station)?.zustand === 'laeuft') return;
  fotoEntfernen(z.station);
  z.fotos.set(z.station, {
    station: z.station, datei, blob: null, url: URL.createObjectURL(datei),
    zustand: 'gewaehlt', status: '', art: '', detail: '',
  });
  zeichneFoto();
}

// Neuer Stand eines Fotos; neu gezeichnet wird nur, wenn gerade seine Station offen ist.
function fotoStand(f, aenderung) {
  Object.assign(f, aenderung);
  if (z.fotos.get(f.station) === f && z.bildschirm === 'foto' && f.station === z.station) zeichneFoto();
}

async function fotoHochladen() {
  const f = z.fotos.get(z.station);
  if (!f || f.zustand === 'laeuft' || f.zustand === 'ok' || z.team === null) return;
  const team = z.team;
  fotoStand(f, { zustand: 'laeuft', status: '', art: '', detail: '' });
  try {
    if (!EINST.skriptUrl) throw new Error('kein-skript');
    if (!f.blob) {
      fotoStand(f, { status: 'Foto wird verkleinert …' });
      f.blob = await verkleinern(f.datei);
    }
    fotoStand(f, { status: 'Wird hochgeladen …' });
    await hochladen({
      url: EINST.skriptUrl, team, station: f.station,
      geraeteId: geraeteId(), blob: f.blob,
    });
    fotoStand(f, { zustand: 'ok', status: 'Angekommen ✓', art: 'ok', detail: 'Noch ein Foto? Einfach neu aufnehmen oder auswählen.' });
  } catch (e) {
    // Ehrlich bleiben: ein hier gewähltes Foto liegt nicht von selbst in der Galerie.
    const detail = e.message === 'bild'
      ? 'Das Foto ließ sich nicht lesen. Probiert ein anderes.'
      : e.message === 'kein-skript'
        ? 'Das Hochladen ist noch nicht eingerichtet.'
        : 'Vielleicht ist das Netz gerade schwach. Das Foto wartet hier bei seiner Station, auch wenn ihr weitergeht – tippt später auf „Nochmal versuchen“.';
    fotoStand(f, { zustand: 'fehler', status: 'Hat nicht geklappt – später nochmal', art: 'fehler', detail });
  }
  // Steht gerade eine andere Station offen: Reiter neu („1 Foto wartet“), Angekommenes leeren.
  if (z.bildschirm === 'foto' && f.station !== z.station) zeichneFoto();
}

function beweisfotoTippen() {
  z.station = eigeneStationen().includes(z.station) && z.bildschirm === 'aufgabe' ? z.station : standardStation();
  if (z.datenschutzOk) { zeige('foto'); return; }
  z.datenschutzWeiter = 'foto';
  z.datenschutzZurueck = z.bildschirm;
  zeige('datenschutz');
}

// ---------------------------------------------------------------- Ziel

function zeichneZiel(s) {
  const nachher = s.phase === 'danach';
  text(rolle('ziel-text')[0], nachher
    ? 'Die Rallye ist geschafft – schön, dass ihr dabei wart! Falls ihr noch unterwegs seid: Hier geht es zur Lagerhalle.'
    : 'Alle Stationen geschafft! Jetzt gemütlich – gern über den Weihnachtsmarkt – zur Lagerhalle. Um 12:00 geht es dort weiter.');
  text(rolle('ziel-rest')[0], !nachher && s.phase === 'lagerhalle' ? `${minuten(s.restMin)} bis 12:00` : '');
  $('[data-test="weg-lagerhalle"]').hidden = z.team === null;
  rolle('google-maps', sektion('ziel'))[0].href = mapsLink(ORTE.lagerhalle);
}

// ---------------------------------------------------------------- Admin

async function adminAnfrage(aktion) {
  const meldung = $('[data-test="admin-meldung"]');
  const setze = (t, art = '') => { meldung.textContent = t; meldung.className = `status ${art}`.trim(); };
  if (!EINST.skriptUrl) { setze('Keine Skript-Adresse eingetragen.', 'fehler'); return; }
  setze('Einen Moment …');
  try {
    const r = await anSkript({ url: EINST.skriptUrl, daten: { aktion, kennwort: z.kennwort }, zeitlimitMs: 25000 });
    const zahlen = Array.isArray(r.zaehlung) && r.zaehlung.length === TEAMS.length ? r.zaehlung : null;
    if (!zahlen) throw new Error('antwort');
    adminTabelle(zahlen);
    setze(aktion === 'zuruecksetzen' ? 'Zählung ist zurückgesetzt.' : `Stand von ${fmtZeit(new Date())} Uhr`, 'ok');
    if (aktion === 'stand') { ueberblickStarten(); planBereichZeigen(); }
  } catch (e) {
    setze(e.message === 'kennwort' ? 'Kennwort falsch' : 'Hat nicht geklappt – später nochmal', 'fehler');
  }
}

function adminTabelle(zahlen) {
  const tabelle = rolle('admin-tabelle')[0];
  $('tbody', tabelle).replaceChildren(...TEAMS.map((t, i) => {
    const tr = document.createElement('tr');
    tr.dataset.test = 'zaehlung-zeile';
    const name = document.createElement('td');
    const punkt = document.createElement('span');
    punkt.className = 'farbe';
    punkt.style.background = t.farbe;
    name.append(punkt, t.name);
    const zahl = document.createElement('td');
    zahl.textContent = String(zahlen[i]);
    tr.append(name, zahl);
    return tr;
  }));
  text(rolle('admin-summe')[0], String(zahlen.reduce((a, b) => a + (Number(b) || 0), 0)));
  tabelle.hidden = false;
  $('[data-test="zuruecksetzen"]').hidden = false;
}

// ---------------------------------------------------------------- Orga-Überblick (Beweisfotos)

const UEBERBLICK_TAKT_MS = 60000;
const orga = { an: false, uhr: null, laeuft: false };

function zeichneAdmin() {
  if (orga.an && orga.uhr === null) ueberblickStarten();
}

// Sofort laden und dann jede Minute, solange der Admin-Bildschirm offen ist.
function ueberblickStarten() {
  ueberblickStoppen();
  orga.an = true;
  $('[data-test="ueberblick"]').hidden = false;
  ueberblickLaden();
  orga.uhr = setInterval(() => {
    if (!document.hidden) ueberblickLaden();  // verlässt man #admin, hält zeige() die Uhr an
  }, UEBERBLICK_TAKT_MS);
}

function ueberblickStoppen() {
  if (orga.uhr !== null) clearInterval(orga.uhr);
  orga.uhr = null;
}

async function ueberblickLaden() {
  if (orga.laeuft || !EINST.skriptUrl) return;
  orga.laeuft = true;
  try {
    const r = await anSkript({ url: EINST.skriptUrl, daten: { aktion: 'ueberblick', kennwort: z.kennwort }, zeitlimitMs: 25000 });
    if (!ueberblickGueltig(r)) throw new Error('antwort');
    ueberblickTabelle(r.teams);
    if ($('[data-test="ueberblick-meldung"]').classList.contains('fehler')) ueberblickMelden('');
    text($('[data-test="ueberblick-stand"]'), `Stand: ${fmtZeit(new Date())}`);
    if (z.bildschirm === 'admin') await ueberblickKarteZeigen(rolle('orga-karte')[0], teamOrte(r.teams));
  } catch (e) {
    if (e.message === 'kennwort') kennwortUngueltig();
    else ueberblickMelden('Hat nicht geklappt – später nochmal', 'fehler');
  } finally {
    orga.laeuft = false;
  }
}

function ueberblickMelden(t, art = '') {
  const meldung = $('[data-test="ueberblick-meldung"]');
  meldung.textContent = t;
  meldung.className = `status ${art}`.trim();
}

// Kennwort gilt nicht (mehr): Überblick weg, Uhr aus, Hinweis oben am Formular.
function kennwortUngueltig() {
  orga.an = false;
  ueberblickStoppen();
  $('[data-test="ueberblick"]').hidden = true;
  $('[data-test="plan-bereich"]').hidden = true;
  const meldung = $('[data-test="admin-meldung"]');
  meldung.textContent = 'Kennwort falsch';
  meldung.className = 'status fehler';
}

async function fotostandLeeren() {
  try {
    await anSkript({ url: EINST.skriptUrl, daten: { aktion: 'fotostandLeeren', kennwort: z.kennwort }, zeitlimitMs: 25000 });
    ueberblickMelden('Foto-Überblick ist geleert.', 'ok');
    ueberblickStarten();
  } catch (e) {
    if (e.message === 'kennwort') kennwortUngueltig();
    else ueberblickMelden('Hat nicht geklappt – später nochmal', 'fehler');
  }
}

function ueberblickTabelle(teams) {
  const tabelle = rolle('ueberblick-tabelle')[0];
  const zeilen = tabellenZeilen(teams);
  $('tbody', tabelle).replaceChildren(...zeilen.map((zeile) => {
    const t = TEAMS[zeile.team];
    const tr = document.createElement('tr');
    tr.dataset.test = 'ueberblick-zeile';
    const name = document.createElement('td');
    name.className = 'team';
    const punkt = document.createElement('span');
    punkt.className = 'farbe';
    punkt.style.background = t.farbe;
    name.append(punkt, t.name);
    tr.append(name);
    for (const zelle of zeile.zellen) {
      const td = document.createElement('td');
      td.className = zelle.erledigt ? 'station' : 'station offen';
      const nr = document.createElement('small');
      nr.textContent = `St. ${zelle.nr}`;
      td.append(nr, zelle.text);
      tr.append(td);
    }
    const fotos = document.createElement('td');
    fotos.className = 'fotos';
    fotos.textContent = String(zeile.fotos);
    tr.append(fotos);
    return tr;
  }));
  text(rolle('ueberblick-summe')[0], String(zeilen.reduce((a, zeile) => a + zeile.fotos, 0)));
  tabelle.hidden = false;
}

// ---------------------------------------------------------------- Uhr

function probeZeigen(s) {
  const band = $('[data-test="probe"]');
  band.hidden = !s.probe;
  if (s.probe) {
    const virtuell = new Date(new Date(`${KONFIG.datum}T10:00:00+01:00`).getTime()
      + (Date.now() - z.probeBeginn.getTime()) * EINST.faktor);
    text(rolle('probe-zeit')[0], `Probezeit ${fmtZeit(virtuell)}`);
  }
}

function tick() {
  const s = jetztStand();
  probeZeigen(s);
  const phaseNeu = z.letztePhase !== null && z.letztePhase !== s.phase;
  z.letztePhase = s.phase;
  if (phaseNeu && (s.phase === 'lagerhalle' || s.phase === 'danach')
      && ['start', 'unterwegs', 'auslosen'].includes(z.bildschirm) && !z.auslosenLaeuft) {
    zeige('ziel');
    return;
  }
  if (['auslosen', 'start', 'unterwegs', 'ziel'].includes(z.bildschirm)) ZEICHNEN[z.bildschirm](s);
}

// ---------------------------------------------------------------- App-Gefühl und offline

// Service Worker: hält Seite, Aufgaben und Leaflet vorrätig (sw.js). Relativ, damit es unter
// /weihnachtsrallye-2026/ genauso läuft wie lokal. Ohne Unterstützung läuft die Seite normal weiter.
function offlineVorbereiten() {
  try {
    navigator.serviceWorker?.register('sw.js', { scope: './' }).catch(() => {});
  } catch { /* nicht unterstützt */ }
}

// Hinweis „Zum Startbildschirm hinzufügen“: ein Angebot, kein Muss. Weggeklickt bleibt er weg;
// in der Startbildschirm-App selbst erscheint er nie. Android liefert ggf. ein eigenes Angebot.
function startbildschirmHinweis() {
  const hinweis = $('[data-test="startbildschirm-hinweis"]');
  const installieren = $('[data-test="installieren"]');
  let angebot = null;
  const zu = () => { hinweis.hidden = true; };
  hinweis.hidden = alsApp() || lies('hinweisWeg') === true;
  klick('hinweis-zu', () => { schreib('hinweisWeg', true); zu(); });
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    angebot = e;
    installieren.hidden = false;
  });
  klick('installieren', async () => {
    if (!angebot) return;
    const a = angebot;
    angebot = null;
    installieren.hidden = true;
    try {
      await a.prompt();
      const wahl = await a.userChoice;
      if (wahl?.outcome === 'accepted') zu();
    } catch { /* Angebot verfallen */ }
  });
  window.addEventListener('appinstalled', zu);
}

// ---------------------------------------------------------------- Verdrahtung

function klick(test, fn) {
  for (const el of $$(`[data-test="${test}"]`)) el.addEventListener('click', fn);
}

function verdrahten() {
  klick('auslosen', auslosenTippen);
  klick('los', () => zeige('unterwegs'));
  klick('team-wechseln', () => zeigeHandwahl('wechseln'));
  klick('nochmal-auslosen', () => zeige('auslosen'));
  klick('handwahl-zurueck', () => (z.handwahlZurueck ? zeige(z.handwahlZurueck) : zeigeSoll()));
  klick('aufgabe', () => { z.station = standardStation(); zeige('aufgabe'); });
  klick('beweisfoto', beweisfotoTippen);
  klick('zur-karte', () => zeige('unterwegs'));
  klick('weg-lagerhalle', () => zeige('unterwegs'));
  klick('datenschutz-lesen', () => {
    z.datenschutzWeiter = z.bildschirm;
    z.datenschutzZurueck = z.bildschirm;
    zeige('datenschutz');
  });
  klick('datenschutz-ok', () => {
    z.datenschutzOk = true;
    schreib('datenschutzOk', true);
    zeige(z.datenschutzWeiter || 'unterwegs');
  });
  klick('datenschutz-zurueck', () => zeige(z.datenschutzZurueck || 'unterwegs'));
  klick('hochladen', fotoHochladen);
  klick('nochmal', fotoHochladen);
  $('[data-test="foto-datei"]').addEventListener('change', (e) => fotoGewaehlt(e.target));
  klick('probe-neu', () => {
    z.probeBeginn = probeBeginnHolen(true);
    z.letztePhase = null;
    zeigeSoll();
  });

  rolle('admin-form')[0].addEventListener('submit', (e) => {
    e.preventDefault();
    z.kennwort = $('[data-test="kennwort"]').value;
    adminAnfrage('stand');
  });
  klick('zuruecksetzen', () => { $('[data-test="rueckfrage"]').hidden = false; });
  // Nur der Überblick: er braucht keinen Lock und kommt auch, wenn der Zählstand gerade hängt.
  klick('aktualisieren', ueberblickStarten);
  klick('fotostand-leeren', () => { $('[data-test="fotostand-rueckfrage"]').hidden = false; });
  klick('fotostand-leeren-nein', () => { $('[data-test="fotostand-rueckfrage"]').hidden = true; });
  klick('fotostand-leeren-ja', () => { $('[data-test="fotostand-rueckfrage"]').hidden = true; fotostandLeeren(); });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && orga.uhr !== null && z.bildschirm === 'admin') ueberblickLaden();
    // Zurück in der Seite (z. B. nach Netzausfall): Plan nachholen, höchstens einmal pro Minute.
    if (!document.hidden && z.team !== null && Date.now() - planAbruf.zuletzt >= PLAN_NACHHOLEN_MS) planHolen();
  });
  klick('zuruecksetzen-nein', () => { $('[data-test="rueckfrage"]').hidden = true; });
  klick('plan-speichern', planSpeichern);
  klick('plan-original', () => { $('[data-test="plan-original-rueckfrage"]').hidden = false; });
  klick('plan-original-nein', () => { $('[data-test="plan-original-rueckfrage"]').hidden = true; });
  klick('plan-original-ja', planOriginal);
  klick('zuruecksetzen-ja', () => { $('[data-test="rueckfrage"]').hidden = true; adminAnfrage('zuruecksetzen'); });

  window.addEventListener('hashchange', () => {
    if (location.hash === '#admin') { zeige('admin'); return; }
    // Admin verlassen (Zurück, anderes Team, leere Adresse): nie auf dem Admin-Bildschirm bleiben.
    const t = gemerktesTeam();
    const neuesTeam = t !== null && t !== z.team;
    if (t !== null) teamSetzen(t);
    if (neuesTeam || z.bildschirm === 'admin') zeigeSoll();
  });
}

// ---------------------------------------------------------------- Orga: Routen und Aufgaben bearbeiten

const planListen = () => [rolle('routen-liste')[0], rolle('texte-liste')[0]];

function planMelden(t, art = '') {
  const m = $('[data-test="plan-meldung"]');
  m.textContent = t;
  m.className = `status ${art}`.trim();
}

// Prüft das Formular und schaltet die Knöpfe: Fehler oder Sperre → kein Speichern.
function planFormularPruefen() {
  const fehler = formularPruefen(...planListen(), $('[data-test="plan-warnungen"]'));
  const gesperrt = planGesperrt(new Date(), KONFIG.datum);
  $('[data-test="plan-gesperrt"]').hidden = !gesperrt;
  $('[data-test="plan-speichern"]').disabled = gesperrt || fehler !== null;
  $('[data-test="plan-original"]').disabled = gesperrt;
  if (fehler) planMelden(fehler, 'fehler');
  else if ($('[data-test="plan-meldung"]').classList.contains('fehler')) planMelden('');
  return fehler;
}

// Nach dem Kennwort: aktuellen Plan holen (sonst den gemerkten nehmen) und das Formular zeigen.
async function planBereichZeigen() {
  const bereich = $('[data-test="plan-bereich"]');
  const nr = ++planAbruf.gesendet;
  try {
    const r = await anSkript({ url: EINST.skriptUrl, daten: { aktion: 'plan' }, zeitlimitMs: 25000 });
    if ('plan' in r) planAntwort(nr, r.plan, false);
  } catch { /* gemerkter Plan */ }
  const plan = aktuellerPlan();
  const [routen, texte] = planListen();
  if (routen.childElementCount) formularFuellen(routen, texte, plan);
  else formularBauen(routen, texte, plan, planFormularPruefen);
  bereich.hidden = false;
  planMelden('');
  planFormularPruefen();
}

const PLAN_FEHLER = {
  kennwort: 'Kennwort falsch',
  gesperrt: 'Ab 10:00 am Rallyetag kann nichts mehr geändert werden.',
  plan: 'Etwas stimmt noch nicht – bitte die rot markierten Felder prüfen.',
};

async function planSpeichern() {
  if (planFormularPruefen() !== null) return;
  const knopf = $('[data-test="plan-speichern"]');
  knopf.disabled = true;
  planMelden('Einen Moment …');
  const plan = formularLesen(...planListen());
  try {
    const r = await anSkript({ url: EINST.skriptUrl, daten: { aktion: 'planSpeichern', kennwort: z.kennwort, plan }, zeitlimitMs: 25000 });
    planUebernehmen({ ...plan, gespeichert: Number.isFinite(r.gespeichert) ? r.gespeichert : Date.now() }, false);
    planMelden(`Gespeichert um ${fmtZeit(new Date())}. Alle Handys sehen es beim nächsten Öffnen.`, 'ok');
  } catch (e) {
    planMelden(PLAN_FEHLER[e.message] ?? 'Hat nicht geklappt – später nochmal', 'fehler');
  } finally {
    knopf.disabled = planGesperrt(new Date(), KONFIG.datum);
  }
}

async function planOriginal() {
  $('[data-test="plan-original-rueckfrage"]').hidden = true;
  planMelden('Einen Moment …');
  try {
    await anSkript({ url: EINST.skriptUrl, daten: { aktion: 'planZuruecksetzen', kennwort: z.kennwort }, zeitlimitMs: 25000 });
    planUebernehmen(null, false);
    formularFuellen(...planListen(), eingebauterPlan());
    planFormularPruefen();
    planMelden('Das Original gilt wieder. Alle Handys sehen es beim nächsten Öffnen.', 'ok');
  } catch (e) {
    planMelden(PLAN_FEHLER[e.message] ?? 'Hat nicht geklappt – später nochmal', 'fehler');
  }
}

// ---------------------------------------------------------------- Plan (Routen und Texte vom Orga-Team)

// Aus einer Skript-Antwort: null → eingebauter Plan (Speicher leeren), gültig → merken, sonst nichts tun.
function planUebernehmen(p, neuZeichnen = true) {
  if (p === null) {
    schreib('plan', null);
    planSetzen(null);
  } else if (planFehler(p) === null) {
    schreib('plan', p);
    planSetzen(p);
  } else {
    return;
  }
  if (neuZeichnen && z.bildschirm && z.bildschirm !== 'admin') zeige(z.bildschirm);
}

// Jede Anfrage, die einen Plan bringen kann, bekommt eine laufende Nummer. Eine Antwort gilt nur,
// wenn sie neuer ist als die zuletzt übernommene – eine hängende alte Antwort überschreibt nie eine neuere.
const planAbruf = { gesendet: 0, uebernommen: 0, zuletzt: -Infinity };
const PLAN_NACHHOLEN_MS = 60000;

function planAntwort(nr, p, neuZeichnen = true) {
  if (nr <= planAbruf.uebernommen) return;
  planAbruf.uebernommen = nr;
  planUebernehmen(p, neuZeichnen);
}

function planHolen() {
  if (!EINST.skriptUrl) return;
  const nr = ++planAbruf.gesendet;
  planAbruf.zuletzt = Date.now();
  anSkript({ url: EINST.skriptUrl, daten: { aktion: 'plan' }, zeitlimitMs: EINST.zeitlimitMs })
    .then((r) => { if ('plan' in r) planAntwort(nr, r.plan); })
    .catch(() => { /* still: es gilt der gemerkte oder eingebaute Plan */ });
}

// Erst der zuletzt gemerkte Plan (sofort, ohne Netz). Nur mit Team im Hintergrund den aktuellen holen:
// Handys ohne Team bekommen ihn beim Auslosen – um 10:00 keine zweite Anfrage je Handy.
function planLaden() {
  planSetzen(lies('plan'));
  if (z.team !== null) planHolen();
}

function start() {
  text(rolle('loeschfrist')[0], KONFIG.loeschfrist);
  text(rolle('verantwortlich')[0], KONFIG.verantwortlich);
  handwahlBauen();
  verdrahten();
  startbildschirmHinweis();
  offlineVorbereiten();
  if (location.hash !== '#admin') {
    const t = gemerktesTeam();
    if (t !== null) teamSetzen(t);
  }
  planLaden();
  const s = jetztStand();
  z.letztePhase = s.phase;
  probeZeigen(s);
  zeigeSoll(s);
  setInterval(tick, 1000);
}

start();
