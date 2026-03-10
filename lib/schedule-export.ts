interface CsvOptions {
  delimiter?: string;
  includeBom?: boolean;
}

export interface IcsEvent {
  uid: string;
  title: string;
  start: Date;
  end?: Date | null;
  description?: string;
  location?: string;
  categories?: string[];
  status?: string;
  allDay?: boolean;
}

interface IcsOptions {
  calendarName: string;
  generatedAt?: Date;
}

interface PrintableTableOptions {
  title: string;
  subtitle?: string;
  headers: string[];
  rows: string[][];
  emptyMessage: string;
}

function escapeCsvField(value: string, delimiter: string) {
  if (value.includes(delimiter) || value.includes("\"") || value.includes("\n")) {
    return `"${value.replace(/"/g, "\"\"")}"`;
  }
  return value;
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function padIcs(value: number) {
  return String(value).padStart(2, "0");
}

function formatUtcDate(date: Date) {
  return `${date.getUTCFullYear()}${padIcs(date.getUTCMonth() + 1)}${padIcs(date.getUTCDate())}`;
}

function formatUtcDateTime(date: Date) {
  return `${formatUtcDate(date)}T${padIcs(date.getUTCHours())}${padIcs(date.getUTCMinutes())}${padIcs(date.getUTCSeconds())}Z`;
}

function escapeIcs(value: string) {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function foldIcsLine(value: string) {
  if (value.length <= 75) return value;
  const chunks: string[] = [];
  for (let index = 0; index < value.length; index += 75) {
    chunks.push(index === 0 ? value.slice(index, index + 75) : ` ${value.slice(index, index + 75)}`);
  }
  return chunks.join("\r\n");
}

export function buildCsvContent(headers: string[], rows: string[][], options: CsvOptions = {}) {
  const delimiter = options.delimiter ?? ";";
  const csv = [headers, ...rows]
    .map((line) => line.map((value) => escapeCsvField(value, delimiter)).join(delimiter))
    .join("\n");

  return options.includeBom === false ? csv : `\uFEFF${csv}`;
}

export function buildIcsCalendar(events: IcsEvent[], options: IcsOptions) {
  const generatedAt = options.generatedAt ?? new Date();
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//CoVet//Schedule Export//PT-BR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcs(options.calendarName)}`
  ];

  for (const event of events) {
    const vevent = [
      "BEGIN:VEVENT",
      `UID:${escapeIcs(event.uid)}`,
      `DTSTAMP:${formatUtcDateTime(generatedAt)}`
    ];

    if (event.allDay) {
      const endDate = event.end ?? event.start;
      const nextDay = new Date(Date.UTC(endDate.getUTCFullYear(), endDate.getUTCMonth(), endDate.getUTCDate() + 1));
      vevent.push(`DTSTART;VALUE=DATE:${formatUtcDate(event.start)}`);
      vevent.push(`DTEND;VALUE=DATE:${formatUtcDate(nextDay)}`);
    } else {
      const endDate = event.end ?? new Date(event.start.getTime() + 30 * 60 * 1000);
      vevent.push(`DTSTART:${formatUtcDateTime(event.start)}`);
      vevent.push(`DTEND:${formatUtcDateTime(endDate)}`);
    }

    vevent.push(`SUMMARY:${escapeIcs(event.title)}`);

    if (event.description) {
      vevent.push(`DESCRIPTION:${escapeIcs(event.description)}`);
    }
    if (event.location) {
      vevent.push(`LOCATION:${escapeIcs(event.location)}`);
    }
    if (event.categories && event.categories.length > 0) {
      vevent.push(`CATEGORIES:${event.categories.map((item) => escapeIcs(item)).join(",")}`);
    }
    if (event.status) {
      vevent.push(`STATUS:${escapeIcs(event.status.toUpperCase())}`);
    }

    vevent.push("END:VEVENT");
    lines.push(...vevent);
  }

  lines.push("END:VCALENDAR");

  return lines.map((line) => foldIcsLine(line)).join("\r\n");
}

export function buildPrintableTableHtml(options: PrintableTableOptions) {
  const rows = options.rows
    .map(
      (row) => `
        <tr>
          ${row.map((value) => `<td>${escapeHtml(value)}</td>`).join("")}
        </tr>
      `
    )
    .join("");

  return `
    <!doctype html>
    <html lang="pt-BR">
      <head>
        <meta charset="utf-8" />
        <title>${escapeHtml(options.title)}</title>
        <style>
          body { font-family: Arial, sans-serif; margin: 24px; color: #1f2f45; }
          h1 { font-size: 20px; margin: 0 0 6px; }
          p { margin: 0 0 14px; color: #4b607f; font-size: 12px; }
          table { width: 100%; border-collapse: collapse; font-size: 12px; }
          th, td { border: 1px solid #d5deeb; padding: 7px 8px; text-align: left; vertical-align: top; }
          th { background: #edf2fa; font-weight: 700; }
          .empty { padding: 18px; border: 1px dashed #b9c7db; border-radius: 8px; color: #4b607f; }
          @media print { body { margin: 12px; } }
        </style>
      </head>
      <body>
        <h1>${escapeHtml(options.title)}</h1>
        ${options.subtitle ? `<p>${escapeHtml(options.subtitle)}</p>` : ""}
        ${
          options.rows.length === 0
            ? `<div class="empty">${escapeHtml(options.emptyMessage)}</div>`
            : `
              <table>
                <thead>
                  <tr>${options.headers.map((header) => `<th>${escapeHtml(header)}</th>`).join("")}</tr>
                </thead>
                <tbody>
                  ${rows}
                </tbody>
              </table>
            `
        }
      </body>
    </html>
  `;
}
