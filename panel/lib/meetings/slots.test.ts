import { describe, expect, it } from "vitest";
import { parseSlot, slotKey } from "./slots";

// Jueves 10/12/2026 09:00 en Argentina.
const NOW = new Date("2026-12-10T12:00:00Z");

describe("parseSlot", () => {
  it("acepta un dia habil con un horario de la lista (hora argentina)", () => {
    const d = parseSlot("2026-12-11", "10:30", NOW);
    expect(d?.toISOString()).toBe("2026-12-11T13:30:00.000Z");
    expect(slotKey(d!)).toBe("2026-12-11T10:30");
  });

  it("rechaza fines de semana, feriados y horarios fuera de la lista", () => {
    expect(parseSlot("2026-12-12", "10:30", NOW)).toBeNull(); // sabado
    expect(parseSlot("2026-12-25", "10:30", NOW)).toBeNull(); // navidad
    expect(parseSlot("2026-12-11", "10:00", NOW)).toBeNull();
  });

  it("rechaza fechas invalidas, pasadas, muy cercanas o muy lejanas", () => {
    expect(parseSlot("2026-02-30", "10:30", NOW)).toBeNull();
    expect(parseSlot("2026-12-09", "10:30", NOW)).toBeNull();
    expect(parseSlot("2026-12-10", "10:30", NOW)).toBeNull(); // en 1 h y media
    expect(parseSlot("2027-03-01", "10:30", NOW)).toBeNull();
    expect(parseSlot("2026-12-1", "10:30", NOW)).toBeNull();
  });
});
