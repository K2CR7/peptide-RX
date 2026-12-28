/*
THE SHAPE OF A CONVERSATION, with no React in it.

Grouping messages is the fiddliest arithmetic in the sharing feature and it
is also the part a rendered screenshot cannot verify: whether the third
bubble in a run has squared its top corner is not something anyone will
notice by eye, and it is exactly the kind of thing that silently breaks
when a date helper changes. So it lives here as pure functions over plain
data, importable by a check script that never mounts a component.

Thread.tsx draws these rows and decides nothing about them.
*/

/** A run breaks when the speaker changes or this much time passes. */
export const GROUP_MS = 5 * 60 * 1000;
/** A gap this long earns a divider carrying the clock time. */
export const JUMP_MS = 15 * 60 * 1000;

export const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

export const startOfDay = (d: Date) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/**
 * The day a message was sent, in words for as long as words are useful.
 *
 * Today and Yesterday, then the weekday for the rest of the week, then the
 * date, then the date with a year. A thread read six months later still
 * wants to say "12 Mar" rather than a weekday that could be any of thirty.
 *
 * `now` is a parameter so this is testable at all. A function that reads
 * the clock itself can only be checked on the day it is run.
 */
export function dayLabel(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  const days = Math.round((startOfDay(now) - startOfDay(d)) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return d.toLocaleDateString(undefined, { weekday: "long" });
  if (d.getFullYear() === now.getFullYear()) {
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

/** The long form, for a screen reader and for the tap-to-reveal line. */
export const spoken = (iso: string) =>
  new Date(iso).toLocaleString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

/*
  A MESSAGE THIS DEVICE HAS WRITTEN BUT THE SERVER HAS NOT CONFIRMED.

  It carries a client id so the bubble can be drawn, replaced and retried
  without ever being confused for a real row: the server's ids are cuids
  and these are not, and the outbox is cleared by the mutation that
  succeeded rather than by matching text.
*/
export interface Outgoing {
  id: string;
  body: string;
  createdAt: string;
  failed: boolean;
}

/** What the list actually renders, after grouping. */
export type Row =
  | { kind: "divider"; key: string; label: string }
  | {
      kind: "message";
      key: string;
      id: string;
      body: string;
      createdAt: string;
      mine: boolean;
      /** Opens a run: gets the full corner on its leading tail side. */
      first: boolean;
      /** Closes a run: gets the full corner on its trailing tail side. */
      last: boolean;
      /** Set only for a message still in this device's outbox. */
      sending?: boolean;
      failed?: boolean;
    };

/** The minimum of a stored message that grouping actually reads. */
export interface ThreadMessage {
  id: string;
  body: string;
  senderId: string;
  createdAt: string;
}

/**
 * Messages and anything still in flight, as the rows the list draws.
 *
 * Grouping is decided here rather than in the renderer because it needs
 * both neighbours of every message, and a component that can only see its
 * own props cannot know whether it is the end of a run.
 *
 * ANYTHING UNSENT GOES LAST, unconditionally. Sorting the combined list by
 * timestamp would be more principled and is wrong in the one case that
 * matters: a device whose clock is behind the server's would file the
 * message you just typed above a reply you are looking at.
 */
export function buildRows(
  messages: ThreadMessage[],
  outbox: Outgoing[],
  meId: string,
  now: Date = new Date(),
): Row[] {
  const all = [
    ...messages.map((m) => ({
      id: m.id,
      body: m.body,
      createdAt: m.createdAt,
      mine: m.senderId === meId,
      sending: false,
      failed: false,
    })),
    ...outbox.map((o) => ({
      id: o.id,
      body: o.body,
      createdAt: o.createdAt,
      mine: true,
      sending: !o.failed,
      failed: o.failed,
    })),
  ];

  const rows: Row[] = [];
  all.forEach((m, i) => {
    const prev = i > 0 ? all[i - 1] : null;
    const next = i + 1 < all.length ? all[i + 1] : null;

    const t = new Date(m.createdAt).getTime();
    const prevT = prev ? new Date(prev.createdAt).getTime() : 0;
    const nextT = next ? new Date(next.createdAt).getTime() : 0;

    const newDay =
      !prev || startOfDay(new Date(m.createdAt)) !== startOfDay(new Date(prev.createdAt));
    const bigGap = !!prev && !newDay && t - prevT > JUMP_MS;

    if (newDay) rows.push({ kind: "divider", key: `d-${m.id}`, label: dayLabel(m.createdAt, now) });
    else if (bigGap) rows.push({ kind: "divider", key: `t-${m.id}`, label: clock(m.createdAt) });

    /*
      A DIVIDER ALWAYS OPENS A RUN AND THE MESSAGE BEFORE IT ALWAYS CLOSES
      ONE. Without that, two messages from the same person either side of a
      day break would square the corners that face each other across the
      divider, and the squared corner would be pointing at nothing.
    */
    const first = newDay || bigGap || !prev || prev.mine !== m.mine || t - prevT > GROUP_MS;
    const last =
      !next ||
      next.mine !== m.mine ||
      nextT - t > GROUP_MS ||
      startOfDay(new Date(next.createdAt)) !== startOfDay(new Date(m.createdAt));

    rows.push({
      kind: "message",
      key: m.id,
      id: m.id,
      body: m.body,
      createdAt: m.createdAt,
      mine: m.mine,
      first,
      last,
      sending: m.sending,
      failed: m.failed,
    });
  });

  return rows;
}
