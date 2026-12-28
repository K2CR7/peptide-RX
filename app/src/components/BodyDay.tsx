/*
ONE DAY ON THE BODY, READ ONLY.

What a provider gets when they tap a date in a patient's record: not just
which peptides were due and whether they were taken, but WHERE they went.
A list can say "Retatrutide, 1mg, 1/1". Only the figure can say that it
went in the same place as the three before it, which is the single thing a
rotation chart exists to make visible and the reason this screen is worth
drawing at all.

DELIBERATELY NOT BodyToday. That component is built to be injected into:
it carries pending doses, a confirm bar, touch targets sized so a mistap
cannot write the wrong site into a medical record, and a recommendation
for where to go next. None of that belongs in a window onto somebody
else's record, and a read-only prop threaded through all of it would be
one boolean standing between a provider and writing to a patient's chart.
A separate, smaller component cannot do the wrong thing because it has no
code for it.

There is no recommendation here for the same reason. Telling a clinician
where their patient should inject next is the app giving medical advice,
which is the one thing it is built not to do.
*/
import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import Svg, { Circle, G, Text as SvgLabel } from "react-native-svg";
import { BodyCloud } from "./BodyCloud";
import { ROUTE_SITES, type BodyView, canonSite } from "../lib/injectionSites";
import { colors, font, radii, space, type } from "../theme";

const VB_W = 200;
const VB_H = 360;
const VIEWS: BodyView[] = ["front", "back"];

/** Every site the app knows, by id, across every route. */
const ALL_SITES = new Map(
  Object.values(ROUTE_SITES)
    .flat()
    .map((s) => [s.id, s]),
);

export interface DayDose {
  /** Canonical site id, or null for a dose that pinned nothing. */
  site: string | null;
  peptideName: string;
}

export function BodyDay({ doses, width = 240 }: { doses: DayDose[]; width?: number }) {
  /*
    One entry per PLACE, not per dose. Two doses in one spot on one day is
    a thing that happens and is worth seeing, so the key says both names
    against one number rather than drawing two marks on top of each other.
  */
  const marks = useMemo(() => {
    const byPlace = new Map<string, string[]>();
    doses.forEach((d) => {
      if (!d.site) return;
      const id = canonSite(d.site);
      if (!ALL_SITES.has(id)) return;
      const names = byPlace.get(id) ?? [];
      if (!names.includes(d.peptideName)) names.push(d.peptideName);
      byPlace.set(id, names);
    });
    return [...byPlace.entries()].map(([id, names], i) => ({
      site: ALL_SITES.get(id)!,
      names,
      n: i + 1,
    }));
  }, [doses]);

  /* Open on the side something actually happened on. */
  const [view, setView] = useState<BodyView>(() => marks[0]?.site.view ?? "front");

  const height = (width / VB_W) * VB_H;
  const here = marks.filter((m) => m.site.view === view);
  const unplaced = doses.filter((d) => !d.site);

  return (
    <View style={{ gap: space.sm }}>
      <View style={{ flexDirection: "row", alignSelf: "center", gap: space.xs }}>
        {VIEWS.map((v) => {
          const on = v === view;
          return (
            <Pressable
              key={v}
              onPress={() => setView(v)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={v === "front" ? "Front view" : "Back view"}
              style={({ pressed }) => ({
                minHeight: 34,
                paddingHorizontal: 16,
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

      <View style={{ alignSelf: "center" }}>
        <Svg width={width} height={height} viewBox={`0 0 ${VB_W} ${VB_H}`}>
          <BodyCloud view={view} />
          {here.map((m) => (
            <G key={m.site.id}>
              {/* A ring of page colour, so a mark on a busy part of the
                  stipple still reads as one object rather than as a darker
                  patch of drawing. */}
              <Circle cx={m.site.x} cy={m.site.y} r={9.4} fill={colors.bg} />
              <Circle cx={m.site.x} cy={m.site.y} r={7.6} fill={colors.signalInk} />
              <SvgLabel
                x={m.site.x}
                y={m.site.y + 3.1}
                fontSize={9}
                fontFamily={font.numeralMedium}
                fill={colors.onSignal}
                textAnchor="middle"
              >
                {String(m.n)}
              </SvgLabel>
            </G>
          ))}
        </Svg>
      </View>

      <Text style={[type.metaSm, { alignSelf: "center" }]}>
        {view === "front" ? "Front · their left is on the right" : "Back · their left is on the left"}
      </Text>

      {/*
        The key, for the side on screen. Numbers on the figure and names
        underneath, for the same reason the patient's own figure does it:
        names placed next to clustered marks overprint each other.
      */}
      {here.map((m) => (
        <View key={m.site.id} style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
          <View
            style={{
              width: 18,
              height: 18,
              borderRadius: 9,
              backgroundColor: colors.signalInk,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text style={{ fontFamily: font.numeralMedium, fontSize: 11, color: colors.onSignal }}>
              {m.n}
            </Text>
          </View>
          <Text style={{ fontFamily: font.medium, fontSize: 14, color: colors.ink }} numberOfLines={1}>
            {m.names.join(", ")}
          </Text>
          <Text style={[type.metaSm, { flex: 1, textAlign: "right" }]} numberOfLines={1}>
            {m.site.label}
          </Text>
        </View>
      ))}

      {marks.length > 0 && here.length === 0 && (
        <Text style={[type.metaSm, { alignSelf: "center" }]}>Nothing on this side.</Text>
      )}

      {marks.length === 0 && (
        <Text style={[type.meta, { alignSelf: "center" }]}>Nothing logged on this day.</Text>
      )}

      {/*
        An oral or nasal dose pins the mouth or the nose, so it draws like
        anything else. A dose with NO site is a row the patient logged
        before sites existed, or one the server stored without one -- it
        happened, so it is counted here rather than dropped because the
        figure has nowhere to put it.
      */}
      {unplaced.length > 0 && (
        <Text style={[type.metaSm, { alignSelf: "center" }]}>
          {unplaced.length === 1
            ? "1 dose logged with no site"
            : `${unplaced.length} doses logged with no site`}
        </Text>
      )}
    </View>
  );
}
