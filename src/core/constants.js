/**
 * Tabelas de referência NBR 6118:2023, NBR 6120:2019 e bitolas comerciais brasileiras.
 */

export const NBR6118 = {
  GAMMA_C: 1.4,
  GAMMA_S: 1.15,
  GAMMA_F: 1.4,
  ALPHA_C: 0.85,
  LAMBDA: 0.8,
  XD_LIMITE_DUCTIL: 0.45, // fck <= 50 MPa
  XD_DOMINIO_2_3: 0.259,
  XD_DOMINIO_3_4: 0.628,
  PESO_ESP_CONCRETO: 25.0, // kN/m3
  COMPRIMENTO_BARRA_COMERCIAL: 12.0, // metros
  RHO_MIN: {
    20: 0.0015,
    25: 0.0015,
    30: 0.0015,
    35: 0.00164,
    40: 0.00179
  },
  COBRIMENTO_VIGA_CM: {
    1: { cm: 2.5, nome: 'CAA I — Rural / Ambiente seco interno' },
    2: { cm: 3.0, nome: 'CAA II — Urbana (residencial padrão)' },
    3: { cm: 4.0, nome: 'CAA III — Marinha ou Industrial' },
    4: { cm: 5.0, nome: 'CAA IV — Respingos de maré / Química' }
  }
};

/** Concreto mínimo para peça com ferro, pelo ambiente (NBR 6118, Tabela 7.1). */
export const FCK_MINIMO_CAA = { 1: 20, 2: 25, 3: 30, 4: 40 };

/** Aviso de concreto fraco para o ambiente. Sem informar a classe, vale a urbana (CAA II). */
export function alertaFckMinimo(fck, caa = 2) {
  const minimo = FCK_MINIMO_CAA[caa] || 25;
  if (fck >= minimo) return null;
  const lugar = { 2: 'na cidade', 3: 'perto do mar ou de indústria', 4: 'com respingo de maré ou produto químico' }[caa] || 'nesse local';
  return {
    nivel: 'warn',
    pedreiro: `Concreto de ${fck} MPa é fraco para peça com ferro ${lugar}: com os anos o ferro enferruja e estoura o concreto. O mínimo da norma aí é ${minimo} MPa.`,
    tecnico: `fck = ${fck} MPa abaixo do mínimo de durabilidade C${minimo} para CAA ${['', 'I', 'II', 'III', 'IV'][caa]} (NBR 6118, Tabela 7.1). C20 só em CAA I.`
  };
}

export const BITOLAS_ACO = [
  { mm: 5.0, pol: '3/16"', areaCm2: 0.196, pesoKgM: 0.154, tipo: 'CA-60' },
  { mm: 6.3, pol: '1/4"',  areaCm2: 0.312, pesoKgM: 0.245, tipo: 'CA-50' },
  { mm: 8.0, pol: '5/16"', areaCm2: 0.503, pesoKgM: 0.395, tipo: 'CA-50' },
  { mm: 10.0, pol: '3/8"', areaCm2: 0.785, pesoKgM: 0.617, tipo: 'CA-50' },
  { mm: 12.5, pol: '1/2"', areaCm2: 1.227, pesoKgM: 0.963, tipo: 'CA-50' },
  { mm: 16.0, pol: '5/8"', areaCm2: 2.011, pesoKgM: 1.578, tipo: 'CA-50' },
  { mm: 20.0, pol: '3/4"', areaCm2: 3.142, pesoKgM: 2.466, tipo: 'CA-50' },
  { mm: 25.0, pol: '1"',   areaCm2: 4.909, pesoKgM: 3.853, tipo: 'CA-50' }
];

export const BITOLAS_LONGITUDINAIS = BITOLAS_ACO.filter(b => b.mm >= 8.0);
export const BITOLAS_ESTRIBO = BITOLAS_ACO.filter(b => b.mm === 5.0 || b.mm === 6.3);

export const CARGAS_PRESET_OBRA = [
  {
    id: 'cobertura',
    label: 'Só telhado / cobertura leve (sem parede em cima)',
    qKnM: 4.5,
    detalhe: 'Telha cerâmica/fibrocimento + estrutura de madeira/aço (~4,5 kN/m)'
  },
  {
    id: 'parede_3m',
    label: 'Viga que segura parede de alvenaria (3m de altura)',
    qKnM: 11.0,
    detalhe: 'Parede de tijolo furado rebocada (~6 kN/m) + folga para o telhado apoiado nela (~5 kN/m)'
  },
  {
    id: 'laje_sem_parede',
    label: 'Viga que segura laje residencial (sem parede em cima)',
    qKnM: 12.5,
    detalhe: 'Faixa de influência ~2,5m de laje + revestimento + sobrecarga (~12,5 kN/m)'
  },
  {
    id: 'laje_parede',
    label: 'Viga que segura laje + parede de 3m (padrão sobrado)',
    qKnM: 22.0,
    detalhe: 'Laje residencial + parede de alvenaria no pavimento superior (~22,0 kN/m)'
  },
  {
    id: 'pesada',
    label: 'Viga pesada (laje grande + parede + caixa d\'água / carga alta)',
    qKnM: 35.0,
    detalhe: 'Situação de carregamento elevado (~35,0 kN/m)'
  }
];

export const TRACO_RESUMO_FCK = {
  20: {
    tituloPedreiro: 'Concreto Simples (20 MPa — zona rural ou ambiente seco)',
    latas18L: '1 saco cimento (50kg) : 5 latas areia : 6,5 latas brita 1 : 1,6 lata água (29L)',
    consumoSacosM3: 6.2
  },
  25: {
    tituloPedreiro: 'Concreto Forte para Vigas e Lajes (25 MPa)',
    latas18L: '1 saco cimento (50kg) : 4 latas areia : 5,5 latas brita 1 : 1,45 lata água (26L)',
    consumoSacosM3: 7.0
  },
  30: {
    tituloPedreiro: 'Concreto Estrutural Pesado (30 MPa)',
    latas18L: '1 saco cimento (50kg) : 3,5 latas areia : 4,5 latas brita 1 : 1,35 lata água (24L)',
    consumoSacosM3: 8.0
  },
  35: {
    tituloPedreiro: 'Concreto Alta Resistência (35 MPa — recomenda-se Usinado)',
    latas18L: '1 saco cimento (50kg) : 3 latas areia : 4 latas brita 1 : 1,25 lata água (22,5L)',
    consumoSacosM3: 9.0
  },
  40: {
    tituloPedreiro: 'Concreto Especial (40 MPa — obrigatório Usinado com controle)',
    latas18L: 'Dosagem em central de concreto (usinado com controle tecnológico)',
    consumoSacosM3: 10.0
  }
};

export const PRECOS_PADRAO = {
  cimento_saco: { nome: 'Cimento CP-II 50kg', un: 'sc', preco: 38.0 },
  areia_m3: { nome: 'Areia Média Lavada', un: 'm³', preco: 145.0 },
  brita_m3: { nome: 'Brita 1', un: 'm³', preco: 155.0 },
  concreto_usinado_m3: { nome: 'Concreto Usinado Bombeado', un: 'm³', preco: 490.0 },
  aco_5_0: { nome: 'Barra CA-60 5.0mm (12m)', un: 'barra', preco: 16.5 },
  aco_6_3: { nome: 'Barra CA-50 6.3mm (12m)', un: 'barra', preco: 26.0 },
  aco_8_0: { nome: 'Barra CA-50 8.0mm (12m)', un: 'barra', preco: 39.0 },
  aco_10_0: { nome: 'Barra CA-50 10.0mm (12m)', un: 'barra', preco: 58.0 },
  aco_12_5: { nome: 'Barra CA-50 12.5mm (12m)', un: 'barra', preco: 89.0 },
  aco_16_0: { nome: 'Barra CA-50 16.0mm (12m)', un: 'barra', preco: 148.0 },
  aco_20_0: { nome: 'Barra CA-50 20.0mm (12m)', un: 'barra', preco: 235.0 },
  aco_25_0: { nome: 'Barra CA-50 25.0mm (12m)', un: 'barra', preco: 365.0 },
  arame_recozido_kg: { nome: 'Arame Recozido nº 18', un: 'kg', preco: 18.0 },
  prego_kg: { nome: 'Prego 17x27 c/ cabeça', un: 'kg', preco: 22.0 },
  tabua_forma_m2: { nome: 'Madeirite / Tábuas p/ Caixaria', un: 'm²', preco: 48.0 }
};