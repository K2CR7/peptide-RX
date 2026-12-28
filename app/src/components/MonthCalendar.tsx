/*
The month, as a calendar.

What this replaces on the Week tab: a seven-column grid of peptides against
weekdays. That grid answered "what is this week" and nothing else -- it
could not show you last month, it had no concept of a date you could point
at, and the only way to ask "what did I do on the 8th" was to count columns.

A calendar is the format people already know how to read, so the whole of
the chrome -- month name, arrows, weekday header -- costs no explanation.
Picking a day puts that day's doses underneath it.

THE WEEK STARTS ON MONDAY, not Sunday as the reference does. Every other
surface in this app is Monday-first -- `scheduleDays` is 1..7 from Monday,
the week grid's letters start at M -- and a calendar that disagreed with
the schedule it is drawing would be a genuine source of off-by-one
mistakes, which on a dosing record is not a cosmetic problem.

THE GRID IS DATES. Nothing sits under them -- no dots, rings, bars, counts
or key. Every version of this that put per-day status in the cells made a
page of 35 little readouts that had to be scanned one at a time, which is
slower than reading nothing and asking the one day you care about.

So the status lives in the panel, and you get it by tapping. The grid's
only state is the two things a calendar is allowed: a ring on today, and a
fill on the day you picked.

In the panel, a missed dose reads X rather than 0, because zero of one is
also what an upcoming dose reads, and those are not the same fact. The
difference is carried by the character, not by a colour -- the deuteranopia
rule in theme.ts means hue can only ever repeat something the text said.
*/
import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { startOfDay as midnight, sameDay } from "../lib/day";
import { dayKey, isDueOn, loggedCountsByDay, tallyDay } from "../lib/doses";
import type { InjectionLog, StackItem } from "../lib/queries";
import { DOSE_GAP, doseParts } from "../lib/dose";
import { colors, font, radii, space, type } from "../theme";

const DOW = ["M", "T", "W", "T", "F", "S", "S"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/* midnight and sameDay were local copies of what lib/day.ts now owns. */

/** Monday-first index, 0..6. JS getDay() is Sunday-first. */
const dowIndex = (d: Date) => (d.getDay() + 6) % 7;

/**
 * The cells of a month grid: whole weeks, so the first row starts on a
 * Monday and the last finishes on a Sunday. Days from the neighbouring
 * months are included and marked, because a grid with holes in it reads as
 * missing data rather than as the month ending.
 */
function monthGrid(anchor: Date): { date: Date; outside: boolean }[] {
  const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const start = new Date(first);
  start.setDate(1 - dowIndex(first));

  const cells: { date: Date; outside: boolean }[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    cells.push({ date: d, outside: d.getMonth() !== anchor.getMonth() });
    // Stop after a whole week once the month is behind us, so a short month
    // does not draw a blank trailing row.
    if (i % 7 === 6 && d.getMonth() !== anchor.getMonth() && d > first) break;
  }
  return cells;
}

export function MonthCalendar({
  items,
  logs,
  onPick,
}: {
  items: StackItem[];
  logs: InjectionLog[];
  /*
    Told, not asked. The calendar owns which day is selected -- it has the
    grid, the month and the arrows -- so anything that wants to draw more
    about that day (a provider's record draws the body for it) is handed
    the date rather than keeping a second copy of the selection that could
    disagree with the ring on the grid.
  */
  onPick?: (day: Date) => void;
}) {
  const today = midnight(new Date());
  const [anchor, setAnchor] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [picked, setPicked] = useState<Date>(today);

  const counts = useMemo(() => loggedCountsByDay(logs), [logs]);
  const cells = useMemo(() => monthGrid(anchor), [anchor]);

  /** Doses owed and done on one date, across the whole stack. */
  const tally = (date: Date) => {
    const byItem = counts.get(dayKey(date));
    let done = 0;
    let due = 0;
    items.forEach((i) => {
      if (!isDueOn(i, date)) return;
      const t = tallyDay(i, byItem?.get(i.id) ?? 0);
      done += t.done;
      due += t.due;
    });
    return { done, due };
  };

  /** What the picked day actually owed, item by item, for the panel. */
  const detail = useMemo(() => {
    const byItem = counts.get(dayKey(picked));
    return items
      .filter((i) => isDueOn(i, picked))
      .map((i) => ({ item: i, ...tallyDay(i, byItem?.get(i.id) ?? 0) }));
  }, [items, counts, picked]);

  const step = (by: number) =>
    setAnchor((a) => new Date(a.getFullYear(), a.getMonth() + by, 1));

  const arrow = (dir: -1 | 1, label: string, glyph: string) => (
    <Pressable
      onPress={() => step(dir)}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        width: 36,
        height: 36,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: radii.md,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Text style={{ fontFamily: font.medium, fontSize: 19, color: colors.ink2 }}>{glyph}</Text>
    </Pressable>
  );

  return (
    <View style={{ gap: space.md }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        {arrow(-1, "Previous month", "\u2039")}
        <Text style={type.heading}>
          {MONTHS[anchor.getMonth()]} {anchor.getFullYear()}
        </Text>
        {arrow(1, "Next month", "\u203A")}
      </View>

      <View style={{ flexDirection: "row" }}>
        {DOW.map((d, i) => (
          <Text
            key={i}
            style={[type.metaSm, { flex: 1, textAlign: "center", color: colors.ink3 }]}
          >
            {d}
          </Text>
        ))}
      </View>

      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {cells.map(({ date, outside }) => {
          const on = sameDay(date, picked);
          const isToday = sameDay(date, today);
          return (
            <Pressable
              key={date.toISOString()}
              onPress={() => {
                setPicked(date);
                onPick?.(date);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${date.getDate()} ${MONTHS[date.getMonth()]}`}
              style={{ width: `${100 / 7}%`, alignItems: "center", paddingVertical: 4 }}
            >
              <View
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 17,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: on ? colors.signalInk : "transparent",
                  // Today is ringed rather than filled, so "where I am" and
                  // "what I picked" never look like the same thing.
                  borderWidth: isToday && !on ? 1 : 0,
                  borderColor: colors.signalDim,
                }}
              >
                <Text
                  style={{
                    fontFamily: font.numeralMedium,
                    fontSize: 15,
                    color: on ? colors.bg : outside ? colors.hairline2 : colors.ink,
                  }}
                >
                  {date.getDate()}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      {/*
        The picked day, written out. The grid can only ever carry one mark
        per date; this is where the day stops being a dot and says which
        peptides, at what dose, and how many of them actually went in.
      */}
      <View style={{ gap: space.sm, borderTopWidth: 1, borderTopColor: colors.hairline, paddingTop: space.md }}>
        <Text style={type.headingSm}>
          {DOW_FULL[dowIndex(picked)]}, {picked.getDate()} {MONTHS[picked.getMonth()]}
        </Text>

        {detail.length === 0 ? (
          <Text style={type.meta}>Nothing scheduled.</Text>
        ) : (
          detail.map(({ item, done, due }) => (
            <View
              key={item.id}
              style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}
            >
              <Text style={{ fontFamily: font.semibold, fontSize: 14, color: colors.ink, flex: 1 }} numberOfLines={1}>
                {item.peptideName}
              </Text>
              <Text style={type.metaSm}>
                {doseParts(item.dose, item.unit).value}
                {DOSE_GAP + doseParts(item.dose, item.unit).unit}
              </Text>
              <Text
                style={{
                  fontFamily: font.numeralMedium,
                  fontSize: 13,
                  minWidth: 30,
                  textAlign: "right",
                  color:
                    done >= due ? colors.signalInk : done === 0 && picked < today ? colors.amber : colors.ink3,
                }}
              >
                {done === 0 && picked < today ? "X" : `${done}/${due}`}
              </Text>
            </View>
          ))
        )}
      </View>
    </View>
  );
}

const DOW_FULL = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
