"use client";

import { Check, Info, TriangleAlert, X, type LucideIcon } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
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
import { cn, dateTimeFormat, duration, ease, exitDuration } from "@/shared/lib";

type ToastTone = "success" | "info" | "danger";

interface ToastInput {
  title: string;
  description?: string;
  tone?: ToastTone;
  icon?: LucideIcon;
}

interface ToastEntry extends ToastInput {
  id: number;
  tone: ToastTone;
  shownAt: Date;
}

interface ToastApi {
  show: (toast: ToastInput) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

export const TOAST_DURATION_MS = 4000;

const tones: Record<ToastTone, { icon: LucideIcon; bar: string; badge: string }> = {
  success: {
    icon: Check,
    bar: "bg-fg-on-inverse-success",
    badge: "bg-fg-on-inverse-success text-inverse",
  },
  info: { icon: Info, bar: "bg-highlight", badge: "bg-highlight text-fg-on-highlight" },
  danger: {
    icon: TriangleAlert,
    bar: "bg-fg-on-inverse-danger",
    badge: "bg-fg-on-inverse-danger text-inverse",
  },
};

function ToastItem({
  toast,
  durationMs,
  onDismiss,
}: {
  toast: ToastEntry;
  durationMs: number;
  onDismiss: (id: number) => void;
}) {
  const t = useTranslations("shared.toast");
  const locale = useLocale();
  const time = dateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" }).format(toast.shownAt);
  const remaining = useRef(durationMs);
  const startedAt = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tone = tones[toast.tone];
  const Icon = toast.icon ?? tone.icon;

  const pause = useCallback(() => {
    if (timer.current === null) {
      return;
    }
    clearTimeout(timer.current);
    timer.current = null;
    remaining.current = Math.max(0, remaining.current - (Date.now() - startedAt.current));
  }, []);

  const resume = useCallback(() => {
    if (timer.current !== null) {
      return;
    }
    startedAt.current = Date.now();
    timer.current = setTimeout(() => {
      onDismiss(toast.id);
    }, remaining.current);
  }, [onDismiss, toast.id]);

  useEffect(() => {
    resume();
    return pause;
  }, [pause, resume]);

  return (
    <motion.div
      data-slot="toast"
      data-tone={toast.tone}
      role={toast.tone === "danger" ? "alert" : "status"}
      className="toast pointer-events-auto grid grid-cols-[auto_minmax(0,1fr)_auto] gap-x-3.5 rounded-[14px] border border-line-card bg-inverse pt-3.5 pr-2.5 pb-3 pl-3.5 text-fg-on-inverse shadow-lg ring-1 ring-fg-on-inverse/10"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: 16, transition: { duration: exitDuration(duration.medium) } }}
      transition={{ duration: duration.medium, ease: ease.out }}
      onPointerEnter={pause}
      onPointerLeave={resume}
      onFocus={pause}
      onBlur={resume}
    >
      <span
        aria-hidden="true"
        className={cn("row-span-2 grid size-11 place-items-center rounded-xl", tone.badge)}
      >
        <Icon strokeWidth={2.25} style={{ strokeWidth: 2.25 }} className="size-[1.375rem]" />
      </span>
      <div className="flex min-w-0 items-baseline justify-between gap-3 pt-0.5">
        <p className="min-w-0 font-serif text-[1.0625rem] leading-snug font-semibold">
          {toast.title}
        </p>
        <time
          dateTime={toast.shownAt.toISOString()}
          className="shrink-0 text-xs text-fg-on-inverse-muted/80"
        >
          {time}
        </time>
      </div>
      <button
        type="button"
        aria-label={t("close")}
        className="-mt-1 row-span-2 grid size-8 place-items-center rounded-md text-fg-on-inverse-muted transition-colors duration-(--duration-fast) hover:bg-fg-on-inverse/10 hover:text-fg-on-inverse focus-visible:outline-2 focus-visible:outline-fg-highlight"
        onClick={() => {
          onDismiss(toast.id);
        }}
      >
        <X aria-hidden="true" className="size-4" />
      </button>
      <p className="col-start-2 mt-0.5 min-h-0 text-sm leading-snug text-fg-on-inverse-muted empty:hidden">
        {toast.description}
      </p>
      <span
        aria-hidden="true"
        className="toast-track col-span-3 mt-3 block h-2 overflow-hidden rounded-full border border-fg-on-inverse/40 bg-fg-on-inverse/12"
      >
        <span
          style={{ animationDuration: `${String(durationMs)}ms` }}
          className={cn("toast-countdown block h-full rounded-full", tone.bar)}
        />
      </span>
    </motion.div>
  );
}

export function ToastProvider({
  children,
  durationMs = TOAST_DURATION_MS,
}: Readonly<{ children: ReactNode; durationMs?: number }>) {
  const t = useTranslations("shared.toast");
  const [toasts, setToasts] = useState<ToastEntry[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const show = useCallback((toast: ToastInput) => {
    const id = nextId.current;
    nextId.current += 1;
    setToasts((current) => [
      ...current,
      { ...toast, id, tone: toast.tone ?? "success", shownAt: new Date() },
    ]);
  }, []);

  const api = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <section
        aria-label={t("region")}
        aria-live="polite"
        className="pointer-events-none fixed right-4 bottom-24 z-[1250] flex w-[min(26rem,calc(100%-2rem))] flex-col gap-2"
      >
        <AnimatePresence initial={false}>
          {toasts.map((toast) => (
            <ToastItem key={toast.id} toast={toast} durationMs={durationMs} onDismiss={dismiss} />
          ))}
        </AnimatePresence>
      </section>
    </ToastContext.Provider>
  );
}

const silentToast: ToastApi = {
  show: () => undefined,
};

export function useToast(): ToastApi {
  return useContext(ToastContext) ?? silentToast;
}
