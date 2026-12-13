"use client";

import { useSyncExternalStore } from "react";
import { applyA11y, readA11yCookie, type A11ySettings } from "@/shared/lib";

const EVENT = "akdf-a11y-change";

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
  };
}

let cachedCookie = "";
let cachedValue: A11ySettings | null = null;

function snapshot(): A11ySettings | null {
  if (document.cookie !== cachedCookie) {
    cachedCookie = document.cookie;
    cachedValue = readA11yCookie(cachedCookie);
  }
  return cachedValue;
}

export function useA11ySettings(
  serverValue: A11ySettings | null = null,
): [A11ySettings | null, (settings: A11ySettings | null) => void] {
  const settings = useSyncExternalStore(subscribe, snapshot, () => serverValue);
  const change = (next: A11ySettings | null) => {
    applyA11y(next);
    window.dispatchEvent(new Event(EVENT));
  };
  return [settings, change];
}
