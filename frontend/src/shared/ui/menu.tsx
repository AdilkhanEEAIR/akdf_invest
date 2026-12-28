"use client";

import { AnimatePresence, motion } from "motion/react";
import { DropdownMenu } from "radix-ui";
import { useState, type ReactNode } from "react";
import { cn, duration, ease, exitDuration } from "@/shared/lib";

export const menuContentClass =
  "z-[1300] min-w-48 origin-(--radix-dropdown-menu-content-transform-origin) rounded-xl border-2 border-line-card bg-surface p-1.5 shadow-lg outline-none";
export const menuItemClass =
  "flex min-h-10 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-sm text-fg outline-none select-none data-[highlighted]:bg-brand-subtle [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-fg-muted";
export const menuItemSelectedClass =
  "bg-brand-subtle font-medium text-fg-brand [&_svg]:text-fg-brand";
export const menuMotion = {
  initial: { opacity: 0, scale: 0.96 },
  animate: { opacity: 1, scale: 1 },
  exit: { opacity: 0, scale: 0.98, transition: { duration: exitDuration(duration.base) } },
  transition: { duration: duration.base, ease: ease.out },
};

export interface MenuItem {
  id: string;
  label: string;
  icon?: ReactNode;
  selected?: boolean;
  tone?: "danger";
  onSelect: () => void;
}

interface MenuProps {
  trigger: ReactNode;
  items: readonly MenuItem[];
  align?: "start" | "center" | "end";
}

export function Menu({ trigger, items, align = "end" }: MenuProps) {
  const [open, setOpen] = useState(false);

  return (
    <DropdownMenu.Root modal={false} open={open} onOpenChange={setOpen}>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <AnimatePresence>
        {open ? (
          <DropdownMenu.Portal forceMount>
            <DropdownMenu.Content forceMount asChild align={align} sideOffset={6}>
              <motion.div data-slot="menu" className={menuContentClass} {...menuMotion}>
                {items.map((item) => {
                  const className = cn(
                    menuItemClass,
                    item.selected === true && menuItemSelectedClass,
                    item.tone === "danger" &&
                      "text-fg-danger data-[highlighted]:bg-danger-soft [&_svg]:text-fg-danger",
                  );
                  const content = (
                    <>
                      {item.icon}
                      <span className="flex-1">{item.label}</span>
                    </>
                  );
                  return item.selected === undefined ? (
                    <DropdownMenu.Item key={item.id} className={className} onSelect={item.onSelect}>
                      {content}
                    </DropdownMenu.Item>
                  ) : (
                    <DropdownMenu.CheckboxItem
                      key={item.id}
                      checked={item.selected}
                      data-selected={item.selected || undefined}
                      className={className}
                      onSelect={item.onSelect}
                    >
                      {content}
                    </DropdownMenu.CheckboxItem>
                  );
                })}
              </motion.div>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        ) : null}
      </AnimatePresence>
    </DropdownMenu.Root>
  );
}
