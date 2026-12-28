export const surfaceClass = "rounded-xl border border-line bg-surface shadow-slab";

export const liftClass =
  "transition-[translate,box-shadow,border-color] duration-(--duration-lift) ease-out hover:-translate-y-1 hover:border-line-field/60 hover:shadow-slab-lift active:translate-y-0.5 active:shadow-tile active:duration-(--duration-fast) motion-reduce:hover:translate-y-0 motion-reduce:active:translate-y-0";

export const tileClass = "rounded-lg border border-line bg-surface shadow-tile p-4";

export const wellClass = "rounded-lg border border-line bg-page shadow-well p-4";

export const darkSlabClass =
  "rounded-xl border border-(--slab-outline-dark) bg-inverse text-fg-on-inverse shadow-dark";

export const noticeClass = "rounded-lg border border-highlight/80 bg-surface text-fg";

export const coverLinkClass =
  "after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-line-brand";

export const insetClass = "rounded-lg border border-line bg-page p-4";
