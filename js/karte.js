// Stadtplan (Leaflet, OSM-Kacheln) mit Fußweg in Teamfarbe und eigenem Standort.
// Leaflet kommt asynchron aus vendor/leaflet/ (index.html). Fehlt es (offline, gesperrt), bleibt die
// Stationsliste in #karte stehen – die Seite läuft ohne Karte weiter.
// Der Standort bleibt auf dem Handy: er wird nur gezeichnet und verrechnet, nie gesendet.
import { TEAMS, STATIONEN, ORTE } from './daten.js';
import { routeVon } from './plan.js';
import { WEGE } from './wege.js';
import { wegFuer } from './navi.js';

const KACHELN = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const NAMENSNENNUNG = '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

const STERN = (zahl) => `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 2l5.3 11.6 12.7 1.4-9.5 8.6 2.7 12.5L20 29.8 8.8 36.1l2.7-12.5L2 15l12.7-1.4z" fill="#F2BA28" stroke="#303030" stroke-width="2" stroke-linejoin="round"/><text x="20" y="25" text-anchor="middle" class="marker-zahl" fill="#303030">${zahl}</text></svg>`;
const KIRCHE = '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="14" fill="#5E5E5E" stroke="#fff" stroke-width="2"/><path d="M16 6v6M13 9h6M10 25v-8l6-4 6 4v8z" fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></svg>';
const GESCHENK = '<svg viewBox="0 0 64 64" aria-hidden="true"><rect x="8" y="26" width="48" height="32" rx="3" fill="#E00030" stroke="#fff" stroke-width="2"/><rect x="4" y="18" width="56" height="12" rx="3" fill="#C4002A" stroke="#fff" stroke-width="2"/><rect x="28" y="18" width="8" height="40" fill="#F2BA28"/><path d="M32 18 C22 4 10 10 18 18 Z M32 18 C42 4 54 10 46 18 Z" fill="none" stroke="#F2BA28" stroke-width="5" stroke-linejoin="round"/></svg>';

const k = {
  laden: null,
  karte: null,
  el: null,
  team: null,
  wegKey: undefined,
  schicht: null,       // Marker und Linien des Teams
  linie: null,
  stationsMarker: {},
  standort: null,      // letzter Standort {lat, lng}
  standortMarker: null,
  beobachtung: null,
  beiPosition: [],
  mitStandortFuer: null, // Weg, für den der Ausschnitt schon um den Standort erweitert wurde
};

// Leaflet bereit? Das <script> in index.html lädt asynchron; bei Fehler setzt es data-fehler.
function leafletLaden() {
  if (k.laden) return k.laden;
  k.laden = new Promise((fertig) => {
    if (globalThis.L?.map) { fertig(globalThis.L); return; }
    const skript = document.getElementById('leaflet-js');
    if (!skript || skript.dataset.fehler) { fertig(null); return; }
    skript.addEventListener('load', () => fertig(globalThis.L?.map ? globalThis.L : null), { once: true });
    skript.addEventListener('error', () => fertig(null), { once: true });
  });
  return k.laden;
}

function symbol(L, html, klasse, groesse) {
  return L.divIcon({ html, className: `marker ${klasse}`, iconSize: [groesse, groesse], iconAnchor: [groesse / 2, groesse / 2] });
}

function karteAnlegen(L, el) {
  const box = document.createElement('div');
  box.className = 'karte-leaflet';
  el.append(box);
  el.classList.add('mit-karte');
  const karte = L.map(box, {
    zoomControl: true,
    attributionControl: true,
    fadeAnimation: false,
    tap: false,
  });
  karte.attributionControl.setPrefix(false);
  L.tileLayer(KACHELN, {
    maxZoom: 19,
    attribution: NAMENSNENNUNG,
    // OSM verlangt einen Referer; nur der Ursprung, nie Pfad oder Team (#…).
    referrerPolicy: 'strict-origin-when-cross-origin',
  }).addTo(karte);
  karte.setView([ORTE.lagerhalle.lat, ORTE.lagerhalle.lng], 16);
  k.karte = karte;
  k.el = el;
  standortZeichnen();
}

// Alle eigenen Wege blass, Stationen, Start und Ziel – neu, wenn das Team wechselt.
function teamZeichnen(L, team) {
  if (k.schicht) k.schicht.remove();
  const t = TEAMS[team];
  const nrn = routeVon(team);
  const schicht = L.layerGroup().addTo(k.karte);
  const blass = { color: t.farbe, weight: 4, opacity: 0.55, dashArray: '2 9', lineCap: 'round', interactive: false };
  for (const key of [`kirche-${nrn[0]}`, `${nrn[0]}-${nrn[1]}`, `${nrn[1]}-${nrn[2]}`, `${nrn[2]}-lagerhalle`]) {
    L.polyline(WEGE[key], blass).addTo(schicht);
  }
  L.marker([ORTE.bergkirche.lat, ORTE.bergkirche.lng], {
    icon: symbol(L, KIRCHE, 'marker-start', 28), title: `${ORTE.bergkirche.name} (Start)`, keyboard: false,
  }).addTo(schicht);
  k.stationsMarker = {};
  for (const nr of nrn) {
    const st = STATIONEN[nr - 1];
    k.stationsMarker[nr] = L.marker([st.lat, st.lng], {
      icon: symbol(L, STERN(nr), 'marker-station', 36), title: `Station ${nr} · ${st.name}`, keyboard: false,
    }).addTo(schicht);
  }
  L.marker([ORTE.lagerhalle.lat, ORTE.lagerhalle.lng], {
    icon: symbol(L, GESCHENK, 'marker-lagerhalle', 34), title: `${ORTE.lagerhalle.name} (Ziel)`, keyboard: false,
  }).addTo(schicht);
  k.schicht = schicht;
  k.team = team;
  k.route = nrn.join('-');
  k.wegKey = undefined;
}

function wegZeichnen(L, team, weg) {
  if (k.linie) { k.linie.remove(); k.linie = null; }
  const key = weg?.key ?? '';
  k.mitStandortFuer = null;
  for (const m of Object.values(k.stationsMarker)) m.getElement()?.classList.remove('ist-ziel');
  if (weg) {
    k.linie = L.polyline(WEGE[key], {
      color: TEAMS[team].farbe, weight: 6, opacity: 0.95, smoothFactor: 0,
      lineCap: 'round', lineJoin: 'round', className: 'route-aktiv', interactive: false,
    }).addTo(k.karte);
    const zielNr = STATIONEN.findIndex((s) => s.name === weg.ziel.name) + 1;
    k.stationsMarker[zielNr]?.getElement()?.classList.add('ist-ziel');
    k.karte.fitBounds(k.linie.getBounds(), { padding: [28, 28], maxZoom: 18, animate: false });
  } else {
    // An der Station oder vor dem Abmarsch: die ganze Runde des Teams zeigen.
    k.karte.fitBounds(k.schicht.getLayers().filter((l) => l.getBounds).reduce(
      (b, l) => b.extend(l.getBounds()), L.latLngBounds([])), { padding: [24, 24], maxZoom: 17, animate: false });
  }
  k.wegKey = key;
}

// Zeichnet oder aktualisiert die Karte für den Takt-Stand. Billig, wenn sich nichts geändert hat.
export function karteZeigen(el, team, phase, schritt) {
  const weg = wegFuer(team, phase, schritt);
  el.dataset.weg = weg?.key ?? '';
  leafletLaden().then((L) => {
    if (!L || !el.isConnected) return;
    if (!k.karte) karteAnlegen(L, el);
    if (el.offsetWidth === 0) return;  // Bildschirm versteckt: beim nächsten Zeigen weiter
    const groesse = k.karte.getSize();
    if (groesse.x !== el.clientWidth || groesse.y !== el.clientHeight) {
      k.karte.invalidateSize({ pan: false });
      k.wegKey = undefined;  // nach dem Verstecken neu einpassen
    }
    // Neu zeichnen bei Teamwechsel oder wenn das Orga-Team die Route geändert hat.
    if (k.team !== team || k.route !== routeVon(team).join('-')) teamZeichnen(L, team);
    if (k.wegKey !== (weg?.key ?? '')) wegZeichnen(L, team, weg);
  });
  return weg;
}

function standortZeichnen() {
  const L = globalThis.L;
  if (!k.karte || !k.standort || !L?.marker) return;
  const ll = [k.standort.lat, k.standort.lng];
  if (k.standortMarker) { k.standortMarker.setLatLng(ll); return; }
  k.standortMarker = L.marker(ll, {
    icon: L.divIcon({ className: 'standort-punkt', iconSize: [18, 18], iconAnchor: [9, 9] }),
    title: 'Euer Standort', keyboard: false, interactive: false, zIndexOffset: 1000,
  }).addTo(k.karte);
}

// Beobachtet den Standort (einmal je Seite). Ablehnung oder kein GPS: still, ohne Meldung.
export function standortVerfolgen(onPos) {
  if (onPos && !k.beiPosition.includes(onPos)) k.beiPosition.push(onPos);
  if (k.beobachtung !== null || !navigator.geolocation?.watchPosition) return;
  k.beobachtung = navigator.geolocation.watchPosition(
    (p) => {
      k.standort = { lat: p.coords.latitude, lng: p.coords.longitude, genau: p.coords.accuracy };
      standortZeichnen();
      for (const fn of k.beiPosition) fn(k.standort);
    },
    () => { /* abgelehnt oder kein Empfang: Karte ohne blauen Punkt */ },
    { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 },
  );
}

// GPS aus (Karte verlassen, an der Station, nach der Feier): spart Akku; der blaue Punkt verschwindet.
export function standortBeenden() {
  if (k.beobachtung !== null) navigator.geolocation?.clearWatch(k.beobachtung);
  k.beobachtung = null;
  k.standort = null;
  if (k.standortMarker) { k.standortMarker.remove(); k.standortMarker = null; }
}

// Abseits des Weges: Ausschnitt einmal je Weg so erweitern, dass der blaue Punkt mit drauf ist.
export function standortEinpassen() {
  const L = globalThis.L;
  if (!k.karte || !k.linie || !k.standort || !L?.latLngBounds || k.mitStandortFuer === k.wegKey) return;
  const rahmen = k.linie.getBounds().extend([k.standort.lat, k.standort.lng]);
  k.karte.fitBounds(rahmen, { padding: [28, 28], maxZoom: 18, animate: false });
  k.mitStandortFuer = k.wegKey;
}

export function letzterStandort() { return k.standort; }

// ---------------------------------------------------------------- Orga-Überblick (#admin)
// Eigene Karte: alle Stationen blass, Team-Marker (Teamfarbe, Rentier) am Ort des letzten Beweisfotos.
// Alle Texte als Text (title, textContent) – nie als HTML.

const orga = { karte: null, el: null, schicht: null };
const TEAM_GROESSE = 36;

function orgaKarteAnlegen(L, el) {
  const box = document.createElement('div');
  box.className = 'karte-leaflet';
  el.append(box);
  el.classList.add('mit-karte');
  const karte = L.map(box, { zoomControl: true, attributionControl: true, fadeAnimation: false, tap: false });
  karte.attributionControl.setPrefix(false);
  L.tileLayer(KACHELN, {
    maxZoom: 19, attribution: NAMENSNENNUNG, referrerPolicy: 'strict-origin-when-cross-origin',
  }).addTo(karte);
  const orte = [...STATIONEN, ORTE.bergkirche, ORTE.lagerhalle].map((o) => [o.lat, o.lng]);
  for (const st of STATIONEN) {
    L.marker([st.lat, st.lng], {
      icon: symbol(L, STERN(st.nr), 'marker-station', 26), title: `Station ${st.nr} · ${st.name}`,
      keyboard: false, interactive: false, opacity: 0.8,
    }).addTo(karte);
  }
  L.marker([ORTE.bergkirche.lat, ORTE.bergkirche.lng], {
    icon: symbol(L, KIRCHE, 'marker-start', 24), title: ORTE.bergkirche.name, keyboard: false, interactive: false,
  }).addTo(karte);
  L.marker([ORTE.lagerhalle.lat, ORTE.lagerhalle.lng], {
    icon: symbol(L, GESCHENK, 'marker-lagerhalle', 28), title: ORTE.lagerhalle.name, keyboard: false, interactive: false,
  }).addTo(karte);
  karte.fitBounds(L.latLngBounds(orte), { padding: [24, 24], maxZoom: 17, animate: false });
  orga.karte = karte;
  orga.el = el;
}

function teamSymbol(L, team, versatz) {
  const t = TEAMS[team];
  const bild = document.createElement('img');
  bild.src = `img/rentiere/${t.key}.svg`;
  bild.alt = '';
  const [dx, dy] = versatz;
  return L.divIcon({
    html: bild, className: 'marker marker-team',
    iconSize: [TEAM_GROESSE, TEAM_GROESSE],
    iconAnchor: [TEAM_GROESSE / 2 - dx, TEAM_GROESSE / 2 - dy],
    popupAnchor: [dx, dy - TEAM_GROESSE / 2],
  });
}

/** Zeichnet die Team-Marker neu. orte: Ergebnis von teamOrte() (ueberblick.js). */
export function ueberblickKarteZeigen(el, orte) {
  return leafletLaden().then((L) => {
    if (!L || !el.isConnected || el.offsetWidth === 0) return false;
    if (!orga.karte) orgaKarteAnlegen(L, el);
    else orga.karte.invalidateSize({ pan: false });
    if (orga.schicht) orga.schicht.remove();
    const schicht = L.layerGroup().addTo(orga.karte);
    for (const o of orte) {
      const t = TEAMS[o.team];
      const m = L.marker([o.ort.lat, o.ort.lng], {
        icon: teamSymbol(L, o.team, o.versatz), title: o.text, keyboard: true,
        zIndexOffset: o.nr === null ? 400 : 600,
      });
      const zettel = document.createElement('span');
      zettel.textContent = o.text;
      m.bindPopup(zettel, { closeButton: false });
      m.addTo(schicht);
      const icon = m.getElement();
      icon.dataset.team = t.key;
      icon.dataset.station = o.nr === null ? '' : String(o.nr);
      icon.style.setProperty('--farbe', t.farbe);
      icon.classList.toggle('ohne-foto', o.nr === null);
    }
    orga.schicht = schicht;
    return true;
  });
}
