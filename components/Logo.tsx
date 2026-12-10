import Link from "next/link";

/** Simbolo de Novarix + nombre. */
export function Logo({ tone = "dark", className = "" }: { tone?: "dark" | "light"; className?: string }) {
  return (
    <Link href="/" aria-label="Novarix, inicio" className={`inline-flex items-center gap-2.5 ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/logo-mark.png" alt="" width={34} height={30} className="h-[30px] w-auto" draggable={false} />
      <span className={`font-display text-[22px] font-semibold tracking-[-0.03em] ${tone === "light" ? "text-white" : "text-ink"}`}>
        Novarix
      </span>
    </Link>
  );
}
