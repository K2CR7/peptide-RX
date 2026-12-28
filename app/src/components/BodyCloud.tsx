/*
The body, drawn as grain.

A line-art contour is a diagram of a person. A field of dots is a surface:
it has depth where the dots crowd, it has air where they thin, and it reads
as something scanned rather than something drawn. That is the character the
outline was missing -- and it is also more honest about what this figure is,
because an injection site is a REGION of tissue, not the point a 1px line
passes through.

HOW IT MOVES, and why it is not a per-dot animation. Seven thousand dots
cannot each be animated; seven thousand animated values is not a frame
budget, it is a slideshow. Instead the field is pre-split into three
interleaved layers -- every third dot -- and the three are faded out of
phase against each other. Because the layers are interleaved in SPACE, a
layer dimming reads as the dots in that region thinning out and the ones
around them standing up. Nothing translates. The grain appears to boil, for
the cost of three animated values.

That also sidesteps the thing that would otherwise break this: the marks and
the touch targets sit at fixed coordinates over the figure. A figure that
physically vibrated would drag its contour away from the marks pinned to it,
and the touch overlays -- absolutely positioned views, not SVG nodes --
would not come with it. Shimmering in place keeps every site exactly where
the user tapped it.

useNativeDriver is FALSE throughout and must stay false: react-native-svg
has no native-driver integration, so a native-driven value animates nothing
on device. See motion.tsx.
*/
import { useEffect, useRef } from "react";
import { Animated, Easing } from "react-native";
import { G, Path } from "react-native-svg";
import {
  BACK_DETAIL, BACK_EDGE, BACK_FILL,
  FRONT_DETAIL, FRONT_EDGE, FRONT_FILL,
} from "./bodyCloudData";
import { useReduceMotion } from "./motion";
import { colors } from "../theme";

const AnimatedG = Animated.createAnimatedComponent(G);

/*
  Dot sizes are in viewBox units and get multiplied by the figure's scale on
  screen, so at a 340px figure (scale 1.7) the edge dots render at about
  1.0px and the interior at 0.8px. Below roughly 0.5px a dot stops being a
  dot and becomes a grey wash, which is the failure mode to watch for if the
  figure is ever drawn small again.
*/
const EDGE_DOT = 0.62;

/*
  SIZED IN DEVICE PIXELS, NOT IN TASTE. At a ~340px figure the scale is about
  1.7, so 0.7 viewBox units renders at ~1.2px against a 2.1px grid step.

  This was 0.42, which drew a 0.71px dot -- BELOW one device pixel. The
  browser antialiased every one of them down to a faint smudge and the
  entire interior vanished, which looked exactly like the fill not being
  generated at all. It was: 12,824 dots per view, all invisible. If this
  number is ever lowered, check it against the step in build-cloud.cjs and
  against the figure size it actually renders at.
*/
const FILL_DOT = 0.7;

/*
  The anatomy lines -- pectoral, kneecaps, navel, collarbone -- are a step
  darker and a touch fatter than the silhouette. They are what you locate a
  site AGAINST, so they are the one part of the drawing that should look
  certain. Sampled tighter and jittered less in the generator, which is what
  actually makes them read as solid; this only finishes the job.
*/
const DETAIL_DOT = 0.66;

/* The phase offsets. Three layers a third of a cycle apart means the field
   never goes uniformly dim -- there is always one layer coming up as
   another goes down, so the total ink on screen stays roughly constant and
   only its distribution moves. */
const PERIOD = 2600;
const PHASE = [0, PERIOD / 3, (PERIOD * 2) / 3];

/*
  THE FIELD ALSO MOVES, not just brightens.

  Fading alone makes the figure breathe, but every dot stays nailed to its
  coordinate, so up close it reads as a still image behind a flickering
  light rather than as something alive. Each layer now also creeps around a
  small ellipse.

  WHY THIS IS SAFE TO TRANSLATE, which it would not have been a week ago:
  the layers are siblings of the site marks inside the figure's <Svg>, not
  their parent, and the touch targets are absolutely positioned Views over
  the whole box. Moving a layer moves grain and nothing else -- no mark
  shifts under your finger, and no target drifts off the thing it covers.

  AMPLITUDE IS CAPPED BELOW TWO PIXELS. At a ~340px figure the scale is
  about 1.7, so 0.9 viewBox units is ~1.5px of travel. Past roughly that
  the silhouette edge visibly softens: the body stops having a crisp
  boundary and starts looking out of focus, which costs the drawing its
  only claim to being anatomical.

  The three periods are deliberately unequal and share no small common
  multiple, so the layers drift apart forever instead of resyncing into one
  visible pulse every few seconds. Alternating direction keeps the field
  churning against itself rather than sliding bodily across the screen.
*/
const DRIFT_MS = [5200, 6100, 7000];
const DRIFT_DIR = [1, -1, 1];
const AMPLITUDE = 0.9;

/** One interleaved slice of the field: its edge dots and its interior dots. */
function Layer({
  edge, detail, fill, index,
}: {
  edge: string;
  detail: string;
  fill: string;
  index: number;
}) {
  const p = useRef(new Animated.Value(0)).current;
  /* Its own value on its own clock: the drift must not be a function of
     the fade, or brightness and position would peak together and the whole
     thing would read as one throb. */
  const d = useRef(new Animated.Value(0)).current;
  const reduced = useReduceMotion();

  useEffect(() => {
    if (reduced) {
      // Park every layer at full strength. The figure must be completely
      // drawn when it is not allowed to move -- the motion is character,
      // never information.
      p.setValue(1);
      d.setValue(0);
      return;
    }
    p.setValue(0);
    d.setValue(0);
    const cycle = Animated.sequence([
      Animated.timing(p, {
        toValue: 1, duration: PERIOD / 2,
        easing: Easing.inOut(Easing.sin), useNativeDriver: false,
      }),
      Animated.timing(p, {
        toValue: 0, duration: PERIOD / 2,
        easing: Easing.inOut(Easing.sin), useNativeDriver: false,
      }),
    ]);
    const loop = Animated.loop(cycle);
    // Linear, because an eased orbit has visible corners where it slows.
    const drift = Animated.loop(
      Animated.timing(d, {
        toValue: 1, duration: DRIFT_MS[index],
        easing: Easing.linear, useNativeDriver: false,
      }),
    );
    const start = setTimeout(() => loop.start(), PHASE[index]);
    drift.start();
    return () => {
      clearTimeout(start);
      loop.stop();
      drift.stop();
      // Park at the origin, so an unmount never freezes the field offset.
      d.setValue(0);
      // Park VISIBLE. A half-faded layer left behind by an unmount is a
      // third of the body missing.
      p.setValue(1);
    };
  }, [p, d, index, reduced]);

  return (
    /*
      Back to front: the surface, then the silhouette that bounds it, then
      the landmarks that sit on top of both. The three share one animated
      value because they are one slice of the same field -- fading them
      together is what keeps the figure coherent while it boils.
    */
    <AnimatedG
      opacity={p.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] })}
      /* A quarter turn apart, so the layer travels a circle rather than a
         diagonal line back and forth. */
      translateX={d.interpolate({
        inputRange: [0, 0.25, 0.5, 0.75, 1],
        outputRange: [0, AMPLITUDE * DRIFT_DIR[index], 0, -AMPLITUDE * DRIFT_DIR[index], 0],
      })}
      translateY={d.interpolate({
        inputRange: [0, 0.25, 0.5, 0.75, 1],
        outputRange: [-AMPLITUDE, 0, AMPLITUDE, 0, -AMPLITUDE],
      })}
    >
      <Path d={fill} stroke={colors.rampLight} strokeWidth={FILL_DOT} strokeLinecap="round" fill="none" />
      <Path d={edge} stroke={colors.edge} strokeWidth={EDGE_DOT} strokeLinecap="round" fill="none" />
      <Path d={detail} stroke={colors.ink3} strokeWidth={DETAIL_DOT} strokeLinecap="round" fill="none" />
    </AnimatedG>
  );
}

export function BodyCloud({ view }: { view: "front" | "back" }) {
  const front = view === "front";
  const edge = front ? FRONT_EDGE : BACK_EDGE;
  const detail = front ? FRONT_DETAIL : BACK_DETAIL;
  const fill = front ? FRONT_FILL : BACK_FILL;

  return (
    <G>
      {[0, 1, 2].map((i) => (
        <Layer
          key={`${view}-${i}`}
          index={i}
          edge={edge[i]}
          detail={detail[i]}
          fill={fill[i]}
        />
      ))}
    </G>
  );
}
