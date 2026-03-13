import type { ReportMetaLine, ReportSection } from "@/lib/pdf-export";

export interface BrandedSpreadsheetExportOptions {
  filename: string;
  title: string;
  subtitle?: string;
  reportLabel?: string;
  clinicName: string;
  leadText?: string;
  author?: string;
  footerLabel?: string;
  sheetName?: string;
  meta?: ReportMetaLine[];
  sections?: ReportSection[];
  headers: string[];
  rows: string[][];
  emptyMessage: string;
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizeFilename(value: string) {
  return value
    .trim()
    .replace(/[<>:"/\\|?*\u0000-\u001F]+/g, "-")
    .replace(/\s+/g, " ")
    .replace(/-+/g, "-");
}

function normalizeMeta(meta: ReportMetaLine[] | undefined) {
  return (meta ?? [])
    .map((item) => ({
      label: item.label.replace(/\s+/g, " ").trim(),
      value: item.value.replace(/\s+/g, " ").trim()
    }))
    .filter((item) => item.label.length > 0 && item.value.length > 0);
}

function normalizeLines(lines: string[]) {
  return lines
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter((line) => line.length > 0)
    .filter((line) => line !== "-")
    .filter((line) => !/:\s*-$/.test(line));
}

function normalizeSections(sections: ReportSection[] | undefined) {
  return (sections ?? [])
    .map((section) => ({
      title: section.title.replace(/\s+/g, " ").trim(),
      lines: normalizeLines(section.lines)
    }))
    .filter((section) => section.title.length > 0 && section.lines.length > 0);
}

function buildFooterLabel(options: BrandedSpreadsheetExportOptions) {
  if (options.footerLabel?.trim()) {
    return options.footerLabel.trim();
  }

  const label = options.reportLabel?.trim() || options.title.trim();
  const author = options.author?.trim() || options.clinicName.trim();
  return `${label} - Emitido por ${author}`;
}

export function buildBrandedSpreadsheetHtml(options: BrandedSpreadsheetExportOptions) {
  const meta = normalizeMeta(options.meta);
  const sections = normalizeSections(options.sections);
  const sheetName = escapeHtml((options.sheetName?.trim() || options.title).slice(0, 31));
  const footerLabel = escapeHtml(buildFooterLabel(options));
  const reportLabel = escapeHtml(options.reportLabel?.trim() || "Relatório exportado");
  const subtitle = options.subtitle?.trim() ? `<p class="subtitle">${escapeHtml(options.subtitle.trim())}</p>` : "";
  const leadText = options.leadText?.trim() ? `<p class="lead">${escapeHtml(options.leadText.trim())}</p>` : "";
  const metaMarkup =
    meta.length > 0
      ? `
        <div class="meta-card">
          <div class="meta-title">Dados do documento</div>
          ${meta
            .map(
              (item) => `
                <div class="meta-row">
                  <span class="meta-label">${escapeHtml(item.label)}</span>
                  <strong class="meta-value">${escapeHtml(item.value)}</strong>
                </div>
              `
            )
            .join("")}
        </div>
      `
      : "";
  const sectionsMarkup =
    sections.length > 0
      ? `
        <div class="section-heading">
          <div class="section-title">Contexto do relatório</div>
          <div class="section-subtitle">Identificação da clínica e do recorte que acompanham este arquivo.</div>
        </div>
        <div class="section-grid">
          ${sections
            .map(
              (section) => `
                <div class="section-card">
                  <div class="section-card-title">${escapeHtml(section.title)}</div>
                  ${section.lines.map((line) => `<div class="section-line">${escapeHtml(line)}</div>`).join("")}
                </div>
              `
            )
            .join("")}
        </div>
      `
      : "";
  const tableRows =
    options.rows.length > 0
      ? options.rows
          .map(
            (row) => `
              <tr>
                ${row.map((value) => `<td>${escapeHtml(value).replace(/\n/g, "<br />")}</td>`).join("")}
              </tr>
            `
          )
          .join("")
      : `
        <tr>
          <td class="empty-cell" colspan="${options.headers.length}">${escapeHtml(options.emptyMessage)}</td>
        </tr>
      `;

  return `
    <!doctype html>
    <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" lang="pt-BR">
      <head>
        <meta charset="utf-8" />
        <meta http-equiv="Content-Type" content="application/vnd.ms-excel; charset=UTF-8" />
        <title>${escapeHtml(options.title)}</title>
        <!--[if gte mso 9]>
          <xml>
            <x:ExcelWorkbook>
              <x:ExcelWorksheets>
                <x:ExcelWorksheet>
                  <x:Name>${sheetName}</x:Name>
                  <x:WorksheetOptions>
                    <x:DisplayGridlines />
                  </x:WorksheetOptions>
                </x:ExcelWorksheet>
              </x:ExcelWorksheets>
            </x:ExcelWorkbook>
          </xml>
        <![endif]-->
        <style>
          body {
            margin: 24px;
            font-family: "Segoe UI", Arial, sans-serif;
            color: #1b2735;
            background: #f5f7fa;
          }

          .sheet {
            max-width: 1200px;
          }

          .header {
            display: table;
            width: 100%;
            border: 1px solid #bac4d0;
            border-radius: 12px;
            background: #ffffff;
            margin-bottom: 18px;
          }

          .header-main,
          .header-side {
            display: table-cell;
            vertical-align: top;
            padding: 18px 20px;
          }

          .header-side {
            width: 280px;
            border-left: 1px solid #d8dfe7;
            background: #fbfcfd;
          }

          .eyebrow {
            margin: 0 0 8px;
            font-size: 11px;
            font-weight: 700;
            letter-spacing: 0.12em;
            text-transform: uppercase;
            color: #354c65;
          }

          .clinic-name {
            margin: 0 0 8px;
            font-size: 22px;
            font-weight: 700;
            color: #182638;
          }

          .report-title {
            margin: 0;
            font-size: 18px;
            font-weight: 700;
            color: #1b2735;
          }

          .subtitle,
          .lead {
            margin: 10px 0 0;
            font-size: 12px;
            line-height: 1.6;
            color: #647180;
          }

          .meta-title,
          .section-title,
          .table-title {
            margin: 0 0 10px;
            font-size: 12px;
            font-weight: 700;
            letter-spacing: 0.08em;
            text-transform: uppercase;
            color: #354c65;
          }

          .meta-row {
            margin: 0 0 12px;
          }

          .meta-label {
            display: block;
            margin-bottom: 3px;
            font-size: 11px;
            color: #647180;
          }

          .meta-value {
            font-size: 12px;
            color: #1b2735;
          }

          .section-heading {
            margin-bottom: 10px;
          }

          .section-subtitle {
            font-size: 12px;
            color: #647180;
          }

          .section-grid {
            display: table;
            width: 100%;
            border-spacing: 0 0;
            margin-bottom: 18px;
          }

          .section-card {
            display: inline-block;
            width: calc(50% - 8px);
            min-height: 120px;
            margin-right: 12px;
            margin-bottom: 12px;
            vertical-align: top;
            border: 1px solid #bac4d0;
            border-radius: 12px;
            background: #ffffff;
            padding: 16px;
            box-sizing: border-box;
          }

          .section-card:nth-child(2n) {
            margin-right: 0;
          }

          .section-card-title {
            margin: 0 0 10px;
            font-size: 14px;
            font-weight: 700;
            color: #182638;
          }

          .section-line {
            margin-bottom: 8px;
            font-size: 12px;
            color: #1b2735;
          }

          .table-card {
            border: 1px solid #bac4d0;
            border-radius: 12px;
            background: #ffffff;
            padding: 16px;
          }

          table {
            width: 100%;
            border-collapse: collapse;
            table-layout: fixed;
          }

          th,
          td {
            border: 1px solid #d8dfe7;
            padding: 9px 10px;
            text-align: left;
            vertical-align: top;
            font-size: 11px;
            line-height: 1.5;
          }

          th {
            background: #f1f4f7;
            color: #354c65;
            font-weight: 700;
          }

          tr:nth-child(even) td {
            background: #fafbfc;
          }

          .empty-cell {
            padding: 18px;
            color: #647180;
            font-style: italic;
            text-align: center;
          }

          .footer {
            margin-top: 14px;
            font-size: 11px;
            color: #647180;
          }
        </style>
      </head>
      <body>
        <div class="sheet">
          <div class="header">
            <div class="header-main">
              <p class="eyebrow">${reportLabel}</p>
              <h1 class="clinic-name">${escapeHtml(options.clinicName)}</h1>
              <h2 class="report-title">${escapeHtml(options.title)}</h2>
              ${subtitle}
              ${leadText}
            </div>
            ${metaMarkup ? `<div class="header-side">${metaMarkup}</div>` : ""}
          </div>

          ${sectionsMarkup}

          <div class="table-card">
            <div class="table-title">Dados exportados</div>
            <table>
              <thead>
                <tr>${options.headers.map((header) => `<th>${escapeHtml(header)}</th>`).join("")}</tr>
              </thead>
              <tbody>
                ${tableRows}
              </tbody>
            </table>
          </div>

          <div class="footer">${footerLabel}</div>
        </div>
      </body>
    </html>
  `;
}

export function exportBrandedSpreadsheet(options: BrandedSpreadsheetExportOptions) {
  const html = buildBrandedSpreadsheetHtml(options);
  const blob = new Blob([`\uFEFF${html}`], {
    type: "application/vnd.ms-excel;charset=utf-8;"
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = sanitizeFilename(options.filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}
