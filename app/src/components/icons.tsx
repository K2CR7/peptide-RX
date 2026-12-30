import Svg, { Circle, Line, Path, Polyline, Rect } from "react-native-svg";

interface IconProps {
  size?: number;
  color: string;
}

const STROKE = 1.75;

export function RingIcon({ size = 22, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx={12} cy={12} r={8.5} stroke={color} strokeWidth={STROKE} strokeDasharray="38 16" strokeLinecap="round" />
      <Circle cx={12} cy={12} r={2.4} fill={color} />
    </Svg>
  );
}
export function VialIcon({ size = 22, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x={8} y={7} width={8} height={13.5} rx={2.5} stroke={color} strokeWidth={STROKE} />
      <Line x1={6.5} y1={4} x2={17.5} y2={4} stroke={color} strokeWidth={STROKE} strokeLinecap="round" />
      <Line x1={12} y1={4} x2={12} y2={7} stroke={color} strokeWidth={STROKE} />
      <Line x1={8} y1={13.5} x2={16} y2={13.5} stroke={color} strokeWidth={STROKE} />
    </Svg>
  );
}

export function TrendIcon({ size = 22, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Polyline points="3.5,17.5 9,11.5 13.5,15 20.5,6.5" stroke={color} strokeWidth={STROKE} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <Circle cx={20.5} cy={6.5} r={2} fill={color} />
    </Svg>
  );
}

export function FuelIcon({ size = 22, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M4.5 10.5h15a7.5 7.5 0 0 1-15 0Z" stroke={color} strokeWidth={STROKE} strokeLinejoin="round" />
      <Path d="M8 7c0-2 2-2.5 2-4" stroke={color} strokeWidth={STROKE} strokeLinecap="round" />
      <Path d="M13.5 7c0-2 2-2.5 2-4" stroke={color} strokeWidth={STROKE} strokeLinecap="round" />
    </Svg>
  );
}

export function BookIcon({ size = 22, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M12 6.5C10 4.8 7 4.5 4 4.8v13.7c3-.3 6 0 8 1.7 2-1.7 5-2 8-1.7V4.8c-3-.3-6 0-8 1.7Z" stroke={color} strokeWidth={STROKE} strokeLinejoin="round" />
      <Line x1={12} y1={7} x2={12} y2={19.5} stroke={color} strokeWidth={STROKE} />
    </Svg>
  );
}

export function SparkIcon({ size = 20, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 3.2 13.7 9l5.8 1.7-5.8 1.7L12 18.2l-1.7-5.8L4.5 10.7 10.3 9Z"
        stroke={color}
        strokeWidth={STROKE}
        strokeLinejoin="round"
      />
      <Circle cx={19} cy={5} r={1.3} fill={color} />
    </Svg>
  );
}

export function CheckMark({ size = 14, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Polyline points="4,13 10,19 20,6" stroke={color} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}

export function PlusMark({ size = 16, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Line x1={12} y1={4.5} x2={12} y2={19.5} stroke={color} strokeWidth={2.5} strokeLinecap="round" />
      <Line x1={4.5} y1={12} x2={19.5} y2={12} stroke={color} strokeWidth={2.5} strokeLinecap="round" />
    </Svg>
  );
}
/* Injection-guide step marks — drawn, replacing the emoji the craft floor bans. */
export function StepWash({ size = 34, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M7 13.5c0-1.5 1-2.5 2.5-2.5h5c1.5 0 2.5 1 2.5 2.5v3A3.5 3.5 0 0 1 13.5 20h-3A3.5 3.5 0 0 1 7 16.5Z" stroke={color} strokeWidth={STROKE} strokeLinejoin="round" />
      <Path d="M9.5 8V5.5M12 8V4M14.5 8V5.5" stroke={color} strokeWidth={STROKE} strokeLinecap="round" />
    </Svg>
  );
}

export function StepSwab({ size = 34, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx={12} cy={12} r={7.5} stroke={color} strokeWidth={STROKE} strokeDasharray="3 3" />
      <Circle cx={12} cy={12} r={2.75} fill={color} />
    </Svg>
  );
}

export function StepNeedle({ size = 34, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Line x1={5} y1={19} x2={14} y2={10} stroke={color} strokeWidth={STROKE} strokeLinecap="round" />
      <Rect x={12.5} y={4.5} width={7} height={7} rx={1.5} transform="rotate(45 16 8)" stroke={color} strokeWidth={STROKE} />
      <Line x1={7.5} y1={13.5} x2={10.5} y2={16.5} stroke={color} strokeWidth={STROKE} strokeLinecap="round" />
    </Svg>
  );
}

export function StepTimer({ size = 34, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx={12} cy={13} r={7.5} stroke={color} strokeWidth={STROKE} />
      <Polyline points="12,9 12,13 15,15" stroke={color} strokeWidth={STROKE} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <Line x1={9.5} y1={3} x2={14.5} y2={3} stroke={color} strokeWidth={STROKE} strokeLinecap="round" />
    </Svg>
  );
}

export function StepPress({ size = 34, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx={12} cy={12} r={4} stroke={color} strokeWidth={STROKE} />
      <Circle cx={12} cy={12} r={8.5} stroke={color} strokeWidth={STROKE} strokeDasharray="2 4" />
    </Svg>
  );
}

export function StepDispose({ size = 34, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M6 7.5h12l-1 12a2 2 0 0 1-2 1.8H9a2 2 0 0 1-2-1.8Z" stroke={color} strokeWidth={STROKE} strokeLinejoin="round" />
      <Line x1={4.5} y1={7.5} x2={19.5} y2={7.5} stroke={color} strokeWidth={STROKE} strokeLinecap="round" />
      <Path d="M9.5 7.5V5a1.5 1.5 0 0 1 1.5-1.5h2A1.5 1.5 0 0 1 14.5 5v2.5" stroke={color} strokeWidth={STROKE} strokeLinejoin="round" />
    </Svg>
  );
}

export function StepMuscle({ size = 34, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M4.5 14c0-3.5 2-6.5 5-6.5 2 0 3 1 4.5 1S17 7 18.5 8c1.2.8 1.5 2.5 1 4.5-.6 2.4-2.5 4-2.5 6H7c0-2-2.5-2.5-2.5-4.5Z" stroke={color} strokeWidth={STROKE} strokeLinejoin="round" />
    </Svg>
  );
}

export function StepAspirate({ size = 34, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx={11} cy={11} r={6.5} stroke={color} strokeWidth={STROKE} />
      <Line x1={15.8} y1={15.8} x2={20} y2={20} stroke={color} strokeWidth={STROKE} strokeLinecap="round" />
    </Svg>
  );
}

export function StepNose({ size = 34, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M12 4v7.5c0 1.5-2.5 2-2.5 4 0 1.5 1.3 2.5 3 2.5" stroke={color} strokeWidth={STROKE} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M6.5 18c-1.5 0-2.5-1.2-2.5-2.8 0-2 1.5-3.2 3-3.2" stroke={color} strokeWidth={STROKE} strokeLinecap="round" />
    </Svg>
  );
}

export function StepPill({ size = 34, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x={3} y={8.5} width={18} height={7} rx={3.5} transform="rotate(-30 12 12)" stroke={color} strokeWidth={STROKE} />
      <Line x1={12} y1={7.5} x2={12} y2={16.5} stroke={color} strokeWidth={STROKE} transform="rotate(-30 12 12)" />
    </Svg>
  );
}

export function StepNote({ size = 34, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x={5} y={4} width={14} height={16} rx={2.5} stroke={color} strokeWidth={STROKE} />
      <Polyline points="8.5,12 11,14.5 15.5,9.5" stroke={color} strokeWidth={STROKE} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}

export function ChevronRight({ size = 16, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Polyline points="9,5 16.5,12 9,19" stroke={color} strokeWidth={2.25} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}

/**
 * Disclosure, swap and bullet were text characters until now — "+"/"–", "⇅"
 * and "·" set in a Text node. A Unicode glyph standing in for an icon doesn't
 * share the system's stroke weight, doesn't align optically with the drawn
 * set, and shifts with the font. Drawn here at the same 1.75 stroke as
 * everything else.
 */
export function Disclosure({ size = 16, color, open = false }: IconProps & { open?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Line x1={5} y1={12} x2={19} y2={12} stroke={color} strokeWidth={STROKE} strokeLinecap="round" />
      {!open && (
        <Line x1={12} y1={5} x2={12} y2={19} stroke={color} strokeWidth={STROKE} strokeLinecap="round" />
      )}
    </Svg>
  );
}
/** List marker. Sized to sit on a 13px line without optical drift. */
export function BulletMark({ size = 5, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 6 6" fill="none">
      <Circle cx={3} cy={3} r={2.2} fill={color} />
    </Svg>
  );
}

/*
  A gear with teeth.

  The previous mark was a ring with eight rays around it, which is the sun
  glyph -- the one every OS uses for brightness. Nobody reads that as
  settings. This is the toothed outline (geometry after Lucide's `settings`,
  ISC licensed), drawn at the same 1.75 stroke as everything else here.
*/
export function GearIcon({ size = 20, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"
        stroke={color}
        strokeWidth={STROKE}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Circle cx={12} cy={12} r={3} stroke={color} strokeWidth={STROKE} />
    </Svg>
  );
}

/** A telephone handset, for the emergency sheet. */
export function PhoneIcon({ size = 20, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"
        stroke={color}
        strokeWidth={STROKE}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** A cross in a rounded square: help, not alarm. No siren, no bell. */
export function AidIcon({ size = 20, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x={3} y={3} width={18} height={18} rx={5} stroke={color} strokeWidth={STROKE} />
      <Path d="M12 8v8M8 12h8" stroke={color} strokeWidth={STROKE} strokeLinecap="round" />
    </Svg>
  );
}

/*
An iris diaphragm — the mechanism, not a cartoon camera.

Generated as SVG and kept at its native 1024 viewBox rather than being
redrawn at 24, because the geometry is the point and it is exact: the six
blade chords all terminate on the enclosing circle, which is what makes it
read as a real aperture instead of a hexagon with spokes. Rescaling it by
hand would have introduced rounding into precisely the part that carries the
likeness.

`stroke` is expressed in that 1024 space, so it is derived from the rendered
size rather than fixed — a constant would be a hairline at 30px and a slab at
120px.
*/
export function ApertureIcon({ size = 30, color, weight = 1.8 }: IconProps & { weight?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 1024 1024" fill="none">
      <Circle
        cx={512}
        cy={512}
        r={444}
        stroke={color}
        strokeWidth={(weight * 1024) / size}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <Path
        d="M412 338.795H612L712 512L612 685.205H412L312 512Z"
        stroke={color}
        strokeWidth={(weight * 1024) / size}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <Path
        d="M612 338.795H920.842 M712 512L866.421 779.459 M612 685.205L457.579 952.664 M412 685.205H103.158 M312 512L157.579 244.541 M412 338.795L566.421 71.336"
        stroke={color}
        strokeWidth={(weight * 1024) / size}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </Svg>
  );
}

/*
  THE SHARING TABS.

  CareIcon is one figure with a second behind it rather than a stethoscope
  or a cross, because the tab is "who can see this", not "medicine". The
  app is deliberately not a clinical instrument and a caduceus on the tab
  bar would be the one place it claimed otherwise. It also has to read as a
  sibling of VialIcon and TrendIcon at 21px, which rules out anything with
  interior detail.

  PeopleIcon is the same drawing with both figures at full weight: the
  clinician's list is several people, not one person plus context.
*/
export function CareIcon({ size = 22, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx={9.5} cy={8} r={3.4} stroke={color} strokeWidth={STROKE} />
      <Path
        d="M3.5 19.5c0-3.1 2.7-5.3 6-5.3s6 2.2 6 5.3"
        stroke={color}
        strokeWidth={STROKE}
        strokeLinecap="round"
      />
      <Path d="M16.4 5.2a3.4 3.4 0 0 1 0 5.6" stroke={color} strokeWidth={STROKE} strokeLinecap="round" />
      <Path d="M18.2 14.9c1.5.8 2.3 2.1 2.3 3.8" stroke={color} strokeWidth={STROKE} strokeLinecap="round" />
    </Svg>
  );
}

export function PeopleIcon({ size = 22, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx={9} cy={8} r={3.3} stroke={color} strokeWidth={STROKE} />
      <Path d="M3 19.5c0-3 2.7-5.2 6-5.2s6 2.2 6 5.2" stroke={color} strokeWidth={STROKE} strokeLinecap="round" />
      <Circle cx={17.4} cy={7.2} r={2.5} stroke={color} strokeWidth={STROKE} />
      <Path d="M16 13.6c2.8-.3 5 1.6 5 4.3" stroke={color} strokeWidth={STROKE} strokeLinecap="round" />
    </Svg>
  );
}

/*
  A single bubble, not two overlapping ones. There are exactly two people in
  any conversation this app has, and the stacked-bubbles glyph reads as a
  forum.
*/
export function ChatIcon({ size = 22, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M20 12.8c0 3.6-3.6 6.5-8 6.5a9.6 9.6 0 0 1-2.6-.35L4.6 20.5l1.1-3.1A6.1 6.1 0 0 1 4 12.8c0-3.6 3.6-6.5 8-6.5s8 2.9 8 6.5Z"
        stroke={color}
        strokeWidth={STROKE}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/**
 * Send, as an arrow rather than the word.
 *
 * The composer button was a 16px-padded pill reading "Send", which is three
 * times the width of the thing it does and sits next to a field whose
 * placeholder already says what the field is for. Drawn pointing up rather
 * than right: the message travels up into the thread above it, and every
 * current messaging product uses the vertical arrow for exactly that
 * reason.
 */
export function SendArrow({ size = 18, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Line x1={12} y1={19.5} x2={12} y2={5} stroke={color} strokeWidth={2.25} strokeLinecap="round" />
      <Polyline
        points="5.5,11.5 12,5 18.5,11.5"
        stroke={color}
        strokeWidth={2.25}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  );
}

/** Jump to the newest message. ChevronRight turned down, same weight. */
export function ChevronDown({ size = 16, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Polyline
        points="5,9 12,16.5 19,9"
        stroke={color}
        strokeWidth={2.25}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  );
}

/** A magnifier, for the food search field. */
export function SearchIcon({ size = 18, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx={11} cy={11} r={6.5} stroke={color} strokeWidth={STROKE} />
      <Line x1={16} y1={16} x2={20.5} y2={20.5} stroke={color} strokeWidth={STROKE} strokeLinecap="round" />
    </Svg>
  );
}

/** Barcode bars inside scan corners. */
export function BarcodeIcon({ size = 20, color }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3" stroke={color} strokeWidth={STROKE} strokeLinecap="round" />
      <Line x1={7.5} y1={8} x2={7.5} y2={16} stroke={color} strokeWidth={STROKE} strokeLinecap="round" />
      <Line x1={10.5} y1={8} x2={10.5} y2={16} stroke={color} strokeWidth={1.1} strokeLinecap="round" />
      <Line x1={13} y1={8} x2={13} y2={16} stroke={color} strokeWidth={STROKE} strokeLinecap="round" />
      <Line x1={16.5} y1={8} x2={16.5} y2={16} stroke={color} strokeWidth={1.1} strokeLinecap="round" />
    </Svg>
  );
}
