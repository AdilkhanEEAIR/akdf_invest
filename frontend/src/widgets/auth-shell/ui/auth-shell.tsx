import { useTranslations } from "next-intl";
import type { CSSProperties, ReactNode } from "react";
import { ParticleBridge } from "@/shared/ui";
import { AuthGreeting } from "./auth-greeting";

function rise(step: number): CSSProperties {
  return { animationDelay: `${String(step * 150)}ms` };
}

export function AuthShell({ aside, children }: { aside?: ReactNode; children: ReactNode }) {
  const t = useTranslations("widgets.auth-shell");

  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-6 @min-[40rem]:px-6 @min-[64rem]:py-10">
      <div className="grid min-h-[calc(100vh-9rem)] overflow-clip rounded-3xl border border-line bg-surface shadow-(--elevation-lg) @min-[64rem]:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
        <section className="hidden overflow-clip bg-inverse text-fg-on-inverse @min-[64rem]:block">
          <div className="sticky top-16 flex min-h-[calc(100vh-9rem)] flex-col gap-7 p-12">
            <p style={rise(0)} className="auth-rise text-sm font-semibold text-fg-highlight">
              {t("eyebrow")}
            </p>
            <div style={rise(1)} className="auth-rise">
              <AuthGreeting />
            </div>
            <p style={rise(2)} className="auth-rise max-w-sm text-fg-on-inverse-muted">
              {t("roles")}
            </p>
            {aside ? (
              <div style={rise(3)} className="auth-rise">
                {aside}
              </div>
            ) : null}
            <div style={rise(4)} className="auth-rise mt-auto w-full max-w-[26rem]">
              <ParticleBridge labels={[t("bridge.azerbaijan"), t("bridge.kyrgyzstan")]} />
            </div>
          </div>
        </section>
        <div className="flex items-center justify-center px-6 py-10 @min-[40rem]:px-12 @min-[40rem]:py-14 @min-[80rem]:px-20">
          <div className="flex w-full max-w-md flex-col gap-8">{children}</div>
        </div>
      </div>
    </main>
  );
}
