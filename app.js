import { auditBatchXmls } from "./src/rtc-engine.mjs";
import { exportCatalogCsv, exportWhiteLabelHtmlReport } from "./src/report-generator.mjs";

let currentResult = null;

function brl(n) {
  return Number(n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function renderSvgChart(years) {
  const maxTax = Math.max(1, ...years.map((y) => y.totalEffectiveTaxBrl));
  const w = 780;
  const h = 210;
  const pad = 34;
  const barW = Math.floor((w - pad * 2) / years.length) - 14;

  const bars = years
    .map((y, idx) => {
      const x = pad + idx * (barW + 14);
      const bh = Math.max(6, Math.round(((y.totalEffectiveTaxBrl / maxTax) * (h - 70))));
      const yPos = h - 32 - bh;
      const fill = y.year === 2026 ? "#64748b" : y.year === 2027 ? "#0f766e" : "#0284c7";
      return `
        <g>
          <rect x="${x}" y="${yPos}" width="${barW}" height="${bh}" rx="6" fill="${fill}" />
          <text x="${x + barW / 2}" y="${yPos - 6}" text-anchor="middle" font-size="10" fill="#0f172a" font-weight="700">${(y.totalEffectiveTaxBrl / 1000).toFixed(1)}k</text>
          <text x="${x + barW / 2}" y="${h - 12}" text-anchor="middle" font-size="11" fill="#334155" font-weight="700">${y.year}</text>
        </g>`;
    })
    .join("");

  return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" role="img" aria-label="Evolução da carga tributária 2026 a 2033">
    <line x1="${pad}" y1="${h - 32}" x2="${w - pad}" y2="${h - 32}" stroke="#cbd5e1" stroke-width="1"/>
    ${bars}
  </svg>`;
}

function renderFindings(severityFilter = "ALL") {
  const tbody = document.querySelector("#findings-tbody");
  if (!currentResult || !tbody) return;
  const list =
    severityFilter === "ALL"
      ? currentResult.findings
      : currentResult.findings.filter((f) => f.severity === severityFilter);

  tbody.innerHTML = "";
  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5">Nenhum achado neste filtro.</td></tr>`;
    return;
  }

  for (const f of list) {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><span class="sev sev-${f.severity}">${f.severity}</span></td>
      <td><code>${f.code}</code></td>
      <td>NF ${f.nNF}${f.nItem ? `<br><small>Item ${f.nItem}</small>` : ""}</td>
      <td><strong>${f.title}</strong><br><small class="muted">${f.detail}</small></td>
      <td>${f.fix}</td>
    `;
    tbody.append(tr);
  }
}

function renderResults(res) {
  currentResult = res;
  const s = res.summary;
  document.querySelector("#resultados").hidden = false;
  document.querySelector("#cnt-findings").textContent = String(res.findings.length);
  document.querySelector("#cnt-catalog").textContent = String(res.catalog.length);

  document.querySelector("#kpi-grid").innerHTML = `
    <div class="kpi-card"><span>Conformidade Média</span><strong style="color:${s.avgComplianceScore >= 80 ? "#15803d" : "#b91c1c"}">${s.avgComplianceScore}%</strong></div>
    <div class="kpi-card"><span>NF-es Auditadas</span><strong>${s.validNfes} <small style="font-size:0.85rem;color:#64748b">(${s.totalItems} itens)</small></strong></div>
    <div class="kpi-card"><span>Erros Críticos</span><strong style="color:#b91c1c">${s.criticalFindings}</strong></div>
    <div class="kpi-card"><span>SKUs p/ Reclassificar</span><strong style="color:#b45309">${s.skusNeedingReclassification}/${s.uniqueSkus}</strong></div>
    <div class="kpi-card"><span>Volume Fiscal</span><strong>${brl(s.totalValueBrl)}</strong></div>
  `;

  renderFindings(document.querySelector("#severity-filter").value);

  const catTbody = document.querySelector("#catalog-tbody");
  catTbody.innerHTML = "";
  for (const c of res.catalog) {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><code>${c.cProd}</code></td>
      <td>${c.xProd}</td>
      <td><code>${c.ncm}</code></td>
      <td>${brl(c.totalVProd)}</td>
      <td>${c.currentCst} / ${c.currentCClassTrib}</td>
      <td><strong>${c.suggestedCst} / ${c.suggestedCClassTrib}</strong></td>
      <td>${c.regime}<br><small class="muted">${c.legalRef}</small></td>
      <td>${c.needsUpdate ? `<span class="badge-fix">AJUSTAR</span>` : `<span class="badge-ok">OK</span>`}</td>
    `;
    catTbody.append(tr);
  }

  const sim = res.simulation;
  document.querySelector("#sim-summary").innerHTML = `
    <div><strong>Base Líquida Auditada:</strong> ${brl(sim.baseLiquidaTotalBrl)}</div>
    <div><strong>Carga Atual Estimada:</strong> ${brl(sim.cargaAtualEstimadaBrl)}</div>
    <div><strong>Fator Efetivo do Mix NCM:</strong> ${sim.fatorEfetivoCatalogoPct}% (reflete Cesta Básica 0% e reduções 60%)</div>
  `;
  document.querySelector("#sim-chart").innerHTML = renderSvgChart(sim.years);

  const simTbody = document.querySelector("#sim-tbody");
  simTbody.innerHTML = "";
  for (const y of sim.years) {
    const tr = document.createElement("tr");
    const color = y.deltaVsCurrentBrl > 0 ? "#b91c1c" : "#15803d";
    tr.innerHTML = `
      <td><strong>${y.year}</strong></td>
      <td>${y.phase}</td>
      <td>${brl(y.legacyTaxBrl)}</td>
      <td>${brl(y.cbsBrl)}</td>
      <td>${brl(y.ibsBrl)}</td>
      <td><strong>${brl(y.totalEffectiveTaxBrl)}</strong> (${y.effectiveRatePct}%)</td>
      <td style="color:${color};font-weight:700">${y.deltaVsCurrentBrl >= 0 ? "+" : ""}${brl(y.deltaVsCurrentBrl)} (${y.deltaVsCurrentPct}%)</td>
    `;
    simTbody.append(tr);
  }
}

async function handleFiles(fileList) {
  const xmlFiles = [];
  for (const f of fileList) {
    if (!f.name.toLowerCase().endsWith(".xml")) continue;
    xmlFiles.push({ name: f.name, content: await f.text() });
  }
  if (xmlFiles.length === 0) return;
  renderResults(auditBatchXmls(xmlFiles));
}

async function loadDemoSamples() {
  const names = [
    "01-nfe-2026-conforme.xml",
    "02-nfe-2026-erros-criticos-cesta-basica.xml",
    "03-nfe-2027-sem-ibscbs-dupla-tributacao.xml",
    "04-nfe-simples-nacional-b2b.xml",
  ];
  const files = await Promise.all(
    names.map(async (name) => {
      const r = await fetch(`./samples/${name}`);
      return { name, content: await r.text() };
    })
  );
  renderResults(auditBatchXmls(files));
}

document.querySelector("#load-demo-btn").addEventListener("click", loadDemoSamples);
document.querySelector("#xml-input").addEventListener("change", (e) => handleFiles(e.target.files));
document.querySelector("#severity-filter").addEventListener("change", (e) => renderFindings(e.target.value));

const drop = document.querySelector("#auditor");
drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("dragover"); });
drop.addEventListener("dragleave", () => drop.classList.remove("dragover"));
drop.addEventListener("drop", (e) => {
  e.preventDefault();
  drop.classList.remove("dragover");
  handleFiles(e.dataTransfer.files);
});

document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    document.querySelector(`#tab-${btn.dataset.tab}`).classList.add("active");
  });
});

document.querySelector("#export-csv-btn").addEventListener("click", () => {
  if (!currentResult) return;
  downloadFile("catalogo-de-para-cclasstrib-rtc2027.csv", exportCatalogCsv(currentResult), "text/csv;charset=utf-8");
});

document.querySelector("#export-json-btn").addEventListener("click", () => {
  if (!currentResult) return;
  downloadFile("auditoria-fiscalpulse-rtc2027.json", JSON.stringify(currentResult, null, 2), "application/json");
});

function buildWhiteLabel() {
  return exportWhiteLabelHtmlReport(currentResult, {
    firmName: document.querySelector("#wl-firm").value,
    accountantCrc: document.querySelector("#wl-crc").value,
    clientName: document.querySelector("#wl-client").value,
  });
}

document.querySelector("#export-html-btn").addEventListener("click", () => {
  if (!currentResult) return;
  downloadFile("relatorio-executivo-rtc2027.html", buildWhiteLabel(), "text/html;charset=utf-8");
});

document.querySelector("#preview-html-btn").addEventListener("click", () => {
  if (!currentResult) return;
  const win = window.open("", "_blank");
  if (win) {
    win.document.write(buildWhiteLabel());
    win.document.close();
  }
});
