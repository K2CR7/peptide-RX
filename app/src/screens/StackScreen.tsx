import { useState } from "react";
import { Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Select } from "../components/Select";
import { PhoneModalFrame } from "../components/PhoneModalFrame";
import { BookIcon, PlusMark } from "../components/icons";
import { CyclePhaseBar, laneWidth } from "../components/ItemGraphics";
import { DOSE_GAP, DOSE_UNITS, doseParts, formatDose, speakDose } from "../lib/dose";
import { PEPTIDE_REFERENCE } from "../data/peptideReference";
import { describeSchedule } from "../lib/schedule";
import {
  CUSTOM_CYCLE_LABEL, NO_CYCLE_LABEL, cycleOptionLabels, cycleState, describeCycle,
  describeRemaining, findCycleOption, labelForCycle,
} from "../lib/cycle";
import { LearnScreen } from "../screens/LearnScreen";
import {
  type StackItem,
  useArchiveStackItem,
  useArchivedStackItems,
  useRestoreStackItem,
  useCreateStackItem,
  useUpdateStackItem,
  useInjectionLogs,
  useStackItems,
} from "../lib/queries";
import { AsyncBlock, Button, ErrorText, Panel, SectionLabel } from "../components/primitives";
import { TourTarget, useTour } from "../components/tour";
import { MonthCalendar } from "../components/MonthCalendar";
import { NasalSprayIcon, PillBottleIcon, VialSyringeIcon } from "../components/RouteIcons";
import { getRouteKey } from "../lib/injectionSites";
import { useAuthStore } from "../store/authStore";
import { INTERACTION_DISCLAIMER, cautionsFor, type InteractionSeverity } from "../data/peptideInteractions";
import { HIT, colors, font, panel, radii, space, type } from "../theme";

const ROUTE_OPTIONS = ["SubQ", "IM", "SubQ or IM", "Nasal spray", "Oral"];
// "units", not "IU": ISMP lists IU as error-prone because it is misread as
// IV or as the number 10. Legacy rows storing "IU" still render correctly —
// normalizeUnit maps them on the way out.
const UNIT_OPTIONS = [...DOSE_UNITS];
const DOSE_OPTIONS = [
  "0.25", "0.5", "1", "2", "2.5", "5", "10", "15", "20", "25",
  "50", "75", "100", "150", "200", "250", "300", "400", "500",
  "600", "750", "1000", "1500", "2000", "2500", "5000", "10000",
];
const FREQUENCY_OPTIONS = [
  "Once daily", "Twice daily", "3x daily",
  "Once weekly", "Twice weekly", "3x weekly",
  "Every other day", "Every 3 days", "As needed",
];

/* Four covers everything in the reference library. The field takes a custom
   value for the rest, and the server caps it at 12. */
const PER_DAY_OPTIONS = ["1", "2", "3", "4"];

/*
  A first guess at doses per day, read off the reference library's frequency
  prose. Only ever a DEFAULT for the field beside it, never the stored value.

  The strings it reads are written for a human: "Twice daily", "2-3x daily",
  "1-2x daily", "Once daily SubQ / 2x topical". A range has no single right
  answer, so this takes the low end — under-counting leaves the user able to
  log a dose the app did not expect, which the Today screen handles, while
  over-counting invents a dose they never intended and shows them a miss for
  it. Anything weekly, or anything it cannot read, is one.
*/
function dosesPerDayFromFrequency(frequency: string): number {
  const text = frequency.toLowerCase();
  if (!text.includes("dai") && !text.includes("day")) return 1;
  if (text.includes("twice")) return 2;
  if (text.includes("once")) return 1;
  // Leading integer of "2-3x daily", "1-3x daily", "3x daily".
  const n = Number(text.match(/(\d+)\s*(?:[-–]\s*\d+\s*)?x/)?.[1]);
  return Number.isInteger(n) && n >= 1 && n <= 12 ? n : 1;
}
/*
  A fortnight per row, not the four weeks the home screen draws.

  The row has to stay a row — tall enough to tap, short enough that three
  items are on screen at once — and 28 columns at a readable cell size is
  wider than a phone. Fourteen days is also the honest window for "am I
  actually taking this": far enough back to show a pattern, near enough that
  it is about now.
*/
/*
  Only the cycle bar is measured from this now; the fourteen-day lane it
  was named for is gone. It stays as the bar width because a phase bar
  that stretches the full column reads as a progress bar for the row
  itself rather than for the cycle, and this is a width already known to
  sit well in this layout.
*/
/*
  The width the cycle bar is drawn at, in days.

  Named for the lane grid it was shared with, which was a fortnight of cells
  per item and has been replaced by the month calendar. The bar is still
  measured in those units because laneWidth() converts days to a pixel width
  and the bar should stay the width the grid was, so the two agree on a
  screen where both used to appear.
*/
const LANE_DAYS = 14;

const DAY_LABELS = ["M", "T", "W", "T", "F", "S", "S"];
const FULL_DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export function StackScreen() {
  const insets = useSafeAreaInsets();
  const { data: items, isLoading, isError, refetch } = useStackItems();
  // Every log, once, rather than one request per row.
  const { data: allLogs } = useInjectionLogs();
  const { data: removed } = useArchivedStackItems();

  const [addOpen, setAddOpen] = useState(false);
  const [learnOpen, setLearnOpen] = useState(false);
  /*
    A dose-log error slot used to live here, with a comment explaining that a
    failed log has to say so somewhere because the sheet it happened in is
    gone by the time the request returns. Sound reasoning, for a screen that
    logs doses. This one no longer does -- that moved to Today -- so
    setLogError was called from nowhere, logError was null forever, and the
    <ErrorText> below it rendered nothing on every render.

    Which is the part worth noticing: the screen was not failing to show an
    error, it had no error to show. But anybody reading the comment would
    have believed this screen handled a failure it cannot even cause, and the
    only way to find out otherwise was to go looking for a caller.
  */
  const [detailFor, setDetailFor] = useState<StackItem | null>(null);
  const [editFor, setEditFor] = useState<StackItem | null>(null);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: insets.top + 20, paddingBottom: 32, gap: 16 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={type.title}>Stack</Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Pressable
              onPress={() => setLearnOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="Peptide reference"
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
              <BookIcon size={20} color={colors.ink2} />
            </Pressable>
            <TourTarget id="stack-add">
              <Pressable
                onPress={() => setAddOpen(true)}
                accessibilityRole="button"
                style={({ pressed }) => ({
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                  minHeight: 44,
                  backgroundColor: colors.signal,
                  borderRadius: radii.md,
                  paddingHorizontal: 16,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <PlusMark size={13} color={colors.onSignal} />
                <Text style={{ fontFamily: font.bold, fontSize: 15, color: colors.onSignal, letterSpacing: 0.3 }}>Add</Text>
              </Pressable>
            </TourTarget>
          </View>
        </View>

        {/*
          THE SCHEDULE LIVES HERE NOW.

          It had a tab of its own, holding a calendar and a three-week
          matrix. Neither filled a screen, and the split forced a tab
          change to answer the obvious follow-up to any item in the stack:
          when is this one due. What you are taking and when you take it
          are one subject, so they are now one screen, and the tab bar is
          four entries instead of five.

          The three-week matrix is gone, and so is the fourteen-day lane
          that used to sit under every row. When the matrix was removed the
          lanes were the reason it was safe to lose; the lanes then went
          too, so to be accurate: per-item history now lives ONLY in the
          calendar above, where a day is a date you can tap rather than an
          unlabelled cell you have to count along to identify. That is a
          real trade -- you can no longer see one peptide's rhythm as a
          continuous strip -- taken because three overlapping views of the
          same adherence data was the thing making this screen unreadable.

          ProtocolMatrix went with them: the onboarding slide that was its
          last caller now draws the calendar instead, because a slide
          advertising a screen the app had deleted was the drift that file
          exists to prevent.
        */}
        {(items?.length ?? 0) > 0 && (
          <TourTarget id="stack-calendar">
            <Panel pad={space.lg}>
              <MonthCalendar items={items ?? []} logs={allLogs ?? []} />
            </Panel>
          </TourTarget>
        )}

        {(isLoading || isError || items?.length === 0) && (
          <Panel pad={space.lg}>
            <AsyncBlock
              loading={isLoading}
              error={isError}
              isEmpty={items?.length === 0}
              emptyText="Nothing here yet. Add what you're taking."
              onRetry={refetch}
            >
              <View />
            </AsyncBlock>
          </Panel>
        )}

        {items && items.length > 0 && (
          <View style={[panel, { overflow: "hidden" }]}>
            {items.map((item, i) => (
              <StackItemRow
                key={item.id}
                item={item}
                first={i === 0}
                onOpen={() => setDetailFor(item)}
              />
            ))}
          </View>
        )}

        {/*
          Removing an item archives it, which is right: the injection history
          behind it survives and past weeks keep reading truthfully. But until
          now that was the end of it. Nothing in the app could list an archived
          item or bring one back, while the server had accepted
          ?includeArchived=true and archived:false the whole time.

          So one mis-tap on "Yes, remove it" put a compound, and every dose
          logged against it, somewhere its owner could not reach: in the
          database, served by the API, invisible to every screen.

          It only appears when there is something in it.
        */}
        {removed && removed.length > 0 && (
          <View style={{ gap: space.sm, marginTop: space.md }}>
            <SectionLabel>Removed</SectionLabel>
            <View style={[panel, { overflow: "hidden" }]}>
              {removed.map((item, i) => (
                <RemovedRow key={item.id} item={item} first={i === 0} />
              ))}
            </View>
          </View>
        )}

      </ScrollView>

      {detailFor && (
        <StackItemSheet
          item={detailFor}
          onClose={() => setDetailFor(null)}
          onEdit={() => {
            setEditFor(detailFor);
            setDetailFor(null);
          }}
        />
      )}

      {addOpen && <StackItemFormModal onClose={() => setAddOpen(false)} />}
      {editFor && <StackItemFormModal item={editFor} onClose={() => setEditFor(null)} />}

      <Modal visible={learnOpen} animationType="slide" onRequestClose={() => setLearnOpen(false)}>
        <PhoneModalFrame backgroundColor={colors.bg}>
          <LearnScreen onClose={() => setLearnOpen(false)} />
        </PhoneModalFrame>
      </Modal>

    </View>
  );
}

/*
  The button shows what you are about to pick up.

  "Log" was the same five letters on every row, so the control carried no
  information at all -- you had to read the route in the line beside it to
  know whether this was an injection or a capsule. The object does that
  instantly and without language, and it is the same object in your hand.

  Routing goes through getRouteKey rather than matching the route string
  here, because that function already holds the awkward cases -- "SubQ
  injection", "SubQ or IM", a missing route -- and two places deciding what
  counts as oral is how they end up disagreeing.
*/
function RouteMark({ route }: { route: string | null | undefined }) {
  const key = getRouteKey(route);
  if (key === "Oral") return <PillBottleIcon size={25} color={colors.signalInk} />;
  if (key === "Nasal spray") return <NasalSprayIcon size={25} color={colors.signalInk} />;
  return <VialSyringeIcon size={25} color={colors.signalInk} />;
}

function StackItemRow({
  item, first, onOpen,
}: {
  item: StackItem;
  first: boolean;
  onOpen: () => void;
}) {
  const cycle = cycleState(item.startedAt, item.cycleOnDays, item.cycleOffDays);
  const off = cycle?.phase === "off";
  const cycling = cycle !== null && item.cycleOnDays !== null && item.cycleOffDays !== null;

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingVertical: 12,
        paddingLeft: 16,
        paddingRight: 12,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: colors.hairline,
      }}
    >
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={`${item.peptideName} details`}
        style={({ pressed }) => ({ flex: 1, minHeight: 44, justifyContent: "center", opacity: pressed ? 0.72 : 1 })}
      >
        <Text style={type.headingSm}>{item.peptideName}</Text>
        {/*
          AMOUNT, THEN SCHEDULE -- two tiers, not one run-on line.

          "1 mg · Once weekly · SubQ" gave three unrelated facts identical
          weight and the same separator, so the row had no entry point: to
          find any one of them you read all three. They are not equal. The
          amount is the number you check, and how often and by what route
          are the standing arrangement behind it, which you already know
          and only reread when something looks wrong.

          So the dose sits on its own line at numeral weight, scannable
          straight down the column, and the arrangement sits quietly under
          it. The screen reader still gets the dose spoken properly rather
          than as digits and a unit glued together.
        */}
        {/*
          DOSE_GAP, not " ". Splitting the dose across two Text runs to weight
          them differently also splits the non-breaking space formatDose uses,
          and an ordinary space lets the row wrap between "10" and "units" --
          which is the precise ambiguity the unit rules exist to prevent.
        */}
        <Text style={{ marginTop: 3 }} accessibilityLabel={speakDose(item.dose, item.unit)}>
          <Text style={{ fontFamily: font.numeralMedium, fontSize: 17, color: colors.ink }}>
            {doseParts(item.dose, item.unit).value}
          </Text>
          <Text style={{ fontFamily: font.regular, fontSize: 13, color: colors.ink3 }}>
            {DOSE_GAP + doseParts(item.dose, item.unit).unit}
          </Text>
        </Text>
        {/*
          THE DAYS, NOT THE LABEL.

          This read {item.frequency}, the free text the user picks or types.
          Nothing keeps that string and scheduleDays in agreement, so an item
          saved as "Once weekly" with Mon, Wed and Fri ticked showed "Once
          weekly" here while Today listed three doses, adherence counted
          against three and the calendar marked three. The label was on the
          row and the days were in the arithmetic.

          Their own wording is still in the detail sheet, beside the schedule
          rather than instead of it.
        */}
        <Text style={[type.metaSm, { marginTop: 1 }]} numberOfLines={1}>
          {describeSchedule(item.scheduleDays)}
          {item.route ? ` · ${item.route}` : ""}
        </Text>
        {cycling && (
          <View style={{ marginTop: 6 }}>
            <CyclePhaseBar
              cycle={cycle}
              onDays={item.cycleOnDays as number}
              offDays={item.cycleOffDays as number}
              width={laneWidth(LANE_DAYS)}
            />
          </View>
        )}

        {cycle && (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 4 }}>
            <View
              style={{
                width: 6,
                height: 6,
                borderRadius: 3,
                backgroundColor: off ? colors.amber : colors.signalInk,
              }}
            />
            <Text style={{ fontFamily: font.semibold, fontSize: 11, color: off ? colors.amber : colors.signalInk }}>
              {describeCycle(cycle)}
            </Text>
            <Text style={type.metaSm}>· {describeRemaining(cycle)}</Text>
          </View>
        )}
      </Pressable>

      {/*
        A mark, not a button.

        This was a Log control, which made the stack a second place to
        record a dose -- and the two places disagreed about what logging
        even is. The body diagram asks where it went and writes that down;
        this button wrote a dose with no site at all, so which screen you
        happened to use decided whether your rotation data existed. One
        door, on the diagram.

        Hidden from screen readers on purpose: the route is already stated
        in words on the line beside it, so announcing it again as an image
        would just read the same fact twice.
      */}
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ width: 44, alignItems: "center", justifyContent: "center" }}
      >
        <RouteMark route={item.route} />
      </View>
    </View>
  );
}

/**
 * One form for both adding and editing — passing `item` switches it to edit
 * mode. Duplicating it would mean two places to keep the autofill, the cycle
 * presets and the validation in step.
 */
function StackItemFormModal({ item, onClose }: { item?: StackItem; onClose: () => void }) {
  const createItem = useCreateStackItem();
  const updateItem = useUpdateStackItem();
  const { notifyAction } = useTour();
  const declaredMeds = useAuthStore((s) => s.user?.medications ?? []);
  const editing = item !== undefined;

  const [peptideName, setPeptideName] = useState(item?.peptideName ?? "");
  const [dose, setDose] = useState(item ? String(item.dose) : "");
  const [unit, setUnit] = useState(item?.unit ?? "mcg");
  const [frequency, setFrequency] = useState(item?.frequency ?? "");
  const [perDay, setPerDay] = useState(String(item?.dosesPerDay ?? 1));
  const [route, setRoute] = useState(item?.route ?? "");
  const [days, setDays] = useState<number[]>(item?.scheduleDays ?? []);
  const [cycleLabel, setCycleLabel] = useState(
    item ? labelForCycle(item.cycleOnDays, item.cycleOffDays) : NO_CYCLE_LABEL,
  );
  const [customOnWeeks, setCustomOnWeeks] = useState(
    item?.cycleOnDays ? String(item.cycleOnDays / 7) : "",
  );
  const [customOffWeeks, setCustomOffWeeks] = useState(
    item?.cycleOffDays ? String(item.cycleOffDays / 7) : "",
  );
  const [error, setError] = useState<string | null>(null);

  const pending = createItem.isPending || updateItem.isPending;

  const isCustomCycle = cycleLabel === CUSTOM_CYCLE_LABEL;

  function resolveCycle(): { onDays: number | null; offDays: number | null } {
    if (isCustomCycle) {
      const on = Math.round(Number(customOnWeeks) * 7);
      const off = Math.round(Number(customOffWeeks) * 7);
      return on > 0 && off > 0 ? { onDays: on, offDays: off } : { onDays: null, offDays: null };
    }
    const preset = findCycleOption(cycleLabel);
    return { onDays: preset?.onDays ?? null, offDays: preset?.offDays ?? null };
  }

  function toggleDay(day: number) {
    setDays((d) => (d.includes(day) ? d.filter((x) => x !== day) : [...d, day].sort()));
  }

  // Picking a known peptide from the reference list autofills the fields
  // below with its typical values — still fully editable, just a starting
  // point. Typing a custom name (something not in our reference data) skips
  // the autofill since we have nothing to fill in from.
  function handlePeptideChange(name: string) {
    setPeptideName(name);
    const ref = PEPTIDE_REFERENCE[name];
    if (ref) {
      setFrequency(ref.frequency);
      setPerDay(String(dosesPerDayFromFrequency(ref.frequency)));
      setRoute(ref.primaryRoute);
      setDays(ref.typicalScheduleDays);
    }
  }

  async function handleSubmit() {
    setError(null);
    const doseNum = Number(dose);
    if (!peptideName.trim()) return setError("Pick or enter a peptide name.");
    if (!dose || !doseNum) return setError("Pick or enter a dose.");
    if (!frequency.trim()) return setError("Pick or enter a frequency.");
    const perDayNum = Number(perDay);
    if (!Number.isInteger(perDayNum) || perDayNum < 1 || perDayNum > 12) {
      return setError("Doses per day must be a whole number from 1 to 12.");
    }
    const cycle = resolveCycle();
    if (isCustomCycle && (cycle.onDays === null || cycle.offDays === null)) {
      return setError("Enter both weeks on and weeks off, or pick a preset cycle.");
    }

    const payload = {
      peptideName: peptideName.trim(),
      dose: doseNum,
      unit,
      frequency: frequency.trim(),
      dosesPerDay: perDayNum,
      scheduleDays: days,
      route: route.trim() || null,
      cycleOnDays: cycle.onDays,
      cycleOffDays: cycle.offDays,
    };

    try {
      if (editing) {
        await updateItem.mutateAsync({ id: item.id, ...payload });
      } else {
        await createItem.mutateAsync(payload);
        // During the tour this is the one step the user actually performs,
        // so completing it is what releases the stop.
        notifyAction("stack-add");
      }
      onClose();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : editing
            ? "Couldn't save those changes. Try again."
            : "Couldn't add that to your stack. Try again.",
      );
    }
  }

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <PhoneModalFrame backgroundColor={colors.bg}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20, paddingTop: 68, paddingBottom: 40, gap: 12 }}>
        <Text style={[type.title, { marginBottom: 12 }]}>
          {editing ? "Edit stack item" : "Add to your stack"}
        </Text>

        <Select
          label="Peptide"
          options={Object.keys(PEPTIDE_REFERENCE)}
          value={peptideName}
          onChange={handlePeptideChange}
          placeholder="Choose a peptide"
          customPlaceholder="Enter a peptide not listed"
          describe={(name) => PEPTIDE_REFERENCE[name]?.aka}
        />

        {peptideName.trim() !== "" && (
          <InteractionNotice peptideName={peptideName} medications={declaredMeds} />
        )}

        <View style={{ flexDirection: "row", gap: 12, marginTop: 16 }}>
          <View style={{ flex: 1.4 }}>
            <Select
              label="Dose"
              options={DOSE_OPTIONS}
              value={dose}
              onChange={setDose}
              placeholder="Amount"
              customPlaceholder="Enter a dose"
              keyboardType="decimal-pad"
            />
          </View>
          <View style={{ flex: 1 }}>
            <Select
              label="Unit"
              options={UNIT_OPTIONS}
              value={unit}
              onChange={setUnit}
              placeholder="Unit"
              customPlaceholder="Enter a unit"
            />
          </View>
        </View>

        {/*
          Frequency and doses-per-day sit on one row because they are two
          halves of the same answer. Frequency is the free text the user
          recognises ("2-3x daily"); the number beside it is what the app
          counts against, and it has to be asked for separately because that
          string is editable prose with ranges in it and cannot be parsed
          reliably. Picking a known peptide pre-fills the number from the
          reference, so most people never touch it.
        */}
        <View style={{ flexDirection: "row", gap: 12, marginTop: 16 }}>
          <View style={{ flex: 1.8 }}>
          <Select
            label="Frequency"
            options={FREQUENCY_OPTIONS}
            value={frequency}
            onChange={setFrequency}
            placeholder="How often"
            customPlaceholder="Enter a frequency"
          />
          </View>
          <View style={{ flex: 1 }}>
            <Select
              label="Per day"
              options={PER_DAY_OPTIONS}
              value={perDay}
              onChange={setPerDay}
              placeholder="1"
              customPlaceholder="Doses per day"
              keyboardType="numeric"
            />
          </View>
        </View>

        <View style={{ marginTop: 16 }}>
          <Select
            label="Route"
            options={ROUTE_OPTIONS}
            value={route}
            onChange={setRoute}
            placeholder="How it's taken"
            customPlaceholder="Enter a route"
          />
        </View>

        <View style={{ marginTop: 16 }}>
          <Select
            label="Cycle"
            options={cycleOptionLabels()}
            value={cycleLabel}
            onChange={setCycleLabel}
            placeholder="No cycle"
            customPlaceholder="Enter a cycle"
          />
        </View>

        {isCustomCycle && (
          <View style={{ flexDirection: "row", gap: 12, marginTop: 12 }}>
            <WeeksField label="Weeks on" value={customOnWeeks} onChangeText={setCustomOnWeeks} />
            <WeeksField label="Weeks off" value={customOffWeeks} onChangeText={setCustomOffWeeks} />
          </View>
        )}

        <Text style={[type.label, { marginTop: space.lg }]}>Schedule days</Text>
        {/* Seven adjacent circles were 38pt with a 6pt gap — under the 44pt
            floor and close enough together to mis-tap. */}
        <View style={{ flexDirection: "row", gap: space.xs }}>
          {DAY_LABELS.map((label, i) => {
            const day = i + 1;
            const on = days.includes(day);
            return (
              <Pressable
                key={day}
                onPress={() => toggleDay(day)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={FULL_DAY_NAMES[i]}
                style={({ pressed }) => ({
                  flex: 1,
                  height: HIT,
                  borderRadius: radii.md,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: on ? colors.signal : colors.panel,
                  borderWidth: 1,
                  borderColor: on ? colors.signalInk : colors.hairline2,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <Text style={[type.buttonSm, { color: on ? colors.onSignal : colors.ink2 }]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>

        <ErrorText style={{ marginTop: space.sm }}>{error}</ErrorText>

        <Button
          label={editing ? "Save changes" : "Add to stack"}
          loadingLabel={editing ? "Saving…" : "Adding…"}
          onPress={handleSubmit}
          loading={pending}
          style={{ marginTop: space.lg }}
        />
        <Button label="Cancel" variant="quiet" onPress={onClose} />
      </ScrollView>
      </PhoneModalFrame>
    </Modal>
  );
}

function WeeksField({ label, value, onChangeText }: { label: string; value: string; onChangeText: (v: string) => void }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={[type.label, { marginBottom: 8 }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        keyboardType="numeric"
        placeholder="0"
        placeholderTextColor={colors.ink3}
        style={{
          backgroundColor: colors.panel,
          borderWidth: 1,
          borderColor: colors.edge,
          borderRadius: radii.md,
          paddingHorizontal: 16,
          minHeight: 48,
          fontFamily: font.numeralMedium,
          fontSize: 17,
          color: colors.ink,
        }}
      />
    </View>
  );
}

/**
 * Item detail and removal. Removing archives rather than deletes, so the
 * injection history behind it stays intact and past weeks keep reading
 * truthfully; the item just stops appearing in the stack and the schedule.
 */
function StackItemSheet({
  item, onClose, onEdit,
}: { item: StackItem; onClose: () => void; onEdit: () => void }) {
  const archive = useArchiveStackItem();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cycle = cycleState(item.startedAt, item.cycleOnDays, item.cycleOffDays);

  // Only onSuccess was handled, so a failed archive left the sheet open with
  // the button reading "Removing…" indefinitely and nothing explaining why.
  function handleRemove() {
    if (!confirming) {
      setConfirming(true);
      return;
    }
    setError(null);
    archive.mutate(item.id, {
      onSuccess: onClose,
      onError: () => {
        setError("Couldn't remove that. Check your connection and try again.");
        setConfirming(false);
      },
    });
  }

  return (
    <Modal visible animationType="slide" transparent onRequestClose={onClose}>
      <PhoneModalFrame>
        <View style={{ flex: 1, justifyContent: "flex-end" }}>
          <Pressable style={{ flex: 1, backgroundColor: colors.scrim }} onPress={onClose} />
          <View
            style={{
              backgroundColor: colors.panel,
              borderTopLeftRadius: 14,
              borderTopRightRadius: 14,
              borderTopWidth: 1,
              borderColor: colors.edge,
              paddingTop: 20,
              paddingHorizontal: 20,
              paddingBottom: 20,
            }}
          >
            <Text style={[type.heading, { fontSize: 20 }]}>{item.peptideName}</Text>

            <View style={{ marginTop: 16, gap: 8 }}>
              <DetailRow label="Dose" value={formatDose(item.dose, item.unit)} />
              <DetailRow label="Schedule" value={describeSchedule(item.scheduleDays)} />
              {/*
                Kept, and kept second. This is what they called it; the row
                above is what the app counts. Showing both is the only way a
                disagreement between them is visible at all.
              */}
              <DetailRow label="Frequency" value={item.frequency} />
              <DetailRow label="Route" value={item.route ?? "—"} />
              <DetailRow
                label="Cycle"
                value={cycle ? `${describeCycle(cycle)} · ${describeRemaining(cycle)}` : "Continuous"}
              />
              <DetailRow
                label="Started"
                value={new Date(item.startedAt).toLocaleDateString(undefined, {
                  month: "short", day: "numeric", year: "numeric",
                })}
              />
            </View>

            {!confirming && (
              <Button label="Edit" onPress={onEdit} style={{ marginTop: space.lg }} />
            )}

            {confirming && (
              <Text style={[type.bodySm, { marginTop: space.lg }]}>
                This takes {item.peptideName} out of your stack and schedule. Injections you already
                logged are kept, so past weeks still read correctly.
              </Text>
            )}

            <ErrorText style={{ marginTop: space.md }}>{error}</ErrorText>

            <Button
              label={confirming ? "Yes, remove it" : "Remove from stack"}
              loadingLabel="Removing…"
              variant={confirming ? "dangerSolid" : "danger"}
              onPress={handleRemove}
              loading={archive.isPending}
              style={{ marginTop: space.lg }}
            />

            <Button
              label={confirming ? "Keep it" : "Close"}
              variant="quiet"
              onPress={confirming ? () => setConfirming(false) : onClose}
            />
          </View>
        </View>
      </PhoneModalFrame>
    </Modal>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: 12 }}>
      <Text style={type.label}>{label}</Text>
      <Text style={{ fontFamily: font.semibold, fontSize: 15, color: colors.ink, flexShrink: 1, textAlign: "right" }}>
        {value}
      </Text>
    </View>
  );
}

/**
 * Cautions for the peptide being added, against what the user said they take.
 *
 * Non-blocking by design. The product is a tracker and `PRODUCT.md` principle
 * 1 forbids crossing into medical advice, so this reports a documented pairing
 * and points at the prescriber — it never withholds the action and never tells
 * anyone what to do. The "no established data" case is shown deliberately:
 * saying nothing would read as "cleared".
 */
function InteractionNotice({
  peptideName, medications,
}: { peptideName: string; medications: string[] }) {
  const notices = cautionsFor(peptideName, medications);
  if (notices.length === 0) return null;

  const worst: InteractionSeverity = notices.some((n) => n.severity === "avoid")
    ? "avoid"
    : notices.some((n) => n.severity === "caution")
      ? "caution"
      : "info";

  const tone =
    worst === "avoid" ? colors.red : worst === "caution" ? colors.amber : colors.ink3;
  const heading =
    worst === "avoid"
      ? "Not intended to be combined"
      : worst === "caution"
        ? "Worth raising with your prescriber"
        : "Good to know";

  return (
    <View
      style={{
        flexDirection: "row",
        gap: space.md,
        marginTop: space.lg,
      }}
    >
      <View style={{ width: 2, borderRadius: 1, backgroundColor: tone }} />
      <View style={{ flex: 1, gap: space.sm }}>
        <Text style={[type.label, { color: tone }]}>{heading}</Text>
        {notices.map((n, i) => (
          <Text key={i} style={type.bodySm}>
            {n.note}
          </Text>
        ))}
        <Text style={[type.metaSm, { lineHeight: 17 }]}>{INTERACTION_DISCLAIMER}</Text>
      </View>
    </View>
  );
}

/**
 * One removed item, with the way back. The dose is shown so two strengths of
 * the same compound can be told apart, which is the case where putting the
 * wrong one back matters.
 */
function RemovedRow({ item, first }: { item: StackItem; first: boolean }) {
  const restore = useRestoreStackItem();
  const [error, setError] = useState<string | null>(null);

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: space.md,
        paddingHorizontal: space.lg,
        paddingVertical: space.md,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: colors.hairline,
      }}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={type.headingSm} numberOfLines={1}>
          {item.peptideName}
        </Text>
        <Text style={type.metaSm}>{formatDose(item.dose, item.unit)}</Text>
        {error && <ErrorText>{error}</ErrorText>}
      </View>
      <Button
        label="Put back"
        variant="quiet"
        size="sm"
        // The primitive already handles the busy state, including
        // accessibilityState.busy for a screen reader.
        loading={restore.isPending}
        loadingLabel="Putting back"
        onPress={() => {
          setError(null);
          restore.mutate(item.id, {
            onError: () => setError("Couldn't put that back. Try again."),
          });
        }}
      />
    </View>
  );
}