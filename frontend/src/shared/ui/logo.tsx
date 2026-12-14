import Image from "next/image";
import type { CSSProperties } from "react";
import { cn } from "@/shared/lib";

export const FUND_LOGO_SRC = "/brand/fund-logo.png";
const LOGO_WIDTH = 390;
const LOGO_HEIGHT = 128;

const monoStyle: CSSProperties = {
  maskImage: `url(${FUND_LOGO_SRC})`,
  WebkitMaskImage: `url(${FUND_LOGO_SRC})`,
  maskSize: "contain",
  WebkitMaskSize: "contain",
  maskRepeat: "no-repeat",
  WebkitMaskRepeat: "no-repeat",
  maskPosition: "left center",
  WebkitMaskPosition: "left center",
};

interface LogoProps {
  tone?: "default" | "inverse";
  label?: string;
  className?: string;
}

export function Logo({ tone = "default", label, className }: LogoProps) {
  return (
    <span
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-logo={tone}
      className={cn(
        "relative inline-block aspect-[390/128] h-11 shrink-0",
        tone === "inverse" ? "text-fg-on-inverse" : "text-fg",
        className,
      )}
    >
      {tone === "default" ? (
        <Image
          src={FUND_LOGO_SRC}
          alt=""
          width={LOGO_WIDTH}
          height={LOGO_HEIGHT}
          preload
          data-logo-color=""
          className="h-full w-auto"
        />
      ) : null}
      <span
        data-logo-mono={tone === "default" ? "adaptive" : "always"}
        className="absolute inset-0 bg-current"
        style={monoStyle}
      />
    </span>
  );
}
