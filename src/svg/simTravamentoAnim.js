import { CENTRO, N_TRILHOS } from '../engines/simuladorTravamento.js';
import { corEsforco, criarEl, criarEscombros, criarPedreiro, limitar } from './animCore.js';
import { CHAO, TIJOLO, TRINCA, criarPalcoAnim, pilhaTijolos, riscoTrinca } from './animPalco.js';

/**
 * Laje cortada no meio do vão, com os trilhos vistos de ponta. Cada trilho desce e muda de cor conforme
 * o peso que ele pega: dá para ver se o ferro cruzado está dividindo ou não.
 */

const PASSO = 62;
const X0 = 320 - PASSO * CENTRO;
const TOPO = 138;
const CAPA = 15;
const ZERO = { ench: 20, carga: 0, cruz: 0, homem: 0 };
for (let i = 0; i < N_TRILHOS; i++) { ZERO[`d${i}`] = 0; ZERO[`u${i}`] = 0; }

export function criarAnimTravamento(palco, { mini = false } = {}) {
  return adaptar(criarPalcoAnim(palco, { zero: ZERO, mini, janelaMini: '30 62 580 220', montar: cena => montar(cena, mini) }));
}

function montar(cena, mini) {
  criarEl('path', { d: `M0 ${CHAO}H640`, stroke: 'var(--svg-concrete-stroke)', 'stroke-width': 3 }, cena);
  const moverHomem = mini ? null : criarPedreiro(cena, CHAO);
  const isopor = criarEl('path', { fill: 'var(--svg-bg)', stroke: 'var(--svg-dim)', 'stroke-width': 1, 'stroke-dasharray': '3 3' }, cena);
  const capas = Array.from({ length: N_TRILHOS * 2 }, () => criarEl('path', { 'stroke-width': 1 }, cena));
  const trilhos = Array.from({ length: N_TRILHOS }, () => criarEl('path', { stroke: 'var(--svg-concrete-stroke)', 'stroke-width': 1.2, 'stroke-linejoin': 'round' }, cena));
  const barras = criarEl('path', { fill: 'var(--sim-aco)' }, cena);
  const malha = criarEl('path', { fill: 'none', stroke: 'var(--svg-steel-neg)', 'stroke-width': 2.6, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, cena);
  const travessa = criarEl('path', { fill: 'none', stroke: 'var(--svg-steel-pos)', 'stroke-width': 5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, cena);
  const fissuras = criarEl('path', { ...TRINCA, 'stroke-width': 2.4 }, cena);
  const peso = criarEl('path', TIJOLO, cena);
  const agua = criarEl('g', {}, cena);
  const pct = mini ? [] : Array.from({ length: N_TRILHOS }, () => criarEl('text', { 'text-anchor': 'middle', 'font-size': 15, 'font-weight': 800, fill: 'var(--text-primary)' }, cena));
  const escombros = criarEscombros(cena, CHAO);

  return (a, info, queda, tempo) => {
    const alt = CAPA + a.ench; // capa + enchimento
    const chaoTrilho = CHAO - TOPO - alt - 10;
    const desce = i => a[`d${i}`] + (info.caem[i] ? (chaoTrilho - a[`d${i}`]) * queda : 0);
    const x = i => X0 + i * PASSO;
    // Altura em qualquer ponto: acompanha os trilhos vizinhos, com curva suave
    const yEm = px => {
      const u = limitar((px - X0) / PASSO, 0, N_TRILHOS - 1);
      const i = Math.min(N_TRILHOS - 2, Math.floor(u));
      const f = u - i;
      const s = f * f * (3 - 2 * f);
      return desce(i) * (1 - s) + desce(i + 1) * s;
    };

    let dI = '';
    for (let i = 0; i < N_TRILHOS - 1; i++) {
      const [e, d] = [x(i) + 9, x(i + 1) - 9];
      const [ye, yd] = [desce(i), desce(i + 1)];
      if (queda > 0 && info.caem[i] !== info.caem[i + 1]) {
        if (queda < 0.3) dI += `M${e} ${TOPO + CAPA + ye}L${d} ${TOPO + CAPA + yd}L${d} ${TOPO + alt + yd}L${e} ${TOPO + alt + ye}Z`;
        continue;
      }
      dI += `M${e} ${TOPO + CAPA + ye}L${d} ${TOPO + CAPA + yd}L${d} ${TOPO + alt + yd}L${e} ${TOPO + alt + ye}Z`;
    }
    isopor.setAttribute('d', dI);

    // Capa: cada trilho leva meia capa de cada lado
    for (let i = 0; i < N_TRILHOS; i++) {
      const cor = corEsforco(a[`u${i}`] * 0.9);
      [-1, 1].forEach((s, k) => {
        const viz = i + s;
        const x1 = x(i);
        const x2 = x(i) + (s * PASSO) / 2;
        const y1 = desce(i);
        const solto = queda > 0 && viz >= 0 && viz < N_TRILHOS && info.caem[i] !== info.caem[viz];
        const y2 = solto ? y1 + (info.caem[i] ? -6 : 10 * queda) : yEm(x2);
        capas[2 * i + k].setAttribute('d', `M${x1} ${(TOPO + y1).toFixed(1)}L${x2} ${(TOPO + y2).toFixed(1)}L${x2} ${(TOPO + CAPA + y2).toFixed(1)}L${x1} ${(TOPO + CAPA + y1).toFixed(1)}Z`);
        capas[2 * i + k].setAttribute('fill', cor);
        capas[2 * i + k].setAttribute('stroke', cor);
      });
      const y = TOPO + desce(i);
      trilhos[i].setAttribute('d', `M${x(i) - 5} ${y + CAPA}H${x(i) + 5}V${y + alt}H${x(i) + 13}V${y + alt + 9}H${x(i) - 13}V${y + alt}H${x(i) - 5}Z`);
      trilhos[i].setAttribute('fill', corEsforco(a[`u${i}`]));
    }

    // Ferros dentro do trilho (os que vencem o vão)
    const bola = (cx, cy, r) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
    let dB = '';
    for (let i = 0; i < N_TRILHOS; i++) {
      const y = TOPO + desce(i) + alt + 5;
      dB += bola(x(i) - 8, y, 2) + bola(x(i) + 8, y, 2) + bola(x(i), TOPO + desce(i) + CAPA - 4, 1.8);
      if (info.extraMm) dB += bola(x(i), y - 1, 1.4 + info.extraMm * 0.17);
    }
    barras.setAttribute('d', dB);

    // Ferro de fora a fora: fino na capa (malha), grosso embaixo (travessa)
    const aoLongo = (desvio, quebra) => {
      let d = '';
      let antes = null;
      for (let px = X0 - 24; px <= X0 + PASSO * (N_TRILHOS - 1) + 24; px += 7.75) {
        const i = Math.round(limitar((px - X0) / PASSO, 0, N_TRILHOS - 1));
        const parte = quebra && queda > 0.05 && antes !== null && info.caem[i] !== info.caem[antes];
        d += `${antes === null || parte ? 'M' : 'L'}${px.toFixed(1)} ${(TOPO + desvio + yEm(px)).toFixed(1)}`;
        antes = i;
      }
      return d;
    };
    malha.setAttribute('d', info.malha ? aoLongo(CAPA / 2, true) : '');
    travessa.setAttribute('d', info.travessas ? aoLongo(alt - 5, false) : '');

    // A capa trinca dos dois lados do trilho carregado quando não há ferro cruzando
    let dF = '';
    if (info.reparte && !info.malha && info.ruptura > 0.45 && a.carga > 0.01 && queda === 0) {
      const f = limitar((info.ruptura - 0.45) / 0.4, 0, 1);
      for (const s of [-1, 1]) {
        const px = x(CENTRO) + s * (PASSO / 2);
        const y = TOPO + yEm(px);
        dF += riscoTrinca([px, y + CAPA], [px + s * 2, y + CAPA - (CAPA + 1) * f], 2);
      }
    }
    fissuras.setAttribute('d', dF);

    // O peso
    const yC = desce(CENTRO);
    agua.innerHTML = '';
    if (info.peso === 'ponto') {
      const l = 24 + 26 * limitar(a.carga, 0, 1);
      const h = 18 + 30 * limitar(a.carga, 0, 1);
      const y = TOPO + yC;
      agua.innerHTML = a.carga > 0.01 ? `<path d="M${x(CENTRO) - l} ${y - h}L${x(CENTRO) - l * 0.82} ${y - 1}H${x(CENTRO) + l * 0.82}L${x(CENTRO) + l} ${y - h}Z" fill="#2563eb" stroke="#1e3a8a" stroke-width="2"/><rect x="${x(CENTRO) - l - 3}" y="${y - h - 6}" width="${2 * l + 6}" height="7" rx="3" fill="#1d4ed8" stroke="#1e3a8a" stroke-width="1.5"/>` : '';
      peso.setAttribute('d', '');
    } else if (info.peso === 'parede') {
      peso.setAttribute('d', a.carga > 0.01 ? pilhaTijolos({ n: 2, altura: 10 + 66 * limitar(a.carga, 0, 1), ponto: (t, h) => [x(CENTRO) - 20 + 40 * t, TOPO + yC - h] }) : '');
    } else {
      peso.setAttribute('d', a.carga > 0.01 ? pilhaTijolos({ n: 27, altura: 5 + 34 * limitar(a.carga, 0, 1), ponto: (t, h) => { const px = X0 - PASSO / 2 + t * PASSO * N_TRILHOS; return [px, TOPO + yEm(px) - h]; } }) : '');
    }

    pct.forEach((t, i) => {
      t.setAttribute('x', x(i));
      t.setAttribute('y', TOPO + alt + 30 + a[`d${i}`]);
      t.setAttribute('opacity', queda > 0 ? 0 : 1);
      t.textContent = info.pct[i];
    });
    escombros(limitar((tempo - 0.4) / 1.1, 0, 1), [x(CENTRO), TOPO + alt]);
    moverHomem?.(x(CENTRO) - 4 + (20 - x(CENTRO)) * a.homem);
  };
}

function adaptar(anim) {
  return {
    reiniciar: anim.reiniciar,
    atualizar(sit, lim) {
      const p = lim.params;
      const reparte = p.peso !== 'espalhado';
      const pior = Math.max(...sit.usos);
      const alvo = { ench: lim.perfil.hEnchCm * 2.1, carga: sit.carga / { parede: 12, ponto: 20, espalhado: 10 }[p.peso] };
      sit.usos.forEach((u, i) => {
        alvo[`u${i}`] = Math.min(3, u);
        alvo[`d${i}`] = limitar(u * 13, 0, 34);
      });
      anim.atualizar({
        estado: sit.estado,
        formas: ['ench'],
        alvo,
        info: {
          modo: p.peso, peso: p.peso, reparte, malha: p.malha || p.travessas > 0, travessas: p.travessas, extraMm: p.extraMm, ruptura: sit.ruptura,
          caem: sit.usos.map(u => u > 1.5 && u > pior * 0.86),
          pct: sit.usos.map((u, i) => (reparte && sit.carga > 0 ? `${Math.max(0, Math.round(sit.parte[i] * 100))}%` : ''))
        },
        topo: { parede: `Parede: ${Math.round(sit.carga * 100)} kg por metro`, ponto: `${Math.round(sit.carga * 100)} kg num ponto só`, espalhado: `${Math.round(sit.carga * 100)} kg por m², espalhado` }[p.peso],
        base: reparte ? 'Quanto do peso vai para cada trilho' : 'Todos os trilhos levam o mesmo peso',
        descricao: 'Laje com ferro cruzando os trilhos'
      });
    }
  };
}
