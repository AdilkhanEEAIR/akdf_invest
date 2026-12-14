import { Art, INK, PAPER, SOFT } from "./art";

const BLUSH = "var(--bg-accent-soft)";

interface StepArtProps {
  className?: string;
}

export function ApplicationStepArt({ className }: StepArtProps) {
  return (
    <Art width={96} height={72} className={className}>
      <rect
        x={42}
        y={8}
        width={36}
        height={46}
        rx={3}
        fill={PAPER}
        stroke={SOFT}
        strokeWidth={1.5}
      />
      <path d="M49 18h22M49 25h22M49 32h14" stroke={SOFT} strokeWidth={1.4} />
      <rect
        x={16}
        y={14}
        width={42}
        height={52}
        rx={3}
        fill={PAPER}
        stroke={INK}
        strokeWidth={1.6}
      />
      <path d="M23 23h13" stroke={SOFT} strokeWidth={1.4} />
      <rect x={23} y={27} width={28} height={7} rx={1.5} stroke={SOFT} strokeWidth={1.4} />
      <path d="M26 30.5h12" stroke={INK} strokeWidth={1.4} />
      <path d="M23 40h10" stroke={SOFT} strokeWidth={1.4} />
      <rect x={23} y={44} width={28} height={7} rx={1.5} stroke={SOFT} strokeWidth={1.4} />
      <rect x={23} y={56} width={5} height={5} rx={1} fill={BLUSH} stroke={INK} strokeWidth={1.3} />
      <path d="M31 58.5h16" stroke={SOFT} strokeWidth={1.4} />
      <path d="M62 62 79 31l5 2.7-17 31-5.2 2Z" fill={BLUSH} stroke={INK} strokeWidth={1.5} />
      <path d="m76 36.5 5 2.7M61.8 66.7l-.6-3.4" stroke={INK} strokeWidth={1.3} />
    </Art>
  );
}

export function RulesStepArt({ className }: StepArtProps) {
  return (
    <Art width={96} height={72} className={className}>
      <rect
        x={22}
        y={12}
        width={50}
        height={56}
        rx={4}
        fill={PAPER}
        stroke={INK}
        strokeWidth={1.6}
      />
      <rect
        x={37}
        y={7}
        width={20}
        height={9}
        rx={2.5}
        fill={PAPER}
        stroke={INK}
        strokeWidth={1.5}
      />
      <path d="m29 26.5 3 3 5.5-6.5M29 38.5l3 3 5.5-6.5" stroke={INK} strokeWidth={1.7} />
      <path d="M43 26h21M43 38h16" stroke={SOFT} strokeWidth={1.4} />
      <path d="M30 54h34" stroke={BLUSH} strokeWidth={4} />
      <path d="M30 54h23" stroke={INK} strokeWidth={4} />
      <path d="M57 48.5v11" stroke={INK} strokeWidth={1.3} strokeDasharray="2 2" />
      <path d="M78 22v40" stroke={SOFT} strokeWidth={1.2} />
      <path d="M76 28h4M76 38h4M76 48h4M76 58h4" stroke={SOFT} strokeWidth={1.2} />
    </Art>
  );
}

export function DocumentsStepArt({ className }: StepArtProps) {
  return (
    <Art width={96} height={72} className={className}>
      <path
        d="M16 12a3 3 0 0 1 3-3h29l12 12v42a3 3 0 0 1-3 3H19a3 3 0 0 1-3-3Z"
        fill={PAPER}
        stroke={INK}
        strokeWidth={1.6}
      />
      <path d="M48 9v9a3 3 0 0 0 3 3h9" stroke={INK} strokeWidth={1.4} />
      <path d="M23 22h18M23 30h28" stroke={SOFT} strokeWidth={1.4} />
      <rect x={21} y={35} width={32} height={8} rx={2} fill={BLUSH} />
      <path d="M23 39h26" stroke={INK} strokeWidth={1.5} />
      <path d="M23 49h24M23 57h16" stroke={SOFT} strokeWidth={1.4} />
      <circle cx={62} cy={46} r={13} fill={PAPER} fillOpacity={0.7} stroke={INK} strokeWidth={2} />
      <path d="M55 43.5h14M55 49h9" stroke={INK} strokeWidth={1.3} />
      <path d="m71.5 55.5 9 9" stroke={INK} strokeWidth={3.5} />
    </Art>
  );
}

export function DecisionStepArt({ className }: StepArtProps) {
  return (
    <Art width={96} height={72} className={className}>
      <rect
        x={14}
        y={10}
        width={46}
        height={56}
        rx={3}
        fill={PAPER}
        stroke={INK}
        strokeWidth={1.6}
      />
      <path d="M21 20h26M21 27h32M21 34h20" stroke={SOFT} strokeWidth={1.4} />
      <path d="M21 52c3-6 5-1 7-3.5s4-6 6-1.5 3 3 5.5-1 4-3 6 .5" stroke={INK} strokeWidth={1.5} />
      <path d="M21 57h30" stroke={SOFT} strokeWidth={1.3} />
      <path
        d="m62 54-4 13 5-2.5 3 4.5 2-13M72 54l4 13-5-2.5-3 4.5-2-13"
        fill={BLUSH}
        stroke={INK}
        strokeWidth={1.3}
      />
      <circle cx={67} cy={43} r={14} fill={BLUSH} stroke={INK} strokeWidth={1.6} />
      <circle cx={67} cy={43} r={9} stroke={INK} strokeWidth={1.2} strokeDasharray="2 2.2" />
      <path d="m62.5 43 3 3 6-6.5" stroke={INK} strokeWidth={1.8} />
    </Art>
  );
}
