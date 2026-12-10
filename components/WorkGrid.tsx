"use client";

import { useState } from "react";
import { CATEGORY_LABELS, PROJECTS, type Category } from "@/lib/projects";
import { ProjectCard } from "./Blocks";

const FILTERS: (Category | "todos")[] = ["todos", "software", "app", "web", "ecommerce", "marketing", "ia"];

export function WorkGrid() {
  const [filter, setFilter] = useState<Category | "todos">("todos");
  const list = filter === "todos" ? PROJECTS : PROJECTS.filter((p) => p.categories.includes(filter));
  return (
    <>
      <div role="group" aria-label="Filtrar trabajos" className="flex flex-wrap gap-2">
        {FILTERS.map((f) => {
          const count = f === "todos" ? PROJECTS.length : PROJECTS.filter((p) => p.categories.includes(f)).length;
          return (
            <button
              key={f}
              type="button"
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
              className={`rounded-full border px-4 py-2 text-sm font-medium transition-colors ${
                filter === f ? "border-ink bg-ink text-white" : "border-line bg-white text-ink-2 hover:border-ink/40"
              }`}
            >
              {f === "todos" ? "Todos" : CATEGORY_LABELS[f]} <span className="opacity-60">{count}</span>
            </button>
          );
        })}
      </div>
      <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {list.map((p) => (
          <ProjectCard key={p.id} project={p} />
        ))}
      </div>
    </>
  );
}
