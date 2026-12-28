/*
Route marks: a vial with a syringe, a nasal spray bottle, a pill bottle.

WHERE THESE CAME FROM. The geometry was generated with Higgsfield as one
SVG containing all three, which is why their stroke weight and proportions
agree -- three separate generations would have drifted apart in weight and
optical size, and matching them by hand afterwards is far more work than
drawing them from scratch. The paths below are that output unmodified.

WHAT WAS DONE TO IT. Nothing to the curves. Each group is wrapped in a
transform that maps its own bounding box into the 24x24 viewBox every other
icon in this app uses, centred on its short axis so all three read as the
same size despite being different shapes. The stroke is divided by that
scale, so a 1.5 weight at 24 units comes out identical across the set
even though the three were drawn at different sizes in the source.

They take `color` like every other icon here rather than carrying the
generated teal, so they theme with everything else.
*/
import Svg, { Ellipse, G, Path, Rect } from "react-native-svg";
import { colors } from "../theme";
import { getRouteKey } from "../lib/injectionSites";

interface RouteIconProps {
  size?: number;
  color?: string;
}

/** A vial with a syringe. Source bounds 309x347. */
export function VialSyringeIcon({ size = 24, color = colors.signalInk }: RouteIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <G
        transform="translate(-1.937 -10.568) scale(0.05994)"
        fill="none"
        stroke={color}
        strokeWidth={25.02}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <Path d="M262 348 320 279 M300 262 246 326" />
        <Path d="M301 263 291 254 Q286 250 290 245 Q294 240 299 244 L354 291 Q359 295 355 300 Q351 305 346 301 L336 292" />
        <Path d="M301 263 336 292" />
        <Path d="M316 258 344 225 M332 272 360 239" />
        <Path d="M335 217 Q330 213 334 208 Q338 203 343 207 L382 240 Q387 244 383 249 Q379 254 374 250 Z" />
        <Path d="M276 291 290 303 M264 305 278 317 M253 319 266 330" />
        <Path d="M164 421 145 443 Q142 447 146 450 L158 460" />
        <Path d="M155 457 137 478 Q133 483 128 479 L121 473 Q117 470 121 465 L139 444" />
        <Path d="M122 477 78 529" />
        <Ellipse cx={224} cy={329} rx={55} ry={15} />
        <Path d="M169 329 V354 C169 374 279 374 279 354 V329" />
        <Path d="M177 340 V354 M271 340 V354" />
        <Ellipse cx={224} cy={327} rx={21} ry={5} />
        <Path d="M190 368 V380 Q190 387 181 393 Q164 404 164 423 V526 Q164 550 224 550 Q284 550 284 526 V423 Q284 404 267 393 Q258 387 258 380 V368" />
        <Path d="M164 423 C164 448 284 448 284 423" />
        <Path d="M174 440 V524" />
      </G>
    </Svg>
  );
}

/** A nasal spray bottle. Source bounds 134x343. */
export function NasalSprayIcon({ size = 24, color = colors.signalInk }: RouteIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <G
        transform="translate(-28.751 -10.953) scale(0.06064)"
        fill="none"
        stroke={color}
        strokeWidth={24.74}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <Path d="M641 327 V308 Q641 287 650 270 L678 216 Q682 207 695 208 Q714 208 716 219 L704 272 Q701 285 702 300 L703 327" />
        <Ellipse cx={697} cy={218} rx={19} ry={10} />
        <Path d="M687 217 Q696 214 706 220" />
        <Rect x={608} y={327} width={128} height={27} rx={13.5} />
        <Path d="M626 354 V396 M718 354 V396" />
        <Path d="M643 367 H701" />
        <Path d="M641 395 H703 C725 395 739 410 739 432 V513 C739 536 725 550 703 550 H641 C619 550 605 536 605 513 V432 C605 410 619 395 641 395 Z" />
      </G>
    </Svg>
  );
}

/** A pill bottle. Source bounds 178x324. */
export function PillBottleIcon({ size = 24, color = colors.signalInk }: RouteIconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <G
        transform="translate(-59.901 -13.486) scale(0.06420)"
        fill="none"
        stroke={color}
        strokeWidth={23.37}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <Ellipse cx={1120} cy={260} rx={89} ry={25} />
        <Path d="M1031 260 V314 C1031 348 1209 348 1209 314 V260" />
        <Path d="M1044 278 V316 M1058 283 V323 M1073 287 V327 M1089 290 V330 M1105 292 V332 M1121 292 V333 M1137 292 V332 M1153 290 V330 M1169 287 V327 M1184 283 V323 M1197 278 V316" />
        <Path d="M1045 335 V350 C1045 376 1195 376 1195 350 V335" />
        <Path d="M1049 362 V522 C1049 559 1191 559 1191 522 V362" />
      </G>
    </Svg>
  );
}

/*
  Which of the three icons a route gets.

  This function existed twice, character for character, in StackScreen and
  PatientRecordSheet, differing only in the number 25 against the number 22.
  A whole component duplicated to change one size, which then has two places
  to update when a route is added and no way to notice the second was
  missed.
*/
export function RouteMark({ route, size = 25 }: { route: string | null | undefined; size?: number }) {
  const key = getRouteKey(route);
  if (key === "Oral") return <PillBottleIcon size={size} color={colors.signalInk} />;
  if (key === "Nasal spray") return <NasalSprayIcon size={size} color={colors.signalInk} />;
  return <VialSyringeIcon size={size} color={colors.signalInk} />;
}