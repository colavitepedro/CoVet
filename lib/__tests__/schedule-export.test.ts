import { describe, expect, it } from "vitest";
import { buildCsvContent, buildIcsCalendar, buildPrintableTableHtml } from "@/lib/schedule-export";

describe("schedule export helpers", () => {
  it("builds CSV content with BOM and escaping", () => {
    const csv = buildCsvContent(
      ["Data", "Detalhes"],
      [["2026-03-06", 'Tutor "Luna"; retorno']]
    );

    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain('"Tutor ""Luna""; retorno"');
  });

  it("builds ICS content for timed and all-day events", () => {
    const ics = buildIcsCalendar(
      [
        {
          uid: "event-1",
          title: "Consulta Bob",
          start: new Date("2026-03-06T13:00:00.000Z"),
          end: new Date("2026-03-06T13:30:00.000Z"),
          description: "Tutor: Maria",
          categories: ["Agenda"],
          status: "confirmed"
        },
        {
          uid: "event-2",
          title: "Próxima vacina",
          start: new Date("2026-03-08T12:00:00.000Z"),
          allDay: true
        }
      ],
      {
        calendarName: "CoVet Agenda",
        generatedAt: new Date("2026-03-06T10:00:00.000Z")
      }
    );

    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("SUMMARY:Consulta Bob");
    expect(ics).toContain("DTSTART:20260306T130000Z");
    expect(ics).toContain("DTSTART;VALUE=DATE:20260308");
    expect(ics).toContain("STATUS:CONFIRMED");
    expect(ics).toContain("END:VCALENDAR");
  });

  it("builds printable HTML table with empty state", () => {
    const html = buildPrintableTableHtml({
      title: "Agenda do dia",
      subtitle: "Sem eventos",
      headers: ["Data"],
      rows: [],
      emptyMessage: "Nada para exportar"
    });

    expect(html).toContain("<title>Agenda do dia</title>");
    expect(html).toContain("Nada para exportar");
  });
});
