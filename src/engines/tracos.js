/**
 * Calculadora de Traços de Concreto (15 a 35 MPa + Magro) e Argamassas de Obra.
 * Conversão exata por saco de cimento (50 kg) em:
 * - Latas de 18 L
 * - Padiolas de obra de 36 L (35×45×23 cm = 2 latas)
 * - Carrinhos de mão de 54 L (= 3 latas)
 * - Quilos (kg) + Fator Água/Cimento (a/c)
 */

export const TABELA_TRACOS = {
  // CONCRETOS
  conc_magro: {
    categoria: 'concreto',
    nome: 'Concreto Magro / Lastro (10 MPa)',
    uso: 'Base do piso em cima da terra, fundo de vala de sapatas e baldrames',
    fck: 10,
    acBase: 0.72,
    sacosPorM3: 4.0,
    latasAreia: 8.5,
    latasBrita: 11.5,
    latasCal: 0,
    rendimentoSacoL: 250
  },
  conc_15: {
    categoria: 'concreto',
    nome: 'Concreto 15 MPa (Calçadas / Muros leves)',
    uso: 'Calçadas, contrapisos armados simples e muros baixos',
    fck: 15,
    acBase: 0.65,
    sacosPorM3: 5.4,
    latasAreia: 6.0,
    latasBrita: 7.5,
    latasCal: 0,
    rendimentoSacoL: 185
  },
  conc_20: {
    categoria: 'concreto',
    nome: 'Concreto 20 MPa (Estruturas Leves)',
    uso: 'Pisos, vergas e contra-vergas. Peça com ferro só em zona rural ou ambiente seco (CAA I); na cidade use 25 MPa',
    fck: 20,
    acBase: 0.58,
    sacosPorM3: 6.2,
    latasAreia: 5.0,
    latasBrita: 6.5,
    latasCal: 0,
    rendimentoSacoL: 160
  },
  conc_25: {
    categoria: 'concreto',
    nome: 'Concreto 25 MPa (Vigas, Pilares e Lajes)',
    uso: 'Padrão mínimo NBR 6118 para áreas urbanas (CAA II)',
    fck: 25,
    acBase: 0.52,
    sacosPorM3: 7.0,
    latasAreia: 4.0,
    latasBrita: 5.5,
    latasCal: 0,
    rendimentoSacoL: 143
  },
  conc_30: {
    categoria: 'concreto',
    nome: 'Concreto 30 MPa (Estrutural Pesado / Litoral)',
    uso: 'Sobrado com grandes vãos, garagens e zonas marinhas (CAA III)',
    fck: 30,
    acBase: 0.48,
    sacosPorM3: 8.0,
    latasAreia: 3.5,
    latasBrita: 4.5,
    latasCal: 0,
    rendimentoSacoL: 125
  },
  conc_35: {
    categoria: 'concreto',
    nome: 'Concreto 35 MPa (Alta Resistência)',
    uso: 'Pilares muito carregados (preferir concreto usinado)',
    fck: 35,
    acBase: 0.44,
    sacosPorM3: 9.0,
    latasAreia: 3.0,
    latasBrita: 4.0,
    latasCal: 0,
    rendimentoSacoL: 111
  },

  // ARGAMASSAS
  // Contrapiso: rendimento com areia úmida de obra e massa socada à mão.
  // sacosSinapi = consumo da tabela oficial (composições 87301, 87304 e 87307), que é mais folgado.
  arg_contrapiso_5: {
    categoria: 'argamassa',
    nome: 'Contrapiso Comum (Traço 1:5 Farofa)',
    uso: 'Quartos, salas e cozinha, com piso por cima (espessura 3 a 5 cm)',
    fck: null,
    acBase: 0.48,
    sacosPorM3: 6.8,
    sacosSinapi: 7.8,
    latasAreia: 10.0,
    latasBrita: 0,
    latasCal: 0,
    rendimentoSacoL: 147
  },
  arg_contrapiso_6: {
    categoria: 'argamassa',
    nome: 'Contrapiso Econômico (Traço 1:6 Farofa)',
    uso: 'Só onde passa pouco peso e vai piso por cima (esfarela se ficar aparente)',
    fck: null,
    acBase: 0.55,
    sacosPorM3: 5.9,
    sacosSinapi: 6.7,
    latasAreia: 12.0,
    latasBrita: 0,
    latasCal: 0,
    rendimentoSacoL: 170
  },
  arg_contrapiso: {
    categoria: 'argamassa',
    nome: 'Contrapiso Forte (Traço 1:4 Farofa)',
    uso: 'Banheiro, garagem e área externa (espessura 3 a 5 cm)',
    fck: null,
    acBase: 0.42,
    sacosPorM3: 8.0,
    sacosSinapi: 9.2,
    latasAreia: 8.0,
    latasBrita: 0,
    latasCal: 0,
    rendimentoSacoL: 125
  },
  arg_chapisco: {
    categoria: 'argamassa',
    nome: 'Chapisco Tradicional (Traço 1:3)',
    uso: 'Ponte de aderência em paredes e tetos (espessura ~0,5 cm)',
    fck: null,
    acBase: 0.68,
    sacosPorM3: 9.5,
    latasAreia: 6.0,
    latasBrita: 0,
    latasCal: 0,
    rendimentoSacoL: 105
  },
  arg_reboco: {
    categoria: 'argamassa',
    nome: 'Reboco / Emboço (Traço 1:2:9 com Cal)',
    uso: 'Revestimento de paredes internas e externas (espessura 2 a 2,5 cm)',
    fck: null,
    acBase: 0.85,
    sacosPorM3: 3.5,
    latasAreia: 18.0,
    latasBrita: 0,
    latasCal: 4.0,
    rendimentoSacoL: 285
  },
  arg_assentamento: {
    categoria: 'argamassa',
    nome: 'Assentamento de Tijolos/Blocos (Traço 1:2:8)',
    uso: 'Elevação de alvenaria de vedação (tijolo baiano ou bloco)',
    fck: null,
    acBase: 0.80,
    sacosPorM3: 4.0,
    latasAreia: 16.0,
    latasBrita: 0,
    latasCal: 4.0,
    rendimentoSacoL: 250
  }
};

/** Sacos inteiros para comprar. A perda já está na conta, então uma sobrinha (até 2%, no máximo 0,15 saco) não vira outro saco. */
export const sacosParaComprar = exato => Math.ceil(exato - Math.min(0.15, exato * 0.02));

/**
 * Cimento, areia e pedra de um volume de concreto, sempre pela TABELA_TRACOS,
 * para todas as abas darem a mesma compra. `forca` = fck em MPa ou 'magro'.
 */
export function comprasConcreto(volumeM3, forca) {
  // 40 MPa só se compra usinado; aqui vale como estimativa, com o mesmo volume de agregados do 35 MPa
  const t = forca === 40
    ? { sacosPorM3: 10, latasAreia: 2.7, latasBrita: 3.6 }
    : TABELA_TRACOS[`conc_${forca}`] || TABELA_TRACOS.conc_25;
  const sacosExato = volumeM3 * t.sacosPorM3;
  return {
    sacosExato,
    sacosCimento: sacosParaComprar(sacosExato),
    areiaM3: +((sacosExato * t.latasAreia * 18) / 1000).toFixed(2),
    britaM3: +((sacosExato * t.latasBrita * 18) / 1000).toFixed(2)
  };
}

export function calcularTraco(params) {
  const tracoId = TABELA_TRACOS[params.tracoId] ? params.tracoId : 'conc_25';
  const t = TABELA_TRACOS[tracoId];
  const modoVolume = params.modoVolume === 'area' ? 'area' : 'volume';
  const perdaPct = Math.max(0, Math.min(25, Number(params.perdaPct ?? 8) || 0));
  const areiaUmida = params.areiaUmida !== false;

  let volumeBaseM3 = Math.max(0.001, Number(params.volumeM3) || 1.0);
  if (modoVolume === 'area') {
    const area = Math.max(1, Number(params.areaM2) || 20);
    const espCm = Math.max(0.5, Number(params.espCm) || 3);
    volumeBaseM3 = area * (espCm / 100);
  }

  const volumeTotalM3 = volumeBaseM3 * (1 + perdaPct / 100);

  // Água exata por saco de 50kg (desconta ~2,5 L se a areia estiver úmida na obra)
  const aguaTeoricaL = t.acBase * 50;
  const descontoUmidadeL = areiaUmida ? Math.min(3.5, t.latasAreia * 0.45) : 0;
  const aguaPorSacoL = Math.max(14, +(aguaTeoricaL - descontoUmidadeL).toFixed(1));
  const latasAgua = +(aguaPorSacoL / 18).toFixed(2);

  // Conversões por 1 saco de cimento (50 kg)
  const porSaco = {
    cimento: { sacos: 1, latas: 2.0, padiolas: 1.0, carrinhos: 0.67, kg: 50 },
    areia: {
      latas: t.latasAreia,
      padiolas: +(t.latasAreia / 2).toFixed(2),
      carrinhos: +(t.latasAreia / 3).toFixed(2),
      kg: Math.round(t.latasAreia * 18 * 1.45)
    },
    brita: {
      latas: t.latasBrita,
      padiolas: +(t.latasBrita / 2).toFixed(2),
      carrinhos: +(t.latasBrita / 3).toFixed(2),
      kg: Math.round(t.latasBrita * 18 * 1.45)
    },
    cal: {
      latas: t.latasCal,
      sacos20kg: +(t.latasCal / 2).toFixed(1),
      kg: Math.round(t.latasCal * 18 * 0.62)
    },
    agua: {
      litros: aguaPorSacoL,
      latas: latasAgua,
      fatorAC: +(aguaTeoricaL / 50).toFixed(2)
    }
  };

  // Totais para a obra
  const sacosCimentoExato = volumeTotalM3 * t.sacosPorM3;
  const sacosCimento = sacosParaComprar(sacosCimentoExato);
  const areiaM3 = +((sacosCimentoExato * t.latasAreia * 18) / 1000).toFixed(2);
  const britaM3 = +((sacosCimentoExato * t.latasBrita * 18) / 1000).toFixed(2);
  const sacosCalExato = sacosCimentoExato * (t.latasCal / 2);
  const sacosCal20kg = sacosParaComprar(sacosCalExato);
  const aguaTotalL = Math.round(sacosCimentoExato * aguaPorSacoL);

  const alertas = [];
  if (t.fck >= 30) {
    alertas.push({
      nivel: 'warn',
      pedreiro: `Concreto ${t.fck} MPa exige controle rigoroso de água e areia limpa! Não passe de ${aguaPorSacoL} litros de água por saco, senão ele cai para 20 MPa.`,
      tecnico: `Concreto C${t.fck} (a/c = ${t.acBase}): recomenda-se controle tecnológico (NBR 12655) ou concreto dosado em central.`
    });
  } else if (t.categoria === 'concreto') {
    alertas.push({
      nivel: 'ok',
      pedreiro: `Atenção máxima na água: use no máximo ${aguaPorSacoL} litros (${latasAgua} lata de 18L) por saco de cimento. Concreto "sopa" perde até metade da força!`,
      tecnico: `Relação água/cimento nominal a/c = ${t.acBase.toFixed(2)} ${areiaUmida ? `(corrigida em -${descontoUmidadeL.toFixed(1)} L pela umidade da areia)` : ''}.`
    });
  } else {
    alertas.push({
      nivel: 'ok',
      pedreiro: `Misture bem os materiais secos antes de pôr a água. ${tracoId.startsWith('arg_contrapiso') ? 'Para contrapiso, o ponto certo é "farofa úmida" que forma bolinho na mão sem escorrer água.' : 'Para melhor liga, deixe a massa descansar 10 minutos após misturar.'}`,
      tecnico: `Argamassa dosada em volume aparente (NBR 13281). Volume com ${perdaPct}% de perda = ${volumeTotalM3.toFixed(2)} m³.`
    });
  }

  return {
    traco: t,
    tracoId,
    volumeBaseM3,
    volumeTotalM3,
    porSaco,
    totais: {
      sacosCimento,
      sacosCimentoExato,
      areiaM3,
      britaM3,
      sacosCal20kg,
      sacosCalExato,
      aguaTotalL,
      betonadas: sacosCimento
    },
    alertas
  };
}