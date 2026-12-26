import {
  aproximar,
  corEsforco,
  criarEl,
  criarEscombros,
  criarLaco,
  criarMalha,
  criarPedreiro,
  girar,
  limitar,
  linhaAoLongo,
  movimentoReduzido,
  pt,
  quedaLivre,
  trinca
} from './animCore.js';

/**
 * Viga animada: entorta, muda de cor, trinca e quebra conforme o resultado do simulador.
 * A deformação é exagerada de propósito (a real não se enxerga a olho nu).
 */

const W = 640;
const H = 340;
const CHAO = 300;
const TOPO = 122;

const FORMA = {
  biapoiada: x => 3.2 * (x - 2 * x ** 3 + x ** 4),
  continua: x => 3.846 * (x - 3 * x ** 3 + 2 * x ** 4), // pilar do meio à direita
  engastada: x => 16 * x * x * (1 - x) ** 2,
  balanco: x => (x ** 4 - 4 * x ** 3 + 6 * x * x) / 3
};

// Esforço relativo ao longo do vão (1 = ponto mais castigado)
const MOMENTO = {
  biapoiada: x => ({ inf: 4 * x * (1 - x), sup: 0 }),
  balanco: x => ({ inf: 0, sup: (1 - x) ** 2 }),
  continua: x => {
    const m = (3 * x) / 8 - (x * x) / 2;
    return m > 0 ? { inf: m / (9 / 128), sup: 0 } : { inf: 0, sup: -m * 8 };
  },
  engastada: x => {
    const m = (6 * x * (1 - x) - 1) / 12;
    return m > 0 ? { inf: m * 24, sup: 0 } : { inf: 0, sup: -m * 12 };
  }
};

const ALVO_ZERO = { vao: 460, alt: 50, desce: 0, inf: 0, sup: 0, cort: 0, fle: 0, fisFlex: 0, fisCort: 0, carga: 0, homem: 0 };

export function criarAnimViga(palco, { mini = false } = {}) {
  const svg = criarEl('svg', { viewBox: mini ? `30 70 580 250` : `0 0 ${W} ${H}`, role: 'img', class: 'sim-svg' }, palco);
  const cena = criarEl('g', {}, svg);
  const gApoios = criarEl('g', { fill: 'var(--svg-concrete)', stroke: 'var(--svg-concrete-stroke)', 'stroke-width': 2 }, cena);
  criarEl('path', { d: `M0 ${CHAO}H${W}`, stroke: 'var(--svg-concrete-stroke)', 'stroke-width': 3 }, cena);
  const moverHomem = mini ? null : criarPedreiro(cena, CHAO);
  const gMalha = criarEl('g', {}, cena);
  const malha = criarMalha(gMalha, mini ? 24 : 36, mini ? 3 : 5);
  const estribos = criarEl('path', { fill: 'none', stroke: 'var(--sim-estribo)', 'stroke-width': 1.6, opacity: 0.8 }, cena);
  const acoSup = criarEl('path', { fill: 'none', stroke: 'var(--sim-aco)', 'stroke-linecap': 'round' }, cena);
  const acoInf = criarEl('path', { fill: 'none', stroke: 'var(--sim-aco)', 'stroke-linecap': 'round' }, cena);
  const fissuras = criarEl('path', { fill: 'none', stroke: '#1c1917', 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, cena);
  const tijolos = criarEl('path', { fill: '#c2612c', stroke: '#7c2d12', 'stroke-width': 1.4, 'stroke-linejoin': 'round' }, cena);
  const setas = criarEl('path', { fill: 'none', stroke: 'var(--svg-dim)', 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', class: 'sim-setas' }, cena);
  const escombros = criarEscombros(cena, CHAO);
  const txt = { 'text-anchor': 'middle', fill: 'var(--text-primary)', 'font-weight': 800 };
  const rotuloCarga = mini ? null : criarEl('text', { ...txt, x: W / 2, y: 26, 'font-size': 20 }, svg);
  const rotuloVao = mini ? null : criarEl('text', { ...txt, x: W / 2, y: CHAO + 28, 'font-size': 17, fill: 'var(--svg-dim)' }, svg);

  const atual = { ...ALVO_ZERO };
  let alvo = { ...ALVO_ZERO };
  let info = null;
  let quebrou = false;
  let tempoQueda = 0; // segundos desde que começou a ceder
  let apoioDesenhado = '';
  let primeira = true;

  function desenharApoios(x0, vao, alt) {
    const chave = `${info.apoio}|${x0.toFixed(1)}|${vao.toFixed(1)}|${alt.toFixed(1)}`;
    if (chave === apoioDesenhado) return;
    apoioDesenhado = chave;
    const base = TOPO + alt;
    gApoios.innerHTML = info.apoio === 'balanco'
      ? `<rect x="${x0 - 62}" y="64" width="62" height="${CHAO - 64}"/>`
      : `<rect x="${x0 - 24}" y="${base}" width="34" height="${CHAO - base}"/><rect x="${x0 + vao - 10}" y="${base}" width="34" height="${CHAO - base}"/>`;
  }

  function desenhar() {
    const { vao, alt, desce } = atual;
    const apoio = info.apoio;
    const balanco = apoio === 'balanco';
    const x0 = balanco ? 108 : (W - vao) / 2;
    const base = TOPO + alt;
    desenharApoios(x0, vao, alt);

    // Depois de 0,45 s cedendo, os pedaços caem girando em volta dos apoios
    const queda = quedaLivre(limitar((tempoQueda - 0.45) / 0.95, 0, 1));
    const altQueda = CHAO - base - desce * 0.4;
    const giro = raio => Math.asin(limitar(altQueda / raio, 0, 0.94)) * queda;
    const parada = { c: [0, 0], ang: 0 };
    let pecaDe = () => parada;
    let pontoQuebra = [x0 + vao / 2, base];

    if (queda > 0) {
      if (balanco) {
        const tudo = { c: [x0, base], ang: giro(vao) };
        pecaDe = () => tudo;
        pontoQuebra = [x0 + 8, TOPO + 10];
      } else if (info.modo === 'cisalhamento') {
        const resto = { c: [x0 + vao, base], ang: -giro(vao * 0.85) };
        pecaDe = xi => (xi < 0.14 ? parada : resto);
        pontoQuebra = [x0 + vao * 0.14, base];
      } else {
        const esq = { c: [x0, base], ang: giro(vao / 2) };
        const dir = { c: [x0 + vao, base], ang: -giro(vao / 2) };
        pecaDe = xi => (xi < 0.5 ? esq : dir);
      }
    }

    const forma = FORMA[apoio];
    const ponto = (xi, eta, peca) => {
      const p = [x0 + xi * vao, TOPO + eta * alt + forma(xi) * desce];
      return peca.ang ? girar(p, peca.c, peca.ang) : p;
    };

    const momento = MOMENTO[apoio];
    malha.desenhar({
      ponto,
      pecaDe,
      cor: (xi, eta) => {
        const borda = Math.abs(2 * eta - 1); // flexão castiga as bordas; cortante, o miolo
        const m = momento(xi);
        const v = balanco ? 1 - xi : apoio === 'continua' ? Math.abs(0.6 - 1.6 * xi) : Math.abs(1 - 2 * xi);
        const flexao = Math.max(m.inf * atual.inf, m.sup * atual.sup) * (0.45 + 0.55 * borda);
        const corte = v * atual.cort * (1 - 0.4 * borda * borda);
        const barriga = forma(xi) * (atual.fle <= 1 ? atual.fle * 0.8 : 1 + 0.25 * (atual.fle - 1));
        return corEsforco(Math.max(flexao, corte, Math.min(barriga, 1.25)));
      }
    });

    // Ferragem
    const etaBarra = 0.5 - 0.5 * limitar(1 - 14 / alt, 0.45, 0.82);
    const camadas = (face, sinal) => {
      const f = info.faces[face];
      if (!f.qtd) return '';
      const n = Math.min(2, f.camadas);
      let d = '';
      for (let i = 0; i < n; i++) {
        const desloca = etaBarra + (i * 7) / alt;
        d += linhaAoLongo({ ponto, pecaDe, eta: sinal > 0 ? 1 - desloca : desloca, de: 0.012, ate: 0.988 });
      }
      return d;
    };
    acoInf.setAttribute('d', camadas('inf', 1));
    acoInf.setAttribute('stroke-width', 1.5 + info.faces.inf.mm * 0.2);
    acoSup.setAttribute('d', camadas('sup', -1));
    acoSup.setAttribute('stroke-width', 1.5 + info.faces.sup.mm * 0.2);

    let dEst = '';
    if (info.sEstribo > 0) {
      const n = Math.min(mini ? 18 : 60, Math.max(2, Math.round((info.L * 100) / info.sEstribo)));
      for (let i = 0; i <= n; i++) {
        const xi = 0.012 + (0.976 * i) / n;
        const peca = pecaDe(xi);
        dEst += `M${pt(ponto(xi, etaBarra * 0.8, peca))}L${pt(ponto(xi, 1 - etaBarra * 0.8, peca))}`;
      }
    }
    estribos.setAttribute('d', dEst);

    // Trincas: nascem do lado esticado e sobem conforme o ferro vai cedendo
    let dFis = '';
    const ff = atual.fisFlex;
    if (ff > 0.02) {
      const lugares = balanco ? [0.02, 0.09, 0.17, 0.26] : [0.5, 0.41, 0.59, 0.32, 0.68, 0.23, 0.77];
      lugares.forEach((xi, i) => {
        const forca = limitar(ff * 1.25 - i * 0.14, 0, 1);
        if (forca <= 0) return;
        dFis += balanco
          ? trinca({ ponto, pecaDe, xi, etaIni: 0, etaFim: 0.85 * forca })
          : trinca({ ponto, pecaDe, xi: xi === 0.5 ? 0.499 : xi, etaIni: 1, etaFim: 1 - 0.85 * forca });
      });
    }
    const fc = atual.fisCort;
    if (fc > 0.02) {
      const inclina = limitar(alt / vao, 0.05, 0.16) * fc;
      [0, 0.05].forEach(extra => {
        dFis += balanco
          ? trinca({ ponto, pecaDe, xi: 0.02 + extra + inclina, etaIni: 0.04, etaFim: 0.04 + 0.92 * fc, inclina: -inclina })
          : trinca({ ponto, pecaDe, xi: 0.03 + extra, etaIni: 0.96, etaFim: 0.96 - 0.92 * fc, inclina })
            + trinca({ ponto, pecaDe, xi: 0.97 - extra, etaIni: 0.96, etaFim: 0.96 - 0.92 * fc, inclina: -inclina });
      });
    }
    fissuras.setAttribute('d', dFis);
    fissuras.setAttribute('stroke-width', 1 + 2.6 * Math.max(ff, fc));

    // Peso em cima: a pilha de tijolos cresce junto com a carga
    let dTij = '';
    let dSet = '';
    if (atual.carga > 0.005) {
      const n = 15;
      const altura = 6 + 34 * Math.min(1, atual.carga);
      const fiadas = Math.max(1, Math.round(altura / 10));
      for (let i = 0; i < n; i++) {
        const a = (i + 0.06) / n;
        const b = (i + 0.94) / n;
        const peca = pecaDe((a + b) / 2);
        for (let k = 0; k < fiadas; k++) {
          const y1 = -(k * altura) / fiadas / alt;
          const y2 = -((k + 0.88) * altura) / fiadas / alt;
          dTij += `M${pt(ponto(a, y1, peca))}L${pt(ponto(b, y1, peca))}L${pt(ponto(b, y2, peca))}L${pt(ponto(a, y2, peca))}Z`;
        }
      }
      if (queda === 0) {
        for (let i = 0; i < 7; i++) {
          const [sx, sy] = ponto((i + 0.5) / 7, 0, parada);
          const y = sy - altura - 5;
          dSet += `M${sx.toFixed(1)} ${(y - 20).toFixed(1)}V${y.toFixed(1)}m-6 -7l6 7l6 -7`;
        }
      }
    }
    tijolos.setAttribute('d', dTij);
    setas.setAttribute('d', dSet);

    escombros(limitar((tempoQueda - 0.4) / 1.1, 0, 1), pontoQuebra);
    if (moverHomem) {
      const perto = balanco ? x0 + vao * 0.55 : x0 + vao * 0.36;
      moverHomem(perto + (balanco ? W - 20 - perto : 24 - perto) * atual.homem);
    }

    const tremor = tempoQueda > 1.1 && tempoQueda < 1.5 ? (1.5 - tempoQueda) * 14 : 0;
    cena.setAttribute('transform', tremor ? `translate(${(Math.sin(tempoQueda * 90) * tremor).toFixed(1)} ${(Math.cos(tempoQueda * 70) * tremor * 0.6).toFixed(1)})` : '');
  }

  const laco = criarLaco(svg, dt => {
    const movendo = aproximar(atual, alvo, dt, quebrou ? 11 : 7);
    let caindo = false;
    if (quebrou && tempoQueda < 1.6) {
      tempoQueda = Math.min(1.6, tempoQueda + dt);
      caindo = true;
    } else if (!quebrou) {
      tempoQueda = 0;
    }
    desenhar();
    return movendo || caindo;
  });

  return {
    /** Recebe a situação calculada e anima até ela. */
    atualizar(sit, lim) {
      const p = lim.params;
      const rk = Math.max(sit.rupturaFlexao, sit.rupturaCortante);
      info = { apoio: lim.apoio, faces: lim.faces, sEstribo: p.sEstribo || 0, L: p.L, modo: sit.modoColapso };
      quebrou = sit.estado === 'colapso';

      alvo = {
        vao: 300 + (limitar(p.L, 1, 10) - 1) * 23,
        alt: limitar(p.h * 1.15, 24, 104),
        desce: Math.min(64, 11 * Math.min(1, sit.usoFlecha) + 16 * limitar(sit.usoFlecha - 1, 0, 1.6) + 90 * limitar(rk - 0.75, 0, 0.3)),
        inf: sit.usoInf,
        sup: sit.usoSup,
        cort: sit.usoCortante,
        fle: sit.usoFlecha,
        fisFlex: limitar((sit.rupturaFlexao - 0.6) / 0.4, 0, 1),
        fisCort: limitar((sit.rupturaCortante - 0.6) / 0.4, 0, 1),
        carga: sit.qExterna / 45,
        homem: sit.estado === 'risco' || quebrou ? 1 : 0
      };
      if (rotuloCarga) {
        rotuloCarga.textContent = `Peso em cima: ${Math.round(sit.qExterna * 100).toLocaleString('pt-BR')} kg em cada metro`;
        rotuloVao.textContent = `${lim.apoio === 'balanco' ? 'Avança' : 'Vão de'} ${p.L.toFixed(2).replace('.', ',')} m`;
      }
      svg.setAttribute('aria-label', `Viga com ${p.L} m: situação ${sit.estado}`);

      if (primeira) {
        primeira = false;
        Object.assign(atual, { vao: alvo.vao, alt: alvo.alt });
      }
      if (movimentoReduzido()) {
        Object.assign(atual, alvo);
        tempoQueda = quebrou ? 1.6 : 0;
        desenhar();
      } else {
        laco.acordar();
      }
    },
    /** Volta a viga ao estado inteiro, para repetir a quebra. */
    reiniciar() {
      tempoQueda = 0;
    }
  };
}

/** Corte da viga ("fatia de pão") mostrando onde fica cada ferro. */
export function renderFatiaViga(lim) {
  const { params: p, faces } = lim;
  const esc = Math.min(120 / p.h, 96 / p.bw);
  const w = p.bw * esc;
  const h = p.h * esc;
  const x = 75 - w / 2;
  const y = 12;
  const m = Math.max(6, 3 * esc);

  const barras = (face, sinal) => {
    const f = faces[face];
    const r = limitar((f.mm / 20) * esc, 2.6, 7);
    let out = '';
    for (let i = 0; i < Math.min(f.qtd, f.porCamada * 3); i++) {
      const camada = Math.floor(i / f.porCamada);
      const naCamada = Math.min(f.porCamada, f.qtd - camada * f.porCamada);
      const pos = i % f.porCamada;
      const ini = x + m + r + 2;
      const fim = x + w - m - r - 2;
      const cx = naCamada === 1 ? (f.qtd === 1 ? (ini + fim) / 2 : ini) : ini + ((fim - ini) * pos) / (naCamada - 1);
      const recuo = m + r + 2 + camada * (2 * r + 4);
      out += `<circle cx="${cx.toFixed(1)}" cy="${(sinal > 0 ? y + h - recuo : y + recuo).toFixed(1)}" r="${r.toFixed(1)}" fill="var(${sinal > 0 ? '--svg-steel-pos' : '--svg-steel-neg'})"/>`;
    }
    return out;
  };

  return `
    <svg viewBox="0 0 150 168" role="img" aria-label="Corte da viga: ${faces.inf.qtd} ferros embaixo e ${faces.sup.qtd} em cima">
      <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="var(--svg-concrete)" stroke="var(--svg-concrete-stroke)" stroke-width="2"/>
      ${p.sEstribo > 0 ? `<rect x="${x + m}" y="${y + m}" width="${w - 2 * m}" height="${h - 2 * m}" rx="3" fill="none" stroke="var(--svg-stirrup)" stroke-width="2"/>` : ''}
      ${barras('inf', 1)}${barras('sup', -1)}
      <text x="75" y="${y + h + 22}" text-anchor="middle" font-size="14" font-weight="800" fill="var(--text-primary)">${p.bw} × ${p.h} cm</text>
    </svg>`;
}
