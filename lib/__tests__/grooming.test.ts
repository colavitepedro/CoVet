import { describe, expect, it } from "vitest";
import {
  buildGroomingMeta,
  buildStructuredGroomingPayload,
  groomingModeLabel,
  groomingServiceKindLabel,
  parseGroomingNotes,
  parseGroomingRecord,
  parseStructuredGroomingFields,
  serializeGroomingNotes
} from "@/lib/grooming";

describe("grooming helpers", () => {
  it("serializes and parses legacy grooming metadata without leaking into freeform notes", () => {
    const meta = buildGroomingMeta("bath_trim", [
      {
        kind: "bath",
        catalogItemId: "bath-1",
        label: "Banho porte M",
        unitPrice: 55
      },
      {
        kind: "trim",
        catalogItemId: "trim-1",
        label: "Tosa higiênica",
        unitPrice: 35
      }
    ]);

    const raw = serializeGroomingNotes(meta, "Cliente pediu perfume suave.");
    const parsed = parseGroomingNotes(raw);

    expect(parsed.freeformNotes).toBe("Cliente pediu perfume suave.");
    expect(parsed.meta).toEqual({
      mode: "bath_trim",
      selections: [
        {
          kind: "bath",
          catalogItemId: "bath-1",
          label: "Banho porte M",
          unitPrice: 55
        },
        {
          kind: "trim",
          catalogItemId: "trim-1",
          label: "Tosa higiênica",
          unitPrice: 35
        }
      ],
      total: 90
    });
  });

  it("parses structured grooming fields and keeps the freeform notes separated", () => {
    const parsed = parseGroomingRecord(
      {
        grooming_service_mode: "bath",
        grooming_bath_catalog_item_id: "bath-2",
        grooming_bath_label: "Banho terapêutico",
        grooming_bath_price: "79.995"
      },
      "Pet sensível à secagem."
    );

    expect(parsed.meta).toEqual({
      mode: "bath",
      selections: [
        {
          kind: "bath",
          catalogItemId: "bath-2",
          label: "Banho terapêutico",
          unitPrice: 80
        }
      ],
      total: 80
    });
    expect(parsed.freeformNotes).toBe("Pet sensível à secagem.");
  });

  it("builds structured payload snapshots from selections", () => {
    const meta = buildGroomingMeta("bath_trim", [
      {
        kind: "bath",
        catalogItemId: "bath-3",
        label: "Banho premium",
        unitPrice: 89.9
      },
      {
        kind: "trim",
        catalogItemId: "trim-3",
        label: "Tosa bebê",
        unitPrice: 49.5
      }
    ]);

    expect(buildStructuredGroomingPayload(meta)).toEqual({
      grooming_service_mode: "bath_trim",
      grooming_bath_catalog_item_id: "bath-3",
      grooming_bath_label: "Banho premium",
      grooming_bath_price: 89.9,
      grooming_trim_catalog_item_id: "trim-3",
      grooming_trim_label: "Tosa bebê",
      grooming_trim_price: 49.5
    });
  });

  it("returns null for incomplete structured rows", () => {
    expect(
      parseStructuredGroomingFields({
        grooming_service_mode: "bath_trim",
        grooming_bath_catalog_item_id: "bath-4",
        grooming_bath_label: "Banho SPA",
        grooming_bath_price: 99
      })
    ).toBeNull();
  });

  it("uses the updated user-facing labels", () => {
    const meta = buildGroomingMeta("bath", [
      {
        kind: "bath",
        catalogItemId: "bath-5",
        label: "Banho premium",
        unitPrice: 79.995
      }
    ]);

    expect(meta.total).toBe(80);
    expect(groomingModeLabel(meta.mode)).toBe("Banho");
    expect(groomingServiceKindLabel("trim")).toBe("Tosa");
  });
});
