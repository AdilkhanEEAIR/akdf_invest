import { useCallback, useEffect, useRef, useState } from "react";
import { lastActivity, markActivity, SESSION_IDLE_MS } from "@/entities/session";

export const IDLE_WARNING_MS = 60_000;
const CHECK_MS = 15_000;
const WRITE_MS = 5_000;
const signs = ["pointerdown", "keydown", "wheel", "touchmove"] as const;

export function useIdle(onEnd: () => void) {
  const [asking, setAsking] = useState(false);
  const question = useRef(false);
  const ended = useRef(false);
  const end = useRef(onEnd);

  useEffect(() => {
    end.current = onEnd;
  }, [onEnd]);

  const ask = useCallback((value: boolean) => {
    question.current = value;
    setAsking(value);
  }, []);

  useEffect(() => {
    const check = () => {
      const idle = Date.now() - lastActivity();
      if (idle < SESSION_IDLE_MS) {
        ask(idle >= SESSION_IDLE_MS - IDLE_WARNING_MS);
        return true;
      }
      ask(false);
      if (!ended.current) {
        ended.current = true;
        end.current();
      }
      return false;
    };
    const act = () => {
      if (question.current || Date.now() - lastActivity() < WRITE_MS) {
        return;
      }
      if (Date.now() - lastActivity() >= SESSION_IDLE_MS) {
        check();
        return;
      }
      markActivity();
    };
    check();
    const timer = window.setInterval(check, CHECK_MS);
    document.addEventListener("visibilitychange", check);
    signs.forEach((sign) => {
      window.addEventListener(sign, act, { passive: true, capture: true });
    });
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      signs.forEach((sign) => {
        window.removeEventListener(sign, act, { capture: true });
      });
    };
  }, [ask]);

  const stay = useCallback(() => {
    markActivity();
    ask(false);
  }, [ask]);

  return { asking, stay };
}
