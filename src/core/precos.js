import { PRECOS_PADRAO } from './constants.js';
import { dbGetAll } from './storage.js';

/**
 * Catálogo completo de preços de referência (unifica Fases 1, 2 e 3).
 * Todos os valores podem ser editados pelo usuário e salvos offline no IndexedDB.
 */
const CATALOGO_PRECOS_EXTRA = {
  ...PRECOS_PADRAO,
  laje_trelicada_m2:   { nome: 'Kit Laje Treliçada (Vigota + Enchimento)', un: 'm²', preco: 68.0 },
  malha_pop_painel:    { nome: 'Malha POP (Painel 2×3m)', un: 'un', preco: 72.0 },
  impermeabilizante_kg:{ nome: 'Impermeabilizante Argamassa Polimérica', un: 'kg', preco: 6.5 },
  cal_saco_20kg:       { nome: 'Cal Hidratada 20kg', un: 'sc', preco: 19.0 },
  tijolo_baiano_8_un:  { nome: 'Tijolo Baiano 8 Furos', un: 'un', preco: 1.15 },
  tijolo_baiano_9_un:  { nome: 'Tijolo Baiano 9 Furos', un: 'un', preco: 1.45 },
  bloco_concreto_un:   { nome: 'Bloco de Concreto Vedação 14×19×39', un: 'un', preco: 4.50 },
  bloco_estrutural_un: { nome: 'Bloco Estrutural Concreto 14×19×39', un: 'un', preco: 5.80 },
  telha_ceramica_un:   { nome: 'Telha Cerâmica (Romana/Portuguesa)', un: 'un', preco: 3.40 },
  telha_colonial_un:   { nome: 'Telha Cerâmica Colonial (capa e bica)', un: 'un', preco: 2.50 },
  telha_fibrocimento_un:{ nome: 'Telha Fibrocimento 6mm (2,44×1,10m)', un: 'un', preco: 64.0 },
  telha_metalica_m2:   { nome: 'Telha Metálica / Sanduíche', un: 'm²', preco: 95.0 },
  piso_m2:             { nome: 'Piso / Porcelanato', un: 'm²', preco: 69.0 },
  argamassa_colante_sc:{ nome: 'Argamassa Colante 20kg', un: 'sc', preco: 29.0 },
  rejunte_kg:          { nome: 'Rejunte Flexível', un: 'kg', preco: 9.50 },
  tinta_litro:         { nome: 'Tinta Acrílica Premium (por Litro)', un: 'L', preco: 26.0 },
  selador_litro:       { nome: 'Selador Acrílico (por Litro)', un: 'L', preco: 11.0 },
  cumeeira_ceramica_un:{ nome: 'Cumeeira Cerâmica', un: 'un', preco: 6.50 },
  cumeeira_fibro_un:   { nome: 'Cumeeira Fibrocimento (1,10m)', un: 'un', preco: 48.0 },
  cumeeira_metalica_m: { nome: 'Cumeeira Metálica', un: 'm', preco: 42.0 }
};

export async function carregarMapaPrecos() {
  const salvos = await dbGetAll('precos');
  const mapa = {};
  for (const [cod, info] of Object.entries(CATALOGO_PRECOS_EXTRA)) {
    mapa[cod] = { codigo: cod, ...info };
  }
  for (const s of salvos) {
    mapa[s.codigo] = {
      ...(mapa[s.codigo] || { codigo: s.codigo, nome: s.nome || s.codigo, un: s.un || 'un' }),
      preco: Number(s.preco) || 0
    };
  }
  return mapa;
}
