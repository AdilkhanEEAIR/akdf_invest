"use client";

import { Check, ChevronDown } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Popover } from "radix-ui";
import {
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { cn } from "@/shared/lib";
import { useFieldProblem } from "./field-check";
import { fieldBase } from "./field-styles";
import { menuMotion } from "./menu";

interface SelectItem {
  value: string;
  label: string;
  disabled: boolean;
}

const OPEN_KEYS = new Set([" ", "Enter", "F4"]);

function readItems(element: HTMLSelectElement): SelectItem[] {
  return Array.from(element.options, (option) => ({
    value: option.value,
    label: option.label,
    disabled: option.disabled,
  }));
}

function NativeSelect({
  className,
  ref,
  onPointerDown,
  onKeyDown,
  ...props
}: ComponentProps<"select">) {
  const problem = useFieldProblem(props);
  const select = useRef<HTMLSelectElement | null>(null);
  const anchor = useRef<HTMLSpanElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<SelectItem[]>([]);
  const [current, setCurrent] = useState("");

  useEffect(() => {
    if (open) {
      list.current?.querySelector("[data-current]")?.scrollIntoView({ block: "nearest" });
    }
  }, [open, current]);

  const attach = (element: HTMLSelectElement | null) => {
    select.current = element;
    if (typeof ref === "function") {
      return ref(element);
    }
    if (ref) {
      ref.current = element;
    }
    return undefined;
  };

  const show = (element: HTMLSelectElement) => {
    setItems(readItems(element));
    setCurrent(element.value);
    setOpen(true);
  };

  const commit = (value: string) => {
    const element = select.current;
    setCurrent(value);
    if (!element || element.value === value) {
      return;
    }
    element.value = value;
    element.dispatchEvent(new Event("change", { bubbles: true }));
  };

  const choose = (value: string) => {
    commit(value);
    setOpen(false);
    select.current?.focus();
  };

  const step = (direction: 1 | -1, edge = false) => {
    const enabled = items.filter((item) => !item.disabled);
    if (enabled.length === 0) {
      return;
    }
    const position = enabled.findIndex((item) => item.value === current);
    const next = edge
      ? direction === 1
        ? enabled.length - 1
        : 0
      : Math.min(Math.max(position + direction, 0), enabled.length - 1);
    const target = enabled[next];
    if (target) {
      commit(target.value);
    }
  };

  const handlePointerDown = (event: PointerEvent<HTMLSelectElement>) => {
    onPointerDown?.(event);
    const element = event.currentTarget;
    if (
      event.defaultPrevented ||
      event.pointerType !== "mouse" ||
      event.button !== 0 ||
      element.disabled
    ) {
      return;
    }
    event.preventDefault();
    element.focus();
    if (open) {
      setOpen(false);
    } else {
      show(element);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLSelectElement>) => {
    onKeyDown?.(event);
    const element = event.currentTarget;
    if (event.defaultPrevented || element.disabled) {
      return;
    }
    if (!open) {
      if (OPEN_KEYS.has(event.key) || (event.altKey && event.key === "ArrowDown")) {
        event.preventDefault();
        show(element);
      }
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      step(event.key === "ArrowDown" ? 1 : -1);
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      step(event.key === "End" ? 1 : -1, true);
    } else if (event.key === "Enter" || event.key === " " || event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
    } else if (event.key === "Tab") {
      setOpen(false);
    }
  };

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Anchor asChild>
        <span
          ref={anchor}
          data-slot="native-select-wrapper"
          data-open={open ? "" : undefined}
          className={cn("group relative block w-full", className)}
        >
          <select
            {...props}
            {...problem}
            ref={attach}
            data-slot="native-select"
            onPointerDown={handlePointerDown}
            onKeyDown={handleKeyDown}
            className={cn(
              fieldBase,
              "ui-select peer h-11 cursor-pointer py-2 pr-10 pl-3.5 group-data-[open]:border-line-brand group-data-[open]:ring-[3px] group-data-[open]:ring-brand-soft",
            )}
          />
          <ChevronDown
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-fg-muted transition-[rotate,color] duration-(--duration-base) ease-(--ease-out) group-data-[open]:rotate-180 group-data-[open]:text-fg-brand peer-disabled:opacity-50"
          />
        </span>
      </Popover.Anchor>
      <AnimatePresence>
        {open ? (
          <Popover.Portal forceMount>
            <Popover.Content
              forceMount
              asChild
              align="start"
              sideOffset={6}
              collisionPadding={12}
              onOpenAutoFocus={(event) => {
                event.preventDefault();
              }}
              onCloseAutoFocus={(event) => {
                event.preventDefault();
              }}
              onPointerDownOutside={(event) => {
                const target = event.target;
                if (target instanceof Node && anchor.current?.contains(target)) {
                  event.preventDefault();
                }
              }}
            >
              <motion.div
                ref={list}
                aria-hidden="true"
                data-slot="native-select-list"
                className="z-[1300] max-h-72 w-(--radix-popover-trigger-width) min-w-40 origin-(--radix-popover-content-transform-origin) overflow-y-auto overscroll-contain rounded-xl border-2 border-line-card bg-surface p-1.5 shadow-lg outline-none"
                {...menuMotion}
              >
                {items.map((item) => {
                  const selected = item.value === current;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      tabIndex={-1}
                      disabled={item.disabled}
                      data-current={selected ? "" : undefined}
                      onPointerDown={(event) => {
                        event.preventDefault();
                      }}
                      onClick={() => {
                        choose(item.value);
                      }}
                      className={cn(
                        "flex min-h-10 w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-left text-sm text-fg transition-colors duration-(--duration-fast) hover:bg-brand-subtle disabled:cursor-not-allowed disabled:opacity-50",
                        selected && "bg-brand-subtle font-semibold text-fg-brand",
                        item.value === "" && !selected && "text-fg-muted",
                      )}
                    >
                      <span className="min-w-0 flex-1 truncate">{item.label}</span>
                      {selected ? <Check aria-hidden="true" className="size-4 shrink-0" /> : null}
                    </button>
                  );
                })}
              </motion.div>
            </Popover.Content>
          </Popover.Portal>
        ) : null}
      </AnimatePresence>
    </Popover.Root>
  );
}

export { NativeSelect };
