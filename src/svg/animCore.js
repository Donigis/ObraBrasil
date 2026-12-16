/**
 * Peças comuns das animações do Simulador Visual (SVG puro, 100% offline).
 */

const NS = 'http://www.w3.org/2000/svg';

export function criarEl(tag, attrs = {}, pai = null) {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (pai) pai.appendChild(node);
  return node;
}

export const limitar = (v, min, max) => Math.max(min, Math.min(max, v));
export const pt = ([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`;

// Cor do esforço: verde (folgado) -> amarelo (100% do permitido) -> vermelho (rompendo)
const PARADAS = [
  [0.0, [74, 190, 120]],
  [0.65, [40, 165, 90]],
  [0.88, [160, 190, 45]],
  [1.0, [234, 179, 8]],
  [1.2, [238, 110, 30]],
  [1.6, [220, 38, 38]],
  [2.4, [136, 19, 19]]
];

export function corEsforco(r) {
  const v = limitar(r, 0, 2.4);
  for (let i = 1; i < PARADAS.length; i++) {
    const [b, corB] = PARADAS[i];
    if (v <= b) {
      const [a, corA] = PARADAS[i - 1];
      const t = (v - a) / (b - a);
      return `rgb(${corA.map((c, k) => Math.round(c + (corB[k] - c) * t)).join(',')})`;
    }
  }
  return 'rgb(136,19,19)';
}

export function movimentoReduzido() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

/**
 * Laço de animação que dorme quando nada se mexe e morre sozinho quando a tela troca.
 * quadro(dt) devolve true enquanto ainda houver movimento.
 */
export function criarLaco(svg, quadro) {
  let raf = null;
  let ultimo = 0;
  const passo = agora => {
    raf = null;
    if (!svg.isConnected) return;
    const dt = Math.min(0.3, Math.max(0, agora - ultimo) / 1000); // celular lento: menos quadros, mesma velocidade
    ultimo = agora;
    if (quadro(dt)) raf = requestAnimationFrame(passo);
  };
  return {
    acordar() {
      if (raf !== null) return;
      ultimo = performance.now();
      raf = requestAnimationFrame(passo);
    }
  };
}

/** Aproxima cada valor de "atual" do "alvo". Devolve true se algo ainda se move. */
export function aproximar(atual, alvo, dt, velocidade = 7) {
  let movendo = false;
  const f = 1 - Math.exp(-dt * velocidade);
  for (const k of Object.keys(alvo)) {
    const dif = alvo[k] - atual[k];
    if (Math.abs(dif) < 0.002 * Math.max(1, Math.abs(alvo[k]))) {
      atual[k] = alvo[k];
    } else {
      atual[k] += dif * f;
      movendo = true;
    }
  }
  return movendo;
}

/** Malha de células coloridas que forma o concreto (mapa de calor do esforço). */
export function criarMalha(pai, colunas, linhas) {
  const celulas = [];
  for (let i = 0; i < colunas; i++) {
    for (let j = 0; j < linhas; j++) {
      celulas.push({ i, j, node: criarEl('path', { 'stroke-width': 0.8, 'stroke-linejoin': 'round' }, pai) });
    }
  }
  return {
    /** ponto(xi, eta, peca) -> [x, y]; pecaDe(xiCentro) -> peça; cor(xi, eta) -> css */
    desenhar({ ponto, pecaDe, cor }) {
      for (const { i, j, node } of celulas) {
        const a = i / colunas;
        const b = (i + 1) / colunas;
        const c = j / linhas;
        const d = (j + 1) / linhas;
        const peca = pecaDe((a + b) / 2);
        const tinta = cor((a + b) / 2, (c + d) / 2);
        node.setAttribute('d', `M${pt(ponto(a, c, peca))}L${pt(ponto(b, c, peca))}L${pt(ponto(b, d, peca))}L${pt(ponto(a, d, peca))}Z`);
        node.setAttribute('fill', tinta);
        node.setAttribute('stroke', tinta);
      }
    }
  };
}

/** Linha ao longo da peça, interrompida onde ela quebrou. */
export function linhaAoLongo({ ponto, pecaDe, eta, de = 0, ate = 1, passos = 48 }) {
  let d = '';
  let anterior = null;
  for (let i = 0; i <= passos; i++) {
    const xi = de + ((ate - de) * i) / passos;
    const peca = pecaDe(Math.min(xi, 0.9999));
    d += `${peca === anterior ? 'L' : 'M'}${pt(ponto(xi, eta, peca))}`;
    anterior = peca;
  }
  return d;
}

const TREMIDO = [0, 0.35, -0.3, 0.45, -0.2, 0.1];

/** Trinca irregular: sai de (xi, etaIni) e caminha até etaFim, inclinando "inclina" em xi. */
export function trinca({ ponto, pecaDe, xi, etaIni, etaFim, inclina = 0, tremor = 0.006 }) {
  const n = TREMIDO.length - 1;
  const peca = pecaDe(xi);
  let d = '';
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    d += `${i ? 'L' : 'M'}${pt(ponto(xi + inclina * t + TREMIDO[i] * tremor, etaIni + (etaFim - etaIni) * t, peca))}`;
  }
  return d;
}

export function girar([x, y], [cx, cy], ang) {
  const s = Math.sin(ang);
  const c = Math.cos(ang);
  return [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c];
}

/** Pedreiro de capacete: fica tranquilo embaixo, e sai correndo quando a coisa fica feia. */
export function criarPedreiro(pai, chao) {
  const g = criarEl('g', { class: 'sim-pedreiro' }, pai);
  g.innerHTML = `
    <g fill="none" stroke="var(--svg-dim)" stroke-width="5" stroke-linecap="round">
      <path d="M0 -20L-7 0M0 -20L7 0M0 -42L0 -20M0 -38L-10 -26M0 -38L10 -26"/>
    </g>
    <circle cx="0" cy="-51" r="8" fill="#d9a066" stroke="var(--svg-dim)" stroke-width="1.5"/>
    <path d="M-11 -53a11 10 0 0 1 22 0z" fill="#facc15" stroke="#92400e" stroke-width="1.5"/>`;
  return x => g.setAttribute('transform', `translate(${x.toFixed(1)} ${chao})`);
}

/** Pedaços de concreto e poeira soltos no ponto da quebra. t vai de 0 a 1. */
export function criarEscombros(pai, chao) {
  const g = criarEl('g', {}, pai);
  const pedras = Array.from({ length: 12 }, (_, i) => ({
    node: criarEl('rect', { width: 5 + (i % 4) * 2.5, height: 5 + (i % 3) * 2.5, fill: 'var(--svg-concrete-stroke)', opacity: 0 }, g),
    vx: ((i * 37) % 23) - 11,
    vy: -((i * 53) % 34),
    giro: ((i * 71) % 360) - 180
  }));
  const poeira = Array.from({ length: 6 }, (_, i) => ({
    node: criarEl('circle', { fill: 'var(--svg-dim)', opacity: 0 }, g),
    dx: (i - 2.5) * 34
  }));
  return (t, [x, y]) => {
    for (const { node, vx, vy, giro } of pedras) {
      const px = x + vx * 9 * t;
      const py = Math.min(chao - 8, y + vy * 2.2 * t + 420 * t * t);
      node.setAttribute('opacity', t > 0 ? 0.75 : 0);
      node.setAttribute('transform', `translate(${px.toFixed(1)} ${py.toFixed(1)}) rotate(${(giro * t).toFixed(0)})`);
    }
    const p = limitar((t - 0.55) / 0.45, 0, 1);
    for (const { node, dx } of poeira) {
      node.setAttribute('cx', x + dx * (0.6 + p));
      node.setAttribute('cy', chao - 6 - 10 * p);
      node.setAttribute('r', 6 + 26 * p);
      node.setAttribute('opacity', p > 0 ? 0.28 * (1 - p) + 0.04 : 0);
    }
  };
}

/** Queda com um pequeno quique no chão: 0 -> 1. */
export function quedaLivre(t) {
  if (t >= 1) return 1;
  if (t < 0.72) return (t / 0.72) ** 2;
  return 1 - 0.07 * Math.sin(((t - 0.72) / 0.28) * Math.PI);
}
