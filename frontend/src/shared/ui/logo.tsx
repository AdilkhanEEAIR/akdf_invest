import { cn } from "@/shared/lib";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      width={40}
      height={40}
      fill="none"
      aria-hidden="true"
      className={cn("size-10 shrink-0", className)}
    >
      <rect width={40} height={40} rx={10} fill="#7A1F2B" />
      <path
        d="M7 22C7 13 14 7 22 8C30 9 34 16 33 23C32 30 26 34 19 33C12 32 7 28 7 22Z"
        stroke="#FFFFFF"
        strokeWidth={1.6}
      />
      <path
        d="M12.5 21.5C12.5 16 16.5 12.5 21.5 13C26.5 13.5 28.5 17.5 28 21.5C27.5 25.5 24.5 28.5 20 28C15.5 27.5 12.5 25 12.5 21.5Z"
        stroke="#FFFFFF"
        strokeOpacity={0.75}
        strokeWidth={1.4}
      />
      <path
        d="M17 21C17 18.2 19 16.6 21.4 17C23.8 17.4 24.6 19.4 24.2 21.4C23.8 23.4 22.2 24.6 20.2 24.2C18.2 23.8 17 22.6 17 21Z"
        stroke="#FFFFFF"
        strokeOpacity={0.5}
        strokeWidth={1.2}
      />
      <circle cx={20.8} cy={20.6} r={1.8} fill="#E3B04B" />
    </svg>
  );
}

interface LogoProps {
  name: string;
  caption?: string;
  tone?: "default" | "inverse";
  className?: string;
}

export function Logo({ name, caption, tone = "default", className }: LogoProps) {
  return (
    <span className={cn("inline-flex items-center gap-3", className)}>
      <LogoMark />
      <span className="flex flex-col leading-tight">
        <span
          className={cn(
            "text-lg font-semibold",
            tone === "inverse" ? "text-fg-on-inverse" : "text-fg",
          )}
        >
          {name}
        </span>
        {caption ? (
          <span
            className={cn(
              "text-xs font-medium",
              tone === "inverse" ? "text-fg-on-inverse-muted" : "text-fg-muted",
            )}
          >
            {caption}
          </span>
        ) : null}
      </span>
    </span>
  );
}
