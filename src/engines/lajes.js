import { barrasPorCorte } from '../core/barras.js';
import { alertaFckMinimo } from '../core/constants.js';
import { limitesLajeMacica } from './resistencia.js';
import { comprasConcreto } from './tracos.js';

/**
 * Motor de Cálculo de Lajes (Treliçada H8/H12/H16/H20 e Maciça),
 * logística Usinado vs Betoneira na Obra e guia de escoramento (NBR 14931 / NBR 6118).
 */

// volNervura = concreto que desce entre os enchimentos, em m³/m² (bate com as composições SINAPI de laje:
// H8 0,051, H12 0,060 e H16 0,068 m³/m² com capa de 4 cm). Não inclui a base da vigota, que já vem pronta.
export const VOL_BASE_VIGOTA = (0.12 * 0.03) / 0.42; // m³/m²: só entra no peso da laje

export const PERFIS_TRELICADA = {
  H8:  { nome: 'H8 (Lajota/EPS 8cm)',  hEnchCm: 8,  capaMinCm: 4, vaoMaxM: 4.0, volNervuraEps: 0.011, volNervuraCer: 0.014 },
  H12: { nome: 'H12 (Lajota/EPS 12cm)', hEnchCm: 12, capaMinCm: 4, vaoMaxM: 5.5, volNervuraEps: 0.020, volNervuraCer: 0.023 },
  H16: { nome: 'H16 (Lajota/EPS 16cm)', hEnchCm: 16, capaMinCm: 5, vaoMaxM: 7.0, volNervuraEps: 0.028, volNervuraCer: 0.033 },
  H20: { nome: 'H20 (Lajota/EPS 20cm)', hEnchCm: 20, capaMinCm: 5, vaoMaxM: 8.5, volNervuraEps: 0.037, volNervuraCer: 0.042 }
};

export const MALHAS_POP = {
  Q61:  { nome: 'Q61 (Ø3,4mm c/ 15×15cm)', areaCm2M: 0.61, uso: 'Laje leve / cobertura sem trânsito', pesoPainel6m2Kg: 5.8 },
  Q92:  { nome: 'Q92 (Ø4,2mm c/ 15×15cm)', areaCm2M: 0.92, uso: 'Laje residencial padrão (recomendada)', pesoPainel6m2Kg: 8.9 },
  Q138: { nome: 'Q138 (Ø4,2mm c/ 10×10cm)', areaCm2M: 1.38, uso: 'Laje pesada / garagem / sobrado', pesoPainel6m2Kg: 13.2 }
};

export function calcularLaje(params) {
  const tipo = params.tipo === 'macica' ? 'macica' : 'trelicada';
  const vaoVigotaM = Math.max(1.0, Number(params.vaoVigotaM) || 4.0);
  const comprimentoFaixaM = Math.max(1.0, Number(params.comprimentoFaixaM) || 6.0);
  const modeloH = PERFIS_TRELICADA[params.modeloH] ? params.modeloH : 'H8';
  const enchimento = params.enchimento === 'ceramica' ? 'ceramica' : 'eps';
  const capaCm = Math.max(4, Number(params.capaCm) || PERFIS_TRELICADA[modeloH].capaMinCm);
  const espMacicaCm = Math.max(8, Number(params.espMacicaCm) || 12);
  const perdaPct = Math.max(0, Math.min(25, Number(params.perdaPct ?? 8) || 0));
  const malhaId = MALHAS_POP[params.malhaPop] ? params.malhaPop : 'Q92';
  const fck = Number(params.fck) || 25;
  const temContinuidade = params.temContinuidade !== false;

  const areaM2 = vaoVigotaM * comprimentoFaixaM;
  const perfil = PERFIS_TRELICADA[modeloH];
  const malha = MALHAS_POP[malhaId];
  const alturaTotalCm = tipo === 'trelicada' ? perfil.hEnchCm + capaCm : espMacicaCm;

  // Volume teórico de concreto
  let volBaseM3 = 0;
  if (tipo === 'trelicada') {
    const volNervura = enchimento === 'eps' ? perfil.volNervuraEps : perfil.volNervuraCer;
    volBaseM3 = areaM2 * (volNervura + capaCm / 100);
  } else {
    volBaseM3 = areaM2 * (espMacicaCm / 100);
  }

  const volumeTotalM3 = volBaseM3 * (1 + perdaPct / 100);

  // Vigotas e Enchimentos (para Treliçada — intereixo padrão 42 cm)
  const intereixoM = 0.42;
  const qtdVigotas = tipo === 'trelicada' ? Math.ceil(comprimentoFaixaM / intereixoM) : 0;
  const metrosLinearesVigota = qtdVigotas * (vaoVigotaM + 0.16); // +8cm apoio em cada ponta

  // EPS: bloco 100×33cm (~2,4 un/m² + 5% perda) | Cerâmica: lajota 25×30cm (~9,5 un/m² + 8% quebra)
  const qtdEnchimento = tipo === 'trelicada'
    ? (enchimento === 'eps'
        ? Math.ceil(areaM2 * 2.45 * 1.05)
        : Math.ceil(areaM2 * 9.5 * 1.08))
    : 0;

  // Malha POP (painel comercial de obra 2,00m x 3,00m = 6,0 m², descontando ~10% de transpasse = 5,4 m² úteis)
  const paineisMalha6m2 = Math.ceil(areaM2 / 5.4);
  const paineisMalhaGrandes = Math.ceil(areaM2 / 13.2); // painel 2,45 x 6,00m

  // Armadura negativa (bordas/continuidade: Ø6.3mm a cada 20cm com 1,20m de comprimento médio)
  // ou malha dupla na laje maciça
  const bitolaNegativaMm = tipo === 'macica' ? 8 : 6.3;
  let barrasNegativa12m = 0;
  let barrasMacica8mm12m = 0;
  let barrasMacica63mm12m = 0;
  let pesoAcoExtraKg = 0;
  const cargaMacica = (espMacicaCm / 100) * 25 + 2.5; // kN/m²: peso próprio + piso + uso residencial
  let limMacica = null;
  let doisSentidos = false;

  if (tipo === 'trelicada') {
    if (temContinuidade) {
      const qtdBarrasNeg = Math.ceil((comprimentoFaixaM * 2) / 0.20);
      const compNegM = Math.max(1.0, vaoVigotaM * 0.30);
      barrasNegativa12m = barrasPorCorte(qtdBarrasNeg, compNegM);
      pesoAcoExtraKg = qtdBarrasNeg * compNegM * 0.245; // Ø6.3mm
    }
  } else {
    // Laje maciça: armadura inferior principal Ø8.0 c/ 15cm + distribuição Ø6.3 c/ 20cm + negativa.
    // Se a laje puxa nos dois sentidos e o Ø6.3 não basta, o segundo sentido também vai de Ø8.0 c/ 15cm.
    const conferir = ferro2 => limitesLajeMacica({ lx: vaoVigotaM, ly: comprimentoFaixaM, espCm: espMacicaCm, phiMm: 8, espacamentoCm: 15, ferro2, fck });
    limMacica = conferir({ mm: 6.3, esp: 20 });
    if (cargaMacica > limMacica.norma2) {
      limMacica = conferir({ mm: 8, esp: 15 });
      doisSentidos = true;
    }
    const qtdPrinc = Math.ceil(comprimentoFaixaM / 0.15);
    const qtdDist = Math.ceil(vaoVigotaM / (doisSentidos ? 0.15 : 0.20));
    const barrasDist = barrasPorCorte(qtdDist, comprimentoFaixaM + 0.3);
    barrasMacica8mm12m = barrasPorCorte(qtdPrinc, vaoVigotaM + 0.3) + (doisSentidos ? barrasDist : 0);
    barrasMacica63mm12m = doisSentidos ? 0 : barrasDist;
    pesoAcoExtraKg = qtdPrinc * (vaoVigotaM + 0.3) * 0.395 + qtdDist * (comprimentoFaixaM + 0.3) * (doisSentidos ? 0.395 : 0.245);
    if (temContinuidade) {
      const qtdNeg = Math.ceil((comprimentoFaixaM * 2) / 0.20);
      const compNegM = Math.max(1.0, vaoVigotaM * 0.30);
      barrasNegativa12m = barrasPorCorte(qtdNeg, compNegM);
      pesoAcoExtraKg += qtdNeg * compNegM * 0.395;
    }
  }

  // Logística: Usinado (betoneira 8 m³) vs Virado na Obra (betoneira 400L)
  const caminhoes8m3 = Math.ceil(volumeTotalM3 / 8);
  const { sacosCimento, areiaM3, britaM3 } = comprasConcreto(volumeTotalM3, fck);
  const betonadas400L = sacosCimento; // traço de 1 saco por betonada
  const horasBetoneira = +(betonadas400L * 0.14).toFixed(1); // ~8,5 min por betonada completa

  // Escoramento e contraflecha (NBR 14931 / boas práticas)
  const espLinhasEscorasM = tipo === 'trelicada' ? 1.2 : 1.0;
  const espEntrePontaletesM = 1.0;
  const linhasEscoras = Math.max(1, Math.ceil(vaoVigotaM / espLinhasEscorasM) - 1);
  const escorasPorLinha = Math.ceil(comprimentoFaixaM / espEntrePontaletesM) + 1;
  const totalEscoras = linhasEscoras * escorasPorLinha;
  const metrosGuiaMadeira = +(linhasEscoras * comprimentoFaixaM).toFixed(1);
  const contraflechaMm = Math.round((vaoVigotaM * 1000) / 350); // ~L/350

  // Alertas
  const alertas = [];
  if (tipo === 'trelicada' && vaoVigotaM > perfil.vaoMaxM) {
    alertas.push({
      nivel: 'err',
      pedreiro: `Atenção! O vão de ${vaoVigotaM}m é grande demais para laje ${modeloH} (limite prático ~${perfil.vaoMaxM}m). Suba para um modelo mais alto ou divida o vão com uma viga.`,
      tecnico: `Vão (${vaoVigotaM}m) excede faixa usual do perfil ${modeloH} (~${perfil.vaoMaxM}m). Risco elevado de flecha excessiva e fissuração.`
    });
  }
  if (tipo === 'trelicada' && vaoVigotaM > comprimentoFaixaM) {
    alertas.push({
      nivel: 'warn',
      pedreiro: `Dica de economia: suas vigotas estão no sentido maior (${vaoVigotaM}m). Sempre apoie as vigotas no MENOR vão (${comprimentoFaixaM}m) para gastar menos e evitar barriga!`,
      tecnico: `Vigotas orientadas no vão maior (Lx = ${vaoVigotaM}m > Ly = ${comprimentoFaixaM}m). Recomenda-se inverter a direção para o menor vão.`
    });
  }
  if (tipo === 'trelicada' && capaCm < perfil.capaMinCm) {
    alertas.push({
      nivel: 'err',
      pedreiro: `Capa de concreto de ${capaCm} cm está muito fina! Para ${modeloH}, use pelo menos ${perfil.capaMinCm} cm acima do enchimento.`,
      tecnico: `Capa de compressão (${capaCm} cm) inferior ao mínimo recomendado (${perfil.capaMinCm} cm) pela NBR 14859.`
    });
  }
  if (tipo === 'macica') {
    // Confere a ferragem da lista
    const q = cargaMacica;
    const lim = limMacica;
    const limite = Math.min(lim.norma, lim.norma2);
    const vaoTxt = lim.vaoCalculo.toFixed(2).replace('.', ',');
    if (q > limite || !lim.ferroMinimoOk) {
      alertas.push({
        nivel: 'err',
        pedreiro: `PERIGO: laje maciça de ${espMacicaCm} cm com ferro de 8mm a cada 15 cm não segura um vão de ${vaoTxt} m! Aumente a espessura, use mais ferro ou divida o vão com uma viga.`,
        tecnico: `Ø8,0 c/15 insuficiente: carga ${q.toFixed(2)} kN/m² > limite de norma ${limite.toFixed(2)} kN/m² (ou As < As,mín) para lx = ${vaoTxt} m.`
      });
    } else if (q > lim.flecha1) {
      const fl = lim.flechaEm(q);
      alertas.push({
        nivel: 'warn',
        pedreiro: `Laje fina para um vão de ${vaoTxt} m: não cai, mas pode embarrigar uns ${fl.total.toFixed(1).replace('.', ',')} cm com o tempo. Melhor engrossar.`,
        tecnico: `Flecha diferida estimada ${fl.total.toFixed(2)} cm > lx/250 = ${fl.limite.toFixed(2)} cm.`
      });
    }
  }
  if (doisSentidos && alertas.every(a => a.nivel !== 'err')) {
    alertas.push({
      nivel: 'warn',
      pedreiro: 'Nesse formato a laje puxa nos dois sentidos: use ferro de 8mm a cada 15 cm nos DOIS sentidos. A quantidade de barras já está contando isso.',
      tecnico: 'Laje armada em cruz: Ø6,3 c/20 insuficiente na direção maior; adotado Ø8,0 c/15 nas duas direções.'
    });
  }
  if (volumeTotalM3 >= 5.0) {
    alertas.push({
      nivel: 'warn',
      pedreiro: `Volume alto (${volumeTotalM3.toFixed(1)} m³ — cerca de ${horasBetoneira}h na betoneira). Vale muito a pena pedir Concreto Usinado para concretar tudo de uma vez sem junta fria.`,
      tecnico: `Volume ≥ 5,0 m³: recomenda-se concreto dosado em central (bombeado) para homogeneidade do fck e eliminação de juntas frias.`
    });
  }
  const avisoFck = alertaFckMinimo(fck);
  if (avisoFck) alertas.push(avisoFck);
  if (alertas.length === 0) {
    alertas.push({
      nivel: 'ok',
      pedreiro: `Laje bem dimensionada para o vão! Capriche no nivelamento das escoras, na contraflecha de ${contraflechaMm} mm no meio e molhe bem a laje antes de concretar.`,
      tecnico: `Geometria, capa de compressão e espaçamento de escoramento coerentes com NBR 6118 / NBR 14859 / NBR 14931.`
    });
  }

  return {
    entrada: { tipo, vaoVigotaM, comprimentoFaixaM, modeloH, enchimento, capaCm, espMacicaCm, perdaPct, malhaId, fck, temContinuidade },
    resumo: {
      areaM2,
      alturaTotalCm,
      volBaseM3,
      volumeTotalM3,
      qtdVigotas,
      metrosLinearesVigota,
      qtdEnchimento,
      paineisMalha6m2,
      paineisMalhaGrandes,
      malha,
      barrasNegativa12m,
      bitolaNegativaMm,
      barrasMacica8mm12m,
      barrasMacica63mm12m,
      pesoAcoExtraKg
    },
    logistica: {
      caminhoes8m3,
      sacosCimento,
      areiaM3,
      britaM3,
      betonadas400L,
      horasBetoneira,
      recomendacaoUsinado: volumeTotalM3 >= 4.5
    },
    escoramento: {
      espLinhasEscorasM,
      espEntrePontaletesM,
      linhasEscoras,
      escorasPorLinha,
      totalEscoras,
      metrosGuiaMadeira,
      contraflechaMm,
      cura: [
        { dias: 'Primeiros 7 dias', acao: 'Manter a laje sempre úmida (molhar 3x ao dia ou cobrir com lona/areia molhada).' },
        { dias: '14 dias', acao: 'Retirar 50% das escoras de forma alternada (deixando o escoramento remanescente nos pontos centrais).' },
        { dias: '21 a 28 dias', acao: 'Retirada total das escoras (do centro para as bordas). Carregamento pleno de paredes/pisos.' }
      ]
    },
    alertas
  };
}