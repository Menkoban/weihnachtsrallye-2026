// Orga-Bereich: Formular für Routen und Aufgaben. Baut die Felder, liest sie aus, markiert Fehler.
// Texte gehen nur über value/textContent ins DOM, nie als HTML.
import { TEAMS, STATIONEN } from './daten.js';
import { MAX, FELDER, UHRZEITEN, planFehler, warnungen } from './plan.js';

const BESCHRIFTUNG = { aufgabe: 'Aufgabe', motiv: 'Fotomotiv', gutZuWissen: 'Gut zu wissen' };
const ZEILEN = { aufgabe: 5, motiv: 2, gutZuWissen: 6 };

function el(tag, eigenschaften = {}, ...kinder) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(eigenschaften)) {
    if (k === 'test') e.dataset.test = v;
    else if (k === 'klasse') e.className = v;
    else e[k] = v;
  }
  e.append(...kinder);
  return e;
}

/** Baut die Felder für alle Teams und Stationen und füllt sie mit `plan`. */
export function formularBauen(routenListe, texteListe, plan, beiAenderung) {
  routenListe.replaceChildren(...TEAMS.map((t, team) => {
    const punkt = el('span', { klasse: 'farbe' });
    punkt.style.background = t.farbe;
    const zeile = el('div', { klasse: 'route' }, el('div', { klasse: 'route-team' }, punkt, t.name));
    UHRZEITEN.forEach((uhr, schritt) => {
      const auswahl = el('select', { test: `route-${team}-${schritt}` },
        ...STATIONEN.map((s) => el('option', { value: String(s.nr), textContent: `${s.nr} ${s.name}` })));
      auswahl.setAttribute('aria-label', `${t.name}, ${uhr}`);
      auswahl.addEventListener('change', beiAenderung);
      zeile.append(el('label', {}, uhr, auswahl));
    });
    return zeile;
  }));
  texteListe.replaceChildren(...STATIONEN.map((s) => {
    const kasten = el('details', {}, el('summary', { textContent: `${s.nr} · ${s.name}` }));
    for (const f of FELDER) {
      const feld = el('textarea', { test: `text-${s.nr}-${f}`, rows: ZEILEN[f] });
      feld.maxLength = MAX[f];
      const zaehler = el('span', { klasse: 'zaehler', test: `zaehler-${s.nr}-${f}` });
      feld.addEventListener('input', beiAenderung);
      kasten.append(el('label', { klasse: 'textfeld' }, BESCHRIFTUNG[f], feld, zaehler));
    }
    return kasten;
  }));
  formularFuellen(routenListe, texteListe, plan);
}

export function formularFuellen(routenListe, texteListe, plan) {
  plan.routen.forEach((r, team) => r.forEach((nr, schritt) => {
    routenListe.querySelector(`[data-test="route-${team}-${schritt}"]`).value = String(nr);
  }));
  for (const s of STATIONEN) {
    for (const f of FELDER) texteListe.querySelector(`[data-test="text-${s.nr}-${f}"]`).value = plan.texte[String(s.nr)][f];
  }
}

/** Plan aus den Feldern (ohne Zeitstempel – den setzt das Skript). */
export function formularLesen(routenListe, texteListe) {
  const routen = TEAMS.map((_, team) => UHRZEITEN.map((__, schritt) =>
    Number(routenListe.querySelector(`[data-test="route-${team}-${schritt}"]`).value)));
  const texte = {};
  for (const s of STATIONEN) {
    texte[String(s.nr)] = {};
    for (const f of FELDER) texte[String(s.nr)][f] = texteListe.querySelector(`[data-test="text-${s.nr}-${f}"]`).value;
  }
  return { routen, texte };
}

/** Markiert doppelte Stationen und leere Felder, zählt Zeichen, schreibt Warnungen. Liefert Fehlertext oder null. */
export function formularPruefen(routenListe, texteListe, warnListe) {
  const plan = formularLesen(routenListe, texteListe);
  plan.routen.forEach((r, team) => r.forEach((nr, schritt) => {
    const doppelt = r.indexOf(nr) !== schritt || r.lastIndexOf(nr) !== schritt;
    routenListe.querySelector(`[data-test="route-${team}-${schritt}"]`).classList.toggle('falsch', doppelt);
  }));
  for (const s of STATIONEN) {
    for (const f of FELDER) {
      const feld = texteListe.querySelector(`[data-test="text-${s.nr}-${f}"]`);
      feld.classList.toggle('falsch', feld.value.trim() === '');
      texteListe.querySelector(`[data-test="zaehler-${s.nr}-${f}"]`).textContent = `${feld.value.length}/${MAX[f]}`;
    }
  }
  const fehler = planFehler(plan);
  warnListe.replaceChildren(...(fehler ? [] : warnungen(plan)).map((w) => el('li', { textContent: w })));
  return fehler;
}
