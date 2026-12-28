/*
Days on protocol.

A ticker, not a chart, and now the first thing on the Today screen rather
than a panel two thirds of the way down it. It sat below the dose list on the
reasoning that the doses are what the screen is for. True, but it left the
top-left corner — the first place a reader looks, and the only position on a
page that needs no label to be found — holding the word "Today" above the
date: the tab you just tapped, above something the phone already tells you.

So the corner carries the number, the date drops to the quiet line under it,
and the panel is gone. The figure sits on the page ground with nothing drawn
around it, because a border around the top-left corner of a screen is an
edge the screen already has.

The earlier version drew a fortnight of marks under the number, which turned
it back into the schedule readout it was meant to replace — the point of a
streak is that it is ONE number you don't want to reset. So: the count, what
kept it, and nothing else.

The moment it goes up is the only event here. Finish the day — log the last
dose due, or simply open the app on a rest day — and the figure turns over
like a mechanical counter: the old number leaves upward, the new one arrives
from below. That is the whole of it. At rest this is a readout; the character
is entirely in how the number arrives.

What used to sit here was a radiating pulse keyed to milestone tiers at 7,
30, 100 and 365. Tiers plus a reward animation is a game mechanic whatever
the palette, and this is a medical record, so both are gone. The turn-over
stays, because the event is real: a day was kept.

It fires once per increment, not once per render. The run the user last saw
is persisted, so returning to the Home tab nine times in an evening does not
replay the moment nine times, which is how a reward stops meaning anything.
*/
import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import type { KeptBy, StreakSummary } from "../lib/streak";
import { secureStorage } from "../lib/secureStorage";
import { EASE } from "./motion";
import { colors, radii, space, type } from "../theme";

/*
  Not a secret — but it is the one key/value store in this app that already
  works on both web and native, and inventing a second one for a single
  integer would be worse than borrowing this.
*/
const SEEN_KEY = "streak.acknowledged";

interface Celebration {
  from: number;
  to: number;
  by: KeptBy;
  /** Distinguishes consecutive celebrations so the roll remounts. */
  id: number;
}

export function StreakHeader({
  streak,
  settled,
  compact = false,
  trailing,
}: {
  streak: StreakSummary;
  /** False while the queries behind the number are still arriving. */
  settled: boolean;
  /*
    The banner form. Today gave its whole first screen to the body, so the
    run of days had to come out of the corner it was heading and go into a
    strip across the top of it. Same number, same turn-over, a quarter of
    the height: 20px numerals instead of 52px, the label dropped because the
    word "days" is already in the readout, and the whole thing boxed so it
    reads as a status strip rather than as a heading for the figure beneath
    it -- which is what an unboxed number at the top of a page would claim.
  */
  compact?: boolean;
  /** Shown after a divider inside the banner. The day count lives here. */
  trailing?: string;
}) {
  const { current, longest, todayKind } = streak;
  const [celebration, setCelebration] = useState<Celebration | null>(null);
  const nextId = useRef(0);

  /*
    Decide whether this number is news.

    The guard on `settled` matters more than it looks: app-opens and dose logs
    arrive in separate requests, and until both land a rest-day run reads low.
    Firing on that would mean a fake celebration on every single app launch,
    which is exactly how a reward stops meaning anything.
  */
  useEffect(() => {
    if (!settled) return;
    let cancelled = false;

    void (async () => {
      const raw = await secureStorage.getItem(SEEN_KEY);
      if (cancelled) return;

      const parsed = raw === null ? Number.NaN : Number.parseInt(raw, 10);
      const known = Number.isNaN(parsed) ? null : parsed;

      if (known !== current) await secureStorage.setItem(SEEN_KEY, String(current));
      if (cancelled) return;

      // No stored value means this is the first time the card has been shown
      // on this device. Whatever the number is, it isn't an increment.
      if (known === null || current <= known || todayKind === null) return;

      nextId.current += 1;
      setCelebration({ from: known, to: current, by: todayKind, id: nextId.current });
    })();

    return () => {
      cancelled = true;
    };
  }, [current, settled, todayKind]);

  const numeral = (
    <View style={{ justifyContent: "center" }}>
      {celebration ? (
        <Roll
          key={celebration.id}
          from={celebration.from}
          to={celebration.to}
          compact={compact}
          onDone={() => setCelebration(null)}
        />
      ) : (
        <CountUp value={current} compact={compact} />
      )}
    </View>
  );

  if (compact) {
    return (
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: space.xs,
          paddingVertical: 5,
          paddingHorizontal: 11,
          borderRadius: radii.md,
          borderWidth: 1,
          /*
            Tinted rather than white. A white chip on the page ground is a
            small panel, and this screen has no other panels left on it --
            it read as a stray card. The signal tint says "this is a
            reading" in the same voice the rest of the instrument uses, and
            it pairs the streak with the assistant button at the other end
            of the strip, which carries the same two colours.
          */
          borderColor: colors.signalDim,
          backgroundColor: colors.signalFaint,
          alignSelf: "flex-start",
        }}
      >
        <StreakFlame size={16} igniting={celebration !== null} />
        {numeral}
        <Text style={[type.metaSm, { color: colors.ink2 }]}>
          {current === 1 ? "day" : "days"}
        </Text>

        {/* A rule rather than a middot. Two unrelated counts sharing a strip
            need to read as two fields, and a separator that is a character
            reads as punctuation inside one sentence. */}
        {trailing !== undefined && (
          <>
            <View style={{ width: 1, height: 14, backgroundColor: colors.hairline, marginHorizontal: 4 }} />
            <Text style={type.metaSm}>{trailing}</Text>
          </>
        )}
      </View>
    );
  }

  return (
    <View>
      <Text style={type.label}>Days on protocol</Text>

      {/*
        Left-aligned, which the centred panel version was not. The figure
        travels vertically as it turns over, so what it needs is room above
        and below; in the corner the page margin is the edge it sits against,
        and centring it there would leave it floating off the title column
        every other element on the screen lines up with.
      */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "baseline",
          gap: space.sm,
        }}
      >
        {numeral}
        <Text style={[type.body, { color: colors.ink2, paddingBottom: 6 }]}>
          {current === 1 ? "day" : "days"}
        </Text>

        {/* Only when the run on screen is not the best one. A personal best
            that equals the current number is the same number printed twice. */}
        {longest > current && (
          <Text style={[type.metaSm, { paddingBottom: 8 }]}>
            Best {longest}
          </Text>
        )}
      </View>
    </View>
  );
}

/*
  THE FLAME.

  A deliberate exception to the palette, and worth saying why out loud.

  This app is teal because it is a medical instrument, and `colors.amber`
  already means something specific here -- a cycle in its off phase, a
  caution. Reusing amber for a reward would have made one colour mean both
  "well done" and "careful", which is the kind of collision the theme file
  exists to prevent. So the flame carries its own two warm values, used
  nowhere else in the app, and nothing else is allowed to borrow them.

  It is also the one unambiguously GAME-like thing on this screen, after a
  milestone pulse was cut from this very component for being exactly that.
  The difference I am betting on: that pulse fired at arbitrary tiers --
  7, 30, 100 -- which is a scoreboard inventing occasions. This marks the
  single real event the streak has, the day it goes up, and the rest of the
  time it is a small static mark next to a number. If it reads as a toy on
  screen, the fix is to drop the ignite and keep the glyph.
*/
const FLAME_OUTER = "#E8622A";
const FLAME_INNER = "#F7A23E";

/* A tapered teardrop with a licked-over tip, and a brighter core sitting
   low in it, which is where a real flame is hottest. */
const FLAME_PATH =
  "M12 2.2c2.4 3.2 1.2 5.1.3 6.4-.7 1-1.2 1.9-.5 3.1.5-.2 1.1-.8 1.4-1.6 1.6 1.5 2.3 3.1 2.3 4.6a5.6 5.6 0 1 1-11.2 0c0-2.7 1.7-4.8 3.1-6.3C9.1 6.9 10.6 5.1 12 2.2z";
const CORE_PATH =
  "M12 13.1c1.3 1 2 2.1 2 3.2a2.4 2.4 0 1 1-4.8 0c0-1.3 1.4-2.3 2.8-3.2z";

/**
 * Idle it is a glyph. On the day the streak goes up it ignites: an ember
 * blooms out from behind it and the flame snaps up and settles.
 *
 * Driven on a plain Animated.View wrapping the SVG rather than on the SVG
 * nodes, so transform and opacity both run on the native driver --
 * react-native-svg has no native-driver integration of its own.
 */
function StreakFlame({ size, igniting }: { size: number; igniting: boolean }) {
  const p = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!igniting) {
      p.setValue(0);
      return;
    }
    p.setValue(0);
    const anim = Animated.sequence([
      Animated.timing(p, { toValue: 1, duration: 260, easing: Easing.out(Easing.back(2)), useNativeDriver: true }),
      Animated.timing(p, { toValue: 0, duration: 900, easing: EASE, useNativeDriver: true }),
    ]);
    anim.start();
    return () => {
      anim.stop();
      // Rest state is the glyph at its normal size, never mid-bloom.
      p.setValue(0);
    };
  }, [igniting, p]);

  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Animated.View
        pointerEvents="none"
        style={{
          position: "absolute",
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: FLAME_INNER,
          opacity: p.interpolate({ inputRange: [0, 1], outputRange: [0, 0.55] }),
          transform: [{ scale: p.interpolate({ inputRange: [0, 1], outputRange: [0.5, 2.4] }) }],
        }}
      />
      <Animated.View
        style={{
          transform: [{ scale: p.interpolate({ inputRange: [0, 1], outputRange: [1, 1.3] }) }],
        }}
      >
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Path d={FLAME_PATH} fill={FLAME_OUTER} />
          <Path d={CORE_PATH} fill={FLAME_INNER} />
        </Svg>
      </Animated.View>
    </View>
  );
}

const NUMERAL = [type.display, { color: colors.signalInk }];
/* The banner's figure. statSm is the ramp's 20px step, so the compact form
   is a real step on the scale rather than the display size shrunk to fit. */
const NUMERAL_SM = [type.statSm, { color: colors.signalInk }];

/**
 * Counts up from zero on arrival. This is the ordinary case — the card being
 * looked at, with no news — so it is quick and capped: a 200-day run must not
 * spend ten seconds counting.
 */
function CountUp({ value, compact = false }: { value: number; compact?: boolean }) {
  const [shown, setShown] = useState(value);
  const counter = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const id = counter.addListener(({ value: v }) => setShown(Math.round(v)));
    counter.setValue(0);
    const run = Animated.timing(counter, {
      toValue: value,
      duration: Math.min(220 + value * 45, 1100),
      easing: EASE,
      // Driving a listener means this one has to run on the JS thread.
      useNativeDriver: false,
    });
    run.start();
    return () => {
      run.stop();
      counter.removeListener(id);
      // Never leave the number stuck mid-count because this unmounted.
      setShown(value);
    };
  }, [value, counter]);

  return (
    <Text style={compact ? NUMERAL_SM : NUMERAL} accessibilityLabel={`${value} consecutive days on protocol`}>
      {shown}
    </Text>
  );
}

/**
 * The increment. The old number leaves upward and the new one arrives from
 * below, like a mechanical counter turning over. The old figure is absolutely
 * positioned so the row doesn't reflow while the two cross.
 */
function Roll({
  from, to, onDone, compact = false,
}: { from: number; to: number; onDone: () => void; compact?: boolean }) {
  const p = useRef(new Animated.Value(0)).current;
  /* The figure travels its own height out and in. At 20px the 34/40 throw
     drawn for a 52px numeral would fling it well clear of the banner. */
  const out = compact ? -16 : -34;
  const inFrom = compact ? 19 : 40;

  useEffect(() => {
    const anim = Animated.timing(p, {
      toValue: 1,
      duration: 620,
      easing: EASE,
      useNativeDriver: true,
    });
    anim.start();
    // Hold the finished state a moment before handing back to CountUp, so the
    // line of copy under the number has time to be read.
    const timer = setTimeout(onDone, 3400);
    return () => {
      anim.stop();
      clearTimeout(timer);
      // The destination is the number that must survive an interruption.
      p.setValue(1);
    };
  }, [p, onDone]);

  const leaving = {
    opacity: p.interpolate({
      inputRange: [0, 0.55],
      outputRange: [1, 0],
      extrapolate: "clamp" as const,
    }),
    transform: [{ translateY: p.interpolate({ inputRange: [0, 1], outputRange: [0, out] }) }],
  };
  const arriving = {
    opacity: p.interpolate({
      inputRange: [0.25, 0.8],
      outputRange: [0, 1],
      extrapolate: "clamp" as const,
    }),
    transform: [{ translateY: p.interpolate({ inputRange: [0, 1], outputRange: [inFrom, 0] }) }],
  };

  return (
    <View accessibilityLabel={`${to} consecutive days on protocol`}>
      <Animated.Text style={[compact ? NUMERAL_SM : NUMERAL, { position: "absolute" }, leaving]}>{from}</Animated.Text>
      <Animated.Text style={[compact ? NUMERAL_SM : NUMERAL, arriving]}>{to}</Animated.Text>
    </View>
  );
}
