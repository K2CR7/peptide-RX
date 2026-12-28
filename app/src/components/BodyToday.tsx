/*
The body, as the screen.

What this replaces: a progress ring, a checklist and a small read-only body
diagram stacked down a column. Everything on that page except the diagram is
something any habit tracker has, and the diagram — the one thing a notes app
cannot do — was the last thing on it. This inverts that. The body is the
interface: you log a dose by touching the place on yourself it went.

WHY THAT IS THE RIGHT CONTROL, and not just a bigger picture. The question
rotation asks is spatial — which part of me have I not used lately — and the
answer was previously delivered as a list of place names, which makes the
reader rebuild the body in their head before they can answer it. Drawing it
answers it by being looked at. Making it tappable means the act of recording
and the act of reading the record happen in the same place, so the record
stays accurate for the same reason it stays legible.

PICK THE DOSE, THEN THE PLACE. The list under the figure is every dose still
owed today; tapping one outlines the places that dose may go and fades the
rest, and only an outlined place can then be tapped. That ordering is the
whole route guard made visible — an intramuscular peptide cannot be pinned
into the abdomen because, with it chosen, the abdomen is not a target.

SELECT, THEN CONFIRM. Tapping an outlined place rings it and opens a card
naming it; the dose is written by a button in that card. A single tap would
be faster and would also mean a slipped thumb silently writes a medical
record claiming a drug went into a part of the body it did not go into.
There is no undo on this screen, and the extra tap is paid once per dose.

THE MARKS, separated by shape as well as weight, per the measured limit in
theme.ts — amber and red are 2.2 ΔE apart under deuteranopia, so nothing in
this app may carry state in colour alone:

  halo + filled disc   injected today
  solid open ring      this dose may go here
  dashed open ring     and this is where its rotation is due
  small teal dot       a place, nothing logged in it today
  faded                not for the dose you picked

Recency is NOT on the figure; see the long note on the resting mark below
for the measurement that took it off. The exact interval is in the card you
get by tapping a place.

FIXED SITES ARE DRAWN TOO. Oral and nasal peptides used to log a null site
and appear nowhere, which quietly made the figure a picture of only part of
the protocol — 3 of the 18 reference peptides. They now pin to the mouth and
the nose, marked `fixed` in injectionSites.ts so that none of the rotation
machinery makes claims about them: no recommendation, no recovery shading,
and a repeat dose draws a count rather than the repeat-use warning ring,
because three oral doses in a day is the schedule working, not a problem.

ONE FIGURE, EVERY ROUTE IN THE STACK. It used to draw a single rotating
route and switch between them, which meant the newest peptide silently owned
the body and the other two had sites you could not reach. The marks are now
the union of every route, deduped by place — the thigh is one place whether
it is being used subcutaneously or intramuscularly — and the rotation
counting stays per route underneath, so merging the DRAWING never merges the
cycles. Which of those places is live at any moment is decided by the dose
you picked, not by which peptide was added last.

THE ROWS ARE THE PARALLEL PATH. Tap targets on a diagram are poor for screen
readers, and this is the only control for an action that matters, so every
outstanding dose is also a labelled row under the figure. Choosing a row
outlines where it may go, and for a one-place route opens its Log card.
*/
import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Platform, Pressable, Text, View } from "react-native";
import type { ViewStyle } from "react-native";
import Svg, { Circle, G, Text as SvgLabel } from "react-native-svg";
import { BodyCloud } from "./BodyCloud";
import { CheckMark } from "./icons";
import { Button } from "./primitives";
import { RouteMark } from "./RouteIcons";
import { EASE, useReduceMotion } from "./motion";
import type { BodyView, InjectionSite, RouteKey } from "../lib/injectionSites";
import { ROUTE_SITES } from "../lib/injectionSites";
import { colors, font, radii, space, type } from "../theme";

/** The space every site coordinate in injectionSites.ts is measured in. */
const VB_W = 200;
const VB_H = 360;

/*
  The figure now takes the page rather than a slot in a column, so it is
  fitted to whatever box it is given and capped only so that a tablet or a
  wide browser window does not draw a two-foot person.
*/
const MAX_FIGURE = 560;

/*
  THE TOUCH TARGETS ARE DERIVED FROM THE DRAWING, not fixed.

  The binding constraint is the closest pair of sites on the figure: the
  upper and lower abdominal zones, 24 viewBox units apart. Two targets wider
  than the gap between their centres overlap, and a tap that lands on the
  WRONG site is worse here than a tap that lands on nothing -- it writes a
  medical record saying a drug went somewhere it did not.

  The old figure was pinned at 240px wide, so that gap was always 28.8px and
  the target could be the constant 30 it was written as. Now the figure
  grows, the gap grows with it, and the targets grow too: at a 340px figure
  the same pair sits 41px apart and the target can be a comfortable 41
  rather than a cramped 30. That is most of the benefit of giving the body
  the page -- it is not just bigger, it is easier to hit correctly.

  The floor is 28, below which nothing is reliably tappable; the ceiling is
  Apple's 44, past which a target is just swallowing its neighbours' space.
*/
const SITE_GAP_VB = 24;
const HEAD_GAP_VB = 9;
const clamp = (lo: number, hi: number, v: number) => Math.max(lo, Math.min(hi, v));

/*
  The head is the hard case and still is. The nose and the mouth sit 9
  viewBox units apart, so even on a 340px figure that is 15px between
  centres -- two targets that do not overlap would be 15px wide, which is
  not a target.

  So they overlap, deliberately, and the honest position has not changed:
  the head is too small to pin reliably by touch, so choosing an oral or
  nasal dose's row opens its card without a tap on the head. What HAS changed is that
  the bigger figure roughly doubles the usable size of both, which takes
  this from unusable to awkward.
*/

const VIEWS: BodyView[] = ["front", "back"];

/*
  WHY THERE IS NO ROUTE KEY ON THE FIGURE ANY MORE.

  The version before this one coloured and re-shaped every mark by what
  kind of tissue it was -- teal circle subcutaneous, amber square muscle,
  slate diamond either -- with a key underneath saying which peptides sat
  under which glyph. It was accurate and it was unreadable: twelve marks in
  three shapes and three colours, and the actual question ("where does THIS
  dose go") still had to be answered by cross-referencing a key.

  So the figure went back to one kind of mark, and the route lives in the
  INTERACTION instead. You pick the dose you are about to give from the list
  underneath, and the places it may go are outlined on the body. Everywhere
  it may not go fades. That says the same thing the glyphs said -- this
  peptide is intramuscular, these six places are muscle -- without asking
  anyone to hold a legend in their head, and it makes the wrong site
  unpickable rather than merely differently shaped.
*/
/** Stable empty array, so a site with nothing logged does not remount its
    mark on every render of the parent. */
const EMPTY: readonly string[] = [];

export interface PendingDose {
  stackItemId: string;
  name: string;
  routeKey: RouteKey;
}

interface Props {
  /** Every site drawn on this figure: one rotating route, plus any fixed. */
  sites: InjectionSite[];
  /** How many times each site id was used today. */
  usedToday: Record<string, number>;
  /** Peptide names logged at each site today, deduped. */
  loggedBy: Record<string, string[]>;
  /** Days since each site was last used. Absent means never. */
  daysSince: Map<string, number>;
  /** Where each peptide that still owes a dose should go next. */
  nexts: { stackItemId: string; name: string; site: InjectionSite }[];
  done: number;
  due: number;
  /** Outstanding doses, deduped by item, for the confirm bar. */
  pending: PendingDose[];
  onLog: (stackItemId: string, site: string) => void;
}

export function BodyToday({
  sites,
  usedToday,
  loggedBy,
  daysSince,
  nexts,
  done,
  due,
  pending,
  onLog,
}: Props) {
  /*
    Measured, not assumed. The sibling week grid learned this the expensive
    way: it sized itself from a hardcoded 390, which is one specific iPhone,
    and silently clipped days off everything narrower. On web this app
    renders inside a fixed-width phone frame, so useWindowDimensions is the
    browser window and has nothing to do with how much room this panel has.
  */
  const [slot, setSlot] = useState({ w: 0, h: 0 });
  const [selected, setSelected] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  /*
    WHICH DOSE YOU ARE ABOUT TO GIVE, or null for "just reading the
    figure". This is the one piece of state that makes the body a control
    for a specific injection rather than a chart of all of them.
  */
  const [picked, setPicked] = useState<string | null>(null);

  const shownViews = useMemo(
    () => VIEWS.filter((v) => sites.some((s) => s.view === v)),
    [sites],
  );

  /*
    Open on the side today is happening on, so a glute protocol does not
    present a blank abdomen and make the user find the toggle to see their
    own data. Preference order: where the rotation says to go next, then
    where something was logged today, then the front.
  */
  const autoView: BodyView = useMemo(() => {
    const next = nexts[0]?.site;
    if (next) return next.view;
    const hit = sites.find((s) => (usedToday[s.id] ?? 0) > 0);
    if (hit) return hit.view;
    return shownViews[0] ?? "front";
  }, [nexts, sites, usedToday, shownViews]);

  const [view, setView] = useState<BodyView>(autoView);

  /*
    Logs arrive a tick after mount, so the first auto-pick is computed
    against an empty history and can land on the wrong side. Re-sync until
    the user works the toggle themselves — the same fix the picker carries.
  */
  useEffect(() => {
    if (!touched) setView(autoView);
  }, [autoView, touched]);

  /*
    Fitted to the BOX, not to the width.

    The body owns the page now, so the binding dimension is usually the
    height left between the strip at the top and the caption at the bottom.
    Fitting to width alone would run the feet off the bottom of any short
    screen, and the previous version could not hit that case because it was
    capped at 240 and always had room.
  */
  const fit = Math.min(slot.w, (slot.h * VB_W) / VB_H);
  const figureW = slot.w > 0 && slot.h > 0 ? Math.min(MAX_FIGURE, fit) : 0;
  const figureH = (figureW / VB_W) * VB_H;
  const scale = figureW / VB_W;

  /* See SITE_GAP_VB: the targets are a function of how big the drawing
     actually came out, so they can never grow past the gap between the
     sites they sit on. */
  const touch = clamp(28, 44, SITE_GAP_VB * scale);
  const touchFixed = clamp(18, 30, HEAD_GAP_VB * scale * 1.6);
  const hit = (s: InjectionSite) => (s.kind === "fixed" ? touchFixed : touch);

  const selectedSite = sites.find((s) => s.id === selected) ?? null;

  const pickedDose = pending.find((p) => p.stackItemId === picked) ?? null;

  /*
    THE OUTLINED PLACES: where the picked dose may actually go.

    Null when nothing is picked, which is not the same as empty -- null
    means "no dose chosen, every mark reads normally" and empty would mean
    "chosen, and nowhere will take it". The whole figure carries the union
    of every route in the stack, so without this a tap on the abdomen could
    offer an intramuscular peptide; with it that site is not even drawn as
    available, and its touch target is gone.
  */
  const allowed = useMemo(() => {
    if (!pickedDose) return null;
    return new Set(ROUTE_SITES[pickedDose.routeKey].map((s) => s.id));
  }, [pickedDose]);

  /*
    Choosing a dose also turns the figure round for it. An intramuscular
    peptide whose rotation is due at a glute, picked while the front is
    showing, would otherwise outline nothing at all and look broken. Only
    when the current side has none of its places -- if the side already
    works, it is left alone.
  */
  const choose = (p: PendingDose) => {
    const to = picked === p.stackItemId ? null : p.stackItemId;
    setPicked(to);
    setSelected(null);
    if (!to) return;
    const mine = ROUTE_SITES[p.routeKey];
    /*
      A route with one place (oral, nasal) has nothing to choose, and its
      place is the hardest thing on the figure to hit: the mouth and nose
      targets overlap. So choosing the row opens its Log card straight
      away. This is what the removed list picker used to be the only
      reliable path for.
    */
    if (mine.length === 1) setSelected(mine[0].id);
    if (mine.some((s) => s.view === view)) return;
    const other = mine[0];
    if (!other) return;
    setTouched(true);
    setView(other.view);
  };

  /* A dose logged out from under the selection -- from the list, or from
     the confirm card -- leaves nothing to outline. */
  useEffect(() => {
    if (picked && !pending.some((p) => p.stackItemId === picked)) setPicked(null);
  }, [pending, picked]);

  /*
    Several peptides can point at the same spot. One ring per PLACE -- and
    once a dose is picked, only ITS recommendation, because a ring on
    another peptide's next site while this one's places are outlined is the
    figure pointing two ways at once.
  */
  const nextIds = useMemo(
    () =>
      new Set(
        (picked ? nexts.filter((n) => n.stackItemId === picked) : nexts).map(
          (n) => n.site.id,
        ),
      ),
    [nexts, picked],
  );

  /*
    TODAY'S DOSES AS A NUMBERED KEY, which is the fix for the worst thing
    on this screen.

    Each logged site used to carry the peptide's name on the figure beside
    it. On a stack of one that looks great. On a real stack it collides:
    the names are placed at a fixed offset with no idea what else is
    nearby, so "Retatrutide" ran straight across two neighbouring badges
    and "GHK-Cu" was overprinted by one, losing its first letter. The chart
    was drawing over its own data.

    Laying out labels that dodge each other is a genuinely hard problem and
    the wrong one to solve here, because the body has no empty space to
    push them into -- the sites are clustered exactly where the drawing is
    busiest. So the figure keeps a small number in each logged mark, and
    the names move to a key underneath where they have a whole line each.
    Numbers never overlap, and the mapping stays unambiguous.
  */
  const legend = useMemo(
    () =>
      sites
        .filter((s) => (loggedBy[s.id] ?? []).length > 0)
        .map((site, i) => ({ site, n: i + 1, names: loggedBy[site.id] ?? EMPTY })),
    [sites, loggedBy],
  );
  const markNo = useMemo(() => new Map(legend.map((l) => [l.site.id, l.n])), [legend]);

  /* The places on the side being shown that the picked dose can use. Drives
     the caption: with an IM dose picked and the front showing, the honest
     line is that there is nothing here, not which way round the figure is. */
  const here = useMemo(
    () => sites.filter((s) => s.view === view && (allowed === null || allowed.has(s.id))),
    [sites, view, allowed],
  );

  /*
    Only the peptides that can actually go in the tapped spot. Tapping the
    mouth must not offer to log a subcutaneous peptide there, and tapping an
    abdominal site must not offer an oral one — the figure carries more than
    one route's sites, so this filter is what keeps that honest.
  */
  const offers = useMemo(() => {
    if (!selectedSite) return [];
    const fits = pending.filter((p) =>
      ROUTE_SITES[p.routeKey].some((s) => s.id === selectedSite.id),
    );
    /* With a dose picked the card is about that dose and nothing else, so
       a site two peptides share does not reopen the choice you just made. */
    return picked ? fits.filter((p) => p.stackItemId === picked) : fits;
  }, [pending, selectedSite, picked]);

  return (
    <View style={{ flex: 1, gap: space.sm }}>
      {/*
        THE HEADER IS GONE, and with it the progress ring.

        It read "Injection sites / 0 of 3 logged" over a 56px gauge, which is
        a heading and a second rendering of one integer, stacked above the
        thing they describe. On a page whose entire job is the figure, that
        is two rows of furniture between the reader and the subject. The
        count moved into the caption under the body, where it is read in the
        same glance as the view it belongs to, and the ring went altogether:
        a gauge for "0 of 3" is a picture of a number already written next
        to it.
      */}
      {/*
        BOTH SIDES, ALWAYS, even when this peptide pins nothing on one of
        them.

        The toggle used to appear only when the drawn set spanned both
        views, which meant it came and went as you switched peptide: a
        control that is sometimes there is a control you stop looking for,
        and its absence was also the reason a glute route could be
        completely unreachable. A Back button that leads to a clean back is
        a smaller surprise than a Back button that is not there.
      */}
      <View style={{ flexDirection: "row", alignSelf: "center", gap: space.xs }}>
        {VIEWS.map((v) => {
          const on = v === view;
          return (
            <Pressable
              key={v}
              onPress={() => {
                setTouched(true);
                setView(v);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={v === "front" ? "Front view" : "Back view"}
              style={({ pressed }) => ({
                minHeight: 36,
                paddingHorizontal: 18,
                justifyContent: "center",
                borderRadius: radii.md,
                borderWidth: 1,
                borderColor: on ? colors.signalDim : colors.hairline,
                backgroundColor: on ? colors.signalFaint : "transparent",
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <Text
                style={{
                  fontFamily: font.semibold,
                  fontSize: 13,
                  letterSpacing: 0.3,
                  color: on ? colors.signalInk : colors.ink3,
                }}
              >
                {v === "front" ? "Front" : "Back"}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Nothing is drawn until the box has been measured once. A figure at
          width 0 is not a cheap frame, it is a frame with the wrong answer
          in it. */}
      {/*
        The figure takes every pixel left over. Measuring the SLOT rather
        than the component means the fit responds to whatever is open below
        it -- select a site and the confirm bar appears, the slot shrinks,
        and the body scales down to keep its feet on the page instead of
        being pushed off it.
      */}
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          /* Out through the screen's 20pt gutter. The body is the subject
             of this tab rather than one more card on it, so it gets the
             whole width of the phone and the text around it keeps the
             margin. */
          marginHorizontal: -space.xl,
        }}
        onLayout={(e) =>
          setSlot({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })
        }
      >
        {/*
          TAP ANYWHERE ELSE TO PUT IT AWAY.

          Behind everything in the slot, so it only catches what nothing
          else wanted: the site overlays sit on top of it and still win, and
          the figure box between them has no press handler, so a tap on an
          empty part of the body falls through to here. That gives the
          popover the dismiss behaviour every popover has, without costing a
          second tap to move from one site to another.
        */}
        {selected !== null && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close site details"
            onPress={() => setSelected(null)}
            style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }}
          />
        )}

        {figureW > 0 && (
          <View style={{ width: figureW, height: figureH }}>
            <Svg width={figureW} height={figureH} viewBox={`0 0 ${VB_W} ${VB_H}`}>
              {/*
                THE FIGURE IS A DOT FIELD, not a contour. See BodyCloud.tsx
                for why, and for why it shimmers in place rather than
                moving: the marks and the touch targets are pinned to these
                coordinates, so a figure that physically vibrated would drag
                its own outline away from them.

                The long note that used to live here measured the contour's
                contrast against the page ground and worried it was 13% too
                faint. That whole problem is gone with the line: a scattered
                dot covers far less ground than a continuous stroke, so the
                cloud is drawn in `colors.edge` -- several steps darker --
                and the old trade-off between the contour and the site dots
                sitting on it no longer exists, because the contour is now
                made of the same kind of thing the marks sit on top of.
              */}
              <BodyCloud view={view} />

              {sites
                .filter((s) => s.view === view)
                .map((site) => (
                  <SiteMark
                    key={site.id}
                    site={site}
                    used={usedToday[site.id] ?? 0}
                    n={markNo.get(site.id)}
                    offered={allowed === null ? null : allowed.has(site.id)}
                    isNext={nextIds.has(site.id)}
                    isSelected={selected === site.id}
                  />
                ))}
            </Svg>

            {/*
              THE DISMISS CATCHER, and why it has to live in here.

              The first attempt put one behind everything in the slot, on
              the theory that a view with no press handler lets the touch
              fall through to it. On the web it does not: hit-testing picks
              the topmost element and the figure box swallowed the click,
              so tapping the body did nothing at all and the card would not
              close.

              So the catcher sits INSIDE the box, directly over the drawing
              and directly under the site targets, which are rendered after
              it and therefore still win. Tap a site: it selects. Tap bare
              body: this closes. Moving from one site to another is still
              one tap, not two.
            */}
            {selected !== null && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close site details"
                onPress={() => setSelected(null)}
                style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0 }}
              />
            )}

            {/*
              Touch targets as views over the drawing rather than press
              handlers on the SVG nodes: they carry their own accessibility
              labels, they are the same size whatever the mark under them
              is drawn at, and they will keep working unchanged when the
              figure becomes raster art.
            */}
            {sites
              .filter((s) => s.view === view)
              .filter((s) => allowed === null || allowed.has(s.id))
              .map((site) => (
                <Pressable
                  key={site.id}
                  onPress={() => setSelected((cur) => (cur === site.id ? null : site.id))}
                  accessibilityRole="button"
                  accessibilityState={{ selected: selected === site.id }}
                  accessibilityLabel={`${site.label}. ${recency(site, usedToday[site.id] ?? 0, daysSince.get(site.id))}`}
                  style={{
                    position: "absolute",
                    left: site.x * scale - hit(site) / 2,
                    top: site.y * scale - hit(site) / 2,
                    width: hit(site),
                    height: hit(site),
                    borderRadius: hit(site) / 2,
                  }}
                />
              ))}
          </View>
        )}

        {/*
          THE CONFIRM CARD, AT THE SITE.

          It used to be a panel in the column under the figure, which
          meant tapping a spot on your thigh moved your eye to the bottom
          of the screen to find out what you had just selected, and then
          back up to check the ring had landed on the right place. The
          card now opens beside the mark, so the name of the site, how
          long since you used it, and the button that writes the dose are
          all in the same look as the thing they are about.

          It is positioned against the SLOT rather than the figure box, so
          it can sit outside the drawing's own width without being clipped,
          and it is clamped to the slot on all four sides -- a card that
          opened half off the screen for sites near the edge of the body
          would be worse than the panel it replaced.
        */}
        {selectedSite && figureW > 0 && (
          <SitePopover
            key={selectedSite.id}
            site={selectedSite}
            slot={slot}
            figureW={figureW}
            figureH={figureH}
            scale={scale}
          >
            {/*
              Name, then when, then what it is. Three lines rather than a
              name and a timestamp jammed onto one baseline, which at this
              card's width wrapped the timestamp under itself.
            */}
            <View style={{ gap: 2 }}>
              <Text style={type.heading}>{selectedSite.label}</Text>
              <Text style={type.meta}>
                {recency(selectedSite, usedToday[selectedSite.id] ?? 0, daysSince.get(selectedSite.id))}
              </Text>
            </View>

            <Text style={type.bodySm}>{selectedSite.desc}</Text>

            {/*
              A plain primary button, one per dose that can go here.

              This was a "glass" button: a translucent teal pane with a lit
              top edge and a shadow, sitting inside a card that is itself
              glass. Glass on glass is the one thing every guideline for the
              material says not to do, and a see-through button is a strange
              way to draw the single control on the card that writes a
              medical record. Solid, full width, the same button as every
              other primary action in the app.
            */}
            {offers.length > 0 ? (
              <View style={{ gap: space.sm }}>
                {offers.map((p) => (
                  <Button
                    key={p.stackItemId}
                    label={`Log ${p.name}`}
                    accessibilityLabel={`Log ${p.name} at ${selectedSite.label}`}
                    onPress={() => {
                      onLog(p.stackItemId, selectedSite.id);
                      setSelected(null);
                      setPicked(null);
                    }}
                  />
                ))}
              </View>
            ) : (
              /* A site with nothing to put in it is still worth tapping —
                 recency is the thing you came to read. Saying why there is no
                 button beats showing a dead one. */
              <Text style={type.meta}>
                {pending.length === 0
                  ? "Everything due today is logged."
                  : "Nothing due today goes here."}
              </Text>
            )}
          </SitePopover>
        )}
      </View>

      {/*
        The caption carries two things that both have to be read WITH the
        figure rather than above it.

        The count comes first because it is the answer to "am I done". It
        used to be a heading over a 56px gauge at the top of the block; it
        is now one line in the place the eye already is, and the gauge is
        gone, because a dial for "0 of 3" is a picture of a number printed
        beside it.

        Then which way round the figure faces, because a marker on the
        user's left arm is drawn on the RIGHT of a front view and on the
        left of a back one. Without that line the diagram is mirrored half
        the time and silently wrong. It shows even when there is no toggle:
        the ambiguity does not come from having two views.
      */}
      {legend.length > 0 && (
        <View style={{ gap: 3, alignSelf: "stretch" }}>
          {legend.map(({ site, n, names }) => (
            <View key={site.id} style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
              <View
                style={{
                  width: 17,
                  height: 17,
                  borderRadius: 9,
                  backgroundColor: colors.signalInk,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text style={{ fontFamily: font.bold, fontSize: 10, color: colors.bg }}>{n}</Text>
              </View>
              <Text style={{ fontFamily: font.semibold, fontSize: 13, color: colors.ink }}>
                {names.join(" + ")}
              </Text>
              <Text style={type.metaSm} numberOfLines={1}>
                {site.label}
              </Text>
            </View>
          ))}
        </View>
      )}

      <View style={{ alignItems: "center", gap: 1 }}>
        <Text style={type.headingSm}>
          {due === 0 ? "Nothing due today" : `${done} of ${due} logged`}
        </Text>

        {/*
          WHERE TO PIN, WRITTEN OUT.

          The dashed ring says where the rotation goes next, and a ring is
          a good way to put the eye somewhere -- but it is a poor way to
          say WHICH PLACE, because reading it means knowing the figure's
          anatomy well enough to name the spot it is sitting on. The user
          who asked for this screen to be fixed described the problem as
          not knowing where to pin while looking straight at the answer.

          So the name goes in the caption rather than on the body. Text on
          the drawing is what produced the label collisions that the key
          numbers exist to clean up; down here it has a whole line and can
          never overprint anything. Only while something is actually
          outstanding: once the day is done this is an instruction to do
          something that does not need doing.
        */}
        {/*
          Each peptide's recommended place is written on its own row in the
          list below, beside the name it belongs to, rather than stacked
          here under a count. This line used to read "Next: Upper Left
          Abdomen" while the key above it said BPC-157 and the abdomen
          belonged to a different peptide entirely -- putting the name and
          the place in the same row is what makes that impossible to say.
        */}
        <Text style={type.metaSm}>
          {here.length === 0
            ? "Nothing on this side"
            : view === "front"
              ? "Front · your left is on the right"
              : "Back · your left is on the left"}
        </Text>

      </View>

      {/*
        WHAT STILL HAS TO GO IN, AND THE CONTROL FOR PUTTING IT THERE.

        One row per outstanding dose: the peptide on the left, the place
        its rotation is due at on the right. Tapping a row picks that dose,
        which outlines every place it may go on the figure and fades the
        rest -- so the route is answered by what lights up rather than by a
        legend of shapes, and the places it must not go stop being
        tappable at all.

        This is also where the recommendation finally sits next to the name
        it belongs to. A row cannot say "BPC-157" and "Upper Left Abdomen"
        about two different peptides, which is exactly what the caption
        under the old figure managed to do.
      */}
      {/*
        THE PICKER ROWS.

        A radio group of solid cards, one per dose still due: the route's
        own icon in a tinted tile, the name, and where its rotation goes
        next. Choosing one is shown three ways at once -- a 1.5px deep-teal
        edge, a teal wash and a check -- so it never rests on colour alone.

        There used to be a "Choose from a list" link under these, which
        opened a second, full-screen site picker for the first dose. It was
        a slower copy of what this block already does, so it is gone.
      */}
      {pending.length > 0 && (
        <View accessibilityRole="radiogroup" style={{ gap: space.sm, alignSelf: "stretch" }}>
          {pending.map((p) => {
            const on = p.stackItemId === picked;
            const where = nexts.find((n) => n.stackItemId === p.stackItemId)?.site;
            return (
              <Pressable
                key={p.stackItemId}
                onPress={() => choose(p)}
                accessibilityRole="radio"
                accessibilityState={{ checked: on, selected: on }}
                accessibilityLabel={
                  on
                    ? `${p.name}, chosen. Available places are outlined on the figure.`
                    : `${p.name}${where ? `. Due at ${where.label}` : ""}`
                }
                style={({ pressed }) => ({
                  flexDirection: "row",
                  alignItems: "center",
                  gap: space.md,
                  minHeight: 60,
                  paddingHorizontal: space.md,
                  paddingVertical: space.sm,
                  borderRadius: radii.xl,
                  borderWidth: on ? 1.5 : 1,
                  borderColor: on ? colors.signalInk : colors.hairline,
                  backgroundColor: on ? colors.signalFaint : colors.panel,
                  transform: [{ scale: pressed ? 0.985 : 1 }],
                })}
              >
                <View
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: radii.lg,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: on ? colors.panel : colors.signalFaint,
                  }}
                >
                  <RouteMark route={p.routeKey} size={22} />
                </View>
                <View style={{ flex: 1, gap: 1 }}>
                  <Text
                    numberOfLines={1}
                    style={{ fontFamily: font.semibold, fontSize: 16, color: colors.ink }}
                  >
                    {p.name}
                  </Text>
                  <Text style={type.meta} numberOfLines={1}>
                    {on ? "Tap an outlined spot" : where ? `Next: ${where.label}` : "Due today"}
                  </Text>
                </View>
                <View
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 11,
                    alignItems: "center",
                    justifyContent: "center",
                    borderWidth: on ? 0 : 1.5,
                    borderColor: colors.edge,
                    backgroundColor: on ? colors.signalInk : "transparent",
                  }}
                >
                  {on && <CheckMark size={13} color={colors.panel} />}
                </View>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

/**
 * How long since this site was used, as the one sentence the bar and the
 * screen reader both need. A fixed site is excluded from recency because
 * "your nose was last used 2 days ago" is not information anyone can act on.
 */
function recency(site: InjectionSite, used: number, days: number | undefined): string {
  if (site.kind === "fixed") {
    return used > 0 ? `${used} today` : "Not taken today";
  }
  if (used > 0) return used > 1 ? `Used ${used}× today` : "Used today";
  if (days === undefined) return "Not used yet";
  if (days === 1) return "Last used yesterday";
  return `Last used ${days} days ago`;
}

/*
  One site.

  Drawn at the coordinates in injectionSites.ts, which are measured against
  the figure in BodyFigure.tsx and are not transferable to another drawing of
  a human being: the set before this one came off a figure with different
  proportions and put the deltoids on the chest and the thigh sites at the
  knees.
*/
/*
  GLASS.

  Expo's blur view is not installed and this app has no native dependency
  budget to spend on one, so the surface is built rather than blurred: a
  translucent white fill, a brighter hairline on top of it, and a wide soft
  shadow. On the page ground that reads as a lit pane of glass lying over
  the figure -- the dots of the body show through it, which is the whole
  effect, and the shadow is what separates it from the field underneath.

  On web the real thing is one line away, so it takes it: backdropFilter is
  a plain CSS property react-native-web passes straight through, and it is
  the browser demo that gets looked at. React Native's style types do not
  know the property, hence the cast -- it is dropped on native, where the
  built surface stands on its own.
*/
/*
  Without a blur behind it the fill has to carry legibility by itself, so
  it is nearly opaque off the web; the edge is the brand ink at low alpha
  rather than white, because a white edge on a pale ground is no edge, and
  the shadow is tinted from ink and kept short.
*/
const GLASS: ViewStyle = {
  backgroundColor: Platform.OS === "web" ? "rgba(255,255,255,0.82)" : "rgba(255,255,255,0.95)",
  borderWidth: 1,
  borderColor: "rgba(37,116,113,0.18)",
  shadowColor: colors.ink,
  shadowOpacity: 0.12,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 6 },
  elevation: 6,
  ...(Platform.OS === "web"
    ? ({ backdropFilter: "blur(14px) saturate(150%)" } as unknown as ViewStyle)
    : null),
};

const CARD_W = 220;

/**
 * The confirm card, opened beside the site it is about.
 *
 * It arrives FROM the mark: it scales up from 92% and slides a few pixels
 * out of the side of the body the site is on, so the card reads as having
 * come out of the thing you touched rather than as having appeared over it.
 * That is the whole of the "fluid" here -- one spring, 220ms, no bounce,
 * because this is a control that writes a medical record and a control that
 * wobbles is a control that looks like a toy.
 *
 * useNativeDriver is TRUE: this is a plain View, not an SVG node, so opacity
 * and transform both run off the JS thread.
 */
function SitePopover({
  site, slot, figureW, figureH, scale, children,
}: {
  site: InjectionSite;
  slot: { w: number; h: number };
  figureW: number;
  figureH: number;
  scale: number;
  children: React.ReactNode;
}) {
  const p = useRef(new Animated.Value(0)).current;
  const reduced = useReduceMotion();
  /*
    The card measures itself.

    Its height depends on the site's description, how many peptides are
    offered and whether any are -- so it is not knowable before layout, and
    the first version guessed a flat 150. A guess that is too low lets the
    bottom of a tall card, which is where the Log buttons are, hang off the
    end of the slot: you tap a site and the one control you came for is not
    on screen. Measuring costs one extra layout pass and makes that
    impossible.
  */
  const [h, setH] = useState(0);

  // Where the mark actually sits inside the slot. The figure is centred in
  // it on both axes, so neither offset can be assumed to be zero.
  const sx = (slot.w - figureW) / 2 + site.x * scale;
  const sy = (slot.h - figureH) / 2 + site.y * scale;

  const w = Math.min(CARD_W, Math.max(140, slot.w - 16));
  const toLeft = sx > slot.w / 2;
  const left = clamp(8, Math.max(8, slot.w - w - 8), toLeft ? sx - 18 - w : sx + 18);

  // Open alongside the mark; if that would run the card off the bottom,
  // hang it from above the mark instead, and only then clamp. Clamping
  // alone would slide a tall card up over the site it describes.
  const tall = h || 150;
  let top = sy - 30;
  if (top + tall > slot.h - 8) top = sy + 30 - tall;
  top = clamp(8, Math.max(8, slot.h - tall - 8), top);

  useEffect(() => {
    p.setValue(reduced ? 1 : 0);
    if (reduced) return;
    const anim = Animated.timing(p, {
      toValue: 1,
      duration: 220,
      easing: EASE,
      useNativeDriver: true,
    });
    anim.start();
    return () => {
      anim.stop();
      p.setValue(1);
    };
  }, [p, reduced]);

  return (
    <Animated.View
      onLayout={(e) => setH(e.nativeEvent.layout.height)}
      style={[
        GLASS,
        {
          position: "absolute",
          left,
          top,
          width: w,
          borderRadius: radii.lg,
          padding: space.md,
          gap: space.sm,
          opacity: p,
          transform: [
            { scale: p.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) },
            {
              translateX: p.interpolate({
                inputRange: [0, 1],
                outputRange: [toLeft ? 10 : -10, 0],
              }),
            },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
/*
  WHERE THE ROTATION GOES NEXT.

  The only OPEN mark on the figure, so it reads against a field of filled
  ones by shape rather than by weight -- it sits on the palest region by
  definition, which is exactly why it cannot be encoded as another shade.

  IT BREATHES, and that needs defending, because this app threw out a
  radiating pulse once already: the streak card had one keyed to milestone
  tiers, and tiers plus a reward animation is a game mechanic whatever the
  palette. This is a different thing. It is not fired by an achievement and
  it does not celebrate anything -- it runs continuously while there is an
  outstanding dose, and it stops the moment the dose is logged. Its job is
  to put the eye on the one site out of sixteen the user is being pointed
  at, on a drawing that otherwise has no focal point. A static dashed ring
  did that job poorly at a glance, which is the only glance this screen
  gets.

  Kept deliberately small: 1.6s each way, two units of travel, and it fades
  rather than flashes. Under reduce-motion it parks mid-cycle and holds, so
  the ring is still drawn at full size and the recommendation is never
  carried by motion alone.

  useNativeDriver is FALSE and must stay false. react-native-svg has no
  native-driver integration at all, so a native-driven value here animates
  nothing on device -- see the note in motion.tsx.
*/
function PulseRing({ x, y }: { x: number; y: number }) {
  const p = useRef(new Animated.Value(0)).current;
  const reduced = useReduceMotion();

  useEffect(() => {
    if (reduced) {
      p.setValue(0.5);
      return;
    }
    p.setValue(0);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(p, {
          toValue: 1,
          duration: 1600,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: false,
        }),
        Animated.timing(p, {
          toValue: 0,
          duration: 1600,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: false,
        }),
      ]),
    );
    loop.start();
    // Park it visible. Never let an unmount mid-flight leave the one mark
    // that says WHERE TO INJECT at opacity 0.
    return () => {
      loop.stop();
      p.setValue(0.5);
    };
  }, [p, reduced]);

  return (
    <AnimatedCircle
      cx={x}
      cy={y}
      r={p.interpolate({ inputRange: [0, 1], outputRange: [9, 11] })}
      fill="none"
      stroke={colors.signalInk}
      strokeWidth={1.75}
      strokeDasharray="3 3"
      opacity={p.interpolate({ inputRange: [0, 1], outputRange: [1, 0.45] })}
    />
  );
}

function SiteMark({
  site,
  offered,
  used,
  n,
  isNext,
  isSelected,
}: {
  site: InjectionSite;
  /*
    Whether the dose being given may go here. NULL means no dose has been
    picked, which is a third state and not a synonym for false: with nothing
    picked every mark is drawn plainly, and with something picked the places
    it cannot go are faded rather than simply left un-outlined.
  */
  offered: boolean | null;
  used: number;
  /** Its place in the key under the figure, if anything was logged here. */
  n: number | undefined;
  isNext: boolean;
  isSelected: boolean;
}) {
  return (
    <G opacity={offered === false ? 0.22 : 1}>
      {used > 0 ? (
        <>
          {/*
            A halo, so a used site reads at the size of a mark rather than
            the size of a dot. It is the signal colour at low alpha, which
            lifts the disc off the contour where a site sits on a limb edge.

            Fixed sites get a smaller one, because they live on the head.
            The torso can carry a 20-unit halo; a head that measures 37
            units across cannot — at body scale the mark swallowed the face,
            and the nose and the mouth sit 8 units apart, so two full-size
            marks on a stack running both a nasal and an oral peptide
            overlapped into a single blob.
          */}
          <Circle
            cx={site.x}
            cy={site.y}
            r={site.kind === "fixed" ? 6.5 : 10}
            fill={colors.signal}
            opacity={0.22}
          />
          <Circle
            cx={site.x}
            cy={site.y}
            r={site.kind === "fixed" ? 4 : 6.5}
            fill={colors.signalInk}
          />

          {/*
            WHICH PEPTIDE WENT HERE -- as a key number, reversed out of the
            disc. See the legend note in the component above for why the
            name itself is not written on the body.
          */}
          {n !== undefined && (
            <SvgLabel
              x={site.x}
              y={site.y + (site.kind === "fixed" ? 2.2 : 3)}
              fontSize={site.kind === "fixed" ? 6 : 8.5}
              fontFamily={font.bold}
              fill={colors.bg}
              textAnchor="middle"
            >
              {n}
            </SvgLabel>
          )}

          {used > 1 &&
            (site.kind === "rotating" ? (
              /*
                Two doses into the same site on the same day is the thing
                rotation exists to prevent, so it gets a drawn difference
                rather than a darker fill: a ring, which survives greyscale.
              */
              <Circle
                cx={site.x}
                cy={site.y}
                r={10.5}
                fill="none"
                stroke={colors.signalInk}
                strokeWidth={1.5}
              />
            ) : (
              /*
                A fixed site has no rotation to violate. Three oral doses in
                a day is the schedule working, so it counts rather than
                warns — the same ring here would be the diagram inventing a
                problem.
              */
              <SvgCount x={site.x + 9} y={site.y} n={used} />
            ))}
        </>
      ) : (
        /*
          EVERY SITE WITH NOTHING IN IT TODAY DRAWS THE SAME MARK. The same
          size, and now the same colour.

          This branch has been cut down twice. It was four geometries: a
          ringed numeral for anything used inside a fortnight, otherwise a
          dot at one of three radii. Those numerals were the same object as
          the key numbers in a logged mark, so the figure carried two
          unrelated numbering systems at once, and the size ramp meant a
          left/right pair drew as two different objects whenever their
          dates straddled a bucket. That went first.

          What was left still did not read, and the reason is measurable.
          Recency was a teal ramp, and its top step -- rampMid, a site used
          in the last two days -- sits 9.44 dE from signalInk, which is the
          colour of a mark that was LOGGED TODAY. At four units across those
          are the same dot. So a figure with one dose in it drew four marks
          that all looked logged, and the user could not tell what they had
          actually done from what they had done on Tuesday.

          Recency is the least important thing this drawing says and it was
          costing the three things that matter. It is gone from the figure.
          It is not gone from the app: the exact interval is written in the
          card you get by tapping a site, and the rotation recommendation --
          which is the only ACTION recency implies -- is drawn as the one
          open ring. Reading a shade and inferring a recommendation was
          always the long way round to a thing the figure already states.

          Three states remain, and no two of them share a shape: a coloured
          glyph is a place you can pin and says what kind, the dashed ring
          is where to pin next, a filled teal disc with a number is what
          you pinned today.

          The glyph is drawn at reduced opacity. At full strength a field
          of saturated marks competes with the one thing on this figure
          that is a RESULT rather than an option, and a diagram where the
          choices shout louder than the record is the wrong way round.
        */
        <G opacity={0.62}>
          <Circle cx={site.x} cy={site.y} r={REST_R(site) + 3.2} fill={colors.bg} />
          <Circle cx={site.x} cy={site.y} r={REST_R(site)} fill={colors.signal} />
        </G>
      )}

      {/*
        AVAILABLE FOR THE DOSE IN HAND.

        An open ring, which is the only unfilled shape on the figure apart
        from the recommendation it deliberately matches: the recommended
        place is the same ring DASHED and breathing, so the set of outlined
        places reads as one family with one member called out. Drawn only
        when a dose is picked, so a figure nobody is pinning from carries no
        rings at all.
      */}
      {offered === true && !isNext && (
        <Circle
          cx={site.x}
          cy={site.y}
          r={site.kind === "fixed" ? 7 : 9}
          fill="none"
          stroke={colors.signalInk}
          strokeWidth={1.4}
          opacity={0.9}
        />
      )}

      {/*
        Where the rotation goes next: the only OPEN mark on the figure, so it
        reads against a field of filled ones by shape rather than by weight.
        It sits on the palest region by definition, which is exactly why it
        cannot be encoded as another shade.
      */}
      {isNext && used === 0 && <PulseRing x={site.x} y={site.y} />}

      {/* The current selection, drawn outside everything else so it reads as
          a cursor rather than as another state of the site. */}
      {isSelected && (
        <Circle
          cx={site.x}
          cy={site.y}
          r={site.kind === "fixed" ? 8.5 : 13}
          fill="none"
          stroke={colors.ink}
          strokeWidth={1.5}
        />
      )}
    </G>
  );
}

/*
  One radius for every idle site, so a left/right pair always draws as a
  pair.

  Fixed sites stay smaller: the mouth and the nose sit 9 units apart on a
  head 37 units across, and two 4-unit marks there touch.
*/
const REST_R = (site: InjectionSite): number => (site.kind === "fixed" ? 3 : 4);

/*
  A small numeral on the figure, for a fixed site taken more than once.

  Drawn on a filled puck so the digit survives landing on the head contour,
  and offset to the side of the disc rather than centred in it — a numeral
  inside the mark would make a taken dose and a count look like two versions
  of one thing, when the mark means "taken" and the number means "how many".

  The puck is filled with the PAGE ground, not with colors.panel. It is
  there to knock a hole in the contour behind the digit, so it has to match
  whatever the figure is drawn on. It was white while this block was a white
  card; that card is gone, so white would now read as a bright disc floating
  on the teal.
*/
function SvgCount({ x, y, n }: { x: number; y: number; n: number }) {
  return (
    <G>
      <Circle cx={x} cy={y} r={5.5} fill={colors.bg} stroke={colors.signalInk} strokeWidth={1.25} />
      <SvgLabel
        x={x}
        y={y + 3.2}
        fill={colors.signalInk}
        fontSize={9}
        fontWeight="bold"
        textAnchor="middle"
      >
        {n}
      </SvgLabel>
    </G>
  );
}
