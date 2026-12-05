"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import clsx from "clsx";
import {
  ArrowUp,
  Brain,
  Check,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  FileDown,
  FileSpreadsheet,
  FileText,
  Globe,
  Image as ImageIcon,
  LoaderCircle,
  Menu,
  Paperclip,
  Pencil,
  RefreshCw,
  Sparkles,
  Square,
  TriangleAlert,
  X,
} from "lucide-react";
import type { ChatAction, ChatDocument, ChatEntry, StreamEvent } from "@/lib/ai/agent";
import type { ChatAttachment } from "@/lib/ai/attachments";
import { ChatMarkdown } from "./ChatMarkdown";
import { ConversationSidebar } from "./ConversationSidebar";
import {
  deleteConversation,
  getConversationEntries,
  renameConversation,
  setConversationPinned,
  type ConversationListItem,
} from "./actions";

const MAX_FILES = 10;
const MAX_IMAGE_BYTES = 4.5 * 1024 * 1024;

type ServerEvent = StreamEvent | { type: "error"; message: string };

interface LiveAnswer {
  text: string;
  thinking: string;
  actions: ChatAction[];
  documents: ChatDocument[];
  status: string;
}

interface PendingFile {
  key: string;
  name: string;
  status: "uploading" | "ready" | "error";
  attachment?: ChatAttachment;
  preview?: string;
  error?: string;
}

// ===== Archivos =====

/** Fotos grandes se achican en el navegador: la IA las lee igual y la subida es mas rapida. */
async function shrinkImage(file: File): Promise<File> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return file;
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;
  const scale = Math.min(1, 2048 / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && file.size <= MAX_IMAGE_BYTES) {
    bitmap.close();
    return file;
  }
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const toBlob = (type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.88));
  let blob = file.type === "image/png" ? await toBlob("image/png") : null;
  let type = "image/png";
  if (!blob || blob.size > MAX_IMAGE_BYTES) {
    blob = await toBlob("image/jpeg");
    type = "image/jpeg";
  }
  if (!blob) return file;
  const name = type === "image/jpeg" ? file.name.replace(/\.(png|webp|jpe?g)$/i, "") + ".jpg" : file.name;
  return new File([blob], name, { type });
}

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function FileIcon({ name, kind }: { name: string; kind?: string }) {
  if (kind === "image") return <ImageIcon size={16} />;
  if (/\.(xlsx|csv|tsv)$/i.test(name)) return <FileSpreadsheet size={16} />;
  return <FileText size={16} />;
}

function AttachmentList({ attachments }: { attachments: ChatAttachment[] }) {
  const images = attachments.filter((a) => a.kind === "image");
  const files = attachments.filter((a) => a.kind !== "image");
  return (
    <div className="flex flex-col items-end gap-2">
      {images.length > 0 && (
        <div className="flex flex-wrap justify-end gap-2">
          {images.map((a) => (
            <a key={a.id} href={`/api/assistant/files/${a.id}?inline=1`} target="_blank" rel="noopener noreferrer" title={a.filename}>
              {/* eslint-disable-next-line @next/next/no-img-element -- archivo privado servido por URL firmada */}
              <img src={`/api/assistant/files/${a.id}?inline=1`} alt={a.filename} className="h-28 max-w-[220px] rounded-xl border border-border object-cover" />
            </a>
          ))}
        </div>
      )}
      {files.map((a) => (
        <a
          key={a.id}
          href={`/api/assistant/files/${a.id}`}
          className="flex max-w-[280px] items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-left hover:border-accent"
          title="Descargar"
        >
          <span className="text-accent">
            <FileIcon name={a.filename} kind={a.kind} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm text-text-primary">{a.filename}</span>
            <span className="text-xs text-text-muted">{formatSize(a.size)}</span>
          </span>
          <Download size={14} className="shrink-0 text-text-muted" />
        </a>
      ))}
    </div>
  );
}

// ===== Mensajes =====

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-text-muted hover:bg-surface-hover hover:text-text-primary"
    >
      {children}
    </button>
  );
}

function CopyMessage({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <IconButton
      label="Copiar"
      onClick={async () => {
        await navigator.clipboard.writeText(text).catch(() => undefined);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
    >
      {copied ? <Check size={14} /> : <Copy size={14} />}
      {copied ? "Copiado" : "Copiar"}
    </IconButton>
  );
}

const FORMAT_LABELS: Record<string, string> = { word: "Word", pdf: "PDF", excel: "Excel", csv: "CSV", markdown: "Markdown" };

/** Archivos que armó la IA: se descargan con un toque (los PDF también se pueden abrir). */
function DocumentCards({ documents }: { documents: ChatDocument[] }) {
  return (
    <div className="my-3 flex flex-col gap-2">
      {documents.map((d) => (
        <div key={d.id} className="flex max-w-md items-center gap-3 rounded-2xl border border-border bg-surface p-3 shadow-sm">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-accent">
            {d.format === "excel" || d.format === "csv" ? <FileSpreadsheet size={20} /> : <FileText size={20} />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-text-primary" title={d.filename}>
              {d.filename}
            </span>
            <span className="text-xs text-text-muted">
              {FORMAT_LABELS[d.format] ?? "Archivo"}
              {d.size ? ` · ${formatSize(d.size)}` : ""}
            </span>
          </span>
          {d.format === "pdf" && (
            <a
              href={`${d.url}?inline=1`}
              target="_blank"
              rel="noopener noreferrer"
              title="Abrir"
              aria-label="Abrir"
              className="rounded-lg p-2 text-text-muted hover:bg-surface-hover hover:text-text-primary"
            >
              <ExternalLink size={16} />
            </a>
          )}
          <a
            href={d.url}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-accent px-3 py-2 text-xs font-semibold text-accent-fg hover:bg-accent-hover"
          >
            <Download size={14} /> Descargar
          </a>
        </div>
      ))}
    </div>
  );
}

function hasTable(text: string): boolean {
  return /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/m.test(text);
}

function filenameFrom(header: string | null, fallback: string): string {
  const star = header?.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  if (star) {
    try {
      return decodeURIComponent(star);
    } catch {
      /* nombre raro: se usa el de respaldo */
    }
  }
  return header?.match(/filename="([^"]+)"/i)?.[1] ?? fallback;
}

/** Bajar una respuesta como archivo (se arma en el server en el momento). */
function DownloadMessage({ text, title, onError }: { text: string; title?: string; onError: (msg: string) => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const formats: { id: "word" | "pdf" | "excel" | "markdown"; label: string }[] = [
    { id: "word", label: "Word (.docx)" },
    { id: "pdf", label: "PDF" },
    ...(hasTable(text) ? [{ id: "excel" as const, label: "Excel (tablas)" }] : []),
    { id: "markdown", label: "Texto (.md)" },
  ];

  async function download(format: (typeof formats)[number]["id"]) {
    setBusy(format);
    try {
      const res = await fetch("/api/assistant/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, format, title }),
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(json.error ?? "No se pudo armar el archivo.");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filenameFrom(res.headers.get("content-disposition"), "Respuesta");
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setOpen(false);
    } catch (err) {
      onError(err instanceof Error ? err.message : "No se pudo armar el archivo.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="relative">
      <IconButton label="Descargar" onClick={() => setOpen((v) => !v)}>
        <FileDown size={14} /> Descargar
      </IconButton>
      {open && (
        <>
          <button type="button" className="fixed inset-0 z-40 cursor-default" aria-label="Cerrar" onClick={() => setOpen(false)} />
          <div className="absolute bottom-full left-0 z-50 mb-1 w-48 rounded-xl border border-border bg-surface p-1 shadow-card">
            {formats.map((f) => (
              <button
                key={f.id}
                type="button"
                disabled={busy !== null}
                onClick={() => download(f.id)}
                className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm text-text-primary hover:bg-surface-hover disabled:opacity-50 touch:py-2.5"
              >
                {f.label}
                {busy === f.id && <LoaderCircle size={14} className="animate-spin text-text-muted" />}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function Actions({ actions }: { actions: ChatAction[] }) {
  if (!actions.length) return null;
  return (
    <ul className="mb-3 flex flex-wrap gap-1.5">
      {actions.map((a, i) => (
        <li
          key={i}
          className={clsx(
            "inline-flex max-w-full items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px]",
            !a.ok ? "bg-danger/10 text-danger" : a.write ? "bg-success/10 text-success" : "bg-surface-hover text-text-muted"
          )}
        >
          {!a.ok ? <TriangleAlert size={11} /> : a.label.startsWith("Buscó en la web") ? <Globe size={11} /> : <Check size={11} />}
          <span className="truncate">{a.label}</span>
        </li>
      ))}
    </ul>
  );
}

function Thinking({ text, live }: { text: string; live?: boolean }) {
  const [open, setOpen] = useState(false);
  if (!text.trim()) return null;
  return (
    <div className="mb-3">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 rounded-lg px-1 py-0.5 text-xs text-text-muted hover:text-text-primary"
      >
        <Brain size={13} />
        {live ? "Razonando…" : "Ver razonamiento"}
        <ChevronDown size={13} className={clsx("transition-transform", open && "rotate-180")} />
      </button>
      {open && <div className="mt-2 whitespace-pre-wrap border-l-2 border-border pl-3 text-sm leading-relaxed text-text-muted">{text}</div>}
    </div>
  );
}

function Sources({ sources }: { sources: { url: string; title: string }[] }) {
  return (
    <div className="mt-3 flex flex-wrap gap-1.5">
      {sources.slice(0, 8).map((s) => {
        let host = s.url;
        try {
          host = new URL(s.url).hostname.replace(/^www\./, "");
        } catch {
          /* url rara: se muestra tal cual */
        }
        return (
          <a
            key={s.url}
            href={s.url}
            target="_blank"
            rel="noopener noreferrer"
            title={s.title}
            className="inline-flex max-w-[240px] items-center gap-1 rounded-full border border-border px-2.5 py-0.5 text-[11px] text-text-muted hover:border-accent hover:text-text-primary"
          >
            <Globe size={11} className="shrink-0" />
            <span className="truncate">{host}</span>
          </a>
        );
      })}
    </div>
  );
}

// ===== Pantalla =====

export function AssistantChat({
  configured,
  firstName,
  conversations: initialConversations,
  conversationId,
  initialEntries,
  suggestions,
  accept,
}: {
  configured: boolean;
  firstName: string;
  conversations: ConversationListItem[];
  conversationId: string | null;
  initialEntries: ChatEntry[];
  suggestions: string[];
  accept: string;
}) {
  const [conversations, setConversations] = useState(initialConversations);
  const [entries, setEntries] = useState<ChatEntry[]>(initialEntries);
  const [currentId, setCurrentId] = useState<string | null>(conversationId);
  const [live, setLive] = useState<LiveAnswer | null>(null);
  const [streaming, setStreaming] = useState(false);
  const [loadingConversation, setLoadingConversation] = useState(false);
  const [draft, setDraft] = useState("");
  const [files, setFiles] = useState<PendingFile[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ msgIndex: number; text: string } | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [dragging, setDragging] = useState(false);

  const currentTitle = conversations.find((c) => c.id === currentId)?.title;
  const currentIdRef = useRef(currentId);
  const liveRef = useRef<LiveAnswer | null>(null);
  const turnRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickRef = useRef(true);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    currentIdRef.current = currentId;
  }, [currentId]);
  useEffect(() => {
    liveRef.current = live;
  }, [live]);

  // Se queda abajo mientras la IA escribe, salvo que la persona haya subido a leer.
  useEffect(() => {
    const el = scrollRef.current;
    if (el && stickRef.current) el.scrollTop = el.scrollHeight;
  }, [entries, live]);

  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 240)}px`;
  }, [draft]);

  // ----- adjuntos -----

  const addFiles = useCallback(
    async (list: FileList | File[]) => {
      const incoming = Array.from(list);
      if (!incoming.length) return;
      setError(null);
      const room = MAX_FILES - files.filter((f) => f.status !== "error").length;
      if (incoming.length > room) setError(`Podés adjuntar hasta ${MAX_FILES} archivos por mensaje.`);
      for (const original of incoming.slice(0, Math.max(0, room))) {
        const key = `${Date.now()}-${Math.random()}`;
        const preview = original.type.startsWith("image/") ? URL.createObjectURL(original) : undefined;
        setFiles((prev) => [...prev, { key, name: original.name, status: "uploading", preview }]);
        try {
          const file = await shrinkImage(original);
          const form = new FormData();
          form.append("file", file);
          const res = await fetch("/api/assistant/upload", { method: "POST", body: form });
          const json = (await res.json().catch(() => ({}))) as { attachment?: ChatAttachment; error?: string };
          if (!res.ok || !json.attachment) throw new Error(json.error ?? "No se pudo subir el archivo.");
          setFiles((prev) => prev.map((f) => (f.key === key ? { ...f, status: "ready", attachment: json.attachment } : f)));
        } catch (err) {
          setFiles((prev) => prev.map((f) => (f.key === key ? { ...f, status: "error", error: err instanceof Error ? err.message : "Error" } : f)));
        }
      }
    },
    [files]
  );

  function removeFile(key: string) {
    const f = files.find((x) => x.key === key);
    if (f?.preview) URL.revokeObjectURL(f.preview);
    if (f?.attachment) fetch(`/api/assistant/upload?id=${f.attachment.id}`, { method: "DELETE" }).catch(() => undefined);
    setFiles((prev) => prev.filter((x) => x.key !== key));
  }

  // ----- turno -----

  async function runTurn(opts: { text: string; attachments: ChatAttachment[]; fromMessageIndex?: number; base: ChatEntry[] }) {
    const turn = ++turnRef.current;
    const isActive = () => turnRef.current === turn;
    setError(null);
    setEditing(null);
    setEntries([...opts.base, { role: "user", text: opts.text, actions: [], attachments: opts.attachments }]);
    setLive({ text: "", thinking: "", actions: [], documents: [], status: "Pensando…" });
    setStreaming(true);
    stickRef.current = true;

    const controller = new AbortController();
    abortRef.current = controller;
    let conversationForTurn = currentIdRef.current;
    let finished = false;

    try {
      const res = await fetch("/api/assistant/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId: currentIdRef.current,
          text: opts.text,
          attachmentIds: opts.attachments.map((a) => a.id),
          fromMessageIndex: opts.fromMessageIndex ?? null,
        }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        if (isActive()) {
          setError(json.error ?? "No se pudo enviar el mensaje.");
          setEntries(opts.base);
          setDraft(opts.text);
        }
        finished = true;
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      const handle = (e: ServerEvent) => {
        if (e.type === "start") {
          conversationForTurn = e.conversationId;
          if (!isActive()) return;
          if (currentIdRef.current !== e.conversationId) {
            currentIdRef.current = e.conversationId;
            setCurrentId(e.conversationId);
            window.history.replaceState(null, "", `/assistant?c=${e.conversationId}`);
          }
          setConversations((prev) => {
            const existing = prev.find((c) => c.id === e.conversationId);
            const item = existing
              ? { ...existing, updated_at: new Date().toISOString() }
              : { id: e.conversationId, title: e.title, pinned: false, updated_at: new Date().toISOString() };
            return [item, ...prev.filter((c) => c.id !== e.conversationId)];
          });
          return;
        }
        if (e.type === "title") {
          setConversations((prev) => prev.map((c) => (c.id === e.conversationId ? { ...c, title: e.title } : c)));
          return;
        }
        if (!isActive()) return;
        switch (e.type) {
          case "text":
            setLive((l) => (l ? { ...l, text: l.text + e.delta, status: "" } : l));
            break;
          case "thinking":
            setLive((l) => (l ? { ...l, thinking: l.thinking + e.delta } : l));
            break;
          case "status":
            setLive((l) => (l ? { ...l, status: e.label } : l));
            break;
          case "action":
            setLive((l) => (l ? { ...l, actions: [...l.actions, e.action] } : l));
            break;
          case "document":
            setLive((l) => (l ? { ...l, documents: [...l.documents, e.document] } : l));
            break;
          case "done":
            finished = true;
            setEntries(e.entries);
            setLive(null);
            setStreaming(false);
            if (e.error) setError(e.error);
            break;
          case "error":
            setError(e.message);
            break;
        }
      };

      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let nl: number;
        while ((nl = buffer.indexOf("\n")) >= 0) {
          const line = buffer.slice(0, nl).trim();
          buffer = buffer.slice(nl + 1);
          if (line) handle(JSON.parse(line) as ServerEvent);
        }
      }
    } catch (err) {
      const aborted = err instanceof DOMException && err.name === "AbortError";
      if (!aborted && isActive()) setError("Se cortó la conexión con el asistente. Probá de nuevo.");
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      if (!finished && isActive()) {
        // Se corto antes de terminar: queda a la vista lo que ya habia escrito
        // y despues se trae lo que se guardo (para poder editar o regenerar).
        const partial = liveRef.current;
        if (partial && (partial.text || partial.actions.length)) {
          setEntries((prev) => [
            ...prev,
            { role: "assistant", text: partial.text, thinking: partial.thinking, actions: partial.actions, documents: partial.documents },
          ]);
        }
        setLive(null);
        setStreaming(false);
        const id = conversationForTurn;
        if (id) {
          setTimeout(async () => {
            const fresh = await getConversationEntries(id).catch(() => null);
            if (fresh && turnRef.current === turn) setEntries(fresh);
          }, 1500);
        }
      }
    }
  }

  function send(textArg?: string) {
    const text = (textArg ?? draft).trim();
    const ready = files.filter((f) => f.status === "ready" && f.attachment).map((f) => f.attachment!);
    if ((!text && !ready.length) || streaming || !configured) return;
    if (files.some((f) => f.status === "uploading")) return;
    setDraft("");
    files.forEach((f) => f.preview && URL.revokeObjectURL(f.preview));
    setFiles([]);
    void runTurn({ text, attachments: ready, base: entries });
  }

  function stop() {
    abortRef.current?.abort();
  }

  function regenerateFrom(userEntryIndex: number, text?: string) {
    const u = entries[userEntryIndex];
    if (!u || u.role !== "user" || u.msgIndex == null || streaming) return;
    void runTurn({ text: text ?? u.text, attachments: u.attachments ?? [], fromMessageIndex: u.msgIndex, base: entries.slice(0, userEntryIndex) });
  }

  // ----- conversaciones -----

  function resetChat() {
    turnRef.current++; // lo que siga llegando del turno anterior ya no se muestra
    setEntries([]);
    setLive(null);
    setStreaming(false);
    setError(null);
    setEditing(null);
    setDraft("");
    files.forEach((f) => f.preview && URL.revokeObjectURL(f.preview));
    setFiles([]);
  }

  function newChat() {
    resetChat();
    setCurrentId(null);
    currentIdRef.current = null;
    window.history.pushState(null, "", "/assistant");
    setSidebarOpen(false);
    setTimeout(() => inputRef.current?.focus(), 0);
  }

  async function openConversation(id: string) {
    setSidebarOpen(false);
    if (id === currentIdRef.current && !streaming) return;
    resetChat();
    setCurrentId(id);
    currentIdRef.current = id;
    window.history.pushState(null, "", `/assistant?c=${id}`);
    setLoadingConversation(true);
    const fresh = await getConversationEntries(id).catch(() => null);
    if (currentIdRef.current === id) {
      setEntries(fresh ?? []);
      if (!fresh) setError("No se pudo abrir la conversación.");
      setLoadingConversation(false);
      stickRef.current = true;
    }
  }

  async function removeConversation(id: string) {
    if (!confirm("¿Borrar esta conversación y sus archivos?")) return;
    setConversations((prev) => prev.filter((c) => c.id !== id));
    if (id === currentIdRef.current) newChat();
    await deleteConversation(id);
  }

  const lastAssistantIndex = entries.map((e) => e.role).lastIndexOf("assistant");
  const lastUserIndex = entries.map((e) => e.role).lastIndexOf("user");
  const uploading = files.some((f) => f.status === "uploading");
  const canSend = configured && !streaming && !uploading && (draft.trim().length > 0 || files.some((f) => f.status === "ready"));
  const empty = entries.length === 0 && !live && !loadingConversation;

  const composer = (
    <div className="mx-auto w-full max-w-3xl">
      <div
        className={clsx(
          "rounded-2xl border bg-surface shadow-card transition-colors",
          dragging ? "border-accent" : "border-border focus-within:border-accent/70"
        )}
      >
        {files.length > 0 && (
          <div className="flex flex-wrap gap-2 px-3 pt-3">
            {files.map((f) => (
              <div
                key={f.key}
                className={clsx(
                  "relative flex max-w-[220px] items-center gap-2 rounded-xl border px-2 py-1.5",
                  f.status === "error" ? "border-danger/50 bg-danger/5" : "border-border bg-surface-hover"
                )}
                title={f.error ?? f.name}
              >
                {f.preview ? (
                  // eslint-disable-next-line @next/next/no-img-element -- vista previa local (blob:)
                  <img src={f.preview} alt="" className="h-9 w-9 rounded-lg object-cover" />
                ) : (
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-surface text-accent">
                    <FileIcon name={f.name} />
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs text-text-primary">{f.name}</span>
                  <span className={clsx("block truncate text-[11px]", f.status === "error" ? "text-danger" : "text-text-muted")}>
                    {f.status === "uploading" ? "Subiendo…" : f.status === "error" ? f.error : "Listo"}
                  </span>
                </span>
                {f.status === "uploading" ? (
                  <LoaderCircle size={14} className="shrink-0 animate-spin text-text-muted" />
                ) : (
                  <button type="button" onClick={() => removeFile(f.key)} aria-label={`Quitar ${f.name}`} className="shrink-0 text-text-muted hover:text-danger">
                    <X size={14} />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
        <textarea
          ref={inputRef}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onPaste={(e) => {
            if (e.clipboardData.files.length) {
              e.preventDefault();
              void addFiles(e.clipboardData.files);
            }
          }}
          onKeyDown={(e) => {
            // En el celular Enter es nueva linea (se manda con el boton); en tablet y compu, Enter manda.
            const phone = typeof window !== "undefined" && window.matchMedia("(pointer: coarse) and (max-width: 767px)").matches;
            if (e.key === "Enter" && !e.shiftKey && !phone && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send();
            }
          }}
          rows={1}
          disabled={!configured}
          placeholder={configured ? "Escribí tu mensaje…" : "La IA no está configurada"}
          className="block max-h-60 w-full resize-none bg-transparent px-4 pb-2 pt-3.5 text-[15px] text-text-primary placeholder:text-text-muted focus:outline-none"
        />
        <div className="flex items-center justify-between gap-2 px-2.5 pb-2.5">
          <div className="flex items-center gap-1">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept={accept}
              className="hidden"
              onChange={(e) => {
                if (e.target.files) void addFiles(e.target.files);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={!configured}
              title="Adjuntar archivos (imágenes, PDF, Word, Excel, CSV)"
              aria-label="Adjuntar archivos"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-text-muted hover:bg-surface-hover hover:text-text-primary disabled:opacity-40"
            >
              <Paperclip size={18} />
            </button>
            <span className="hidden text-[11px] text-text-muted md:inline">Enter para enviar · Shift+Enter nueva línea</span>
          </div>
          {streaming ? (
            <button
              type="button"
              onClick={stop}
              title="Detener"
              aria-label="Detener respuesta"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-text-primary text-surface hover:opacity-90"
            >
              <Square size={14} fill="currentColor" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => send()}
              disabled={!canSend}
              title="Enviar"
              aria-label="Enviar"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-accent-fg hover:bg-accent-hover disabled:opacity-40"
            >
              {uploading ? <LoaderCircle size={16} className="animate-spin" /> : <ArrowUp size={18} />}
            </button>
          )}
        </div>
      </div>
      <p className="mt-1.5 text-center text-[11px] text-text-muted">
        La IA puede equivocarse: revisá los datos importantes. Usa tus permisos del panel y no puede borrar registros.
      </p>
    </div>
  );

  const sidebar = (
    <ConversationSidebar
      conversations={conversations}
      currentId={currentId}
      onNew={newChat}
      onOpen={openConversation}
      onRename={(id, title) => {
        setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, title } : c)));
        void renameConversation(id, title);
      }}
      onPin={(id, pinned) => {
        setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, pinned } : c)));
        void setConversationPinned(id, pinned);
      }}
      onDelete={removeConversation}
    />
  );

  return (
    <div className="flex h-[calc(100dvh-6.5rem)] gap-5 md:h-[calc(100dvh-3rem)] lg:h-[calc(100dvh-4.5rem)]">
      <aside className="hidden w-64 shrink-0 lg:block">{sidebar}</aside>

      {sidebarOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button type="button" aria-label="Cerrar" className="absolute inset-0 bg-black/40" onClick={() => setSidebarOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-[85%] max-w-xs border-r border-border bg-bg p-4">{sidebar}</div>
        </div>
      )}

      <section
        className="relative flex min-w-0 flex-1 flex-col"
        onDragOver={(e) => {
          if (!configured || !e.dataTransfer.types.includes("Files")) return;
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={(e) => {
          if (e.currentTarget === e.target) setDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (e.dataTransfer.files.length) void addFiles(e.dataTransfer.files);
        }}
      >
        <div className="flex items-center gap-2 pb-2 lg:hidden">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            aria-label="Ver conversaciones"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border text-text-primary"
          >
            <Menu size={16} />
          </button>
          <p className="min-w-0 flex-1 truncate text-sm font-medium text-text-primary">
            {conversations.find((c) => c.id === currentId)?.title ?? "Asistente IA"}
          </p>
          <button type="button" onClick={newChat} className="rounded-xl border border-border px-3 py-1.5 text-xs font-medium text-text-primary">
            Nueva
          </button>
        </div>

        {dragging && (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-2xl border-2 border-dashed border-accent bg-accent/5">
            <p className="text-sm font-medium text-accent">Soltá los archivos para adjuntarlos</p>
          </div>
        )}

        {empty ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-6 overflow-y-auto px-1 py-6">
            <div className="text-center">
              <Sparkles size={28} className="mx-auto mb-3 text-accent" />
              <h1 className="font-display text-2xl font-semibold tracking-tight text-text-primary sm:text-3xl">
                {firstName ? `¿En qué te ayudo, ${firstName}?` : "¿En qué te ayudo?"}
              </h1>
              <p className="mt-2 text-sm text-text-muted">
                Consulta y carga datos del panel, analiza archivos y busca en internet.
              </p>
            </div>
            {!configured && (
              <p className="rounded-xl border border-warning/40 bg-warning/10 p-3 text-sm text-warning">
                La IA todavía no está activada: falta cargar ANTHROPIC_API_KEY en Railway.
              </p>
            )}
            {composer}
            {configured && (
              <div className="flex max-w-3xl flex-wrap justify-center gap-2">
                {suggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => send(s)}
                    className="rounded-full border border-border px-3 py-1.5 text-left text-xs text-text-muted hover:border-accent hover:text-text-primary"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
            {error && <p className="text-sm text-danger">{error}</p>}
          </div>
        ) : (
          <>
            <div
              ref={scrollRef}
              onScroll={(e) => {
                const el = e.currentTarget;
                stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
              }}
              className="flex-1 overflow-y-auto"
            >
              <div className="mx-auto flex max-w-3xl flex-col gap-6 px-1 py-4">
                {loadingConversation && (
                  <p className="flex items-center gap-2 text-sm text-text-muted">
                    <LoaderCircle size={14} className="animate-spin" /> Abriendo conversación…
                  </p>
                )}

                {entries.map((e, idx) =>
                  e.role === "user" ? (
                    <div key={idx} className="group flex flex-col items-end gap-1.5">
                      {e.attachments && e.attachments.length > 0 && <AttachmentList attachments={e.attachments} />}
                      {editing && editing.msgIndex === e.msgIndex ? (
                        <div className="w-full max-w-[85%] rounded-2xl border border-accent bg-surface p-3">
                          <textarea
                            autoFocus
                            value={editing.text}
                            onChange={(ev) => setEditing({ ...editing, text: ev.target.value })}
                            rows={Math.min(10, Math.max(2, editing.text.split("\n").length))}
                            className="w-full resize-none bg-transparent text-[15px] text-text-primary focus:outline-none"
                          />
                          <div className="mt-2 flex justify-end gap-2">
                            <button type="button" onClick={() => setEditing(null)} className="rounded-lg px-3 py-1.5 text-xs text-text-muted hover:text-text-primary">
                              Cancelar
                            </button>
                            <button
                              type="button"
                              disabled={!editing.text.trim() && !e.attachments?.length}
                              onClick={() => regenerateFrom(idx, editing.text.trim())}
                              className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-fg hover:bg-accent-hover disabled:opacity-40"
                            >
                              Enviar
                            </button>
                          </div>
                        </div>
                      ) : (
                        e.text && (
                          <div className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl bg-surface-hover px-4 py-2.5 text-[15px] leading-relaxed text-text-primary">
                            {e.text}
                          </div>
                        )
                      )}
                      {!streaming && !editing && e.msgIndex != null && (
                        <div className="flex gap-0.5 opacity-100 transition-opacity can-hover:opacity-0 can-hover:group-hover:opacity-100 can-hover:group-focus-within:opacity-100">
                          <IconButton label="Editar" onClick={() => setEditing({ msgIndex: e.msgIndex!, text: e.text })}>
                            <Pencil size={13} /> Editar
                          </IconButton>
                          {e.text && <CopyMessage text={e.text} />}
                          {idx === lastUserIndex && lastAssistantIndex < idx && (
                            <IconButton label="Reintentar" onClick={() => regenerateFrom(idx)}>
                              <RefreshCw size={13} /> Reintentar
                            </IconButton>
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div key={idx} className="group">
                      {e.thinking && <Thinking text={e.thinking} />}
                      <Actions actions={e.actions} />
                      {e.documents && e.documents.length > 0 && <DocumentCards documents={e.documents} />}
                      {e.text ? <ChatMarkdown text={e.text} /> : null}
                      {e.sources && e.sources.length > 0 && <Sources sources={e.sources} />}
                      {!streaming && e.text && (
                        <div className="mt-2 flex gap-0.5 opacity-100 transition-opacity can-hover:opacity-0 can-hover:group-hover:opacity-100 can-hover:group-focus-within:opacity-100">
                          <CopyMessage text={e.text} />
                          <DownloadMessage text={e.text} title={currentTitle} onError={setError} />
                          {idx === lastAssistantIndex && lastUserIndex < idx && (
                            <IconButton label="Regenerar respuesta" onClick={() => regenerateFrom(lastUserIndex)}>
                              <RefreshCw size={13} /> Regenerar
                            </IconButton>
                          )}
                        </div>
                      )}
                    </div>
                  )
                )}

                {live && (
                  <div>
                    {live.thinking && <Thinking text={live.thinking} live={!live.text} />}
                    <Actions actions={live.actions} />
                    {live.documents.length > 0 && <DocumentCards documents={live.documents} />}
                    {live.text && <ChatMarkdown text={live.text} />}
                    {live.status && (
                      <p className="mt-1 flex items-center gap-2 text-sm text-text-muted">
                        <LoaderCircle size={14} className="animate-spin" /> {live.status}
                      </p>
                    )}
                  </div>
                )}

                {error && (
                  <p className="flex items-center gap-2 rounded-xl border border-danger/30 bg-danger/5 px-3 py-2 text-sm text-danger">
                    <TriangleAlert size={14} className="shrink-0" /> {error}
                  </p>
                )}
              </div>
            </div>
            <div className="pt-2">{composer}</div>
          </>
        )}
      </section>
    </div>
  );
}
