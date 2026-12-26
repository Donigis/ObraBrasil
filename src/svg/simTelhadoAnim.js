import { corEsforco, criarEl, criarEscombros, criarPedreiro, girar, limitar, pt } from './animCore.js';
import { CHAO, CONCRETO, SETA, TRINCA, criarPalcoAnim, riscoTrinca } from './animPalco.js';

/**
 * Telhado animado, visto de frente (corte): cada peça tem a cor do seu esforço e cai do seu jeito.
 * Caibro e terça fazem barriga; sem a linha, as pernas abrem e empurram as paredes; no temporal a telha voa.
 */

const XC = 320;
const PAREDE = 178; // topo da parede
const BEIRAL = 26;
const NT = 12; // telhas por água
const ZERO = { meia: 190, sobe: 57, ripa: 0, caibro: 0, terca: 0, tesoura: 0, parede: 0, bTerca: 0, bCaibro: 0, abre: 0, homem: 0, extra: 0 };

export function criarAnimTelhado(palco) {
  return adaptar(criarPalcoAnim(palco, { zero: ZERO, montar }));
}

function montar(cena) {
  const gVento = criarEl('path', { ...SETA, stroke: '#60a5fa', 'stroke-width': 4, class: 'sim-vento' }, cena);
  const oitao = criarEl('path', CONCRETO, cena);
  const paredes = [criarEl('path', { 'stroke-width': 2 }, cena), criarEl('path', { 'stroke-width': 2 }, cena)];
  criarEl('path', { d: `M0 ${CHAO}H640`, stroke: 'var(--svg-concrete-stroke)', 'stroke-width': 3 }, cena);
  const moverHomem = criarPedreiro(cena, CHAO);
  const miolo = criarEl('path', { fill: 'none', 'stroke-width': 6, 'stroke-linecap': 'round' }, cena);
  const linha = criarEl('path', { fill: 'none', 'stroke-width': 9, 'stroke-linecap': 'butt' }, cena);
  const pernas = criarEl('path', { fill: 'none', 'stroke-width': 10, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, cena);
  const gTercas = criarEl('g', { stroke: '#451a03', 'stroke-width': 1.2 }, cena);
  const caibros = criarEl('path', { fill: 'none', 'stroke-width': 6, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, cena);
  const ripas = criarEl('path', { 'stroke-width': 0.8, stroke: '#451a03' }, cena);
  const telhas = Array.from({ length: 2 * NT }, () => criarEl('path', { 'stroke-width': 1.2, 'stroke-linejoin': 'round' }, cena));
  const fissuras = criarEl('path', { ...TRINCA, 'stroke-width': 2.4 }, cena);
  const setas = criarEl('path', { ...SETA, stroke: 'var(--svg-steel-pos)', 'stroke-width': 4 }, cena);
  const escombros = criarEscombros(cena, CHAO);

  return (a, info, queda, tempo) => {
    const cume = PAREDE - a.sobe - 8;
    const modo = info.modo;
    const caiTudo = modo === 'parede' || modo === 'tesoura';
    const desceCume = caiTudo ? (a.sobe + 46) * queda : 0;
    const abre = a.abre + (modo === 'parede' ? 44 : modo === 'tesoura' ? 14 : 0) * queda;

    // Posição ao longo da água: t = 0 no beiral, 1 na cumeeira; s = -1 esquerda, +1 direita
    const total = a.meia + BEIRAL;
    const tPar = BEIRAL / total; // onde está a parede
    const reta = (s, t) => {
      const x = XC + s * (total * (1 - t)) + s * abre * (1 - t);
      const y = cume + ((1 - t) * total * a.sobe) / a.meia + desceCume * t + (modo === 'parede' ? 10 * queda * (1 - t) : 0);
      return [x, y];
    };
    const n = info.nBaias;
    const tNo = i => tPar + ((1 - tPar) * i) / n;
    const ruim = Math.max(1, Math.round(n / 2)); // peça que quebra (lado direito)
    const baiaRuim = Math.min(n - 1, ruim);

    const desceTerca = (s, i) => {
      if (i === 0 || i === n) return i === n ? a.bTerca * 0.6 : 0;
      const cai = modo === 'terca' && s > 0 && i === Math.min(ruim, n - 1) ? 92 * queda : 0;
      return a.bTerca + cai;
    };
    const desce = (s, t, peca) => {
      if (t <= tPar) return 0;
      const u = ((t - tPar) / (1 - tPar)) * n;
      const i = Math.min(n - 1, Math.floor(u));
      const f = u - i;
      let d = desceTerca(s, i) * (1 - f) + desceTerca(s, i + 1) * f;
      const quebra = s > 0 && i === baiaRuim;
      if (peca !== 'terca') d += a.bCaibro * 4 * f * (1 - f) + ((modo === 'caibro' || modo === 'telha') && quebra ? 74 * queda * (1 - Math.abs(2 * f - 1)) : 0);
      return d;
    };
    const normal = s => { // sobe um pouco, perpendicular à água
      const g = Math.hypot(a.sobe, a.meia);
      return [(s * a.sobe) / g, -a.meia / g];
    };
    const ponto = (s, t, fora, peca) => {
      const [x, y] = reta(s, t);
      const [nx, ny] = normal(s);
      return [x + nx * fora, y + desce(s, t, peca) + ny * fora];
    };

    // Paredes: inclinam para fora quando não há linha
    [-1, 1].forEach((s, k) => {
      const x = XC + s * a.meia;
      const ang = s * (a.abre / 130 + (modo === 'parede' ? 0.34 : modo === 'tesoura' ? 0.1 : 0) * queda);
      const c = [[x - 11, CHAO], [x - 11, PAREDE], [x + 11, PAREDE], [x + 11, CHAO]].map(p => pt(girar(p, [x + s * 11, CHAO], ang)));
      paredes[k].setAttribute('d', `M${c.join('L')}Z`);
      paredes[k].setAttribute('fill', info.apoio === 'semlinha' ? corEsforco(a.parede) : 'var(--svg-concrete)');
      paredes[k].setAttribute('stroke', 'var(--svg-concrete-stroke)');
    });
    let dF = '';
    if (info.apoio === 'semlinha' && a.parede > 0.8 && queda < 0.05) {
      for (const s of [-1, 1]) dF += riscoTrinca([XC + s * a.meia - 10, PAREDE + 46], [XC + s * a.meia + 8, PAREDE + 40], 2) + riscoTrinca([XC + s * a.meia - 10, PAREDE + 86], [XC + s * a.meia + 6, PAREDE + 82], 2);
    }

    // Apoio: tesoura, pernas soltas ou parede até em cima
    const dentro = -13;
    const pe = s => ponto(s, tPar, dentro, 'terca');
    const topo = [XC, cume + desceCume + 14];
    const corTes = corEsforco(a.tesoura);
    oitao.setAttribute('d', info.apoio === 'parede' ? `M${XC - a.meia} ${PAREDE}L${XC} ${cume + 14}L${XC + a.meia} ${PAREDE}Z` : '');
    if (info.apoio === 'parede') {
      linha.setAttribute('d', '');
      pernas.setAttribute('d', '');
      miolo.setAttribute('d', '');
    } else {
      pernas.setAttribute('d', `M${pt(pe(-1))}L${pt(topo)}L${pt(pe(1))}`);
      pernas.setAttribute('stroke', info.apoio === 'semlinha' ? '#b45309' : corTes);
      const yL = PAREDE + 2;
      if (info.apoio === 'tesoura') {
        const racha = modo === 'tesoura' ? queda : 0;
        const meio = [XC, yL + 60 * racha];
        linha.setAttribute('d', racha
          ? `M${pt(pe(-1))}L${XC - 8} ${meio[1].toFixed(1)}M${XC + 8} ${(meio[1] + 8).toFixed(1)}L${pt(pe(1))}`
          : `M${(XC - a.meia - 4).toFixed(1)} ${yL}H${(XC + a.meia + 4).toFixed(1)}`);
        linha.setAttribute('stroke', corTes);
        const mk = s => { const p1 = ponto(s, tPar, dentro, 'terca'); return [(p1[0] + topo[0]) / 2, (p1[1] + topo[1]) / 2]; };
        miolo.setAttribute('d', `M${pt(topo)}L${pt(meio)}${info.escoras ? `M${pt(meio)}L${pt(mk(-1))}M${pt(meio)}L${pt(mk(1))}` : ''}`);
        miolo.setAttribute('stroke', '#b45309');
      } else {
        linha.setAttribute('d', '');
        miolo.setAttribute('d', '');
      }
    }

    // Terças
    let hT = '';
    const corT = corEsforco(a.terca);
    for (const s of [-1, 1]) {
      for (let i = 0; i < n + 1; i++) {
        if (i === n && s > 0) continue; // a cumeeira é uma só
        const [x, y] = ponto(s, tNo(i), 0, 'terca');
        const gira = modo === 'terca' && s > 0 && i === Math.min(ruim, n - 1) ? 50 * queda : 0;
        const ang = i === n ? 0 : s * (Math.atan2(a.sobe, a.meia) * 180) / Math.PI;
        hT += `<rect x="-5" y="${-info.altTerca}" width="10" height="${info.altTerca}" rx="1" fill="${corT}" transform="translate(${x.toFixed(1)} ${(y + 4).toFixed(1)}) rotate(${(ang + gira).toFixed(1)})"/>`;
      }
    }
    gTercas.innerHTML = hT;

    // Caibros e ripas
    const acima = info.altTerca - 1;
    const passos = 6 * n;
    let dC = '';
    let dR = '';
    if (info.comCaibro) {
      for (const s of [-1, 1]) {
        for (let i = 0; i <= passos; i++) {
          const t = i / passos;
          const parte = modo === 'caibro' && queda > 0.02 && s > 0 && i === Math.round((((baiaRuim + 0.5) / n) * (1 - tPar) + tPar) * passos);
          dC += `${i === 0 || parte ? 'M' : 'L'}${pt(ponto(s, t, acima, 'caibro'))}`;
        }
        for (let i = 0; i < NT; i++) {
          const t = (i + 0.5) / NT;
          if (modo === 'ripa' && queda > 0 && s > 0 && i > 3 && i < 9) continue;
          const [x, y] = ponto(s, t, acima + 5, 'caibro');
          dR += `M${(x - 2.5).toFixed(1)} ${(y - 2).toFixed(1)}h5v4h-5z`;
        }
      }
    }
    caibros.setAttribute('d', dC);
    caibros.setAttribute('stroke', corEsforco(a.caibro));
    ripas.setAttribute('d', dR);
    ripas.setAttribute('fill', corEsforco(a.ripa));

    // Telhas, uma a uma: podem cair pelo buraco ou voar
    const altT = acima + (info.comCaibro ? 9 : 2);
    for (let k = 0; k < 2 * NT; k++) {
      const s = k < NT ? -1 : 1;
      const i = k % NT;
      const t0 = i / NT;
      const t1 = (i + 1.08) / NT;
      const p0 = ponto(s, t0, altT, 'caibro');
      const p1 = ponto(s, Math.min(1, t1), altT, 'caibro');
      const c = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2];
      const [nx, ny] = normal(s);
      const barriga = info.ondulada ? 4 : 0;
      const d0 = (p, q) => `M${pt(p)}Q${(c[0] + nx * barriga).toFixed(1)} ${(c[1] + ny * barriga).toFixed(1)} ${pt(q)}L${(q[0] + nx * 4).toFixed(1)} ${(q[1] + ny * 4).toFixed(1)}Q${(c[0] + nx * (barriga + 5)).toFixed(1)} ${(c[1] + ny * (barriga + 5)).toFixed(1)} ${(p[0] + nx * 4).toFixed(1)} ${(p[1] + ny * 4).toFixed(1)}Z`;
      telhas[k].setAttribute('d', d0(p0, p1));
      telhas[k].setAttribute('fill', info.corTelha ? info.corTelha : corEsforco(a.ripa));
      telhas[k].setAttribute('stroke', info.ondulada ? '#7c2d12' : '#334155');

      const u = (((t0 + t1) / 2 - tPar) / (1 - tPar)) * n;
      const naBaia = s > 0 && Math.floor(u) === baiaRuim;
      let tr = '';
      if (modo === 'vento' && info.estado === 'colapso' && tempo > 0.2) {
        const atraso = limitar((tempo - 0.2 - (s < 0 ? 0 : 0.18) - i * 0.03) / 1.1, 0, 1);
        tr = `translate(${(430 * atraso).toFixed(0)} ${(-150 * Math.sin(atraso * 2.2) - 40 * atraso).toFixed(0)}) rotate(${(300 * atraso * (i % 2 ? 1 : 0.6)).toFixed(0)} ${c[0].toFixed(0)} ${c[1].toFixed(0)})`;
      } else if (modo === 'vento' && info.estado === 'risco' && (i === 0 || i === NT - 1) && s < 0) {
        tr = `rotate(-22 ${p1[0].toFixed(0)} ${p1[1].toFixed(0)})`; // beirada levantando
      } else if (queda > 0 && ((modo === 'ripa' && s > 0 && i > 3 && i < 9) || ((modo === 'caibro' || modo === 'telha') && naBaia))) {
        const chao = CHAO - 8 - c[1] - (i % 3) * 5;
        tr = `translate(${((i % 3) - 1) * 12 * queda} ${(chao * queda).toFixed(0)}) rotate(${(((i * 47) % 120) - 60) * queda} ${c[0].toFixed(0)} ${c[1].toFixed(0)})`;
      } else if (queda > 0 && modo === 'terca' && s > 0 && Math.abs(u - Math.min(ruim, n - 1)) < 0.7) {
        tr = `translate(0 ${((CHAO - 12 - c[1]) * queda * 0.9).toFixed(0)}) rotate(${(((i * 47) % 90) - 45) * queda} ${c[0].toFixed(0)} ${c[1].toFixed(0)})`;
      }
      telhas[k].setAttribute('transform', tr);
    }

    // Trinca na madeira prestes a partir
    if (queda === 0 && info.ruptura > 0.7 && (modo === 'caibro' || modo === 'terca')) {
      const t = modo === 'caibro' ? tPar + ((1 - tPar) * (baiaRuim + 0.5)) / n : tNo(Math.min(ruim, n - 1));
      const p = ponto(1, t, modo === 'caibro' ? acima : 0, modo);
      dF += riscoTrinca([p[0] - 4, p[1] + 5], [p[0] + 3, p[1] - 5], 1.5);
    }
    fissuras.setAttribute('d', dF);

    // Empurrão para fora (sem linha) e vento
    let dS = '';
    if (info.apoio === 'semlinha' && queda === 0) {
      for (const s of [-1, 1]) {
        const x = XC + s * (a.meia + 20);
        dS += `M${x} ${PAREDE + 14}h${s * 30}m${-s * 8} -7l${s * 8} 7l${-s * 8} 7`;
      }
    }
    setas.setAttribute('d', dS);
    gVento.setAttribute('d', info.vento ? [70, 104, 138].map((y, i) => `M${8 + i * 8} ${y}h${64 - i * 10}q12 0 12 -9t-10 -7`).join('') : '');

    escombros(modo === 'vento' ? 0 : limitar((tempo - 0.4) / 1.1, 0, 1), caiTudo ? [XC, cume + 40] : ponto(1, tNo(ruim), 0, 'terca'));
    const perto = modo === 'parede' || modo === 'tesoura' ? XC - 40 : XC - 60;
    moverHomem(perto + (24 - perto) * a.homem);
  };
}

function adaptar(anim) {
  return {
    reiniciar: anim.reiniciar,
    atualizar(sit, lim) {
      const p = lim.params;
      const meia = 150 + (limitar(p.vao, 3, 12) - 3) * 8.5;
      const pc = sit.pecas;
      const barriga = (x, max) => (x ? max * limitar(x.usoFlecha / 2.2, 0, 1) : 0);
      const terca = Number(p.terca.split('x')[1]);
      anim.atualizar({
        estado: sit.estado,
        formas: ['meia', 'sobe'],
        alvo: {
          meia,
          sobe: limitar((meia * p.inclinacao) / 100, 9, 112),
          ripa: (pc.ripa || pc.telha)?.uso || 0,
          caibro: pc.caibro?.uso || 0,
          terca: pc.terca.uso,
          tesoura: pc.tesoura?.uso || 0,
          parede: pc.parede ? limitar(pc.parede.ruptura * 1.6, 0, 2.4) : 0,
          bTerca: barriga(pc.terca, 13),
          bCaibro: barriga(pc.caibro || pc.telha, 11),
          abre: pc.parede ? 10 * limitar(pc.parede.ruptura, 0, 1) : 0
        },
        info: {
          modo: sit.modo, estado: sit.estado, ruptura: sit.ruptura, apoio: p.apoio, comCaibro: lim.comCaibro, vento: p.tempo === 'temporal',
          nBaias: limitar(Math.round(p.vao / 2 / p.espTercas), 1, 6),
          altTerca: 7 + terca * 0.55,
          escoras: p.vao > 3,
          ondulada: p.telha === 'romana' || p.telha === 'colonial',
          corTelha: { romana: '#c2612c', colonial: '#b4532a', fibrocimento: '#94a3b8', metalica: null, sanduiche: '#cbd5e1' }[p.telha] || '#64748b'
        },
        topo: `Peso em cima da madeira: ${Math.round(sit.q * 100)} kg por m²`,
        base: `De parede a parede: ${p.vao.toFixed(1).replace('.', ',')} m, caimento de ${p.inclinacao}%`,
        descricao: 'Telhado'
      });
    }
  };
}

/** Uma peça sozinha (ripa, caibro, terça ou tesoura) com a barriga e a cor dela. */
export function renderPecaTelhado(peca) {
  const cor = corEsforco(peca.uso);
  const cai = peca.estado === 'colapso';
  const d = cai ? 34 : 18 * limitar(peca.usoFlecha / 2.2, 0, 1);
  const alt = { ripa: 5, telha: 4, caibro: 10, terca: 15, tesoura: 12, parede: 12 }[peca.id];
  const y = 34;
  const corpo = cai
    ? `<path d="M22 ${y}L94 ${y + d}L92 ${y + d + alt}L22 ${y + alt}ZM178 ${y}L106 ${y + d}L108 ${y + d + alt}L178 ${y + alt}Z" fill="${cor}" stroke="#451a03"/>`
    : `<path d="M22 ${y}Q100 ${y + 2 * d} 178 ${y}V${y + alt}Q100 ${y + alt + 2 * d} 22 ${y + alt}Z" fill="${cor}" stroke="#451a03"/>`;
  const tesoura = `<path d="M26 66L100 ${22 + d}L174 66" fill="none" stroke="${cor}" stroke-width="9" stroke-linejoin="round"/>
    ${peca.id === 'tesoura' ? `<path d="M26 66H174M100 ${22 + d}V66" fill="none" stroke="${cor}" stroke-width="6"/>` : `<path d="M14 58H2m5 -5l-5 5l5 5M186 58H198m-5 -5l5 5l-5 5" fill="none" stroke="var(--svg-steel-pos)" stroke-width="3"/>`}`;
  const inteira = peca.id === 'tesoura' || peca.id === 'parede';
  return `
    <svg viewBox="0 0 200 96" role="img" aria-label="${peca.nome}: ${peca.estado}">
      <g fill="var(--svg-concrete)" stroke="var(--svg-concrete-stroke)" stroke-width="1.5"><rect x="14" y="${inteira ? 70 : y + alt}" width="18" height="${96 - (inteira ? 70 : y + alt)}"/><rect x="168" y="${inteira ? 70 : y + alt}" width="18" height="${96 - (inteira ? 70 : y + alt)}"/></g>
      ${inteira ? tesoura : corpo}
      ${inteira || cai ? '' : `<path d="M60 8V${y - 6}m-5 -6l5 6l5 -6M100 8V${y - 4}m-5 -6l5 6l5 -6M140 8V${y - 6}m-5 -6l5 6l5 -6" fill="none" stroke="var(--svg-dim)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`}
    </svg>`;
}
