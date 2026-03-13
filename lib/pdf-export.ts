import type { jsPDF } from "jspdf";
import type { RowInput } from "jspdf-autotable";

type PdfOrientation = "portrait" | "landscape";
export type QuotePdfLayout = "complete" | "simple";

interface PdfMargin {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

interface PdfDocument extends jsPDF {
  lastAutoTable?: {
    finalY: number;
  };
}

export interface TablePdfExportOptions {
  filename: string;
  title: string;
  subtitle?: string;
  headers: string[];
  rows: string[][];
  emptyMessage: string;
  orientation?: PdfOrientation;
}

export interface ReportSection {
  title: string;
  lines: string[];
}

export interface ReportMetaLine {
  label: string;
  value: string;
}

export interface BrandedTablePdfExportOptions extends TablePdfExportOptions {
  clinicName: string;
  reportLabel?: string;
  leadText?: string;
  author?: string;
  footerLabel?: string;
  meta?: ReportMetaLine[];
  sections?: ReportSection[];
}

export interface QuotePdfSection extends ReportSection {
}

export interface QuotePdfItem {
  description: string;
  type: string;
  quantity: string;
  unitPrice: string;
  discount: string;
  total: string;
}

export interface QuotePdfSummaryLine {
  label: string;
  value: string;
  emphasize?: boolean;
}

export interface QuotePdfMetaLine extends ReportMetaLine {
}

export interface QuotePdfSignatureParty {
  label: string;
  name: string;
  detail?: string;
}

export interface QuotePdfExportOptions {
  filename: string;
  quoteLabel: string;
  clinicName: string;
  statusLabel: string;
  layout?: QuotePdfLayout;
  proposalTitle?: string;
  leadText?: string;
  meta: QuotePdfMetaLine[];
  clinicSection: QuotePdfSection;
  customerSection: QuotePdfSection;
  items: QuotePdfItem[];
  totals: QuotePdfSummaryLine[];
  signatures: QuotePdfSignatureParty[];
  acceptanceNote?: string;
  terms?: string;
  notes?: string;
  footer?: string;
  isDraft?: boolean;
}

function normalizeReportMetaLines(meta: ReportMetaLine[] | undefined) {
  return (meta ?? [])
    .map((item) => ({
      label: item.label.replace(/\s+/g, " ").trim(),
      value: item.value.replace(/\s+/g, " ").trim()
    }))
    .filter((item) => item.label.length > 0 && item.value.length > 0);
}

function normalizeReportSections(sections: ReportSection[] | undefined) {
  return (sections ?? [])
    .map((section) => ({
      title: section.title.replace(/\s+/g, " ").trim(),
      lines: cleanSectionLines(section.lines)
    }))
    .filter((section) => section.title.length > 0 && section.lines.length > 0);
}

function estimateTextHeight(
  doc: jsPDF,
  text: string,
  width: number,
  lineHeight: number
) {
  if (!text.trim()) return 0;
  return Math.max(1, doc.splitTextToSize(text.trim(), width).length) * lineHeight;
}

function buildBrandedTablePdfFooterLabel(options: BrandedTablePdfExportOptions) {
  if (options.footerLabel?.trim()) {
    return options.footerLabel.trim();
  }

  const label = options.reportLabel?.trim() || options.title.trim();
  const author = options.author?.trim() || options.clinicName.trim();
  return `${label} - Emitido por ${author}`;
}

async function createBrandedTablePdfDocument(options: BrandedTablePdfExportOptions) {
  const { jsPDF, autoTable } = await loadPdfRuntime();
  const margin = DEFAULT_MARGIN;
  const doc = new jsPDF({
    orientation: options.orientation ?? "landscape",
    unit: "pt",
    format: "a4",
    compress: true
  }) as PdfDocument;

  await ensurePdfFonts(doc);

  const meta = normalizeReportMetaLines(options.meta);
  const sections = normalizeReportSections(options.sections);
  const pageWidth = doc.internal.pageSize.getWidth();
  const contentWidth = pageWidth - margin.left - margin.right;
  const footerLabel = buildBrandedTablePdfFooterLabel(options);

  doc.setProperties({
    title: options.title,
    subject: options.subtitle ?? options.reportLabel ?? options.title,
    author: options.author?.trim() || options.clinicName
  });

  let cursorY = margin.top;
  const metaWidth = meta.length > 0 ? Math.min(220, contentWidth * 0.3) : 0;
  const metaGap = metaWidth > 0 ? 18 : 0;
  const textWidth = contentWidth - metaWidth - metaGap - 24;
  const reportLabel = options.reportLabel?.trim() || "Relatório exportado";
  const leadText = options.leadText?.trim() ?? "";
  const subtitle = options.subtitle?.trim() ?? "";
  const metaHeight =
    meta.length > 0
      ? Math.max(
          96,
          26 +
            meta.reduce(
              (total, item) =>
                total + estimateTextHeight(doc, `${item.label}: ${item.value}`, metaWidth - 28, 11.5) + 8,
              0
            ) +
            12
        )
      : 0;
  const textHeight =
    28 +
    estimateTextHeight(doc, reportLabel, textWidth, 11) +
    estimateTextHeight(doc, options.clinicName, textWidth, 18) +
    estimateTextHeight(doc, options.title, textWidth, 16) +
    estimateTextHeight(doc, subtitle, textWidth, 12) +
    estimateTextHeight(doc, leadText, textWidth, 11.5) +
    18;
  const headerHeight = Math.max(128, textHeight, metaHeight > 0 ? metaHeight + 20 : 0);

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...COLORS.lineStrong);
  doc.roundedRect(margin.left, cursorY, contentWidth, headerHeight, 6, 6, "FD");

  if (metaWidth > 0) {
    const metaX = pageWidth - margin.right - metaWidth - 12;
    doc.line(metaX - 10, cursorY + 12, metaX - 10, cursorY + headerHeight - 12);
    drawSectionCard(
      doc,
      {
        title: "Dados do documento",
        lines: meta.map((item) => `${item.label}: ${item.value}`)
      },
      metaX,
      cursorY + 10,
      metaWidth,
      headerHeight - 20
    );
  }

  let headerY = cursorY + 24;
  doc.setFont(PDF_FONT_FAMILY, "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(...COLORS.primary);
  headerY = addWrappedText(doc, reportLabel.toUpperCase(), margin.left + 16, headerY, textWidth, 11);

  doc.setFont(PDF_FONT_FAMILY, "bold");
  doc.setFontSize(17);
  doc.setTextColor(...COLORS.primaryDark);
  headerY = addWrappedText(doc, options.clinicName, margin.left + 16, headerY + 8, textWidth, 18);

  doc.setFont(PDF_FONT_FAMILY, "bold");
  doc.setFontSize(15);
  doc.setTextColor(...COLORS.text);
  headerY = addWrappedText(doc, options.title, margin.left + 16, headerY + 8, textWidth, 16);

  if (subtitle) {
    doc.setFont(PDF_FONT_FAMILY, "normal");
    doc.setFontSize(10);
    doc.setTextColor(...COLORS.text);
    headerY = addWrappedText(doc, subtitle, margin.left + 16, headerY + 8, textWidth, 12);
  }

  if (leadText) {
    doc.setFont(PDF_FONT_FAMILY, "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(...COLORS.muted);
    addWrappedText(doc, leadText, margin.left + 16, headerY + 10, textWidth, 11.5);
  }

  cursorY += headerHeight + 18;

  if (sections.length > 0) {
    cursorY = drawSectionHeading(
      doc,
      "Contexto do relatório",
      "Identificação da clínica e do recorte que acompanha este arquivo exportado.",
      cursorY,
      margin
    );

    const hasMultipleColumns = sections.length > 1;
    const columnGap = 12;
    const columnWidth = hasMultipleColumns ? (contentWidth - columnGap) / 2 : contentWidth;

    for (let index = 0; index < sections.length; index += hasMultipleColumns ? 2 : 1) {
      const rowSections = hasMultipleColumns
        ? sections.slice(index, index + 2)
        : sections.slice(index, index + 1);
      const rowHeight = Math.max(
        ...rowSections.map((section) => estimateSectionHeight(doc, section.title, section.lines, columnWidth))
      );

      cursorY = ensureSpace(doc, cursorY, rowHeight, margin);

      rowSections.forEach((section, sectionIndex) => {
        drawSectionCard(
          doc,
          section,
          margin.left + sectionIndex * (columnWidth + columnGap),
          cursorY,
          columnWidth,
          rowHeight
        );
      });

      cursorY += rowHeight + 18;
    }
  }

  cursorY = drawSectionHeading(
    doc,
    "Dados exportados",
    "Tabela preparada para conferência, impressão e compartilhamento institucional.",
    cursorY,
    margin
  );

  const body: RowInput[] =
    options.rows.length > 0
      ? options.rows
      : [[
          {
            content: options.emptyMessage,
            colSpan: options.headers.length,
            styles: {
              halign: "center" as const,
              fontStyle: "italic" as const,
              textColor: COLORS.muted
            }
          }
        ]];

  autoTable(doc, {
    startY: cursorY,
    margin,
    head: [options.headers],
    body,
    theme: "grid",
    styles: {
      font: PDF_FONT_FAMILY,
      fontSize: 9,
      cellPadding: 4,
      overflow: "linebreak",
      textColor: COLORS.text,
      lineColor: COLORS.line,
      lineWidth: 0.6,
      valign: "top"
    },
    headStyles: {
      fillColor: COLORS.headFill,
      textColor: COLORS.primary,
      fontStyle: "bold",
      lineColor: COLORS.lineStrong
    },
    alternateRowStyles: {
      fillColor: COLORS.alternateFill
    }
  });

  const totalPages = doc.getNumberOfPages();
  for (let page = 1; page <= totalPages; page += 1) {
    doc.setPage(page);
    drawPageFooter(doc, page, totalPages, margin, footerLabel);
  }

  return doc;
}
const DEFAULT_MARGIN: PdfMargin = {
  top: 42,
  right: 36,
  bottom: 34,
  left: 36
};

function color(red: number, green: number, blue: number): [number, number, number] {
  return [red, green, blue];
}

const COLORS = {
  primary: color(53, 76, 101),
  primaryDark: color(24, 38, 56),
  primarySoft: color(244, 247, 250),
  text: color(27, 39, 53),
  muted: color(100, 113, 128),
  line: color(216, 223, 231),
  lineStrong: color(186, 196, 208),
  headFill: color(241, 244, 247),
  alternateFill: color(249, 250, 252),
  draft: color(235, 238, 242)
};

const PDF_FONT_FAMILY = "NotoSans";
const PDF_FONT_REGULAR_FILE = "NotoSans-Regular.ttf";
const PDF_FONT_BOLD_FILE = "NotoSans-Bold.ttf";
let pdfFontAssetPromise: Promise<{ regular: string; bold: string }> | null = null;

function arrayBufferToBase64(buffer: ArrayBuffer) {
  let binary = "";
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;

  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
  }

  return btoa(binary);
}

async function loadPdfFontAssets() {
  if (!pdfFontAssetPromise) {
    pdfFontAssetPromise = Promise.all([
      fetch(`/fonts/${PDF_FONT_REGULAR_FILE}`).then(async (response) => {
        if (!response.ok) {
          throw new Error(`Falha ao carregar ${PDF_FONT_REGULAR_FILE}`);
        }

        return arrayBufferToBase64(await response.arrayBuffer());
      }),
      fetch(`/fonts/${PDF_FONT_BOLD_FILE}`).then(async (response) => {
        if (!response.ok) {
          throw new Error(`Falha ao carregar ${PDF_FONT_BOLD_FILE}`);
        }

        return arrayBufferToBase64(await response.arrayBuffer());
      })
    ]).then(([regular, bold]) => ({ regular, bold }));
  }

  return pdfFontAssetPromise;
}

async function ensurePdfFonts(doc: jsPDF) {
  const fonts = await loadPdfFontAssets();
  doc.addFileToVFS(PDF_FONT_REGULAR_FILE, fonts.regular);
  doc.addFont(PDF_FONT_REGULAR_FILE, PDF_FONT_FAMILY, "normal", "Identity-H");
  doc.addFileToVFS(PDF_FONT_BOLD_FILE, fonts.bold);
  doc.addFont(PDF_FONT_BOLD_FILE, PDF_FONT_FAMILY, "bold", "Identity-H");
}

async function loadPdfRuntime() {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable")
  ]);

  return {
    jsPDF,
    autoTable
  };
}

function sanitizeFilename(value: string) {
  return value
    .trim()
    .replace(/[<>:"/\\|?*\u0000-\u001F]+/g, "-")
    .replace(/\s+/g, " ")
    .replace(/-+/g, "-");
}

function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = sanitizeFilename(filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

function addWrappedText(
  doc: jsPDF,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
) {
  const lines = doc.splitTextToSize(text, maxWidth);
  doc.text(lines, x, y);
  return y + lines.length * lineHeight;
}

function cleanSectionLines(lines: string[]) {
  return lines
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter((line) => line.length > 0)
    .filter((line) => line !== "-")
    .filter((line) => !/:\s*-$/.test(line));
}

function buildQuotePdfFooterLabel(options: QuotePdfExportOptions) {
  return [
    `Or\u00e7amento ${options.quoteLabel}`,
    `Emitido por ${options.signatures[0]?.name ?? options.clinicName}`
  ].join(" - ");
}

function drawPageFooter(
  doc: jsPDF,
  pageNumber: number,
  totalPages: number,
  margin: PdfMargin,
  footerLabel?: string
) {
  const pageHeight = doc.internal.pageSize.getHeight();
  const pageWidth = doc.internal.pageSize.getWidth();
  const footerY = pageHeight - 12;

  doc.setDrawColor(...COLORS.line);
  doc.line(
    margin.left,
    pageHeight - margin.bottom + 2,
    pageWidth - margin.right,
    pageHeight - margin.bottom + 2
  );

  doc.setFont(PDF_FONT_FAMILY, "normal");
  doc.setFontSize(9);
  doc.setTextColor(...COLORS.muted);
  if (footerLabel?.trim()) {
    const lines = doc.splitTextToSize(
      footerLabel.trim(),
      pageWidth - margin.left - margin.right - 100
    );
    doc.text(lines[0] ?? "", margin.left, footerY);
  }

  doc.text(`P\u00e1gina ${pageNumber} de ${totalPages}`, pageWidth - margin.right, footerY, {
    align: "right"
  });
}

function ensureSpace(doc: jsPDF, currentY: number, requiredHeight: number, margin: PdfMargin) {
  const pageHeight = doc.internal.pageSize.getHeight();
  if (currentY + requiredHeight <= pageHeight - margin.bottom) {
    return currentY;
  }

  doc.addPage();
  return margin.top;
}

function drawSectionHeading(
  doc: jsPDF,
  title: string,
  subtitle: string,
  y: number,
  margin: PdfMargin
) {
  doc.setFont(PDF_FONT_FAMILY, "bold");
  doc.setFontSize(11.5);
  doc.setTextColor(...COLORS.primaryDark);
  doc.text(title, margin.left, y);

  doc.setFont(PDF_FONT_FAMILY, "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(...COLORS.muted);
  doc.text(subtitle, margin.left, y + 14);

  return y + 24;
}

function estimateSectionHeight(doc: jsPDF, title: string, lines: string[], width: number) {
  const contentWidth = width - 24;
  let height = 24;
  const sanitizedLines = cleanSectionLines(lines);

  height += Math.max(1, doc.splitTextToSize(title, contentWidth).length) * 13;
  for (const line of sanitizedLines) {
    height += Math.max(1, doc.splitTextToSize(line, contentWidth).length) * 11.5 + 2;
  }

  return Math.max(height + 10, 78);
}

function drawSectionCard(
  doc: jsPDF,
  section: QuotePdfSection,
  x: number,
  y: number,
  width: number,
  height: number
) {
  const contentWidth = width - 24;
  const sanitizedLines = cleanSectionLines(section.lines);
  let cursorY = y + 18;

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...COLORS.lineStrong);
  doc.roundedRect(x, y, width, height, 6, 6, "FD");

  doc.setFont(PDF_FONT_FAMILY, "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(...COLORS.primaryDark);
  cursorY = addWrappedText(doc, section.title, x + 12, cursorY, contentWidth, 12.5);
  cursorY += 4;

  doc.setFont(PDF_FONT_FAMILY, "normal");
  doc.setFontSize(9);
  doc.setTextColor(...COLORS.text);
  for (const line of sanitizedLines) {
    cursorY = addWrappedText(doc, line, x + 12, cursorY, contentWidth, 10.5);
    cursorY += 1.5;
  }
}

function drawDetailBlock(
  doc: jsPDF,
  title: string,
  content: string,
  y: number,
  pageWidth: number,
  margin: PdfMargin
) {
  const blockWidth = pageWidth - margin.left - margin.right;
  const contentWidth = blockWidth - 24;
  const lines = doc.splitTextToSize(content, contentWidth);
  const height = 24 + Math.max(1, lines.length) * 12 + 16;
  const nextY = ensureSpace(doc, y, height, margin);
  let cursorY = nextY + 22;

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...COLORS.lineStrong);
  doc.roundedRect(margin.left, nextY, blockWidth, height, 6, 6, "FD");

  doc.setFont(PDF_FONT_FAMILY, "bold");
  doc.setFontSize(11);
  doc.setTextColor(...COLORS.primaryDark);
  cursorY = addWrappedText(doc, title, margin.left + 12, cursorY, contentWidth, 13);
  cursorY += 6;

  doc.setFont(PDF_FONT_FAMILY, "normal");
  doc.setFontSize(10);
  doc.setTextColor(...COLORS.text);
  addWrappedText(doc, content, margin.left + 12, cursorY, contentWidth, 12);

  return nextY + height + 14;
}

function drawSignatureBlock(
  doc: jsPDF,
  signatures: QuotePdfSignatureParty[],
  acceptanceNote: string | undefined,
  y: number,
  pageWidth: number,
  margin: PdfMargin
) {
  const gap = 12;
  const blockWidth = pageWidth - margin.left - margin.right;
  const noteWidth = blockWidth - 24;
  const noteLines = acceptanceNote?.trim()
    ? doc.splitTextToSize(acceptanceNote.trim(), noteWidth)
    : [];
  const noteHeight = noteLines.length > 0 ? 30 + noteLines.length * 12 + 26 : 0;
  const columnWidth = signatures.length > 1 ? (blockWidth - gap) / 2 : blockWidth;
  const signatureHeight = 112;
  const requiredHeight = noteHeight + (signatures.length > 0 ? signatureHeight : 0) + 8;
  let cursorY = ensureSpace(doc, y, requiredHeight, margin);

  if (noteLines.length > 0) {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...COLORS.lineStrong);
    doc.roundedRect(margin.left, cursorY, blockWidth, noteHeight, 6, 6, "FD");

    doc.setFont(PDF_FONT_FAMILY, "bold");
    doc.setFontSize(11);
    doc.setTextColor(...COLORS.primaryDark);
    doc.text("Aceite e assinaturas", margin.left + 12, cursorY + 20);

    doc.setFont(PDF_FONT_FAMILY, "normal");
    doc.setFontSize(10);
    doc.setTextColor(...COLORS.text);
    doc.text(noteLines, margin.left + 12, cursorY + 38);

    doc.setFont(PDF_FONT_FAMILY, "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(...COLORS.muted);
    doc.text("Data do aceite: ____ / ____ / ______", margin.left + 12, cursorY + noteHeight - 10);

    cursorY += noteHeight + 14;
  }

  signatures.forEach((signature, index) => {
    const x = margin.left + index * (columnWidth + gap);

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...COLORS.lineStrong);
    doc.roundedRect(x, cursorY, columnWidth, signatureHeight, 6, 6, "FD");

    doc.setFont(PDF_FONT_FAMILY, "bold");
    doc.setFontSize(10);
    doc.setTextColor(...COLORS.primary);
    doc.text(signature.label, x + 14, cursorY + 20);

    doc.setDrawColor(...COLORS.lineStrong);
    doc.line(x + 14, cursorY + 70, x + columnWidth - 14, cursorY + 70);

    doc.setFont(PDF_FONT_FAMILY, "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(...COLORS.text);
    doc.text(signature.name, x + 14, cursorY + 86);

    if (signature.detail?.trim()) {
      doc.setFont(PDF_FONT_FAMILY, "normal");
      doc.setFontSize(9);
      doc.setTextColor(...COLORS.muted);
      addWrappedText(doc, signature.detail.trim(), x + 14, cursorY + 100, columnWidth - 28, 11);
    }
  });

  return cursorY + (signatures.length > 0 ? signatureHeight + 14 : 0);
}

function drawQuoteWatermark(
  doc: jsPDF,
  pageWidth: number,
  pageHeight: number,
  isDraft: boolean | undefined
) {
  if (!isDraft) {
    return;
  }

  doc.setFont(PDF_FONT_FAMILY, "bold");
  doc.setFontSize(44);
  doc.setTextColor(...COLORS.draft);
  doc.text("RASCUNHO", pageWidth / 2, pageHeight / 2, {
    align: "center",
    angle: 28
  });
}

async function createQuoteDocument(options: QuotePdfExportOptions) {
  const { jsPDF, autoTable } = await loadPdfRuntime();
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "pt",
    format: "a4",
    compress: true
  }) as PdfDocument;

  await ensurePdfFonts(doc);

  const margin = DEFAULT_MARGIN;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const contentWidth = pageWidth - margin.left - margin.right;
  const footerLabel = buildQuotePdfFooterLabel(options);

  doc.setProperties({
    title: `Or\u00e7amento ${options.quoteLabel}`,
    subject: options.proposalTitle?.trim() || options.clinicName,
    author: options.signatures[0]?.name ?? "CoVet"
  });

  drawQuoteWatermark(doc, pageWidth, pageHeight, options.isDraft);

  return {
    doc,
    autoTable,
    margin,
    pageWidth,
    pageHeight,
    contentWidth,
    footerLabel
  };
}

function drawTotalsCard(
  doc: jsPDF,
  totals: QuotePdfSummaryLine[],
  x: number,
  y: number,
  width: number
) {
  const height = 36 + Math.max(1, totals.length) * 18 + 12;

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...COLORS.lineStrong);
  doc.roundedRect(x, y, width, height, 6, 6, "FD");

  doc.setFont(PDF_FONT_FAMILY, "bold");
  doc.setFontSize(11);
  doc.setTextColor(...COLORS.primaryDark);
  doc.text("Resumo financeiro", x + 12, y + 22);

  let cursorY = y + 42;
  for (const line of totals) {
    const textColor = line.emphasize ? COLORS.primaryDark : COLORS.text;
    doc.setFont(PDF_FONT_FAMILY, line.emphasize ? "bold" : "normal");
    doc.setFontSize(line.emphasize ? 11 : 10);
    doc.setTextColor(textColor[0], textColor[1], textColor[2]);
    doc.text(line.label, x + 12, cursorY);
    doc.text(line.value, x + width - 12, cursorY, { align: "right" });
    cursorY += line.emphasize ? 20 : 18;
  }

  return height;
}

async function buildCompleteQuotePdfDocument(options: QuotePdfExportOptions) {
  const { doc, autoTable, margin, pageWidth, pageHeight, contentWidth, footerLabel } =
    await createQuoteDocument(options);
  let cursorY = margin.top;

  const clinicLines = cleanSectionLines(options.clinicSection.lines).filter(
    (line) => line !== options.clinicName
  );
  const customerLines = cleanSectionLines(options.customerSection.lines);
  const metaWidth = 188;
  const headerTextWidth = contentWidth - metaWidth - 28;
  const renderedClinicLines = clinicLines.slice(0, 5);
  const clinicInfoHeight = renderedClinicLines.reduce(
    (sum, line) => sum + Math.max(1, doc.splitTextToSize(line, headerTextWidth).length) * 10.5 + 2,
    0
  );
  const leadText = options.leadText?.trim() ?? "";
  const leadHeight = leadText
    ? Math.max(1, doc.splitTextToSize(leadText, headerTextWidth).length) * 11 + 8
    : 0;
  const metaHeight = Math.max(
    96,
    26 +
      options.meta.reduce(
        (sum, item) => sum + Math.max(1, doc.splitTextToSize(item.value, metaWidth - 28).length) * 12 + 10,
        0
      ) +
      12
  );
  const headerHeight = Math.max(112, metaHeight + 14, 38 + clinicInfoHeight + leadHeight);
  const metaX = pageWidth - margin.right - metaWidth;
  const metaY = cursorY + 10;

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...COLORS.lineStrong);
  doc.roundedRect(margin.left, cursorY, contentWidth, headerHeight, 6, 6, "FD");
  doc.line(metaX - 10, cursorY + 10, metaX - 10, cursorY + headerHeight - 10);
  drawSectionCard(
    doc,
    {
      title: "Dados do documento",
      lines: options.meta.map((item) => `${item.label}: ${item.value}`)
    },
    metaX,
    metaY,
    metaWidth,
    headerHeight - 20
  );

  let headerY = cursorY + 24;
  doc.setFont(PDF_FONT_FAMILY, "bold");
  doc.setFontSize(17);
  doc.setTextColor(...COLORS.primaryDark);
  headerY = addWrappedText(doc, options.clinicName, margin.left + 16, headerY, headerTextWidth, 18);

  doc.setFont(PDF_FONT_FAMILY, "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(...COLORS.text);
  for (const line of renderedClinicLines) {
    headerY = addWrappedText(doc, line, margin.left + 16, headerY + 5, headerTextWidth, 11);
  }

  if (leadText) {
    doc.setTextColor(...COLORS.muted);
    addWrappedText(doc, leadText, margin.left + 16, headerY + 9, headerTextWidth, 11.5);
  }

  cursorY += headerHeight + 14;

  doc.setFillColor(...COLORS.headFill);
  doc.setDrawColor(...COLORS.lineStrong);
  doc.roundedRect(margin.left, cursorY, contentWidth, 44, 4, 4, "FD");
  doc.setFont(PDF_FONT_FAMILY, "bold");
  doc.setFontSize(16);
  doc.setTextColor(...COLORS.primaryDark);
  doc.text("Orçamento", pageWidth / 2, cursorY + 20, { align: "center" });

  if (options.proposalTitle?.trim()) {
    doc.setFont(PDF_FONT_FAMILY, "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(...COLORS.text);
    doc.text(options.proposalTitle.trim(), pageWidth / 2, cursorY + 34, { align: "center" });
  }

  cursorY += 58;

  const sectionGap = 12;
  const sectionWidth = (contentWidth - sectionGap) / 2;
  const clinicHeight = estimateSectionHeight(
    doc,
    options.clinicSection.title,
    options.clinicSection.lines,
    sectionWidth
  );
  const customerHeight = estimateSectionHeight(
    doc,
    options.customerSection.title,
    options.customerSection.lines,
    sectionWidth
  );
  const sectionHeight = Math.max(clinicHeight, customerHeight);

  cursorY = drawSectionHeading(
    doc,
    "Informações do orçamento",
    "Dados da clínica emissora, do cliente e do atendimento vinculados a este documento.",
    cursorY,
    margin
  );
  cursorY = ensureSpace(doc, cursorY, sectionHeight, margin);
  drawSectionCard(doc, options.clinicSection, margin.left, cursorY, sectionWidth, sectionHeight);
  drawSectionCard(
    doc,
    options.customerSection,
    margin.left + sectionWidth + sectionGap,
    cursorY,
    sectionWidth,
    sectionHeight
  );

  cursorY += sectionHeight + 22;
  cursorY = drawSectionHeading(
    doc,
    "Itens or\u00e7ados",
    customerLines[0]
      ? `${customerLines[0]}${customerLines[1] ? ` \u2022 ${customerLines[1]}` : ""}`
      : "Escopo comercial considerado para esta proposta.",
    cursorY,
    margin
  );

  const itemBody: RowInput[] =
    options.items.length > 0
      ? options.items.map((item) => [
          `${item.description}\n${item.type}`,
          item.quantity,
          item.unitPrice,
          item.discount,
          item.total
        ])
      : [[
          {
            content: "Sem itens cadastrados.",
            colSpan: 5,
            styles: {
              halign: "center" as const,
              fontStyle: "italic" as const,
              textColor: COLORS.muted
            }
          }
        ]];

  autoTable(doc, {
    startY: cursorY,
    margin,
    head: [["Produto / servi\u00e7o", "Qtd.", "Unit\u00e1rio", "Desconto", "Valor"]],
    body: itemBody,
    theme: "grid",
    tableWidth: contentWidth,
    styles: {
      font: PDF_FONT_FAMILY,
      fontSize: 8.5,
      cellPadding: 3.5,
      minCellWidth: 0,
      overflow: "linebreak",
      textColor: COLORS.text,
      lineColor: COLORS.line,
      lineWidth: 0.6,
      valign: "top"
    },
    headStyles: {
      fillColor: COLORS.headFill,
      textColor: COLORS.primary,
      fontStyle: "bold",
      lineColor: COLORS.lineStrong
    },
    alternateRowStyles: {
      fillColor: COLORS.alternateFill
    },
    columnStyles: {
      0: { cellWidth: 255 },
      1: { cellWidth: 36, halign: "right" },
      2: { cellWidth: 76, halign: "right" },
      3: { cellWidth: 72, halign: "right" },
      4: { cellWidth: 72, halign: "right" }
    }
  });

  cursorY = (doc.lastAutoTable?.finalY ?? cursorY) + 18;
  const totalsWidth = 252;
  const totalsHeight = drawTotalsCard(
    doc,
    options.totals,
    pageWidth - margin.right - totalsWidth,
    cursorY,
    totalsWidth
  );
  cursorY += totalsHeight + 16;

  const detailSections = [
    options.terms?.trim()
      ? { title: "Condi\u00e7\u00f5es comerciais", content: options.terms.trim() }
      : null,
    options.notes?.trim()
      ? { title: "Observa\u00e7\u00f5es do respons\u00e1vel", content: options.notes.trim() }
      : null,
    options.footer?.trim()
      ? { title: "Orienta\u00e7\u00f5es finais", content: options.footer.trim() }
      : null
  ].filter((section): section is { title: string; content: string } => Boolean(section));

  for (const section of detailSections) {
    cursorY = drawDetailBlock(doc, section.title, section.content, cursorY, pageWidth, margin);
  }

  cursorY = drawSignatureBlock(
    doc,
    options.signatures,
    options.acceptanceNote,
    cursorY,
    pageWidth,
    margin
  );

  const totalPages = doc.getNumberOfPages();
  for (let page = 1; page <= totalPages; page += 1) {
    doc.setPage(page);
    drawPageFooter(doc, page, totalPages, margin, footerLabel);
  }

  return doc;
}

async function buildSimpleQuotePdfDocument(options: QuotePdfExportOptions) {
  const { doc, autoTable, margin, pageWidth, pageHeight, contentWidth, footerLabel } =
    await createQuoteDocument(options);
  let cursorY = margin.top;

  const clinicLines = cleanSectionLines(options.clinicSection.lines).filter(
    (line) => line !== options.clinicName
  );
  const customerLines = cleanSectionLines(options.customerSection.lines);
  const responsible = options.signatures[0];

  doc.setDrawColor(...COLORS.lineStrong);
  doc.rect(margin.left, cursorY, contentWidth, 58);
  doc.setFont(PDF_FONT_FAMILY, "bold");
  doc.setFontSize(20);
  doc.setTextColor(...COLORS.primaryDark);
  doc.text(options.clinicName, margin.left + 14, cursorY + 25);

  doc.setFont(PDF_FONT_FAMILY, "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(...COLORS.text);
  const clinicHeaderText = clinicLines.slice(0, 4).join(" | ");
  if (clinicHeaderText) {
    const headerLines = doc.splitTextToSize(clinicHeaderText, 240);
    doc.text(headerLines, pageWidth - margin.right - 240, cursorY + 20);
  }

  cursorY += 70;

  doc.setDrawColor(...COLORS.lineStrong);
  doc.rect(margin.left, cursorY, contentWidth, 28);
  doc.setFont(PDF_FONT_FAMILY, "bold");
  doc.setFontSize(14);
  doc.setTextColor(...COLORS.primaryDark);
  doc.text("Orçamento", pageWidth / 2, cursorY + 18, { align: "center" });

  cursorY += 40;

  const leftWidth = 220;
  const rightWidth = contentWidth - leftWidth - 24;
  const leftX = margin.left;
  const rightX = margin.left + leftWidth + 24;
  const customerBlock = customerLines.slice(0, 6);
  const leftInfo = [
    `C\u00f3digo: ${options.quoteLabel}`,
    `Data: ${options.meta.find((item) => item.label.toLowerCase().includes("emiss\u00e3o"))?.value ?? "-"}`,
    `Status: ${options.statusLabel}`,
    `Usu\u00e1rio: ${responsible?.name ?? options.clinicName}`
  ];
  const rightInfo = [
    `Respons\u00e1vel: ${responsible?.name ?? options.clinicName}`,
    ...customerBlock,
    responsible?.detail ? `Emiss\u00e3o: ${responsible.detail}` : ""
  ].filter(Boolean);

  let blockCursor = cursorY;
  doc.setFont(PDF_FONT_FAMILY, "normal");
  doc.setFontSize(10);
  doc.setTextColor(...COLORS.text);
  for (const line of leftInfo) {
    const [label, ...rest] = line.split(": ");
    doc.setFont(PDF_FONT_FAMILY, "bold");
    doc.text(`${label}:`, leftX, blockCursor);
    doc.setFont(PDF_FONT_FAMILY, "normal");
    doc.text(rest.join(": "), leftX + 52, blockCursor);
    blockCursor += 16;
  }

  blockCursor = cursorY;
  for (const line of rightInfo) {
    blockCursor = addWrappedText(doc, line, rightX, blockCursor, rightWidth, 12);
    blockCursor += 2;
  }

  cursorY = Math.max(cursorY + 76, blockCursor + 10);
  doc.setDrawColor(...COLORS.lineStrong);
  doc.line(margin.left, cursorY, pageWidth - margin.right, cursorY);
  cursorY += 14;

  const itemBody: RowInput[] =
    options.items.length > 0
      ? options.items.map((item) => [
          `${item.description}${item.type ? `\n${item.type}` : ""}`,
          item.quantity,
          item.unitPrice,
          item.total
        ])
      : [[
          {
            content: "Sem itens cadastrados.",
            colSpan: 4,
            styles: {
              halign: "center" as const,
              fontStyle: "italic" as const,
              textColor: COLORS.muted
            }
          }
        ]];

  autoTable(doc, {
    startY: cursorY,
    margin,
    head: [["Produto / servi\u00e7o", "Qtd.", "Unit\u00e1rio", "Valor"]],
    body: itemBody,
    theme: "grid",
    tableWidth: contentWidth,
    styles: {
      font: PDF_FONT_FAMILY,
      fontSize: 9,
      cellPadding: 4,
      minCellWidth: 0,
      overflow: "linebreak",
      textColor: COLORS.text,
      lineColor: COLORS.line,
      lineWidth: 0.6,
      valign: "top"
    },
    headStyles: {
      fillColor: COLORS.headFill,
      textColor: COLORS.primary,
      fontStyle: "bold",
      lineColor: COLORS.lineStrong
    },
    alternateRowStyles: {
      fillColor: COLORS.alternateFill
    },
    columnStyles: {
      0: { cellWidth: 294 },
      1: { cellWidth: 40, halign: "right" },
      2: { cellWidth: 86, halign: "right" },
      3: { cellWidth: 88, halign: "right" }
    }
  });

  cursorY = (doc.lastAutoTable?.finalY ?? cursorY) + 16;
  const totalsWidth = 240;
  const totalsHeight = drawTotalsCard(
    doc,
    options.totals,
    pageWidth - margin.right - totalsWidth,
    cursorY,
    totalsWidth
  );
  cursorY += totalsHeight + 16;

  const compactSections = [
    options.terms?.trim()
      ? { title: "Condi\u00e7\u00f5es comerciais", content: options.terms.trim() }
      : null,
    options.notes?.trim()
      ? { title: "Observações", content: options.notes.trim() }
      : null
  ].filter((section): section is { title: string; content: string } => Boolean(section));

  for (const section of compactSections) {
    cursorY = drawDetailBlock(doc, section.title, section.content, cursorY, pageWidth, margin);
  }

  cursorY = drawSignatureBlock(
    doc,
    options.signatures,
    options.acceptanceNote,
    cursorY,
    pageWidth,
    margin
  );

  if (options.footer?.trim()) {
    cursorY = drawDetailBlock(doc, "Orienta\u00e7\u00f5es finais", options.footer.trim(), cursorY, pageWidth, margin);
  }

  const totalPages = doc.getNumberOfPages();
  for (let page = 1; page <= totalPages; page += 1) {
    doc.setPage(page);
    drawPageFooter(doc, page, totalPages, margin, footerLabel);
  }

  return doc;
}

export async function exportTablePdf(options: TablePdfExportOptions) {
  const { jsPDF, autoTable } = await loadPdfRuntime();
  const margin = DEFAULT_MARGIN;
  const doc = new jsPDF({
    orientation: options.orientation ?? "landscape",
    unit: "pt",
    format: "a4",
    compress: true
  });

  await ensurePdfFonts(doc);

  const pageWidth = doc.internal.pageSize.getWidth();
  const contentWidth = pageWidth - margin.left - margin.right;
  let cursorY = margin.top;

  doc.setProperties({
    title: options.title,
    subject: options.subtitle ?? options.title,
    author: "CoVet"
  });

  doc.setFont(PDF_FONT_FAMILY, "bold");
  doc.setFontSize(18);
  doc.setTextColor(...COLORS.primary);
  cursorY = addWrappedText(doc, options.title, margin.left, cursorY, contentWidth, 20);

  if (options.subtitle) {
    cursorY += 6;
    doc.setFont(PDF_FONT_FAMILY, "normal");
    doc.setFontSize(10);
    doc.setTextColor(...COLORS.muted);
    cursorY = addWrappedText(doc, options.subtitle, margin.left, cursorY, contentWidth, 13);
  }

  cursorY += 12;

  const body: RowInput[] =
    options.rows.length > 0
      ? options.rows
      : [[
          {
            content: options.emptyMessage,
            colSpan: options.headers.length,
            styles: {
              halign: "center" as const,
              fontStyle: "italic" as const,
              textColor: COLORS.muted
            }
          }
        ]];

  autoTable(doc, {
    startY: cursorY,
    margin,
    head: [options.headers],
    body,
    theme: "grid",
    styles: {
      font: PDF_FONT_FAMILY,
      fontSize: 9,
      cellPadding: 4,
      overflow: "linebreak",
      textColor: COLORS.text,
      lineColor: COLORS.line,
      lineWidth: 0.6,
      valign: "top"
    },
    headStyles: {
      fillColor: COLORS.headFill,
      textColor: COLORS.primary,
      fontStyle: "bold",
      lineColor: COLORS.lineStrong
    },
    alternateRowStyles: {
      fillColor: COLORS.alternateFill
    }
  });

  const totalPages = doc.getNumberOfPages();
  for (let page = 1; page <= totalPages; page += 1) {
    doc.setPage(page);
    drawPageFooter(doc, page, totalPages, margin);
  }

  doc.save(sanitizeFilename(options.filename));
}

export async function exportBrandedTablePdf(options: BrandedTablePdfExportOptions) {
  const doc = await createBrandedTablePdfDocument(options);
  doc.save(sanitizeFilename(options.filename));
}

async function buildQuotePdfDocument(options: QuotePdfExportOptions) {
  if (options.layout === "simple") {
    return buildSimpleQuotePdfDocument(options);
  }

  return buildCompleteQuotePdfDocument(options);
}

export async function createQuotePdfFile(options: QuotePdfExportOptions) {
  const doc = await buildQuotePdfDocument(options);
  const fileName = sanitizeFilename(options.filename);
  const blob = new Blob([doc.output("arraybuffer")], { type: "application/pdf" });
  return new File([blob], fileName, {
    type: "application/pdf",
    lastModified: Date.now()
  });
}

export async function exportQuotePdf(options: QuotePdfExportOptions) {
  const file = await createQuotePdfFile(options);
  downloadBlob(file.name, file);
}
