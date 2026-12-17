// =====================================================================
//  The 12 badge designs, drawn as inline SVG (sharp on every screen, no
//  image files). Each is a round medal with two ribbon tails and an icon,
//  in dark teal (INK) plus one or two accent colours, to match the green theme.
//  To recolour every badge, change INK below.
//
//  The SVG strings below are FIXED text written by us. User text (badge
//  names) is never put inside them; it goes into <title> via textContent.
// =====================================================================

const INK = '#00736B';   // dark teal: medal ring, outlines and icons
const SKY = '#6DCFF6', PINK = '#F7B7D3', YELLOW = '#FFF32A', LIME = '#BFD730';

// Each design: label, inner circle colour, ribbon colour, icon drawing.
// Icons are drawn in the 100 x 120 box, centred on (50, 50).
export const DESIGNS = {
  star: {
    label: 'Star', inner: YELLOW, ribbon: SKY,
    icon: `<polygon fill="${INK}" points="50,31 55,44 69,44 58,53 62,67 50,59 38,67 42,53 31,44 45,44"/>`,
  },
  thumbs_up: {
    label: 'Thumbs-up', inner: LIME, ribbon: SKY,
    icon: `<rect fill="${INK}" x="33" y="49" width="8" height="19" rx="1.5"/>
           <path fill="${INK}" d="M44 49 L51 37 Q53 32 57 34 Q60 36 58 42 L56 47 H65 Q70 47 69 52 L66 64 Q65 68 60 68 H44 Z"/>`,
  },
  heart: {
    label: 'Heart', inner: PINK, ribbon: YELLOW,
    icon: `<path fill="${INK}" d="M50 68 C31 56 29 40 39 36 C45 34 49 38 50 42 C51 38 55 34 61 36 C71 40 69 56 50 68 Z"/>`,
  },
  trophy: {
    label: 'Trophy', inner: YELLOW, ribbon: PINK,
    icon: `<path fill="none" stroke="${INK}" stroke-width="3.5" d="M39 37 H31 Q31 48 41 50 M61 37 H69 Q69 48 59 50"/>
           <path fill="${INK}" d="M38 32 H62 V42 Q62 55 50 57 Q38 55 38 42 Z"/>
           <rect fill="${INK}" x="47" y="56" width="6" height="7"/>
           <rect fill="${INK}" x="40" y="62" width="20" height="6" rx="1.5"/>`,
  },
  rocket: {
    label: 'Rocket', inner: SKY, ribbon: PINK,
    icon: `<path fill="${INK}" d="M50 29 Q61 40 58 60 H42 Q39 40 50 29 Z"/>
           <circle fill="${SKY}" cx="50" cy="44" r="4.5"/>
           <path fill="${INK}" d="M42 50 L35 63 H42 Z M58 50 L65 63 H58 Z"/>
           <path fill="${INK}" d="M45 62 H55 L50 71 Z"/>`,
  },
  bolt: {
    label: 'Lightning bolt', inner: YELLOW, ribbon: LIME,
    icon: `<path fill="${INK}" d="M55 29 L37 54 H48 L44 71 L63 45 H52 Z"/>`,
  },
  crown: {
    label: 'Crown', inner: YELLOW, ribbon: SKY,
    icon: `<path fill="${INK}" d="M33 62 V40 L42 50 L50 35 L58 50 L67 40 V62 Z"/>
           <rect fill="${INK}" x="33" y="64" width="34" height="5" rx="1.5"/>`,
  },
  rosette: {
    label: 'Rosette', inner: PINK, ribbon: LIME,
    icon: `<polygon fill="${INK}" points="50,30 54,38 62,34 62,43 70,46 64,52 70,58 62,61 62,70 54,66 50,74 46,66 38,70 38,61 30,58 36,52 30,46 38,43 38,34 46,38"/>
           <circle fill="${LIME}" cx="50" cy="52" r="8"/>`,
  },
  bulb: {
    label: 'Light bulb', inner: YELLOW, ribbon: LIME,
    icon: `<path fill="${INK}" d="M50 30 A13 13 0 0 1 58 54 V60 H42 V54 A13 13 0 0 1 50 30 Z"/>
           <rect fill="${INK}" x="43" y="62" width="14" height="3.5" rx="1"/>
           <rect fill="${INK}" x="45" y="67" width="10" height="3.5" rx="1"/>`,
  },
  book: {
    label: 'Book', inner: SKY, ribbon: YELLOW,
    icon: `<path fill="${INK}" d="M48.5 39 Q41 34 32 35 V63 Q41 62 48.5 67 Z M51.5 39 Q59 34 68 35 V63 Q59 62 51.5 67 Z"/>`,
  },
  target: {
    label: 'Target', inner: LIME, ribbon: PINK,
    icon: `<circle fill="${INK}" cx="50" cy="50" r="18"/>
           <circle fill="${LIME}" cx="50" cy="50" r="12.5"/>
           <circle fill="${INK}" cx="50" cy="50" r="7"/>
           <circle fill="${LIME}" cx="50" cy="50" r="2.5"/>`,
  },
  shield: {
    label: 'Shield with a tick', inner: SKY, ribbon: LIME,
    icon: `<path fill="${INK}" d="M50 30 L66 36 V47 Q66 63 50 71 Q34 63 34 47 V36 Z"/>
           <path fill="none" stroke="${LIME}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" d="M42 50 L48 56 L59 44"/>`,
  },
};

export const DESIGN_KEYS = Object.keys(DESIGNS);

/** SVG source for one design (fixed text only). */
function svgSource(key) {
  const d = DESIGNS[key] || DESIGNS.star;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 120" role="img" focusable="false">
    <title></title>
    <path fill="${d.ribbon}" stroke="${INK}" stroke-width="2" stroke-linejoin="round" d="M34 76 L24 114 L34 107 L41 116 L48 84 Z"/>
    <path fill="${d.ribbon}" stroke="${INK}" stroke-width="2" stroke-linejoin="round" d="M66 76 L76 114 L66 107 L59 116 L52 84 Z"/>
    <circle cx="50" cy="50" r="40" fill="${INK}"/>
    <circle cx="50" cy="50" r="31" fill="${d.inner}"/>
    <circle cx="50" cy="50" r="35.5" fill="none" stroke="${d.inner}" stroke-width="1.5" stroke-dasharray="2 3"/>
    ${d.icon}
  </svg>`;
}

/**
 * Returns an <svg> element for a badge. `title` (e.g. the badge name) is
 * read out by screen readers; pass '' for decorative use next to a visible name.
 */
export function badgeSvg(designKey, { size = 64, title = '' } = {}) {
  const key = DESIGNS[designKey] ? designKey : 'star';
  const doc = new DOMParser().parseFromString(svgSource(key), 'image/svg+xml');
  const svg = document.importNode(doc.documentElement, true);
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(Math.round(size * 1.2)));
  svg.setAttribute('class', 'badge-svg');
  const t = svg.querySelector('title');
  if (title) {
    t.textContent = title;                 // safe: textContent
  } else {
    t.remove();
    svg.setAttribute('aria-hidden', 'true');
    svg.removeAttribute('role');
  }
  return svg;
}
