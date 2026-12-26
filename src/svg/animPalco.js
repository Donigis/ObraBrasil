import { aproximar, criarEl, criarLaco, limitar, movimentoReduzido, quedaLivre } from './animCore.js';

/**
 * Base das animações de coluna, telhado, sapata, muro e ferro cruzado: cuida do laço, da queda,
 * do tremor e dos rótulos. Cada desenho só diz como pintar um quadro.
 *
 * montar(cena) devolve desenhar(atual, info, queda, tempoQueda).
 */
export const CHAO = 300;
const FIM = 1.6;

export function criarPalcoAnim(palco, { zero, montar, mini = false, janela = '0 0 640 340', janelaMini = '40 30 560 280' }) {
  const svg = criarEl('svg', { viewBox: mini ? janelaMini : janela, role: 'img', class: 'sim-svg' }, palco);
  const cena = criarEl('g', {}, svg);
  const desenhar = montar(cena, svg);
  const txt = { 'text-anchor': 'middle', 'font-weight': 800, x: 320 };
  const rotulo = mini ? null : criarEl('text', { ...txt, y: 26, 'font-size': 20, fill: 'var(--text-primary)' }, svg);
  const rodape = mini ? null : criarEl('text', { ...txt, y: CHAO + 28, 'font-size': 17, fill: 'var(--svg-dim)' }, svg);

  const atual = { ...zero };
  let alvo = { ...zero };
  let info = null;
  let quebrou = false;
  let tempo = 0;
  let primeira = true;

  const pintar = () => {
    desenhar(atual, info, quedaLivre(limitar((tempo - 0.45) / 0.95, 0, 1)), tempo);
    const t = tempo > 1.1 && tempo < 1.5 ? (1.5 - tempo) * 14 : 0;
    cena.setAttribute('transform', t ? `translate(${(Math.sin(tempo * 90) * t).toFixed(1)} ${(Math.cos(tempo * 70) * t * 0.6).toFixed(1)})` : '');
  };

  const laco = criarLaco(svg, dt => {
    const movendo = aproximar(atual, alvo, dt, quebrou ? 11 : 7);
    let caindo = false;
    if (quebrou && tempo < FIM) {
      tempo = Math.min(FIM, tempo + dt);
      caindo = true;
    } else if (!quebrou) {
      tempo = 0;
    }
    pintar();
    return movendo || caindo;
  });

  return {
    /** q: { alvo, info, estado, topo, base, descricao, formas: chaves que não devem "crescer" na primeira vez } */
    atualizar(q) {
      alvo = { ...zero, ...q.alvo };
      // Se o jeito de quebrar mudou com a peça já no chão, recomeça a queda
      if (info && info.modo !== q.info.modo) tempo = 0;
      info = q.info;
      quebrou = q.estado === 'colapso';
      alvo.homem = q.estado === 'risco' || quebrou ? 1 : 0;
      if (rotulo) {
        rotulo.textContent = q.topo;
        rodape.textContent = q.base;
      }
      svg.setAttribute('aria-label', `${q.descricao}: situação ${q.estado}`);
      if (primeira) {
        primeira = false;
        for (const k of q.formas || []) atual[k] = alvo[k];
      }
      if (movimentoReduzido()) {
        Object.assign(atual, alvo);
        tempo = quebrou ? FIM : 0;
        pintar();
      } else {
        laco.acordar();
      }
    },
    reiniciar() {
      tempo = 0;
    }
  };
}

/** Pilha de tijolos sobre uma linha: ponto(a, altura) devolve a posição na tela. */
export function pilhaTijolos({ n, altura, ponto }) {
  if (altura < 2) return '';
  const fiadas = Math.max(1, Math.round(altura / 10));
  let d = '';
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < fiadas; k++) {
      const a = (i + 0.06) / n;
      const b = (i + 0.94) / n;
      const y1 = (k * altura) / fiadas;
      const y2 = ((k + 0.88) * altura) / fiadas;
      const q = [ponto(a, y1), ponto(b, y1), ponto(b, y2), ponto(a, y2)].map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`);
      d += `M${q.join('L')}Z`;
    }
  }
  return d;
}

/** Linha quebrada e tremida entre dois pontos, para desenhar trinca. */
export function riscoTrinca([x1, y1], [x2, y2], tremor = 3) {
  const T = [0, 0.8, -0.7, 1, -0.5, 0.2, 0];
  const n = T.length - 1;
  const c = Math.hypot(x2 - x1, y2 - y1) || 1;
  const nx = -(y2 - y1) / c;
  const ny = (x2 - x1) / c;
  return T.map((v, i) => {
    const t = i / n;
    return `${i ? 'L' : 'M'}${(x1 + (x2 - x1) * t + nx * v * tremor).toFixed(1)} ${(y1 + (y2 - y1) * t + ny * v * tremor).toFixed(1)}`;
  }).join('');
}

export const TIJOLO = { fill: '#c2612c', stroke: '#7c2d12', 'stroke-width': 1.4, 'stroke-linejoin': 'round' };
export const TRINCA = { fill: 'none', stroke: '#1c1917', 'stroke-linejoin': 'round', 'stroke-linecap': 'round' };
export const CONCRETO = { fill: 'var(--svg-concrete)', stroke: 'var(--svg-concrete-stroke)', 'stroke-width': 2 };
export const SETA = { fill: 'none', stroke: 'var(--svg-dim)', 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
