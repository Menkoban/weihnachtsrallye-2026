// Lesbare Schrift auf Teamfarben (WCAG-Kontrast, Ziel ≥ 4,5 : 1).

function leuchtdichte(hex) {
  const kanal = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * kanal[0] + 0.7152 * kanal[1] + 0.0722 * kanal[2];
}

/** Kontrastverhältnis zweier Farben '#RRGGBB' (1 … 21). */
export function kontrast(a, b) {
  const x = leuchtdichte(a);
  const y = leuchtdichte(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** Schriftfarbe auf `hintergrund`: Weiß, sonst Anthrazit, sonst Schwarz – die erste mit ≥ 4,5. */
export function textAufFarbe(hintergrund) {
  for (const f of ['#FFFFFF', '#303030', '#000000']) {
    if (kontrast(f, hintergrund) >= 4.5) return f;
  }
  return '#000000';
}
