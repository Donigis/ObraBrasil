import { drawDimHorizontal, drawDimVertical, escXml } from './svgHelper.js';

/**
 * Desenhos vetoriais dinâmicos para o Módulo Lajes:
 * 1) Corte da laje (Treliçada EPS/Cerâmica ou Maciça) com capa e malha POP.
 * 2) Guia visual de escoramento com linhas de pontaletes, guias e contraflecha.
 */

export function renderCorteLajeSvg(res, mode) {
  const { tipo, modeloH, enchimento, capaCm, espMacicaCm, malhaId } = res.entrada;
  const { alturaTotalCm } = res.resumo;

  const W = 560;
  const H = 220;

  if (tipo === 'macica') {
    const x0 = 90;
    const wSlab = 380;
    const hSlab = Math.min(95, Math.max(48, espMacicaCm * 4.5));
    const y0 = 66;

    return `
      <svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Corte da laje maciça">
        <text x="${W / 2}" y="20" text-anchor="middle" fill="var(--text-primary)" font-size="13" font-weight="800">
          CORTE DA LAJE MACIÇA — ESPESSURA ${espMacicaCm} cm
        </text>
        <rect x="${x0}" y="${y0}" width="${wSlab}" height="${hSlab}" fill="var(--svg-concrete)" stroke="var(--svg-concrete-stroke)" stroke-width="2.2" />
        <!-- Malha Inferior -->
        <line x1="${x0 + 10}" y1="${y0 + hSlab - 14}" x2="${x0 + wSlab - 10}" y2="${y0 + hSlab - 14}" stroke="var(--svg-steel-pos)" stroke-width="3" />
        ${[0,1,2,3,4,5,6,7,8].map(i => `<circle cx="${x0 + 26 + i * 41}" cy="${y0 + hSlab - 20}" r="3.4" fill="var(--svg-steel-pos)" />`).join('')}
        <!-- Armadura Negativa Superior (bordas) -->
        <line x1="${x0 + 10}" y1="${y0 + 14}" x2="${x0 + 115}" y2="${y0 + 14}" stroke="var(--svg-steel-neg)" stroke-width="2.8" />
        <line x1="${x0 + wSlab - 115}" y1="${y0 + 14}" x2="${x0 + wSlab - 10}" y2="${y0 + 14}" stroke="var(--svg-steel-neg)" stroke-width="2.8" />
        ${drawDimVertical(y0, y0 + hSlab, x0, `h = ${espMacicaCm} cm`, -28)}
        <text x="${W / 2}" y="${H - 18}" text-anchor="middle" fill="var(--svg-steel-pos)" font-size="11.5" font-weight="800">
          ${escXml(mode === 'pedreiro' ? 'Ferro principal embaixo (com espaçador de 2cm) + ferro negativo nas bordas em cima' : 'Armadura positiva inferior + distribuição + negativa nos apoios (c = 2,0 cm)')}
        </text>
      </svg>
    `;
  }

  // Laje Treliçada (2 módulos completos lado a lado)
  const yTop = 50;
  const capaPx = Math.max(24, capaCm * 5.2);
  const hEnchCm = alturaTotalCm - capaCm;
  const enchPx = Math.min(82, Math.max(44, hEnchCm * 4.2));
  const totalPx = capaPx + enchPx;

  const baseFill = enchimento === 'eps' ? '#f8fafc' : '#fed7aa';
  const baseStroke = enchimento === 'eps' ? '#64748b' : '#c2410c';
  const enchLabel = enchimento === 'eps' ? 'EPS (Isopor)' : 'Lajota Cerâmica';

  const startX = 76;
  const vigW = 46;
  const enchW = 145;

  const vigotasX = [startX, startX + vigW + enchW, startX + 2 * (vigW + enchW)];
  const blocosX = [startX + vigW, startX + 2 * vigW + enchW];
  const fullW = 3 * vigW + 2 * enchW;

  let blocosSvg = '';
  blocosX.forEach(bx => {
    blocosSvg += `
      <rect x="${bx}" y="${yTop + capaPx}" width="${enchW}" height="${enchPx}" fill="${baseFill}" stroke="${baseStroke}" stroke-width="1.8" stroke-dasharray="${enchimento === 'eps' ? '4,3' : 'none'}" />
      <text x="${bx + enchW / 2}" y="${yTop + capaPx + enchPx / 2 + 4}" text-anchor="middle" fill="#334155" font-size="11" font-weight="800">${escXml(enchLabel)}</text>
    `;
  });

  let vigotasSvg = '';
  vigotasX.forEach(vx => {
    const mid = vx + vigW / 2;
    vigotasSvg += `
      <rect x="${vx}" y="${yTop + capaPx + enchPx - 14}" width="${vigW}" height="14" fill="#94a3b8" stroke="var(--svg-concrete-stroke)" stroke-width="1.5" />
      <polygon points="${mid},${yTop + capaPx - 6} ${vx + 9},${yTop + capaPx + enchPx - 14} ${vx + vigW - 9},${yTop + capaPx + enchPx - 14}" fill="none" stroke="var(--svg-steel-pos)" stroke-width="2.2" />
      <circle cx="${mid}" cy="${yTop + capaPx - 6}" r="3.2" fill="var(--svg-steel-pos)" />
      <circle cx="${vx + 9}" cy="${yTop + capaPx + enchPx - 14}" r="3.2" fill="var(--svg-steel-pos)" />
      <circle cx="${vx + vigW - 9}" cy="${yTop + capaPx + enchPx - 14}" r="3.2" fill="var(--svg-steel-pos)" />
    `;
  });

  return `
    <svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Corte da laje treliçada">
      <text x="${W / 2}" y="20" text-anchor="middle" fill="var(--text-primary)" font-size="13" font-weight="800">
        CORTE DA LAJE TRELIÇADA ${escXml(modeloH)} + CAPA ${capaCm} cm (TOTAL ${alturaTotalCm} cm)
      </text>
      <!-- Concreto da capa + nervuras -->
      <rect x="${startX}" y="${yTop}" width="${fullW}" height="${totalPx}" fill="var(--svg-concrete)" stroke="var(--svg-concrete-stroke)" stroke-width="2" />
      ${blocosSvg}
      ${vigotasSvg}
      <!-- Malha POP na capa -->
      <line x1="${startX + 8}" y1="${yTop + capaPx * 0.45}" x2="${startX + fullW - 8}" y2="${yTop + capaPx * 0.45}" stroke="var(--svg-steel-neg)" stroke-width="2.6" />
      ${[0,1,2,3,4,5,6,7,8,9].map(i => `<circle cx="${startX + 22 + i * 42}" cy="${yTop + capaPx * 0.45}" r="2.8" fill="var(--svg-steel-neg)" />`).join('')}
      ${drawDimVertical(yTop, yTop + capaPx, startX, `Capa ${capaCm}`, -24)}
      ${drawDimVertical(yTop, yTop + totalPx, startX + fullW, `Total ${alturaTotalCm} cm`, 26)}
      ${drawDimHorizontal(startX + vigW / 2, startX + vigW + enchW + vigW / 2, yTop + totalPx, 'Intereixo ≈ 42 cm', 22)}
      <text x="${W / 2}" y="${H - 6}" text-anchor="middle" fill="var(--svg-steel-neg)" font-size="11" font-weight="800">
        Malha POP ${escXml(malhaId)} posicionada no meio da capa de concreto (não deixar encostada no isopor/lajota!)
      </text>
    </svg>
  `;
}

export function renderEscoramentoSvg(res, mode) {
  const { vaoVigotaM } = res.entrada;
  const { linhasEscoras, espLinhasEscorasM, contraflechaMm } = res.escoramento;

  const W = 620;
  const H = 225;
  const xStart = 66;
  const spanW = 488;
  const yLaje = 64;
  const yChao = 186;
  const archPx = Math.min(14, Math.max(6, contraflechaMm * 0.7));

  // Arco suave ilustrando a contraflecha no centro
  const midX = xStart + spanW / 2;
  const lajePath = `
    M ${xStart} ${yLaje}
    Q ${midX} ${yLaje - archPx} ${xStart + spanW} ${yLaje}
    L ${xStart + spanW} ${yLaje + 20}
    Q ${midX} ${yLaje + 20 - archPx} ${xStart} ${yLaje + 20}
    Z
  `;

  // Linhas de escoramento
  let escorasSvg = '';
  const nVis = Math.min(7, Math.max(1, linhasEscoras));
  for (let i = 1; i <= nVis; i++) {
    const t = i / (nVis + 1);
    const ex = xStart + t * spanW;
    // Altura na parábola
    const dy = 4 * t * (1 - t) * archPx;
    const topEsc = yLaje + 20 - dy;

    escorasSvg += `
      <!-- Guia/viga de madeira transversal -->
      <rect x="${ex - 11}" y="${topEsc}" width="22" height="10" fill="#b45309" stroke="#78350f" stroke-width="1.2" />
      <!-- Pontalete / Escora -->
      <rect x="${ex - 4}" y="${topEsc + 10}" width="8" height="${yChao - (topEsc + 10) - 8}" fill="#d97706" stroke="#78350f" stroke-width="1.2" />
      <!-- Cunhas + Prancha na base -->
      <polygon points="${ex - 10},${yChao - 8} ${ex + 10},${yChao - 8} ${ex + 12},${yChao} ${ex - 12},${yChao}" fill="#92400e" />
    `;
  }

  return `
    <svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Guia visual de escoramento e contraflecha">
      <text x="${W / 2}" y="18" text-anchor="middle" fill="var(--text-primary)" font-size="13" font-weight="800">
        GUIA VISUAL DE ESCORAMENTO E CONTRAFLECHA
      </text>
      <!-- Paredes / Vigas de apoio nas pontas -->
      <rect x="${xStart - 22}" y="${yLaje}" width="22" height="${yChao - yLaje}" fill="var(--svg-concrete)" stroke="var(--svg-concrete-stroke)" stroke-width="1.8" />
      <rect x="${xStart + spanW}" y="${yLaje}" width="22" height="${yChao - yLaje}" fill="var(--svg-concrete)" stroke="var(--svg-concrete-stroke)" stroke-width="1.8" />
      <!-- Piso / Solo -->
      <line x1="28" y1="${yChao}" x2="${W - 28}" y2="${yChao}" stroke="var(--svg-concrete-stroke)" stroke-width="2.5" />
      <!-- Laje com contraflecha exagerada didaticamente -->
      <path d="${lajePath}" fill="var(--svg-concrete)" stroke="var(--svg-concrete-stroke)" stroke-width="2" />
      <!-- Linha horizontal de referência -->
      <line x1="${xStart}" y1="${yLaje + 20}" x2="${xStart + spanW}" y2="${yLaje + 20}" stroke="var(--svg-steel-pos)" stroke-width="1.4" stroke-dasharray="4,3" />
      ${escorasSvg}
      ${drawDimHorizontal(xStart, xStart + spanW, yLaje - archPx, `Vão das vigotas = ${vaoVigotaM.toFixed(2)} m`, -18)}
      <text x="${midX}" y="${yLaje - archPx + 14}" text-anchor="middle" fill="var(--svg-steel-pos)" font-size="10.8" font-weight="800">
        ↑ Contraflecha no centro: +${contraflechaMm} mm (${(contraflechaMm / 10).toFixed(1)} cm)
      </text>
      <text x="${W / 2}" y="${H - 12}" text-anchor="middle" fill="var(--text-primary)" font-size="11" font-weight="700">
        ${escXml(mode === 'pedreiro'
          ? `${linhasEscoras} linha(s) de escoras a cada ${espLinhasEscorasM.toFixed(1)}m • Coloque tábua embaixo do pontalete se for terra!`
          : `${linhasEscoras} linhas de cimbramento (e = ${espLinhasEscorasM.toFixed(1)}m) • Contraflecha f₀ ≈ L/350 = ${contraflechaMm} mm`)}
      </text>
    </svg>
  `;
}