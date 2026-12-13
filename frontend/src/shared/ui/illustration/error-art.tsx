import { Art, Ground, INK, PAPER, ROUTE, SOFT } from "./art";

interface IllustrationProps {
  title?: string;
  className?: string;
}

export function NotFoundArt({ title, className }: IllustrationProps) {
  return (
    <Art width={240} height={180} title={title} className={className}>
      <Ground from={30} to={210} y={160} />
      <path
        d="M30 46L120 36L170 44L176 58L168 70L178 84L170 98L180 112L172 128L120 138L30 146Z"
        fill={PAPER}
        stroke={INK}
        strokeWidth={1.5}
      />
      <path d="M48 120C60 108 76 114 88 102C100 90 112 96 124 86" stroke={SOFT} strokeWidth={1.2} />
      <path d="M52 100C64 90 74 94 86 84C96 76 106 80 116 72" stroke={SOFT} strokeWidth={1.2} />
      <path
        d="M40 134C70 126 96 110 120 98C140 88 156 86 168 84"
        stroke={ROUTE}
        strokeWidth={2.5}
        strokeDasharray="1 7"
      />
      <circle cx={120} cy={98} r={6} fill={PAPER} stroke={ROUTE} strokeWidth={2.5} />
      <text
        x={60}
        y={30}
        fill={INK}
        fontFamily="var(--font-lora), Georgia, serif"
        fontSize={28}
        fontWeight={600}
      >
        404
      </text>
    </Art>
  );
}

export function ForbiddenArt({ title, className }: IllustrationProps) {
  return (
    <Art width={240} height={180} title={title} className={className}>
      <Ground from={46} to={194} y={164} />
      <path
        d="M76 24H146L172 50V148A6 6 0 0 1 166 154H76A6 6 0 0 1 70 148V30A6 6 0 0 1 76 24Z"
        fill={PAPER}
        stroke={INK}
        strokeWidth={1.5}
      />
      <path d="M146 24V50H172" stroke={INK} strokeWidth={1.5} />
      <path d="M88 48H130M88 62H140M88 76H120" stroke={SOFT} strokeWidth={1.5} />
      <path d="M106 102V92A14 14 0 0 1 134 92V102" stroke={INK} strokeWidth={2} />
      <rect
        x={96}
        y={102}
        width={48}
        height={38}
        rx={6}
        fill={PAPER}
        stroke={INK}
        strokeWidth={2}
      />
      <circle cx={120} cy={118} r={4} fill={ROUTE} />
      <path d="M120 122V130" stroke={ROUTE} strokeWidth={2.5} />
    </Art>
  );
}

export function LoadFailedArt({ title, className }: IllustrationProps) {
  return (
    <Art width={240} height={180} title={title} className={className}>
      <Ground from={24} to={216} y={160} />
      <path
        d="M30 100C56 88 70 96 92 84C110 74 128 80 150 70C172 60 190 66 214 56"
        stroke={SOFT}
        strokeWidth={1.2}
      />
      <path d="M30 76C54 66 70 72 92 62C112 54 130 58 150 50" stroke={SOFT} strokeWidth={1.2} />
      <path
        d="M24 128C56 126 80 110 104 104"
        stroke={ROUTE}
        strokeWidth={2.5}
        strokeDasharray="1 7"
      />
      <path
        d="M138 94C160 88 186 74 216 70"
        stroke={SOFT}
        strokeWidth={2.5}
        strokeDasharray="1 7"
      />
      <path d="M112 94L118 108M126 88L132 102" stroke={INK} strokeWidth={2} />
      <circle cx={104} cy={104} r={6} fill={PAPER} stroke={ROUTE} strokeWidth={2.5} />
    </Art>
  );
}
