// Service Worker der Weihnachtsrallye: Seite, Aufgaben und Stadtplan-Bibliothek offline vorrätig.
// - Beim Installieren: alle eigenen Dateien (DATEIEN) in den Vorrat VERSION.
// - Seite, Skripte, Stile: erst das Netz (damit Änderungen ankommen), ohne Netz der Vorrat.
// - Bilder, Leaflet: aus dem Vorrat, sonst Netz.
// - Kartenkacheln (OSM): nur gespeichert, was angesehen wurde (OSM erlaubt kein Vorab-Laden),
//   höchstens MAX_KACHELN, die ältesten fliegen zuerst raus.
// - Alles andere (Apps Script, POST, fremde Adressen) fasst der Service Worker nicht an.
// Neue Fassung veröffentlichen: VERSION hochzählen, damit der alte Vorrat ersetzt wird.
const VERSION = 'rallye-2026-7';
const KACHELN = 'rallye-kacheln';
const MAX_KACHELN = 300;
const KACHEL_HOST = 'tile.openstreetmap.org';
const NETZ_WARTEN_MS = 4000; // schlechtes Netz: so lange aufs Netz warten, dann der Vorrat

// Alle veröffentlichten Dateien außer sw.js (Vollständigkeit prüft pruefung/test_offline.py).
const DATEIEN = [
  'css/app.css',
  'img/apple-touch-icon.png',
  'img/icon-192.png',
  'img/icon-512.png',
  'img/icon-maskable-512.png',
  'img/rentiere/amor.svg',
  'img/rentiere/blitz.svg',
  'img/rentiere/donner.svg',
  'img/rentiere/gloeckchen.svg',
  'img/rentiere/komet.svg',
  'img/rentiere/professor.svg',
  'img/rentiere/rudolph.svg',
  'img/rentiere/sausewind.svg',
  'img/rentiere/stolzer.svg',
  'index.html',
  'js/app.js',
  'js/daten.js',
  'js/farbe.js',
  'js/foto.js',
  'js/geo.js',
  'js/karte.js',
  'js/navi.js',
  'js/orgaplan.js',
  'js/plan.js',
  'js/schiedsrichter.js',
  'js/speicher.js',
  'js/takt.js',
  'js/ueberblick.js',
  'js/wege.js',
  'manifest.webmanifest',
  'vendor/leaflet/LICENSE',
  'vendor/leaflet/leaflet.css',
  'vendor/leaflet/leaflet.js',
];

const BASIS = new URL('./', self.location).href; // z. B. https://…/weihnachtsrallye-2026/
const START = BASIS + 'index.html';

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const vorrat = await caches.open(VERSION);
    // cache: 'reload' – nie eine alte Fassung aus dem Browser-Zwischenspeicher übernehmen
    await vorrat.addAll(DATEIEN.map((d) => new Request(BASIS + d, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name !== VERSION && name !== KACHELN) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return; // Uploads, Auslosen: immer direkt ans Netz
  const url = new URL(req.url);
  if (url.hostname === KACHEL_HOST) {
    e.respondWith(kachel(req));
    return;
  }
  if (!req.url.startsWith(BASIS)) return; // Apps Script, Router, alles Fremde: nicht anfassen
  const seite = req.mode === 'navigate' || url.pathname.endsWith('/');
  const schluessel = seite ? START : url.origin + url.pathname; // ohne ?skript=… usw.
  if (seite || /\.(html|js|css|webmanifest)$/.test(url.pathname) && !url.pathname.includes('/vendor/')) {
    e.respondWith(erstNetz(req, schluessel));
  } else {
    e.respondWith(erstVorrat(req, schluessel));
  }
});

async function ausVorrat(schluessel) {
  return (await caches.open(VERSION)).match(schluessel);
}

async function merken(schluessel, antwort) {
  if (antwort.ok && antwort.type === 'basic' && !antwort.redirected) {
    await (await caches.open(VERSION)).put(schluessel, antwort.clone());
  }
  return antwort;
}

async function erstNetz(req, schluessel) {
  // no-cache: am Server nachfragen statt GitHub Pages' max-age=600 abzuwarten (Korrektur kurz vorher).
  // Ein Seitenaufruf (mode navigate) lässt sich nicht mit Optionen kopieren, daher neu über die Adresse;
  // redirect wie beim Original, damit eine Weiterleitung nie als fertige Seite ankommt.
  const frisch = new Request(req.url, {
    cache: 'no-cache',
    credentials: 'same-origin',
    redirect: req.mode === 'navigate' ? 'manual' : 'follow',
  });
  const netz = fetch(frisch).then((a) => merken(schluessel, a));
  netz.catch(() => {});
  const zuLangsam = new Promise((fertig) => setTimeout(fertig, NETZ_WARTEN_MS, null));
  try {
    const erste = await Promise.race([netz, zuLangsam]);
    if (erste) return erste;
    return (await ausVorrat(schluessel)) || (await netz);
  } catch (fehler) {
    const alt = await ausVorrat(schluessel);
    if (alt) return alt;
    throw fehler;
  }
}

async function erstVorrat(req, schluessel) {
  return (await ausVorrat(schluessel)) || merken(schluessel, await fetch(req));
}

// Kacheln: angesehene Kacheln bleiben, höchstens MAX_KACHELN. Abruf mit CORS (OSM erlaubt es),
// damit keine undurchsichtigen Antworten den Speicher aufblähen. OSM verlangt einen Referer: gesendet
// wird nur die Herkunft (https://…github.io/), nie Pfad, Abfrage oder #team.
let aufraeumen = Promise.resolve();

async function kachel(req) {
  const speicher = await caches.open(KACHELN);
  const da = await speicher.match(req.url);
  if (da) return da;
  let antwort;
  try {
    antwort = await fetch(new Request(req.url, { mode: 'cors', credentials: 'omit', referrer: BASIS, referrerPolicy: 'strict-origin-when-cross-origin' }));
  } catch {
    return fetch(req); // ohne CORS: wie ohne Service Worker, nur nicht speichern
  }
  if (antwort.ok) {
    const kopie = antwort.clone();
    aufraeumen = aufraeumen.then(async () => {
      await speicher.put(req.url, kopie);
      const schluessel = await speicher.keys();
      for (let i = 0; i < schluessel.length - MAX_KACHELN; i++) await speicher.delete(schluessel[i]);
    }).catch(() => {});
  }
  return antwort;
}
