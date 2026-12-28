/*
A patient's record, as their provider sees it.

READ ONLY BY CONSTRUCTION, not by hiding controls. There is no logging, no
editing and no adding here because the API has no path that would accept
it from this account -- the mutating routes never look at the `patient`
parameter, so a provider's write can only ever land on their own record.
This screen simply has nothing to offer that the server would honour.

WHAT IS ABSENT IS AS IMPORTANT AS WHAT IS HERE. A category the patient did
not share comes back refused, so rather than show an error where a panel
should be, the section says plainly that it was not shared. A provider
should be able to tell "they are not sharing this" from "they have nothing
here" -- those lead to completely different conversations.
*/
import { useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { BodyDay, type DayDose } from "./BodyDay";
import { MonthCalendar } from "./MonthCalendar";
import { PhoneModalFrame } from "./PhoneModalFrame";
import { Initials, grantedScopes } from "./careBits";
import { ChatIcon, ChevronRight } from "./icons";
import { NasalSprayIcon, PillBottleIcon, VialSyringeIcon } from "./RouteIcons";
import { getRouteKey } from "../lib/injectionSites";
import { DOSE_GAP, doseParts } from "../lib/dose";
import { type FoodEntry, average, num, startOfDay } from "../lib/food";
import {
  type ShareGrant,
  usePatientCheckins,
  usePatientLogs,
  usePatientNutritionLogs,
  usePatientStack,
} from "../lib/sharing";
import { SectionLabel } from "./primitives";
import { HIT, colors, font, radii, space, type } from "../theme";

function RouteMark({ route }: { route: string | null | undefined }) {
  const key = getRouteKey(route);
  if (key === "Oral") return <PillBottleIcon size={22} color={colors.signalInk} />;
  if (key === "Nasal spray") return <NasalSprayIcon size={22} color={colors.signalInk} />;
  return <VialSyringeIcon size={22} color={colors.signalInk} />;
}

/** The standard white panel this sheet puts each section in. */
function Panel({ children }: { children: React.ReactNode }) {
  return (
    <View
      style={{
        borderWidth: 1,
        borderColor: colors.hairline,
        backgroundColor: colors.panel,
        borderRadius: radii.md,
        padding: space.lg,
        gap: space.sm,
      }}
    >
      {children}
    </View>
  );
}

/*
  One row of a check-in. Weight, energy and mood are the three the patient
  is asked for every time, so they are the three a provider reads down a
  column -- notes and tags are the patient's own words and belong in the
  conversation, not summarised into a row by this screen.

  PHOTOS ARE NOT DRAWN HERE EVEN WHEN GRANTED. They are a separate scope
  for a reason, the server strips them from this payload unless they were
  shared, and putting somebody's progress photographs on a list view is a
  decision that deserves its own screen rather than arriving as a side
  effect of opening a record.
*/
function CheckinRow({
  entry, first,
}: {
  entry: { createdAt: string; weightKg: number | null; energy: number | null; mood: number | null };
  first: boolean;
}) {
  const when = new Date(entry.createdAt);
  const bits = [
    entry.weightKg !== null ? `${entry.weightKg.toFixed(1)} kg` : null,
    entry.energy !== null ? `energy ${entry.energy}` : null,
    entry.mood !== null ? `mood ${entry.mood}` : null,
  ].filter(Boolean);
  return (
    <View
      style={{
        paddingVertical: space.sm,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: colors.hairline,
      }}
    >
      <Text style={{ fontFamily: font.medium, fontSize: 14, color: colors.ink }}>
        {when.toLocaleDateString(undefined, { month: "short", day: "numeric" })}
      </Text>
      <Text style={type.metaSm}>{bits.length ? bits.join(" · ") : "No measurements"}</Text>
    </View>
  );
}

/** A section the patient chose not to share. Stated, not errored. */
function NotShared({ what }: { what: string }) {
  return (
    <View
      style={{
        borderWidth: 1,
        borderColor: colors.hairline,
        borderStyle: "dashed",
        borderRadius: radii.md,
        padding: space.lg,
      }}
    >
      <Text style={type.meta}>{what} are not shared with you.</Text>
    </View>
  );
}

export function PatientRecordSheet({
  grant, onClose, onMessage,
}: {
  grant: ShareGrant | null;
  onClose: () => void;
  /*
    Reading somebody's record is most of the way to having something to say
    about it, and the only route to saying it was: close this, leave the
    tab, find them in a second list, open the thread. The two screens are
    about the same person and the same grant.
  */
  onMessage?: () => void;
}) {
  const patientId = grant?.patient?.id ?? null;
  const stack = usePatientStack(grant?.scopeStack ? patientId : null);
  const logs = usePatientLogs(grant?.scopeLogs ? patientId : null);
  const checkins = usePatientCheckins(patientId, !!grant?.scopeCheckins);
  const nutrition = usePatientNutritionLogs(patientId, !!grant?.scopeNutrition);

  const items = stack.data ?? [];
  const entries = checkins.data ?? [];

  /*
    THE DAY THE PROVIDER IS LOOKING AT.

    The calendar already had a selected day and already wrote out which
    peptides were due on it and how many went in. What it could not say is
    WHERE, and where is the whole question a rotation chart answers: three
    doses in three places and three doses in one place produce the same
    "3/3" on every list in this app.

    Starts on today, which is the day the calendar opens on, so the figure
    below it is never showing a different date from the grid above it.
  */
  const [day, setDay] = useState(() => new Date());

  const dayDoses: DayDose[] = useMemo(() => {
    const names = new Map(items.map((i) => [i.id, i.peptideName]));
    return (logs.data ?? [])
      .filter((l) => {
        const t = new Date(l.takenAt);
        return (
          t.getFullYear() === day.getFullYear() &&
          t.getMonth() === day.getMonth() &&
          t.getDate() === day.getDate()
        );
      })
      .map((l) => ({ site: l.site, peptideName: names.get(l.stackItemId) ?? "Dose" }));
  }, [logs.data, items, day]);
  const who = grant?.patient?.name || grant?.patient?.email || "Patient";

  return (
    <Modal visible={grant !== null} animationType="slide" onRequestClose={onClose}>
      <PhoneModalFrame backgroundColor={colors.bg}>
        <ScrollView contentContainerStyle={{ padding: space.xl, paddingBottom: space.section, gap: space.lg }}>
          {/*
            THE SAME HEADER THE CONVERSATION HAS, because this is the same
            kind of thing: somebody you drilled into from a list. It said
            "Done" on the right, which is what you press when you have
            finished filling something in -- there is nothing to fill in
            and nothing to save here, and the way out is back to where you
            came from.

            The second line is what bounds everything underneath it: which
            categories are shared, so a provider can tell an empty section
            from a withheld one before they scroll into it.
          */}
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
            <Pressable
              onPress={onClose}
              hitSlop={HIT}
              accessibilityRole="button"
              accessibilityLabel="Back"
              style={({ pressed }) => ({
                width: 36,
                height: 36,
                marginLeft: -space.sm,
                alignItems: "center",
                justifyContent: "center",
                opacity: pressed ? 0.6 : 1,
                transform: [{ rotate: "180deg" }],
              })}
            >
              <ChevronRight size={18} color={colors.ink2} />
            </Pressable>

            <Initials name={who} />

            <View style={{ flex: 1 }}>
              <Text style={type.headingSm} numberOfLines={1}>{who}</Text>
              <Text style={type.metaSm} numberOfLines={1}>
                {grant ? grantedScopes(grant) : "Read only"}
              </Text>
            </View>

            {onMessage && (
              <Pressable
                onPress={onMessage}
                hitSlop={HIT}
                accessibilityRole="button"
                accessibilityLabel={"Message " + who}
                style={({ pressed }) => ({
                  width: 40,
                  height: 40,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: radii.md,
                  borderWidth: 1,
                  borderColor: colors.hairline,
                  backgroundColor: colors.panel,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <ChatIcon size={18} color={colors.ink2} />
              </Pressable>
            )}
          </View>

          {!grant?.scopeStack ? (
            <NotShared what="Stack items" />
          ) : items.length === 0 ? (
            <Text style={type.meta}>Nothing in their stack.</Text>
          ) : (
            <View
              style={{
                borderWidth: 1,
                borderColor: colors.hairline,
                backgroundColor: colors.panel,
                borderRadius: radii.md,
                overflow: "hidden",
              }}
            >
              {items.map((item, i) => (
                <View
                  key={item.id}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                    padding: space.md,
                    borderTopWidth: i === 0 ? 0 : 1,
                    borderTopColor: colors.hairline,
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={type.headingSm}>{item.peptideName}</Text>
                    <Text style={{ marginTop: 3 }}>
                      <Text style={{ fontFamily: font.numeralMedium, fontSize: 16, color: colors.ink }}>
                        {doseParts(item.dose, item.unit).value}
                      </Text>
                      <Text style={{ fontFamily: font.regular, fontSize: 13, color: colors.ink3 }}>
                        {DOSE_GAP + doseParts(item.dose, item.unit).unit}
                      </Text>
                    </Text>
                    <Text style={type.metaSm} numberOfLines={1}>
                      {item.frequency}
                      {item.route ? ` · ${item.route}` : ""}
                    </Text>
                  </View>
                  <RouteMark route={item.route} />
                </View>
              ))}
            </View>
          )}

          <SectionLabel>Schedule</SectionLabel>

          {/*
            The calendar needs both halves to mean anything: the schedule
            comes from the stack and whether it happened comes from the
            logs. With only one of the two shared it would draw a month of
            days that all look the same, which is worse than saying nothing.
          */}
          {grant?.scopeStack && grant?.scopeLogs ? (
            <View
              style={{
                borderWidth: 1,
                borderColor: colors.hairline,
                backgroundColor: colors.panel,
                borderRadius: radii.md,
                padding: space.lg,
              }}
            >
              <MonthCalendar items={items} logs={logs.data ?? []} onPick={setDay} />
            </View>
          ) : (
            <NotShared what="Doses" />
          )}

          {/*
            Under the calendar rather than beside it, because it is an
            answer to the question the calendar just asked: you tapped a
            date, here is that date on the body. Gated on the same two
            scopes as the calendar -- it is drawn entirely from the logs,
            and the peptide names on the key come from the stack.
          */}
          {grant?.scopeStack && grant?.scopeLogs && (
            <Panel>
              <Text style={{ fontFamily: font.medium, fontSize: 14, color: colors.ink }}>
                {day.toLocaleDateString(undefined, {
                  weekday: "long",
                  month: "short",
                  day: "numeric",
                })}
              </Text>
              <BodyDay doses={dayDoses} />
            </Panel>
          )}

          {/*
            CHECK-INS AND FUEL, which the patient has to turn on: both
            default to off when an invite is minted, so most records will
            say they are not shared and that is the feature rather than a
            gap. See the note at the top of this file for why a withheld
            category is stated instead of hidden.
          */}
          <SectionLabel>Check-ins</SectionLabel>

          {!grant?.scopeCheckins ? (
            <NotShared what="Check-ins" />
          ) : entries.length === 0 ? (
            <Panel>
              <Text style={type.meta}>No check-ins yet.</Text>
            </Panel>
          ) : (
            <Panel>
              {entries.slice(0, 12).map((c, i) => (
                <CheckinRow key={c.id} entry={c} first={i === 0} />
              ))}
              {entries.length > 12 && (
                <Text style={type.metaSm}>Showing the 12 most recent of {entries.length}.</Text>
              )}
            </Panel>
          )}

          <SectionLabel>Fuel</SectionLabel>

          {!grant?.scopeNutrition ? (
            <NotShared what="Nutrition logs" />
          ) : (
            <Panel>
              <FuelSummary entries={nutrition.data ?? []} />
            </Panel>
          )}
        </ScrollView>
      </PhoneModalFrame>
    </Modal>
  );
}

/*
  THE FOOD LOG, AS A CLINICIAN SEES IT.

  Not the diary. Rendering somebody's full list of meals into a read-only
  scroll is a different screen from this one, and what a provider needs at a
  glance is whether the person is logging at all, roughly what they are
  taking in, and whether meals are being finished -- the appetite question,
  which on these drugs is the one that changes decisions.

  EVERY FIGURE HERE IS THE PATIENT'S OWN, and the arithmetic is the same
  module the patient's own screen uses, so the two can never disagree. No
  target is drawn, nothing is scored, nothing is flagged. A provider reading
  "1,320 kcal a day over 5 logged days" can decide what that means; an app
  printing "below target" would have decided for them, which is both outside
  what this app may do and outside what it could possibly know.

  AND IT SAYS WHAT IT DOES NOT KNOW. Most entries in a log with no food
  database behind it carry no numbers at all, so an average drawn without
  saying how thin the evidence under it is would be the most misleading thing
  on this screen. The count of unmeasured entries is not a footnote here, it
  is what tells a clinician how far to trust the figure above it.
*/
function FuelSummary({ entries }: { entries: FoodEntry[] }) {
  const summary = useMemo(() => {
    if (entries.length === 0) return null;

    const kcal = average(entries, "kcal", 7);
    const protein = average(entries, "proteinG", 7);

    /* The last seven days on the reader's clock. Close enough for a
       summary, and the alternative is shipping the patient's timezone
       around with every row. */
    const cutoff = startOfDay(new Date());
    cutoff.setDate(cutoff.getDate() - 6);
    const recent = entries.filter((e) => new Date(e.loggedAt) >= cutoff);

    const days = new Set(
      recent.map((e) => startOfDay(new Date(e.loggedAt)).getTime()),
    ).size;
    const barely = recent.filter((e) => e.portion === "BARELY");
    const unfinished = recent.filter(
      (e) => e.portion === "PARTIAL" || e.portion === "BARELY",
    );
    const rough = recent.filter((e) => (e.symptom ?? 0) >= 2);
    const missing = recent.filter(
      (e) =>
        e.kcal === null &&
        e.proteinG === null &&
        e.carbsG === null &&
        e.fatG === null,
    );

    return { kcal, protein, days, recent, barely, unfinished, rough, missing };
  }, [entries]);

  if (summary === null) {
    return <Text style={type.meta}>Nothing logged yet.</Text>;
  }

  const { kcal, protein, days, recent, barely, unfinished, rough, missing } = summary;

  return (
    <View style={{ gap: space.sm }}>
      {(kcal || protein) && (
        <Text style={{ fontFamily: font.numeralMedium, fontSize: 20, color: colors.ink }}>
          {kcal ? num(kcal.value) : ""}
          {kcal ? <Text style={{ fontSize: 13, color: colors.ink3 }}> kcal</Text> : null}
          {kcal && protein ? <Text style={{ color: colors.ink3 }}>{"  ·  "}</Text> : null}
          {protein ? num(protein.value) : ""}
          {protein ? (
            <Text style={{ fontSize: 13, color: colors.ink3 }}>g protein</Text>
          ) : null}
          <Text style={{ fontFamily: font.regular, fontSize: 13, color: colors.ink3 }}>
            {" a day"}
          </Text>
        </Text>
      )}

      <Text style={type.meta}>
        {recent.length} {recent.length === 1 ? "entry" : "entries"} on {days}{" "}
        {days === 1 ? "day" : "days"}, last seven
      </Text>

      {/*
        THE APPETITE LINE, and the reason the portion field exists at all. A
        week of meals that were started and not finished is what a dose
        conversation turns on, and a calorie average hides it completely:
        the same average comes from eating less at each meal and from eating
        normally but less often.
      */}
      {unfinished.length > 0 && (
        <Text style={type.meta}>
          {unfinished.length} of {recent.length} not finished
          {barely.length > 0 ? `, ${barely.length} barely touched` : ""}
        </Text>
      )}

      {/* Their own word for it, counted. Not interpreted, not graded. */}
      {rough.length > 0 && (
        <Text style={type.meta}>{rough.length} they marked rough or worse</Text>
      )}

      {missing.length > 0 && (
        <Text style={type.metaSm}>
          {missing.length} of {recent.length} with no numbers entered
        </Text>
      )}
    </View>
  );
}
