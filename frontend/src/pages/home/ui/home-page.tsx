import Link from "next/link";
import { Button, Card, CardDescription, CardHeader, CardTitle } from "@/shared/ui";

const steps = [
  {
    title: "Заявка по шагам",
    description: "Компания заполняет форму и загружает бизнес-план. Черновик сохраняется сам.",
  },
  {
    title: "Проверка по правилам фонда",
    description: "Каждое условие фонда проверяется кодом и объясняется: факт, порог, итог.",
  },
  {
    title: "Анализ документов",
    description: "ИИ извлекает цифры из бизнес-плана и подсвечивает расхождения с формой.",
  },
  {
    title: "Решение за человеком",
    description: "Аналитик готовит заключение, член правления принимает решение с обоснованием.",
  },
];

export function HomePage() {
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-12">
      <section className="flex flex-col items-start gap-4">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">AKDF Invest</h1>
        <p className="max-w-2xl text-lg text-muted-foreground">
          Платформа для фонда развития: компания подаёт заявку, система проверяет её по правилам
          фонда и готовит для аналитика картину проекта. Решение всегда принимает человек.
        </p>
        <Button asChild>
          <Link href="#how-it-works">Как это работает</Link>
        </Button>
      </section>

      <section id="how-it-works" className="mt-12 flex flex-col gap-4">
        <h2 className="text-xl font-semibold tracking-tight">Как это работает</h2>
        <ol className="grid gap-4 sm:grid-cols-2">
          {steps.map((step) => (
            <li key={step.title}>
              <Card className="h-full">
                <CardHeader>
                  <CardTitle>{step.title}</CardTitle>
                  <CardDescription>{step.description}</CardDescription>
                </CardHeader>
              </Card>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-12 rounded-lg border bg-secondary p-4 text-secondary-foreground">
        <p>Прототип, не официальный сервис фонда.</p>
      </section>
    </main>
  );
}
