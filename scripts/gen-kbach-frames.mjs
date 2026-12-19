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

// ---- Name plates (wide, low cartouche, ~3.5:1) for the framed honor roll ----------------------
// Pointed kbach flame ends, a small crest at the middle of the top and bottom edges, a metallic
// gradient edge and a light centre for the name. Drawn as one quadrant and mirrored.
const PW = 1400, PH = 400;
// Top-left quadrant of the outer silhouette: from the left tip (20,200) to the top centre (700,26).
const QUAD =
  'M20,200 C58,190 96,170 118,138 C130,120 128,104 112,92 C140,92 168,96 190,104 ' +
  'C206,100 224,92 252,88 L560,88 C600,88 626,70 650,52 C664,40 682,30 700,26 L704,26 L704,204 L20,204 Z';
const OPEN = QUAD.replace(' L704,26 L704,204 L20,204 Z', '');
function plate({ dark, light, mid, accent }) {
  // fill = closed quadrant (seam hidden by a hairline of the same fill); line = open outline only
  const q = (fill, extra = '') =>
    fill === 'none'
      ? `<path d="${OPEN}" fill="none" ${extra}/>`
      : `<path d="${QUAD}" fill="${fill}" stroke="${fill}" stroke-width="1.5"/><path d="${OPEN}" fill="none" ${extra}/>`;
  const quads = (fill, extra) =>
    `${q(fill, extra)}<g transform="translate(${PW} 0) scale(-1 1)">${q(fill, extra)}</g>` +
    `<g transform="translate(0 ${PH}) scale(1 -1)">${q(fill, extra)}</g>` +
    `<g transform="translate(${PW} ${PH}) scale(-1 -1)">${q(fill, extra)}</g>`;
  // flame tendril and jewel at the left end (mirrored to the other three ends)
  const flame = `<path d="M44,200 C70,186 92,168 104,146 C112,132 124,128 134,136 C126,138 124,148 130,158" fill="none" stroke="${accent}" stroke-width="7" stroke-linecap="round"/>
<circle cx="150" cy="200" r="10" fill="${accent}"/><circle cx="150" cy="200" r="4" fill="${dark}"/>`;
  const ends =
    `<g>${flame}</g><g transform="translate(${PW} 0) scale(-1 1)">${flame}</g>` +
    `<g transform="translate(0 ${PH}) scale(1 -1)">${flame}</g><g transform="translate(${PW} ${PH}) scale(-1 -1)">${flame}</g>`;
  // crest: small lotus bud at top and bottom centre
  const crest = (flip) => `<g transform="${flip ? `translate(0 ${PH}) scale(1 -1)` : ''}">
<path d="M700,40 C690,56 686,70 700,80 C714,70 710,56 700,40Z" fill="${accent}"/>
<path d="M672,66 C684,66 692,74 700,84 C708,74 716,66 728,66 C716,60 708,66 700,64 C692,66 684,60 672,66Z" fill="${accent}"/></g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${PW} ${PH}" width="${PW}" height="${PH}">
<defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="0" y1="26" x2="0" y2="200">
<stop offset="0" stop-color="${dark}"/><stop offset="0.45" stop-color="${light}"/><stop offset="1" stop-color="${mid}"/></linearGradient>
<linearGradient id="p" gradientUnits="userSpaceOnUse" x1="0" y1="110" x2="0" y2="200"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#fff8e6"/></linearGradient></defs>
${quads('url(#g)', `stroke="${dark}" stroke-width="4"`)}
<g transform="translate(700 200) scale(0.9 0.8) translate(-700 -200)">${quads('url(#p)', `stroke="${dark}" stroke-width="4"`)}</g>
<g transform="translate(700 200) scale(0.86 0.74) translate(-700 -200)"><g fill="none" stroke="${accent}" stroke-width="3">${quads('none', `stroke="${accent}" stroke-width="3"`)}</g></g>
${ends}
${crest(false)}${crest(true)}
</svg>
`;
}
const plates = {
  'plate-gold': { dark: '#7a4d00', light: '#f6d873', mid: '#c9971c', accent: '#8a5a00' },
  'plate-blue': { dark: '#14307a', light: '#7ab2f5', mid: '#2a56c4', accent: '#14307a' },
  'plate-red': { dark: '#6e1212', light: '#f59a8a', mid: '#b32525', accent: '#6e1212' },
  'plate-green': { dark: '#0f4a24', light: '#7fdc9e', mid: '#1f8a4a', accent: '#0f4a24' },
  'plate-orange': { dark: '#8a3208', light: '#fdc27e', mid: '#d9661a', accent: '#8a3208' },
};
for (const [name, d] of Object.entries(plates)) writeFileSync(`public/images/frames/${name}.svg`, plate(d));
console.log('plates ok');
