import Link from "next/link";
import { ArrowRight } from "@/components/Icons";

export default function NotFound() {
  return (
    <section className="container-site flex min-h-[60vh] flex-col items-start justify-center py-24">
      <p className="eyebrow">Error 404</p>
      <h1 className="h-display mt-4 max-w-2xl text-[40px] leading-[1.05] sm:text-6xl">Esta página no existe</h1>
      <p className="mt-5 max-w-xl text-lg leading-relaxed text-ink-2">
        Puede que el link esté mal escrito o que la página se haya movido. Desde acá podés volver al inicio o ver nuestros
        trabajos.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link href="/" className="btn-primary">
          Ir al inicio <ArrowRight size={18} />
        </Link>
        <Link href="/trabajo/" className="btn-ghost">
          Ver trabajos
        </Link>
      </div>
    </section>
  );
}
