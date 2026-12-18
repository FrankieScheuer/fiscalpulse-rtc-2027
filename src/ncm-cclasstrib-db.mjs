/**
 * src/ncm-cclasstrib-db.mjs
 * Curated LC 214/2025 & NT 2025.002 NCM -> CST / cClassTrib reference ruleset.
 * Used for automated catalog classification and anomaly detection.
 *
 * IMPORTANT: Auxiliary technical reference based on LC 214/2025 annexes.
 * Final fiscal framing must always be validated by a licensed CRC accountant against
 * the latest Portal Nacional da NF-e Informe Técnico 2025.002 table.
 */

export const VALID_CST_IBSCBS = new Map([
  ["000", { desc: "Tributação integral (alíquota padrão IBS/CBS)", requiresReduction: false }],
  ["010", { desc: "Tributação com alíquotas uniformes (setor financeiro/específico)", requiresReduction: false }],
  ["011", { desc: "Tributação com alíquotas uniformes reduzidas", requiresReduction: true }],
  ["200", { desc: "Alíquota reduzida (Cesta Básica 0%, 60% ou 30% conforme LC 214/2025)", requiresReduction: true }],
  ["220", { desc: "Alíquota fixa", requiresReduction: false }],
  ["221", { desc: "Alíquota fixa proporcional", requiresReduction: false }],
  ["222", { desc: "Redução de base de cálculo", requiresReduction: true }],
  ["400", { desc: "Isenção", requiresReduction: false }],
  ["410", { desc: "Imunidade e não incidência", requiresReduction: false }],
  ["510", { desc: "Diferimento", requiresReduction: false }],
  ["550", { desc: "Suspensão", requiresReduction: false }],
  ["620", { desc: "Tributação monofásica (combustíveis)", requiresReduction: false }],
  ["800", { desc: "Transferência de crédito", requiresReduction: false }],
  ["810", { desc: "Ajuste de IBS na ZFM", requiresReduction: false }],
  ["820", { desc: "Tributação em declaração de regime específico", requiresReduction: false }],
  ["830", { desc: "Exclusão de base de cálculo", requiresReduction: false }],
]);

/**
 * Priority-ordered NCM prefix rules mapped to LC 214/2025 tax treatments.
 */
const NCM_RULES = [
  // ANEXO I — Cesta Básica Nacional (Alíquota Zero: redução de 100%)
  {
    prefixes: ["1006", "071333", "0401", "0402", "040510", "040610", "0901", "110100", "110220", "110620", "1701", "1901", "190211", "190219", "19059090", "0201", "0202", "0203", "0207", "0302", "0303", "0304", "0407"],
    regime: "Cesta Básica Nacional (Alíquota 0%)",
    legalRef: "LC 214/2025, Art. 125 e Anexo I",
    suggestedCst: "200",
    suggestedCClassTrib: "200003",
    reductionPct: 100,
    isSelectiveRisk: false,
    note: "Item enquadrável na Cesta Básica Nacional com redução de 100% (alíquota zero de IBS/CBS). Confirmar descrição exata no Anexo I.",
  },
  // IMPOSTO SELETIVO (IS) — Bens prejudiciais à saúde ou meio ambiente
  {
    prefixes: ["2402", "2403", "2203", "2204", "2205", "2206", "2208", "220210", "8703", "2709", "2711", "2601"],
    regime: "Tributação Integral + Alerta de Imposto Seletivo (IS)",
    legalRef: "LC 214/2025, Art. 409–430",
    suggestedCst: "000",
    suggestedCClassTrib: "000001",
    reductionPct: 0,
    isSelectiveRisk: true,
    note: "NCM pertence a capítulo sujeito ao Imposto Seletivo (IS) a partir de 2027 (bebidas alcoólicas/açucaradas, tabaco, veículos ou extração mineral). Revisar incidência do grupo <IS>.",
  },
  // MONOFÁSICO — Combustíveis e Lubrificantes
  {
    prefixes: ["271012", "271019", "220710", "220720", "271119"],
    regime: "Regime Específico Monofásico (Combustíveis)",
    legalRef: "LC 214/2025, Art. 172–180",
    suggestedCst: "620",
    suggestedCClassTrib: "620001",
    reductionPct: 0,
    isSelectiveRisk: false,
    note: "Combustível sujeito à tributação monofásica ad rem (alíquota específica por unidade de medida).",
  },
  // REDUÇÃO 60% — Medicamentos, Saúde, Dispositivos Médicos, Higiene Menstrual
  {
    prefixes: ["3003", "3004", "3002", "3005", "3006", "9018", "9019", "9021", "9022", "961900"],
    regime: "Redução de 60% — Saúde / Medicamentos / Dispositivos Médicos",
    legalRef: "LC 214/2025, Art. 130–133 e Anexos IV, XII, XIII e XIV",
    suggestedCst: "200",
    suggestedCClassTrib: "200009",
    reductionPct: 60,
    isSelectiveRisk: false,
    note: "Produtos de saúde/medicamentos com redução de 60% (ou 100% para lista específica do Anexo XIV — verificar registro ANVISA).",
  },
  // REDUÇÃO 60% — Alimentos In Natura, Hortifruti e Insumos Agropecuários
  {
    prefixes: ["0701", "0702", "0703", "0704", "0705", "0706", "0709", "0803", "0804", "0805", "0806", "0807", "0808", "3101", "3102", "3103", "3104", "3105", "3808", "2309"],
    regime: "Redução de 60% — Alimentos / Insumos Agropecuários",
    legalRef: "LC 214/2025, Art. 135–138 e Anexos VII, IX e XV",
    suggestedCst: "200",
    suggestedCClassTrib: "200014",
    reductionPct: 60,
    isSelectiveRisk: false,
    note: "Elegível à redução de 60% (ou alíquota zero para hortícolas/frutas/ovos no Anexo XV). Validar subitem exato.",
  },
  // IMUNIDADE — Livros, Jornais, Periódicos e Papel Imune
  {
    prefixes: ["4901", "4902", "4903", "4904"],
    regime: "Imunidade Constitucional (Livros/Periódicos)",
    legalRef: "CF/88 Art. 150, VI, d / LC 214/2025 Art. 9º",
    suggestedCst: "410",
    suggestedCClassTrib: "410001",
    reductionPct: 100,
    isSelectiveRisk: false,
    note: "Livros, jornais e periódicos possuem imunidade tributária constitucional.",
  },
];

export function classifyNcm(rawNcm) {
  const ncm = String(rawNcm || "").replace(/\D/g, "");
  if (ncm.length !== 8 || /^0+$/.test(ncm)) {
    return {
      ncm,
      validFormat: false,
      regime: "NCM Inválido — Revisão Obrigatória",
      legalRef: "NT 2025.002 / Tabela TIPI",
      suggestedCst: "000",
      suggestedCClassTrib: "000001",
      reductionPct: 0,
      isSelectiveRisk: false,
      note: "NCM ausente ou fora do padrão de 8 dígitos. Corrigir cadastro no ERP antes de 2027 para evitar rejeição SEFAZ.",
    };
  }

  for (const rule of NCM_RULES) {
    if (rule.prefixes.some((p) => ncm.startsWith(p))) {
      return {
        ncm,
        validFormat: true,
        regime: rule.regime,
        legalRef: rule.legalRef,
        suggestedCst: rule.suggestedCst,
        suggestedCClassTrib: rule.suggestedCClassTrib,
        reductionPct: rule.reductionPct,
        isSelectiveRisk: rule.isSelectiveRisk,
        note: rule.note,
      };
    }
  }

  return {
    ncm,
    validFormat: true,
    regime: "Tributação Integral Padrão (IBS + CBS)",
    legalRef: "LC 214/2025, Regra Geral (Art. 14)",
    suggestedCst: "000",
    suggestedCClassTrib: "000001",
    reductionPct: 0,
    isSelectiveRisk: false,
    note: "Sem benefício específico identificado pelo prefixo NCM; aplica-se alíquota padrão integral (CST 000 / cClassTrib 000001).",
  };
}

/**
 * Official LC 214/2025 Transition Schedule (2026..2033)
 * Reference standard rates: CBS ~ 8.8%, IBS ~ 17.7% (Total Reference Dual IVA ~ 26.5%).
 */
export const TRANSITION_SCHEDULE = [
  { year: 2026, cbsRate: 0.9, ibsRate: 0.1, legacyPisCofinsFactor: 1.0, legacyIcmsIssFactor: 1.0, phase: "Ano-Teste Informativo (compensável com PIS/COFINS)" },
  { year: 2027, cbsRate: 8.8, ibsRate: 0.1, legacyPisCofinsFactor: 0.0, legacyIcmsIssFactor: 1.0, phase: "CBS Plena + Extinção PIS/COFINS + Início IS" },
  { year: 2028, cbsRate: 8.8, ibsRate: 0.1, legacyPisCofinsFactor: 0.0, legacyIcmsIssFactor: 1.0, phase: "Consolidação CBS + Manutenção IBS Teste" },
  { year: 2029, cbsRate: 8.8, ibsRate: 1.77, legacyPisCofinsFactor: 0.0, legacyIcmsIssFactor: 0.9, phase: "Transição IBS 10% / Redução ICMS-ISS -10%" },
  { year: 2030, cbsRate: 8.8, ibsRate: 3.54, legacyPisCofinsFactor: 0.0, legacyIcmsIssFactor: 0.8, phase: "Transição IBS 20% / Redução ICMS-ISS -20%" },
  { year: 2031, cbsRate: 8.8, ibsRate: 5.31, legacyPisCofinsFactor: 0.0, legacyIcmsIssFactor: 0.7, phase: "Transição IBS 30% / Redução ICMS-ISS -30%" },
  { year: 2032, cbsRate: 8.8, ibsRate: 7.08, legacyPisCofinsFactor: 0.0, legacyIcmsIssFactor: 0.6, phase: "Transição IBS 40% / Redução ICMS-ISS -40%" },
  { year: 2033, cbsRate: 8.8, ibsRate: 17.7, legacyPisCofinsFactor: 0.0, legacyIcmsIssFactor: 0.0, phase: "IVA Dual Pleno (Extinção Total ICMS/ISS)" },
];
