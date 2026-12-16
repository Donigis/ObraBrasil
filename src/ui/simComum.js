import { movimentoReduzido } from '../svg/animCore.js';

/**
 * Peças de tela usadas pelos dois simuladores (viga e laje): selo, medidor, controles e teste de carga.
 */

const ICONE = { ok: '✓', limite: '!', risco: '✕', colapso: '✕' };

export const fmtKg = v => `${(Math.round(v / 10) * 10).toLocaleString('pt-BR')} kg`;
export const fmtM = v => `${v.toFixed(2).replace('.', ',')} m`;

export function criarSelo(host) {
  host.innerHTML = '<div class="sim-selo" role="status" aria-live="polite"><span class="sim-selo-icone" aria-hidden="true"></span><div><strong></strong><p></p></div></div>';
  const raiz = host.firstElementChild;
  const icone = raiz.querySelector('.sim-selo-icone');
  const titulo = raiz.querySelector('strong');
  const texto = raiz.querySelector('p');
  return (estado, info) => {
    raiz.dataset.estado = estado;
    icone.textContent = ICONE[estado];
    if (titulo.textContent !== info.titulo) titulo.textContent = info.titulo;
    if (texto.textContent !== info.texto) texto.textContent = info.texto;
  };
}

/** Barra verde / amarela / laranja / vermelha com a agulha na situação atual. */
export function criarMedidor(host, { titulo, rotulos }) {
  host.innerHTML = `
    <div class="sim-medidor">
      <div class="sim-medidor-titulo">${titulo}</div>
      <div class="sim-medidor-trilho">
        <i data-z="ok"></i><i data-z="limite"></i><i data-z="risco"></i><i data-z="colapso"></i>
        <b class="sim-agulha"></b>
      </div>
      <ul class="sim-medidor-legenda">
        <li data-z="ok"><span>${rotulos[0]}</span><strong></strong></li>
        <li data-z="limite"><span>${rotulos[1]}</span><strong></strong></li>
        <li data-z="colapso"><span>${rotulos[2]}</span><strong></strong></li>
      </ul>
    </div>`;
  const zonas = [...host.querySelectorAll('.sim-medidor-trilho i')];
  const agulha = host.querySelector('.sim-agulha');
  const numeros = [...host.querySelectorAll('.sim-medidor-legenda strong')];

  return {
    marcos({ folga, seguro, colapso }, fmt) {
      const max = Math.max(colapso * 1.25, 0.01);
      this.max = max;
      [folga, seguro - folga, colapso - seguro, max - colapso].forEach((v, i) => {
        zonas[i].style.width = `${(Math.max(0, v) / max) * 100}%`;
      });
      numeros[0].textContent = folga > 0 ? fmt(folga) : 'reprovada';
      numeros[1].textContent = seguro > 0 ? fmt(seguro) : 'reprovada';
      numeros[2].textContent = fmt(colapso);
    },
    valor(v) {
      agulha.style.left = `${Math.min(99.4, (v / this.max) * 100)}%`;
    },
    max: 1
  };
}

export function deslizante({ id, rotulo, min, max, passo, valor, texto }) {
  return `
    <div class="field sim-campo">
      <label for="${id}"><span>${rotulo}</span><output id="${id}-v" for="${id}">${texto}</output></label>
      <input id="${id}" class="sim-range" type="range" min="${min}" max="${max}" step="${passo}" value="${valor}" />
    </div>`;
}

export function seletor({ id, rotulo, opcoes, valor }) {
  return `
    <div class="field">
      <label for="${id}">${rotulo}</label>
      <select id="${id}" class="select">
        ${opcoes.map(([v, nome]) => `<option value="${v}" ${String(v) === String(valor) ? 'selected' : ''}>${nome}</option>`).join('')}
      </select>
    </div>`;
}

/** Roda t de 0 a 1 na duração pedida. Devolve a função que cancela. */
export function rampa(elemento, segundos, aoMudar, aoFim) {
  if (movimentoReduzido()) {
    aoMudar(1);
    aoFim();
    return () => {};
  }
  let vivo = true;
  const inicio = performance.now();
  const passo = agora => {
    if (!vivo || !elemento.isConnected) return;
    const t = Math.min(1, (agora - inicio) / (segundos * 1000));
    aoMudar(t);
    if (t < 1) requestAnimationFrame(passo);
    else aoFim();
  };
  requestAnimationFrame(passo);
  return () => { vivo = false; };
}
