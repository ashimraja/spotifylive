/**
 * Draws one original cover per catalog track into public/artwork.
 * Each album has its own visual family; the track id seeds the variation.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { Resvg } from '@resvg/resvg-js';
import type { CatalogTrack } from '../shared/api.js';

const S = 640;

function random(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h += 0x6d2b79f5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const svg = (defs: string, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}"><defs>${defs}</defs>${body}</svg>`;

const vertical = (id: string, stops: string[]) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops
    .map((c, i) => `<stop offset="${i / (stops.length - 1)}" stop-color="${c}"/>`)
    .join('')}</linearGradient>`;

/** A record-grooved moon at a different phase over water. */
function nocturne(r: () => number) {
  const skies = [
    ['#0B1030', '#27336F', '#C98A6B'],
    ['#071A2B', '#0F4C5C', '#E3B778'],
    ['#1A0F2E', '#5B2A5E', '#E58F7B'],
    ['#0A1626', '#2B4A7F', '#9FC1D9'],
    ['#101820', '#30475E', '#F2A365'],
  ];
  const sky = skies[Math.floor(r() * skies.length)]!;
  const cx = 200 + r() * 240;
  const cy = 210 + r() * 60;
  const R = 120 + r() * 40;
  const shift = (r() > 0.5 ? 1 : -1) * R * (0.35 + r() * 0.8);
  const water = 430;
  const stars = Array.from({ length: 46 }, () => {
    const o = (0.25 + r() * 0.65).toFixed(2);
    return `<circle cx="${(r() * S).toFixed(0)}" cy="${(r() * water).toFixed(0)}" r="${(0.7 + r() * 1.6).toFixed(1)}" fill="#fff" opacity="${o}"/>`;
  }).join('');
  const grooves = Array.from({ length: 9 }, (_, i) =>
    `<circle cx="${cx}" cy="${cy}" r="${(R * (i + 1)) / 10}" fill="none" stroke="#B98F3C" stroke-width="1.4" opacity=".38"/>`).join('');
  const ripples = Array.from({ length: 17 }, (_, i) => {
    const y = water + 12 + i * 12;
    const w = R * (0.5 + r() * 0.9) * (1 + i * 0.03);
    return `<rect x="${(cx - w + (r() - 0.5) * 40).toFixed(0)}" y="${y}" width="${(w * 2).toFixed(0)}" height="${(2 + r() * 4).toFixed(1)}" rx="3" fill="#F6DC9A" opacity="${(0.65 - i * 0.033).toFixed(2)}"/>`;
  }).join('');
  return svg(
    vertical('sky', sky) + vertical('sea', [sky[1]!, sky[0]!]) +
      `<mask id="phase"><rect width="${S}" height="${S}" fill="#000"/><circle cx="${cx}" cy="${cy}" r="${R}" fill="#fff"/><circle cx="${cx + shift}" cy="${cy - 14}" r="${R * 0.98}" fill="#000"/></mask>` +
      `<radialGradient id="glow"><stop offset="0" stop-color="#F6DC9A" stop-opacity=".45"/><stop offset="1" stop-color="#F6DC9A" stop-opacity="0"/></radialGradient>`,
    `<rect width="${S}" height="${water}" fill="url(#sky)"/>${stars}<circle cx="${cx}" cy="${cy}" r="${R * 2.1}" fill="url(#glow)"/>` +
      `<circle cx="${cx}" cy="${cy}" r="${R}" fill="${sky[0]}" opacity=".45"/>` +
      `<g mask="url(#phase)"><circle cx="${cx}" cy="${cy}" r="${R}" fill="#F6DC9A"/>${grooves}</g>` +
      `<rect y="${water}" width="${S}" height="${S - water}" fill="url(#sea)"/>${ripples}`,
  );
}

/** Interlocking arcs that repeat like voices in a canon. */
function canon(r: () => number) {
  const palettes = [
    ['#3B0D1C', '#E8B04A', '#D9573F', '#F4E3C1'],
    ['#12312B', '#E9C46A', '#E76F51', '#F1EAD8'],
    ['#1F2041', '#F0A868', '#D1495B', '#F5E9D3'],
    ['#2D1E2F', '#F1D302', '#C1666B', '#EDE0D4'],
  ];
  const [bg, a, b, c] = palettes[Math.floor(r() * palettes.length)]! as [string, string, string, string];
  const cells = 4;
  const cell = S / cells;
  let body = `<rect width="${S}" height="${S}" fill="${bg}"/>`;
  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      const turn = Math.floor(r() * 4) * 90;
      const color = [a, b, c][Math.floor(r() * 3)];
      const rings = [1, 0.76, 0.52, 0.28].map((k, i) =>
        `<path d="M0 0H${cell * k}A${cell * k} ${cell * k} 0 0 1 0 ${cell * k}Z" fill="${i % 2 ? bg : color}"/>`).join('');
      body += `<g transform="translate(${x * cell} ${y * cell}) rotate(${turn} ${cell / 2} ${cell / 2})">${rings}</g>`;
    }
  }
  return svg('', body);
}

/** Layered ridgelines at first light. */
function ridges(r: () => number) {
  const palettes = [
    ['#FFB38A', '#F46D75', '#7A2E6E', '#1D1238'],
    ['#FFE0A3', '#F2856D', '#4C3B71', '#151230'],
    ['#BFE6E0', '#4FA3A5', '#1F4E6B', '#0B1B2E'],
    ['#F9C6D7', '#B46A9E', '#4A3A78', '#141233'],
    ['#FCE38A', '#F38181', '#6A3E78', '#1B1436'],
  ];
  const p = palettes[Math.floor(r() * palettes.length)]! as [string, string, string, string];
  const layers = 7;
  let body = `<rect width="${S}" height="${S}" fill="url(#sky)"/><circle cx="${(160 + r() * 320).toFixed(0)}" cy="${(170 + r() * 60).toFixed(0)}" r="${(56 + r() * 36).toFixed(0)}" fill="#FFF6DF" opacity=".92"/>`;
  const mix = (from: string, to: string, t: number) =>
    '#' + [1, 3, 5].map(i => Math.round(parseInt(from.slice(i, i + 2), 16) * (1 - t) + parseInt(to.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
  for (let l = 0; l < layers; l++) {
    const base = 250 + l * 58;
    const phase = r() * 6;
    let d = `M0 ${S}`;
    for (let x = 0; x <= S; x += 16) {
      const y = base - Math.abs(Math.sin(x / (70 + l * 12) + phase)) * (92 - l * 8) - Math.sin(x / 31 + phase * 2) * 11 - r() * 7;
      d += `L${x} ${y.toFixed(1)}`;
    }
    body += `<path d="${d}L${S} ${S}Z" fill="${mix(p[2], p[3], l / (layers - 1))}" opacity="${(0.55 + l * 0.075).toFixed(2)}"/>`;
  }
  return svg(vertical('sky', [p[0], p[1], p[2]]), body);
}

const tracks: CatalogTrack[] = JSON.parse(await readFile(new URL('../src/data/catalog.json', import.meta.url), 'utf8'));
const out = new URL('../public/artwork/', import.meta.url);
await mkdir(out, { recursive: true });
for (const track of tracks) {
  const draw = track.id.startsWith('chopin') ? nocturne : track.id.startsWith('goldberg') ? canon : ridges;
  await writeFile(new URL(`${track.id}.png`, out), new Resvg(draw(random(`nocturne:${track.id}`))).render().asPng());
}
console.log(`Drew ${tracks.length} covers`);
