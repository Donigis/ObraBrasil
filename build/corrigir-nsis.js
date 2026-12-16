/**
 * Roda antes do electron-builder (npm run electron:dist).
 *
 * O modelo de instalador do electron-builder 25 copia 16 KB a partir de um texto curto
 * devolvido pelo Windows. Quando a memória logo depois não existe, o instalador fecha
 * sozinho com erro 0xC0000005 (acontece de vez em quando, em qualquer computador).
 * A troca abaixo lê só até o fim do texto.
 */
const fs = require('fs');
const path = require('path');

const arquivo = path.join(__dirname, '../node_modules/app-builder-lib/templates/nsis/multiUser.nsh');
const errado = "System::Call '*$2(&w${NSIS_MAX_STRLEN} .s)'";
const certo = "System::Call 'KERNEL32::lstrcpynW(w .s, p r2, i ${NSIS_MAX_STRLEN})p'";

const texto = fs.readFileSync(arquivo, 'utf8');
if (texto.includes(errado)) {
  fs.writeFileSync(arquivo, texto.replace(errado, () => certo));
  console.log('Instalador: correção do erro 0xC0000005 aplicada.');
} else if (texto.includes(certo)) {
  console.log('Instalador: correção do erro 0xC0000005 já estava aplicada.');
} else {
  console.warn('Instalador: o modelo do electron-builder mudou; confira se build/corrigir-nsis.js ainda é necessário.');
}
