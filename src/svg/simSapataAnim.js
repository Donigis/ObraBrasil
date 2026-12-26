import { corEsforco, criarEl, criarMalha, girar, limitar, pt } from './animCore.js';
import { CHAO, CONCRETO, SETA, TIJOLO, TRINCA, criarPalcoAnim, pilhaTijolos, riscoTrinca } from './animPalco.js';

/**
 * Sapata animada, com o chão cortado: afunda, tomba, fura ou racha conforme o motivo.
 */

const XC = 320;
const SOLO = 128; // nível do terreno
const FUNDO = 246; // embaixo da sapata
const ZERO = { lado: 110, h: 44, pilar: 25, solo: 0, dobra: 0, furo: 0, fis: 0, afunda: 0, fora: 0, carga: 0, homem: 0 };

export function criarAnimSapata(palco, { mini = false } = {}) {
  return adaptar(criarPalcoAnim(palco, { zero: ZERO, mini, janelaMini: '70 40 500 290', montar }));
}

function montar(cena) {
  criarEl('rect', { x: 0, y: SOLO, width: 640, height: 400, fill: 'var(--sim-terra)' }, cena);
  const bulbos = [3, 2, 1].map(() => criarEl('ellipse', { opacity: 0.26 }, cena));
  criarEl('path', { d: `M0 ${SOLO}H640`, stroke: '#3f2a14', 'stroke-width': 3 }, cena);
  const setas = criarEl('g', { ...SETA, 'stroke-width': 3.5 }, cena);
  const coluna = criarEl('path', { ...CONCRETO, 'stroke-linejoin': 'round' }, cena);
  const malha = criarMalha(criarEl('g', {}, cena), 26, 6);
  const ferros = criarEl('path', { fill: 'none', stroke: 'var(--sim-aco)', 'stroke-width': 3.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, cena);
  const fissuras = criarEl('path', TRINCA, cena);
  const laje = criarEl('path', { ...CONCRETO, 'stroke-linejoin': 'round' }, cena);
  const tijolos = criarEl('path', TIJOLO, cena);

  return (a, info, queda) => {
    const modo = info.modo;
    const xCol = XC + a.fora;
    const meio = a.lado / 2;
    const pil = a.pilar / 2;
    const topo = FUNDO - a.h;
    const base = a.h / 3; // parte reta embaixo
    const colar = pil + 4;

    const some = a.afunda + (modo === 'chao' ? 34 * queda : modo === 'tomba' ? 10 * queda : 0);
    const gira = modo === 'tomba' ? 0.03 * a.fis + 0.3 * queda : 0;
    const eixo = [XC + meio * 0.35, FUNDO];
    const asa = modo === 'dobra' ? 0.05 * a.fis + 0.34 * queda : 0;
    const fura = modo === 'furo' ? (a.h + 16) * queda : modo === 'dobra' ? 20 * queda : 0;

    const mexe = ([x, y], ehColuna) => {
      let p = [x, y];
      if (!ehColuna && asa) p = girar(p, [x < xCol ? xCol - pil * 0.3 : xCol + pil * 0.3, FUNDO], x < xCol ? asa : -asa);
      if (gira) p = girar(p, eixo, gira);
      return [p[0], p[1] + some + (ehColuna ? fura : modo === 'dobra' ? 20 * queda : 0)];
    };
    const meiaLarg = y => (y >= FUNDO - base ? [XC - meio, XC + meio] : (() => {
      const t = (FUNDO - base - y) / Math.max(1, a.h - base);
      return [XC - meio + (xCol - colar - XC + meio) * t, XC + meio + (xCol + colar - XC - meio) * t];
    })());

    malha.desenhar({
      ponto: (xi, eta) => {
        const y = topo + eta * a.h;
        const [x1, x2] = meiaLarg(y);
        return mexe([x1 + (x2 - x1) * xi, y]);
      },
      pecaDe: () => 0,
      cor: (xi, eta) => {
        const y = topo + eta * a.h;
        const [x1, x2] = meiaLarg(y);
        const x = x1 + (x2 - x1) * xi;
        const longe = Math.max(0, Math.abs(x - xCol) - pil) / Math.max(1, meio - pil);
        const puxa = a.dobra * Math.max(0, 1 - longe) ** 1.5 * (0.35 + 0.65 * eta); // ferro embaixo, rente à coluna
        const cone = Math.abs(Math.abs(x - xCol) - pil - (y - topo)) / 16; // corte a 45 graus
        return corEsforco(Math.max(puxa, a.furo * Math.exp(-cone * cone), a.solo * 0.3));
      }
    });

    // Coluna com a laje e o peso em cima
    const yLaje = 74;
    coluna.setAttribute('d', `M${[[xCol - pil, yLaje], [xCol + pil, yLaje], [xCol + pil, topo + 2], [xCol - pil, topo + 2]].map(p => pt(mexe(p, true))).join('L')}Z`);
    laje.setAttribute('d', `M${[[xCol - 92, yLaje - 12], [xCol + 92, yLaje - 12], [xCol + 92, yLaje], [xCol - 92, yLaje]].map(p => pt(mexe(p, true))).join('L')}Z`);
    const altTij = 4 + 22 * Math.min(1, a.carga);
    tijolos.setAttribute('d', pilhaTijolos({ n: 7, altura: altTij, ponto: (t, h) => mexe([xCol - 90 + 180 * t, yLaje - 12 - h], true) }));

    // Ferro de baixo, com as pontas dobradas
    const yF = FUNDO - 7;
    ferros.setAttribute('d', info.comFerro
      ? `M${[[XC - meio + 8, yF - 12], [XC - meio + 8, yF], [xCol - 1, yF]].map(p => pt(mexe(p))).join('L')}M${[[xCol + 1, yF], [XC + meio - 8, yF], [XC + meio - 8, yF - 12]].map(p => pt(mexe(p))).join('L')}`
        + `M${pt(mexe([xCol - pil + 6, topo - 20], true))}L${pt(mexe([xCol - pil + 6, yF - 4], true))}M${pt(mexe([xCol + pil - 6, topo - 20], true))}L${pt(mexe([xCol + pil - 6, yF - 4], true))}`
      : '');

    let dF = '';
    if (a.fis > 0.02) {
      const f = a.fis;
      if (modo === 'furo') {
        const d = a.h * f;
        dF += riscoTrinca(mexe([xCol - pil, topo]), mexe([xCol - pil - d, topo + d]), 2) + riscoTrinca(mexe([xCol + pil, topo]), mexe([xCol + pil + d, topo + d]), 2);
      } else if (modo === 'dobra') {
        for (const [dx, k] of [[-pil * 0.4, 1], [pil * 0.6, 0.8]]) dF += riscoTrinca(mexe([xCol + dx, FUNDO]), mexe([xCol + dx, FUNDO - a.h * 0.9 * f * k]), 2);
      }
    }
    fissuras.setAttribute('d', dF);
    fissuras.setAttribute('stroke-width', 1.2 + 2 * a.fis);

    // Pressão no chão: maior do lado para onde o peso está
    const corSolo = corEsforco(a.solo);
    bulbos.forEach((b, i) => {
      const r = 1 - i * 0.28;
      b.setAttribute('cx', XC + a.fora * 0.8);
      b.setAttribute('cy', FUNDO + some + 12);
      b.setAttribute('rx', meio * 1.12 * r);
      b.setAttribute('ry', (30 + 34 * Math.min(1.4, a.solo)) * r);
      b.setAttribute('fill', corSolo);
    });
    let hS = '';
    const inclina = limitar((6 * a.fora) / Math.max(1, a.lado), 0, 1.6);
    for (let i = 0; i < 9; i++) {
      const u = i / 4 - 1;
      const forca = Math.max(0, 1 + inclina * u) / (1 + inclina);
      const c = 8 + 30 * Math.min(1.2, a.solo) * forca;
      if (forca < 0.06) continue;
      const [x, y] = mexe([XC + u * (meio - 8), FUNDO + 5]);
      hS += `<path stroke="${corEsforco(a.solo * forca)}" d="M${x.toFixed(1)} ${(y + c).toFixed(1)}V${y.toFixed(1)}m-5 6l5 -6l5 6"/>`;
    }
    setas.innerHTML = hS;
  };
}

function adaptar(anim) {
  return {
    reiniciar: anim.reiniciar,
    atualizar(sit, lim) {
      const p = lim.params;
      const esc = Math.min(1.9, 420 / p.lado, 100 / p.H); // a mesma escala em tudo
      anim.atualizar({
        estado: sit.estado,
        formas: ['lado', 'h', 'pilar'],
        alvo: {
          lado: p.lado * esc, h: p.H * esc, pilar: p.pilar * esc,
          solo: sit.usoSolo, dobra: sit.usoDobra, furo: sit.usoFuro,
          fis: limitar((sit.ruptura - 0.5) / 0.5, 0, 1),
          afunda: 4 * Math.min(1, sit.usoSolo) + 8 * limitar(sit.usoSolo - 1, 0, 1.5),
          fora: p.foraCm * esc, carga: sit.N / 500
        },
        info: { modo: sit.modoColapso, comFerro: p.ferro !== '0' },
        topo: `Peso na coluna: ${(sit.N / 10).toFixed(1).replace('.', ',')} toneladas`,
        base: '',
        descricao: `Sapata de ${p.lado} por ${p.lado} cm`
      });
    }
  };
}
