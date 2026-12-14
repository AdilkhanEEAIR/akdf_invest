import type * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/shared/lib";
import { Slot } from "radix-ui";

const buttonVariants = cva(
  "relative inline-flex shrink-0 items-center justify-center gap-2 rounded-lg text-sm font-medium whitespace-nowrap transition-[background-color,border-color,color,box-shadow,scale] duration-(--duration-fast) ease-out outline-none select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-fg-danger motion-reduce:active:scale-100 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-brand text-fg-on-brand shadow-xs hover:bg-brand-hover hover:shadow-sm active:bg-brand-pressed",
        destructive:
          "bg-danger-strong text-fg-on-brand shadow-xs hover:bg-danger-strong/90 hover:shadow-sm",
        outline:
          "border-[1.5px] border-line-brand bg-surface text-fg-brand hover:bg-brand-subtle hover:shadow-sm active:bg-brand-soft",
        secondary: "bg-sunken text-fg hover:bg-brand-subtle active:bg-brand-soft",
        ghost: "hover:bg-brand-subtle hover:text-fg-brand active:bg-brand-soft",
        link: "text-fg-brand underline decoration-transparent underline-offset-4 transition-[text-decoration-color,color] duration-150 hover:decoration-current active:scale-100",
        onDark: "bg-surface text-fg-brand shadow-xs hover:bg-brand-subtle hover:shadow-md",
        onDarkOutline:
          "border-[1.5px] border-fg-on-inverse/40 text-fg-on-inverse hover:border-fg-on-inverse/70 hover:bg-fg-on-inverse/10 active:bg-fg-on-inverse/15",
      },
      size: {
        default: "h-11 px-[18px] has-[>svg]:px-4",
        xs: "h-7 gap-1 rounded-md px-2 text-xs has-[>svg]:px-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-9 gap-1.5 px-3 has-[>svg]:px-2.5",
        lg: "h-12 px-6 text-base has-[>svg]:px-5",
        icon: "size-11",
        "icon-xs": "size-7 rounded-md [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-9",
        "icon-lg": "size-12",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Spinner() {
  return (
    <span
      aria-hidden="true"
      data-slot="button-spinner"
      className="absolute inset-0 m-auto size-4 animate-spin rounded-full border-2 border-current border-t-transparent"
    />
  );
}

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  loading = false,
  disabled,
  children,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
    loading?: boolean;
  }) {
  const classes = cn(buttonVariants({ variant, size, className }));

  if (asChild) {
    return (
      <Slot.Root
        data-slot="button"
        data-variant={variant}
        data-size={size}
        className={classes}
        {...props}
      >
        {children}
      </Slot.Root>
    );
  }

  return (
    <button
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={classes}
      disabled={disabled === true || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? (
        <>
          <span className="invisible inline-flex items-center gap-[inherit]">{children}</span>
          <Spinner />
        </>
      ) : (
        children
      )}
    </button>
  );
}

export { Button, buttonVariants };
