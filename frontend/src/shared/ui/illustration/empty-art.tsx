import { Art, Ground, INK, PAPER, ROUTE, SOFT } from "./art";

interface IllustrationProps {
  title?: string;
  className?: string;
}

export function EmptyListArt({ title, className }: IllustrationProps) {
  return (
    <Art width={200} height={150} title={title} className={className}>
      <Ground from={40} to={160} y={130} />
      <rect
        x={56}
        y={36}
        width={78}
        height={90}
        rx={4}
        fill={PAPER}
        stroke={SOFT}
        strokeWidth={1.5}
      />
      <rect
        x={66}
        y={26}
        width={78}
        height={92}
        rx={4}
        fill={PAPER}
        stroke={INK}
        strokeWidth={1.5}
      />
      <path d="M78 46h50M78 58h50M78 70h34" stroke={SOFT} strokeWidth={1.5} />
      <path
        d="M18 122C48 118 74 106 110 99"
        stroke={ROUTE}
        strokeWidth={2.5}
        strokeDasharray="1 6"
      />
      <circle cx={118} cy={97} r={7} fill={PAPER} stroke={ROUTE} strokeWidth={2.5} />
    </Art>
  );
}

export function NothingFoundArt({ title, className }: IllustrationProps) {
  return (
    <Art width={200} height={150} title={title} className={className}>
      <Ground from={40} to={160} y={134} />
      <path
        d="M30 40L70 30L110 40L150 30V112L110 122L70 112L30 122Z"
        fill={PAPER}
        stroke={INK}
        strokeWidth={1.5}
      />
      <path d="M70 30V112M110 40V122" stroke={SOFT} strokeWidth={1.2} />
      <path
        d="M118 62C124 54 138 54 142 62C146 70 140 82 130 82C120 82 114 70 118 62Z"
        stroke={SOFT}
        strokeWidth={1.2}
      />
      <path
        d="M124 64C127 60 134 60 136 64C138 69 134 74 130 74C126 74 122 69 124 64Z"
        stroke={SOFT}
        strokeWidth={1.2}
      />
      <path d="M36 100C44 92 52 96 58 88" stroke={SOFT} strokeWidth={1.2} />
      <circle cx={88} cy={76} r={24} fill={PAPER} stroke={INK} strokeWidth={2} />
      <path d="M105 93L122 110" stroke={INK} strokeWidth={4} />
    </Art>
  );
}

export function NoDocumentsArt({ title, className }: IllustrationProps) {
  return (
    <Art width={200} height={150} title={title} className={className}>
      <Ground from={46} to={154} y={136} />
      <path
        d="M64 22H116L140 46V122A4 4 0 0 1 136 126H64A4 4 0 0 1 60 122V26A4 4 0 0 1 64 22Z"
        fill={PAPER}
        stroke={INK}
        strokeWidth={1.5}
        strokeDasharray="5 4"
      />
      <path d="M116 22V46H140" stroke={INK} strokeWidth={1.5} />
      <path d="M100 104V64M86 78L100 64L114 78" stroke={ROUTE} strokeWidth={2.5} />
    </Art>
  );
}

export function NoNotificationsArt({ title, className }: IllustrationProps) {
  return (
    <Art width={200} height={150} title={title} className={className}>
      <Ground from={50} to={150} y={132} />
      <path
        d="M70 58A30 30 0 0 1 130 58C130 90 142 100 142 100H58S70 90 70 58"
        fill={PAPER}
        stroke={INK}
        strokeWidth={1.5}
      />
      <path d="M90 110A10 10 0 0 0 110 110" stroke={INK} strokeWidth={1.5} />
      <path
        d="M114 50L122 58M116 64L126 74M118 78L130 90M124 94L132 100"
        stroke={SOFT}
        strokeWidth={1.2}
      />
      <path d="M100 28V20" stroke={INK} strokeWidth={1.5} />
    </Art>
  );
}

export function AnalysisPendingArt({ title, className }: IllustrationProps) {
  return (
    <Art width={200} height={150} title={title} className={className}>
      <Ground from={44} to={156} y={138} />
      <rect
        x={56}
        y={26}
        width={88}
        height={104}
        rx={6}
        fill={PAPER}
        stroke={INK}
        strokeWidth={1.5}
      />
      <path d="M84 26V20H116V26" stroke={INK} strokeWidth={1.5} />
      <path d="M66 96C78 86 86 94 98 84C110 74 118 82 132 70" stroke={SOFT} strokeWidth={1.2} />
      <path
        d="M66 110C80 102 90 108 104 100C116 92 124 98 134 90"
        stroke={SOFT}
        strokeWidth={1.2}
      />
      <path d="M70 120C90 104 104 70 128 48" stroke={SOFT} strokeWidth={2} strokeDasharray="1 6" />
      <circle cx={128} cy={48} r={6} fill={PAPER} stroke={SOFT} strokeWidth={2} />
      <path d="M68 42H96M68 52H88" stroke={SOFT} strokeWidth={1.5} />
    </Art>
  );
}
