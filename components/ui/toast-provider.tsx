"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

type Toast = {
  id: number;
  title: string;
  body?: string;
};

export function ToastProvider() {
  const [toasts, setToasts] = useState<Toast[]>([]);

  useEffect(() => {
    function handleToast(event: Event) {
      const detail = (event as CustomEvent<Omit<Toast, "id">>).detail;
      const id = Date.now();
      setToasts((current) => [...current, { id, ...detail }]);
      window.setTimeout(() => {
        setToasts((current) => current.filter((toast) => toast.id !== id));
      }, 3200);
    }

    window.addEventListener("vault-toast", handleToast);

    return () => window.removeEventListener("vault-toast", handleToast);
  }, []);

  return (
    <div className="pointer-events-none fixed left-3 right-3 top-3 z-50 flex flex-col gap-2 md:left-auto md:right-4 md:w-80">
      <AnimatePresence>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: -16, x: 16 }}
            animate={{ opacity: 1, y: 0, x: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ type: "spring", stiffness: 420, damping: 34 }}
            className="rounded-lg border border-border bg-card p-4 shadow-2xl"
          >
            <p className="font-semibold text-white">{toast.title}</p>
            {toast.body ? <p className="mt-1 text-sm text-muted-foreground">{toast.body}</p> : null}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

export function showToast(title: string, body?: string) {
  window.dispatchEvent(
    new CustomEvent("vault-toast", {
      detail: { title, body },
    }),
  );
}
