import { useReducedMotionConfig } from "motion/react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

function subscribe() {
  return () => undefined;
}

function observable() {
  return typeof IntersectionObserver !== "undefined";
}

function serverObservable() {
  return true;
}

export const INTRO_EASE = [0.23, 1, 0.32, 1] as const;

export function useIntro<T extends Element>() {
  const ref = useRef<T>(null);
  const still = useReducedMotionConfig() === true;
  const canObserve = useSyncExternalStore(subscribe, observable, serverObservable);
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element || !canObserve) {
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setSeen(true);
          observer.disconnect();
        }
      },
      { threshold: 0.3 },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [canObserve]);

  return { ref, play: seen || still || !canObserve, still };
}
