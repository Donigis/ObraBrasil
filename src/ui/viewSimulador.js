import { montarSimViga } from './simVigaPainel.js';
import { montarSimLaje } from './simLajePainel.js';

let qual = 'viga'; // 'viga' | 'laje'

export function mountViewSimulador(container) {
  container.innerHTML = `
    <div class="stack">
      <div class="card no-print" style="padding: 10px 14px;">
        <div class="mode-switch sim-troca" role="group" aria-label="O que simular">
          <button type="button" class="mode-btn ${qual === 'viga' ? 'active' : ''}" data-qual="viga">Viga aguenta?</button>
          <button type="button" class="mode-btn ${qual === 'laje' ? 'active' : ''}" data-qual="laje">Laje e escoras aguentam?</button>
        </div>
      </div>
      <div id="sim-corpo"></div>
    </div>`;

  container.querySelectorAll('[data-qual]').forEach(b => b.addEventListener('click', () => {
    qual = b.dataset.qual;
    mountViewSimulador(container);
  }));

  const corpo = container.querySelector('#sim-corpo');
  if (qual === 'viga') montarSimViga(corpo);
  else montarSimLaje(corpo);
}
