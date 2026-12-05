import "server-only";
import { parseMarkdown, plainText, tablesToSheets, type Block, type Run, type Sheet } from "./markdown";

// Arma archivos descargables (Word, PDF, Excel, CSV, Markdown) a partir del
// texto en Markdown que escribe la IA. Todo en el server, sin servicios
// externos.

export const DOC_FORMATS = ["word", "pdf", "excel", "csv", "markdown"] as const;
export type DocFormat = (typeof DOC_FORMATS)[number];

export const DOC_FORMAT_INFO: Record<DocFormat, { ext: string; mime: string; label: string }> = {
  word: { ext: "docx", mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", label: "Word" },
  pdf: { ext: "pdf", mime: "application/pdf", label: "PDF" },
  excel: { ext: "xlsx", mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", label: "Excel" },
  csv: { ext: "csv", mime: "text/csv", label: "CSV" },
  markdown: { ext: "md", mime: "text/markdown", label: "Markdown" },
};

export class DocError extends Error {}

const MAX_CHARS = 400_000;
const MAX_ROWS = 20_000;

/** Nombre de archivo prolijo a partir del titulo (se conservan acentos y espacios). */
export function fileNameFor(title: string, format: DocFormat): string {
  const base =
    title
      .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 80)
      .replace(/[. ]+$/, "") || "Documento";
  return `${base}.${DOC_FORMAT_INFO[format].ext}`;
}

export interface DocInput {
  title: string;
  format: DocFormat;
  /** Texto en Markdown (Word, PDF, Markdown; para Excel/CSV se usan sus tablas si no hay hojas). */
  markdown?: string;
  sheets?: Sheet[];
}

export async function renderDocument(input: DocInput): Promise<Buffer> {
  const title = input.title.trim() || "Documento";
  const markdown = input.markdown ?? "";
  if (markdown.length > MAX_CHARS) throw new DocError("El documento es demasiado largo.");

  if (input.format === "excel" || input.format === "csv") {
    const sheets = input.sheets?.length ? input.sheets : tablesToSheets(markdown);
    if (!sheets.length) throw new DocError("No hay tablas para armar la planilla.");
    if (sheets.reduce((n, s) => n + s.rows.length, 0) > MAX_ROWS) throw new DocError("La planilla tiene demasiadas filas.");
    return input.format === "excel" ? renderXlsx(title, sheets) : renderCsv(sheets);
  }
  if (!markdown.trim()) throw new DocError("El documento está vacío.");
  if (input.format === "markdown") return Buffer.from(withTitle(title, markdown), "utf8");
  const blocks = withoutRepeatedTitle(title, parseMarkdown(markdown));
  return input.format === "word" ? renderDocx(title, blocks) : renderPdf(title, blocks);
}

function withTitle(title: string, markdown: string): string {
  return /^\s*#\s/.test(markdown) ? markdown : `# ${title}\n\n${markdown}`;
}

/** Si el texto ya arranca con el mismo titulo, no se repite debajo del encabezado. */
function withoutRepeatedTitle(title: string, blocks: Block[]): Block[] {
  const first = blocks[0];
  if (first?.type === "heading" && plainText(first.runs).trim().toLowerCase() === title.trim().toLowerCase()) return blocks.slice(1);
  return blocks;
}

function todayLabel(): string {
  return new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Mendoza", dateStyle: "long" }).format(new Date());
}

const ACCENT = "7C3AED";
const INK = "1F1B2D";
const MUTED = "6B6880";

// ============================== WORD ==============================

async function renderDocx(title: string, blocks: Block[]): Promise<Buffer> {
  const d = await import("docx");
  let listInstance = 0;

  const runsOf = (runs: Run[], extra: { italics?: boolean; color?: string } = {}) => {
    const out: (InstanceType<typeof d.TextRun> | InstanceType<typeof d.ExternalHyperlink>)[] = [];
    for (const r of runs) {
      const parts = r.text.split("\n");
      parts.forEach((part, i) => {
        const run = new d.TextRun({
          text: part,
          break: i > 0 ? 1 : undefined,
          bold: r.bold,
          italics: r.italic || extra.italics,
          strike: r.strike,
          color: r.link ? "2563EB" : extra.color,
          underline: r.link ? {} : undefined,
          font: r.code ? "Consolas" : undefined,
          shading: r.code ? { type: d.ShadingType.CLEAR, color: "auto", fill: "F1F0F5" } : undefined,
        });
        out.push(r.link && /^https?:\/\//.test(r.link) ? new d.ExternalHyperlink({ link: r.link, children: [run] }) : run);
      });
    }
    return out;
  };

  const HEADINGS = [d.HeadingLevel.HEADING_1, d.HeadingLevel.HEADING_2, d.HeadingLevel.HEADING_3, d.HeadingLevel.HEADING_4];

  const convert = (list: Block[], ctx: { indent: number; quote: boolean }): (InstanceType<typeof d.Paragraph> | InstanceType<typeof d.Table>)[] => {
    const out: (InstanceType<typeof d.Paragraph> | InstanceType<typeof d.Table>)[] = [];
    const quoteProps = ctx.quote
      ? { border: { left: { style: d.BorderStyle.SINGLE, size: 12, color: "C4B5FD", space: 8 } }, indent: { left: 240 + ctx.indent } }
      : ctx.indent
        ? { indent: { left: ctx.indent } }
        : {};
    for (const b of list) {
      if (b.type === "heading") {
        out.push(new d.Paragraph({ heading: HEADINGS[b.level - 1], children: runsOf(b.runs) }));
      } else if (b.type === "paragraph") {
        out.push(new d.Paragraph({ children: runsOf(b.runs, ctx.quote ? { italics: true, color: MUTED } : {}), ...quoteProps }));
      } else if (b.type === "list") {
        const instance = ++listInstance;
        const level = Math.min(Math.round(ctx.indent / 360), 3);
        for (const item of b.items) {
          out.push(
            new d.Paragraph({
              children: runsOf(item.runs),
              ...(b.ordered ? { numbering: { reference: "ordered", level, instance } } : { bullet: { level } }),
            })
          );
          out.push(...convert(item.children, { ...ctx, indent: ctx.indent + 360 }));
        }
      } else if (b.type === "quote") {
        out.push(...convert(b.blocks, { ...ctx, quote: true }));
      } else if (b.type === "code") {
        const lines = b.text.split("\n");
        lines.forEach((line, i) =>
          out.push(
            new d.Paragraph({
              children: [new d.TextRun({ text: line || " ", font: "Consolas", size: 18 })],
              shading: { type: d.ShadingType.CLEAR, color: "auto", fill: "F4F4F5" },
              spacing: { before: i === 0 ? 120 : 0, after: i === lines.length - 1 ? 120 : 0, line: 260 },
            })
          )
        );
      } else if (b.type === "table") {
        const cols = Math.max(b.header.length, ...b.rows.map((r) => r.length));
        const border = { style: d.BorderStyle.SINGLE, size: 4, color: "D9D6E3" };
        const borders = { top: border, bottom: border, left: border, right: border };
        const cell = (runs: Run[] | undefined, header: boolean) =>
          new d.TableCell({
            borders,
            shading: header ? { type: d.ShadingType.CLEAR, color: "auto", fill: "EEEAFB" } : undefined,
            margins: { top: 60, bottom: 60, left: 100, right: 100 },
            children: [new d.Paragraph({ children: runsOf(header ? (runs ?? []).map((r) => ({ ...r, bold: true })) : runs ?? []) })],
          });
        out.push(
          new d.Table({
            width: { size: 100, type: d.WidthType.PERCENTAGE },
            rows: [
              new d.TableRow({ tableHeader: true, children: Array.from({ length: cols }, (_, i) => cell(b.header[i], true)) }),
              ...b.rows.map((r) => new d.TableRow({ children: Array.from({ length: cols }, (_, i) => cell(r[i], false)) })),
            ],
          })
        );
        out.push(new d.Paragraph({ children: [] }));
      } else if (b.type === "hr") {
        out.push(new d.Paragraph({ children: [], border: { bottom: { style: d.BorderStyle.SINGLE, size: 6, color: "D9D6E3", space: 4 } } }));
      }
    }
    return out;
  };

  const doc = new d.Document({
    creator: "Panel Novarix",
    title,
    styles: {
      default: { document: { run: { font: "Calibri", size: 22, color: INK }, paragraph: { spacing: { after: 140, line: 288 } } } },
      paragraphStyles: [
        { id: "Title", name: "Title", basedOn: "Normal", run: { size: 40, bold: true, color: INK }, paragraph: { spacing: { after: 60 } } },
        { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", run: { size: 32, bold: true, color: ACCENT }, paragraph: { spacing: { before: 320, after: 120 } } },
        { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", run: { size: 27, bold: true, color: INK }, paragraph: { spacing: { before: 260, after: 100 } } },
        { id: "Heading3", name: "Heading 3", basedOn: "Normal", next: "Normal", run: { size: 24, bold: true, color: INK }, paragraph: { spacing: { before: 200, after: 80 } } },
        { id: "Heading4", name: "Heading 4", basedOn: "Normal", next: "Normal", run: { size: 22, bold: true, color: MUTED }, paragraph: { spacing: { before: 160, after: 60 } } },
      ],
    },
    numbering: {
      config: [
        {
          reference: "ordered",
          levels: [0, 1, 2, 3].map((level) => ({
            level,
            format: level % 2 === 0 ? d.LevelFormat.DECIMAL : d.LevelFormat.LOWER_LETTER,
            text: `%${level + 1}.`,
            alignment: d.AlignmentType.START,
            style: { paragraph: { indent: { left: 360 * (level + 1), hanging: 260 } } },
          })),
        },
      ],
    },
    sections: [
      {
        properties: { page: { margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } },
        footers: {
          default: new d.Footer({
            children: [
              new d.Paragraph({
                alignment: d.AlignmentType.RIGHT,
                children: [
                  new d.TextRun({ text: `Novarix · ${title} · `, size: 16, color: MUTED }),
                  new d.TextRun({ children: [d.PageNumber.CURRENT], size: 16, color: MUTED }),
                ],
              }),
            ],
          }),
        },
        children: [
          new d.Paragraph({ heading: d.HeadingLevel.TITLE, children: [new d.TextRun(title)] }),
          new d.Paragraph({
            children: [new d.TextRun({ text: `Novarix · ${todayLabel()}`, size: 18, color: MUTED })],
            border: { bottom: { style: d.BorderStyle.SINGLE, size: 8, color: ACCENT, space: 6 } },
            spacing: { after: 280 },
          }),
          ...convert(blocks, { indent: 0, quote: false }),
        ],
      },
    ],
  });
  return d.Packer.toBuffer(doc);
}

// ============================== PDF ==============================

type PdfLib = typeof import("pdf-lib");
type PdfFont = import("pdf-lib").PDFFont;
type PdfPage = import("pdf-lib").PDFPage;

// Las fuentes estandar del PDF solo tienen los caracteres de WinAnsi (todo el
// castellano entra). Lo demas se reemplaza por algo parecido o se saca.
const PDF_REPLACEMENTS: Record<string, string> = {
  "☐": "[ ]",
  "☑": "[x]",
  "✓": "v",
  "✔": "v",
  "✗": "x",
  "✘": "x",
  "→": "->",
  "←": "<-",
  "⇒": "=>",
  "≥": ">=",
  "≤": "<=",
  "≠": "!=",
  "−": "-",
  "\t": "    ",
  " ": " ",
};

function hex(color: string, lib: PdfLib) {
  const n = parseInt(color, 16);
  return lib.rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

async function renderPdf(title: string, blocks: Block[]): Promise<Buffer> {
  const lib = await import("pdf-lib");
  const pdf = await lib.PDFDocument.create();
  pdf.setTitle(title);
  pdf.setCreator("Panel Novarix");
  pdf.setProducer("Panel Novarix");
  pdf.setLanguage("es-AR");

  const fonts = {
    regular: await pdf.embedFont(lib.StandardFonts.Helvetica),
    bold: await pdf.embedFont(lib.StandardFonts.HelveticaBold),
    italic: await pdf.embedFont(lib.StandardFonts.HelveticaOblique),
    boldItalic: await pdf.embedFont(lib.StandardFonts.HelveticaBoldOblique),
    mono: await pdf.embedFont(lib.StandardFonts.Courier),
  };
  const colors = {
    ink: hex(INK, lib),
    muted: hex(MUTED, lib),
    accent: hex(ACCENT, lib),
    link: hex("2563EB", lib),
    rule: hex("D9D6E3", lib),
    codeBg: hex("F4F4F5", lib),
    headerBg: hex("EEEAFB", lib),
    quoteBar: hex("C4B5FD", lib),
  };

  const supported = new Map<string, boolean>();
  const safe = (text: string) => {
    let out = "";
    for (const ch of text) {
      const rep = PDF_REPLACEMENTS[ch];
      if (rep !== undefined) {
        out += rep;
        continue;
      }
      let ok = supported.get(ch);
      if (ok === undefined) {
        try {
          fonts.regular.encodeText(ch);
          ok = true;
        } catch {
          ok = false;
        }
        supported.set(ch, ok);
      }
      if (ok) out += ch;
    }
    return out;
  };

  const PAGE_W = 595.28;
  const PAGE_H = 841.89;
  const M = { left: 56, right: 56, top: 60, bottom: 64 };
  const CONTENT_W = PAGE_W - M.left - M.right;

  let page: PdfPage = pdf.addPage([PAGE_W, PAGE_H]);
  let y = PAGE_H - M.top;

  const newPage = () => {
    page = pdf.addPage([PAGE_W, PAGE_H]);
    y = PAGE_H - M.top;
  };
  const ensure = (h: number) => {
    if (y - h < M.bottom) newPage();
  };

  interface Piece {
    text: string;
    font: PdfFont;
    color: ReturnType<typeof hex>;
    width: number;
    strike?: boolean;
    underline?: boolean;
  }

  const fontFor = (r: Run, base: { bold?: boolean; italic?: boolean }) => {
    if (r.code) return fonts.mono;
    const bold = r.bold || base.bold;
    const italic = r.italic || base.italic;
    return bold && italic ? fonts.boldItalic : bold ? fonts.bold : italic ? fonts.italic : fonts.regular;
  };

  /** Corta los pedazos de texto en renglones que entran en `width`. */
  const wrap = (runs: Run[], width: number, size: number, base: { bold?: boolean; italic?: boolean; color?: ReturnType<typeof hex> }): Piece[][] => {
    const lines: Piece[][] = [[]];
    let lineW = 0;
    const push = (p: Piece) => {
      lines[lines.length - 1].push(p);
      lineW += p.width;
    };
    const breakLine = () => {
      const line = lines[lines.length - 1];
      while (line.length && !line[line.length - 1].text.trim()) lineW -= line.pop()!.width;
      lines.push([]);
      lineW = 0;
    };
    for (const r of runs) {
      const font = fontFor(r, base);
      const color = r.link ? colors.link : base.color ?? colors.ink;
      const sz = r.code ? size * 0.92 : size;
      const parts = safe(r.text).split(/(\n|\s+)/);
      for (const part of parts) {
        if (!part) continue;
        if (part === "\n") {
          breakLine();
          continue;
        }
        const isSpace = !part.trim();
        if (isSpace) {
          if (!lines[lines.length - 1].length) continue; // sin espacios al inicio del renglon
          push({ text: " ", font, color, width: font.widthOfTextAtSize(" ", sz) });
          continue;
        }
        let word = part;
        let w = font.widthOfTextAtSize(word, sz);
        if (lineW + w > width && lines[lines.length - 1].length) breakLine();
        // Palabras mas largas que el renglon (links, codigos): se cortan por letra.
        while (w > width) {
          let cut = word.length - 1;
          while (cut > 1 && font.widthOfTextAtSize(word.slice(0, cut), sz) > width - lineW) cut--;
          push({ text: word.slice(0, cut), font, color, width: font.widthOfTextAtSize(word.slice(0, cut), sz), strike: r.strike, underline: Boolean(r.link) });
          breakLine();
          word = word.slice(cut);
          w = font.widthOfTextAtSize(word, sz);
        }
        push({ text: word, font, color, width: w, strike: r.strike, underline: Boolean(r.link) });
      }
    }
    if (!lines[lines.length - 1].length && lines.length > 1) lines.pop();
    return lines;
  };

  const drawLine = (line: Piece[], x: number, baseline: number, size: number) => {
    let cx = x;
    for (const p of line) {
      const sz = p.font === fonts.mono ? size * 0.92 : size;
      page.drawText(p.text, { x: cx, y: baseline, size: sz, font: p.font, color: p.color });
      if (p.strike) page.drawLine({ start: { x: cx, y: baseline + sz * 0.3 }, end: { x: cx + p.width, y: baseline + sz * 0.3 }, thickness: 0.6, color: p.color });
      if (p.underline && p.text.trim()) page.drawLine({ start: { x: cx, y: baseline - 1.5 }, end: { x: cx + p.width, y: baseline - 1.5 }, thickness: 0.5, color: p.color });
      cx += p.width;
    }
  };

  interface Ctx {
    indent: number;
    quote: boolean;
  }

  const paragraph = (runs: Run[], ctx: Ctx, opts: { size?: number; leading?: number; bold?: boolean; color?: ReturnType<typeof hex>; after?: number; prefix?: string } = {}) => {
    const size = opts.size ?? 10.5;
    const leading = opts.leading ?? size * 1.42;
    const x = M.left + ctx.indent + (ctx.quote ? 12 : 0);
    const markerW = opts.prefix ? Math.max(14, fonts.regular.widthOfTextAtSize(opts.prefix, size) + 5) : 0;
    const lines = wrap(runs, CONTENT_W - (x - M.left) - markerW, size, {
      bold: opts.bold,
      italic: ctx.quote,
      color: opts.color ?? (ctx.quote ? colors.muted : undefined),
    });
    lines.forEach((line, i) => {
      ensure(leading);
      const baseline = y - size;
      if (ctx.quote) page.drawRectangle({ x: M.left + ctx.indent, y: y - leading, width: 2.5, height: leading, color: colors.quoteBar });
      if (i === 0 && opts.prefix) page.drawText(safe(opts.prefix), { x, y: baseline, size, font: fonts.regular, color: colors.muted });
      drawLine(line, x + markerW, baseline, size);
      y -= leading;
    });
    y -= opts.after ?? 6;
  };

  const HEADING_SIZES = [16, 13.5, 12, 11];

  const table = (b: Extract<Block, { type: "table" }>, ctx: Ctx) => {
    const cols = Math.max(b.header.length, ...b.rows.map((r) => r.length));
    if (!cols) return;
    const size = 9;
    const leading = 12;
    const pad = 5;
    const x0 = M.left + ctx.indent;
    const avail = CONTENT_W - ctx.indent;
    // Ancho de cada columna segun su contenido, repartiendo el espacio disponible.
    const natural = Array.from({ length: cols }, (_, c) => {
      const cells = [b.header[c], ...b.rows.map((r) => r[c])];
      const widest = Math.max(...cells.map((cell) => (cell ? fonts.bold.widthOfTextAtSize(safe(plainText(cell)), size) : 0)));
      return Math.min(Math.max(widest + pad * 2, 40), avail * 0.6);
    });
    const total = natural.reduce((a, n) => a + n, 0);
    const widths = natural.map((n) => (n / total) * avail);

    const layoutRow = (cells: (Run[] | undefined)[], header: boolean) => {
      const wrapped = widths.map((w, c) => wrap(cells[c] ?? [], w - pad * 2, size, { bold: header }));
      const height = Math.max(...wrapped.map((l) => l.length), 1) * leading + pad * 2;
      return { wrapped, height };
    };
    const drawRow = (row: ReturnType<typeof layoutRow>, header: boolean) => {
      // Una fila mas alta que la pagina se corta para que no se salga del papel.
      const maxH = PAGE_H - M.top - M.bottom;
      const height = Math.min(row.height, maxH);
      ensure(height);
      if (header) page.drawRectangle({ x: x0, y: y - height, width: avail, height, color: colors.headerBg });
      let cx = x0;
      row.wrapped.forEach((lines, c) => {
        const fit = Math.floor((height - pad * 2) / leading);
        lines.slice(0, fit).forEach((line, i) => drawLine(line, cx + pad, y - pad - size - i * leading + 1, size));
        page.drawRectangle({ x: cx, y: y - height, width: widths[c], height, borderColor: colors.rule, borderWidth: 0.6 });
        cx += widths[c];
      });
      y -= height;
    };

    const header = layoutRow(b.header, true);
    y -= 4;
    ensure(header.height + 20);
    drawRow(header, true);
    for (const r of b.rows) {
      const row = layoutRow(r, false);
      if (y - row.height < M.bottom) {
        newPage();
        drawRow(header, true); // se repite el encabezado en la pagina nueva
      }
      drawRow(row, false);
    }
    y -= 10;
  };

  const render = (list: Block[], ctx: Ctx) => {
    for (const b of list) {
      if (b.type === "heading") {
        const size = HEADING_SIZES[b.level - 1];
        const before = b.level === 1 ? 14 : 10;
        ensure(before + size * 1.3 + 30); // que el titulo no quede solo al pie de la pagina
        y -= before;
        paragraph(b.runs, ctx, { size, leading: size * 1.3, bold: true, color: b.level === 1 ? colors.accent : b.level === 4 ? colors.muted : colors.ink, after: 4 });
      } else if (b.type === "paragraph") {
        paragraph(b.runs, ctx);
      } else if (b.type === "list") {
        b.items.forEach((item, i) => {
          const prefix = b.ordered ? `${b.start + i}.` : ctx.indent > 0 ? "–" : "•";
          paragraph(item.runs, ctx, { prefix, after: 3 });
          if (item.children.length) render(item.children, { ...ctx, indent: ctx.indent + 16 });
        });
        y -= 4;
      } else if (b.type === "quote") {
        render(b.blocks, { ...ctx, quote: true });
      } else if (b.type === "code") {
        const size = 8.6;
        const leading = 11.5;
        const x = M.left + ctx.indent;
        const lines = b.text.split("\n").flatMap((l) => {
          const out: string[] = [];
          let rest = safe(l);
          const maxChars = Math.floor((CONTENT_W - ctx.indent - 16) / fonts.mono.widthOfTextAtSize("M", size));
          while (rest.length > maxChars) {
            out.push(rest.slice(0, maxChars));
            rest = rest.slice(maxChars);
          }
          out.push(rest);
          return out;
        });
        y -= 2;
        lines.forEach((line, i) => {
          ensure(leading + (i === 0 ? 6 : 0));
          const top = i === 0 ? 6 : 0;
          const bottom = i === lines.length - 1 ? 6 : 0;
          page.drawRectangle({ x, y: y - leading - top - bottom, width: CONTENT_W - ctx.indent, height: leading + top + bottom, color: colors.codeBg });
          page.drawText(line, { x: x + 8, y: y - top - size, size, font: fonts.mono, color: colors.ink });
          y -= leading + top;
          if (bottom) y -= bottom;
        });
        y -= 8;
      } else if (b.type === "table") {
        table(b, ctx);
      } else if (b.type === "hr") {
        ensure(16);
        y -= 6;
        page.drawLine({ start: { x: M.left + ctx.indent, y }, end: { x: PAGE_W - M.right, y }, thickness: 0.7, color: colors.rule });
        y -= 10;
      }
    }
  };

  // Encabezado: titulo, fecha y una linea del color de la marca.
  paragraph([{ text: title }], { indent: 0, quote: false }, { size: 20, leading: 25, bold: true, after: 2 });
  paragraph([{ text: `Novarix · ${todayLabel()}` }], { indent: 0, quote: false }, { size: 9, color: colors.muted, after: 6 });
  page.drawLine({ start: { x: M.left, y }, end: { x: PAGE_W - M.right, y }, thickness: 1.2, color: colors.accent });
  y -= 16;

  render(blocks, { indent: 0, quote: false });

  const pages = pdf.getPages();
  const footer = safe(`Novarix · ${title}`).slice(0, 90);
  pages.forEach((p, i) => {
    p.drawText(footer, { x: M.left, y: 32, size: 8, font: fonts.regular, color: colors.muted });
    const label = `Página ${i + 1} de ${pages.length}`;
    p.drawText(label, { x: PAGE_W - M.right - fonts.regular.widthOfTextAtSize(label, 8), y: 32, size: 8, font: fonts.regular, color: colors.muted });
  });

  return Buffer.from(await pdf.save());
}

// ============================== EXCEL / CSV ==============================

/** Numeros "limpios" (sin ceros adelante, que suelen ser telefonos o codigos) se guardan como numero. */
function cellValue(v: string | number | null): string | number | null {
  if (typeof v === "number" || v === null) return v;
  const t = v.trim();
  if (/^-?(0|[1-9]\d{0,14})(\.\d+)?$/.test(t)) return Number(t);
  return v;
}

function sheetName(name: string, used: Set<string>): string {
  const base = name.replace(/[\\/?*[\]:]/g, " ").replace(/\s+/g, " ").trim().slice(0, 31) || "Hoja";
  let candidate = base;
  for (let i = 2; used.has(candidate.toLowerCase()); i++) candidate = `${base.slice(0, 28)} ${i}`;
  used.add(candidate.toLowerCase());
  return candidate;
}

async function renderXlsx(title: string, sheets: Sheet[]): Promise<Buffer> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "Panel Novarix";
  wb.title = title;
  wb.created = new Date();
  const used = new Set<string>();
  for (const s of sheets) {
    const ws = wb.addWorksheet(sheetName(s.name, used), { views: [{ state: "frozen", ySplit: 1 }] });
    ws.addRow(s.columns);
    for (const r of s.rows) ws.addRow(r.map(cellValue));
    const header = ws.getRow(1);
    header.font = { bold: true, color: { argb: `FF${INK}` } };
    header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEEEAFB" } };
    header.alignment = { vertical: "middle" };
    if (s.columns.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: s.columns.length } };
    s.columns.forEach((c, i) => {
      const longest = Math.max(String(c ?? "").length, ...s.rows.slice(0, 500).map((r) => String(r[i] ?? "").length));
      ws.getColumn(i + 1).width = Math.min(Math.max(longest + 2, 10), 60);
    });
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

function csvCell(v: string | number | null): string {
  const t = v === null ? "" : String(v);
  return /[";\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}

/** Separado por ";" (lo que espera Excel en castellano) y con BOM para que los acentos se vean bien. */
function renderCsv(sheets: Sheet[]): Buffer {
  const parts = sheets.map((s) => {
    const lines = [s.columns, ...s.rows].map((r) => r.map(csvCell).join(";"));
    return sheets.length > 1 ? [csvCell(s.name), ...lines].join("\r\n") : lines.join("\r\n");
  });
  return Buffer.from(`﻿${parts.join("\r\n\r\n")}\r\n`, "utf8");
}
