import { criarMedidor, criarSelo, deslizante, rampa, seletor } from './simComum.js';

/**
 * Painel padrão de simulação: controles à esquerda; selo, animação, medidor e teste à direita.
 * Cada assunto (coluna, telhado, ferro cruzado, sapata, muro) só descreve o que muda, em "def":
 *
 *  titulo, form, controles(f) -> [{ t: 'range' | 'select' | 'chips', chave, ... }]
 *  medidor { titulo, rotulos }, fmt(v), anim(palco, opcoes), limites(f), valor(f), situacao(lim, v), explicar(sit, lim)
 *  teste { rotulo, segundos }, botoes [{ rotulo, classe, acao(f) -> aviso }], kpis(sit, lim, f), fatia(lim)
 *  trio { titulo, itens(f, v) -> [{ nome, f, v, legenda }] } ou { titulo, montar(host) -> atualizar(sit, lim, f) }
 *  tabela { titulo, nota(f), chave(f), html(f) }, modos { titulo, itens: [{ id, nome, sinal, fazer }] }, dicas
 */

/** Animação + selo + medidor + botão de teste. */
export function criarPalcoSim(host, def) {
  host.innerHTML = `
    <div class="sim-selo-host"></div>
    <div class="sim-palco"></div>
    <div class="sim-medidor-host"></div>
    <button type="button" class="btn btn-accent btn-block sim-testar"></button>`;
  const selo = criarSelo(host.querySelector('.sim-selo-host'));
  const anim = def.anim(host.querySelector('.sim-palco'));
  let medidor = null;
  let medidorTitulo = '';
  const botao = host.querySelector('.sim-testar');
  let lim = null;
  let form = null;
  let valor = 0;
  let cancelar = null;
  let testou = false;

  const pintar = v => {
    const sit = def.situacao(lim, v);
    anim.atualizar(sit, lim);
    medidor.valor(v);
    selo(sit.estado, def.explicar(sit, lim));
    return sit;
  };
  const parar = () => {
    cancelar?.();
    cancelar = null;
    botao.textContent = testou ? '↺ Voltar como estava' : `▶ ${def.teste.rotulo}`;
  };

  botao.addEventListener('click', () => {
    if (cancelar || testou) {
      testou = false;
      parar();
      pintar(valor);
      return;
    }
    const fim = lim.marcos.colapso * 1.03 + (def.teste.passa ?? 0.2);
    anim.reiniciar();
    botao.textContent = '■ Parar o teste';
    cancelar = rampa(host, def.teste.segundos || 7, t => pintar(fim * t), () => { testou = true; parar(); });
  });

  return {
    mostrar(f) {
      testou = false;
      parar();
      form = f;
      lim = def.limites(form);
      valor = def.valor(form);
      const m = typeof def.medidor === 'function' ? def.medidor(form) : def.medidor;
      if (!medidor || m.titulo !== medidorTitulo) {
        medidorTitulo = m.titulo;
        medidor = criarMedidor(host.querySelector('.sim-medidor-host'), m);
      }
      medidor.marcos(lim.marcos, v => def.fmt(v, form));
      return { lim, sit: pintar(valor) };
    }
  };
}

export function montarSim(root, def) {
  const f = def.form;
  root.innerHTML = `
    <div class="module-grid">
      <section class="card stack no-print">
        <h2 class="card-title">${def.titulo}</h2>
        <div class="stack" data-controles></div>
        <div class="stack sim-acoes">
          ${def.botoes.map((b, i) => `<button type="button" class="btn ${b.classe || 'btn-primary'} btn-block" data-acao="${i}">${b.rotulo}</button>`).join('')}
          <div class="alert alert-err" data-aviso role="alert" hidden></div>
        </div>
      </section>
      <section class="stack">
        <div class="card stack" data-palco></div>
        <div class="card"><div class="${def.fatia ? 'sim-resumo' : ''}">${def.fatia ? '<div class="sim-fatia" data-fatia></div>' : ''}<div class="kpi-grid" data-kpis></div></div></div>
        ${def.trio ? `<div class="card stack"><h2 class="card-title">${def.trio.titulo}</h2><div class="sim-trio" data-trio></div></div>` : ''}
        ${def.modos ? `<div class="card stack"><h2 class="card-title">${def.modos.titulo}</h2><ul class="sim-modos" data-modos>
          ${def.modos.itens.map(m => `<li data-modo="${m.id}"><strong>${m.nome}</strong><p>${m.sinal}</p><p><b>O que fazer:</b> ${m.fazer}</p></li>`).join('')}</ul></div>` : ''}
        ${def.tabela ? `<div class="card stack"><h2 class="card-title">${def.tabela.titulo}</h2><p class="field-hint" data-tab-nota></p><div style="overflow-x:auto;"><table class="tech-table" data-tabela></table></div></div>` : ''}
        ${def.dicas ? `<div class="card"><h2 class="card-title">${def.dicas.titulo}</h2><ul class="tip-list">${def.dicas.itens.map(d => `<li>${d}</li>`).join('')}</ul></div>` : ''}
      </section>
    </div>`;

  const $ = sel => root.querySelector(sel);
  const palco = criarPalcoSim($('[data-palco]'), def);
  const id = chave => `sp-${chave}`;

  function avisar(texto) {
    $('[data-aviso]').textContent = texto || '';
    $('[data-aviso]').hidden = !texto;
  }

  function desenharControles() {
    const lista = def.controles(f).filter(Boolean);
    $('[data-controles]').innerHTML = lista.map(c => {
      if (c.t === 'range') return deslizante({ id: id(c.chave), rotulo: c.rotulo, min: c.min, max: c.max, passo: c.passo, valor: f[c.chave], texto: c.texto(f[c.chave]) });
      if (c.t === 'select') return seletor({ id: id(c.chave), rotulo: c.rotulo, valor: f[c.chave], opcoes: c.opcoes });
      return `<div class="field"><span class="sim-chips-rotulo">${c.rotulo}</span><div class="sim-chips" role="group" aria-label="${c.rotulo}">
        ${c.opcoes.map(([v, nome]) => `<button type="button" class="btn btn-sm ${String(f[c.chave]) === String(v) ? 'btn-primary' : 'btn-secondary'}" data-chip="${c.chave}" data-v="${v}" aria-pressed="${String(f[c.chave]) === String(v)}">${nome}</button>`).join('')}</div></div>`;
    }).join('');

    for (const c of lista) {
      // Opções numéricas voltam a ser número
      const ler = v => (c.opcoes?.some(([o]) => typeof o === 'number') || c.t === 'range' ? Number(v) : v);
      const mudou = v => {
        f[c.chave] = ler(v);
        c.aoMudar?.(f);
        if (c.t !== 'range') desenharControles();
        else lista.filter(o => o.t === 'select').forEach(o => { $(`#${id(o.chave)}`).value = f[o.chave]; }); // ex.: volta para "outro peso"
        lista.filter(o => o.t === 'chips').forEach(o => root.querySelectorAll(`[data-chip="${o.chave}"]`).forEach(b => {
          const ligado = b.dataset.v === String(f[o.chave]);
          b.setAttribute('aria-pressed', ligado);
          b.classList.toggle('btn-primary', ligado);
          b.classList.toggle('btn-secondary', !ligado);
        }));
        atualizar();
      };
      if (c.t === 'chips') {
        root.querySelectorAll(`[data-chip="${c.chave}"]`).forEach(b => b.addEventListener('click', () => {
          mudou(b.dataset.v);
          root.querySelector(`[data-chip="${c.chave}"][data-v="${b.dataset.v}"]`)?.focus();
        }));
      } else if (c.t === 'range') {
        $(`#${id(c.chave)}`).addEventListener('input', e => {
          $(`#${id(c.chave)}-v`).textContent = c.texto(Number(e.target.value));
          mudou(e.target.value);
        });
      } else {
        $(`#${id(c.chave)}`).addEventListener('change', e => {
          mudou(e.target.value);
          $(`#${id(c.chave)}`)?.focus();
        });
      }
    }
  }

  // Três desenhos pequenos para comparar, ou um quadro próprio do assunto
  let trio = null;
  if (def.trio?.montar) trio = def.trio.montar($('[data-trio]'));
  else if (def.trio) {
    const itens = [];
    trio = (sit, lim) => {
      def.trio.itens(f, def.valor(f), lim).forEach((item, i) => {
        if (!itens[i]) {
          const fig = document.createElement('figure');
          fig.innerHTML = '<div class="sim-mini"></div><figcaption><strong></strong><span></span></figcaption>';
          $('[data-trio]').appendChild(fig);
          itens[i] = { fig, anim: def.anim(fig.firstElementChild, { mini: true }) };
        }
        const l = def.limites(item.f);
        const s = def.situacao(l, item.v);
        itens[i].anim.atualizar(s, l);
        itens[i].fig.dataset.estado = s.estado;
        itens[i].fig.querySelector('strong').textContent = item.nome;
        itens[i].fig.querySelector('figcaption span').textContent = `${item.legenda ? `${item.legenda(s, l)} — ` : ''}${def.explicar(s, l).titulo.toLowerCase()}`;
      });
    };
  }

  let chaveTabela = null;
  let espera = null;
  function atualizarTabela() {
    const chave = def.tabela.chave(f);
    if (chave === chaveTabela) return;
    chaveTabela = chave;
    $('[data-tab-nota]').textContent = def.tabela.nota(f);
    $('[data-tabela]').innerHTML = def.tabela.html(f);
  }

  function atualizar() {
    avisar('');
    const { lim, sit } = palco.mostrar(f);
    $('[data-kpis]').innerHTML = def.kpis(sit, lim, f).map(k => `<div class="kpi-box"><div class="kpi-label">${k.nome}</div><div class="kpi-value">${k.valor}</div><div class="kpi-sub">${k.nota}</div></div>`).join('');
    if (def.fatia) $('[data-fatia]').innerHTML = def.fatia(lim);
    trio?.(sit, lim, f);
    if (def.modos) {
      const ativo = def.modos.ativo(sit, lim);
      root.querySelectorAll('[data-modo]').forEach(li => li.classList.toggle('ativo', li.dataset.modo === ativo));
    }
    if (def.tabela) {
      clearTimeout(espera);
      espera = setTimeout(() => root.isConnected && atualizarTabela(), chaveTabela === null ? 0 : 250);
    }
  }

  root.querySelectorAll('[data-acao]').forEach(b => b.addEventListener('click', () => {
    const aviso = def.botoes[Number(b.dataset.acao)].acao(f);
    desenharControles();
    atualizar();
    avisar(aviso);
  }));

  desenharControles();
  atualizar();
}
