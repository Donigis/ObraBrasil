import { drawDimHorizontal, drawDimVertical, escXml } from './svgHelper.js';

/**
 * Desenhos vetoriais dinâmicos para o Módulo 3:
 * 1) Corte de Sapata Isolada (malha, concreto magro, arranque + dobra pé de galinha).
 * 2) Corte de Bloco sobre Brocas ou Viga Baldrame impermeabilizada.
 * 3) Seção transversal do Pilar com barras nos cantos/faces e estribo 135°.
 */

export function renderSapataSvg(res, mode) {
  const { A, H, h0 } = res.geometria;
  const { ap } = res.entrada;
  const { malhaX } = res.armadura;

  const W = 500;
  const Hsvg = 290;
  const cx = W / 2;

  const scale = Math.min(280 / A, 110 / H);
  const aPx = A * scale;
  const apPx = Math.max(36, ap * scale);
  const hPx = Math.max(54, H * scale);
  const h0Px = Math.max(20, h0 * scale);

  const yBase = 225;
  const yTopoSap = yBase - hPx;
  const yDobra = yBase - h0Px;
  const xLeft = cx - aPx / 2;
  const xRight = cx + aPx / 2;
  const xPilL = cx - apPx / 2;
  const xPilR = cx + apPx / 2;

  const sapataPts = [
    `${xLeft},${yBase}`,
    `${xRight},${yBase}`,
    `${xRight},${yDobra}`,
    `${xPilR + 6},${yTopoSap}`,
    `${xPilL - 6},${yTopoSap}`,
    `${xLeft},${yDobra}`
  ].join(' ');

  // Barras transversais (bolinhas) da malha
  let bolinhas = '';
  const nDots = Math.min(11, malhaX.qtdBarras);
  for (let i = 0; i < nDots; i++) {
    const dx = xLeft + 14 + (i * (aPx - 28)) / Math.max(1, nDots - 1);
    bolinhas += `<circle cx="${dx}" cy="${yBase - 14}" r="3.4" fill="var(--svg-steel-pos)" />`;
  }

  return `
    <svg viewBox="0 0 ${W} ${Hsvg}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Corte da sapata isolada">
      <text x="${cx}" y="18" text-anchor="middle" fill="var(--text-primary)" font-size="13" font-weight="800">
        CORTE DA SAPATA ISOLADA (${A}×${res.geometria.B} cm • H = ${H} cm)
      </text>

      <!-- Lastro de concreto magro (5 cm) -->
      <rect x="${xLeft - 14}" y="${yBase}" width="${aPx + 28}" height="12" fill="#94a3b8" stroke="var(--svg-concrete-stroke)" stroke-width="1.4" />
      <text x="${xRight + 18}" y="${yBase + 10}" fill="var(--svg-dim)" font-size="10" font-weight="700">Magro 5cm</text>

      <!-- Corpo da sapata -->
      <polygon points="${sapataPts}" fill="var(--svg-concrete)" stroke="var(--svg-concrete-stroke)" stroke-width="2.2" />

      <!-- Pescoço / Arranque do pilar -->
      <rect x="${xPilL}" y="${yTopoSap - 58}" width="${apPx}" height="58" fill="var(--svg-concrete)" stroke="var(--svg-concrete-stroke)" stroke-width="2" />

      <!-- Malha inferior da sapata com dobras -->
      <path d="M ${xLeft + 10} ${yBase - 26} L ${xLeft + 10} ${yBase - 9} L ${xRight - 10} ${yBase - 9} L ${xRight - 10} ${yBase - 26}" fill="none" stroke="var(--svg-steel-pos)" stroke-width="3.2" />
      ${bolinhas}

      <!-- Arranque do pilar + dobra "pé de galinha" apoiado sobre a malha -->
      <path d="M ${xPilL + 8} ${yTopoSap - 70} L ${xPilL + 8} ${yBase - 16} L ${xPilL - 22} ${yBase - 16}" fill="none" stroke="var(--svg-steel-neg)" stroke-width="3.2" />
      <path d="M ${xPilR - 8} ${yTopoSap - 70} L ${xPilR - 8} ${yBase - 16} L ${xPilR + 22} ${yBase - 16}" fill="none" stroke="var(--svg-steel-neg)" stroke-width="3.2" />

      <!-- Estribos no pescoço -->
      <line x1="${xPilL + 6}" y1="${yTopoSap - 14}" x2="${xPilR - 6}" y2="${yTopoSap - 14}" stroke="var(--svg-stirrup)" stroke-width="2" />
      <line x1="${xPilL + 6}" y1="${yTopoSap - 32}" x2="${xPilR - 6}" y2="${yTopoSap - 32}" stroke="var(--svg-stirrup)" stroke-width="2" />
      <line x1="${xPilL + 6}" y1="${yTopoSap - 50}" x2="${xPilR - 6}" y2="${yTopoSap - 50}" stroke="var(--svg-stirrup)" stroke-width="2" />

      ${drawDimHorizontal(xLeft, xRight, yBase + 12, `A = ${A} cm`, 22)}
      ${drawDimVertical(yTopoSap, yBase, xLeft, `H = ${H} cm`, -28)}
      ${drawDimVertical(yDobra, yBase, xRight, `h0 = ${h0}`, 22)}

      <text x="${cx}" y="${Hsvg - 8}" text-anchor="middle" fill="var(--svg-steel-neg)" font-size="11" font-weight="800">
        ${escXml(mode === 'pedreiro'
          ? 'Apoiar o "pé de galinha" do pilar EM CIMA da grade da sapata (nunca encostar na terra!)'
          : `Malha inf. Ø${malhaX.bitola.mm} c/${malhaX.espCm}cm • Arranque ancorado sobre a malha (c = 5,0 cm)`)}
      </text>
    </svg>
  `;
}

export function renderBaldrameSvg(res, mode) {
  const { bw, h } = res.entrada;
  const W = 440;
  const H = 260;
  const cx = W / 2;
  const wPx = Math.min(130, Math.max(76, bw * 4));
  const hPx = Math.min(130, Math.max(85, h * 3.2));
  const x0 = cx - wPx / 2;
  const y0 = 78;

  return `
    <svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Corte da viga baldrame impermeabilizada">
      <text x="${cx}" y="20" text-anchor="middle" fill="var(--text-primary)" font-size="13" font-weight="800">
        CORTE DO BALDRAME (${bw}×${h} cm) + IMPERMEABILIZAÇÃO
      </text>

      <!-- Parede de alvenaria acima -->
      <rect x="${cx - wPx * 0.42}" y="36" width="${wPx * 0.84}" height="42" fill="#fed7aa" stroke="#9a3412" stroke-width="1.6" />
      <text x="${cx}" y="60" text-anchor="middle" fill="#7c2d12" font-size="10.5" font-weight="800">Alvenaria</text>

      <!-- Lastro concreto magro -->
      <rect x="${x0 - 16}" y="${y0 + hPx}" width="${wPx + 32}" height="12" fill="#94a3b8" stroke="var(--svg-concrete-stroke)" stroke-width="1.4" />

      <!-- Corpo do baldrame -->
      <rect x="${x0}" y="${y0}" width="${wPx}" height="${hPx}" fill="var(--svg-concrete)" stroke="var(--svg-concrete-stroke)" stroke-width="2" />

      <!-- Camada de Impermeabilização (topo + 15cm laterais) -->
      <path d="M ${x0 - 4} ${y0 + hPx * 0.65} L ${x0 - 4} ${y0 - 4} L ${x0 + wPx + 4} ${y0 - 4} L ${x0 + wPx + 4} ${y0 + hPx * 0.65}" fill="none" stroke="#111827" stroke-width="5.5" stroke-linejoin="round" />
      <path d="M ${x0 - 4} ${y0 + hPx * 0.65} L ${x0 - 4} ${y0 - 4} L ${x0 + wPx + 4} ${y0 - 4} L ${x0 + wPx + 4} ${y0 + hPx * 0.65}" fill="none" stroke="#f59e0b" stroke-width="2" stroke-dasharray="5,4" />

      <!-- Estribo e 4 barras -->
      <rect x="${x0 + 14}" y="${y0 + 14}" width="${wPx - 28}" height="${hPx - 28}" rx="4" fill="none" stroke="var(--svg-stirrup)" stroke-width="2.2" />
      <circle cx="${x0 + 20}" cy="${y0 + 20}" r="4.5" fill="var(--svg-steel-neg)" />
      <circle cx="${x0 + wPx - 20}" cy="${y0 + 20}" r="4.5" fill="var(--svg-steel-neg)" />
      <circle cx="${x0 + 20}" cy="${y0 + hPx - 20}" r="4.5" fill="var(--svg-steel-pos)" />
      <circle cx="${x0 + wPx - 20}" cy="${y0 + hPx - 20}" r="4.5" fill="var(--svg-steel-pos)" />

      ${drawDimVertical(y0, y0 + hPx, x0, `h = ${h} cm`, -30)}
      ${drawDimHorizontal(x0, x0 + wPx, y0 + hPx + 12, `bw = ${bw} cm`, 20)}

      <text x="${cx}" y="${H - 8}" text-anchor="middle" fill="var(--text-primary)" font-size="11" font-weight="800">
        ${escXml(mode === 'pedreiro'
          ? 'Faixa preta/amarela = Pintura impermeabilizante em "U" invertido (barra umidade do chão)'
          : 'Impermeabilização rígida/asfáltica no topo e faces laterais (mín. 15 cm descendo)')}
      </text>
    </svg>
  `;
}

export function renderBrocaSvg(res) {
  const { numBrocas, diamBrocaCm, profBrocaM } = res.entrada;
  const { blocoA, blocoH } = res.geometria;
  const W = 480;
  const H = 265;
  const cx = W / 2;

  const blocoW = numBrocas === 1 ? 110 : 210;
  const blocoPxH = 62;
  const yBloco = 56;
  const xBloco = cx - blocoW / 2;

  const brocaCenters = numBrocas === 1
    ? [cx]
    : [cx - 56, cx + 56];

  let brocasSvg = '';
  brocaCenters.forEach(bx => {
    brocasSvg += `
      <rect x="${bx - 20}" y="${yBloco + blocoPxH - 10}" width="40" height="118" fill="var(--svg-concrete)" stroke="var(--svg-concrete-stroke)" stroke-width="2" />
      <line x1="${bx - 11}" y1="${yBloco + 14}" x2="${bx - 11}" y2="${yBloco + blocoPxH + 92}" stroke="var(--svg-steel-pos)" stroke-width="2.6" />
      <line x1="${bx + 11}" y1="${yBloco + 14}" x2="${bx + 11}" y2="${yBloco + blocoPxH + 92}" stroke="var(--svg-steel-pos)" stroke-width="2.6" />
      ${[0,1,2,3,4,5].map(i => `<line x1="${bx - 12}" y1="${yBloco + blocoPxH + 8 + i * 16}" x2="${bx + 12}" y2="${yBloco + blocoPxH + 8 + i * 16}" stroke="var(--svg-stirrup)" stroke-width="1.6" />`).join('')}
    `;
  });

  return `
    <svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Bloco sobre brocas">
      <text x="${cx}" y="20" text-anchor="middle" fill="var(--text-primary)" font-size="13" font-weight="800">
        BLOCO (${blocoA}×${res.geometria.blocoB}×${blocoH} cm) SOBRE ${numBrocas} BROCA(S) Ø${diamBrocaCm}cm
      </text>
      <!-- Pilar -->
      <rect x="${cx - 24}" y="28" width="48" height="28" fill="var(--svg-concrete)" stroke="var(--svg-concrete-stroke)" stroke-width="1.8" />
      <!-- Bloco -->
      <rect x="${xBloco}" y="${yBloco}" width="${blocoW}" height="${blocoPxH}" fill="var(--svg-concrete)" stroke="var(--svg-concrete-stroke)" stroke-width="2.2" />
      <rect x="${xBloco + 10}" y="${yBloco + 10}" width="${blocoW - 20}" height="${blocoPxH - 20}" fill="none" stroke="var(--svg-steel-neg)" stroke-width="2.4" />
      ${brocasSvg}
      ${drawDimVertical(yBloco + blocoPxH, yBloco + blocoPxH + 108, xBloco + blocoW, `Prof. ${profBrocaM}m`, 22)}
      ${drawDimVertical(yBloco, yBloco + blocoPxH, xBloco, `H=${blocoH}`, -24)}
      <text x="${cx}" y="${H - 8}" text-anchor="middle" fill="var(--text-primary)" font-size="11" font-weight="700">
        Arrasamento: embutir 5 a 10 cm da cabeça da broca dentro do bloco + amarrar com baldrame
      </text>
    </svg>
  `;
}

export function renderPilarSvg(res, mode) {
  const { b, h } = res.entrada;
  const { escolha, phiEstMm, sAdotado } = res.verificacao;

  const W = 400;
  const Hsvg = 265;
  const cx = W / 2;
  const cy = 128;

  const scale = Math.min(200 / b, 145 / h);
  const bPx = Math.max(70, b * scale);
  const hPx = Math.max(70, h * scale);
  const x0 = cx - bPx / 2;
  const y0 = cy - hPx / 2;
  const cob = 14;

  // Distribuir barras ao longo do perímetro (sempre 4 cantos + intermediárias na face maior)
  const n = escolha.qtdBarras;
  const pts = [
    [x0 + cob + 5, y0 + cob + 5],
    [x0 + bPx - cob - 5, y0 + cob + 5],
    [x0 + cob + 5, y0 + hPx - cob - 5],
    [x0 + bPx - cob - 5, y0 + hPx - cob - 5]
  ];

  const extras = n - 4;
  if (extras > 0) {
    const porLado = Math.floor(extras / 2);
    for (let i = 1; i <= porLado; i++) {
      const t = i / (porLado + 1);
      if (b >= h) {
        const bx = x0 + cob + 5 + t * (bPx - 2 * cob - 10);
        pts.push([bx, y0 + cob + 5], [bx, y0 + hPx - cob - 5]);
      } else {
        const by = y0 + cob + 5 + t * (hPx - 2 * cob - 10);
        pts.push([x0 + cob + 5, by], [x0 + bPx - cob - 5, by]);
      }
    }
  }

  return `
    <svg viewBox="0 0 ${W} ${Hsvg}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Seção transversal do pilar">
      <text x="${cx}" y="20" text-anchor="middle" fill="var(--text-primary)" font-size="13" font-weight="800">
        CORTE DO PILAR (${b}×${h} cm)
      </text>
      <rect x="${x0}" y="${y0}" width="${bPx}" height="${hPx}" fill="var(--svg-concrete)" stroke="var(--svg-concrete-stroke)" stroke-width="2.2" />
      <rect x="${x0 + cob}" y="${y0 + cob}" width="${bPx - 2 * cob}" height="${hPx - 2 * cob}" rx="5" fill="none" stroke="var(--svg-stirrup)" stroke-width="2.6" />
      <!-- Gancho 135° -->
      <line x1="${x0 + bPx - cob - 2}" y1="${y0 + cob + 2}" x2="${x0 + bPx - cob - 13}" y2="${y0 + cob + 13}" stroke="var(--svg-stirrup)" stroke-width="2.4" />
      ${pts.map(([px, py]) => `<circle cx="${px}" cy="${py}" r="5.2" fill="var(--svg-steel-pos)" />`).join('')}

      ${drawDimHorizontal(x0, x0 + bPx, y0 + hPx, `b = ${b} cm`, 24)}
      ${drawDimVertical(y0, y0 + hPx, x0, `h = ${h} cm`, -26)}

      <text x="${cx}" y="${Hsvg - 10}" text-anchor="middle" fill="var(--svg-steel-pos)" font-size="11.2" font-weight="800">
        ${escXml(mode === 'pedreiro'
          ? `${escolha.qtdBarras} ferros de ${escolha.bitola.mm}mm (${escolha.bitola.pol}) + estribo ${phiEstMm}mm a cada ${sAdotado} cm`
          : `${escolha.qtdBarras} Ø${escolha.bitola.mm.toFixed(1)} (As=${escolha.areaEf.toFixed(2)} cm²) • Estribos Ø${phiEstMm} c/ ${sAdotado} cm`)}
      </text>
    </svg>
  `;
}