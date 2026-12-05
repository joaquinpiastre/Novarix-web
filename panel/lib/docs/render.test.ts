import { describe, expect, it } from "vitest";
import { writeFileSync } from "fs";
import { parseMarkdown, tablesToSheets, guessTitle } from "./markdown";
import { DocError, fileNameFor, renderDocument } from "./render";

const SAMPLE = `# Propuesta de campaña

Hola **Ceramicasa**, esta es la _propuesta_ para el mes. Incluye \`código\` y un [link](https://novarix.agency).

## Objetivos

1. Más consultas por WhatsApp
2. Subir el alcance
   - En Mendoza
   - En San Juan ✓
3. Mejorar el costo por resultado → bajar 20%

> Nota: los precios están en pesos argentinos.

| Canal | Presupuesto | Resultado esperado |
| --- | --- | --- |
| Instagram | 150000 | 120 conversaciones |
| Facebook | 80000 | 60 conversaciones |

---

\`\`\`
línea de código muy larga ${"x".repeat(200)}
\`\`\`

Cierre con emoji 🚀 y ñandú.
`;

describe("parseMarkdown", () => {
  it("arma bloques con estilos, listas anidadas y tablas", () => {
    const blocks = parseMarkdown(SAMPLE);
    expect(blocks[0]).toEqual({ type: "heading", level: 1, runs: [{ text: "Propuesta de campaña" }] });
    const para = blocks[1];
    expect(para.type === "paragraph" && para.runs.some((r) => r.bold && r.text === "Ceramicasa")).toBe(true);
    expect(para.type === "paragraph" && para.runs.some((r) => r.link === "https://novarix.agency")).toBe(true);
    const list = blocks.find((b) => b.type === "list");
    expect(list?.type === "list" && list.ordered && list.items[1].children[0]?.type === "list").toBe(true);
    expect(blocks.some((b) => b.type === "table")).toBe(true);
  });

  it("saca las tablas como hojas y el primer titulo", () => {
    const sheets = tablesToSheets(SAMPLE);
    expect(sheets).toHaveLength(1);
    expect(sheets[0].name).toBe("Objetivos");
    expect(sheets[0].columns).toEqual(["Canal", "Presupuesto", "Resultado esperado"]);
    expect(guessTitle(SAMPLE)).toBe("Propuesta de campaña");
    expect(guessTitle("Texto\n\n## Subtítulo")).toBeNull();
  });
});

describe("renderDocument", () => {
  it("genera Word, PDF, Excel, CSV y Markdown validos", async () => {
    const docx = await renderDocument({ title: "Propuesta de campaña", format: "word", markdown: SAMPLE });
    expect(docx.subarray(0, 2).toString()).toBe("PK");
    const pdf = await renderDocument({ title: "Propuesta de campaña", format: "pdf", markdown: SAMPLE });
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    const xlsx = await renderDocument({ title: "Presupuesto", format: "excel", markdown: SAMPLE });
    expect(xlsx.subarray(0, 2).toString()).toBe("PK");
    const csv = await renderDocument({
      title: "Lista",
      format: "csv",
      sheets: [{ name: "Datos", columns: ["Nombre", "Nota"], rows: [["Ana; Pérez", 'dijo "hola"']] }],
    });
    expect(csv.toString("utf8")).toBe('﻿Nombre;Nota\r\n"Ana; Pérez";"dijo ""hola"""\r\n');
    const md = await renderDocument({ title: "Notas", format: "markdown", markdown: "texto" });
    expect(md.toString()).toBe("# Notas\n\ntexto");

    if (process.env.DOCS_OUT) {
      writeFileSync(`${process.env.DOCS_OUT}/muestra.pdf`, pdf);
      writeFileSync(`${process.env.DOCS_OUT}/muestra.docx`, docx);
      writeFileSync(`${process.env.DOCS_OUT}/muestra.xlsx`, xlsx);
    }
  });

  it("explica cuando no hay nada para armar", async () => {
    await expect(renderDocument({ title: "x", format: "excel", markdown: "sin tablas" })).rejects.toBeInstanceOf(DocError);
    await expect(renderDocument({ title: "x", format: "pdf", markdown: "  " })).rejects.toBeInstanceOf(DocError);
  });

  it("arma nombres de archivo seguros", () => {
    expect(fileNameFor('Informe: "Marzo"/Abril', "pdf")).toBe("Informe Marzo Abril.pdf");
    expect(fileNameFor("  ", "word")).toBe("Documento.docx");
  });
});
