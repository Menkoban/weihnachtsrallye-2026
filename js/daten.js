// Reine Daten der Weihnachtsrallye 2026 – keine Logik.

export const TEAMS = [
  { key: 'rudolph',    name: 'Rudolph',   farbe: '#E00030', start: 1 },
  { key: 'sausewind',  name: 'Sausewind', farbe: '#1E88E5', start: 2 },
  { key: 'gloeckchen', name: 'Glöckchen', farbe: '#2E7D32', start: 3 },
  { key: 'stolzer',    name: 'Stolzer',   farbe: '#7B3FA0', start: 4 },
  { key: 'professor',  name: 'Professor', farbe: '#00796B', start: 5 },
  { key: 'komet',      name: 'Komet',     farbe: '#F57C00', start: 6 },
  { key: 'amor',       name: 'Amor',      farbe: '#D81B60', start: 7 },
  { key: 'donner',     name: 'Donner',    farbe: '#546E7A', start: 8 },
  { key: 'blitz',      name: 'Blitz',     farbe: '#F9A825', start: 9 },
];

// Koordinaten aus Spec 5.1. Wegzeiten gemessen 06.12.2026, Google Maps zu Fuß
// (Minuten): zur nächsten Station im Ring, zur Lagerhalle, von der Bergkirche.
// Texte je Station (Spec 7): Aufgabe (fotografierbar, ohne Material, ohne offene
// Buden), Beweisfoto-Motiv, „Gut zu wissen“ (nur belegte Fakten, Quelle im Kommentar,
// abgerufen 06.12.2026). Entwurf zur Abnahme durch den Auftraggeber.
const TEXTE = {
  1: {
    aufgabe: 'Das Tor ist euer Bilderrahmen: Stellt im Torbogen eine lebende Weihnachtskrippe nach – mit Maria, Josef, Hirten, Engeln, den drei Königen, Ochs und Esel. Wer lieber nicht vorne steht, wird Schaf oder Stern am Rand.',
    motiv: 'Lebende Krippe im Torbogen des Heger Tors',
    // Quelle: https://de.wikipedia.org/wiki/Heger_Tor
    gutZuWissen: 'Das Heger Tor heißt eigentlich Waterloo-Tor: Es wurde 1817 als Denkmal für die Osnabrücker Soldaten gebaut, die 1815 bei Waterloo kämpften. Bezahlt hat es der Osnabrücker Bürger Gerhard Friedrich von Gülich. Den Namen erbte es vom alten Heger Tor der Stadtmauer, das 1815 abgerissen wurde.',
  },
  2: {
    aufgabe: 'Formt vor dem Bucksturm als Team einen Weihnachtsbaum: Die Größten sind der Stamm, alle anderen bilden mit ausgebreiteten Armen die Zweige – unten breit, nach oben immer schmaler. Eine Person macht mit gespreizten Händen über den Köpfen den Stern.',
    motiv: 'Menschlicher Weihnachtsbaum vor dem Bucksturm',
    // Quelle: https://de.wikipedia.org/wiki/Bucksturm
    gutZuWissen: 'Der Bucksturm entstand Anfang des 13. Jahrhunderts als Wachturm der Stadtmauer und war ursprünglich 28 Meter hoch. Im Mittelalter war er das Stadtgefängnis, während der Hexenverfolgung im 16. und 17. Jahrhundert auch Folterkammer. Heute zeigt er eine Ausstellung über die Hexenverfolgung.',
  },
  3: {
    aufgabe: 'Heute seid ihr die Ausstellung: Jede und jeder erstarrt in der Pose einer Weihnachtsfigur – Engel, Schneemann, Nussknacker, Rentier, Christbaumkugel … Stellt euch mit etwas Abstand vor der Kunsthalle auf wie Skulpturen in einem Museumsgarten.',
    motiv: 'Skulpturengarten aus erstarrten Weihnachtsfiguren vor der Kunsthalle',
    // Quelle: https://de.wikipedia.org/wiki/Kunsthalle_Osnabrück
    gutZuWissen: 'Die Kunsthalle ist die ehemalige Kirche des Dominikanerklosters, mit deren Bau um 1283 begonnen wurde. Später diente sie unter anderem als Lager französischer Truppen und als Kaserne. Seit 1993 werden hier Kunstausstellungen gezeigt.',
  },
  4: {
    aufgabe: 'Sucht am Fachwerk des Hotels Walhalla die geschnitzten Figuren unter den Balken. Wählt gemeinsam eine aus und stellt euch so darunter auf, dass alle ihre Haltung nachmachen – Kopf, Arme, Blick, so genau wie möglich.',
    motiv: 'Team unter dem Fachwerk, alle in der Haltung einer geschnitzten Figur',
    // Quelle: https://en.wikipedia.org/wiki/Hotel_Walhalla
    gutZuWissen: 'Das denkmalgeschützte Fachwerkhaus in der Bierstraße ließ Gerdt Heindrich Meuschen 1690 bauen. Die geschnitzten Figuren an den Konsolen zeigen Jesus und die vier Evangelisten. Ein Medaillon über dem Eingang trägt die Familienwappen von Meuschen und seiner Frau.',
  },
  5: {
    aufgabe: 'Stellt auf der Rathaustreppe den Friedensschluss von 1648 als lebendes Bild nach: In der Mitte unterzeichnen zwei Gesandte mit unsichtbarer Feder einen unsichtbaren Vertrag, alle anderen stehen als feierliches Gefolge auf den Stufen und schauen ergriffen zu.',
    motiv: 'Friedensschluss als lebendes Bild auf der Rathaustreppe',
    // Quellen: https://de.wikipedia.org/wiki/Rathaus_Osnabrück (Bauzeit, Friedenssaal),
    // https://en.wikipedia.org/wiki/Osnabrück_Town_Hall (Dreißigjähriger Krieg),
    // https://lwl.org/westfaelischer-friede-download/wfe-t/wfe-txt1-39.htm (Verkündung 25.10.1648)
    gutZuWissen: 'In diesem Rathaus, gebaut von 1487 bis 1512, wurde über den Westfälischen Frieden verhandelt, der 1648 den Dreißigjährigen Krieg beendete. Am 25. Oktober 1648 wurde der Frieden in Osnabrück verkündet. Im Friedenssaal hängen Porträts von 42 Gesandten des Friedenskongresses.',
  },
  6: {
    aufgabe: 'Der Dom hat zwei ungleiche Türme. Baut sie nach: Teilt euch in zwei Gruppen – eine bildet einen breiten, kräftigen Turm, die andere einen schmalen, hohen – und stellt euch so vor den Dom, dass eure Türme neben den echten im Bild sind.',
    motiv: 'Zwei Menschentürme vor den zwei ungleichen Domtürmen',
    // Quelle: https://de.wikipedia.org/wiki/Dom_St._Peter_(Osnabrück)
    gutZuWissen: 'Die erste Kirche an dieser Stelle entstand 785, wenige Jahre nach der Gründung des Bistums durch Karl den Großen. Der Dom hat zwei ungleiche Türme: Der nördliche ist romanisch, der größere südliche wurde von 1509 bis 1544 im gotischen Stil neu gebaut.',
  },
  7: {
    aufgabe: 'Der Platz trägt den Namen des heiligen Nikolaus – also spannt an! Baut als Team ein Schlittengespann: vorne Rentiere in Zweierreihen mit den Händen als Geweih, dahinter der Schlitten aus Hockenden, hinten lenkt der Nikolaus mit unsichtbaren Zügeln.',
    motiv: 'Rentiergespann mit Schlitten und Nikolaus auf dem Nikolaiort',
    // Quelle: https://de.wikipedia.org/wiki/Nikolaiort
    gutZuWissen: 'Der Nikolaiort verdankt seinen Namen einer Nikolauskapelle, die früher hier stand. Heute treffen sich hier die großen Fußgängerstraßen der Innenstadt. Auf dem Platz steht die Bronzeplastik „Mann im November“ von Waldemar Otto.',
  },
  8: {
    aufgabe: 'Stellt euch in einer langen Reihe vor die Marienkirche, legt alle den Kopf in den Nacken und zeigt zur Turmspitze – so, als hättet ihr dort oben gerade den Weihnachtsstern entdeckt. Sind die Buden geöffnet, dürfen sie mit aufs Bild.',
    motiv: 'Ganze Reihe zeigt staunend zur Turmspitze der Marienkirche',
    // Quelle: https://de.wikipedia.org/wiki/St._Marien_(Osnabrück)
    gutZuWissen: 'Die Marienkirche ist die älteste Bürgerkirche Osnabrücks und steht direkt am Markt neben Rathaus und Stadtwaage. Die heutige gotische Hallenkirche war zwischen 1430 und 1440 fertig, eine Vorgängerkirche wird schon 1177 erwähnt. Ihr Westturm ist 80 Meter hoch.',
  },
  9: {
    aufgabe: 'Das Felix-Nussbaum-Haus steckt voller schräger Linien. Sucht euch draußen eine aus – eine Fensterkante oder eine Wandkante – und stellt euch in gleichmäßigem Abstand genau entlang dieser Schräge auf, wie die Lichter einer Lichterkette.',
    motiv: 'Team als Lichterkette entlang einer schrägen Linie des Museumsbaus',
    // Quellen: https://de.wikipedia.org/wiki/Felix-Nussbaum-Haus,
    // https://de.wikipedia.org/wiki/Felix_Nussbaum (Geburt 1904, ermordet in Auschwitz; Todesdatum ungewiss)
    gutZuWissen: 'Das Museum entwarf Daniel Libeskind; es wurde am 16. Juli 1998 eröffnet und war sein erstes fertiggestelltes Gebäude. Mit mehr als 200 Werken zeigt es die weltweit größte Sammlung des Malers Felix Nussbaum. Nussbaum wurde 1904 in Osnabrück geboren und im Konzentrationslager Auschwitz ermordet.',
  },
};

const station = (nr, name, lat, lng, wegMinZurNaechsten, wegMinZurLagerhalle, wegMinVonKirche) => ({
  nr, name, lat, lng,
  wegMinZurNaechsten,
  wegMinZurLagerhalle,
  wegMinVonKirche,
  aufgabe: TEXTE[nr].aufgabe,
  motiv: TEXTE[nr].motiv,
  gutZuWissen: TEXTE[nr].gutZuWissen,
});

export const STATIONEN = [
  //       nr  name                                     lat       lng      nächste Lagerh. Kirche
  station(1, 'Heger Tor',                               52.27626, 8.03883, 2, 1,  4),
  station(2, 'Bucksturm',                               52.27754, 8.03855, 3, 2,  6),
  station(3, 'Kunsthalle (Dominikanerkirche)',          52.27901, 8.03965, 4, 6,  7),
  station(4, 'Bierstraße (Hotel Walhalla)',             52.27729, 8.04039, 1, 4,  7),
  station(5, 'Rathaus des Westfälischen Friedens',      52.27746, 8.04127, 4, 4,  7),
  station(6, 'Dom St. Peter',                           52.27763, 8.04458, 4, 7, 10),
  station(7, 'Nikolaiort',                              52.27578, 8.04446, 4, 6, 10),
  station(8, 'Marienkirche (Marienstraße)',             52.27641, 8.04052, 4, 2,  5),
  station(9, 'Museumsquartier (Felix-Nussbaum-Haus)',   52.27508, 8.03898, 3, 4,  4),
];

export const ORTE = {
  bergkirche: { lat: 52.27666, lng: 8.03583, name: 'Bergkirche' },
  lagerhalle: { lat: 52.27611, lng: 8.03935, name: 'Lagerhalle', adresse: 'Rolandsmauer 26' },
};

export const KONFIG = {
  datum: '2026-12-17',
  skriptUrl: 'https://script.google.com/macros/s/AKfycbxU_5eR7UEfXxLCfO7Ulq2I_5nXX5NdwvrGYtBiipsQWRHql8tpFLMSVFIi6z83bobfUA/exec',
  loeschfrist: '14.01.2027',
  // Steht im Datenschutzhinweis; Name und Kontakt trägt der Auftraggeber noch ein.
  verantwortlich: 'das Orga-Team der Weihnachtsfeier des Studienseminars Osnabrück',
};
