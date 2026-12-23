import { useSyncExternalStore } from "react";

let open = false;
let opener: HTMLElement | null = null;
const listeners = new Set<() => void>();

function change(next: boolean) {
  open = next;
  listeners.forEach((listener) => {
    listener();
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function openAssistant(from: HTMLElement | null = null) {
  opener = from;
  change(true);
}

export function closeAssistant() {
  change(false);
}

export function assistantOpener(): HTMLElement | null {
  return opener;
}

export function useAssistantOpen(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => open,
    () => false,
  );
}
