"use client";

import { useState } from "react";
import clsx from "clsx";

export interface TabItem {
  id: string;
  label: string;
  content: React.ReactNode;
}

export function Tabs({ items, defaultTab }: { items: TabItem[]; defaultTab?: string }) {
  const [active, setActive] = useState(defaultTab ?? items[0]?.id);
  const activeItem = items.find((i) => i.id === active) ?? items[0];

  return (
    <div className="flex flex-col gap-5">
      {/* En pantallas angostas las pestañas se deslizan de costado; el degradé avisa que hay más. */}
      <div className="-mx-1 flex gap-1 overflow-x-auto overscroll-x-contain border-b border-border px-1 pb-px [mask-image:linear-gradient(to_right,black_calc(100%-1.5rem),transparent)] lg:[mask-image:none]">
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={(e) => {
              setActive(item.id);
              e.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
            }}
            className={clsx(
              "shrink-0 border-b-2 px-3 py-2 text-sm font-medium transition-colors",
              item.id === activeItem?.id
                ? "border-accent text-text-primary"
                : "border-transparent text-text-muted hover:text-text-primary"
            )}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div>{activeItem?.content}</div>
    </div>
  );
}
