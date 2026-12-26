/** Desenhos da aba Ferramentas: esquadro, caimento, rampa e terreno. */

const v2 = v => v.toFixed(2).replace('.', ',');
const texto = (x, y, t, extra = '') => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" font-size="14" font-weight="800" fill="var(--text-primary)" ${extra}>${t}</text>`;
const abrir = (W, H, nome) => `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${nome}" style="max-height:360px;">`;

export function desenharEsquadro(f, r) {
  const W = 560;
  const H = 320;
  const esc = Math.min(380 / f.ladoB, 220 / f.ladoA);
  const x0 = (W - f.ladoB * esc) / 2;
  const y0 = 272;
  const xB = x0 + f.ladoB * esc;
  const yA = y0 - f.ladoA * esc;
  const c = r.conferencia;
  const ruim = c && !c.impossivel && !c.ok;
  // Canto torto: exagera o desvio para dar para ver
  const desvio = ruim ? (c.aberto ? 1 : -1) * Math.min(26, 8 + c.foraCm) : 0;
  const q = Math.min(18, f.ladoB * esc * 0.3, f.ladoA * esc * 0.3);
  return `${abrir(W, H, 'Canto da obra com os dois lados e a diagonal')}
    <path d="M${x0} ${y0}V${yA}M${x0} ${y0}H${xB}" stroke="var(--svg-concrete-stroke)" stroke-width="5" stroke-linecap="round" fill="none"/>
    <path d="M${x0 + q} ${y0}V${y0 - q}H${x0}" fill="none" stroke="var(--svg-stirrup)" stroke-width="2"/>
    <path d="M${x0} ${yA}L${xB} ${y0}" stroke="var(--svg-steel-pos)" stroke-width="3" stroke-dasharray="9 5"/>
    ${ruim ? `<path d="M${x0} ${y0}L${xB} ${y0 + desvio}" stroke="var(--err-border)" stroke-width="3"/><circle cx="${xB}" cy="${y0 + desvio}" r="6" fill="var(--err-border)"/>` : ''}
    ${[[x0, y0], [x0, yA], [xB, y0]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="var(--svg-concrete-stroke)"/>`).join('')}
    ${texto((x0 + xB) / 2, y0 + 36, `${v2(f.ladoB)} m`)}
    ${texto(x0 - 14, (y0 + yA) / 2, `${v2(f.ladoA)} m`, `transform="rotate(-90 ${x0 - 14} ${(y0 + yA) / 2})"`)}
    <text x="${((x0 + xB) / 2 + 14).toFixed(1)}" y="${((y0 + yA) / 2 - 12).toFixed(1)}" font-size="14" font-weight="800" style="fill:var(--svg-steel-pos)">diagonal ${r.diagonal.toFixed(3).replace('.', ',')} m</text>
  </svg>`;
}

export function desenharCaimento(f, r) {
  const W = 600;
  const H = 190;
  const queda = Math.min(70, 14 + f.pct * 14); // exagerada: 2% não se enxerga
  return `${abrir(W, H, `Caimento de ${v2(f.pct)}%`)}
    <path d="M50 60H530" stroke="var(--svg-dim)" stroke-width="1.6" stroke-dasharray="6 5"/>
    <path d="M50 60L530 ${60 + queda}V165H50Z" fill="var(--svg-concrete)" stroke="var(--svg-concrete-stroke)" stroke-width="2.5"/>
    <path d="M530 60V${60 + queda}" stroke="var(--svg-steel-pos)" stroke-width="3"/>
    <path d="M180 ${54 + queda * 0.27}L300 ${54 + queda * 0.52}m-14 -10l14 10l-17 5" fill="none" stroke="var(--svg-steel-neg)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    ${texto(290, 40, `${v2(f.distancia)} m`)}
    ${texto(562, 64 + queda / 2, `${r.quedaCm.toFixed(1).replace('.', ',')} cm`, 'style="fill:var(--svg-steel-pos)"')}
    ${texto(75, 90, 'alto')}${texto(500, Math.min(155, 86 + queda), 'ralo')}
    <text x="290" y="183" text-anchor="middle" font-size="11" fill="var(--svg-dim)">Inclinação aumentada no desenho para dar para ver</text>
  </svg>`;
}

export function desenharRampa(o) {
  const W = 640;
  const H = 230;
  const util = W - 60;
  const exX = util / o.total;
  const exY = 110 / ((o.cadaCm * o.segmentos) / 100);
  const chao = 180;
  let x = 30;
  let y = chao;
  let d = `M${x} ${chao}`;
  const vai = (m, sobe = 0) => { x += m * exX; y -= sobe * exY; d += `L${x.toFixed(1)} ${y.toFixed(1)}`; };
  vai(1.2);
  const marcas = [];
  const mostrar = o.segmentos <= 6; // com muitos trechos os textos se atropelam
  for (let i = 0; i < o.segmentos; i++) {
    const ini = x;
    vai(o.inclinado / o.segmentos, o.cadaCm / 100);
    if (mostrar) marcas.push(texto((ini + x) / 2, chao + 20, `${v2(o.inclinado / o.segmentos)} m`, 'style="font-size:12px"'));
    if (i < o.segmentos - 1) vai(1.2);
  }
  vai(1.2);
  return `${abrir(W, H, `Rampa de ${o.texto} em ${o.segmentos} trechos`)}
    <path d="${d}V${chao}Z" fill="var(--svg-concrete)" stroke="var(--svg-concrete-stroke)" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M10 ${chao}H${W - 10}" stroke="var(--svg-concrete-stroke)" stroke-width="2"/>
    ${marcas.join('')}
    ${texto(W / 2, 26, `${o.texto}, sobe ${Math.round(o.cadaCm * o.segmentos)} cm em ${v2(o.total)} m`)}
    <text x="${W / 2}" y="218" text-anchor="middle" font-size="11.5" fill="var(--svg-dim)">Partes planas de 1,20 m no começo, no fim e entre os trechos. Altura aumentada no desenho.</text>
  </svg>`;
}

export function desenharTerreno(f, r) {
  // A rua fica embaixo; o terreno deitado aproveita melhor a tela
  const W = 640;
  const H = 330;
  const esc = Math.min(540 / f.fundo, 230 / f.frente);
  const w = f.fundo * esc;
  const h = f.frente * esc;
  const x = (W - w) / 2 + 14;
  const y = 34 + (230 - h) / 2;
  const cx = x + f.recFrente * esc;
  const cy = y + f.recEsq * esc;
  const cw = Math.max(0, r.compUtil * esc);
  const ch = Math.max(0, r.largUtil * esc);
  return `${abrir(W, H, 'Terreno com os recuos e a área onde se pode construir')}
    <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="var(--ok-bg)" stroke="var(--svg-concrete-stroke)" stroke-width="2.5"/>
    ${cw && ch ? `<rect x="${cx}" y="${cy}" width="${cw}" height="${ch}" fill="var(--svg-concrete)" stroke="var(--svg-steel-pos)" stroke-width="2.5" stroke-dasharray="8 5"/>
      ${cw > 130 && ch > 24 ? texto(cx + cw / 2, cy + ch / 2 + 5, `${v2(r.largUtil)} × ${v2(r.compUtil)} m`) : ''}` : ''}
    <rect x="${x - 26}" y="${y}" width="16" height="${h}" fill="var(--svg-dim)"/>
    ${texto(x - 38, y + h / 2, 'RUA', `transform="rotate(-90 ${x - 38} ${y + h / 2})"`)}
    ${texto(x + w / 2, y - 10, `fundo ${v2(f.fundo)} m`)}
    ${texto(x + w + 18, y + h / 2, `frente ${v2(f.frente)} m`, `transform="rotate(-90 ${x + w + 18} ${y + h / 2})"`)}
    <text x="${W / 2}" y="${H - 14}" text-anchor="middle" font-size="12" fill="var(--svg-dim)">Tracejado: espaço que sobra depois dos recuos. A ocupação pode diminuir mais.</text>
  </svg>`;
}
