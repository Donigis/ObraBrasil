import { montarSimViga } from './simVigaPainel.js';
import { montarSimLaje } from './simLajePainel.js';
import { montarSimTravamento } from './simTravamentoPainel.js';
import { montarSimColuna } from './simColunaPainel.js';
import { montarSimTelhado } from './simTelhadoPainel.js';
import { montarSimSapata } from './simSapataPainel.js';
import { montarSimMuro } from './simMuroPainel.js';

const ASSUNTOS = [
  ['viga', 'Viga', montarSimViga],
  ['coluna', 'Coluna', montarSimColuna],
  ['laje', 'Laje e escoras', montarSimLaje],
  ['travamento', 'Ferro cruzando os trilhos', montarSimTravamento],
  ['telhado', 'Telhado', montarSimTelhado],
  ['sapata', 'Sapata', montarSimSapata],
  ['muro', 'Muro de arrimo', montarSimMuro]
];

let qual = 'viga';

export function mountViewSimulador(container) {
  container.innerHTML = `
    <div class="stack">
      <div class="card no-print" style="padding: 10px 14px;">
        <p class="sim-pergunta" id="sim-pergunta">O que você quer ver se aguenta?</p>
        <div class="mode-switch sim-troca" role="group" aria-labelledby="sim-pergunta">
          ${ASSUNTOS.map(([id, nome]) => `<button type="button" class="mode-btn ${qual === id ? 'active' : ''}" data-qual="${id}" aria-pressed="${qual === id}">${nome}</button>`).join('')}
        </div>
      </div>
      <div id="sim-corpo"></div>
    </div>`;

  container.querySelectorAll('[data-qual]').forEach(b => b.addEventListener('click', () => {
    qual = b.dataset.qual;
    mountViewSimulador(container);
  }));

  ASSUNTOS.find(([id]) => id === qual)[2](container.querySelector('#sim-corpo'));
}
