"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { cn } from "@/lib/utils/cn";

// Primitivas minimas sobre @radix-ui/react-dialog, al estilo shadcn, pero
// usando directamente los tokens de color que ya existen en este proyecto
// (bg-surface, border-border, etc.) en vez de agregar un set paralelo.
export const Dialog = DialogPrimitive.Root;

export function DialogContent({
  className,
  children,
  ...props
}: React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content>) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/60" />
      <DialogPrimitive.Content
        className={cn(
          // Margen a los costados en celular/tablet y scroll propio si el contenido no entra en pantalla.
          "fixed left-1/2 top-6 z-50 max-h-[calc(100dvh-3rem)] sm:top-16 sm:max-h-[calc(100dvh-5.5rem)] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 overflow-y-auto overscroll-contain rounded-xl border border-border bg-surface shadow-xl",
          className
        )}
        {...props}
      >
        {children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

export const DialogTitle = DialogPrimitive.Title;
