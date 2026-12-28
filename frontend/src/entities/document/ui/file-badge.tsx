export function FileBadge({ filename }: { filename: string }) {
  const dot = filename.lastIndexOf(".");
  return (
    <span
      aria-hidden="true"
      className="grid h-12 w-11 shrink-0 place-items-center rounded-md bg-inverse text-xs font-bold text-fg-on-inverse shadow-disc"
    >
      {dot > 0 ? filename.slice(dot + 1, dot + 5).toUpperCase() : "FILE"}
    </span>
  );
}
