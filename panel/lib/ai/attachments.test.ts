import { beforeEach, describe, expect, it, vi } from "vitest";
import ExcelJS from "exceljs";

const uploadMock = vi.fn();
const uploadObjectMock = vi.fn();
const queryOneMock = vi.fn();

vi.mock("@/lib/db", () => ({ query: vi.fn(async () => []), queryOne: (...a: unknown[]) => queryOneMock(...a) }));
vi.mock("@/lib/storage/s3", () => ({
  buildStorageKey: (scope: string, name: string) => `${scope}/x-${name}`,
  uploadObject: (...a: unknown[]) => uploadObjectMock(...a),
  deleteObject: vi.fn(async () => undefined),
}));
vi.mock("./client", () => ({ getAiClient: () => ({ files: { upload: (...a: unknown[]) => uploadMock(...a), delete: vi.fn() } }) }));

const { resolveType, saveAttachment, AttachmentError } = await import("./attachments");

beforeEach(() => {
  uploadMock.mockReset().mockResolvedValue({ id: "file_123" });
  uploadObjectMock.mockReset().mockResolvedValue(undefined);
  queryOneMock.mockReset().mockResolvedValue({ id: "att-1" });
});

describe("resolveType", () => {
  it("decide por la extensión aunque el navegador no mande el tipo", () => {
    expect(resolveType("datos.csv", "")).toBe("text/csv");
    expect(resolveType("Brief.PDF", "")).toBe("application/pdf");
    expect(resolveType("foto.jpeg", "image/jpeg")).toBe("image/jpeg");
    expect(resolveType("programa.exe", "application/octet-stream")).toBeNull();
  });
});

describe("saveAttachment", () => {
  it("un Excel se convierte a texto por hoja antes de mandarlo a la IA (el original queda en el bucket)", async () => {
    const wb = new ExcelJS.Workbook();
    const sheet = wb.addWorksheet("Ventas");
    sheet.addRow(["mes", "ventas"]);
    sheet.addRow(["febrero", 150]);
    const buffer = Buffer.from(await wb.xlsx.writeBuffer());
    const file = new File([buffer], "ventas.xlsx", { type: "" });

    const att = await saveAttachment("u1", file);

    expect(att).toMatchObject({ id: "att-1", filename: "ventas.xlsx", kind: "text" });
    expect(uploadObjectMock.mock.calls[0][2]).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    const sent = uploadMock.mock.calls[0][0].file as File;
    expect(sent.name).toBe("ventas.xlsx.txt");
    const text = await sent.text();
    expect(text).toContain("## Hoja: Ventas");
    expect(text).toContain("febrero,150");
  });

  it("rechaza tipos que la IA no puede leer y fotos de más de 5 MB", async () => {
    await expect(saveAttachment("u1", new File(["x"], "virus.exe"))).rejects.toBeInstanceOf(AttachmentError);
    const big = new File([new Uint8Array(6 * 1024 * 1024)], "foto.png", { type: "image/png" });
    await expect(saveAttachment("u1", big)).rejects.toThrow(/más de 5 MB/);
    expect(uploadMock).not.toHaveBeenCalled();
  });
});
