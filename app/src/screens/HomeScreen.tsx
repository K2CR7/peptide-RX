import { daysBetween } from "../lib/day";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BodyToday, type PendingDose } from "../components/BodyToday";
import { GearIcon, SparkIcon } from "../components/icons";
import { AssistantSheet } from "../components/AssistantSheet";
import { SettingsSheet } from "../components/SettingsSheet";
import { StreakHeader } from "../components/StreakCard";
import { InjectionSitePicker } from "../components/InjectionSitePicker";
import { doseSlotsForDay } from "../lib/doses";
import {
  type InjectionSite,
  ROUTE_SITES,
  canonSite,
  daysSinceBySite,
  getNextSite,
  getRouteKey,
  rotationHistory,
} from "../lib/injectionSites";
import {
  type StackItem,
  useAppOpens,
  useInjectionLogs,
  useLogInjection,
  useStackItems,
} from "../lib/queries";
import { type CycleState, cycleState, describeCycle, describeRemaining } from "../lib/cycle";
import { computeAdherence } from "../lib/adherence";
import { computeStreak } from "../lib/streak";
import { todayDow } from "../lib/schedule";
import { AsyncBlock, ErrorText, Panel } from "../components/primitives";
import { TourTarget } from "../components/tour";
import { colors, radii, space, type } from "../theme";

function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export function HomeScreen() {
  const insets = useSafeAreaInsets();
  const { data: items, isLoading, isError, refetch } = useStackItems();
  const { data: allLogs } = useInjectionLogs();
  const logInjection = useLogInjection();
  const [logError, setLogError] = useState<string | null>(null);
  const [injectFor, setInjectFor] = useState<{ id: string; route: string | null } | null>(null);
  const [askOpen, setAskOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const today = todayDow();

  // An item in its off phase isn't due, however its weekday schedule reads —
  // the cycle outranks the weekly pattern.
  const cycles = useMemo(
    () =>
      (items ?? [])
        .map((i) => ({ item: i, cycle: cycleState(i.startedAt, i.cycleOnDays, i.cycleOffDays) }))
        .filter((c): c is { item: StackItem; cycle: CycleState } => c.cycle !== null),
    [items],
  );

  const offIds = useMemo(
    () => new Set(cycles.filter((c) => c.cycle.phase === "off").map((c) => c.item.id)),
    [cycles],
  );

  const restingToday = useMemo(
    () => (items ?? []).filter((i) => i.scheduleDays.includes(today) && offIds.has(i.id)),
    [items, today, offIds],
  );

  /*
    Today, one entry per expected DOSE.

    This was a Set of item ids and a count of items, which is why an item
    running twice a day could not be logged twice: the first log put its id
    in the set, the row went disabled, and the second dose had nowhere to go.
    See lib/doses.ts.
  */
  const slots = useMemo(() => doseSlotsForDay(items ?? [], allLogs ?? []), [items, allLogs]);

  const doneCount = slots.filter((s) => s.log !== null).length;

  /** Outstanding doses, in schedule order, for the list and the hero. */
  const openSlots = useMemo(() => slots.filter((s) => s.log === null), [slots]);

  const dayCount = useMemo(() => {
    if (!items || items.length === 0) return 1;
    const earliest = Math.min(...items.map((i) => new Date(i.startedAt).getTime()));
    // Calendar days, inclusive of both ends. Flooring a millisecond gap is
    // short by one for the rest of the year after a spring clock change.
    return Math.max(1, daysBetween(earliest, new Date()) + 1);
  }, [items]);

  /*
    ONE FIGURE, EVERY PEPTIDE, COLOUR CODED BY WHAT THE PLACE TAKES.

    This has now been three designs, and the first two were both wrong in
    the same direction. It began by picking a single route for the whole
    body -- the first item in the stack, which the API returns newest
    first, so the diagram silently belonged to whichever peptide you added
    last and the others simply vanished. Then it became a switcher: one
    peptide at a time, by name. That was honest but it made you tap to
    answer a question the drawing should answer at a glance, and three
    buttons above a body is three buttons of furniture.

    The objection to drawing everything at once was that a pale dot means
    "somewhere this dose can go", and across two routes half of them are
    not. That objection is about an UNLABELLED dot. Give the mark a colour
    and a shape that say which route the place takes, and the figure can
    carry the whole stack without lying: a square is muscle, a circle is
    subcutaneous, a diamond takes either.

    COLOUR IS NEVER THE ONLY CHANNEL. Measured on this palette, the teal
    and the amber are far enough apart to pass, but a greyscale screenshot
    or a red-green reader is still a real case, so every class differs in
    SHAPE as well. The colour is what you read at arm's length; the shape
    is what makes it survive.
  */
  const body = useMemo(() => {
    const keys = [...new Set((items ?? []).map((i) => getRouteKey(i.route)))];
    if (keys.length === 0) return null;

    /*
      The union, deduped by id. A site two peptides share is one place on
      one body and must draw once -- the thigh is in both the SubQ and the
      IM list, and drawing it twice would put two marks on one spot and
      double it in the legend.
    */
    const byId = new Map<string, InjectionSite>();
    keys.forEach((k) => ROUTE_SITES[k].forEach((site) => byId.set(site.id, site)));
    const sites = [...byId.values()];
    if (sites.length === 0) return null;

    /*
      One recommendation per peptide that still owes a dose, each against
      its OWN route. Rotation history is read across every peptide -- see
      rotationHistory in lib/injectionSites.ts, tissue does not care which
      vial it came from -- but the shortlist it picks from is that
      peptide's own set, so an IM dose is never sent to the abdomen.
    */
    const seen = new Set<string>();
    const nexts: { stackItemId: string; name: string; site: InjectionSite }[] = [];
    openSlots.forEach((slot) => {
      if (seen.has(slot.item.id)) return;
      seen.add(slot.item.id);
      const key = getRouteKey(slot.item.route);
      const site = getNextSite(key, rotationHistory(allLogs ?? [], key));
      /* Carried by ID, not by name. The row the user taps in the list
         under the figure has to match its own recommendation, and two
         vials of the same peptide would collide on the name. */
      if (site) nexts.push({ stackItemId: slot.item.id, name: slot.item.peptideName, site });
    });

    /*
      Today only. The figure could carry the week, which is the better
      rotation picture in the abstract and is also exactly what the Week
      tab draws; on this screen the question is what happened today.

      Read through canonSite, so a dose stored under a retired site id
      still lands on the mark that replaced it.
    */
    const drawable = new Set(sites.map((x) => x.id));
    const now = new Date();
    const usedToday: Record<string, number> = {};
    const loggedBy: Record<string, string[]> = {};
    const nameOf = new Map((items ?? []).map((it) => [it.id, it.peptideName]));
    (allLogs ?? []).forEach((log) => {
      if (!log.site) return;
      const at = canonSite(log.site);
      if (!drawable.has(at)) return;
      if (!isSameDay(new Date(log.takenAt), now)) return;
      usedToday[at] = (usedToday[at] ?? 0) + 1;
      const name = nameOf.get(log.stackItemId);
      if (!name) return;
      const bucket = loggedBy[at] ?? (loggedBy[at] = []);
      if (!bucket.includes(name)) bucket.push(name);
    });

    return {
      sites,
      nexts,
      usedToday,
      loggedBy,
      daysSince: daysSinceBySite(allLogs ?? []),
    };
  }, [items, allLogs, openSlots]);

  /*
    Outstanding doses, one entry per item, for the buttons in the figure's
    confirm bar. Deduped because three outstanding doses of one peptide is
    one button, not three — the bar logs one dose per press and the count
    line above it is what says how many are left.
  */
  const pending = useMemo(() => {
    const seen = new Set<string>();
    const out: PendingDose[] = [];
    openSlots.forEach((s) => {
      if (seen.has(s.item.id)) return;
      seen.add(s.item.id);
      out.push({
        stackItemId: s.item.id,
        name: s.item.peptideName,
        routeKey: getRouteKey(s.item.route),
      });
    });
    return out;
  }, [openSlots]);

  /*
    One writer for both paths into the log, so the body figure and the picker
    cannot drift on error handling. A failure used to be invisible on the
    picker path: the sheet closed either way and the row just never flipped.
  */
  function logDose(stackItemId: string, site: string | null) {
    setLogError(null);
    logInjection.mutate(
      { stackItemId, site },
      { onError: () => setLogError("Couldn't log that dose. Check your connection and try again.") },
    );
  }

  // Opening the app is what a rest day is counted from, so this fires on
  // mount and seeds the streak.
  const { data: openDays } = useAppOpens();

  const streak = useMemo(
    () => computeStreak(items ?? [], allLogs ?? [], openDays ?? []),
    [items, allLogs, openDays],
  );

  const adherence = useMemo(
    () => computeAdherence(items ?? [], allLogs ?? [], 7),
    [items, allLogs],
  );


  // The assistant answers against what is actually on screen, so it reports the
  // same numbers the user is looking at instead of re-deriving date math.
  const assistantContext = useMemo(() => {
    const lines: string[] = [
      `Today: ${doneCount} of ${slots.length} due doses logged.`,
    ];
    if (adherence.pct !== null) {
      lines.push(
        `Adherence last 7 days: ${adherence.pct}% (${adherence.done} of ${adherence.due} doses). Current streak: ${adherence.streak} days.`,
      );
    }
    cycles.forEach(({ item, cycle }) => {
      lines.push(
        `${item.peptideName} cycle: ${cycle.phase} phase, ${describeCycle(cycle)}, ${describeRemaining(cycle)}.`,
      );
    });
    if (restingToday.length > 0) {
      lines.push(
        `Resting today (off cycle): ${restingToday.map((i) => i.peptideName).join(", ")}.`,
      );
    }
    body?.nexts.forEach((n) => {
      lines.push(`Next injection site for ${n.name}: ${n.site.label}.`);
    });
    return lines.join("\n");
  }, [doneCount, slots, adherence, cycles, restingToday, body]);

  const assistantSuggestions = useMemo(() => {
    const out: string[] = [];
    if (adherence.pct !== null) out.push(`Why is my adherence ${adherence.pct}%?`);
    if (cycles.length > 0) out.push(`When does my ${cycles[0].item.peptideName} cycle end?`);
    if ((body?.nexts.length ?? 0) > 0)
      out.push("Which site should I use next, and why that one?");
    out.push("What does the rest of my week look like?");
    return out;
  }, [adherence, cycles, body]);


  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: insets.top + 12,
          paddingBottom: 20,
          gap: space.md,
          /* The body is given the rest of the page, so the content has to be
             allowed to grow to the full height of the scroller. Without this
             a flex child inside a ScrollView measures against its content
             and the figure collapses to its minimum. */
          flexGrow: 1,
        }}
      >
        {/*
          The strip.

          Everything that was a column of headings down the top of this screen
          is now one 44pt row: the run of days, the day count, and the two
          things you can open from here. What it buys is the whole rest of the
          page for the body, which is the only thing on this tab that another
          tracker does not have.

          The streak keeps its turn-over and its personal best; it is the same
          component at its compact size, not a second copy of the number.
        */}
        {/*
          The strip is a HEADER, and now looks like one.

          Floating the streak and two buttons loose above the figure left
          them reading as three objects on the same canvas as the body --
          they looked dropped there rather than placed. A header is a
          different surface from the thing it heads, so this one runs the
          full width of the screen, past the page gutter on both sides, and
          closes with a hairline. The rule is doing all the work: it gives
          the dot field a top edge to sit under instead of running up into
          the controls.
        */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: space.sm,
            marginHorizontal: -20,
            paddingHorizontal: 20,
            paddingBottom: space.sm,
            borderBottomWidth: 1,
            borderBottomColor: colors.hairline,
          }}
        >
          {(items?.length ?? 0) > 0 ? (
            <StreakHeader
              streak={streak}
              settled={allLogs !== undefined && openDays !== undefined}
              compact
              trailing={`Day ${dayCount}`}
            />
          ) : (
            <Text style={type.title}>Today</Text>
          )}

          <View style={{ flex: 1 }} />

          {/* Quiet, bordered only — settings should never compete with the
              assistant, which is the one thing up here worth reaching for. */}
          <Pressable
            onPress={() => setSettingsOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Settings"
            style={({ pressed }) => ({
              width: 44,
              height: 44,
              borderRadius: radii.md,
              borderWidth: 1,
              borderColor: colors.edge,
              alignItems: "center",
              justifyContent: "center",
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <GearIcon size={19} color={colors.ink2} />
          </Pressable>
          <Pressable
            onPress={() => setAskOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Ask about your data"
            style={({ pressed }) => ({
              width: 44,
              height: 44,
              borderRadius: radii.md,
              borderWidth: 1,
              borderColor: colors.signalDim,
              backgroundColor: colors.signalFaint,
              alignItems: "center",
              justifyContent: "center",
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <SparkIcon size={20} color={colors.signalInk} />
          </Pressable>
        </View>
        {body ? (
          <TourTarget id="today-body" style={{ flex: 1 }}>
            {/*
              No panel around this one. Every other block on Today is a
              white card on the page ground, and wrapping the body in one
              too made the hero read as one more note pinned to the
              screen -- a bordered rectangle you look AT. It is the
              subject of the tab, so it sits on the page itself and the
              ground runs straight through it. The header reads as a
              section heading now, the same as Due today below it.
            */}
            <BodyToday
              sites={body.sites}
              usedToday={body.usedToday}
              loggedBy={body.loggedBy}
              daysSince={body.daysSince}
              nexts={body.nexts}
              done={doneCount}
              due={slots.length}
              pending={pending}
              onLog={logDose}
              /* The accessibility path out of the diagram, and the way to
                 override the recommendation. It opens on the first
                 outstanding dose; the rows below are how you reach a
                 specific one. */
              onOpenList={() =>
                pending.length > 0 &&
                setInjectFor({
                  id: pending[0].stackItemId,
                  route: items?.find((i) => i.id === pending[0].stackItemId)?.route ?? null,
                })
              }
            />
          </TourTarget>
        ) : (
          /*
            The only thing that can stand in for the body: there is no dose
            list under it any more, so when there is nothing to draw this has
            to carry the loading, the error and the empty case by itself.
            "Nothing due today" is a claim about the data, so it waits for the
            data rather than being the default.
          */
          <Panel pad={space.lg}>
            <AsyncBlock
              loading={isLoading}
              error={isError}
              isEmpty={(items?.length ?? 0) === 0}
              emptyText="Nothing on your stack yet. Add your first peptide in Stack."
              onRetry={refetch}
            >
              <View />
            </AsyncBlock>
          </Panel>
        )}

        {/*
          A failed write has to be visible on the screen the write happened
          on, and tapping a site on the figure is now the only way to make
          one from here.
        */}
        <ErrorText>{logError}</ErrorText>

        {/*
          WHAT USED TO BE BELOW THIS POINT: the Due Today rows and the Cycles
          panel. Both are gone from this tab, not from the app -- Stack lists
          every item with its dose and its ON/OFF phase, and Week draws the
          schedule as a grid.

          They went because the brief for this screen is that the body IS the
          page. A dose row under the figure is a second, redundant control
          for the thing the figure already does, and the only reason it was
          safe to drop is that nothing is off-chart any more: oral pins to
          the mouth and nasal to the nose, so every dose due today has a
          place on the drawing to be tapped. `Choose from a list` is still
          there as the screen-reader path and the way to override the
          recommendation.
        */}
      </ScrollView>

      <SettingsSheet visible={settingsOpen} onClose={() => setSettingsOpen(false)} />

      <AssistantSheet
        visible={askOpen}
        onClose={() => setAskOpen(false)}
        context={assistantContext}
        suggestions={assistantSuggestions}
      />

      {injectFor && (
        <InjectionSitePicker
          visible
          route={injectFor.route}
          history={rotationHistory(allLogs ?? [], getRouteKey(injectFor.route))}
          onClose={() => setInjectFor(null)}
          onConfirm={(site) => {
            // An oral or nasal route returns its FIXED site id rather than
            // null now, so the dose lands on the body diagram at the mouth
            // or the nose instead of being recorded nowhere. null is still
            // possible for a route with no site at all.
            logDose(injectFor.id, site);
            setInjectFor(null);
          }}
        />
      )}
    </View>
  );
}
