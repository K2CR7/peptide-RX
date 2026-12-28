/*
The check-in invitation.

Structure lifted from How We Feel's check-in screen, which is the right
reference for this one screen and the wrong one for the rest of the app. The
difference is what is being recorded. A dose is a fact — it happened at a
time, at a site, in a quantity — and a screen that dresses a fact up is lying
about how certain it is. Mood and energy are neither facts nor measurements;
they are a person's own reading of their own day, on a scale they invent as
they go. That is a different kind of data and it earns a different voice.

Three things carry over:

The question, set in the serif at display size. "How are you feeling this
evening?" is a question, so it is written as one and typeset as one, rather
than being a tab titled "Progress" with a button in the corner.

The disc of colour, with the action in the middle. This is the part worth
being precise about: it is NOT a gauge. It fills no proportion and scores
nothing. It is identity, the same way a logo is. That distinction is the
whole reason it is allowable here — the ring I removed from the home screen
was a filled arc reporting a number, which is a score, and a score on
adherence turns a medical record into a leaderboard. A shape that is always
the same shape can't do that.

It started as a conic gradient ring and is now a grainy colour field; see
grain.tsx for why the grain is a separate file from the colour.

The week strip. Seven days, each either carrying a check-in or not. It tells
you where you are in the week and what the gaps look like without asking for
anything, and it is the one place a reasonable person wants a streak-shaped
read: not "you are on a 9 day run, don't break it", just which days have
something in them.

What does NOT carry over is the reference's streak pill. The app already
counts days on protocol, and a second count, on a second screen, measuring a
second thing, is how an instrument turns into a game.
*/
import { dayKey, daysAgo, weekOf } from "../lib/day";
import { useCallback, useRef } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { Animated, Easing, Pressable, Text, View } from "react-native";
import { CHECK_WORD, GrainOrb, ORB, ORB_BOX } from "./grain";
import {
  CADENCE_SHORT,
  DEFAULT_CADENCE,
  type CheckinCadence,
  cadenceState,
  cadenceTail,
} from "../data/checkinCadence";
import { colors, font, space, type } from "../theme";

/*
  Monday first, matching scheduleDays (1..7 from Monday), the month
  calendar and the stack's day picker.

  This read S M T W T F S, with a private weekDates() to match, because
  JavaScript's getDay() returns 0 for Sunday and the strip was built
  straight off it. Two week shapes in one app, and the one that disagreed
  with the stored schedule was the one on the Today tab: tick Mon, Wed and
  Fri in the stack and the filled dots here sat one position off from the
  picker they were set in.
*/
const DAY_LETTERS = ["M", "T", "W", "T", "F", "S", "S"];

/*
  checkin-word.png is 560x195. The words sit a little under two thirds
  of the way across the orb, which leaves the loose particles at the
  ends of the letters room to land on cloud rather than on page.
*/
const WORD_RATIO = 560 / 195;
const WORD_W = Math.round(ORB * 0.46);

/*
  The orb lives in grain.tsx now, next to the backdrop the check-in flow
  uses, because the two have to agree about what the texture is: one pair
  of files, one set of rotation rules, one reason the grain is a separate
  image from the colour. All three are written up there.
*/


/*
  Flat, not time-aware. It used to read "this morning" / "this afternoon" /
  "this evening", which personalised the sentence without changing what was
  being asked: a check-in logged at 11pm records the same day either way.
*/
const QUESTION = "How are you feeling?";

export function CheckinHero({
  checkinDays,
  onCheckIn,
  cadence = DEFAULT_CADENCE,
  lastAt = null,
  now = new Date(),
}: {
  /** Start-of-day timestamps that already have a check-in. */
  checkinDays: Set<number>;
  onCheckIn: () => void;
  /** What the user said in onboarding, or changed in settings. */
  cadence?: CheckinCadence;
  /** The most recent check-in, which is what the cadence is measured from. */
  lastAt?: string | null;
  now?: Date;
}) {
  const week = weekOf(now);
  const todayKey = dayKey(now);

  /*
    The scatter.

    One value for every particle, read through a different interpolation
    each. The flow is opened part-way through rather than after: waiting
    for the particles to land would make the press feel like it did
    nothing for half a second, and opening on touch would throw the
    scatter away behind the sheet before any of it was visible. 170ms in,
    the particles are well clear of the rim and the modal fades up over
    what is left.

    It is reset once the sheet is covering the screen, so coming back finds
    the orb whole. Resetting on close instead would snap the particles home
    in full view.
  */
  const burst = useRef(new Animated.Value(0)).current;

  /*
    The dots gathering into the words, on arrival at the tab.

    useFocusEffect rather than useEffect, because react-navigation keeps
    the other tabs mounted: a mount-only animation would play once in a
    session and never again.
  */
  const gather = useRef(new Animated.Value(0)).current;

  useFocusEffect(
    useCallback(() => {
      gather.setValue(0);
      const anim = Animated.timing(gather, {
        toValue: 1,
        duration: 760,
        delay: 120,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      });
      anim.start();
      return () => anim.stop();
    }, [gather]),
  );

  const press = useCallback(() => {
    burst.setValue(0);
    Animated.timing(burst, {
      toValue: 1,
      duration: 620,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();

    const open = setTimeout(onCheckIn, 170);
    const reset = setTimeout(() => burst.setValue(0), 900);
    return () => {
      clearTimeout(open);
      clearTimeout(reset);
    };
  }, [burst, onCheckIn]);

  return (
    <View style={{ gap: space.xl, alignItems: "center" }}>
      {/* ------------------------------------------------------ week strip */}
      <View style={{ flexDirection: "row", gap: 6, alignSelf: "stretch" }}>
        {week.map((d, i) => {
          const key = d.getTime();
          const has = checkinDays.has(key);
          const isToday = key === todayKey;
          const future = key > todayKey;

          return (
            <View key={key} style={{ flex: 1, alignItems: "center", gap: 6 }}>
              <Text
                style={{
                  fontFamily: isToday ? font.bold : font.regular,
                  fontSize: 13,
                  color: isToday ? colors.ink : colors.ink3,
                }}
              >
                {DAY_LETTERS[i]}
              </Text>
              {/*
                A day with a check-in is filled, a day without is an outline,
                and a day that hasn't happened yet is fainter still. Same
                filled-versus-outlined vocabulary as the dose matrix on the
                home screen — learning it once should be enough.
              */}
              <View
                accessibilityLabel={`${d.toLocaleDateString(undefined, { weekday: "long" })}${has ? ", checked in" : ""}`}
                style={{
                  width: "100%",
                  aspectRatio: 1,
                  maxWidth: 38,
                  borderRadius: 999,
                  backgroundColor: has ? colors.signalInk : "transparent",
                  borderWidth: has ? 0 : 1,
                  borderColor: future ? colors.hairline : colors.edge,
                  opacity: future ? 0.5 : 1,
                }}
              />
            </View>
          );
        })}
      </View>

      {/* -------------------------------------------------------- question */}
      <Text
        style={{
          fontFamily: font.display,
          fontSize: 34,
          lineHeight: 39,
          color: colors.ink,
          textAlign: "center",
          paddingHorizontal: space.md,
        }}
      >
        {QUESTION}
      </Text>

      {/*
        The cadence they chose, and where they are in it.

        Stated rather than enforced. Nothing on this screen refuses an early
        check-in or marks a late one — a number somebody picked for
        themselves in their first five minutes is not a standard to hold them
        to. It is here so "due today" means something they agreed to, instead
        of the app deciding on their behalf that every day is a check-in day.
      */}
      <Text style={[type.metaSm, { marginTop: -space.md }]}>
        {CADENCE_SHORT[cadence]} · {cadenceTail(cadenceState(lastAt, cadence))}
      </Text>

      {/* -------------------------------------------------------------- orb */}
      {/*
        A box wider than the orb, and this one does not clip.

        The orb itself has to clip, because the colour field inside it is
        oversized and rotating and would otherwise spill out as a turning
        diamond. But particles that clip cannot scatter: they reach the rim
        and vanish. So the clip stops at the circle, and the particle layer
        is a sibling of it inside this larger box, free to travel OUT points
        past the edge before it fades.
      */}
      <View
        style={{
          width: ORB_BOX,
          height: ORB_BOX,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Pressable
          onPress={press}
          accessibilityRole="button"
          accessibilityLabel="Add a check-in"
          style={({ pressed }) => ({
            width: ORB,
            height: ORB,
            alignItems: "center",
            justifyContent: "center",
            transform: [{ scale: pressed ? 0.985 : 1 }],
          })}
        >
          <GrainOrb burst={burst} />

          {/*
            The whole orb is the button, so there is no button in it.

            This was a pill: a filled, rounded, bordered control in the
            middle of the orb, which said the PILL was the target and the
            orb was decoration behind it. The opposite is true. The
            Pressable has always been the full 236pt disc, and a control
            drawn inside a control only tells people to aim for the small
            one.

            Then it was live text in the UI font, which was no better: the
            orb is particles and the words were vector glyphs with hard
            edges, so they read as a caption laid over a picture rather
            than as part of it.

            It is a point cloud now, generated the same way the orb was
            and keyed to the same two teals; see mkword.js. On arrival the
            dots gather: the words come in a fifth over size and settle,
            which is as close to particles converging as this gets without
            animating every one of them. 680 animated nodes measured 1.2fps
            under react-native-web earlier in this branch.
          */}
          <Animated.View
            style={{
              /*
                Leaves with the particles rather than sitting there as they
                go. On its own node, because the gather below drives a
                second value and react-native-web hands a node's property
                to whichever animation started last.
              */
              opacity: burst.interpolate({
                inputRange: [0, 0.4],
                outputRange: [1, 0],
                extrapolate: "clamp",
              }),
            }}
          >
            <Animated.View style={{ opacity: gather }}>
              <Animated.Image
                source={CHECK_WORD}
                resizeMode="contain"
                style={{
                  width: WORD_W,
                  height: WORD_W / WORD_RATIO,
                  transform: [
                    { scale: gather.interpolate({ inputRange: [0, 1], outputRange: [1.2, 1] }) },
                  ],
                }}
              />
            </Animated.View>
          </Animated.View>
        </Pressable>

        {/*
          There is no separate particle layer any more. There used to be
          three plates of dust thrown over the top of a solid orb, because
          a solid orb has nothing of its own to scatter. The orb IS
          particles now, so the burst scales the cloud itself and what
          flies apart is the thing you were looking at.
        */}
      </View>
    </View>
  );
}

/*
  The line under the orb: a fact, not a score.

  It was a pill reading "1 CHECK-IN · 2 DAYS AGO": 12px capitals, tracked,
  joined with a middle dot, in a tinted capsule. Every part of that is a
  tell -- the capsule, the capitals, the dot-chain -- and the information
  is a sentence anyway, so it is now written as one. The part you came to
  read, how long ago, carries the weight.
*/
export function CheckinCount({ total, lastAt }: { total: number; lastAt: string | null }) {
  if (total === 0) return null;

  const days = lastAt === null ? null : daysAgo(lastAt);
  const when =
    days === null ? null : days === 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
  const lead = total === 1 ? "Checked in once" : `Checked in ${total} times`;
  const joiner = total === 1 ? ", " : ", most recently ";

  return (
    <Text
      style={{ alignSelf: "center", textAlign: "center", fontFamily: font.regular, fontSize: 15, color: colors.ink3 }}
    >
      {lead}
      {when !== null && (
        <>
          {joiner}
          <Text style={{ fontFamily: font.medium, color: colors.ink }}>{when}</Text>
        </>
      )}
    </Text>
  );
}
