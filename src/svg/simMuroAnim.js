import { corEsforco, criarEl, criarEscombros, criarPedreiro, girar, limitar, pt } from './animCore.js';
import { CHAO, CONCRETO, SETA, TRINCA, criarPalcoAnim, riscoTrinca } from './animPalco.js';

/**
 * Muro segurando terra: a terra (e a água) empurram para a esquerda; o muro tomba, escorrega ou parte no pé.
 */

const XF = 268; // face de trás do muro, encostada na terra
const ZERO = { esc: 46, h: 1, base: 1, uso: 0, risco: 0, agua: 0, homem: 0 };

export function criarAnimMuro(palco, { mini = false } = {}) {
  return adaptar(criarPalcoAnim(palco, { zero: ZERO, mini, janelaMini: '30 60 560 260', montar }));
}

function montar(cena) {
  const terra = criarEl('path', { fill: 'var(--sim-terra)', stroke: '#3f2a14', 'stroke-width': 2, 'stroke-linejoin': 'round' }, cena);
  const agua = criarEl('path', { fill: '#2563eb', opacity: 0.45 }, cena);
  const dreno = criarEl('g', {}, cena);
  const carga = criarEl('g', {}, cena);
  const muro = criarEl('path', { stroke: 'var(--svg-concrete-stroke)', 'stroke-width': 2, 'stroke-linejoin': 'round' }, cena);
  const blocos = criarEl('path', { fill: 'none', stroke: 'var(--svg-concrete-stroke)', 'stroke-width': 1 }, cena);
  criarEl('rect', { x: 0, y: CHAO, width: 640, height: 60, fill: 'var(--sim-terra)' }, cena);
  const chao = criarEl('path', { fill: 'none', stroke: '#3f2a14', 'stroke-width': 3 }, cena);
  const enterrado = criarEl('path', { ...CONCRETO, 'stroke-linejoin': 'round' }, cena);
  const fissuras = criarEl('path', { ...TRINCA, 'stroke-width': 2.6 }, cena);
  const setas = criarEl('g', { ...SETA, 'stroke-width': 3.5 }, cena);
  const gHomem = criarEl('g', {}, cena); // o pedreiro fica em escala com o muro
  const moverHomem = criarPedreiro(gHomem, 0);
  const escombros = criarEscombros(cena, CHAO);

  return (a, info, queda, tempo) => {
    const { modo, tipo } = info;
    const e = a.esc; // pontos por metro
    const H = Math.max(4, a.h * e);
    const yT = CHAO - H;
    const yM = yT - 0.15 * e; // o muro passa um pouco da terra
    const B = Math.max(10, a.base * e);
    const fina = 0.15 * e;

    const anda = modo === 'desliza' ? 5 * a.risco + 78 * queda : 0;
    const tomba = modo === 'desliza' ? 0 : 0.07 * a.risco + (Math.PI / 2 - 0.16) * queda;

    // Desenho do muro (face de trás em XF)
    let corpo;
    let pe;
    if (tipo === 'bloco') {
      corpo = [[XF - fina, CHAO], [XF - fina, yM], [XF, yM], [XF, CHAO]];
      pe = XF - fina;
    } else if (tipo === 'pedra') {
      const topo = Math.min(B, 0.4 * e);
      corpo = [[XF - B, CHAO], [XF - topo, yM], [XF, yM], [XF, CHAO]];
      pe = XF - B;
    } else {
      const t = Math.max(fina, 0.08 * H);
      corpo = [[XF - t - 2, CHAO], [XF - t, yM], [XF, yM], [XF, CHAO]];
      pe = XF - t - 0.25 * B;
    }
    const mexe = p => {
      const g = tomba ? girar(p, [pe, CHAO], -tomba) : p;
      return [g[0] - anda, g[1]];
    };
    muro.setAttribute('d', `M${corpo.map(p => pt(mexe(p))).join('L')}Z`);
    muro.setAttribute('fill', corEsforco(a.uso));

    let dB = '';
    if (tipo === 'bloco') {
      for (let y = CHAO - 0.2 * e; y > yM + 3; y -= 0.2 * e) dB += `M${pt(mexe([XF - fina, y]))}L${pt(mexe([XF, y]))}`;
    } else if (tipo === 'pedra') {
      const topo = Math.min(B, 0.4 * e);
      for (let y = CHAO - 15, k = 0; y > yM + 5; y -= 15, k++) {
        const f = (CHAO - y) / (CHAO - yM);
        const x1 = XF - B + (B - topo) * f;
        dB += riscoTrinca(mexe([x1, y]), mexe([XF, y]), 1.5);
        for (let x = x1 + 12 + (k % 2) * 9; x < XF - 4; x += 20) dB += `M${pt(mexe([x, y]))}L${pt(mexe([x + 2, y + 14]))}`;
      }
    }
    blocos.setAttribute('d', dB);

    // Base embaixo do chão
    if (tipo === 'L') {
      const x1 = pe;
      const q = [[x1, CHAO], [x1 + B, CHAO], [x1 + B, CHAO + 0.25 * e], [x1, CHAO + 0.25 * e]];
      enterrado.setAttribute('d', `M${q.map(p => pt(mexe(p))).join('L')}Z`);
    } else {
      const l = 0.3 * e; // baldrame de 30 cm, enterrado
      enterrado.setAttribute('d', tipo === 'bloco' ? `M${(XF - fina / 2 - l / 2 - anda).toFixed(1)} ${CHAO}h${l.toFixed(1)}v${Math.min(l, 34).toFixed(1)}h${(-l).toFixed(1)}z` : '');
    }
    chao.setAttribute('d', `M0 ${CHAO}H${(Math.min(pe, XF) - anda).toFixed(0)}`);

    // Terra: encosta no muro; quando ele cai, escorre para a frente
    const foge = H * 1.5 * queda;
    const topoMuro = mexe([XF, yT]);
    const frente = queda > 0 ? Math.max(30, XF - foge - anda) : XF - anda;
    const pontos = queda > 0.02 && modo === 'desliza'
      ? [[XF - anda, CHAO], [XF - anda, CHAO - H * (1 - 0.45 * queda)], [XF + H * 0.2 * queda, CHAO - H * (1 - 0.2 * queda)], [XF + H * 0.7 * queda, yT], [640, yT], [640, CHAO]]
      : queda > 0.02
      ? [[frente, CHAO], [XF - foge * 0.35 - anda * 0.6, CHAO - H * 0.34], [XF + H * 0.3 * queda, CHAO - H * 0.78], [XF + H * 0.75 * queda, yT], [640, yT], [640, CHAO]]
      : [[XF - anda, CHAO], [topoMuro[0], yT], [640, yT], [640, CHAO]];
    terra.setAttribute('d', `M${pontos.map(pt).join('L')}Z`);

    const nivel = a.agua * H;
    agua.setAttribute('d', nivel > 2 && queda < 0.5 ? `M${XF - anda} ${CHAO}L${(XF - anda - (tomba * nivel)).toFixed(1)} ${(CHAO - nivel).toFixed(1)}H640V${CHAO}Z` : '');
    dreno.innerHTML = info.dreno && queda < 0.05
      ? `<rect x="${XF - anda + 1}" y="${yT + 8}" width="${(0.25 * e).toFixed(1)}" height="${Math.max(0, H - 8)}" fill="#cbd5e1" stroke="#64748b" stroke-dasharray="3 3"/><circle cx="${XF - anda + 8}" cy="${CHAO - 8}" r="6" fill="#f97316" stroke="#7c2d12" stroke-width="2"/>${tipo === 'L' ? '' : `<path d="M${XF - 2} ${CHAO - 8}H${pe - 8}" stroke="#f97316" stroke-width="5"/><path d="M${pe - 10} ${CHAO - 5}q-5 4 -5 5" stroke="#2563eb" stroke-width="3" fill="none"/>`}` : '';

    const yc = yT;
    carga.setAttribute('transform', `translate(${(-60 * queda).toFixed(0)} ${(H * 0.45 * queda).toFixed(0)}) rotate(${(-16 * queda).toFixed(1)} 420 ${yc})`);
    carga.innerHTML = info.atras === 15
      ? `<path d="M384 ${yc}V${yc - 44}L428 ${yc - 66}L472 ${yc - 44}V${yc}Z" fill="var(--svg-concrete)" stroke="var(--svg-concrete-stroke)" stroke-width="2"/><path d="M376 ${yc - 41}L428 ${yc - 68}L480 ${yc - 41}" fill="none" stroke="#c2612c" stroke-width="6"/><rect x="418" y="${yc - 28}" width="18" height="28" fill="#92400e"/>`
      : info.atras === 5
        ? `<path d="M386 ${yc - 9}v-10l14 -3l11 -12h26l13 12l16 3v10z" fill="#2563eb" stroke="#1e3a8a" stroke-width="2"/><circle cx="402" cy="${yc - 7}" r="7" fill="#1e293b"/><circle cx="452" cy="${yc - 7}" r="7" fill="#1e293b"/>` : '';

    // Empurrão: cresce com a profundidade
    let hS = '';
    if (queda === 0) {
      for (let i = 0; i < 5; i++) {
        const f = (i + 1) / 5.3;
        const y = yT + f * H;
        if (y - yT < 6) continue;
        const c = (14 + 52 * f) * limitar(0.45 + 0.3 * a.uso, 0.45, 1.3);
        const x = XF - anda + 0.25 * e + 8;
        hS += `<path stroke="${corEsforco(a.uso * (0.4 + 0.6 * f))}" d="M${(x + c).toFixed(1)} ${y.toFixed(1)}H${x.toFixed(1)}m7 -6l-7 6l7 6"/>`;
        if (nivel > 2) hS += `<path stroke="#1d4ed8" d="M${(x + c + 14 + 50 * f).toFixed(1)} ${(y - 4).toFixed(1)}H${(x + c + 14).toFixed(1)}m7 -5l-7 5l7 5"/>`;
      }
    }
    setas.innerHTML = hS;

    fissuras.setAttribute('d', a.risco > 0.45 && queda === 0 && tipo !== 'L'
      ? riscoTrinca(mexe([XF, CHAO - 6]), mexe([XF - (tipo === 'bloco' ? fina : B * 0.5) * a.risco, CHAO - 9]), 2) + (tipo === 'bloco' ? riscoTrinca(mexe([XF, CHAO - H * 0.4]), mexe([XF - fina * 0.9 * a.risco, CHAO - H * 0.42]), 1.5) : '') : '');
    escombros(limitar((tempo - 0.7) / 0.9, 0, 1), [pe - H * 0.4, CHAO - 30]);
    const k = e / 36; // 1,75 m de altura
    const perto = Math.max(34, pe - 34 * k - 10);
    gHomem.setAttribute('transform', `translate(0 ${CHAO}) scale(${k.toFixed(3)})`);
    moverHomem((perto + (Math.min(perto, 12 * k + 4) - perto) * a.homem) / k);
  };
}

function adaptar(anim) {
  return {
    reiniciar: anim.reiniciar,
    atualizar(sit, lim) {
      const p = lim.params;
      const esc = limitar(176 / (1.12 * limitar(lim.marcos.colapso, 1.4, 4.4)), 34, 72);
      anim.atualizar({
        estado: sit.estado,
        formas: ['esc', 'h', 'base'],
        alvo: { esc, h: Math.min(sit.h, 4.4), base: (p.tipo === 'bloco' ? 30 : p.base) / 100, uso: sit.uso, risco: limitar((sit.ruptura - 0.45) / 0.55, 0, 1), agua: p.dreno ? 0 : 0.94 },
        info: { modo: sit.modoColapso === 'quebra' ? 'tomba' : sit.modoColapso, tipo: p.tipo, dreno: p.dreno, atras: p.atras },
        topo: `Altura da terra: ${sit.h.toFixed(2).replace('.', ',')} m`,
        base: '',
        descricao: `Muro segurando ${sit.h.toFixed(1)} m de terra`
      });
    }
  };
}
