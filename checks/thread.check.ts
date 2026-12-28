/*
  The conversation's shape, checked without rendering it.

  This imports the REAL module the screen imports -- lib/thread.ts has no
  React and no react-native in it for exactly this reason. A check script
  that reimplemented the grouping would only ever prove the reimplementation
  agreed with itself.

  What is actually at stake: `first` and `last` decide which corners of a
  bubble square off, and a wrong answer there is invisible in a screenshot
  and permanent in the code.
*/
import {
  type Outgoing,
  type Row,
  type ThreadMessage,
  buildRows,
  dayLabel,
} from "../app/src/lib/thread";

let pass = 0, fail = 0;
const ok = (name: string, cond: boolean, extra = "") => {
  if (cond) { pass++; console.log("  PASS  " + name); }
  else { fail++; console.log("  FAIL  " + name + (extra ? "  <- " + extra : "")); }
};

const ME = "me";
const THEM = "them";

/** A fixed clock, so "Today" means the same thing every run. */
const NOW = new Date("2026-12-27T20:00:00");
const at = (iso: string) => new Date(iso).toISOString();

let n = 0;
const msg = (who: string, iso: string, body = "x"): ThreadMessage => ({
  id: `m${++n}`,
  body,
  senderId: who,
  createdAt: at(iso),
});

const build = (ms: ThreadMessage[], out: Outgoing[] = []) => buildRows(ms, out, ME, NOW);
const only = (rows: Row[]) => rows.filter((r): r is Extract<Row, { kind: "message" }> => r.kind === "message");
const dividers = (rows: Row[]) => rows.filter((r) => r.kind === "divider").map((r) => (r as { label: string }).label);
const shape = (rows: Row[]) => only(rows).map((m) => `${m.first ? "F" : "-"}${m.last ? "L" : "-"}`).join(" ");

console.log("");
console.log("=== a single message is a run of one ===");
{
  const rows = build([msg(ME, "2026-12-27T10:00:00")]);
  ok("it both opens and closes its run", shape(rows) === "FL", shape(rows));
  ok("and gets one day divider", dividers(rows).length === 1, dividers(rows).join("|"));
}

console.log("");
console.log("=== three from one person, inside the window ===");
{
  const rows = build([
    msg(ME, "2026-12-27T10:00:00"),
    msg(ME, "2026-12-27T10:01:00"),
    msg(ME, "2026-12-27T10:02:00"),
  ]);
  ok("only the first opens and only the last closes", shape(rows) === "F- -- -L", shape(rows));
  ok("no divider between them", dividers(rows).length === 1, dividers(rows).join("|"));
}

console.log("");
console.log("=== a change of speaker breaks the run ===");
{
  const rows = build([
    msg(ME, "2026-12-27T10:00:00"),
    msg(ME, "2026-12-27T10:01:00"),
    msg(THEM, "2026-12-27T10:02:00"),
    msg(ME, "2026-12-27T10:03:00"),
  ]);
  ok("each side's run closes at the handover", shape(rows) === "F- -L FL FL", shape(rows));
  ok("and the sides are read from the sender id",
     only(rows).map((m) => (m.mine ? "me" : "them")).join(" ") === "me me them me");
}

console.log("");
console.log("=== time breaks a run on its own ===");
{
  // Six minutes: past the 5 minute group window, inside the 15 minute
  // divider window. The run must break with no divider drawn.
  const rows = build([
    msg(ME, "2026-12-27T10:00:00"),
    msg(ME, "2026-12-27T10:06:00"),
  ]);
  ok("six minutes starts a new run", shape(rows) === "FL FL", shape(rows));
  ok("but does not earn a divider", dividers(rows).length === 1, dividers(rows).join("|"));
}

console.log("");
console.log("=== a long gap earns a divider ===");
{
  const rows = build([
    msg(ME, "2026-12-27T10:00:00"),
    msg(ME, "2026-12-27T11:30:00"),
  ]);
  ok("two dividers: the day, then the gap", dividers(rows).length === 2, dividers(rows).join("|"));
  ok("the second one is a clock time, not a day",
     /\d/.test(dividers(rows)[1]) && dividers(rows)[1] !== "Today", dividers(rows)[1]);
  ok("and the run breaks across it", shape(rows) === "FL FL", shape(rows));
}

console.log("");
console.log("=== a day boundary always breaks a run ===");
{
  // Same speaker, ninety seconds apart, across midnight. The group window
  // would keep these together; the day divider must not have a squared
  // corner pointing at it.
  const rows = build([
    msg(ME, "2026-12-26T23:59:00"),
    msg(ME, "2026-12-27T00:00:30"),
  ]);
  ok("the earlier message closes its run", only(rows)[0].last === true);
  ok("the later message opens one", only(rows)[1].first === true);
  ok("two day dividers", dividers(rows).length === 2, dividers(rows).join("|"));
  ok("labelled Yesterday then Today",
     dividers(rows)[0] === "Yesterday" && dividers(rows)[1] === "Today",
     dividers(rows).join("|"));
}

console.log("");
console.log("=== what the day is called ===");
ok("today is Today", dayLabel(at("2026-12-27T08:00:00"), NOW) === "Today");
ok("yesterday is Yesterday", dayLabel(at("2026-12-26T08:00:00"), NOW) === "Yesterday");
ok("four days back is a weekday",
   dayLabel(at("2026-12-23T08:00:00"), NOW) === new Date("2026-12-23T08:00:00").toLocaleDateString(undefined, { weekday: "long" }),
   dayLabel(at("2026-12-23T08:00:00"), NOW));
{
  const old = dayLabel(at("2026-11-02T08:00:00"), NOW);
  ok("three weeks back is a date, not a weekday", /\d/.test(old), old);
  ok("and carries no year, being this year", !old.includes("2026"), old);
  const older = dayLabel(at("2025-03-12T08:00:00"), NOW);
  ok("last year carries the year", older.includes("2025"), older);
}

console.log("");
console.log("=== anything unsent sits at the end ===");
{
  const out: Outgoing[] = [
    { id: "o1", body: "in flight", createdAt: at("2026-12-27T09:00:00"), failed: false },
  ];
  // Deliberately stamped an hour BEFORE the confirmed message: a device with
  // a slow clock must not file what you just typed above a reply you can see.
  const rows = build([msg(THEM, "2026-12-27T10:00:00", "reply")], out);
  const bodies = only(rows).map((m) => m.body);
  ok("the unsent one is last whatever its timestamp says",
     bodies.join("|") === "reply|in flight", bodies.join("|"));
  ok("it is marked as sending", only(rows)[1].sending === true);
  ok("and is drawn as mine", only(rows)[1].mine === true);
  ok("the confirmed one is not sending", only(rows)[0].sending === false);
}

console.log("");
console.log("=== a failure is a state, not a disappearance ===");
{
  const out: Outgoing[] = [
    { id: "o1", body: "did not go", createdAt: at("2026-12-27T10:05:00"), failed: true },
  ];
  const rows = build([], out);
  ok("the message is still drawn", only(rows).length === 1);
  ok("marked failed", only(rows)[0].failed === true);
  ok("and NOT marked sending", only(rows)[0].sending === false);
  ok("it keeps its text", only(rows)[0].body === "did not go");
}

console.log("");
console.log("=== every row has its own key ===");
{
  const rows = build(
    [
      msg(ME, "2026-12-26T10:00:00"),
      msg(THEM, "2026-12-26T12:00:00"),
      msg(ME, "2026-12-27T09:00:00"),
      msg(ME, "2026-12-27T09:01:00"),
    ],
    [{ id: "o1", body: "z", createdAt: at("2026-12-27T09:02:00"), failed: false }],
  );
  const keys = rows.map((r) => r.key);
  ok("no two rows collide", new Set(keys).size === keys.length, keys.join(" "));
  // A divider is keyed off the message it precedes, so the prefix is the
  // only thing keeping the two apart. Checked explicitly: without it React
  // would see two children claiming one identity and silently drop one.
  const divKeys = rows.filter((r) => r.kind === "divider").map((r) => r.key);
  ok("every divider key is prefixed off its message", divKeys.every((k) => /^[dt]-/.test(k)), divKeys.join(" "));
  ok("and so collides with no message key",
     divKeys.every((k) => !only(rows).some((m) => m.key === k)), divKeys.join(" "));
}

console.log("");
console.log("=== an empty thread is empty ===");
ok("no messages, no rows", build([]).length === 0);

console.log("");
console.log(`${pass} passed, ${fail} failed`);
console.log("");
process.exit(fail === 0 ? 0 : 1);
