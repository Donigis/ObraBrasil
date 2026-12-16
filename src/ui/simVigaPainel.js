import { CARGAS_PRESET_OBRA } from '../core/constants.js';
import { fmtNum } from '../core/translator.js';
import { explicarViga, limitesViga, ferroComFolga, menorAlturaBoa, situacaoViga } from '../engines/simuladorViga.js';
import { criarAnimViga, renderFatiaViga } from '../svg/simVigaAnim.js';
import { criarMedidor, criarSelo, deslizante, fmtKg, fmtM, rampa, seletor } from './simComum.js';

const BITOLAS = [[8, '8 mm (5/16")'], [10, '10 mm (3/8")'], [12.5, '12,5 mm (1/2")'], [16, '16 mm (5/8")'], [20, '20 mm (3/4")'], [25, '25 mm (1")']];
const ESTRIBOS = [[0, 'Sem estribo'], [8, 'A cada 8 cm'], [10, 'A cada 10 cm'], [12, 'A cada 12 cm'], [15, 'A cada 15 cm'], [18, 'A cada 18 cm'], [20, 'A cada 20 cm'], [25, 'A cada 25 cm'], [30, 'A cada 30 cm']];
const PORTA_ESTRIBO = { qtd: 2, mm: 8 };

const form = {
  apoio: 'biapoiada', L: 4, bw: 15, h: 40, fck: 25,
  cargaKg: 1250, preset: 'laje_sem_parede',
  qtd: 2, mm: 16, ladoCerto: true, sEstribo: 15,
  outro: PORTA_ESTRIBO // ferro do lado oposto ao principal
};

/** Monta os parâmetros do motor a partir do formulário simples do simulador. */
function parametros(f) {
  const principal = { qtd: f.qtd, mm: f.mm };
  const balanco = f.apoio === 'balanco';
  const comum = { bw: f.bw, h: f.h, L: f.L, apoio: f.apoio, fck: f.fck, caa: 2, phiEstribo: 5, brita: 1, sEstribo: f.sEstribo };
  if (!balanco) return { ...comum, inf: principal, sup: f.outro };
  return f.ladoCerto
    ? { ...comum, sup: principal, inf: f.outro }
    : { ...comum, inf: principal, sup: { qtd: 0, mm: 8 } };
}

/**
 * Palco (animação + selo + medidor + teste de carga), usado na aba Simulador e na aba Vigas.
 */
function montarPalco(host, { aoFimDoTeste } = {}) {
  host.innerHTML = `
    <div class="sim-selo-host"></div>
    <div class="sim-palco"></div>
    <div class="sim-medidor-host"></div>
    <button type="button" class="btn btn-accent btn-block sim-testar">▶ Testar: ir pondo peso até quebrar</button>`;
  const selo = criarSelo(host.querySelector('.sim-selo-host'));
  const anim = criarAnimViga(host.querySelector('.sim-palco'));
  const medidor = criarMedidor(host.querySelector('.sim-medidor-host'), {
    titulo: 'Peso em cima da viga (por metro)',
    rotulos: ['Tranquilo até', 'Máximo permitido', 'Quebra perto de']
  });
  const botao = host.querySelector('.sim-testar');
  let lim = null;
  let q = 0;
  let cancelar = null;
  let testou = false;

  const pintar = carga => {
    const sit = situacaoViga(lim, carga);
    anim.atualizar(sit, lim);
    medidor.valor(carga);
    selo(sit.estado, explicarViga(sit, lim));
    return sit;
  };

  const parar = () => {
    cancelar?.();
    cancelar = null;
    botao.textContent = testou ? '↺ Voltar ao peso escolhido' : '▶ Testar: ir pondo peso até quebrar';
  };

  botao.addEventListener('click', () => {
    if (cancelar || testou) {
      testou = false;
      parar();
      pintar(q);
      return;
    }
    const fim = lim.marcos.colapso * 1.03 + 0.2;
    anim.reiniciar();
    botao.textContent = '■ Parar o teste';
    cancelar = rampa(host, 7, t => pintar(fim * t), () => {
      testou = true;
      parar();
      aoFimDoTeste?.(lim);
    });
  });

  return {
    mostrar(params, carga) {
      testou = false;
      parar();
      lim = limitesViga(params);
      q = carga;
      medidor.marcos(lim.marcos, v => fmtKg(v * 100));
      return { lim, sit: pintar(q) };
    }
  };
}

/* ---------- Aba Simulador: viga com controles ---------- */

export function montarSimViga(root) {
  root.innerHTML = `
    <div class="module-grid">
      <section class="card stack no-print">
        <h2 class="card-title">Monte a viga e veja o que acontece</h2>
        ${seletor({ id: 'sv-apoio', rotulo: 'Como ela está apoiada', valor: form.apoio, opcoes: [['biapoiada', 'Entre 2 pilares ou paredes'], ['balanco', 'Em balanço (sacada / marquise)']] })}
        <div id="sv-controles" class="stack"></div>
        <div class="stack sim-acoes">
          <button type="button" id="sv-certo" class="btn btn-primary btn-block">✓ Colocar o ferro certo</button>
          <button type="button" id="sv-altura" class="btn btn-secondary btn-block">Colocar a altura e o ferro certos</button>
          <div id="sv-aviso" class="alert alert-err" role="alert" hidden></div>
        </div>
      </section>

      <section class="stack">
        <div class="card stack" id="sv-palco"></div>

        <div class="card">
          <div class="sim-resumo">
            <div id="sv-fatia" class="sim-fatia"></div>
            <div class="kpi-grid" id="sv-kpis"></div>
          </div>
        </div>

        <div class="card stack">
          <h2 class="card-title">A mesma viga, com o mesmo peso</h2>
          <div class="sim-trio" id="sv-trio"></div>
        </div>

        <div class="card stack">
          <h2 class="card-title">Quanto maior o vão, mais altura e mais ferro</h2>
          <p class="field-hint" id="sv-tab-nota"></p>
          <div style="overflow-x:auto;"><table class="tech-table" id="sv-tabela"></table></div>
        </div>
      </section>
    </div>`;

  const $ = sel => root.querySelector(sel);
  const palco = montarPalco($('#sv-palco'));

  const trio = [
    { nome: 'Sem ferro', fator: 0 },
    { nome: 'Metade do ferro', fator: 0.5 },
    { nome: 'Ferro certo', fator: 1 }
  ].map(item => {
    const fig = document.createElement('figure');
    fig.innerHTML = `<div class="sim-mini"></div><figcaption><strong>${item.nome}</strong><span></span></figcaption>`;
    $('#sv-trio').appendChild(fig);
    return { ...item, fig, anim: criarAnimViga(fig.querySelector('.sim-mini'), { mini: true }), legenda: fig.querySelector('span') };
  });

  const textos = {
    L: () => fmtM(form.L),
    h: () => `${form.h} cm`,
    bw: () => `${form.bw} cm`,
    cargaKg: () => `${fmtKg(form.cargaKg)} por metro`,
    qtd: () => (form.qtd === 0 ? 'nenhum' : `${form.qtd} ${form.qtd === 1 ? 'barra' : 'barras'}`)
  };

  function desenharControles() {
    const balanco = form.apoio === 'balanco';
    $('#sv-controles').innerHTML = `
      ${deslizante({ id: 'sv-L', rotulo: balanco ? 'Quanto ela avança' : 'Distância entre os apoios', min: balanco ? 0.5 : 1, max: balanco ? 3.5 : 10, passo: 0.25, valor: form.L, texto: textos.L() })}
      ${deslizante({ id: 'sv-h', rotulo: 'Altura da viga', min: 20, max: 100, passo: 5, valor: form.h, texto: textos.h() })}
      ${deslizante({ id: 'sv-bw', rotulo: 'Largura da viga', min: 12, max: 40, passo: 1, valor: form.bw, texto: textos.bw() })}
      ${seletor({ id: 'sv-preset', rotulo: 'O que vai em cima dela', valor: form.preset, opcoes: [...CARGAS_PRESET_OBRA.map(c => [c.id, c.label]), ['manual', 'Outro peso (arraste abaixo)']] })}
      ${deslizante({ id: 'sv-cargaKg', rotulo: 'Peso em cima', min: 0, max: 6000, passo: 50, valor: form.cargaKg, texto: textos.cargaKg() })}
      ${deslizante({ id: 'sv-qtd', rotulo: balanco && form.ladoCerto ? 'Ferros de cima' : 'Ferros de baixo', min: 0, max: 12, passo: 1, valor: form.qtd, texto: textos.qtd() })}
      <div class="row-2">
        ${seletor({ id: 'sv-mm', rotulo: 'Grossura do ferro', valor: form.mm, opcoes: BITOLAS })}
        ${seletor({ id: 'sv-sEstribo', rotulo: 'Estribos (5 mm)', valor: form.sEstribo, opcoes: opcoesEstribo() })}
      </div>
      ${balanco ? seletor({ id: 'sv-lado', rotulo: 'Onde vai o ferro principal', valor: form.ladoCerto ? 1 : 0, opcoes: [[1, 'Em cima (certo)'], [0, 'Embaixo (erro comum)']] }) : ''}`;

    for (const chave of Object.keys(textos)) {
      const input = $(`#sv-${chave}`);
      input.addEventListener('input', () => {
        form[chave] = Number(input.value);
        $(`#sv-${chave}-v`).textContent = textos[chave]();
        if (chave === 'cargaKg') {
          form.preset = 'manual';
          $('#sv-preset').value = 'manual';
        }
        atualizar();
      });
    }
    $('#sv-mm').addEventListener('change', e => { form.mm = Number(e.target.value); atualizar(); });
    $('#sv-sEstribo').addEventListener('change', e => { form.sEstribo = Number(e.target.value); atualizar(); });
    $('#sv-lado')?.addEventListener('change', e => { form.ladoCerto = e.target.value === '1'; desenharControles(); atualizar(); });
    $('#sv-preset').addEventListener('change', e => {
      form.preset = e.target.value;
      const carga = CARGAS_PRESET_OBRA.find(c => c.id === form.preset);
      if (carga) form.cargaKg = carga.qKnM * 100;
      desenharControles();
      atualizar();
    });
  }

  // O motor pode recomendar um espaçamento que não está na lista (ex.: 21 cm)
  function opcoesEstribo() {
    return ESTRIBOS.some(([v]) => v === form.sEstribo)
      ? ESTRIBOS
      : [...ESTRIBOS, [form.sEstribo, `A cada ${form.sEstribo} cm`]].sort((a, b) => a[0] - b[0]);
  }

  function ferroCerto(carga) {
    const f = ferroComFolga(parametros({ ...form, ladoCerto: true }), carga);
    return form.apoio === 'balanco' ? { ...f, principal: f.sup, outro: f.inf } : { ...f, principal: f.inf, outro: f.sup };
  }

  function avisar(texto) {
    $('#sv-aviso').textContent = texto;
    $('#sv-aviso').hidden = !texto;
  }

  function atualizar() {
    avisar('');
    const carga = form.cargaKg / 100;
    const params = parametros(form);
    const { lim, sit } = palco.mostrar(params, carga);
    const certo = ferroCerto(carga);
    const lado = form.apoio === 'balanco' ? 'em cima' : 'embaixo';

    $('#sv-fatia').innerHTML = renderFatiaViga(lim);
    const toneladas = (sit.qTotal * form.L) / 10;
    const carros = Math.max(1, Math.round(toneladas));
    $('#sv-kpis').innerHTML = `
      <div class="kpi-box"><div class="kpi-label">Peso total na viga</div><div class="kpi-value">${fmtNum(toneladas, 1)} t</div><div class="kpi-sub">como ${carros} ${carros === 1 ? 'carro popular' : 'carros populares'}</div></div>
      <div class="kpi-box"><div class="kpi-label">Quanto ela desce</div><div class="kpi-value">${sit.flechaCm > 30 ? 'mais de 30' : fmtNum(sit.flechaCm, 1)} cm</div><div class="kpi-sub">recomendado: até ${fmtNum(sit.flechaLimiteCm, 1)} cm</div></div>
      <div class="kpi-box"><div class="kpi-label">Ferro que precisa</div><div class="kpi-value">${certo.principal.qtd} de ${String(certo.principal.mm).replace('.', ',')} mm</div><div class="kpi-sub">${lado}, estribo a cada ${certo.sEstribo} cm</div></div>`;

    for (const item of trio) {
      const qtd = Math.floor(certo.principal.qtd * item.fator);
      const l = limitesViga(parametros({ ...form, ladoCerto: true, qtd, mm: certo.principal.mm, sEstribo: certo.sEstribo, outro: certo.outro }));
      const s = situacaoViga(l, carga);
      item.anim.atualizar(s, l);
      item.fig.dataset.estado = s.estado;
      item.legenda.textContent = `${qtd ? `${qtd} de ${String(certo.principal.mm).replace('.', ',')} mm — ` : ''}${explicarViga(s, l).titulo.toLowerCase()}`;
    }

    // A tabela faz muitas contas: espera a pessoa parar de arrastar
    clearTimeout(esperaTabela);
    esperaTabela = setTimeout(() => root.isConnected && atualizarTabela(), 250);
  }

  let tabelaChave = '';
  let esperaTabela = null;
  function atualizarTabela() {
    const carga = form.cargaKg / 100;
    const chave = [form.apoio, form.bw, form.cargaKg].join();
    if (chave === tabelaChave) return;
    tabelaChave = chave;
    const vaos = form.apoio === 'balanco' ? [0.5, 1, 1.5, 2, 2.5, 3] : [2, 3, 4, 5, 6, 7, 8];
    $('#sv-tab-nota').textContent = `Viga de ${form.bw} cm de largura com ${fmtKg(form.cargaKg)} por metro em cima. Menor altura que fica verde:`;
    const linhas = vaos.map(L => ({ L, r: menorAlturaBoa(parametros({ ...form, L, ladoCerto: true }), carga) }));
    const maior = Math.max(...linhas.map(l => l.r?.pesoAcoKg || 0));
    $('#sv-tabela').innerHTML = `
      <thead><tr><th>${form.apoio === 'balanco' ? 'Avança' : 'Vão'}</th><th>Altura</th><th>Ferro ${form.apoio === 'balanco' ? 'de cima' : 'de baixo'}</th><th>Estribo</th><th>Ferro total</th></tr></thead>
      <tbody>${linhas.map(({ L, r }) => {
        if (!r) return `<tr><td><strong>${fmtM(L)}</strong></td><td colspan="4">Não dá com essa largura: alargue a viga ou ponha um pilar no meio.</td></tr>`;
        const f = form.apoio === 'balanco' ? r.sup : r.inf;
        return `<tr><td><strong>${fmtM(L)}</strong></td><td>${r.h} cm</td><td>${f.qtd} de ${String(f.mm).replace('.', ',')} mm</td><td>${r.sEstribo} em ${r.sEstribo} cm</td>
          <td><div class="sim-barra-ferro"><i style="width:${((r.pesoAcoKg / maior) * 100).toFixed(0)}%"></i><span>${Math.round(r.pesoAcoKg)} kg</span></div></td></tr>`;
      }).join('')}</tbody>`;
  }


  $('#sv-apoio').addEventListener('change', e => {
    form.apoio = e.target.value;
    form.L = form.apoio === 'balanco' ? 1.5 : 4;
    desenharControles();
    atualizar();
  });

  $('#sv-certo').addEventListener('click', () => {
    const f = ferroCerto(form.cargaKg / 100);
    Object.assign(form, { qtd: f.principal.qtd, mm: f.principal.mm, outro: f.outro, sEstribo: f.sEstribo, ladoCerto: true });
    desenharControles();
    atualizar();
    if (f.estado !== 'ok') avisar('Nesta viga só ferro não resolve. Aumente a altura ou use o botão de baixo.');
  });

  $('#sv-altura').addEventListener('click', () => {
    const r = menorAlturaBoa(parametros({ ...form, ladoCerto: true }), form.cargaKg / 100);
    if (!r || r.h > 100) {
      avisar('Vão grande demais para esse peso com essa largura. Alargue a viga ou ponha um pilar no meio, e chame um engenheiro.');
      return;
    }
    const [f, outro] = form.apoio === 'balanco' ? [r.sup, r.inf] : [r.inf, r.sup];
    Object.assign(form, { h: r.h, qtd: f.qtd, mm: f.mm, outro, sEstribo: r.sEstribo, ladoCerto: true });
    desenharControles();
    atualizar();
  });

  desenharControles();
  atualizar();
  atualizarTabela();
}

/* ---------- Aba Vigas: animação da viga que acabou de ser calculada ---------- */

export function montarVigaCalculada(host, res) {
  const e = res.entrada;
  const { detInf, detSup } = res.flexao;
  const base = {
    bw: e.bw, h: e.h, bf: e.bf, hf: e.hf, L: e.L, apoio: e.apoio, fck: e.fck, caa: e.caa,
    phiEstribo: e.phiEstriboMm, brita: e.dMaxBritaCm > 2 ? 2 : 1, somarPesoProprio: e.somarPesoProprio,
    sEstribo: res.cisalhamento.sAdotado,
    inf: { qtd: detInf.qtd, mm: detInf.bitola.mm },
    sup: { qtd: detSup.qtd, mm: detSup.bitola.mm }
  };
  const comFerro = fator => ({
    ...base,
    inf: { ...base.inf, qtd: Math.floor(base.inf.qtd * fator) },
    sup: { ...base.sup, qtd: Math.floor(base.sup.qtd * fator) }
  });

  host.innerHTML = `
    <h2 class="card-title">Veja a viga trabalhando</h2>
    <div class="mode-switch sim-troca" role="group" aria-label="Quantidade de ferro na animação">
      <button type="button" class="mode-btn active" data-fator="1">Ferro calculado</button>
      <button type="button" class="mode-btn" data-fator="0.5">Metade do ferro</button>
      <button type="button" class="mode-btn" data-fator="0">Sem ferro</button>
    </div>
    <div class="stack"></div>`;
  const palco = montarPalco(host.lastElementChild);
  const botoes = host.querySelectorAll('[data-fator]');
  botoes.forEach(b => b.addEventListener('click', () => {
    botoes.forEach(o => o.classList.toggle('active', o === b));
    palco.mostrar(comFerro(Number(b.dataset.fator)), e.qExterna);
  }));
  palco.mostrar(base, e.qExterna);
}
