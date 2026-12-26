/**
 * No celular os campos ficam em cima e o resultado embaixo, às vezes longe.
 * Este botão flutuante leva de um para o outro com um toque.
 */
export function ligarAtalhoResultado(main, cabecalho) {
  const botao = document.createElement('button');
  botao.type = 'button';
  botao.className = 'atalho-resultado no-print';
  botao.hidden = true;
  document.getElementById('app-shell').appendChild(botao);

  let destino = null;
  let marcado = false;
  let maiorAltura = window.innerHeight;
  let largura = window.innerWidth;

  function atualizar() {
    marcado = false;
    // Tela virada: recomeça a medir. Teclado aberto: a tela encolhe e a barra sai da frente
    if (window.innerWidth !== largura) {
      largura = window.innerWidth;
      maiorAltura = window.innerHeight;
    }
    maiorAltura = Math.max(maiorAltura, window.innerHeight);
    document.body.classList.toggle('teclado-aberto', window.innerHeight < maiorAltura * 0.75);

    const partes = main.querySelector('.module-grid')?.children;
    destino = null;
    if (partes?.length === 2 && getComputedStyle(partes[0].parentElement).gridTemplateColumns.split(' ').length === 1) {
      const topo = partes[1].getBoundingClientRect().top;
      if (topo > window.innerHeight * 0.7) {
        destino = partes[1];
        botao.textContent = '↓ Ver resultado';
      } else if (topo < window.innerHeight * 0.3) {
        destino = partes[0];
        botao.textContent = '↑ Mudar os números';
      }
    }
    botao.hidden = !destino;
  }
  const agendar = () => {
    if (marcado) return;
    marcado = true;
    requestAnimationFrame(atualizar);
  };

  botao.addEventListener('click', () => {
    atualizar(); // a tela pode ter mudado desde a última medida
    if (!destino) return;
    window.scrollBy(0, destino.getBoundingClientRect().top - cabecalho.offsetHeight - 10);
    atualizar();
  });
  window.addEventListener('scroll', agendar, { passive: true });
  window.addEventListener('resize', agendar);
  new MutationObserver(agendar).observe(main, { childList: true, subtree: true });
}
