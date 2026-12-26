import { Capacitor, registerPlugin } from '@capacitor/core';

/**
 * Imprimir e salvar arquivo em qualquer aparelho.
 * No Android a página sozinha não faz nenhum dos dois: quem faz é o AparelhoPlugin.java (pasta android-nativo).
 */
const noApk = Capacitor.isNativePlatform();
const Aparelho = noApk ? registerPlugin('Aparelho') : null;

let imprimindoNoApk = false;

/**
 * Roda `antes` ao abrir a impressão e `depois` só quando ela termina de verdade.
 * No Android a folha é desenhada de novo a cada troca de papel, então o aviso do navegador é ignorado
 * enquanto a tela de impressão estiver aberta.
 */
export function aoImprimir(antes, depois) {
  window.addEventListener('beforeprint', antes);
  window.addEventListener('afterprint', () => { if (!imprimindoNoApk) depois(); });
}

export async function imprimir(nome = 'ObraMaster PRO') {
  if (!noApk) return window.print();
  if (imprimindoNoApk) return;
  imprimindoNoApk = true;
  window.dispatchEvent(new Event('beforeprint'));
  try {
    await Aparelho.imprimir({ nome });
  } finally {
    imprimindoNoApk = false;
    window.dispatchEvent(new Event('afterprint'));
  }
}

/** Devolve false se a pessoa desistiu de salvar. */
export async function salvarArquivo(nome, texto, tipo = 'application/json') {
  if (noApk) {
    // Em dois passos: o Android fecha o aplicativo se o texto grande for junto com o pedido do local
    const { uri } = await Aparelho.escolherLocal({ nome, tipo });
    if (!uri) return false;
    await Aparelho.gravar({ uri, texto });
    return true;
  }
  const url = URL.createObjectURL(new Blob([texto], { type: tipo }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  a.click();
  URL.revokeObjectURL(url);
  return true;
}
