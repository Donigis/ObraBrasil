import { drawDimHorizontal, drawDimVertical, escXml } from './svgHelper.js';

/**
 * Desenho técnico dinâmico em corte lateral da Escada de Concreto (Fórmula de Blondel),
 * exibindo número de degraus, altura E, piso P, projeção horizontal, desnível H e aço.
 */

export function renderEscadaSvg(res, mode) {
  const { desnivelCm, espLajeCm } = res.entrada;
  const { numEspelhos, numPisos, espelhoCm, pisoCm, comprimentoTotalCm, inclinacaoGraus, blondel } = res.geometria;

  const W = 620;
  const Hsvg = 310;
  const padL = 78;
  const padR = 64;
  const padT = 46;
  const padB = 64;

  const drawW = W - padL - padR;
  const drawH = Hsvg - padT - padB;
  const scale = Math.min(drawW / Math.max(100, comprimentoTotalCm + 30), drawH / Math.max(80, desnivelCm));

  const totalRunPx = comprimentoTotalCm * scale;
  const totalRisePx = desnivelCm * scale;
  const ePx = espelhoCm * scale;
  const pPx = pisoCm * scale;
  const throatPx = Math.max(12, espLajeCm * scale);

  const x0 = padL;
  const yBase = Hsvg - padB;
  const xEnd = x0 + totalRunPx;
  const yTop = yBase - totalRisePx;

  // Polígono do concreto da escada (degraus + laje inclinada inferior)
  const pts = [`${x0},${yBase}`];
  let cx = x0;
  let cy = yBase;
  for (let i = 0; i < numEspelhos; i++) {
    cy -= ePx;
    pts.push(`${cx.toFixed(1)},${cy.toFixed(1)}`);
    if (i < numPisos) {
      cx += pPx;
      pts.push(`${cx.toFixed(1)},${cy.toFixed(1)}`);
    }
  }
  // Pequeno patamar/chegada na laje superior
  const chegadaW = 30;
  pts.push(`${(xEnd + chegadaW).toFixed(1)},${yTop.toFixed(1)}`);
  pts.push(`${(xEnd + chegadaW).toFixed(1)},${(yTop + throatPx).toFixed(1)}`);
  pts.push(`${xEnd.toFixed(1)},${(yTop + throatPx).toFixed(1)}`);

  // Borda inferior paralela à linha dos cantos internos
  const ang = Math.atan2(totalRisePx, totalRunPx);
  const dxOff = throatPx * Math.sin(ang);
  const dyOff = throatPx * Math.cos(ang);
  pts.push(`${(x0 + dxOff + 6).toFixed(1)},${yBase.toFixed(1)}`);

  // Linha da armadura longitudinal inferior (vermelha) dentro da laje inclinada
  const ax1 = x0 + dxOff * 0.75 + 6;
  const ay1 = yBase - 4;
  const ax2 = xEnd + dxOff * 0.6;
  const ay2 = yTop + throatPx - 5;

  // Destaque didático de 1 degrau no meio da escada
  const midIdx = Math.floor(numEspelhos / 2);
  const mx = x0 + midIdx * pPx;
  const my = yBase - (midIdx + 1) * ePx;

  return `
    <svg viewBox="0 0 ${W} ${Hsvg}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Corte técnico da escada">
      <text x="${W / 2}" y="20" text-anchor="middle" fill="var(--text-primary)" font-size="13" font-weight="800">
        CORTE DA ESCADA — ${numEspelhos} DEGRAUS (E = ${espelhoCm.toFixed(1)} cm | P = ${pisoCm.toFixed(1)} cm)
      </text>

      <!-- Piso térreo -->
      <line x1="25" y1="${yBase}" x2="${W - 25}" y2="${yBase}" stroke="var(--svg-concrete-stroke)" stroke-width="2" />

      <!-- Corpo de concreto -->
      <polygon points="${pts.join(' ')}" fill="var(--svg-concrete)" stroke="var(--svg-concrete-stroke)" stroke-width="2" stroke-linejoin="round" />

      <!-- Ferragem longitudinal inferior -->
      <line x1="${ax1.toFixed(1)}" y1="${ay1.toFixed(1)}" x2="${ax2.toFixed(1)}" y2="${ay2.toFixed(1)}" stroke="var(--svg-steel-pos)" stroke-width="3" />
      <line x1="${ax2.toFixed(1)}" y1="${ay2.toFixed(1)}" x2="${(xEnd + chegadaW - 4).toFixed(1)}" y2="${(yTop + 7).toFixed(1)}" stroke="var(--svg-steel-neg)" stroke-width="2.6" />

      <!-- Chamada de E e P em um degrau -->
      <line x1="${mx}" y1="${my}" x2="${mx + pPx}" y2="${my}" stroke="var(--svg-steel-neg)" stroke-width="2.4" />
      <line x1="${mx}" y1="${my}" x2="${mx}" y2="${my + ePx}" stroke="var(--svg-stirrup)" stroke-width="2.4" />
      <text x="${mx - 6}" y="${my - 6}" text-anchor="end" fill="var(--svg-steel-neg)" font-size="10.5" font-weight="800">
        P = ${pisoCm.toFixed(1)} cm • E = ${espelhoCm.toFixed(1)} cm
      </text>

      <!-- Cotas gerais -->
      ${drawDimVertical(yTop, yBase, x0, `Altura H = ${(desnivelCm / 100).toFixed(2)} m`, -34)}
      ${drawDimHorizontal(x0, xEnd, yBase, `Comprimento no chão = ${(comprimentoTotalCm / 100).toFixed(2)} m (${numPisos} pisos)`, 28)}

      <text x="${W / 2}" y="${Hsvg - 10}" text-anchor="middle" fill="var(--text-primary)" font-size="11" font-weight="800">
        ${escXml(mode === 'pedreiro'
          ? `Inclinação: ${inclinacaoGraus.toFixed(1)}° • Garganta (laje): ${espLajeCm} cm • Ferro principal Ø10mm (3/8") embaixo`
          : `Blondel 2E+P = ${blondel.toFixed(2)} cm | α = ${inclinacaoGraus.toFixed(1)}° | Garganta h = ${espLajeCm} cm`)}
      </text>
    </svg>
  `;
}