import { MEDIDA_BLOCO } from '../engines/materiais.js';

/**
 * Desenhos animados da calculadora "Quanto Vou Gastar" (a animação é só CSS).
 */

const txt = (x, y, t, extra = '') => `<text x="${x}" y="${y}" text-anchor="middle" font-size="16" font-weight="800" fill="var(--text-primary)" ${extra}>${t}</text>`;
const num = (v, dec = 0) => v.toLocaleString('pt-BR', { minimumFractionDigits: dec, maximumFractionDigits: dec });

/** Montinho do que vai chegar no caminhão: sacos empilhados, areia e pedra. */
export function renderCompras({ sacos, areiaM3, britaM3, blocos }) {
  const grupos = [];
  const chao = 170;

  const porSaco = Math.max(1, Math.ceil(sacos / 40)); // cada saquinho desenhado vale "porSaco" sacos
  const desenhados = Math.min(40, Math.ceil(sacos / porSaco));
  grupos.push({
    desenho: x => Array.from({ length: desenhados }, (_, i) => {
      const col = i % 5;
      const lin = Math.floor(i / 5);
      return `<rect class="mat-cai" style="animation-delay:${i * 22}ms" x="${x + 6 + col * 32 + (lin % 2) * 5}" y="${chao - 15 - lin * 15}" width="30" height="14" rx="4" fill="#cbb994" stroke="#78643a" stroke-width="1.2"/>`;
    }).join(''),
    titulo: `${num(sacos)} sacos de cimento`,
    nota: porSaco > 1 ? `cada desenho = ${porSaco} sacos` : ''
  });

  const monte = (m3, cor, borda, titulo) => {
    const lado = Math.min(150, 46 + 34 * Math.cbrt(m3));
    const alt = lado * 0.62;
    grupos.push({
      desenho: x => `<path class="mat-surge" d="M${x + 85 - lado / 2} ${chao}Q${x + 85 - lado * 0.16} ${chao - alt * 1.05} ${x + 85} ${chao - alt}Q${x + 85 + lado * 0.2} ${chao - alt * 0.95} ${x + 85 + lado / 2} ${chao}Z" fill="${cor}" stroke="${borda}" stroke-width="2"/>`,
      titulo,
      nota: `${num(Math.ceil((m3 * 1000) / 54))} carrinhos`
    });
  };
  if (areiaM3 > 0) monte(areiaM3, '#e3b867', '#a16207', `${num(areiaM3, 2)} m³ de areia`);
  if (britaM3 > 0) monte(britaM3, '#94a3b8', '#475569', `${num(britaM3, 2)} m³ de pedra`);

  if (blocos > 0) {
    grupos.push({
      desenho: x => Array.from({ length: 24 }, (_, i) => `<rect class="mat-cai" style="animation-delay:${300 + i * 22}ms" x="${x + 13 + (i % 6) * 24}" y="${chao - 22 - Math.floor(i / 6) * 22}" width="23" height="21" fill="#d9773f" stroke="#7c2d12" stroke-width="1.2"/>`).join(''),
      titulo: `${num(blocos)} blocos`,
      nota: ''
    });
  }

  // Um desenho por material: no celular eles quebram linha em vez de encolher
  return `<div class="mat-grupos">${grupos.map(g => `<svg viewBox="-6 30 182 188" role="img" aria-label="${g.titulo}">
    <path d="M-6 ${chao}H176" stroke="var(--border-strong)" stroke-width="3"/>${g.desenho(0)}
    ${txt(85, chao + 24, g.titulo)}${txt(85, chao + 43, g.nota, 'style="font-size:13px;font-weight:600;opacity:.75"')}</svg>`).join('')}</div>`;
}

/** Camadas do piso subindo: terra, concreto com pedra, contrapiso. */
export function renderCamadas({ camadas, espConcreto, espFarofa, area }) {
  let y = 170;
  let atraso = 0;
  const faixa = (alt, cor, borda, nome, miolo = '') => {
    y -= alt;
    atraso += 350;
    return `<g class="mat-surge" style="animation-delay:${atraso}ms"><rect x="40" y="${y}" width="340" height="${alt}" fill="${cor}" stroke="${borda}" stroke-width="2"/>${miolo}</g>
      <text x="392" y="${y + alt / 2 + 7}" font-size="21" font-weight="800" fill="var(--text-primary)">${nome}</text>`;
  };
  let corpo = `<rect x="40" y="170" width="340" height="34" fill="#8a5a33" stroke="#5b3a1e" stroke-width="2"/><text x="392" y="194" font-size="21" font-weight="800" fill="var(--text-primary)">Terra bem socada</text>`;
  if (camadas !== 'farofa') {
    const alt = Math.min(80, Math.max(30, espConcreto * 6));
    const pedras = Array.from({ length: 44 }, (_, i) => `<circle cx="${50 + ((i * 61) % 320)}" cy="${170 - 7 - ((i * 37) % Math.max(1, alt - 13))}" r="${3 + (i % 3)}" fill="#64748b"/>`).join('');
    corpo += faixa(alt, '#b6bec9', '#475569', `Concreto ${num(espConcreto, 1)} cm`, pedras);
  }
  if (camadas !== 'concreto') corpo += faixa(Math.min(60, Math.max(24, espFarofa * 6)), '#d8c08f', '#8a6d2f', `Contrapiso ${num(espFarofa, 1)} cm`);
  return `<svg viewBox="20 ${y - 40} 620 ${254 - y}" role="img" aria-label="Camadas do piso">${txt(210, y - 14, `${num(area, 1)} m² de piso`, 'style="font-size:21px"')}${corpo}</svg>`;
}

/** Parede subindo fiada por fiada, com portas e janelas. */
export function renderParede({ comp, alt, portas, janelas, blocoId, fiadas }) {
  const W = 600;
  const escala = Math.min(W / comp, 190 / alt);
  const larg = comp * escala;
  const altura = alt * escala;
  const x0 = (W - larg) / 2 + 20;
  const base = 226;
  const bloco = MEDIDA_BLOCO[blocoId];
  const hb = altura / fiadas;
  const porFiada = Math.max(2, Math.ceil((comp * 100) / (bloco.comp + 1)));
  const passo = larg / Math.min(porFiada, 60); // parede longa: menos blocos, só para não virar borrão
  const n = Math.round(larg / passo);

  let blocos = '';
  for (let i = 0; i < fiadas; i++) {
    const y = base - (i + 1) * hb;
    const desloca = (i % 2) * passo * 0.5;
    let d = `M${x0} ${y.toFixed(1)}h${larg.toFixed(1)}v${hb.toFixed(1)}h-${larg.toFixed(1)}z`;
    for (let k = 1; k <= n; k++) {
      const x = x0 + k * passo - desloca;
      if (x > x0 + 1 && x < x0 + larg - 1) d += `M${x.toFixed(1)} ${y.toFixed(1)}v${hb.toFixed(1)}`;
    }
    blocos += `<path class="mat-cai" style="animation-delay:${i * 90}ms" d="${d}" fill="${blocoId.startsWith('bloco') ? '#b6bec9' : '#d9773f'}" stroke="#f5f0e8" stroke-width="1.3"/>`;
  }

  const vaos = [...Array(Math.min(portas, 6)).fill('porta'), ...Array(Math.min(janelas, 6)).fill('janela')];
  const abertos = vaos.map((tipo, i) => {
    const w = (tipo === 'porta' ? 0.8 : 1.2) * escala;
    const h = (tipo === 'porta' ? 2.1 : 1.2) * escala;
    const x = x0 + (larg * (i + 1)) / (vaos.length + 1) - w / 2;
    const y = tipo === 'porta' ? base - h : base - Math.min(altura, 2.1 * escala);
    return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="${tipo === 'porta' ? '#7c4a21' : '#bae6fd'}" stroke="var(--svg-concrete-stroke)" stroke-width="2"/>`;
  }).join('');

  return `<svg viewBox="0 0 640 262" role="img" aria-label="Parede com ${fiadas} fiadas">
    <path d="M0 ${base}H640" stroke="var(--border-strong)" stroke-width="3"/>${blocos}${abertos}
    ${txt(320, 252, `${num(comp, 1)} m de parede, ${num(alt, 2)} m de altura, ${fiadas} fiadas`, 'style="font-size:21px"')}</svg>`;
}
