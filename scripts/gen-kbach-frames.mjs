// Draws the app's own SVG kbach frames (public/images/frames/kbach-*.svg). Original artwork made
// for KruDesk — no third-party images, no licence attached. Run: node scripts/gen-kbach-frames.mjs
import { writeFileSync } from 'node:fs';
const W = 2048, H = 1448;
const f = (n) => +n.toFixed(1);

const petal = (x, y, rot, s, fill) =>
  `<path transform="translate(${f(x)} ${f(y)}) rotate(${rot}) scale(${s})" d="M0,-26 C14,-12 14,12 0,26 C-14,12 -14,-12 0,-26Z" fill="${fill}"/>`;
const diamond = (x, y, rot, s, fill) =>
  `<path transform="translate(${f(x)} ${f(y)}) rotate(${rot}) scale(${s})" d="M0,-22 L16,0 L0,22 L-16,0Z" fill="${fill}"/>`;

/** Corner medallion + two flame tendrils, drawn for the top-left corner (0..260). */
function corner(C, A) {
  const c = 93;
  let g = '';
  // lotus rosette
  for (let a = 0; a < 360; a += 45) g += `<ellipse cx="${c}" cy="${c - 40}" rx="15" ry="34" fill="${C}" transform="rotate(${a} ${c} ${c})"/>`;
  for (let a = 22.5; a < 360; a += 45) g += `<ellipse cx="${c}" cy="${c - 30}" rx="8" ry="20" fill="${A}" transform="rotate(${a} ${c} ${c})"/>`;
  g += `<circle cx="${c}" cy="${c}" r="20" fill="#fff" stroke="${C}" stroke-width="5"/><circle cx="${c}" cy="${c}" r="9" fill="${A}"/>`;
  // flame tendrils along the top and left sides (mirrored for the left side)
  const tendril = `<path d="M150,93 C185,50 225,128 262,86 C285,60 312,92 292,112 C280,124 262,114 270,100" fill="none" stroke="${C}" stroke-width="7" stroke-linecap="round"/>
    <path d="M150,93 C180,112 205,70 235,93" fill="none" stroke="${A}" stroke-width="5" stroke-linecap="round"/>
    <circle cx="270" cy="100" r="5" fill="${A}"/>`;
  g += tendril;
  g += `<g transform="translate(186 0) scale(-1 1) rotate(90 93 93) translate(0 0)"></g>`;
  g += `<g transform="matrix(0 1 1 0 0 0)">${tendril}</g>`;
  return g;
}

function frame({ C, A, motif }) {
  const m = motif === 'lotus' ? petal : diamond;
  let band = '';
  const step = 64;
  for (let x = 330; x <= W - 330; x += step) {
    band += m(x, 93, 90, 0.7, C) + m(x, H - 93, 90, 0.7, C);
    band += `<circle cx="${x + step / 2}" cy="93" r="5" fill="${A}"/><circle cx="${x + step / 2}" cy="${H - 93}" r="5" fill="${A}"/>`;
  }
  for (let y = 330; y <= H - 330; y += step) {
    band += m(93, y, 0, 0.7, C) + m(W - 93, y, 0, 0.7, C);
    band += `<circle cx="93" cy="${y + step / 2}" r="5" fill="${A}"/><circle cx="${W - 93}" cy="${y + step / 2}" r="5" fill="${A}"/>`;
  }
  const k = corner(C, A);
  const corners = `<g>${k}</g>
<g transform="translate(${W} 0) scale(-1 1)">${k}</g>
<g transform="translate(0 ${H}) scale(1 -1)">${k}</g>
<g transform="translate(${W} ${H}) scale(-1 -1)">${k}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
<rect x="14" y="14" width="${W - 28}" height="${H - 28}" fill="none" stroke="${C}" stroke-width="12"/>
<rect x="34" y="34" width="${W - 68}" height="${H - 68}" fill="none" stroke="${A}" stroke-width="4"/>
<rect x="150" y="150" width="${W - 300}" height="${H - 300}" fill="none" stroke="${A}" stroke-width="5"/>
<rect x="160" y="160" width="${W - 320}" height="${H - 320}" fill="none" stroke="${C}" stroke-width="2"/>
${band}
${corners}
</svg>
`;
}

const defs = {
  'kbach-red': { C: '#9b1c1c', A: '#c9a227', motif: 'lotus' },
  'kbach-navy': { C: '#1e3a8a', A: '#c9a227', motif: 'diamond' },
  'kbach-green': { C: '#166534', A: '#c9a227', motif: 'lotus' },
  'kbach-purple': { C: '#5b21b6', A: '#c9a227', motif: 'diamond' },
  'kbach-gold': { C: '#b8860b', A: '#e3b93c', motif: 'lotus' },
};
for (const [name, d] of Object.entries(defs)) writeFileSync(`public/images/frames/${name}.svg`, frame(d));
console.log('ok');
