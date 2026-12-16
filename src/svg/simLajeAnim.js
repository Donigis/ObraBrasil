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
 * Laje animada. Na concretagem ela faz barriga ENTRE as linhas de escora e as escoras entortam
 * com o peso; depois de pronta ela trabalha de parede a parede.
 */

const W = 640;
const H = 340;
const CHAO = 300;
const TOPO = 112;
const MAX_LINHAS = 8;

const ZERO = { vao: 420, alt: 34, desce: 0, uso: 0, escora: 0, fis: 0, carga: 0, homem: 0 };

export function criarAnimLaje(palco) {
  const svg = criarEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', class: 'sim-svg' }, palco);
  const cena = criarEl('g', {}, svg);
  const gParedes = criarEl('g', { fill: 'var(--svg-concrete)', stroke: 'var(--svg-concrete-stroke)', 'stroke-width': 2 }, cena);
  criarEl('path', { d: `M0 ${CHAO}H${W}`, stroke: 'var(--svg-concrete-stroke)', 'stroke-width': 3 }, cena);
  const moverHomem = criarPedreiro(cena, CHAO);
  const gEscoras = criarEl('g', {}, cena);
  const escoras = Array.from({ length: MAX_LINHAS }, () => ({
    poste: criarEl('path', { fill: 'none', 'stroke-width': 9, 'stroke-linecap': 'butt' }, gEscoras),
    guia: criarEl('rect', { width: 26, height: 9, fill: '#b45309', stroke: '#78350f', 'stroke-width': 1.2 }, gEscoras),
    op: 0
  }));
  const malha = criarMalha(criarEl('g', {}, cena), 42, 3);
  const ferro = criarEl('path', { fill: 'none', stroke: 'var(--sim-aco)', 'stroke-width': 2.2, 'stroke-linejoin': 'round' }, cena);
  const fissuras = criarEl('path', { fill: 'none', stroke: '#1c1917', 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, cena);
  const peso = criarEl('path', { stroke: '#7c2d12', 'stroke-width': 1.4, 'stroke-linejoin': 'round' }, cena);
  const setas = criarEl('path', { fill: 'none', stroke: 'var(--svg-dim)', 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', class: 'sim-setas' }, cena);
  const escombros = criarEscombros(cena, CHAO);
  const txt = { 'text-anchor': 'middle', fill: 'var(--text-primary)', 'font-weight': 800, x: W / 2 };
  const rotulo = criarEl('text', { ...txt, y: 26, 'font-size': 20 }, svg);
  const rotuloVao = criarEl('text', { ...txt, y: CHAO + 28, 'font-size': 17, fill: 'var(--svg-dim)' }, svg);

  const atual = { ...ZERO };
  let alvo = { ...ZERO };
  let info = null;
  let quebrou = false;
  let tempoQueda = 0;
  let primeira = true;

  function desenhar(dt) {
    const { vao, alt, desce } = atual;
    const x0 = (W - vao) / 2;
    const base = TOPO + alt;
    const molhada = info.fase === 'concretagem';
    const nl = molhada ? info.linhas : 0;
    const tramos = nl + 1;
    const queda = quedaLivre(limitar((tempoQueda - 0.4) / 0.95, 0, 1));
    const altQueda = CHAO - base;

    gParedes.innerHTML = `<rect x="${x0 - 26}" y="${base}" width="36" height="${CHAO - base}"/><rect x="${x0 + vao - 10}" y="${base}" width="36" height="${CHAO - base}"/>`;

    // Laje sem escora quebra no meio; com escoras, cai em pedaços entre elas
    const parada = { c: [0, 0], ang: 0, dy: 0 };
    let pecaDe = () => parada;
    if (queda > 0) {
      if (nl === 0) {
        const ang = Math.asin(limitar(altQueda / (vao / 2), 0, 0.94)) * queda;
        const esq = { c: [x0, base], ang, dy: 0 };
        const dir = { c: [x0 + vao, base], ang: -ang, dy: 0 };
        pecaDe = xi => (xi < 0.5 ? esq : dir);
      } else {
        const n = 2 * tramos;
        const pecas = Array.from({ length: n }, (_, i) => ({
          c: [x0 + ((i + 0.5) / n) * vao, TOPO + alt / 2],
          ang: (i % 2 ? -1 : 1) * 0.13 * queda,
          dy: (altQueda - 10 + (i % 3) * 4) * queda
        }));
        pecaDe = xi => pecas[Math.min(n - 1, Math.floor(xi * n))];
      }
    }

    // Barriga: de parede a parede (pronta) ou em cada tramo (concretagem)
    const local = xi => (xi * tramos) % 1;
    const curva = xi => {
      if (tramos === 1) return 3.2 * (xi - 2 * xi ** 3 + xi ** 4);
      const t = local(Math.min(xi, 0.99999));
      return 16 * t * t * (1 - t) ** 2;
    };
    const ponto = (xi, eta, peca) => {
      const p = [x0 + xi * vao, TOPO + eta * alt + curva(xi) * desce];
      if (!peca.ang && !peca.dy) return p;
      const [gx, gy] = girar(p, peca.c, peca.ang);
      return [gx, gy + peca.dy];
    };

    malha.desenhar({
      ponto,
      pecaDe,
      cor: (xi, eta) => {
        const t = local(Math.min(xi, 0.99999));
        const m = 0.3 + 0.7 * 4 * t * (1 - t);
        return corEsforco(atual.uso * m * (0.6 + 0.4 * Math.abs(2 * eta - 1)));
      }
    });

    // Treliça da vigota em zigue-zague, ou malha de ferro da laje maciça
    if (info.tipo === 'trelicada') {
      const n = 26;
      let d = '';
      let anterior = null;
      for (let i = 0; i <= n; i++) {
        const xi = 0.01 + (0.98 * i) / n;
        const peca = pecaDe(Math.min(xi, 0.9999));
        d += `${peca === anterior ? 'L' : 'M'}${pt(ponto(xi, i % 2 ? 0.3 : 0.84, peca))}`;
        anterior = peca;
      }
      ferro.setAttribute('d', d + linhaAoLongo({ ponto, pecaDe, eta: 0.84, de: 0.01, ate: 0.99 }) + linhaAoLongo({ ponto, pecaDe, eta: 0.3, de: 0.01, ate: 0.99 }));
    } else {
      let d = linhaAoLongo({ ponto, pecaDe, eta: 0.82, de: 0.01, ate: 0.99 });
      for (let i = 0; i <= 24; i++) {
        const xi = 0.02 + (0.96 * i) / 24;
        const [x, y] = ponto(xi, 0.7, pecaDe(xi));
        d += `M${(x - 1.5).toFixed(1)} ${y.toFixed(1)}h3`;
      }
      ferro.setAttribute('d', d);
    }

    // Escoras
    escoras.forEach((e, i) => {
      const existe = i < nl;
      e.op += ((existe ? 1 : 0) - e.op) * Math.min(1, dt * 12);
      if (Math.abs(e.op - (existe ? 1 : 0)) < 0.02) e.op = existe ? 1 : 0;
      e.poste.setAttribute('opacity', e.op);
      e.guia.setAttribute('opacity', e.op);
      if (!existe) return;
      const x = x0 + ((i + 1) / tramos) * vao;
      const lado = i % 2 ? 1 : -1;
      const topo = base + 9;
      const entorta = lado * (16 * limitar(atual.escora - 1, 0, 1.6) + 55 * queda);
      const tomba = lado * 40 * queda;
      const topoY = topo + (CHAO - topo - 26) * queda;
      e.poste.setAttribute('d', `M${x.toFixed(1)} ${CHAO}Q${(x + entorta).toFixed(1)} ${((CHAO + topoY) / 2).toFixed(1)} ${(x + tomba).toFixed(1)} ${topoY.toFixed(1)}`);
      e.poste.setAttribute('stroke', corEsforco(atual.escora));
      e.guia.setAttribute('transform', `translate(${(x - 13 + tomba).toFixed(1)} ${(topoY - 9).toFixed(1)}) rotate(${(lado * 25 * queda).toFixed(0)})`);
    });

    let dFis = '';
    if (atual.fis > 0.02) {
      for (let t = 0; t < tramos; t++) {
        [0.5, 0.36, 0.64].forEach((pos, i) => {
          const forca = limitar(atual.fis * 1.2 - i * 0.25, 0, 1);
          if (forca > 0) dFis += trinca({ ponto, pecaDe, xi: (t + pos - 0.002) / tramos, etaIni: 1, etaFim: 1 - 0.9 * forca, tremor: 0.005 });
        });
      }
    }
    fissuras.setAttribute('d', dFis);
    fissuras.setAttribute('stroke-width', 1 + 2.2 * atual.fis);

    // Em cima: concreto mole (cinza) ou a carga de uso (tijolos)
    let dPeso = '';
    let dSet = '';
    if (atual.carga > 0.01) {
      const n = molhada ? 21 : 15;
      const altura = molhada ? 9 : 5 + 34 * Math.min(1, atual.carga);
      const fiadas = molhada ? 1 : Math.max(1, Math.round(altura / 10));
      const vazio = molhada ? 0 : 0.06;
      for (let i = 0; i < n; i++) {
        const a = (i + vazio) / n;
        const b = (i + 1 - vazio) / n;
        const peca = pecaDe((a + b) / 2);
        for (let k = 0; k < fiadas; k++) {
          const y1 = -(k * altura) / fiadas / alt;
          const y2 = -((k + (molhada ? 0.8 + 0.2 * (i % 2) : 0.88)) * altura) / fiadas / alt;
          dPeso += `M${pt(ponto(a, y1, peca))}L${pt(ponto(b, y1, peca))}L${pt(ponto(b, y2, peca))}L${pt(ponto(a, y2, peca))}Z`;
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
    peso.setAttribute('d', dPeso);
    peso.setAttribute('fill', molhada ? '#94a3b8' : '#c2612c');
    peso.setAttribute('stroke', molhada ? '#64748b' : '#7c2d12');
    setas.setAttribute('d', dSet);

    escombros(limitar((tempoQueda - 0.35) / 1.1, 0, 1), [x0 + vao / 2, base]);
    moverHomem(x0 + vao * 0.5 / tramos + (16 - x0 - (vao * 0.5) / tramos) * atual.homem);
    const tremor = tempoQueda > 1.05 && tempoQueda < 1.45 ? (1.45 - tempoQueda) * 14 : 0;
    cena.setAttribute('transform', tremor ? `translate(${(Math.sin(tempoQueda * 90) * tremor).toFixed(1)} ${(Math.cos(tempoQueda * 70) * tremor * 0.6).toFixed(1)})` : '');

    return escoras.some((e, i) => e.op !== (i < nl ? 1 : 0));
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
    const sumindo = desenhar(dt);
    return movendo || caindo || sumindo;
  });

  return {
    /** quadro: { fase, tipo, linhas, vao, alturaCm, estado, uso, usoEscora, usoFlecha, ruptura, carga, titulo } */
    atualizar(q) {
      info = { fase: q.fase, tipo: q.tipo, linhas: Math.min(MAX_LINHAS, q.linhas) };
      quebrou = q.estado === 'colapso';
      alvo = {
        vao: 320 + (limitar(q.vao, 1.5, 9) - 1.5) * 28,
        alt: limitar(q.alturaCm * 2.1, 24, 58),
        desce: Math.min(60, (q.linhas > 0 ? 4 : 9) * Math.min(1, q.usoFlecha) + 20 * limitar(q.usoFlecha - 1, 0, 1.4) + (quebrou ? 16 : 0)),
        uso: q.uso,
        escora: q.usoEscora,
        fis: limitar((q.ruptura - 0.6) / 0.4, 0, 1),
        carga: q.carga,
        homem: q.estado === 'risco' || quebrou ? 1 : 0
      };
      rotulo.textContent = q.titulo;
      rotuloVao.textContent = `Vão de ${q.vao.toFixed(2).replace('.', ',')} m`;
      svg.setAttribute('aria-label', `Laje com vão de ${q.vao} m: situação ${q.estado}`);

      if (primeira) {
        primeira = false;
        Object.assign(atual, { vao: alvo.vao, alt: alvo.alt });
      }
      if (movimentoReduzido()) {
        Object.assign(atual, alvo);
        tempoQueda = quebrou ? 1.6 : 0;
        desenhar(1);
      } else {
        laco.acordar();
      }
    },
    reiniciar() {
      tempoQueda = 0;
    }
  };
}
