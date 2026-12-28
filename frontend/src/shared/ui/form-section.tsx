import { useId, type ReactNode } from "react";
import { cn } from "@/shared/lib";
import { surfaceClass } from "./surface";

interface FormSectionProps {
  title: ReactNode;
  description?: ReactNode;
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}

export function FormSection({ title, description, aside, className, children }: FormSectionProps) {
  const id = useId();

  return (
    <div role="group" aria-labelledby={id} className={cn(surfaceClass, "min-w-0")}>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-t-xl border-b border-line bg-page px-5 py-4 @min-[40rem]:px-6">
        <div className="flex min-w-0 flex-col gap-1">
          <h3 id={id} className="font-serif text-xl leading-7 font-semibold text-fg">
            {title}
          </h3>
          {description ? <p className="text-sm text-fg-muted">{description}</p> : null}
        </div>
        {aside}
      </div>
      <div className={cn("flex min-w-0 flex-col gap-5 p-5 @min-[40rem]:p-6", className)}>
        {children}
      </div>
    </div>
  );
}
