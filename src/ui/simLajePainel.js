import { PERFIS_TRELICADA } from '../engines/lajes.js';
import {
  ESCORAS,
  FERROS_MACICA,
  alturaLajeCm,
  escorasCertas,
  explicarConcretagem,
  explicarLajePronta,
  lajeCerta,
  limitesLajePronta,
  situacaoConcretagem,
  situacaoLajePronta
} from '../engines/simuladorLaje.js';
import { criarAnimLaje } from '../svg/simLajeAnim.js';
import { criarMedidor, criarSelo, deslizante, fmtKg, fmtM, rampa, seletor } from './simComum.js';

const USOS = [[0, 'Só a laje'], [250, 'Quarto ou sala'], [400, 'Garagem'], [1000, 'Caixa d’água']];

const form = {
  fase: 'concretagem',
  tipo: 'trelicada', modeloH: 'H8', enchimento: 'eps', capaCm: 4, espMacicaCm: 12, ferroMacica: '8-15',
  vao: 3.8, ly: 5, fck: 25,
  linhas: 3, espEscoras: 1, tipoEscora: 'madeira',
  pesoKg: 250, dias: 28
};

/**
 * compacto = true: usado dentro da aba Lajes, onde vão e tipo já vêm do formulário de lá.
 */
export function montarSimLaje(root, { estado = form, compacto = false } = {}) {
  const f = estado;
  root.innerHTML = compacto
    ? `<h2 class="card-title">Veja a laje trabalhando</h2><div class="stack" data-controles></div><div class="stack" data-palco></div>`
    : `<div class="module-grid">
         <section class="card stack no-print"><h2 class="card-title">Monte a laje e veja o que acontece</h2><div class="stack" data-controles></div></section>
         <section class="stack"><div class="card stack" data-palco></div><div class="card" data-dicas></div></section>
       </div>`;

  const $ = sel => root.querySelector(sel);
  const palco = $('[data-palco]');
  palco.innerHTML = `
    <div class="sim-selo-host"></div>
    <div class="sim-palco"></div>
    <div class="sim-medidor-host"></div>
    <button type="button" class="btn btn-accent btn-block sim-testar"></button>`;
  const selo = criarSelo($('.sim-selo-host'));
  const anim = criarAnimLaje($('.sim-palco'));
  const botao = $('.sim-testar');
  let medidor = null;
  let faseMedidor = '';
  let lim = null;
  let cancelar = null;
  let testou = false;

  const molhada = () => f.fase === 'concretagem';
  const virg = v => String(v).replace('.', ',');
  const textos = {
    vao: () => fmtM(f.vao),
    ly: () => fmtM(f.ly),
    espMacicaCm: () => `${f.espMacicaCm} cm`,
    linhas: () => (f.linhas === 0 ? 'nenhuma' : String(f.linhas)),
    espEscoras: () => `${f.espEscoras.toFixed(1).replace('.', ',')} m`,
    pesoKg: () => `${f.pesoKg} kg por m²`,
    dias: () => `${f.dias} ${f.dias === 1 ? 'dia' : 'dias'}`
  };

  function desenharControles() {
    const macica = f.tipo === 'macica';
    const geometria = `
      <div class="row-2">
        ${seletor({ id: 'sl-tipo', rotulo: 'Tipo de laje', valor: f.tipo, opcoes: [['trelicada', 'Treliçada (vigota)'], ['macica', 'Maciça']] })}
        ${macica ? '' : seletor({ id: 'sl-modeloH', rotulo: 'Altura', valor: f.modeloH, opcoes: Object.keys(PERFIS_TRELICADA).map(k => [k, `${k} + capa ${PERFIS_TRELICADA[k].capaMinCm} cm`]) })}
      </div>
      ${deslizante({ id: 'sl-vao', rotulo: macica ? 'Lado menor do cômodo' : 'Vão da vigota', min: 1.5, max: 9, passo: 0.1, valor: f.vao, texto: textos.vao() })}
      ${macica ? deslizante({ id: 'sl-ly', rotulo: 'Lado maior do cômodo', min: 1.5, max: 12, passo: 0.1, valor: f.ly, texto: textos.ly() })
        + deslizante({ id: 'sl-espMacicaCm', rotulo: 'Espessura da laje', min: 8, max: 25, passo: 1, valor: f.espMacicaCm, texto: textos.espMacicaCm() }) : ''}`;

    const deConcretagem = `
      ${deslizante({ id: 'sl-linhas', rotulo: 'Linhas de escora', min: 0, max: 8, passo: 1, valor: f.linhas, texto: textos.linhas() })}
      ${deslizante({ id: 'sl-espEscoras', rotulo: 'Distância entre escoras na linha', min: 0.5, max: 2.5, passo: 0.1, valor: f.espEscoras, texto: textos.espEscoras() })}
      ${seletor({ id: 'sl-tipoEscora', rotulo: 'Tipo de escora', valor: f.tipoEscora, opcoes: Object.entries(ESCORAS).map(([k, e]) => [k, `${e.nome} — até ${e.cargaKg} kg`]) })}
      <button type="button" id="sl-certo" class="btn btn-primary btn-block">✓ Colocar as escoras certas</button>`;

    const dePronta = `
      ${deslizante({ id: 'sl-pesoKg', rotulo: 'Peso em cima da laje', min: 0, max: 1500, passo: 25, valor: f.pesoKg, texto: textos.pesoKg() })}
      <div class="sim-chips">${USOS.map(([kg, nome]) => `<button type="button" class="btn btn-secondary btn-sm" data-uso="${kg}">${nome}</button>`).join('')}</div>
      ${deslizante({ id: 'sl-dias', rotulo: 'Tirar as escoras depois de', min: 1, max: 28, passo: 1, valor: f.dias, texto: textos.dias() })}
      ${macica ? seletor({ id: 'sl-ferroMacica', rotulo: 'Ferro da laje (nos dois sentidos)', valor: f.ferroMacica, opcoes: FERROS_MACICA.map(x => [x.id, `${virg(x.mm)} mm a cada ${x.esp} cm`]) }) : ''}
      ${compacto ? '' : '<button type="button" id="sl-certo" class="btn btn-primary btn-block">✓ Escolher a laje certa</button>'}`;

    $('[data-controles]').innerHTML = `
      <div class="mode-switch sim-troca" role="group" aria-label="Momento da obra">
        <button type="button" class="mode-btn ${molhada() ? 'active' : ''}" data-fase="concretagem">Na hora de concretar</button>
        <button type="button" class="mode-btn ${molhada() ? '' : 'active'}" data-fase="pronta">Depois de tirar as escoras</button>
      </div>
      ${compacto ? '' : geometria}
      ${molhada() ? deConcretagem : dePronta}`;

    for (const chave of Object.keys(textos)) {
      const input = $(`#sl-${chave}`);
      input?.addEventListener('input', () => {
        f[chave] = Number(input.value);
        if (f.tipo === 'macica' && f.ly < f.vao && (chave === 'vao' || chave === 'ly')) {
          const outro = chave === 'vao' ? 'ly' : 'vao';
          f[outro] = f[chave];
          $(`#sl-${outro}`).value = f[outro];
          $(`#sl-${outro}-v`).textContent = textos[outro]();
        }
        $(`#sl-${chave}-v`).textContent = textos[chave]();
        atualizar();
      });
    }
    for (const chave of ['tipo', 'modeloH', 'tipoEscora', 'ferroMacica']) {
      $(`#sl-${chave}`)?.addEventListener('change', e => {
        f[chave] = e.target.value;
        if (chave === 'modeloH') f.capaCm = PERFIS_TRELICADA[f.modeloH].capaMinCm;
        if (chave === 'tipo') {
          f.ly = Math.max(f.ly, f.vao);
          desenharControles();
        }
        atualizar();
      });
    }
    root.querySelectorAll('[data-fase]').forEach(b => b.addEventListener('click', () => {
      f.fase = b.dataset.fase;
      desenharControles();
      atualizar();
    }));
    root.querySelectorAll('[data-uso]').forEach(b => b.addEventListener('click', () => {
      f.pesoKg = Number(b.dataset.uso);
      desenharControles();
      atualizar();
    }));
    $('#sl-certo')?.addEventListener('click', () => {
      if (molhada()) Object.assign(f, escorasCertas(f));
      else {
        const certa = lajeCerta(f, f.pesoKg / 100);
        if (!certa) {
          selo('risco', { titulo: 'NÃO TEM LAJE COMUM PARA ISSO', texto: 'Vão grande demais para esse peso. Coloque uma viga no meio do vão e chame um engenheiro.' });
          return;
        }
        Object.assign(f, certa, { dias: 28 });
      }
      desenharControles();
      atualizar();
    });
  }

  function pintarConcretagem(linhas) {
    const p = { ...f, linhas };
    const sit = situacaoConcretagem(p);
    anim.atualizar({
      fase: 'concretagem', tipo: f.tipo, linhas, vao: f.vao, alturaCm: alturaLajeCm(f), estado: sit.estado,
      uso: sit.usoVao ** 2 * 0.8, usoEscora: sit.usoEscora, usoFlecha: sit.usoVao ** 2 * 0.9,
      ruptura: sit.usoVao / 1.65, carga: 1,
      titulo: linhas === 0 ? 'Concreto molhado sem escora' : `${fmtM(sit.dist)} entre as linhas de escora`
    });
    medidor.valor(sit.dist);
    selo(sit.estado, explicarConcretagem(sit, p));
  }

  function pintarPronta(q) {
    const sit = situacaoLajePronta(lim, q);
    anim.atualizar({
      fase: 'pronta', tipo: f.tipo, linhas: 0, vao: f.vao, alturaCm: alturaLajeCm(f), estado: sit.estado,
      uso: sit.uso, usoEscora: 0, usoFlecha: sit.usoFlecha, ruptura: sit.ruptura, carga: q / 12,
      titulo: `Peso em cima: ${Math.round(q * 100).toLocaleString('pt-BR')} kg por m²`
    });
    medidor.valor(q);
    selo(sit.estado, explicarLajePronta(sit, lim));
  }

  const pintarAtual = () => (molhada() ? pintarConcretagem(f.linhas) : pintarPronta(f.pesoKg / 100));

  function parar() {
    cancelar?.();
    cancelar = null;
    if (testou) botao.textContent = '↺ Voltar como estava';
    else botao.textContent = molhada() ? '▶ Ver o que acontece tirando escoras' : '▶ Testar: ir pondo peso até quebrar';
  }

  function atualizar() {
    testou = false;
    parar();
    if (faseMedidor !== f.fase) {
      faseMedidor = f.fase;
      medidor = criarMedidor($('.sim-medidor-host'), molhada()
        ? { titulo: 'Distância sem apoio (entre as linhas de escora)', rotulos: ['Certo até', 'No limite até', 'Cai perto de'] }
        : { titulo: 'Peso em cima da laje (por m²)', rotulos: ['Tranquilo até', 'Máximo permitido', 'Quebra perto de'] });
    }
    if (molhada()) {
      medidor.marcos(situacaoConcretagem(f).marcos, fmtM);
    } else {
      lim = limitesLajePronta(f);
      medidor.marcos(lim.marcos, v => fmtKg(v * 100));
    }
    pintarAtual();
  }

  botao.addEventListener('click', () => {
    if (cancelar || testou) {
      atualizar();
      return;
    }
    botao.textContent = '■ Parar o teste';
    anim.reiniciar();
    const fim = () => { testou = true; parar(); };
    if (molhada()) {
      const inicio = Math.max(1, escorasCertas(f).linhas);
      let ultimo = null;
      cancelar = rampa(root, 1.6 * (inicio + 1), t => {
        const linhas = Math.max(0, inicio - Math.floor(t * (inicio + 1)));
        if (linhas !== ultimo) pintarConcretagem(ultimo = linhas);
      }, fim);
    } else {
      const maximo = lim.marcos.colapso * 1.03 + 0.1;
      cancelar = rampa(root, 7, t => pintarPronta(maximo * t), fim);
    }
  });

  const dicas = $('[data-dicas]');
  if (dicas) {
    dicas.innerHTML = `
      <h2 class="card-title">O que nunca esquecer na laje</h2>
      <ul class="tip-list">
        <li><strong>Escora em chão firme:</strong> embaixo de cada uma vai uma tábua e cunha. Em terra solta ela afunda e a laje desce junto.</li>
        <li><strong>Meio um pouco mais alto:</strong> deixe uma leve subida no meio (contraflecha). Ela desaparece quando a laje recebe peso.</li>
        <li><strong>Tirar do meio para as pontas:</strong> depois de 21 a 28 dias, nunca tudo de uma vez.</li>
        <li><strong>Quem manda é o fabricante:</strong> estes limites são regra prática de obra. Confira a tabela de vãos e de escoramento que vem com a laje.</li>
      </ul>`;
  }

  desenharControles();
  atualizar();
}

/* ---------- Aba Lajes: usa a laje que está no formulário de lá ---------- */

const compacto = { ...form };

export function montarLajeCalculada(host, res) {
  const e = res.entrada;
  const mudou = compacto.vao !== e.vaoVigotaM || compacto.tipo !== e.tipo;
  Object.assign(compacto, {
    tipo: e.tipo, modeloH: e.modeloH, enchimento: e.enchimento, capaCm: e.capaCm,
    espMacicaCm: e.espMacicaCm, vao: e.vaoVigotaM, ly: e.comprimentoFaixaM, fck: e.fck
  });
  if (mudou) compacto.linhas = res.escoramento.linhasEscoras;
  montarSimLaje(host, { estado: compacto, compacto: true });
}
