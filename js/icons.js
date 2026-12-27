// Hand-drawn 24×24 SVG icons for the goods. They use currentColor,
// so the swatch decides the ink colour (dark on light, light on dark).
const P = {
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
