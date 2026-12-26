import { drawDimHorizontal, drawDimVertical, escXml } from './svgHelper.js';
import { formatBarras } from '../core/translator.js';

/**
 * Renderiza dois diagramas técnicos dinâmicos em SVG puro:
 * 1) Corte Transversal da viga (Retangular ou T) com barras, camadas, estribo e cotas.
 * 2) Vista Longitudinal com apoios, estribos espaçados e dobras de ancoragem.
 */

function distribuirBarrasX(xStart, xEnd, qtd) {
  if (qtd <= 1) return [(xStart + xEnd) / 2];
  const pts = [];
  const step = (xEnd - xStart) / (qtd - 1);
  for (let i = 0; i < qtd; i++) {
    pts.push(xStart + i * step);
  }
  return pts;
}

export function renderCorteVigaSvg(res, mode) {
  const { tipoSecao, bw, h, bf, hf, cobrimento } = res.entrada;
  const { detInf, detSup, pele } = res.flexao;
  const { bitolaEst, sAdotado } = res.cisalhamento;

  const W = 420;
  const H = 330;
  const padTop = 50;
  const padBottom = 64;
  const padSide = 95;

  const larguraMaxReal = tipoSecao === 'T' ? bf : bw;
  const scale = Math.min(
    (W - padSide * 2) / larguraMaxReal,
    (H - padTop - padBottom) / h
  );

  const cx = W / 2;
  const topY = padTop;
  const bwPx = bw * scale;
  const hPx = h * scale;
  const bfPx = bf * scale;
  const hfPx = hf * scale;
  const cobPx = Math.max(6, cobrimento * scale);

  const webX = cx - bwPx / 2;
  const flangeX = cx - bfPx / 2;

  // Polígono do concreto
  let concreteShape = '';
  if (tipoSecao === 'T') {
    const pts = [
      `${flangeX},${topY}`,
      `${flangeX + bfPx},${topY}`,
      `${flangeX + bfPx},${topY + hfPx}`,
      `${webX + bwPx},${topY + hfPx}`,
      `${webX + bwPx},${topY + hPx}`,
      `${webX},${topY + hPx}`,
      `${webX},${topY + hfPx}`,
      `${flangeX},${topY + hfPx}`
    ].join(' ');
    concreteShape = `<polygon points="${pts}" fill="var(--svg-concrete)" stroke="var(--svg-concrete-stroke)" stroke-width="2.2" />`;
  } else {
    concreteShape = `<rect x="${webX}" y="${topY}" width="${bwPx}" height="${hPx}" fill="var(--svg-concrete)" stroke="var(--svg-concrete-stroke)" stroke-width="2.2" />`;
  }

  // Estribo com gancho de 135°
  const estX = webX + cobPx;
  const estY = topY + cobPx;
  const estW = Math.max(12, bwPx - 2 * cobPx);
  const estH = Math.max(16, hPx - 2 * cobPx);
  const estriboSvg = `
    <rect x="${estX}" y="${estY}" width="${estW}" height="${estH}" rx="4" fill="none" stroke="var(--svg-stirrup)" stroke-width="2.4" />
    <line x1="${estX + estW - 2}" y1="${estY + 2}" x2="${estX + estW - 12}" y2="${estY + 12}" stroke="var(--svg-stirrup)" stroke-width="2.4" />
    <line x1="${estX + estW - 6}" y1="${estY + 1}" x2="${estX + estW - 15}" y2="${estY + 10}" stroke="var(--svg-stirrup)" stroke-width="2.4" />
  `;

  // Barras inferiores (1 ou 2 camadas)
  const rInf = Math.max(3.5, Math.min(6.5, (detInf.bitola.mm / 10) * scale * 0.65));
  const barX1 = estX + rInf + 2;
  const barX2 = estX + estW - rInf - 2;
  const baseInfY = estY + estH - rInf - 2;

  let barrasSvg = '';
  const nCamada1Inf = Math.min(detInf.qtd, detInf.maxPorCamada);
  const nCamada2Inf = Math.max(0, detInf.qtd - nCamada1Inf);

  distribuirBarrasX(barX1, barX2, nCamada1Inf).forEach(bx => {
    barrasSvg += `<circle cx="${bx}" cy="${baseInfY}" r="${rInf}" fill="var(--svg-steel-pos)" />`;
  });
  if (nCamada2Inf > 0) {
    const y2 = baseInfY - rInf * 2 - 5;
    distribuirBarrasX(barX1, barX2, nCamada2Inf).forEach(bx => {
      barrasSvg += `<circle cx="${bx}" cy="${y2}" r="${rInf}" fill="var(--svg-steel-pos)" />`;
    });
  }

  // Barras superiores
  const rSup = Math.max(3.2, Math.min(6.0, (detSup.bitola.mm / 10) * scale * 0.65));
  const baseSupY = estY + rSup + 2;
  const nCamada1Sup = Math.min(detSup.qtd, detSup.maxPorCamada);
  const nCamada2Sup = Math.max(0, detSup.qtd - nCamada1Sup);

  distribuirBarrasX(barX1, barX2, nCamada1Sup).forEach(bx => {
    barrasSvg += `<circle cx="${bx}" cy="${baseSupY}" r="${rSup}" fill="var(--svg-steel-neg)" />`;
  });
  if (nCamada2Sup > 0) {
    const y2 = baseSupY + rSup * 2 + 5;
    distribuirBarrasX(barX1, barX2, nCamada2Sup).forEach(bx => {
      barrasSvg += `<circle cx="${bx}" cy="${y2}" r="${rSup}" fill="var(--svg-steel-neg)" />`;
    });
  }

  // Armadura de pele (h > 60 cm)
  if (pele.necessaria && pele.qtdPorFace > 0) {
    const yTopPele = baseSupY + 18;
    const yBotPele = baseInfY - 18;
    const stepPele = (yBotPele - yTopPele) / (pele.qtdPorFace + 1);
    for (let i = 1; i <= pele.qtdPorFace; i++) {
      const py = yTopPele + i * stepPele;
      barrasSvg += `<circle cx="${estX + 4}" cy="${py}" r="3.2" fill="var(--svg-steel-skin)" />`;
      barrasSvg += `<circle cx="${estX + estW - 4}" cy="${py}" r="3.2" fill="var(--svg-steel-skin)" />`;
    }
  }

  // Cotas
  let cotasSvg = drawDimVertical(topY, topY + hPx, webX, `h = ${h} cm`, -28);
  cotasSvg += drawDimHorizontal(webX, webX + bwPx, topY + hPx, `bw = ${bw} cm`, 26);

  if (tipoSecao === 'T') {
    cotasSvg += drawDimHorizontal(flangeX, flangeX + bfPx, topY, `bf = ${bf} cm`, -18);
    cotasSvg += drawDimVertical(topY, topY + hfPx, flangeX + bfPx, `hf = ${hf}`, 24);
  }

  const txtSup = formatBarras(detSup.qtd, detSup.bitola.mm, detSup.areaEf, mode);
  const txtInf = formatBarras(detInf.qtd, detInf.bitola.mm, detInf.areaEf, mode);
  const txtEst = mode === 'pedreiro'
    ? `Estribo ${bitolaEst.mm}mm (${bitolaEst.pol}) a cada ${sAdotado} cm`
    : `Estribos Ø${bitolaEst.mm.toFixed(1)} c/ ${sAdotado} cm (c = ${cobrimento} cm)`;

  return `
    <svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Corte transversal da viga">
      <text x="${W / 2}" y="18" text-anchor="middle" fill="var(--text-primary)" font-size="13" font-weight="800">
        CORTE TRANSVERSAL (${tipoSecao === 'T' ? 'VIGA T' : 'VIGA RETANGULAR'})
      </text>
      ${concreteShape}
      ${estriboSvg}
      ${barrasSvg}
      ${cotasSvg}
      <g font-size="10.8" font-weight="700">
        <circle cx="14" cy="${H - 24}" r="4.5" fill="var(--svg-steel-neg)" />
        <text x="24" y="${H - 20}" fill="var(--text-primary)">Superior: ${escXml(txtSup)}</text>
        <circle cx="14" cy="${H - 8}" r="4.5" fill="var(--svg-steel-pos)" />
        <text x="24" y="${H - 4}" fill="var(--text-primary)">Inferior: ${escXml(txtInf)}</text>
      </g>
      <text x="${W - 10}" y="${H - 8}" text-anchor="end" fill="var(--svg-stirrup)" font-size="10.5" font-weight="800">${escXml(txtEst)}</text>
    </svg>
  `;
}

export function renderLongitudinalVigaSvg(res, mode) {
  const { h, L, apoio } = res.entrada;
  const { detInf, detSup } = res.flexao;
  const { bitolaEst, sAdotado } = res.cisalhamento;
  const { qtdEstribos } = res.quantitativos;

  const W = 640;
  const H = 225;
  const beamX = 56;
  const beamW = 528;
  const beamY = 58;
  const beamH = Math.max(54, Math.min(82, h * 1.25));

  // Apoios (pilares / engastes)
  let apoiosSvg = '';
  if (apoio === 'balanco') {
    apoiosSvg = `
      <rect x="${beamX - 24}" y="${beamY - 22}" width="24" height="${beamH + 66}" fill="var(--svg-concrete-stroke)" opacity="0.25" stroke="var(--svg-concrete-stroke)" stroke-width="1.8" />
      <text x="${beamX - 12}" y="${beamY + beamH + 58}" text-anchor="middle" fill="var(--svg-dim)" font-size="10" font-weight="700">Engaste</text>
    `;
  } else {
    const pilarW = 24;
    apoiosSvg = `
      <rect x="${beamX - pilarW / 2}" y="${beamY + beamH}" width="${pilarW}" height="42" fill="var(--svg-concrete)" stroke="var(--svg-concrete-stroke)" stroke-width="1.8" />
      <rect x="${beamX + beamW - pilarW / 2}" y="${beamY + beamH}" width="${pilarW}" height="42" fill="var(--svg-concrete)" stroke="var(--svg-concrete-stroke)" stroke-width="1.8" />
      <text x="${beamX}" y="${beamY + beamH + 55}" text-anchor="middle" fill="var(--svg-dim)" font-size="10" font-weight="700">${apoio === 'engastada' ? 'Apoio Engast.' : 'Pilar / Apoio'}</text>
      <text x="${beamX + beamW}" y="${beamY + beamH + 55}" text-anchor="middle" fill="var(--svg-dim)" font-size="10" font-weight="700">${apoio === 'engastada' ? 'Apoio Engast.' : apoio === 'continua' ? 'Pilar do meio' : 'Pilar / Apoio'}</text>
    `;
  }

  // Estribos ao longo do vão (limitado visualmente a 36 traços para clareza)
  const nDesenho = Math.min(36, Math.max(8, qtdEstribos));
  let estribosSvg = '';
  for (let i = 0; i < nDesenho; i++) {
    const ex = beamX + 12 + (i * (beamW - 24)) / (nDesenho - 1);
    estribosSvg += `<line x1="${ex}" y1="${beamY + 9}" x2="${ex}" y2="${beamY + beamH - 9}" stroke="var(--svg-stirrup)" stroke-width="1.5" opacity="0.85" />`;
  }

  // Armaduras longitudinais com dobras de ancoragem (ganchos de 90° nas pontas)
  const ySup = beamY + 12;
  const yInf = beamY + beamH - 12;
  const hookLen = Math.min(26, beamH * 0.42);

  const acoSupPath = `M ${beamX + 8} ${ySup + hookLen} L ${beamX + 8} ${ySup} L ${beamX + beamW - 8} ${ySup} L ${beamX + beamW - 8} ${ySup + hookLen}`;
  const acoInfPath = `M ${beamX + 8} ${yInf - hookLen} L ${beamX + 8} ${yInf} L ${beamX + beamW - 8} ${yInf} L ${beamX + beamW - 8} ${yInf - hookLen}`;

  const cotaVao = drawDimHorizontal(beamX, beamX + beamW, beamY, `Vão livre L = ${L.toFixed(2)} m`, -22);

  const labelSup = formatBarras(detSup.qtd, detSup.bitola.mm, detSup.areaEf, mode);
  const labelInf = formatBarras(detInf.qtd, detInf.bitola.mm, detInf.areaEf, mode);
  const labelEst = mode === 'pedreiro'
    ? `${qtdEstribos} estribos de ${bitolaEst.mm}mm (${bitolaEst.pol}) espaçados de ${sAdotado} em ${sAdotado} cm`
    : `${qtdEstribos}x Estribos Ø${bitolaEst.mm.toFixed(1)} c/ ${sAdotado} cm`;

  return `
    <svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Vista longitudinal da viga">
      <text x="${W / 2}" y="18" text-anchor="middle" fill="var(--text-primary)" font-size="13" font-weight="800">
        VISTA LONGITUDINAL — POSICIONAMENTO DAS FERRAGENS E DOBRAS
      </text>
      ${apoiosSvg}
      <rect x="${beamX}" y="${beamY}" width="${beamW}" height="${beamH}" fill="var(--svg-concrete)" stroke="var(--svg-concrete-stroke)" stroke-width="2" />
      ${estribosSvg}
      <path d="${acoSupPath}" fill="none" stroke="var(--svg-steel-neg)" stroke-width="3.2" stroke-linejoin="round" />
      <path d="${acoInfPath}" fill="none" stroke="var(--svg-steel-pos)" stroke-width="3.6" stroke-linejoin="round" />
      ${cotaVao}
      <text x="${W / 2}" y="${beamY + beamH + 22}" text-anchor="middle" fill="var(--svg-steel-pos)" font-size="11.5" font-weight="800">
        Ferro de baixo: ${escXml(labelInf)} (com dobra nas pontas)
      </text>
      <text x="${W / 2}" y="${beamY + beamH + 38}" text-anchor="middle" fill="var(--svg-steel-neg)" font-size="11.2" font-weight="800">
        Ferro de cima: ${escXml(labelSup)}
      </text>
      <text x="${W / 2}" y="${H - 8}" text-anchor="middle" fill="var(--svg-stirrup)" font-size="11.2" font-weight="800">
        ${escXml(labelEst)}
      </text>
    </svg>
  `;
}