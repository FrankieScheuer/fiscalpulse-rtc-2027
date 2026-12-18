/**
 * src/report-generator.mjs
 * Pure ESM (Browser + Node.js) exporter for:
 *  1. ERP-ready NCM -> cClassTrib CSV De-Para table (UTF-8 BOM + semicolon for Brazilian Excel)
 *  2. Printable White-Label Executive Audit Report (HTML -> Save as PDF)
 */

function escHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function brl(n) {
  return Number(n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function exportCatalogCsv(batchResult) {
  const header = [
    "SKU",
    "DESCRICAO_PRODUTO",
    "NCM",
    "OCORRENCIAS",
    "VOLUME_BRL",
    "CST_ATUAL_XML",
    "CCLASSTRIB_ATUAL_XML",
    "CST_SUGERIDO_LC214",
    "CCLASSTRIB_SUGERIDO",
    "REDUCAO_ALIQUOTA_PCT",
    "REGIME_LC214",
    "ALERTA_IMPOSTO_SELETIVO",
    "PRECISA_AJUSTE",
    "BASE_LEGAL",
    "OBSERVACAO_TECNICA",
  ];
  const rows = [header.join(";")];
  for (const c of batchResult.catalog) {
    const vals = [
      c.cProd,
      c.xProd,
      c.ncm,
      c.occurrences,
      c.totalVProd.toFixed(2).replace(".", ","),
      c.currentCst,
      c.currentCClassTrib,
      c.suggestedCst,
      c.suggestedCClassTrib,
      `${c.reductionPct}%`,
      c.regime,
      c.isSelectiveRisk ? "SIM" : "NAO",
      c.needsUpdate ? "SIM" : "NAO",
      c.legalRef,
      c.note,
    ].map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`);
    rows.push(vals.join(";"));
  }
  return "\uFEFF" + rows.join("\r\n");
}

export function exportWhiteLabelHtmlReport(
  batchResult,
  { firmName = "FiscalPulse RTC 2027 — Auditoria Tributária", clientName = "Carteira Analisada", accountantCrc = "" } = {}
) {
  const s = batchResult.summary;
  const sim = batchResult.simulation;
  const dateStr = new Date(batchResult.auditedAt).toLocaleString("pt-BR");

  const findingsRows = batchResult.findings
    .slice(0, 120)
    .map(
      (f) => `
      <tr>
        <td><span class="sev sev-${escHtml(f.severity)}">${escHtml(f.severity)}</span></td>
        <td><code>${escHtml(f.code)}</code></td>
        <td>NF ${escHtml(f.nNF)}${f.nItem ? ` / Item ${f.nItem}` : ""}</td>
        <td><strong>${escHtml(f.title)}</strong><br><small>${escHtml(f.detail)}</small></td>
        <td>${escHtml(f.fix)}</td>
      </tr>`
    )
    .join("");

  const catalogRows = batchResult.catalog
    .slice(0, 100)
    .map(
      (c) => `
      <tr>
        <td><code>${escHtml(c.cProd)}</code></td>
        <td>${escHtml(c.xProd)}</td>
        <td><code>${escHtml(c.ncm)}</code></td>
        <td>${escHtml(c.currentCst)} / ${escHtml(c.currentCClassTrib)}</td>
        <td><strong>${escHtml(c.suggestedCst)} / ${escHtml(c.suggestedCClassTrib)}</strong></td>
        <td>${escHtml(c.regime)}</td>
        <td>${c.needsUpdate ? "<strong style='color:#b91c1c'>AJUSTAR</strong>" : "<span style='color:#15803d'>OK</span>"}</td>
      </tr>`
    )
    .join("");

  const simRows = sim.years
    .map(
      (y) => `
      <tr>
        <td><strong>${y.year}</strong></td>
        <td>${escHtml(y.phase)}</td>
        <td>${brl(y.legacyTaxBrl)}</td>
        <td>${brl(y.cbsBrl)}</td>
        <td>${brl(y.ibsBrl)}</td>
        <td><strong>${brl(y.totalEffectiveTaxBrl)}</strong></td>
        <td style="color:${y.deltaVsCurrentBrl > 0 ? "#b91c1c" : "#15803d"}">${y.deltaVsCurrentBrl >= 0 ? "+" : ""}${brl(y.deltaVsCurrentBrl)} (${y.deltaVsCurrentPct}%)</td>
      </tr>`
    )
    .join("");

  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <title>Relatório Executivo Reforma Tributária 2027 — ${escHtml(clientName)}</title>
  <style>
    body { font-family: system-ui, -apple-system, Segoe UI, sans-serif; color: #0f172a; margin: 24px; line-height: 1.45; }
    .hdr { border-bottom: 3px solid #0f766e; padding-bottom: 12px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: end; }
    .hdr h1 { margin: 0; font-size: 20px; color: #0f172a; }
    .hdr .meta { text-align: right; font-size: 12px; color: #475569; }
    .kpis { display: grid; grid-template-columns: repeat(5, 1fr); gap: 10px; margin-bottom: 22px; }
    .kpi { border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px; background: #f8fafc; }
    .kpi span { display: block; font-size: 11px; color: #475569; text-transform: uppercase; font-weight: 700; }
    .kpi strong { font-size: 20px; color: #0f172a; }
    h2 { font-size: 15px; margin-top: 24px; border-left: 4px solid #0f766e; padding-left: 8px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 8px; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; vertical-align: top; }
    th { background: #0f172a; color: #fff; }
    .sev { padding: 2px 6px; border-radius: 4px; font-weight: 700; font-size: 10px; }
    .sev-CRITICO { background: #fee2e2; color: #991b1b; }
    .sev-ALTA { background: #ffedd5; color: #9a3412; }
    .sev-MEDIA { background: #fef3c7; color: #92400e; }
    .sev-INFO { background: #e0f2fe; color: #075985; }
    .disclaimer { margin-top: 28px; font-size: 11px; color: #475569; background: #f1f5f9; padding: 10px; border-radius: 6px; }
    @media print { body { margin: 8mm; } }
  </style>
</head>
<body>
  <div class="hdr">
    <div>
      <h1>Diagnóstico de Prontidão — Reforma Tributária 2027 (NT 2025.002 / LC 214/2025)</h1>
      <div><strong>Cliente:</strong> ${escHtml(clientName)} | <strong>Responsável:</strong> ${escHtml(firmName)} ${accountantCrc ? `(${escHtml(accountantCrc)})` : ""}</div>
    </div>
    <div class="meta">Gerado em ${escHtml(dateStr)}<br>Motor FiscalPulse RTC 2027</div>
  </div>

  <div class="kpis">
    <div class="kpi"><span>Conformidade Média</span><strong>${s.avgComplianceScore}%</strong></div>
    <div class="kpi"><span>NF-es Auditadas</span><strong>${s.validNfes}</strong></div>
    <div class="kpi"><span>Erros Críticos</span><strong style="color:#b91c1c">${s.criticalFindings}</strong></div>
    <div class="kpi"><span>SKUs p/ Reclassificar</span><strong style="color:#b45309">${s.skusNeedingReclassification}/${s.uniqueSkus}</strong></div>
    <div class="kpi"><span>Volume Auditado</span><strong>${brl(s.totalValueBrl)}</strong></div>
  </div>

  <h2>1. Achados de Auditoria Técnica (NT 2025.002 — Grupo UB gIBSCBS)</h2>
  <table>
    <thead><tr><th>Severidade</th><th>Regra</th><th>NF / Item</th><th>Diagnóstico</th><th>Ação Corretiva no ERP</th></tr></thead>
    <tbody>${findingsRows || "<tr><td colspan='5'>Nenhuma inconformidade identificada.</td></tr>"}</tbody>
  </table>

  <h2>2. Tabela De-Para de Catálogo (NCM → CST / cClassTrib — LC 214/2025)</h2>
  <table>
    <thead><tr><th>SKU</th><th>Descrição</th><th>NCM</th><th>Atual no XML</th><th>Sugerido LC 214</th><th>Regime Identificado</th><th>Status</th></tr></thead>
    <tbody>${catalogRows}</tbody>
  </table>

  <h2>3. Simulação da Transição Tributária (2026–2033) sobre a Base Auditada (${brl(sim.baseLiquidaTotalBrl)})</h2>
  <table>
    <thead><tr><th>Ano</th><th>Marco Legal</th><th>Tributos Atuais</th><th>CBS Estimada</th><th>IBS Estimado</th><th>Carga Total</th><th>Variação vs Atual</th></tr></thead>
    <tbody>${simRows}</tbody>
  </table>

  <div class="disclaimer">
    <strong>Aviso Técnico e Legal:</strong> Este diagnóstico é uma ferramenta auxiliar de engenharia fiscal baseada na EC 132/2023, LC 214/2025 e Nota Técnica 2025.002.
    Alíquotas de referência da simulação (CBS 8,8% / IBS 17,7%) refletem estimativas oficiais da Fazenda e estão sujeitas a regulamentação definitiva.
    A parametrização final no ERP deve ser revisada e assinada por profissional contábil habilitado (CRC) conforme a versão vigente do Informe Técnico no Portal Nacional da NF-e.
  </div>
</body>
</html>`;
}
