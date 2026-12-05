import { beforeEach, describe, expect, it, vi } from "vitest";

// Asistente con la API de Claude simulada: el stream devuelve eventos y un
// mensaje final como el SDK. Las llamadas reales se probaron a mano contra la
// API (archivos, razonamiento, herramientas con streaming, busqueda web).

const queryMock = vi.fn();
const queryOneMock = vi.fn();
const streamMock = vi.fn();
const createMock = vi.fn();
const runToolMock = vi.fn();

vi.mock("@/lib/db", () => ({ query: (...a: unknown[]) => queryMock(...a), queryOne: (...a: unknown[]) => queryOneMock(...a) }));
vi.mock("@/lib/usage/record", () => ({ recordAiUsage: vi.fn(), recordProviderUsage: vi.fn() }));
vi.mock("./client", () => ({
  AI_MODEL: "claude-opus-5-5",
  AI_FALLBACK: { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" },
  aiErrorMessage: () => "Algo salió mal con la IA.",
  getAiClient: () => ({ beta: { messages: { stream: (...a: unknown[]) => streamMock(...a), create: (...a: unknown[]) => createMock(...a) } } }),
}));
vi.mock("./attachments", () => ({
  claimAttachments: vi.fn(async (_p: string, _c: string, ids: string[]) =>
    ids.map((id) => ({ id, filename: `${id}.pdf`, kind: "pdf", anthropic_file_id: `file_${id}` }))
  ),
  attachmentBlocks: (rows: { anthropic_file_id: string; filename: string }[]) =>
    rows.map((r) => ({ type: "document", source: { type: "file", file_id: r.anthropic_file_id }, title: r.filename })),
  attachmentsForConversation: vi.fn(async () => new Map([["file_a1", { id: "a1", filename: "brief.pdf", mimeType: "application/pdf", kind: "pdf", size: 10 }]])),
}));
vi.mock("./tools", () => ({
  runTool: (...a: unknown[]) => runToolMock(...a),
  TOOL_LABELS: { buscar_clientes: "Buscó clientes" },
  WRITE_TOOLS: new Set<string>(),
  toolDefinitionsFor: () => [{ name: "buscar_clientes", description: "x", input_schema: { type: "object", properties: {} } }],
}));

const { runAssistantTurn, toChatEntries } = await import("./agent");
type Msg = Parameters<typeof toChatEntries>[0][number];

const ctx = { userId: "u1", profile: { full_name: "Joaquín Piastre", role: "admin" }, ip: null } as never;

function fakeStream(events: unknown[], final: Record<string, unknown>, opts: { abortAfter?: number; signal?: AbortController } = {}) {
  return {
    async *[Symbol.asyncIterator]() {
      let i = 0;
      for (const e of events) {
        if (opts.abortAfter != null && i++ >= opts.abortAfter) {
          opts.signal?.abort();
          throw Object.assign(new Error("aborted"), { name: "AbortError" });
        }
        yield e;
      }
    },
    finalMessage: async () => ({ usage: { input_tokens: 10, output_tokens: 5 }, ...final }),
  };
}

const textEvents = (text: string) => [
  { type: "content_block_start", content_block: { type: "text", text: "" } },
  ...text.split(" ").map((w, i) => ({ type: "content_block_delta", delta: { type: "text_delta", text: i ? ` ${w}` : w } })),
];

function savedMessages(): Msg[] {
  const call = queryMock.mock.calls.find(([sql]) => String(sql).includes("update ai_conversations set messages"));
  return JSON.parse(call![1][1] as string);
}

beforeEach(() => {
  queryMock.mockReset().mockResolvedValue([]);
  queryOneMock.mockReset();
  streamMock.mockReset();
  createMock.mockReset().mockResolvedValue({ stop_reason: "end_turn", content: [{ type: "text", text: "Ventas de febrero" }], usage: { input_tokens: 1, output_tokens: 1 } });
  runToolMock.mockReset();
});

describe("toChatEntries", () => {
  it("arma las burbujas: sin el bloque de contexto, con adjuntos, razonamiento, acciones y fuentes", () => {
    const messages = [
      {
        role: "user",
        content: [
          { type: "text", text: "<contexto>Ahora: hoy</contexto>" },
          { type: "document", source: { type: "file", file_id: "file_a1" }, title: "brief.pdf" },
          { type: "text", text: "Resumime el brief" },
        ],
      },
      {
        role: "assistant",
        content: [
          { type: "thinking", thinking: "Leo el PDF", signature: "s" },
          { type: "server_tool_use", id: "s1", name: "web_search", input: { query: "competencia pinturerías" } },
          { type: "web_search_tool_result", tool_use_id: "s1", content: [{ type: "web_search_result", url: "https://ejemplo.com/a", title: "A" }] },
          { type: "text", text: "El brief pide ", citations: null },
          { type: "text", text: "3 reels.", citations: [{ type: "web_search_result_location", url: "https://ejemplo.com/b", title: "B" }] },
        ],
      },
    ] as unknown as Msg[];
    const attachments = new Map([["file_a1", { id: "a1", filename: "brief.pdf", mimeType: "application/pdf", kind: "pdf" as const, size: 10 }]]);

    const [user, assistant] = toChatEntries(messages, attachments);
    expect(user).toMatchObject({ role: "user", text: "Resumime el brief", msgIndex: 0 });
    expect(user.attachments?.map((a) => a.filename)).toEqual(["brief.pdf"]);
    // los bloques de texto de una misma respuesta (cortados por las citas) van pegados
    expect(assistant.text).toBe("El brief pide 3 reels.");
    expect(assistant.thinking).toBe("Leo el PDF");
    expect(assistant.actions[0].label).toBe("Buscó en la web: competencia pinturerías");
    expect(assistant.sources?.map((s) => s.url)).toEqual(["https://ejemplo.com/b", "https://ejemplo.com/a"]);
  });

  it("los resultados de herramientas no se muestran como mensajes de la persona", () => {
    const messages = [
      { role: "user", content: [{ type: "text", text: "<contexto>x</contexto>" }, { type: "text", text: "Buscá Ceramicasa" }] },
      { role: "assistant", content: [{ type: "tool_use", id: "t1", name: "buscar_clientes", input: {} }] },
      { role: "user", content: [{ type: "tool_result", tool_use_id: "t1", content: "[]", is_error: true }] },
      { role: "assistant", content: [{ type: "text", text: "No encontré nada." }] },
    ] as unknown as Msg[];
    const entries = toChatEntries(messages);
    expect(entries).toHaveLength(2);
    expect(entries[1]).toMatchObject({ text: "No encontré nada.", actions: [{ label: "Buscó clientes", ok: false }] });
  });
});

describe("documentos", () => {
  const docResult = JSON.stringify({ ok: true, documento: { id: "d1", archivo: "Propuesta.docx", formato: "word", bytes: 2048 }, link_descarga: "/api/assistant/documents/d1" });

  it("el documento que armó la IA aparece como archivo para descargar", () => {
    const messages = [
      { role: "user", content: [{ type: "text", text: "Armame la propuesta" }] },
      { role: "assistant", content: [{ type: "tool_use", id: "t1", name: "crear_documento", input: {} }] },
      { role: "user", content: [{ type: "tool_result", tool_use_id: "t1", content: docResult }] },
      { role: "assistant", content: [{ type: "text", text: "Listo, acá está." }] },
    ] as unknown as Msg[];
    const entries = toChatEntries(messages);
    expect(entries[1].documents).toEqual([{ id: "d1", filename: "Propuesta.docx", format: "word", size: 2048, url: "/api/assistant/documents/d1" }]);
  });

  it("si la herramienta falló no se muestra ningún archivo", () => {
    const messages = [
      { role: "user", content: [{ type: "text", text: "Armame la propuesta" }] },
      { role: "assistant", content: [{ type: "tool_use", id: "t1", name: "crear_documento", input: {} }] },
      { role: "user", content: [{ type: "tool_result", tool_use_id: "t1", content: "Falta el contenido", is_error: true }] },
      { role: "assistant", content: [{ type: "text", text: "No pude." }] },
    ] as unknown as Msg[];
    expect(toChatEntries(messages)[1].documents).toBeUndefined();
  });

  it("avisa en vivo cuando el documento está listo", async () => {
    queryOneMock.mockResolvedValueOnce({ id: "conv-1", title: "t", title_generated: true, messages: [] });
    streamMock
      .mockReturnValueOnce(
        fakeStream([{ type: "content_block_start", content_block: { type: "tool_use", id: "t1", name: "crear_documento", input: {} } }], {
          stop_reason: "tool_use",
          content: [{ type: "tool_use", id: "t1", name: "crear_documento", input: { titulo: "Propuesta", formato: "word", contenido: "x" } }],
        })
      )
      .mockReturnValueOnce(fakeStream(textEvents("Listo."), { stop_reason: "end_turn", content: [{ type: "text", text: "Listo." }] }));
    runToolMock.mockResolvedValue({ content: docResult, isError: false, write: false });

    const events: { type: string; [k: string]: unknown }[] = [];
    await runAssistantTurn(ctx, { conversationId: "conv-1", text: "Armame la propuesta", attachmentIds: [] }, (e) => events.push(e));

    expect(events.some((e) => e.type === "status" && e.label === "Armando el documento…")).toBe(true);
    expect(events.find((e) => e.type === "document")).toMatchObject({ document: { id: "d1", filename: "Propuesta.docx" } });
  });
});

describe("runAssistantTurn", () => {
  it("manda el texto en vivo, guarda la respuesta y le pone título a la conversación nueva", async () => {
    queryOneMock.mockResolvedValueOnce({ id: "conv-1" }); // insert
    streamMock.mockReturnValue(fakeStream(textEvents("En febrero vendieron 150."), { stop_reason: "end_turn", content: [{ type: "text", text: "En febrero vendieron 150." }] }));

    const events: { type: string; [k: string]: unknown }[] = [];
    await runAssistantTurn(ctx, { conversationId: null, text: "¿Cuánto vendimos en febrero?", attachmentIds: ["a1"] }, (e) => events.push(e));

    const streamed = events.filter((e) => e.type === "text").map((e) => e.delta).join("");
    expect(streamed).toBe("En febrero vendieron 150.");
    const request = streamMock.mock.calls[0][0] as { messages: { content: { type: string }[] }[]; betas: string[]; tools: { name: string }[] };
    expect(request.messages[0].content.map((b) => b.type)).toEqual(["text", "document", "text"]); // contexto, archivo, pedido
    expect(request.betas).toEqual(["server-side-fallback-2026-07-01", "compact-2026-01-12"]);
    expect(request.tools.map((t) => t.name)).toContain("web_search");

    expect(savedMessages().map((m) => m.role)).toEqual(["user", "assistant"]);
    expect(events.find((e) => e.type === "done")).toMatchObject({ conversationId: "conv-1" });
    expect(events.at(-1)).toEqual({ type: "title", conversationId: "conv-1", title: "Ventas de febrero" });
  });

  it("editar un mensaje descarta lo que venía después y vuelve a mandar desde ahí", async () => {
    const history = [
      { role: "user", content: [{ type: "text", text: "<contexto>x</contexto>" }, { type: "text", text: "Primera" }] },
      { role: "assistant", content: [{ type: "text", text: "Respuesta 1" }] },
      { role: "user", content: [{ type: "text", text: "<contexto>x</contexto>" }, { type: "text", text: "Segunda" }] },
      { role: "assistant", content: [{ type: "text", text: "Respuesta 2" }] },
    ];
    queryOneMock.mockResolvedValueOnce({ id: "conv-1", title: "t", title_generated: true, messages: history });
    streamMock.mockReturnValue(fakeStream(textEvents("Nueva"), { stop_reason: "end_turn", content: [{ type: "text", text: "Nueva" }] }));

    await runAssistantTurn(ctx, { conversationId: "conv-1", text: "Segunda corregida", attachmentIds: [], fromMessageIndex: 2 }, () => undefined);

    const saved = savedMessages();
    expect(saved).toHaveLength(4);
    expect(JSON.stringify(saved[2])).toContain("Segunda corregida");
    expect(JSON.stringify(saved)).not.toContain("Respuesta 2");
    expect(createMock).not.toHaveBeenCalled(); // ya tenía título
  });

  it("no deja editar un resultado de herramienta", async () => {
    queryOneMock.mockResolvedValueOnce({
      id: "conv-1",
      title: "t",
      title_generated: true,
      messages: [{ role: "user", content: [{ type: "tool_result", tool_use_id: "t1", content: "[]" }] }],
    });
    await expect(runAssistantTurn(ctx, { conversationId: "conv-1", text: "x", attachmentIds: [], fromMessageIndex: 0 }, () => undefined)).rejects.toThrow(
      /No se puede editar/
    );
  });

  it("si la persona corta, se guarda lo que ya había escrito", async () => {
    queryOneMock.mockResolvedValueOnce({ id: "conv-1", title: "t", title_generated: false, messages: [] });
    const controller = new AbortController();
    streamMock.mockReturnValue(
      fakeStream(textEvents("Uno dos tres cuatro"), { stop_reason: "end_turn", content: [] }, { abortAfter: 3, signal: controller })
    );

    const events: { type: string }[] = [];
    await runAssistantTurn(ctx, { conversationId: "conv-1", text: "Contá", attachmentIds: [] }, (e) => events.push(e), controller.signal);

    const saved = savedMessages();
    expect(saved.at(-1)).toEqual({ role: "assistant", content: [{ type: "text", text: "Uno dos" }] });
    expect(events.find((e) => e.type === "done")).toMatchObject({ error: undefined });
    expect(createMock).not.toHaveBeenCalled(); // cortado: no se gasta en el título
  });

  it("corre las herramientas del panel y sigue hasta la respuesta final", async () => {
    queryOneMock.mockResolvedValueOnce({ id: "conv-1", title: "t", title_generated: true, messages: [] });
    streamMock
      .mockReturnValueOnce(
        fakeStream([{ type: "content_block_start", content_block: { type: "tool_use", id: "t1", name: "buscar_clientes", input: {} } }], {
          stop_reason: "tool_use",
          content: [{ type: "tool_use", id: "t1", name: "buscar_clientes", input: { q: "Ceramicasa" } }],
        })
      )
      .mockReturnValueOnce(fakeStream(textEvents("Listo."), { stop_reason: "end_turn", content: [{ type: "text", text: "Listo." }] }));
    runToolMock.mockResolvedValue({ content: "[]", isError: false, write: false });

    const events: { type: string; [k: string]: unknown }[] = [];
    await runAssistantTurn(ctx, { conversationId: "conv-1", text: "Buscá Ceramicasa", attachmentIds: [] }, (e) => events.push(e));

    expect(runToolMock).toHaveBeenCalledWith(expect.objectContaining({ userId: "u1", conversationId: "conv-1" }), "buscar_clientes", { q: "Ceramicasa" });
    expect(events.some((e) => e.type === "status" && e.label === "Buscando clientes…")).toBe(true);
    expect(savedMessages().map((m) => m.role)).toEqual(["user", "assistant", "user", "assistant"]);
  });
});
