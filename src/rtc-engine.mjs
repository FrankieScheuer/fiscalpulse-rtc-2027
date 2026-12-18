/**
 * src/rtc-engine.mjs
 * Pure ESM (Browser + Node.js) NF-e 4.00 / NFC-e 65 XML Parser,
 * NT 2025.002 (Grupo UB gIBSCBS) 16-Rule Auditor, NCM -> cClassTrib Catalog Extractor,
 * and LC 214/2025 (2026-2033) Transition Tax Burden Simulator.
 */
import { VALID_CST_IBSCBS, classifyNcm, TRANSITION_SCHEDULE } from "./ncm-cclasstrib-db.mjs";

function getTagBlock(xml, tag) {
  if (!xml) return "";
  const re = new RegExp(`<(?:[a-zA-Z0-9_]+:)?${tag}\\b[^>]*>([\\s\\S]*?)<\\/(?:[a-zA-Z0-9_]+:)?${tag}>`, "i");
  const m = xml.match(re);
  return m ? m[1] : "";
}

function getTagValue(xml, tag) {
  return getTagBlock(xml, tag).trim();
}

function getTagNumber(xml, tag) {
  const v = getTagValue(xml, tag);
  if (!v) return null;
  const n = Number(v.replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

function getAllBlocks(xml, tag) {
  if (!xml) return [];
  const re = new RegExp(`<(?:[a-zA-Z0-9_]+:)?${tag}\\b([^>]*)>([\\s\\S]*?)<\\/(?:[a-zA-Z0-9_]+:)?${tag}>`, "gi");
  const out = [];
  let m;
  while ((m = re.exec(xml)) !== null) {
    out.push({ attrs: m[1] || "", inner: m[2] || "" });
  }
  return out;
}

function getAttr(attrs, name) {
  const re = new RegExp(`${name}\\s*=\\s*["']([^"']+)["']`, "i");
  const m = (attrs || "").match(re);
  return m ? m[1] : "";
}

function round2(n) {
  return Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;
}

export function parseNfeXml(xmlText, fileName = "nota.xml") {
  const clean = String(xmlText || "");
  const infNFeBlocks = getAllBlocks(clean, "infNFe");
  if (infNFeBlocks.length === 0) {
    throw new Error(`Arquivo '${fileName}' não contém estrutura válida <infNFe> de NF-e/NFC-e.`);
  }

  const infAttrs = infNFeBlocks[0].attrs;
  const infInner = infNFeBlocks[0].inner;
  const chaveAcesso = getAttr(infAttrs, "Id").replace(/^NFe/i, "");

  const ide = getTagBlock(infInner, "ide");
  const emit = getTagBlock(infInner, "emit");
  const dest = getTagBlock(infInner, "dest");
  const total = getTagBlock(infInner, "total");
  const icmsTot = getTagBlock(total, "ICMSTot");
  const ibsCbsTot = getTagBlock(total, "IBSCBSTot");

  const dhEmi = getTagValue(ide, "dhEmi") || getTagValue(ide, "dEmi") || "";
  const yearMatch = dhEmi.match(/^(\d{4})/);
  const emissionYear = yearMatch ? Number(yearMatch[1]) : 2026;

  const detBlocks = getAllBlocks(infInner, "det");
  const items = detBlocks.map((b, idx) => {
    const nItem = Number(getAttr(b.attrs, "nItem") || idx + 1);
    const prod = getTagBlock(b.inner, "prod");
    const imposto = getTagBlock(b.inner, "imposto");
    const ibscbs = getTagBlock(imposto, "IBSCBS");
    const gIBSCBS = getTagBlock(ibscbs, "gIBSCBS");
    const gIBSUF = getTagBlock(gIBSCBS, "gIBSUF");
    const gIBSMun = getTagBlock(gIBSCBS, "gIBSMun");
    const gCBS = getTagBlock(gIBSCBS, "gCBS");
    const isBlock = getTagBlock(imposto, "IS");

    const vProd = getTagNumber(prod, "vProd") ?? 0;
    const vDesc = getTagNumber(prod, "vDesc") ?? 0;
    const vFrete = getTagNumber(prod, "vFrete") ?? 0;
    const vOutro = getTagNumber(prod, "vOutro") ?? 0;

    return {
      nItem,
      cProd: getTagValue(prod, "cProd"),
      xProd: getTagValue(prod, "xProd"),
      ncm: getTagValue(prod, "NCM"),
      cfop: getTagValue(prod, "CFOP"),
      uCom: getTagValue(prod, "uCom"),
      qCom: getTagNumber(prod, "qCom") ?? 0,
      vProd,
      vDesc,
      vFrete,
      vOutro,
      vLiquido: round2(vProd - vDesc + vFrete + vOutro),
      legacy: {
        vICMS: getTagNumber(getTagBlock(imposto, "ICMS"), "vICMS") ?? 0,
        vPIS: getTagNumber(getTagBlock(imposto, "PIS"), "vPIS") ?? 0,
        vCOFINS: getTagNumber(getTagBlock(imposto, "COFINS"), "vCOFINS") ?? 0,
        vIPI: getTagNumber(getTagBlock(imposto, "IPI"), "vIPI") ?? 0,
      },
      hasIBSCBS: Boolean(ibscbs),
      hasIS: Boolean(isBlock),
      ibscbs: ibscbs
        ? {
            cst: getTagValue(ibscbs, "CST"),
            cClassTrib: getTagValue(ibscbs, "cClassTrib"),
            vBC: getTagNumber(gIBSCBS, "vBC"),
            pIBSUF: getTagNumber(gIBSUF, "pIBSUF"),
            vIBSUF: getTagNumber(gIBSUF, "vIBSUF"),
            pIBSMun: getTagNumber(gIBSMun, "pIBSMun"),
            vIBSMun: getTagNumber(gIBSMun, "vIBSMun"),
            pCBS: getTagNumber(gCBS, "pCBS"),
            vCBS: getTagNumber(gCBS, "vCBS"),
          }
        : null,
    };
  });

  return {
    fileName,
    chaveAcesso,
    ide: {
      modelo: getTagValue(ide, "mod"),
      serie: getTagValue(ide, "serie"),
      numero: getTagValue(ide, "nNF"),
      dhEmi,
      emissionYear,
      tpNF: getTagValue(ide, "tpNF"),
      finNFe: getTagValue(ide, "finNFe") || "1",
      natOp: getTagValue(ide, "natOp"),
    },
    emit: {
      cnpj: getTagValue(emit, "CNPJ"),
      xNome: getTagValue(emit, "xNome"),
      uf: getTagValue(getTagBlock(emit, "enderEmit"), "UF"),
      crt: getTagValue(emit, "CRT"), // 1=Simples, 2=Simples Excesso, 3=Regime Normal
    },
    dest: {
      doc: getTagValue(dest, "CNPJ") || getTagValue(dest, "CPF"),
      xNome: getTagValue(dest, "xNome"),
      uf: getTagValue(getTagBlock(dest, "enderDest"), "UF"),
    },
    items,
    totals: {
      vProd: getTagNumber(icmsTot, "vProd") ?? 0,
      vNF: getTagNumber(icmsTot, "vNF") ?? 0,
      vICMS: getTagNumber(icmsTot, "vICMS") ?? 0,
      vPIS: getTagNumber(icmsTot, "vPIS") ?? 0,
      vCOFINS: getTagNumber(icmsTot, "vCOFINS") ?? 0,
      vIPI: getTagNumber(icmsTot, "vIPI") ?? 0,
      hasIBSCBSTot: Boolean(ibsCbsTot),
      vBCIBSCBS: getTagNumber(ibsCbsTot, "vBCIBSCBS"),
      vIBS: getTagNumber(ibsCbsTot, "vIBS") ?? getTagNumber(getTagBlock(ibsCbsTot, "gIBS"), "vIBS"),
      vCBS: getTagNumber(ibsCbsTot, "vCBS") ?? getTagNumber(getTagBlock(ibsCbsTot, "gCBS"), "vCBS"),
    },
  };
}

export function auditSingleNfe(nfe) {
  const findings = [];
  const push = (code, severity, nItem, title, detail, fix) => {
    findings.push({
      fileName: nfe.fileName,
      nNF: nfe.ide.numero,
      chaveAcesso: nfe.chaveAcesso,
      code,
      severity, // CRITICO | ALTA | MEDIA | INFO
      nItem,
      title,
      detail,
      fix,
    });
  };

  const isSimples = nfe.emit.crt === "1" || nfe.emit.crt === "2";
  const isNormal = nfe.emit.crt === "3" || !nfe.emit.crt;
  const year = nfe.ide.emissionYear;

  if (isSimples) {
    push(
      "RTC-013",
      "INFO",
      null,
      "Emissor no Simples Nacional — Impacto de Crédito IBS/CBS em 2027",
      `Emissor ${nfe.emit.xNome} opera no CRT=${nfe.emit.crt} (Simples Nacional). A partir de 2027, clientes B2B do Lucro Real só aproveitam crédito proporcional ao recolhido no DAS, salvo opção pelo recolhimento 'por fora'.`,
      "Simular manutenção no DAS vs recolhimento de IBS/CBS 'por fora' para evitar perda de competitividade em vendas B2B."
    );
  }

  if (nfe.emit.uf && nfe.dest.uf && nfe.emit.uf !== nfe.dest.uf) {
    push(
      "RTC-015",
      "INFO",
      null,
      "Operação Interestadual — Princípio do Destino (IBS UF)",
      `Operação ${nfe.emit.uf} → ${nfe.dest.uf}. Na Reforma Tributária, o IBS pertence ao estado/município de destino.`,
      "Garantir que o cadastro do destinatário tenha código IBGE (cMun) e UF atualizados no ERP."
    );
  }

  if (nfe.ide.finNFe === "4") {
    push(
      "RTC-016",
      "MEDIA",
      null,
      "NF-e de Devolução — Conferência de Estorno no Grupo UB",
      "Documento com finNFe=4 (Devolução). A NT 2025.002 exige compatibilidade do grupo de estorno/devolução no IBS/CBS.",
      "Confirmar referenciamento da chave original (<refNFe>) e espelhamento exato de CST/cClassTrib da nota devolvida."
    );
  }

  let sumItemCbs = 0;
  let sumItemIbs = 0;
  let anyItemHasIbscbs = false;

  for (const item of nfe.items) {
    const ncmInfo = classifyNcm(item.ncm);

    if (!ncmInfo.validFormat) {
      push(
        "RTC-009",
        "CRITICO",
        item.nItem,
        "NCM inválido ou genérico",
        `Item #${item.nItem} (${item.xProd}) possui NCM='${item.ncm}'. A validação NT 2025.002 cruza NCM x cClassTrib.`,
        "Corrigir o NCM de 8 dígitos válidos na tabela TIPI dentro do cadastro de produtos do ERP."
      );
    }

    if (ncmInfo.isSelectiveRisk && !item.hasIS) {
      push(
        "RTC-012",
        year >= 2027 ? "ALTA" : "MEDIA",
        item.nItem,
        "Potencial Incidência de Imposto Seletivo (IS) sem grupo <IS>",
        `Item #${item.nItem} (${item.xProd}, NCM ${item.ncm}): ${ncmInfo.note}`,
        "Revisar enquadramento nos arts. 409–430 da LC 214/2025 e parametrizar o grupo <IS> se o contribuinte for fabricante/importador."
      );
    }

    if (!item.hasIBSCBS) {
      if (isNormal && year >= 2026) {
        push(
          "RTC-001",
          year >= 2027 ? "CRITICO" : "ALTA",
          item.nItem,
          "Ausência do Grupo UB (<IBSCBS>) obrigatório na NT 2025.002",
          `Item #${item.nItem} (${item.xProd}) em NF-e de Regime Regular (${year}) não apresenta a tag <IBSCBS>. Em 2027 isso causará rejeição automática na SEFAZ.`,
          `Atualizar o emissor/ERP para preencher <IBSCBS> com CST=${ncmInfo.suggestedCst} e cClassTrib=${ncmInfo.suggestedCClassTrib}.`
        );
      }
      continue;
    }

    anyItemHasIbscbs = true;
    const g = item.ibscbs;

    // RTC-002: CST validation
    if (!g.cst || !VALID_CST_IBSCBS.has(g.cst)) {
      push(
        "RTC-002",
        "CRITICO",
        item.nItem,
        "CST de IBS/CBS ausente ou inválido",
        `Item #${item.nItem} informou CST='${g.cst || "(vazio)"}', inexistente na tabela oficial da NT 2025.002.`,
        `Informar CST válido de 3 dígitos. Sugestão para NCM ${item.ncm}: CST=${ncmInfo.suggestedCst}.`
      );
    }

    // RTC-003: cClassTrib format & consistency with CST
    if (!/^\d{6}$/.test(g.cClassTrib || "")) {
      push(
        "RTC-003",
        "CRITICO",
        item.nItem,
        "Código cClassTrib ausente ou fora do padrão de 6 dígitos",
        `Item #${item.nItem} informou cClassTrib='${g.cClassTrib || "(vazio)"}'. O schema exige 6 dígitos correlacionados ao CST.`,
        `Mapear cClassTrib conforme Informe Técnico 2025.002. Sugestão inicial: ${ncmInfo.suggestedCClassTrib} (${ncmInfo.regime}).`
      );
    } else if (g.cst && !g.cClassTrib.startsWith(g.cst)) {
      push(
        "RTC-003",
        "ALTA",
        item.nItem,
        "Incompatibilidade entre prefixo do cClassTrib e CST informado",
        `Item #${item.nItem}: CST=${g.cst} mas cClassTrib=${g.cClassTrib} (prefixos divergem). Risco de rejeição de correlação na SEFAZ.`,
        `Alinhar CST e cClassTrib no cadastro do SKU '${item.cProd}' (sugestão: CST ${ncmInfo.suggestedCst} / cClassTrib ${ncmInfo.suggestedCClassTrib}).`
      );
    }

    // RTC-010 & RTC-011: Overpayment risk (benefício não aproveitado)
    if (g.cst === "000" && ncmInfo.reductionPct === 100 && ncmInfo.suggestedCst === "200") {
      push(
        "RTC-010",
        "ALTA",
        item.nItem,
        "Risco de Pagamento Indevido — Item de Cesta Básica (0%) tributado como integral",
        `Item #${item.nItem} (${item.xProd}, NCM ${item.ncm}) está com CST=000, mas enquadra-se potencialmente na Cesta Básica Nacional (alíquota 0% — ${ncmInfo.legalRef}).`,
        `Validar descrição no Anexo I da LC 214/2025 e corrigir para CST=200 / cClassTrib=${ncmInfo.suggestedCClassTrib}.`
      );
    } else if (g.cst === "000" && ncmInfo.reductionPct === 60) {
      push(
        "RTC-011",
        "ALTA",
        item.nItem,
        "Risco de Pagamento Indevido — Item elegível à Redução de 60%",
        `Item #${item.nItem} (${item.xProd}, NCM ${item.ncm}) está com CST=000, mas o NCM aponta para ${ncmInfo.regime} (${ncmInfo.legalRef}).`,
        `Revisar cadastro fiscal para aplicar CST=200 / cClassTrib=${ncmInfo.suggestedCClassTrib} e evitar sobrecarga tributária.`
      );
    }

    // RTC-004: Rate checks for 2026 test year vs 2027 CBS
    if (g.cst === "000") {
      if (year === 2026) {
        const pIbsTotal = round2((g.pIBSUF ?? 0) + (g.pIBSMun ?? 0));
        if (g.pCBS !== null && Math.abs(g.pCBS - 0.9) > 0.01) {
          push(
            "RTC-004",
            "ALTA",
            item.nItem,
            "Alíquota CBS divergente do padrão-teste 2026 (0,90%)",
            `Item #${item.nItem} informou pCBS=${g.pCBS}% em nota de 2026 (esperado: 0,90% conforme art. 343 LC 214/2025).`,
            "Ajustar tabela de alíquota de CBS para 0,90% em operações regulares de 2026."
          );
        }
        if ((g.pIBSUF !== null || g.pIBSMun !== null) && Math.abs(pIbsTotal - 0.1) > 0.01) {
          push(
            "RTC-004",
            "ALTA",
            item.nItem,
            "Soma das alíquotas IBS (UF + Mun) divergente do teste 2026 (0,10%)",
            `Item #${item.nItem} apresentou pIBSUF+pIBSMun=${pIbsTotal}% em 2026 (esperado: 0,10%).`,
            "Ajustar alíquota teste de IBS para 0,10% no ano-calendário 2026."
          );
        }
      }
      if (year >= 2027 && g.pCBS !== null && g.pCBS < 1.0) {
        push(
          "RTC-004",
          "CRITICO",
          item.nItem,
          "Alíquota CBS ainda em modo teste (<= 0,90%) em nota de 2027+",
          `Item #${item.nItem} de ${year} ainda usa pCBS=${g.pCBS}%. Em 2027 a CBS passa a vigorar plenamente em substituição ao PIS/COFINS.`,
          "Atualizar imediatamente a alíquota efetiva da CBS 2027 no motor fiscal do ERP."
        );
      }
    }

    // RTC-005: Base de cálculo "por fora" sanity check
    if (g.vBC !== null) {
      const expectedMaxBc = round2(item.vLiquido);
      const legacyTaxes = round2(item.legacy.vICMS + item.legacy.vPIS + item.legacy.vCOFINS);
      const cleanBcNoLegacy = round2(Math.max(0, expectedMaxBc - legacyTaxes));
      if (g.vBC > expectedMaxBc + 0.05) {
        push(
          "RTC-005",
          "CRITICO",
          item.nItem,
          "Base de Cálculo IBS/CBS (vBC) superior ao valor líquido do item",
          `Item #${item.nItem}: vBC=R$ ${g.vBC.toFixed(2)} excede vLiquido=R$ ${expectedMaxBc.toFixed(2)}. IBS/CBS é calculado 'por fora' e não compõe sua própria base.`,
          `Revisar fórmula da vBC no ERP (base esperada sem tributos antigos embutidos: ~R$ ${cleanBcNoLegacy.toFixed(2)}).`
        );
      }
    }

    // RTC-006: Arithmetic check vCBS = vBC * pCBS / 100 and vIBS
    if (g.vBC !== null && g.pCBS !== null && g.vCBS !== null) {
      const calcCbs = round2((g.vBC * g.pCBS) / 100);
      if (Math.abs(calcCbs - g.vCBS) > 0.02) {
        push(
          "RTC-006",
          "CRITICO",
          item.nItem,
          "Erro aritmético no cálculo de vCBS",
          `Item #${item.nItem}: vBC (${g.vBC}) × pCBS (${g.pCBS}%) = R$ ${calcCbs.toFixed(2)}, porém o XML informou vCBS = R$ ${g.vCBS.toFixed(2)}.`,
          "Corrigir arredondamento ou cálculo da tag <vCBS> no emissor antes da transmissão."
        );
      }
    }
    if (g.vBC !== null && g.pIBSUF !== null && g.vIBSUF !== null) {
      const calcIbsUf = round2((g.vBC * g.pIBSUF) / 100);
      if (Math.abs(calcIbsUf - g.vIBSUF) > 0.02) {
        push(
          "RTC-006",
          "CRITICO",
          item.nItem,
          "Erro aritmético no cálculo de vIBSUF",
          `Item #${item.nItem}: vBC (${g.vBC}) × pIBSUF (${g.pIBSUF}%) = R$ ${calcIbsUf.toFixed(2)}, porém o XML informou vIBSUF = R$ ${g.vIBSUF.toFixed(2)}.`,
          "Corrigir cálculo da tag <vIBSUF>."
        );
      }
    }

    // RTC-014: PIS/COFINS + full CBS double-taxation check in 2027+
    if (year >= 2027 && (item.legacy.vPIS > 0 || item.legacy.vCOFINS > 0) && (g.vCBS ?? 0) > 0) {
      push(
        "RTC-014",
        "CRITICO",
        item.nItem,
        "Dupla tributação: PIS/COFINS destacado junto com CBS em 2027+",
        `Item #${item.nItem} destaca PIS/COFINS (R$ ${(item.legacy.vPIS + item.legacy.vCOFINS).toFixed(2)}) simultaneamente à CBS (R$ ${(g.vCBS ?? 0).toFixed(2)}) em ${year}.`,
        "Zerar destaque de PIS/COFINS nas operações de 2027+ cobertas pela CBS plena."
      );
    }

    sumItemCbs = round2(sumItemCbs + (g.vCBS ?? 0));
    sumItemIbs = round2(sumItemIbs + (g.vIBSUF ?? 0) + (g.vIBSMun ?? 0));
  }

  // RTC-007 & RTC-008: Document totals reconciliation
  if (anyItemHasIbscbs) {
    if (!nfe.totals.hasIBSCBSTot) {
      push(
        "RTC-008",
        "CRITICO",
        null,
        "Grupo totalizador <IBSCBSTot> ausente no XML",
        `Os itens destacam IBS/CBS (soma CBS=R$ ${sumItemCbs.toFixed(2)}, IBS=R$ ${sumItemIbs.toFixed(2)}), mas o bloco <total><IBSCBSTot> não foi gerado.`,
        "Atualizar layout XML do emissor para incluir <IBSCBSTot> sob <total> (rejeição certa de soma total)."
      );
    } else {
      if (nfe.totals.vCBS !== null && Math.abs(nfe.totals.vCBS - sumItemCbs) > 0.02) {
        push(
          "RTC-007",
          "CRITICO",
          null,
          "Divergência entre soma de vCBS dos itens e <IBSCBSTot><vCBS>",
          `Soma dos itens = R$ ${sumItemCbs.toFixed(2)} vs Total no XML = R$ ${nfe.totals.vCBS.toFixed(2)}.`,
          "Recalcular totalizador <IBSCBSTot> somando exatamente todos os itens."
        );
      }
      if (nfe.totals.vIBS !== null && Math.abs(nfe.totals.vIBS - sumItemIbs) > 0.02) {
        push(
          "RTC-007",
          "CRITICO",
          null,
          "Divergência entre soma de vIBS dos itens e <IBSCBSTot><vIBS>",
          `Soma dos itens (UF+Mun) = R$ ${sumItemIbs.toFixed(2)} vs Total no XML = R$ ${nfe.totals.vIBS.toFixed(2)}.`,
          "Recalcular totalizador <IBSCBSTot><vIBS>."
        );
      }
    }
  }

  const criticalCount = findings.filter((f) => f.severity === "CRITICO").length;
  const highCount = findings.filter((f) => f.severity === "ALTA").length;
  const score = Math.max(0, 100 - criticalCount * 22 - highCount * 10 - findings.filter((f) => f.severity === "MEDIA").length * 4);

  return {
    fileName: nfe.fileName,
    nNF: nfe.ide.numero,
    dhEmi: nfe.ide.dhEmi,
    emitNome: nfe.emit.xNome,
    emitCnpj: nfe.emit.cnpj,
    emitUf: nfe.emit.uf,
    emitCrt: nfe.emit.crt,
    destUf: nfe.dest.uf,
    vNF: nfe.totals.vNF,
    itemCount: nfe.items.length,
    complianceScore: score,
    status: criticalCount > 0 ? "REJEICAO_PROVAVEL" : highCount > 0 ? "REVISAO_URGENTE" : "CONFORME",
    findings,
  };
}

export function simulateTransition(nfes) {
  let totalNetRevenue = 0;
  let totalLegacyPisCofins = 0;
  let totalLegacyIcms = 0;
  let weightedEffectiveFactorSum = 0;

  for (const nfe of nfes) {
    for (const item of nfe.items) {
      const cls = classifyNcm(item.ncm);
      const base = Math.max(0, item.vLiquido - item.legacy.vICMS - item.legacy.vPIS - item.legacy.vCOFINS);
      const effectiveMultiplier = (100 - cls.reductionPct) / 100;
      totalNetRevenue += base;
      weightedEffectiveFactorSum += base * effectiveMultiplier;
      totalLegacyPisCofins += item.legacy.vPIS + item.legacy.vCOFINS;
      totalLegacyIcms += item.legacy.vICMS;
    }
  }

  const avgEffectiveFactor = totalNetRevenue > 0 ? weightedEffectiveFactorSum / totalNetRevenue : 1;
  const currentTotalTax = round2(totalLegacyPisCofins + totalLegacyIcms);

  const years = TRANSITION_SCHEDULE.map((row) => {
    const legacyTax = round2(
      totalLegacyPisCofins * row.legacyPisCofinsFactor +
      totalLegacyIcms * row.legacyIcmsIssFactor
    );
    // In 2026 test year, CBS/IBS is compensated with PIS/COFINS (net extra cash impact ~ 0 if compliant)
    const grossCbs = round2((weightedEffectiveFactorSum * row.cbsRate) / 100);
    const grossIbs = round2((weightedEffectiveFactorSum * row.ibsRate) / 100);
    const netTotalTax = row.year === 2026 ? legacyTax : round2(legacyTax + grossCbs + grossIbs);
    const deltaBrl = round2(netTotalTax - currentTotalTax);
    const deltaPct = currentTotalTax > 0 ? round2((deltaBrl / currentTotalTax) * 100) : 0;

    return {
      year: row.year,
      phase: row.phase,
      legacyTaxBrl: legacyTax,
      cbsBrl: grossCbs,
      ibsBrl: grossIbs,
      totalEffectiveTaxBrl: netTotalTax,
      deltaVsCurrentBrl: deltaBrl,
      deltaVsCurrentPct: deltaPct,
      effectiveRatePct: totalNetRevenue > 0 ? round2((netTotalTax / totalNetRevenue) * 100) : 0,
    };
  });

  return {
    baseLiquidaTotalBrl: round2(totalNetRevenue),
    cargaAtualEstimadaBrl: currentTotalTax,
    fatorEfetivoCatalogoPct: round2(avgEffectiveFactor * 100),
    years,
  };
}

export function auditBatchXmls(xmlFiles) {
  const parsedNfes = [];
  const parseErrors = [];
  const nfeReports = [];
  const catalogMap = new Map();

  for (const file of xmlFiles) {
    try {
      const nfe = parseNfeXml(file.content, file.name);
      parsedNfes.push(nfe);
      nfeReports.push(auditSingleNfe(nfe));

      for (const item of nfe.items) {
        const key = `${item.cProd || item.xProd}::${item.ncm}`;
        if (!catalogMap.has(key)) {
          const cls = classifyNcm(item.ncm);
          catalogMap.set(key, {
            cProd: item.cProd || "-",
            xProd: item.xProd || "-",
            ncm: item.ncm || "-",
            occurrences: 0,
            totalVProd: 0,
            currentCst: item.ibscbs?.cst || "(ausente)",
            currentCClassTrib: item.ibscbs?.cClassTrib || "(ausente)",
            suggestedCst: cls.suggestedCst,
            suggestedCClassTrib: cls.suggestedCClassTrib,
            reductionPct: cls.reductionPct,
            regime: cls.regime,
            legalRef: cls.legalRef,
            isSelectiveRisk: cls.isSelectiveRisk,
            needsUpdate:
              !item.ibscbs ||
              item.ibscbs.cst !== cls.suggestedCst ||
              item.ibscbs.cClassTrib !== cls.suggestedCClassTrib ||
              !cls.validFormat,
            note: cls.note,
          });
        }
        const entry = catalogMap.get(key);
        entry.occurrences++;
        entry.totalVProd = round2(entry.totalVProd + item.vProd);
      }
    } catch (err) {
      parseErrors.push({ fileName: file.name, error: err.message });
    }
  }

  const allFindings = nfeReports.flatMap((r) => r.findings);
  const catalog = [...catalogMap.values()].sort((a, b) => Number(b.needsUpdate) - Number(a.needsUpdate) || b.totalVProd - a.totalVProd);
  const simulation = simulateTransition(parsedNfes);

  const avgScore =
    nfeReports.length > 0
      ? Math.round(nfeReports.reduce((s, r) => s + r.complianceScore, 0) / nfeReports.length)
      : 0;

  return {
    auditedAt: new Date().toISOString(),
    summary: {
      totalFiles: xmlFiles.length,
      validNfes: parsedNfes.length,
      parseErrorsCount: parseErrors.length,
      totalItems: parsedNfes.reduce((s, n) => s + n.items.length, 0),
      uniqueSkus: catalog.length,
      skusNeedingReclassification: catalog.filter((c) => c.needsUpdate).length,
      totalValueBrl: round2(parsedNfes.reduce((s, n) => s + n.totals.vNF, 0)),
      avgComplianceScore: avgScore,
      criticalFindings: allFindings.filter((f) => f.severity === "CRITICO").length,
      highFindings: allFindings.filter((f) => f.severity === "ALTA").length,
      mediumFindings: allFindings.filter((f) => f.severity === "MEDIA").length,
      infoFindings: allFindings.filter((f) => f.severity === "INFO").length,
      nfesAtRejectionRisk: nfeReports.filter((r) => r.status === "REJEICAO_PROVAVEL").length,
    },
    parseErrors,
    nfeReports,
    findings: allFindings,
    catalog,
    simulation,
  };
}
