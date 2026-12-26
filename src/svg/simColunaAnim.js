import { corEsforco, criarEl, criarEscombros, criarMalha, criarPedreiro, girar, limitar, pt } from './animCore.js';
import { CHAO, CONCRETO, SETA, TIJOLO, TRINCA, criarPalcoAnim, pilhaTijolos, riscoTrinca } from './animPalco.js';

/**
 * Coluna animada: verga, esfarela no pé, ou abre a "gaiola" de ferro, conforme o motivo do colapso.
 * A coluna do meio segura uma viga; quando ela cede, a viga dobra junto.
 */

const XC = 320;
const X1 = 62; // paredes de fora, que continuam de pé
const X2 = 578;
const VIGA = 26;
const ZERO = { alt: 150, larg: 22, uso: 0, verga: 0, fis: 0, carga: 0, fora: 0, homem: 0 };

// Trecho que esfarela em cada modo (0 = topo, 1 = pé)
const ZONA = { esmagamento: [0.66, 0.94], lado: [0.4, 0.72], gaiola: [0.28, 0.76], flambagem: [0.5, 0.5] };

export function criarAnimColuna(palco, { mini = false } = {}) {
  return adaptar(criarPalcoAnim(palco, { zero: ZERO, mini, janelaMini: '40 40 560 270', montar }));
}

function montar(cena) {
  const fora = criarEl('g', CONCRETO, cena);
  criarEl('path', { d: `M0 ${CHAO}H640`, stroke: 'var(--svg-concrete-stroke)', 'stroke-width': 3 }, cena);
  const moverHomem = criarPedreiro(cena, CHAO);
  const viga = criarEl('path', { ...CONCRETO, 'stroke-linejoin': 'round' }, cena);
  const tijolos = criarEl('path', TIJOLO, cena);
  const pe = criarEl('rect', { ...CONCRETO, y: CHAO - 10, height: 10 }, cena);
  const malha = criarMalha(criarEl('g', {}, cena), 30, 5);
  const estribos = criarEl('path', { fill: 'none', stroke: 'var(--sim-estribo)', 'stroke-width': 2, opacity: 0.85 }, cena);
  const ferros = criarEl('path', { fill: 'none', stroke: 'var(--sim-aco)', 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, cena);
  const fissuras = criarEl('path', TRINCA, cena);
  const seta = criarEl('path', { ...SETA, stroke: 'var(--svg-steel-pos)', 'stroke-width': 5 }, cena);
  const escombros = criarEscombros(cena, CHAO);

  return (a, info, queda, tempo) => {
    const { alt, larg } = a;
    const solto = info.topo === 'solto';
    const pBase = CHAO - 10;
    const yTopo = pBase - alt;
    const modo = info.modo;
    const meia = alt / 2;

    // Quanto a cabeça da coluna desce e quanto ela abre para o lado
    let desce = 0;
    let abre = 12 * a.verga;
    const [z1, z2] = ZONA[modo];
    if (queda > 0 && !solto) {
      if (modo === 'flambagem') {
        abre += 0.9 * meia * queda;
        desce = 2 * (meia - Math.sqrt(Math.max(0, meia * meia - (0.9 * meia * queda) ** 2)));
      } else {
        desce = (z2 - z1) * alt * 0.82 * queda;
      }
    }
    const tomba = solto ? 1.35 * queda : 0;
    const inclina = modo === 'flambagem' || solto ? 0 : 0.16 * queda; // pedaço de cima entorta

    const yDe = xi => {
      if (modo === 'flambagem' || solto) return yTopo + desce + xi * (alt - desce);
      const dentro = limitar((xi - z1) / (z2 - z1), 0, 1);
      return yTopo + xi * alt + desce * (1 - dentro);
    };
    const lado = xi => {
      if (solto) return abre * (1 - Math.cos((Math.PI / 2) * (1 - xi)));
      const seno = Math.sin(Math.PI * xi);
      const dobra = 1 - Math.abs(2 * xi - 1);
      return abre * (modo === 'flambagem' ? seno + (dobra - seno) * queda : seno);
    };
    const incha = xi => (queda > 0 && modo !== 'flambagem' && !solto && xi > z1 && xi < z2 ? 1 + 1.1 * queda * Math.sin((Math.PI * (xi - z1)) / (z2 - z1)) : 1);
    const ponto = (xi, eta) => {
      let p = [XC + lado(xi) + (eta - 0.5) * larg * incha(xi), yDe(xi)];
      if (inclina && xi < z1) p = girar(p, [XC, yDe(z1)], inclina);
      return tomba ? girar(p, [XC + larg / 2, pBase], tomba) : p;
    };

    malha.desenhar({
      ponto,
      pecaDe: () => 0,
      cor: (xi, eta) => {
        const m = solto ? xi : Math.sin(Math.PI * xi);
        const apertado = eta < 0.5 ? 1 : 0.62; // o lado de dentro da curva é o mais apertado
        let r = 0.8;
        if (modo === 'flambagem') r = 0.62 + 0.4 * m * apertado;
        else if (modo === 'lado') r = 0.5 + 0.5 * m * apertado;
        else if (modo === 'gaiola') r = 0.78 + 0.22 * Math.abs(Math.sin(Math.PI * xi * info.nEst));
        else r = 0.74 + 0.28 * Math.exp(-(((xi - 0.86) / 0.13) ** 2)) + 0.16 * Math.exp(-(((xi - 0.1) / 0.1) ** 2));
        return corEsforco(a.uso * Math.min(1.02, r));
      }
    });

    // Ferros: abrem para fora entre um estribo e outro quando o estribo está longe
    const barriga = modo === 'gaiola' ? 0.1 * a.fis + 0.75 * queda : 0.35 * queda * (modo === 'flambagem' ? 0 : 1);
    let dF = '';
    let dE = '';
    if (info.qtd > 0) {
      const etas = info.qtd > 4 ? [0.2, 0.5, 0.8] : [0.2, 0.8];
      for (const eta of etas) {
        for (let i = 0; i <= 60; i++) {
          const xi = 0.01 + (0.98 * i) / 60;
          const naZona = modo === 'gaiola' || (xi > z1 && xi < z2) ? 1 : 0;
          const b = Math.abs(Math.sin(Math.PI * xi * info.nEst)) * barriga * naZona * Math.sign(eta - 0.5);
          dF += `${i ? 'L' : 'M'}${pt(ponto(xi, eta + b))}`;
        }
      }
      if (info.temEstribo) {
        for (let i = 0; i <= info.nEst; i++) {
          const xi = 0.01 + (0.98 * i) / info.nEst;
          dE += `M${pt(ponto(xi, 0.1))}L${pt(ponto(xi, 0.9))}`;
        }
      }
    }
    ferros.setAttribute('d', dF);
    ferros.setAttribute('stroke-width', 1.2 + info.mm * 0.16);
    estribos.setAttribute('d', dE);

    // Trincas: em pé quando esmaga, deitadas no lado esticado quando verga
    let dT = '';
    if (a.fis > 0.02) {
      const f = a.fis;
      if (modo === 'flambagem' || modo === 'lado') {
        (solto ? [0.97, 0.88, 0.79] : [0.5, 0.42, 0.58, 0.34, 0.66]).forEach((xi, i) => {
          const c = limitar(f * 1.2 - i * 0.16, 0, 1);
          if (c > 0) dT += riscoTrinca(ponto(xi, solto ? 0 : 1), ponto(xi, solto ? 0.75 * c : 1 - 0.75 * c), 1.5);
        });
      } else {
        const trechos = modo === 'gaiola' ? [[0.3, 0.72, 0.12], [0.36, 0.66, 0.88], [0.15, 0.45, 0.9]] : [[0.98, 0.72, 0.3], [0.97, 0.66, 0.62], [0.02, 0.2, 0.42], [0.03, 0.16, 0.74], [0.9, 0.7, 0.85]];
        trechos.forEach(([de, ate, eta], i) => {
          const c = limitar(f * 1.2 - i * 0.14, 0, 1);
          if (c > 0) dT += riscoTrinca(ponto(de, eta), ponto(de + (ate - de) * c, eta), 2);
        });
      }
    }
    fissuras.setAttribute('d', dT);
    fissuras.setAttribute('stroke-width', 1 + 2 * a.fis);
    pe.setAttribute('x', XC - larg / 2 - 14);
    pe.setAttribute('width', larg + 28);

    // O que está em cima
    const altTij = 5 + 27 * Math.min(1, a.carga);
    const topo = yTopo - VIGA;
    if (solto) {
      fora.innerHTML = '';
      const meiaL = 62;
      const base = p => (tomba ? girar(p, [XC + larg / 2, pBase], tomba) : p);
      const dx = lado(0);
      const c = [[-meiaL, 0], [meiaL, 0], [meiaL, -16], [-meiaL, -16]].map(([x, y]) => pt(base([XC + dx + x, yTopo + y])));
      viga.setAttribute('d', `M${c.join('L')}Z`);
      tijolos.setAttribute('d', pilhaTijolos({ n: 4, altura: altTij, ponto: (t, h) => base([XC + dx - meiaL + t * 2 * meiaL, yTopo - 16 - h]) }));
    } else {
      fora.innerHTML = `<rect x="${X1}" y="${yTopo}" width="24" height="${CHAO - yTopo}"/><rect x="${X2 - 24}" y="${yTopo}" width="24" height="${CHAO - yTopo}"/>`;
      const meiaViga = XC - X1 - 12;
      const ang = Math.asin(limitar(desce / meiaViga, 0, 0.9));
      const naViga = (t, h) => {
        const x = X1 + t * (X2 - X1);
        const p = [x, yTopo - h];
        if (!ang) return p;
        return x < XC ? girar(p, [X1 + 12, yTopo], ang) : girar(p, [X2 - 12, yTopo], -ang);
      };
      const e = 0.0005;
      viga.setAttribute('d', `M${pt(naViga(0, 0))}L${pt(naViga(0.5 - e, 0))}L${pt(naViga(0.5 - e, VIGA))}L${pt(naViga(0, VIGA))}Z`
        + `M${pt(naViga(0.5 + e, 0))}L${pt(naViga(1, 0))}L${pt(naViga(1, VIGA))}L${pt(naViga(0.5 + e, VIGA))}Z`);
      tijolos.setAttribute('d', pilhaTijolos({ n: 16, altura: altTij, ponto: (t, h) => naViga(t, VIGA + h) }));
    }

    const fx = XC + a.fora;
    seta.setAttribute('d', a.fora > 0.5 && queda === 0 ? `M${fx.toFixed(1)} ${topo + 2}V${yTopo - 3}m-7 -8l7 8l7 -8` : '');
    escombros(limitar((tempo - 0.4) / 1.1, 0, 1), [XC + lado(0.5), yDe(modo === 'flambagem' ? 0.5 : z2)]);
    moverHomem(200 - 176 * a.homem);
  };
}

function adaptar(anim) {
  return {
    reiniciar: anim.reiniciar,
    atualizar(sit, lim) {
      const p = lim.params;
      const compr = p.L * 100;
      anim.atualizar({
        estado: sit.estado,
        formas: ['alt', 'larg'],
        alvo: {
          alt: 120 + (limitar(p.L, 2, 6) - 2) * 17,
          larg: limitar(lim.b * 1.45, 13, 62),
          uso: sit.uso,
          verga: limitar(sit.ruptura, 0, 1) ** 2 * (lim.modoColapso === 'flambagem' || lim.modoColapso === 'lado' ? 1.4 : 0.25),
          fis: limitar((sit.ruptura - 0.55) / 0.45, 0, 1),
          carga: sit.nExterna / 600,
          fora: (p.foraCm || 0) * 1.45
        },
        info: {
          modo: lim.modoColapso, topo: p.topo, qtd: p.qtd, mm: p.mm,
          temEstribo: p.sEstribo > 0, nEst: p.sEstribo > 0 ? limitar(Math.round(compr / p.sEstribo), 2, 40) : 2
        },
        topo: `Peso em cima: ${(sit.nExterna / 10).toFixed(1).replace('.', ',')} toneladas`,
        base: `Coluna de ${lim.b} × ${lim.h} cm com ${p.L.toFixed(2).replace('.', ',')} m de altura`,
        descricao: `Coluna de ${lim.b} por ${lim.h} cm`
      });
    }
  };
}

/** Corte da coluna visto de cima, com os ferros, o estribo e os ganchos. */
export function renderFatiaColuna(lim) {
  const { b, h, params: p } = lim;
  const esc = Math.min(128 / h, 110 / b);
  const w = h * esc;
  const a = b * esc;
  const x = 75 - w / 2;
  const y = 70 - a / 2;
  const m = Math.max(6, 3 * esc);
  const r = limitar((p.mm / 20) * esc, 3, 7);
  let barras = '';
  let ganchos = '';
  const porFace = p.qtd / 2;
  for (let i = 0; i < porFace; i++) {
    const cx = porFace === 1 ? 75 : x + m + r + 2 + (i * (w - 2 * (m + r + 2))) / (porFace - 1);
    const y1 = y + m + r + 2;
    const y2 = y + a - m - r - 2;
    barras += `<circle cx="${cx.toFixed(1)}" cy="${y1.toFixed(1)}" r="${r}" fill="var(--svg-steel-pos)"/><circle cx="${cx.toFixed(1)}" cy="${y2.toFixed(1)}" r="${r}" fill="var(--svg-steel-pos)"/>`;
    if (lim.precisaGancho && i > 0 && i < porFace - 1) ganchos += `<path d="M${(cx + r + 2).toFixed(1)} ${y1.toFixed(1)}V${y2.toFixed(1)}" stroke="var(--svg-stirrup)" stroke-width="2"/>`;
  }
  return `
    <svg viewBox="0 0 150 158" role="img" aria-label="Corte da coluna com ${p.qtd} ferros">
      <rect x="${x}" y="${y}" width="${w}" height="${a}" fill="var(--svg-concrete)" stroke="var(--svg-concrete-stroke)" stroke-width="2"/>
      ${p.sEstribo > 0 ? `<rect x="${x + m}" y="${y + m}" width="${w - 2 * m}" height="${a - 2 * m}" rx="3" fill="none" stroke="var(--svg-stirrup)" stroke-width="2"/>` : ''}
      ${ganchos}${barras}
      <text x="75" y="148" text-anchor="middle" font-size="14" font-weight="800" fill="var(--text-primary)">${b} × ${h} cm</text>
    </svg>`;
}
