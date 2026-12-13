"use client";

import { AnimatePresence, motion } from "motion/react";
import { useTranslations } from "next-intl";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { cn, duration, ease, exitDuration } from "@/shared/lib";

type ToastTone = "success" | "info" | "danger";

interface ToastInput {
  title: string;
  description?: string;
  tone?: ToastTone;
}

interface ToastEntry extends ToastInput {
  id: number;
  tone: ToastTone;
}

interface ToastApi {
  show: (toast: ToastInput) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

export const TOAST_DURATION_MS = 4000;

const toneClasses: Record<ToastTone, string> = {
  success: "bg-success-soft text-fg-success",
  info: "bg-info-soft text-fg-info",
  danger: "bg-danger-soft text-fg-danger",
};

export function ToastProvider({
  children,
  durationMs = TOAST_DURATION_MS,
}: Readonly<{ children: ReactNode; durationMs?: number }>) {
  const t = useTranslations("shared.toast");
  const [toasts, setToasts] = useState<ToastEntry[]>([]);
  const nextId = useRef(1);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: number) => {
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const show = useCallback(
    (toast: ToastInput) => {
      const id = nextId.current;
      nextId.current += 1;
      setToasts((current) => [...current, { ...toast, id, tone: toast.tone ?? "success" }]);
      timers.current.set(
        id,
        setTimeout(() => {
          dismiss(id);
        }, durationMs),
      );
    },
    [dismiss, durationMs],
  );

  useEffect(() => {
    const active = timers.current;
    return () => {
      for (const timer of active.values()) {
        clearTimeout(timer);
      }
    };
  }, []);

  const api = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <section
        aria-label={t("region")}
        aria-live="polite"
        className="pointer-events-none fixed right-4 bottom-24 z-[1250] flex w-[min(24rem,calc(100%-2rem))] flex-col gap-2"
      >
        <AnimatePresence initial={false}>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              data-slot="toast"
              data-tone={toast.tone}
              className="pointer-events-auto flex items-start gap-3 rounded-xl border-2 border-line-card bg-surface p-4 shadow-lg"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, x: 16, transition: { duration: exitDuration(duration.medium) } }}
              transition={{ duration: duration.medium, ease: ease.out }}
            >
              <span
                aria-hidden="true"
                className={cn("mt-1 size-2.5 shrink-0 rounded-full", toneClasses[toast.tone])}
              />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <p className="text-sm font-semibold text-fg">{toast.title}</p>
                {toast.description ? (
                  <p className="text-sm text-fg-muted">{toast.description}</p>
                ) : null}
              </div>
              <button
                type="button"
                aria-label={t("close")}
                className="-m-1 rounded-md p-1 text-fg-muted transition-colors duration-(--duration-fast) hover:bg-brand-subtle hover:text-fg focus-visible:outline-2 focus-visible:outline-line-brand"
                onClick={() => {
                  dismiss(toast.id);
                }}
              >
                <span aria-hidden="true">×</span>
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </section>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) {
    throw new Error("useToast must be used inside ToastProvider");
  }
  return api;
}
