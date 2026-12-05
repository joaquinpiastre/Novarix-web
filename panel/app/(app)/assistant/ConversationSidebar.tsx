"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import { Check, MessageSquarePlus, Pencil, Pin, PinOff, Search, Trash2, X } from "lucide-react";
import { searchConversations, type ConversationListItem } from "./actions";

function groupLabel(iso: string, now: Date): string {
  const d = new Date(iso);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const day = 86_400_000;
  const t = d.getTime();
  if (t >= startOfToday) return "Hoy";
  if (t >= startOfToday - day) return "Ayer";
  if (t >= startOfToday - 7 * day) return "Últimos 7 días";
  if (t >= startOfToday - 30 * day) return "Últimos 30 días";
  return "Anteriores";
}

function groupConversations(list: ConversationListItem[]): { label: string; items: ConversationListItem[] }[] {
  const now = new Date();
  const groups: { label: string; items: ConversationListItem[] }[] = [];
  const push = (label: string, c: ConversationListItem) => {
    let g = groups.find((x) => x.label === label);
    if (!g) {
      g = { label, items: [] };
      groups.push(g);
    }
    g.items.push(c);
  };
  for (const c of list.filter((x) => x.pinned)) push("Fijadas", c);
  for (const c of list.filter((x) => !x.pinned)) push(groupLabel(c.updated_at, now), c);
  return groups;
}

function Row({
  c,
  active,
  onOpen,
  onRename,
  onPin,
  onDelete,
}: {
  c: ConversationListItem;
  active: boolean;
  onOpen: () => void;
  onRename: (title: string) => void;
  onPin: () => void;
  onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(c.title);

  if (editing) {
    return (
      <form
        className="flex items-center gap-1 px-1"
        onSubmit={(e) => {
          e.preventDefault();
          if (title.trim()) onRename(title.trim());
          setEditing(false);
        }}
      >
        <input
          autoFocus
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && setEditing(false)}
          maxLength={80}
          className="min-w-0 flex-1 rounded-lg border border-accent bg-surface px-2 py-1 text-sm text-text-primary focus:outline-none"
        />
        <button type="submit" aria-label="Guardar nombre" className="p-1 text-success touch:p-2">
          <Check size={14} />
        </button>
      </form>
    );
  }

  return (
    <div className={clsx("group flex items-center rounded-lg", active ? "bg-surface-hover" : "hover:bg-surface-hover/60")}>
      <Link
        href={`/assistant?c=${c.id}`}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; // abrir en otra pestaña
          e.preventDefault();
          onOpen();
        }}
        title={c.title}
        className={clsx("min-w-0 flex-1 truncate px-2.5 py-1.5 text-sm", active ? "text-text-primary" : "text-text-muted group-hover:text-text-primary")}
      >
        {c.title}
      </Link>
      <div className={clsx("flex shrink-0 items-center pr-1", active ? "flex" : "flex can-hover:hidden can-hover:group-hover:flex can-hover:group-focus-within:flex")}>
        <button type="button" onClick={onPin} aria-label={c.pinned ? "Desfijar" : "Fijar"} title={c.pinned ? "Desfijar" : "Fijar"} className="p-1 text-text-muted hover:text-text-primary touch:p-2">
          {c.pinned ? <PinOff size={13} /> : <Pin size={13} />}
        </button>
        <button type="button" onClick={() => setEditing(true)} aria-label="Renombrar" title="Renombrar" className="p-1 text-text-muted hover:text-text-primary touch:p-2">
          <Pencil size={13} />
        </button>
        <button type="button" onClick={onDelete} aria-label="Borrar" title="Borrar" className="p-1 text-text-muted hover:text-danger touch:p-2">
          <Trash2 size={13} />
        </button>
      </div>
    </div>
  );
}

export function ConversationSidebar({
  conversations,
  currentId,
  onNew,
  onOpen,
  onRename,
  onPin,
  onDelete,
}: {
  conversations: ConversationListItem[];
  currentId: string | null;
  onNew: () => void;
  onOpen: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onPin: (id: string, pinned: boolean) => void;
  onDelete: (id: string) => void;
}) {
  const [term, setTerm] = useState("");
  const [results, setResults] = useState<ConversationListItem[] | null>(null);

  useEffect(() => {
    const q = term.trim();
    if (!q) {
      setResults(null);
      return;
    }
    // Primero filtra lo que ya esta cargado; despues busca en lo que se hablo.
    const local = conversations.filter((c) => c.title.toLowerCase().includes(q.toLowerCase()));
    setResults(local);
    const t = setTimeout(async () => {
      const remote = await searchConversations(q).catch(() => []);
      setResults((prev) => {
        const merged = [...(prev ?? [])];
        for (const r of remote) if (!merged.some((m) => m.id === r.id)) merged.push(r);
        return merged;
      });
    }, 300);
    return () => clearTimeout(t);
  }, [term, conversations]);

  const groups = useMemo(() => groupConversations(results ?? conversations), [results, conversations]);

  return (
    <div className="flex h-full flex-col gap-3">
      <button
        type="button"
        onClick={onNew}
        className="inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-accent-fg hover:bg-accent-hover"
      >
        <MessageSquarePlus size={16} />
        Nueva conversación
      </button>

      <label className="flex items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 focus-within:border-accent">
        <Search size={14} className="shrink-0 text-text-muted" />
        <input
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          placeholder="Buscar conversaciones"
          className="min-w-0 flex-1 bg-transparent text-sm text-text-primary placeholder:text-text-muted focus:outline-none"
        />
        {term && (
          <button type="button" onClick={() => setTerm("")} aria-label="Limpiar búsqueda" className="text-text-muted hover:text-text-primary">
            <X size={14} />
          </button>
        )}
      </label>

      <nav className="-mx-1 flex-1 overflow-y-auto px-1">
        {groups.length === 0 && (
          <p className="px-2 py-4 text-sm text-text-muted">{term ? "No encontré conversaciones con eso." : "Todavía no tenés conversaciones."}</p>
        )}
        {groups.map((g) => (
          <div key={g.label} className="mb-3">
            <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wide text-text-muted">{g.label}</p>
            <div className="flex flex-col gap-0.5">
              {g.items.map((c) => (
                <Row
                  key={c.id}
                  c={c}
                  active={c.id === currentId}
                  onOpen={() => onOpen(c.id)}
                  onRename={(title) => onRename(c.id, title)}
                  onPin={() => onPin(c.id, !c.pinned)}
                  onDelete={() => onDelete(c.id)}
                />
              ))}
            </div>
          </div>
        ))}
      </nav>
    </div>
  );
}
