"use client";

import { memo, useState, type ReactNode } from "react";
import Link from "next/link";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { Check, Copy } from "lucide-react";

// Markdown de las respuestas de la IA. react-markdown no renderiza HTML crudo
// (nada de dangerouslySetInnerHTML), asi que el texto del modelo no puede
// inyectar scripts. Los links internos del panel navegan sin recargar.

const INTERNAL = "calendar|clients|tasks|tickets|marketing|reminders|finance|systems|payments|assistant|dashboard";
// Rutas sueltas (/clients/123) que la IA escribe sin formato de link.
const BARE_PATH = new RegExp(`(^|\\s)(\\/(?:${INTERNAL})(?:[/?][^\\s)\\]]*)?)`, "g");

export function linkifyPaths(text: string): string {
  return text.replace(BARE_PATH, (_m, pre: string, path: string) => `${pre}[${path}](${path})`);
}

function CopyButton({ text, label = "Copiar" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(text).catch(() => undefined);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-text-muted hover:bg-surface hover:text-text-primary"
    >
      {copied ? <Check size={12} /> : <Copy size={12} />}
      {copied ? "Copiado" : label}
    </button>
  );
}

function textOf(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (node && typeof node === "object" && "props" in node) return textOf((node as { props: { children?: ReactNode } }).props.children);
  return "";
}

const components: Components = {
  a({ href, children }) {
    // Descargas (documentos que armo la IA): link comun, no navegacion de Next.
    if (href && href.startsWith("/api/")) {
      return (
        <a href={href} className="font-medium text-accent underline underline-offset-2">
          {children}
        </a>
      );
    }
    if (href && href.startsWith("/")) {
      return (
        <Link href={href} className="font-medium text-accent underline underline-offset-2">
          {children}
        </Link>
      );
    }
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className="font-medium text-accent underline underline-offset-2">
        {children}
      </a>
    );
  },
  pre({ children }) {
    const child = Array.isArray(children) ? children[0] : children;
    const className = (child as { props?: { className?: string } })?.props?.className ?? "";
    const lang = /language-(\S+)/.exec(className)?.[1] ?? "";
    const code = textOf(children).replace(/\n$/, "");
    return (
      <div className="my-3 overflow-hidden rounded-xl border border-border bg-bg">
        <div className="flex items-center justify-between border-b border-border px-3 py-1">
          <span className="font-mono text-[11px] text-text-muted">{lang || "texto"}</span>
          <CopyButton text={code} />
        </div>
        <pre className="overflow-x-auto p-3 font-mono text-[13px] leading-relaxed text-text-primary">{children}</pre>
      </div>
    );
  },
  code({ className, children }) {
    if (className) return <code className={className}>{children}</code>;
    return <code className="rounded-md bg-surface-hover px-1 py-0.5 font-mono text-[0.85em] text-text-primary">{children}</code>;
  },
  table({ children }) {
    return (
      <div className="my-3 overflow-x-auto rounded-xl border border-border">
        <table className="w-full border-collapse text-sm">{children}</table>
      </div>
    );
  },
  th({ children }) {
    return <th className="border-b border-border bg-surface-hover px-3 py-2 text-left font-semibold text-text-primary">{children}</th>;
  },
  td({ children }) {
    return <td className="border-b border-border px-3 py-2 align-top text-text-primary">{children}</td>;
  },
  h1: ({ children }) => <h2 className="mb-2 mt-5 text-lg font-semibold text-text-primary first:mt-0">{children}</h2>,
  h2: ({ children }) => <h3 className="mb-2 mt-5 text-base font-semibold text-text-primary first:mt-0">{children}</h3>,
  h3: ({ children }) => <h4 className="mb-1.5 mt-4 font-semibold text-text-primary first:mt-0">{children}</h4>,
  h4: ({ children }) => <h5 className="mb-1 mt-3 font-semibold text-text-primary first:mt-0">{children}</h5>,
  p: ({ children }) => <p className="my-2.5 first:mt-0 last:mb-0">{children}</p>,
  ul: ({ children }) => <ul className="my-2.5 list-disc space-y-1 pl-6">{children}</ul>,
  ol: ({ children }) => <ol className="my-2.5 list-decimal space-y-1 pl-6">{children}</ol>,
  li: ({ children }) => <li className="pl-1">{children}</li>,
  blockquote: ({ children }) => <blockquote className="my-3 border-l-2 border-accent/60 pl-3 text-text-muted">{children}</blockquote>,
  hr: () => <hr className="my-5 border-border" />,
  strong: ({ children }) => <strong className="font-semibold text-text-primary">{children}</strong>,
};

export const ChatMarkdown = memo(function ChatMarkdown({ text }: { text: string }) {
  return (
    <div className="break-words text-[15px] leading-relaxed text-text-primary">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {linkifyPaths(text)}
      </ReactMarkdown>
    </div>
  );
});

export { CopyButton };
