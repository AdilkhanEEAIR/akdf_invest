"use client";

import { useSyncExternalStore } from "react";
import { applyTheme, readThemeCookie, type ThemeChoice } from "@/shared/lib";

const EVENT = "akdf-theme-change";

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
  };
}

function snapshot(): ThemeChoice {
  return readThemeCookie(document.cookie);
}

function serverSnapshot(): ThemeChoice {
  return "system";
}

export function useThemeChoice(): [ThemeChoice, (choice: ThemeChoice) => void] {
  const choice = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const change = (next: ThemeChoice) => {
    applyTheme(next);
    window.dispatchEvent(new Event(EVENT));
  };
  return [choice, change];
}
