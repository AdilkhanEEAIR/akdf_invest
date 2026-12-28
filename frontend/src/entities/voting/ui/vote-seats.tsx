import { StateGlyph } from "@/shared/ui";

export function VoteSeats({ voted, members }: { voted: number; members: number }) {
  return (
    <span aria-hidden="true" className="flex flex-wrap gap-2">
      {Array.from({ length: members }, (_, index) =>
        index < voted ? (
          <StateGlyph key={index} tone="good" state="done" className="size-8" />
        ) : (
          <span
            key={index}
            className="size-8 rounded-full border-2 border-dashed border-line-field bg-surface"
          />
        ),
      )}
    </span>
  );
}
