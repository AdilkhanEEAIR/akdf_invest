"use client";

import { Send } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState, useSyncExternalStore } from "react";
import { useCurrentSession } from "@/entities/session";
import { useQuestionByCode, type AskedQuestion } from "@/entities/support-question";
import { QuestionAskForm } from "@/features/question-ask";
import { isApiError } from "@/shared/api";
import { Link } from "@/shared/i18n";
import { cn } from "@/shared/lib";
import {
  Button,
  buttonVariants,
  LoadingState,
  Outcome,
  pathStates,
  PathSteps,
  surfaceClass,
  useToast,
} from "@/shared/ui";
import { AskedQuestionView } from "./asked-question";
import { FindAnswer } from "./find-answer";

const steps = ["send", "reply", "read"] as const;

const reached: Record<AskedQuestion["status"], number> = { new: 1, closed: 1, answered: 3 };

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => {
    window.removeEventListener("hashchange", onChange);
  };
}

function useLinkCode(): string | null {
  return useSyncExternalStore(
    subscribe,
    () => window.location.hash.slice(1),
    () => null,
  );
}

export function QuestionAnswerPage() {
  const t = useTranslations("pages.question-answer");
  const tToast = useTranslations("shared.toast");
  const toast = useToast();
  const title = useRef<HTMLHeadingElement>(null);
  const code = useLinkCode();
  const [toCabinet, setToCabinet] = useState(false);
  const session = useCurrentSession();
  const question = useQuestionByCode(code ?? "");
  const applicant = session.data?.user.role === "applicant";
  const asking = code === "" && !toCabinet;
  const status = code ? question.data?.status : toCabinet ? "new" : undefined;
  const lost = question.isError && isApiError(question.error) && question.error.status === 404;
  const own = Boolean(code) && !lost;
  const states = pathStates(steps.length, status ? reached[status] : null);

  const move = (next: string) => {
    window.location.hash = next;
    title.current?.focus();
  };
  const startOver = () => {
    setToCabinet(false);
    move("");
  };

  const hint = (step: (typeof steps)[number]) => {
    if (step === "reply" && status === "closed") {
      return t("path.reply.closed");
    }
    if (step === "read" && applicant && !code) {
      return t("path.read.applicant");
    }
    return t(`path.${step}.hint`);
  };

  let content = <LoadingState rows={3} />;
  if (code) {
    content = <AskedQuestionView code={code} question={question} onNew={startOver} />;
  } else if (toCabinet) {
    content = (
      <Outcome joined level={2} title={t("sent.title")} text={t("sent.text")}>
        <Link href="/applicant/questions" className={buttonVariants({ size: "lg" })}>
          {t("sent.mine")}
        </Link>
        <Button type="button" size="lg" variant="outline" onClick={startOver}>
          {t("askMore")}
        </Button>
      </Outcome>
    );
  } else if (asking) {
    content = (
      <QuestionAskForm
        onSent={(sent) => {
          toast.show({ title: tToast("questionSent"), tone: "success", icon: Send });
          setToCabinet(sent === null);
          move(sent ?? "");
        }}
      />
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-8 @min-[40rem]:px-6 @min-[60rem]:py-12">
      <section
        className={cn(
          surfaceClass,
          "grid overflow-hidden @min-[60rem]:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] @min-[60rem]:grid-rows-[auto_1fr]",
        )}
      >
        <header className="flex flex-col gap-3 bg-inverse p-6 text-fg-on-inverse @min-[40rem]:p-10">
          <h1
            ref={title}
            tabIndex={-1}
            className="scroll-mt-28 font-serif text-4xl font-semibold tracking-tight text-balance outline-none"
          >
            {t(own ? "title" : "askTitle")}
          </h1>
          <p className="text-fg-on-inverse-muted">{t(own ? "lead" : "askLead")}</p>
        </header>
        <div className="flex min-w-0 flex-col p-6 @min-[40rem]:p-10 @min-[60rem]:row-span-2">
          {content}
        </div>
        <div className="bg-inverse p-6 text-fg-on-inverse @min-[40rem]:p-10 @min-[60rem]:pt-4">
          <PathSteps
            label={t("path.label")}
            steps={steps.map((step, index) => ({
              key: step,
              state: states[index] ?? "plan",
              title: t(`path.${step}.title`),
              hint: hint(step),
            }))}
          />
        </div>
      </section>
      {asking ? <FindAnswer onFound={move} /> : null}
    </main>
  );
}
