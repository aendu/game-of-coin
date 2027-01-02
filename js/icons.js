// Hand-drawn 24×24 SVG icons for the goods. They use currentColor,
// so the swatch decides the ink colour (dark on light, light on dark).
const P = {
  // onion: bulb with a sprout
  onions: '<path d="M12 7c4 2 7 5 7 9a7 5 0 0 1-14 0c0-4 3-7 7-9z" fill="currentColor"/><path d="M12 7V2.5M12 4c1.5-1.5 3-2 4-2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/><path d="M12 10v10M9 11c-1 3-1 6 0 9M15 11c1 3 1 6 0 9" stroke="var(--sw)" stroke-width="1" fill="none"/>',
  // salt: a heap of crystals
  salt: '<path d="M3 20 8 11l3 4 3-6 7 11z" fill="currentColor"/><path d="M6 6h2v2H6zM11 3h2v2h-2zM16 6h2v2h-2z" fill="currentColor"/>',
  // ale: a tankard with foam
  ale: '<path d="M5 7h10v13H5z" fill="currentColor"/><path d="M15 10h2.5a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H15" stroke="currentColor" stroke-width="2" fill="none"/><path d="M4 7a3 3 0 0 1 4-2 3 3 0 0 1 5 0 2.5 2.5 0 0 1 3 2z" fill="currentColor"/><path d="M8 10v7M12 10v7" stroke="var(--sw)" stroke-width="1.2"/>',
  // furs: a pelt
  furs: '<path d="M7 3h10l1 4 3 2-2 3 1 5-3 1-1 3H8l-1-3-3-1 1-5-2-3 3-2z" fill="currentColor"/><path d="M12 6v12" stroke="var(--sw)" stroke-width="1.2" stroke-dasharray="1.5 1.5"/>',
  // whale oil: a lamp with a flame
  whaleoil: '<path d="M3 14c0-2 4-3 9-3s9 1 9 3-3 4-9 4-9-2-9-4z" fill="currentColor"/><path d="M19 13l3-3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M12 3c1 2 2.5 3 2.5 5a2.5 2.5 0 0 1-5 0c0-2 1.5-3 2.5-5z" fill="currentColor"/><path d="M8 20h8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  // gold ore: a nugget in rock
  goldore: '<path d="M3 17 6 8l6-3 7 3 2 9-6 3H8z" fill="currentColor"/><path d="M8 12l3-2 3 1 1 3-3 2-3-1z" fill="var(--sw)"/>',
  // steel: an ingot
  steel: '<path d="M2 17 6 9h12l4 8z" fill="currentColor"/><path d="M6 9l2 3h8l2-3M8 12 6 17M16 12l2 5" stroke="var(--sw)" stroke-width="1.2" fill="none"/>',
  // runic bronze: a round shield with a rune
  runic: '<circle cx="12" cy="12" r="9" fill="currentColor"/><path d="M12 6v12M12 9l3-3M12 12l-3-3M12 14l3 3" stroke="var(--sw)" stroke-width="1.6" stroke-linecap="round" fill="none"/>',
  // plunder: a loot sack
  plunder: '<path d="M8 7h8l-1.5 2.5C18 11 20 14 20 17a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4c0-3 2-6 5.5-7.5z" fill="currentColor"/><path d="M8 4h8l-2 3h-4z" fill="currentColor"/><path d="M9 14l6 0M12 11v6" stroke="var(--sw)" stroke-width="1.4"/>',
  // arbor gold: a wine bottle
  arbor: '<path d="M10 2h4v5c2 1 3 3 3 5v9H7v-9c0-2 1-4 3-5z" fill="currentColor"/><path d="M9 13h6v5H9z" fill="var(--sw)"/>',
  // grain: a wheat ear
  grain: '<path d="M12 22V6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><g fill="currentColor"><ellipse cx="9.5" cy="9" rx="2" ry="3" transform="rotate(-30 9.5 9)"/><ellipse cx="14.5" cy="9" rx="2" ry="3" transform="rotate(30 14.5 9)"/><ellipse cx="9.5" cy="14" rx="2" ry="3" transform="rotate(-30 9.5 14)"/><ellipse cx="14.5" cy="14" rx="2" ry="3" transform="rotate(30 14.5 14)"/><ellipse cx="12" cy="4.5" rx="1.8" ry="2.8"/></g>',
  // sapphires: a cut gem
  sapphires: '<path d="M6 4h12l4 6-10 11L2 10z" fill="currentColor"/><path d="M2 10h20M6 4l3 6 3-6 3 6 3-6M9 10l3 11 3-11" stroke="var(--sw)" stroke-width="1" fill="none"/>',
  // blood orange: a halved fruit
  oranges: '<circle cx="12" cy="13" r="8.5" fill="currentColor"/><circle cx="12" cy="13" r="6" fill="var(--sw)"/><path d="M12 7v12M6 13h12M7.8 8.8l8.4 8.4M16.2 8.8l-8.4 8.4" stroke="currentColor" stroke-width="1"/><path d="M12 4.5c1-2 3-2.5 4-2" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round"/>',
  // sand steed: a horse head
  steeds: '<path d="M7 21c0-4 1-7 3-9L8 9l2-5 3 2c4 0 7 3 7 7v2l-3 1-2-2-2 7z" fill="currentColor"/><circle cx="12.5" cy="9" r="1" fill="var(--sw)"/>',
  // sword: blade, crossguard, grip, pommel
  valyrian: '<path d="M17.5 3.5 21 3l-.5 3.5-9 9-3-3z" fill="currentColor"/><path d="m6 13 5 5M7.5 16.5l-3 3" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="4" cy="20" r="1.6" fill="currentColor"/>',
  // tall potion bottle with dark liquid
  shade: '<path d="M10 3h4M10.5 3v5L6.5 15a5 5 0 0 0 4.4 6h2.2a5 5 0 0 0 4.4-6L13.5 8V3" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round"/><path d="M7.4 15h9.2a4 4 0 0 1-3.5 5h-2.2a4 4 0 0 1-3.5-5z" fill="currentColor"/>',
  // flame
  wildfire: '<path d="M12 2.5c.5 3.5 5.5 5.5 5.5 11a5.5 5.5 0 0 1-11 0c0-2.6 1.4-4.3 2.6-5.3-.1 2 .7 3.3 1.9 3.8C10.4 8.5 11 5 12 2.5z" fill="currentColor"/><path d="M12 13.5c1.3 1.2 2.2 2.2 2.2 3.6a2.2 2.2 0 0 1-4.4 0c0-1.4.9-2.4 2.2-3.6z" fill="var(--sw)"/>',
  // faceted crystal shard
  dragonglass: '<path d="M12 2 18.5 9 12 22 5.5 9z" fill="currentColor"/><path d="M5.5 9h13M12 2 9.5 9 12 22l2.5-13z" stroke="var(--sw)" stroke-width="1.2" fill="none" stroke-linejoin="round"/>',
  // wine goblet
  dornish: '<path d="M7 3h10c0 5-1.5 8.5-5 8.5S7 8 7 3z" fill="currentColor"/><path d="M12 11.5V19M8 20.5h8" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  // lace doily: scalloped ring with an open centre
  lace: '<g fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="6.5" stroke-dasharray="2.2 1.6"/></g><g fill="currentColor"><circle cx="12" cy="2.8" r="1.7"/><circle cx="12" cy="21.2" r="1.7"/><circle cx="2.8" cy="12" r="1.7"/><circle cx="21.2" cy="12" r="1.7"/><circle cx="5.5" cy="5.5" r="1.5"/><circle cx="18.5" cy="5.5" r="1.5"/><circle cx="5.5" cy="18.5" r="1.5"/><circle cx="18.5" cy="18.5" r="1.5"/></g>',
  // poppy flower: four petals, dark seed head
  poppy: '<g fill="currentColor"><ellipse cx="12" cy="6.5" rx="3.6" ry="4"/><ellipse cx="12" cy="17.5" rx="3.6" ry="4"/><ellipse cx="6.5" cy="12" rx="4" ry="3.6"/><ellipse cx="17.5" cy="12" rx="4" ry="3.6"/></g><circle cx="12" cy="12" r="2.6" fill="var(--sw)"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>',
  // leaf with a midrib
  sourleaf: '<path d="M4 20C4 10 10 4 20 4c0 10-6 16-16 16z" fill="currentColor"/><path d="M5 19 15 9M9.5 14.5v-3.5M12 12h3.5" stroke="var(--sw)" stroke-width="1.5" stroke-linecap="round" fill="none"/>',
};

const lum = hex => {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

// A swatch tile: the good's colour as a little voxel, with a contrasting icon.
export function goodIcon(g) {
  const ink = lum(g.color) > 0.3 ? '#1d140a' : '#fff4dc';
  return `<span class="swatch" style="--sw:${g.color};color:${ink}" aria-hidden="true">
    <svg viewBox="0 0 24 24" width="24" height="24">${P[g.id] || ''}</svg></span>`;
}
