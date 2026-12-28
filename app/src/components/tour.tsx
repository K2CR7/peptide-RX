/*
The guided tour.

Three pieces:
  - TourProvider   holds which stop is live and where its target sits
  - TourTarget     wraps a real element and reports its on-screen box
  - TourOverlay    draws the scrim, the cutout, the pointer and the caption

The scrim is four rectangles around the target rather than an SVG mask. A
mask would be tidier on paper, but four plain Views measure and reflow
predictably on both native and react-native-web, and this has to be correct
on every screen size rather than elegant on one.

The cutout is a hole in the dimming, not a copy of the element: the real
control stays where it is and stays tappable. That matters at the Stack stop,
where the user adds an actual peptide rather than miming it.
*/
import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
  type ReactNode,
} from "react";
import { Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "./primitives";
import { DUR, Fade } from "./motion";
import { colors, radii, space, type } from "../theme";

export interface TourStop {
  id: string;
  /** Tab this stop lives on; the tour switches there before showing it. */
  tab: "Today" | "Stack" | "Progress" | "Fuel" | "Care";
  title: string;
  body: string;
  /**
   * When set, Next is withheld until `notifyAction(id)` fires — used for the
   * one stop where the user does the real thing rather than reading about it.
   */
  requiresAction?: boolean;
  actionHint?: string;
  /**
   * Set when this stop's target is CONDITIONALLY RENDERED, and the stop is
   * therefore meaningless when the condition is false. The Stack calendar
   * only exists once there is a stack: a user who skips the add step and
   * then meets a step that highlights nothing gets a flat dark screen and
   * a caption describing furniture that is not there.
   */
  skipIfMissing?: boolean;
}

interface Box { x: number; y: number; width: number; height: number }

interface TourValue {
  activeId: string | null;
  register: (id: string, box: Box | null) => void;
  notifyAction: (id: string) => void;
}

const TourCtx = createContext<TourValue>({
  activeId: null,
  register: () => {},
  notifyAction: () => {},
});

export function useTour() {
  return useContext(TourCtx);
}

export function TourProvider({
  stops, onFinish, onTabChange, children,
}: {
  stops: TourStop[];
  onFinish: () => void;
  onTabChange: (tab: TourStop["tab"]) => void;
  children: ReactNode;
}) {
  const [index, setIndex] = useState(0);
  const [boxes, setBoxes] = useState<Record<string, Box | null>>({});
  const [actionDone, setActionDone] = useState<Record<string, boolean>>({});

  // Targets report window coordinates, but the overlay's absolutely-positioned
  // panes are laid out inside THIS view. On the web those differ by the whole
  // offset of the phone frame, so without subtracting this origin the cutout
  // lands far outside the visible area and the screen just goes uniformly
  // dark — the highlight silently never appears.
  const rootRef = useRef<View>(null);
  const [origin, setOrigin] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const measureRoot = useCallback(() => {
    rootRef.current?.measureInWindow((x, y) => {
      setOrigin((prev) => (prev.x === x && prev.y === y ? prev : { x, y }));
    });
  }, []);

  const stop = stops[index];
  const activeId = stop?.id ?? null;

  const register = useCallback((id: string, box: Box | null) => {
    setBoxes((prev) => {
      const old = prev[id];
      if (old && box && old.x === box.x && old.y === box.y && old.width === box.width && old.height === box.height) {
        return prev; // unchanged — don't churn state on every re-measure
      }
      return { ...prev, [id]: box };
    });
  }, []);

  const notifyAction = useCallback((id: string) => {
    setActionDone((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
  }, []);

  // Move to the right tab whenever the stop changes, and re-measure the root
  // once layout has settled — a tab change can shift it.
  useEffect(() => {
    if (!stop) return;
    onTabChange(stop.tab);
    const t = setTimeout(measureRoot, 180);
    return () => clearTimeout(t);
  }, [stop, onTabChange, measureRoot]);

  /*
    A conditional stop that found nothing steps aside.

    `box` being null is a legitimate transient -- the target measures a
    frame or two after the tab switch -- so this cannot fire on the first
    render. It waits past the 180ms re-measure above, reads the boxes
    through a ref so that waiting does not re-arm the timer on every
    unrelated state change, and only then gives up. The guard re-checks
    that the same stop is still live, because a tab change or a fast Next
    can land inside the delay.

    If the missing stop is the LAST one, the tour is finished rather than
    silently unmounted: letting `index` run past the end would hide the
    overlay without ever writing tourCompleted, and the whole tour would
    replay on the next launch.
  */
  const boxesRef = useRef(boxes);
  boxesRef.current = boxes;

  useEffect(() => {
    if (!stop?.skipIfMissing) return;
    const t = setTimeout(() => {
      if (boxesRef.current[stop.id]) return;
      setIndex((i) => {
        if (stops[i]?.id !== stop.id) return i;
        if (i + 1 >= stops.length) {
          onFinish();
          return i;
        }
        return i + 1;
      });
    }, 700);
    return () => clearTimeout(t);
  }, [stop, stops, onFinish]);

  // A gated stop releases itself once the real action lands.
  useEffect(() => {
    if (stop?.requiresAction && actionDone[stop.id]) {
      const t = setTimeout(() => setIndex((i) => i + 1), 650);
      return () => clearTimeout(t);
    }
  }, [stop, actionDone]);

  const value = useMemo(() => ({ activeId, register, notifyAction }), [activeId, register, notifyAction]);

  const raw = stop ? boxes[stop.id] ?? null : null;
  const box: Box | null = raw
    ? { ...raw, x: raw.x - origin.x, y: raw.y - origin.y }
    : null;

  return (
    <TourCtx.Provider value={value}>
      <View ref={rootRef} collapsable={false} onLayout={measureRoot} style={{ flex: 1 }}>
        {children}
      </View>
      {stop && (
        <TourOverlay
          stop={stop}
          box={box}
          index={index}
          total={stops.length}
          waiting={!!stop.requiresAction && !actionDone[stop.id]}
          onNext={() => (index + 1 >= stops.length ? onFinish() : setIndex(index + 1))}
          onSkip={onFinish}
        />
      )}
    </TourCtx.Provider>
  );
}

/**
 * Wraps a real element so the tour can find it. Re-measures when the active
 * stop changes, since layout shifts as tabs switch.
 */
export function TourTarget({ id, children, style }: { id: string; children: ReactNode; style?: object }) {
  const ref = useRef<View>(null);
  const { register, activeId } = useTour();

  const measure = useCallback(() => {
    const node = ref.current;
    if (!node) return;
    node.measureInWindow((x, y, width, height) => {
      if (width > 0 && height > 0) register(id, { x, y, width, height });
    });
  }, [id, register]);

  useEffect(() => {
    if (activeId !== id) return;
    // One frame for layout to settle after a tab change, then measure.
    const t = setTimeout(measure, 180);
    return () => clearTimeout(t);
  }, [activeId, id, measure]);

  return (
    <View ref={ref} collapsable={false} onLayout={measure} style={style}>
      {children}
    </View>
  );
}

const PAD = 8;

function TourOverlay({
  stop, box, index, total, waiting, onNext, onSkip,
}: {
  stop: TourStop;
  box: Box | null;
  index: number;
  total: number;
  waiting: boolean;
  onNext: () => void;
  onSkip: () => void;
}) {
  /*
    THE OVERLAY MEASURES ITSELF. It must not ask the window how tall it is.

    This is the second time this exact mistake has been made in this app --
    the body diagram hit it first and the note there says the same thing.
    On the web this app renders inside a fixed-width phone frame, and
    useWindowDimensions reports the BROWSER WINDOW, which is taller than
    the frame by however much desk space is around it.

    Every number below is in frame coordinates: `box` arrives in window
    coordinates and TourProvider subtracts the frame origin before handing
    it over. Mixing a frame-space `hole` with a window-space `height` is
    what broke the tour. With a 931pt frame inside a 1200pt window, the
    first stop highlights the whole body diagram, `roomBelow` computes as
    345 against the window instead of 76 against the frame, the card is
    therefore placed BELOW a target that reaches nearly to the bottom of
    the frame, and the clamp that should have caught it is itself measured
    against the window and does not fire. The card lands at y 834 of a 931
    frame: the step counter peeks over the bottom edge and Next and Skip
    are off the screen entirely. The tour cannot be advanced or dismissed,
    which is where it was stuck.

    The outer View is absolutely positioned to all four edges of the frame,
    so its own onLayout IS the frame. The window is kept only as the value
    to use on the first paint, before that layout has happened.
  */
  const win = useWindowDimensions();
  const [frame, setFrame] = useState({ w: 0, h: 0 });
  const height = frame.h || win.height;
  const insets = useSafeAreaInsets();
  /*
    The card measures itself.

    Its placement used to be clamped with `height - 280`, a guess at how
    tall it is. It is not 280: there is a step counter, a title, a body of
    arbitrary length, sometimes an action hint, a Next button and a Skip
    button, inside space.xl padding. On most steps that comes to well over
    three hundred points, so the clamp let the bottom of the card -- which
    is where both buttons are -- hang off the end of the screen. The tour
    became unfinishable at exactly the moment it asked you to press Next.

    One measured number replaces the guess, and the same clamp then works
    for a card placed above the highlight as well, which previously had no
    clamp at all and could be pushed off the top by a target near it.

    That alone did NOT unstick the tour, and the note here used to claim it
    had. The clamp was correct and was fed the browser window's height, so
    on the web it had nothing to clamp against -- see the long note at the
    top of this component. Measuring the card was necessary and was not
    sufficient; both boxes had to be real.
  */

  const [cardH, setCardH] = useState(0);

  const hole = box
    ? {
        x: Math.max(0, box.x - PAD),
        y: Math.max(0, box.y - PAD),
        width: box.width + PAD * 2,
        height: box.height + PAD * 2,
      }
    : null;

  /*
    Which side the card goes on. The test asks whether the card FITS below
    the highlight, using its measured height -- it used to ask whether 260
    points were free, which is the same hardcoded guess that the clamp was
    already fixed for, left behind in the one place that chooses between
    the two placements. A card 340 tall with 300 points of room below it
    passed that test and then had to be dragged back up by the clamp, so
    it sat over the thing it was pointing at.
  */
  const below = hole ? hole.y + hole.height : height * 0.4;
  const roomBelow = height - below - insets.bottom - space.md;
  const captionBelow = !hole || roomBelow >= (cardH || 300) + space.xl;

  const scrim = colors.scrimStrong;

  return (
    <View
      onLayout={(e) => {
        const { width: w, height: h } = e.nativeEvent.layout;
        setFrame((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
      }}
      style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
      pointerEvents="box-none"
    >
      {/* Four panes around the cutout. Each swallows taps; the hole does not
          exist as a view at all, so the real control underneath stays live. */}
      {hole ? (
        <>
          <Pressable style={{ position: "absolute", left: 0, right: 0, top: 0, height: hole.y, backgroundColor: scrim }} />
          <Pressable style={{ position: "absolute", left: 0, right: 0, top: hole.y + hole.height, bottom: 0, backgroundColor: scrim }} />
          <Pressable style={{ position: "absolute", left: 0, width: hole.x, top: hole.y, height: hole.height, backgroundColor: scrim }} />
          <Pressable style={{ position: "absolute", left: hole.x + hole.width, right: 0, top: hole.y, height: hole.height, backgroundColor: scrim }} />
          {/* Ring around the live element. */}
          <View
            pointerEvents="none"
            style={{
              position: "absolute",
              left: hole.x,
              top: hole.y,
              width: hole.width,
              height: hole.height,
              borderRadius: radii.md,
              borderWidth: 1.5,
              borderColor: colors.signalInk,
            }}
          />
        </>
      ) : (
        <Pressable style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: scrim }} />
      )}

      {/* Caption */}
      <View
        pointerEvents="box-none"
        // The container wraps the card exactly, so its height is the card's.
        onLayout={(e) => setCardH(e.nativeEvent.layout.height)}
        style={{
          position: "absolute",
          left: space.xl,
          right: space.xl,
          top: (() => {
            // Both placements resolve to a top, so one clamp covers both.
            const tall = cardH || 300;
            const first = insets.top + space.md;
            const last = height - insets.bottom - space.md - tall;
            const wanted = captionBelow
              ? below + space.xl
              : (hole?.y ?? height) - space.xl - tall;
            return Math.max(first, Math.min(wanted, Math.max(first, last)));
          })(),
        }}
      >
        <Fade
          key={stop.id}
          duration={DUR.enter}
          style={{
            backgroundColor: colors.panel,
            borderWidth: 1,
            borderColor: colors.edge,
            borderRadius: radii.lg,
            padding: space.xl,
            gap: space.sm,
            // Never taller than the frame it has to fit inside. On the card
            // rather than on the wrapper, so the wrapper still reports the
            // card's real height to setCardH and the placement above stays
            // honest about what it is placing.
            maxHeight: height - insets.top - insets.bottom - space.md * 2,
          }}
        >
          {/*
            THE PROSE SCROLLS; THE BUTTONS DO NOT.

            Clamping the card's height is only half a fix: a View clips its
            overflow, so on a short screen a long step would simply have had
            its bottom cut off -- and the bottom is where Next and Skip
            live, which is the failure being fixed. Putting the text in a
            shrinkable scroller makes the two controls structurally
            impossible to push off the card, whatever the copy says and
            however little room the step is given.
          */}
          <ScrollView
            style={{ flexShrink: 1 }}
            contentContainerStyle={{ gap: space.sm }}
            showsVerticalScrollIndicator={false}
          >
            <Text style={type.label}>
              {index + 1} of {total}
            </Text>
            <Text style={type.heading}>{stop.title}</Text>
            <Text style={type.bodySm}>{stop.body}</Text>

            {/* A gated stop invites the real action, but Next is always
                there. Withholding it entirely made the tour feel stuck when
                the thing being asked for wasn't obvious. */}
            {waiting && (
              <Text style={[type.bodySm, { color: colors.signalInk, marginTop: space.sm }]}>
                {stop.actionHint ?? "The tour continues once you do."}
              </Text>
            )}
          </ScrollView>

          <Button
            label={index + 1 >= total ? "Finish" : waiting ? "Skip this step" : "Next"}
            variant={waiting ? "secondary" : "primary"}
            onPress={onNext}
            size="sm"
            style={{ marginTop: space.sm }}
          />

          <Button label="Skip tour" variant="quiet" size="sm" onPress={onSkip} />
        </Fade>
      </View>

      {/* Keep the caption clear of the home indicator. */}
      <View pointerEvents="none" style={{ height: insets.bottom }} />
    </View>
  );
}
