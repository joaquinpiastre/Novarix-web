import { Lexer, type Token, type Tokens } from "marked";

// Markdown -> bloques simples, que despues se dibujan en Word, PDF o Excel.
// Cubre lo que escribe la IA: titulos, parrafos, listas (anidadas),
// negrita/cursiva/codigo/links, citas, bloques de codigo, tablas y separadores.

export interface Run {
  text: string;
  bold?: boolean;
  italic?: boolean;
  code?: boolean;
  strike?: boolean;
  link?: string;
}

export interface ListItem {
  runs: Run[];
  children: Block[];
}

export type Block =
  | { type: "heading"; level: number; runs: Run[] }
  | { type: "paragraph"; runs: Run[] }
  | { type: "list"; ordered: boolean; start: number; items: ListItem[] }
  | { type: "quote"; blocks: Block[] }
  | { type: "code"; text: string }
  | { type: "table"; header: Run[][]; rows: Run[][][] }
  | { type: "hr" };

type Style = Omit<Run, "text">;

const ENTITIES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&nbsp;": " " };

function decode(text: string): string {
  return text.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (m) => ENTITIES[m] ?? m);
}

function inline(tokens: Token[] | undefined, style: Style = {}): Run[] {
  const out: Run[] = [];
  for (const t of tokens ?? []) {
    switch (t.type) {
      case "strong":
        out.push(...inline((t as Tokens.Strong).tokens, { ...style, bold: true }));
        break;
      case "em":
        out.push(...inline((t as Tokens.Em).tokens, { ...style, italic: true }));
        break;
      case "del":
        out.push(...inline((t as Tokens.Del).tokens, { ...style, strike: true }));
        break;
      case "codespan":
        out.push({ ...style, text: decode((t as Tokens.Codespan).text), code: true });
        break;
      case "link": {
        const l = t as Tokens.Link;
        out.push(...inline(l.tokens, { ...style, link: l.href }));
        break;
      }
      case "image":
        out.push({ ...style, text: (t as Tokens.Image).text || "" });
        break;
      case "br":
        out.push({ ...style, text: "\n" });
        break;
      case "html":
        out.push({ ...style, text: decode((t as Tokens.HTML).text.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "")) });
        break;
      case "text": {
        const tt = t as Tokens.Text;
        if (tt.tokens?.length) out.push(...inline(tt.tokens, style));
        else out.push({ ...style, text: decode(tt.text) });
        break;
      }
      default: {
        const raw = (t as { text?: string }).text;
        if (raw) out.push({ ...style, text: decode(raw) });
      }
    }
  }
  return merge(out);
}

/** Junta pedazos seguidos con el mismo estilo (menos cortes al dibujar). */
function merge(runs: Run[]): Run[] {
  const out: Run[] = [];
  for (const r of runs) {
    if (!r.text) continue;
    const prev = out[out.length - 1];
    if (prev && prev.bold === r.bold && prev.italic === r.italic && prev.code === r.code && prev.strike === r.strike && prev.link === r.link) {
      prev.text += r.text;
    } else out.push({ ...r });
  }
  return out;
}

function blocks(tokens: Token[]): Block[] {
  const out: Block[] = [];
  for (const t of tokens) {
    switch (t.type) {
      case "heading": {
        const h = t as Tokens.Heading;
        out.push({ type: "heading", level: Math.min(h.depth, 4), runs: inline(h.tokens) });
        break;
      }
      case "paragraph":
        out.push({ type: "paragraph", runs: inline((t as Tokens.Paragraph).tokens) });
        break;
      case "text": {
        const tt = t as Tokens.Text;
        out.push({ type: "paragraph", runs: tt.tokens?.length ? inline(tt.tokens) : [{ text: decode(tt.text) }] });
        break;
      }
      case "list": {
        const l = t as Tokens.List;
        out.push({
          type: "list",
          ordered: l.ordered,
          start: typeof l.start === "number" ? l.start : 1,
          items: l.items.map((item) => {
            const inner = blocks(item.tokens);
            const first = inner[0]?.type === "paragraph" ? (inner.shift() as { runs: Run[] }).runs : [];
            const runs = item.task ? [{ text: item.checked ? "☑ " : "☐ " }, ...first] : first;
            return { runs, children: inner };
          }),
        });
        break;
      }
      case "blockquote":
        out.push({ type: "quote", blocks: blocks((t as Tokens.Blockquote).tokens) });
        break;
      case "code":
        out.push({ type: "code", text: (t as Tokens.Code).text });
        break;
      case "table": {
        const tb = t as Tokens.Table;
        out.push({
          type: "table",
          header: tb.header.map((c) => inline(c.tokens)),
          rows: tb.rows.map((r) => r.map((c) => inline(c.tokens))),
        });
        break;
      }
      case "hr":
        out.push({ type: "hr" });
        break;
      case "html": {
        const text = decode((t as Tokens.HTML).text.replace(/<[^>]+>/g, "")).trim();
        if (text) out.push({ type: "paragraph", runs: [{ text }] });
        break;
      }
      default:
        break; // space, def, etc.
    }
  }
  return out;
}

export function parseMarkdown(markdown: string): Block[] {
  return blocks(new Lexer({ gfm: true }).lex(markdown.replace(/\r\n?/g, "\n")));
}

export function plainText(runs: Run[]): string {
  return runs.map((r) => r.text).join("");
}

export interface Sheet {
  name: string;
  columns: string[];
  rows: (string | number | null)[][];
}

/** Las tablas del texto como hojas de Excel (para exportar una respuesta con tablas). */
export function tablesToSheets(markdown: string): Sheet[] {
  const sheets: Sheet[] = [];
  let lastHeading = "";
  const walk = (list: Block[]) => {
    for (const b of list) {
      if (b.type === "heading") lastHeading = plainText(b.runs);
      else if (b.type === "quote") walk(b.blocks);
      else if (b.type === "list") b.items.forEach((i) => walk(i.children));
      else if (b.type === "table") {
        sheets.push({
          name: lastHeading || `Tabla ${sheets.length + 1}`,
          columns: b.header.map(plainText),
          rows: b.rows.map((r) => r.map(plainText)),
        });
      }
    }
  };
  walk(parseMarkdown(markdown));
  return sheets;
}

/** El titulo con el que arranca el texto (si arranca con uno), para nombrar el archivo. */
export function guessTitle(markdown: string): string | null {
  const first = parseMarkdown(markdown)[0];
  return first?.type === "heading" ? plainText(first.runs).trim() || null : null;
}
