import type { jsPDF } from "jspdf";
import type { RowInput } from "jspdf-autotable";

type PdfOrientation = "portrait" | "landscape";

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

export interface QuotePdfSection {
  title: string;
  lines: string[];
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

export interface QuotePdfExportOptions {
  filename: string;
  quoteLabel: string;
  clinicName: string;
  statusLabel: string;
  clinicSection: QuotePdfSection;
  customerSection: QuotePdfSection;
  items: QuotePdfItem[];
  totals: QuotePdfSummaryLine[];
  terms?: string;
  notes?: string;
  footer?: string;
  isDraft?: boolean;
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
  primary: color(15, 79, 159),
  text: color(16, 38, 63),
  muted: color(83, 106, 136),
  line: color(219, 230, 246),
  lineStrong: color(210, 222, 239),
  headFill: color(239, 245, 255),
  alternateFill: color(251, 253, 255),
  draft: color(232, 237, 245)
};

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

function drawPageFooter(doc: jsPDF, pageNumber: number, totalPages: number, margin: PdfMargin) {
  const pageHeight = doc.internal.pageSize.getHeight();
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setDrawColor(...COLORS.line);
  doc.line(margin.left, pageHeight - margin.bottom + 2, pageWidth - margin.right, pageHeight - margin.bottom + 2);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...COLORS.muted);
  doc.text(`Página ${pageNumber} de ${totalPages}`, pageWidth - margin.right, pageHeight - 12, {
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

function estimateSectionHeight(doc: jsPDF, title: string, lines: string[], width: number) {
  let height = 26;
  const contentWidth = width - 24;
  height += Math.max(1, doc.splitTextToSize(title, contentWidth).length) * 13;

  for (const line of lines) {
    height += Math.max(1, doc.splitTextToSize(line, contentWidth).length) * 12;
  }

  return Math.max(height + 10, 96);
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
  let cursorY = y + 22;

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...COLORS.lineStrong);
  doc.roundedRect(x, y, width, height, 10, 10, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...COLORS.primary);
  cursorY = addWrappedText(doc, section.title, x + 12, cursorY, contentWidth, 13);
  cursorY += 6;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(...COLORS.text);

  for (const line of section.lines) {
    cursorY = addWrappedText(doc, line, x + 12, cursorY, contentWidth, 12);
    cursorY += 2;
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
  doc.roundedRect(margin.left, nextY, blockWidth, height, 10, 10, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...COLORS.primary);
  cursorY = addWrappedText(doc, title, margin.left + 12, cursorY, contentWidth, 13);
  cursorY += 6;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(...COLORS.text);
  addWrappedText(doc, content, margin.left + 12, cursorY, contentWidth, 12);

  return nextY + height + 14;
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
  const pageWidth = doc.internal.pageSize.getWidth();
  const contentWidth = pageWidth - margin.left - margin.right;
  let cursorY = margin.top;

  doc.setProperties({
    title: options.title,
    subject: options.subtitle ?? options.title,
    author: "CoVet"
  });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(...COLORS.primary);
  cursorY = addWrappedText(doc, options.title, margin.left, cursorY, contentWidth, 20);

  if (options.subtitle) {
    cursorY += 6;
    doc.setFont("helvetica", "normal");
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
      font: "helvetica",
      fontSize: 9,
      cellPadding: 5,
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

async function buildQuotePdfDocument(options: QuotePdfExportOptions) {
  const { jsPDF, autoTable } = await loadPdfRuntime();
  const margin = DEFAULT_MARGIN;
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "pt",
    format: "a4",
    compress: true
  }) as PdfDocument;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const contentWidth = pageWidth - margin.left - margin.right;
  let cursorY = margin.top;

  doc.setProperties({
    title: `Orçamento ${options.quoteLabel}`,
    subject: options.clinicName,
    author: "CoVet"
  });

  if (options.isDraft) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(48);
    doc.setTextColor(...COLORS.draft);
    doc.text("RASCUNHO", pageWidth / 2, pageHeight / 2, { align: "center" });
  }

  doc.setFillColor(...COLORS.headFill);
  doc.roundedRect(margin.left, cursorY, contentWidth, 92, 14, 14, "F");
  doc.setDrawColor(...COLORS.lineStrong);
  doc.roundedRect(margin.left, cursorY, contentWidth, 92, 14, 14, "S");

  let headerY = cursorY + 28;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.setTextColor(...COLORS.primary);
  headerY = addWrappedText(doc, `Orçamento ${options.quoteLabel}`, margin.left + 18, headerY, contentWidth - 36, 22);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.setTextColor(...COLORS.muted);
  headerY += 4;
  headerY = addWrappedText(doc, options.clinicName, margin.left + 18, headerY, contentWidth - 36, 14);
  addWrappedText(doc, `Status: ${options.statusLabel}`, margin.left + 18, headerY + 2, contentWidth - 36, 14);

  cursorY += 110;

  const sectionGap = 12;
  const sectionWidth = (contentWidth - sectionGap) / 2;
  const clinicHeight = estimateSectionHeight(doc, options.clinicSection.title, options.clinicSection.lines, sectionWidth);
  const customerHeight = estimateSectionHeight(doc, options.customerSection.title, options.customerSection.lines, sectionWidth);
  const sectionHeight = Math.max(clinicHeight, customerHeight);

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

  cursorY += sectionHeight + 18;

  const itemBody: RowInput[] =
    options.items.length > 0
      ? options.items.map((item) => [
          item.description,
          item.type,
          item.quantity,
          item.unitPrice,
          item.discount,
          item.total
        ])
      : [[
          {
            content: "Sem itens cadastrados.",
            colSpan: 6,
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
    head: [["Descrição", "Tipo", "Qtd", "Unitário", "Desconto", "Total"]],
    body: itemBody,
    theme: "grid",
    styles: {
      font: "helvetica",
      fontSize: 9,
      cellPadding: 5,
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
      0: { cellWidth: 180 },
      1: { cellWidth: 62 },
      2: { cellWidth: 40, halign: "right" },
      3: { cellWidth: 72, halign: "right" },
      4: { cellWidth: 72, halign: "right" },
      5: { cellWidth: 72, halign: "right" }
    }
  });

  cursorY = (doc.lastAutoTable?.finalY ?? cursorY) + 18;

  const summaryWidth = 228;
  const summaryHeight = 24 + Math.max(1, options.totals.length) * 18 + 18;
  cursorY = ensureSpace(doc, cursorY, summaryHeight, margin);

  const summaryX = pageWidth - margin.right - summaryWidth;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...COLORS.lineStrong);
  doc.roundedRect(summaryX, cursorY, summaryWidth, summaryHeight, 10, 10, "FD");

  let summaryY = cursorY + 24;
  for (const line of options.totals) {
    const textColor = line.emphasize ? COLORS.primary : COLORS.text;
    doc.setFont("helvetica", line.emphasize ? "bold" : "normal");
    doc.setFontSize(line.emphasize ? 11 : 10);
    doc.setTextColor(textColor[0], textColor[1], textColor[2]);
    doc.text(line.label, summaryX + 12, summaryY);
    doc.text(line.value, summaryX + summaryWidth - 12, summaryY, { align: "right" });
    summaryY += line.emphasize ? 20 : 18;
  }

  cursorY += summaryHeight + 16;

  cursorY = drawDetailBlock(doc, "Termos", options.terms?.trim() || "-", cursorY, pageWidth, margin);
  cursorY = drawDetailBlock(doc, "Observações", options.notes?.trim() || "-", cursorY, pageWidth, margin);

  if (options.footer?.trim()) {
    cursorY = drawDetailBlock(doc, "Mensagem final", options.footer.trim(), cursorY, pageWidth, margin);
  }

  const totalPages = doc.getNumberOfPages();
  for (let page = 1; page <= totalPages; page += 1) {
    doc.setPage(page);
    drawPageFooter(doc, page, totalPages, margin);
  }

  return doc;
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
