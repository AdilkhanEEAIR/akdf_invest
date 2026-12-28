import { cn } from "@/shared/lib";
import { Art, Ground, INK, ROUTE, SOFT } from "./art";

interface LinkArtProps {
  joined?: boolean;
  className?: string;
}

const LEFT = "M88 48H58A22 22 0 0 0 58 92H88";
const RIGHT = "M112 48H142A22 22 0 0 1 142 92H112";

export function LinkArt({ joined = false, className }: LinkArtProps) {
  return (
    <Art width={200} height={132} className={cn("link-art", className)}>
      <Ground from={36} to={164} y={118} />
      <g data-joined={joined} className="link-art-left">
        <path d={LEFT} stroke={INK} strokeWidth={13} />
      </g>
      <g data-joined={joined} className="link-art-right">
        <path d={RIGHT} stroke={INK} strokeWidth={13} />
      </g>
      {joined ? (
        <path d="M78 70H122" stroke={ROUTE} strokeWidth={11} />
      ) : (
        <>
          <path d="M100 14V30M80 20L87 34M120 20L113 34" stroke={ROUTE} strokeWidth={4.5} />
          <path d="M66 70H78M122 70H134" stroke={SOFT} strokeWidth={9} />
        </>
      )}
    </Art>
  );
}
