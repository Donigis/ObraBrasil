/**
 * Primitivas vetoriais para desenho técnico em SVG puro (100% offline).
 */

export function escXml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function drawDimHorizontal(x1, x2, y, label, offset = 0) {
  const yy = y + offset;
  const mid = (x1 + x2) / 2;
  return `
    <g class="dim-line" stroke="var(--svg-dim)" stroke-width="1.2">
      <line x1="${x1}" y1="${y}" x2="${x1}" y2="${yy}" stroke-dasharray="2,2" opacity="0.7" />
      <line x1="${x2}" y1="${y}" x2="${x2}" y2="${yy}" stroke-dasharray="2,2" opacity="0.7" />
      <line x1="${x1}" y1="${yy}" x2="${x2}" y2="${yy}" />
      <line x1="${x1 - 4}" y1="${yy + 4}" x2="${x1 + 4}" y2="${yy - 4}" stroke-width="1.8" />
      <line x1="${x2 - 4}" y1="${yy + 4}" x2="${x2 + 4}" y2="${yy - 4}" stroke-width="1.8" />
      <text x="${mid}" y="${yy - 6}" text-anchor="middle" stroke="none" fill="var(--svg-dim)" font-size="11.5" font-weight="700">${escXml(label)}</text>
    </g>
  `;
}

export function drawDimVertical(y1, y2, x, label, offset = 0) {
  const xx = x + offset;
  const mid = (y1 + y2) / 2;
  return `
    <g class="dim-line" stroke="var(--svg-dim)" stroke-width="1.2">
      <line x1="${x}" y1="${y1}" x2="${xx}" y2="${y1}" stroke-dasharray="2,2" opacity="0.7" />
      <line x1="${x}" y1="${y2}" x2="${xx}" y2="${y2}" stroke-dasharray="2,2" opacity="0.7" />
      <line x1="${xx}" y1="${y1}" x2="${xx}" y2="${y2}" />
      <line x1="${xx - 4}" y1="${y1 + 4}" x2="${xx + 4}" y2="${y1 - 4}" stroke-width="1.8" />
      <line x1="${xx - 4}" y1="${y2 + 4}" x2="${xx + 4}" y2="${y2 - 4}" stroke-width="1.8" />
      <text x="${xx - 8}" y="${mid}" text-anchor="middle" stroke="none" fill="var(--svg-dim)" font-size="11.5" font-weight="700" transform="rotate(-90 ${xx - 8} ${mid})">${escXml(label)}</text>
    </g>
  `;
}