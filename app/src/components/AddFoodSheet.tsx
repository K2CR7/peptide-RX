/*
ADDING A FOOD FROM THE DATABASE.

Two steps on one sheet: find the food, then say how much. The first thing
on screen is what this person has eaten before, because the most common
complaint about detailed trackers is the effort of searching for the same
breakfast every morning, and a recent food is one tap away from being
logged again.

The amount is grams or any of the food's own household measures. The
preview under it is the food's figures scaled to that amount, so what gets
logged is visible before it is logged. The server does the same arithmetic
again from its own copy of the food when the entry is saved; nothing here
is trusted to say what a food contains.

"Quick add" hands off to the typed entry sheet, for the meal out that is
in no database.
*/
import { useEffect, useMemo, useRef, useState } from "react";
import { Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PhoneModalFrame } from "./PhoneModalFrame";
import { Button, ErrorText } from "./primitives";
import { BarcodeIcon, ChevronRight, PlusMark, SearchIcon } from "./icons";
import { BarcodeScanner } from "./BarcodeScanner";
import { type FoodEntry, MEAL_GROUPS, MEAL_LABEL, type MealGroup } from "../lib/food";
import { NUTRIENTS } from "../lib/nutrients";
import { type FoodItem, lookupBarcode, useFood, useFoodSearch, useLogFood } from "../lib/queries";
import { HIT, colors, font, radii, space, type } from "../theme";

const SOURCE_LABEL: Record<string, string> = {
  FOUNDATION: "USDA Foundation",
  SR_LEGACY: "USDA SR Legacy",
  FNDDS: "USDA Survey",
  OFF: "Open Food Facts",
};

/** The figure as it reads in a list: whole above 10, one decimal below. */
const short = (v: number) => (v >= 10 ? String(Math.round(v)) : String(Math.round(v * 10) / 10));

export function AddFoodSheet({
  visible, group, loggedAt, entries, onRepeat, onQuickAdd, onClose,
}: {
  visible: boolean;
  /** The meal the sheet was opened from. The serving step can change it. */
  group: MealGroup;
  /** When the entry happened, for a past day. Absent: now. */
  loggedAt?: string;
  /** The whole log, for the recent foods. */
  entries: FoodEntry[];
  /** A recent typed entry was picked: repeat it in the typed sheet. */
  onRepeat: (e: FoodEntry) => void;
  onQuickAdd: () => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [picked, setPicked] = useState<{ id: number; grams?: number } | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanBusy, setScanBusy] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setQ("");
    setDebounced("");
    setPicked(null);
    setScanning(false);
    setScanError(null);
  }, [visible]);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 220);
    return () => clearTimeout(t);
  }, [q]);

  const search = useFoodSearch(debounced);

  /*
    Most recent first, one row per food (or per typed title), with the
    amount used last time. A typed "lunch out" belongs here as much as a
    database food does: it is something this person eats.
  */
  const recent = useMemo(() => {
    const seen = new Set<string>();
    const out: FoodEntry[] = [];
    for (const e of [...entries].sort((a, b) => b.loggedAt.localeCompare(a.loggedAt))) {
      const k = e.foodId != null ? `f${e.foodId}` : `t${e.meal.trim().toLowerCase()}`;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(e);
      if (out.length >= 12) break;
    }
    return out;
  }, [entries]);

  const onScanned = async (code: string) => {
    setScanning(false);
    setScanBusy(true);
    setScanError(null);
    try {
      const food = await lookupBarcode(code);
      setPicked({ id: food.id });
    } catch {
      setScanError("That barcode is not in Open Food Facts. Search for it by name instead.");
    } finally {
      setScanBusy(false);
    }
  };

  const showRecent = debounced.trim().length < 2;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <PhoneModalFrame backgroundColor={colors.bg}>
        {picked ? (
          <ServingStep
            foodId={picked.id}
            initialGrams={picked.grams}
            initialGroup={group}
            loggedAt={loggedAt}
            onBack={() => setPicked(null)}
            onDone={onClose}
          />
        ) : scanning ? (
          <BarcodeScanner onScanned={onScanned} onCancel={() => setScanning(false)} />
        ) : (
          <View style={{ flex: 1 }}>
            <Header title={`Add to ${MEAL_LABEL[group]}`} right="Cancel" onRight={onClose} />

            <View style={{ paddingHorizontal: space.xl, paddingTop: space.md, gap: space.md }}>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: space.sm,
                  minHeight: 48,
                  paddingHorizontal: 14,
                  borderRadius: radii.xl,
                  borderWidth: 1,
                  borderColor: colors.hairline2,
                  backgroundColor: colors.panel,
                }}
              >
                <SearchIcon size={18} color={colors.ink3} />
                <TextInput
                  value={q}
                  onChangeText={setQ}
                  placeholder="Search foods"
                  placeholderTextColor={colors.ink3}
                  autoFocus
                  autoCorrect={false}
                  returnKeyType="search"
                  accessibilityLabel="Search foods"
                  style={{ flex: 1, fontFamily: font.regular, fontSize: 16, color: colors.ink, padding: 0, minHeight: 46 }}
                />
                {q.length > 0 && (
                  <Pressable onPress={() => setQ("")} hitSlop={HIT} accessibilityRole="button" accessibilityLabel="Clear search">
                    <Text style={{ fontFamily: font.medium, fontSize: 14, color: colors.ink3 }}>Clear</Text>
                  </Pressable>
                )}
              </View>

              <View style={{ flexDirection: "row", gap: space.sm }}>
                {Platform.OS !== "web" && (
                  <Action
                    label="Scan barcode"
                    icon={<BarcodeIcon size={18} color={colors.signalInk} />}
                    onPress={() => setScanning(true)}
                  />
                )}
                <Action
                  label="Quick add"
                  icon={<PlusMark size={14} color={colors.signalInk} />}
                  onPress={onQuickAdd}
                />
              </View>
              {scanBusy && <Text style={type.meta}>Looking up that barcode…</Text>}
              <ErrorText>{scanError}</ErrorText>
            </View>

            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{
                paddingHorizontal: space.xl,
                paddingTop: space.lg,
                paddingBottom: Math.max(insets.bottom, space.lg) + space.lg,
                gap: space.sm,
              }}
            >
              {showRecent ? (
                recent.length > 0 ? (
                  <>
                    <Text style={type.label}>Recent</Text>
                    <List>
                      {recent.map((e, i) => (
                        <ResultRow
                          key={e.id}
                          first={i === 0}
                          title={e.meal}
                          detail={e.foodId != null && e.grams != null ? `${short(e.grams)} g last time` : "Typed in"}
                          figure={e.kcal != null ? `${e.kcal} kcal` : undefined}
                          onPress={() =>
                            e.foodId != null ? setPicked({ id: e.foodId, grams: e.grams ?? undefined }) : onRepeat(e)
                          }
                        />
                      ))}
                    </List>
                  </>
                ) : (
                  <Text style={[type.meta, { paddingTop: space.sm }]}>
                    Foods you add will show here, so the next time is one tap.
                  </Text>
                )
              ) : search.isLoading ? (
                <Text style={type.meta}>Searching…</Text>
              ) : search.isError ? (
                <ErrorText>Search is not reachable right now.</ErrorText>
              ) : (search.data ?? []).length === 0 ? (
                <Text style={type.meta}>Nothing called that. Try a simpler word, or use Quick add.</Text>
              ) : (
                <List>
                  {(search.data ?? []).map((f, i) => (
                    <ResultRow
                      key={f.id}
                      first={i === 0}
                      title={f.name}
                      detail={SOURCE_LABEL[f.source] ?? f.source}
                      figure={f.nutrients.energy != null ? `${Math.round(f.nutrients.energy)} kcal` : undefined}
                      figureNote="per 100 g"
                      onPress={() => setPicked({ id: f.id })}
                    />
                  ))}
                </List>
              )}

              <Text style={[type.metaSm, { paddingTop: space.md }]}>
                Food data from USDA FoodData Central{Platform.OS !== "web" ? " and Open Food Facts" : ""}.
              </Text>
            </ScrollView>
          </View>
        )}
      </PhoneModalFrame>
    </Modal>
  );
}

/* ─── The serving step ─── */

function ServingStep({
  foodId, initialGrams, initialGroup, loggedAt, onBack, onDone,
}: {
  foodId: number;
  initialGrams?: number;
  initialGroup: MealGroup;
  loggedAt?: string;
  onBack: () => void;
  onDone: () => void;
}) {
  const insets = useSafeAreaInsets();
  const food = useFood(foodId);
  const create = useLogFood();

  /* unit -1 is grams; anything else is an index into the food's portions. */
  const [unit, setUnit] = useState(-1);
  const [amount, setAmount] = useState("");
  const [group, setGroup] = useState<MealGroup>(initialGroup);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  /* First portion and one of it, unless this food was logged before, in which case last time's grams. */
  useEffect(() => {
    if (!food.data || started.current) return;
    started.current = true;
    if (initialGrams) {
      setUnit(-1);
      setAmount(short(initialGrams));
    } else if (food.data.portions.length > 0) {
      setUnit(0);
      setAmount("1");
    } else {
      setUnit(-1);
      setAmount("100");
    }
  }, [food.data, initialGrams]);

  const f: FoodItem | undefined = food.data;
  const count = Number(amount.replace(",", "."));
  const grams = !f || !Number.isFinite(count) || count <= 0
    ? 0
    : unit === -1 ? count : count * (f.portions[unit]?.grams ?? 0);
  const at = (key: string) => {
    const v = f?.nutrients[key];
    return v == null ? null : (v * grams) / 100;
  };
  const known = f ? NUTRIENTS.filter((n) => f.nutrients[n.key] != null).length : 0;

  const save = async () => {
    if (!f || grams <= 0) return;
    setError(null);
    try {
      await create.mutateAsync({
        meal: f.name,
        foodId: f.id,
        grams: Math.round(grams * 10) / 10,
        mealGroup: group,
        ...(loggedAt ? { loggedAt } : {}),
      });
      onDone();
    } catch {
      setError("Could not add that.");
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <Header title="Amount" left="Back" onLeft={onBack} />

      {!f ? (
        <View style={{ padding: space.xl }}>
          {food.isError ? <ErrorText>Could not open that food.</ErrorText> : <Text style={type.meta}>Loading…</Text>}
        </View>
      ) : (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: space.xl, gap: space.xl, paddingBottom: space.section }}
        >
          <View style={{ gap: 4 }}>
            <Text style={type.heading}>{f.name}</Text>
            <Text style={type.meta}>{SOURCE_LABEL[f.source] ?? f.source}</Text>
          </View>

          <View style={{ gap: space.sm }}>
            <Text style={type.label}>{unit === -1 ? "Grams" : "Servings"}</Text>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                minHeight: 52,
                paddingHorizontal: 14,
                borderRadius: radii.xl,
                borderWidth: 1,
                borderColor: colors.hairline2,
                backgroundColor: colors.panel,
              }}
            >
              <TextInput
                value={amount}
                onChangeText={(v) => setAmount(v.replace(/[^0-9.,]/g, "").slice(0, 6))}
                keyboardType="decimal-pad"
                selectTextOnFocus
                accessibilityLabel={unit === -1 ? "Grams" : "Number of servings"}
                style={{ flex: 1, fontFamily: font.numeralMedium, fontSize: 22, color: colors.ink, padding: 0 }}
              />
              {unit !== -1 && grams > 0 && (
                <Text style={{ fontFamily: font.regular, fontSize: 15, color: colors.ink3 }}>{short(grams)} g</Text>
              )}
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.xs }}>
              <Pill label="g" selected={unit === -1} onPress={() => {
                if (unit !== -1 && grams > 0) setAmount(short(grams));
                setUnit(-1);
              }} />
              {f.portions.map((p, i) => (
                <Pill key={p.label} label={p.label} selected={unit === i} onPress={() => {
                  setUnit(i);
                  setAmount("1");
                }} />
              ))}
            </ScrollView>
          </View>

          <View style={{ gap: space.sm }}>
            <Text style={type.label}>Meal</Text>
            <View style={{ flexDirection: "row", gap: space.xs }}>
              {MEAL_GROUPS.map((g) => (
                <Pill key={g} label={MEAL_LABEL[g]} selected={group === g} onPress={() => setGroup(g)} grow />
              ))}
            </View>
          </View>

          {/* What this amount contains, before it is logged. */}
          <View
            style={{
              borderRadius: radii.xl,
              borderWidth: 1,
              borderColor: colors.hairline,
              backgroundColor: colors.panel,
              padding: space.lg,
              gap: space.md,
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }}>
              <Text style={{ fontFamily: font.numeral, fontSize: 32, color: colors.ink }}>
                {at("energy") != null ? Math.round(at("energy")!) : "–"}
              </Text>
              <Text style={{ fontFamily: font.regular, fontSize: 15, color: colors.ink3 }}>kcal</Text>
            </View>
            <View style={{ flexDirection: "row" }}>
              {([["protein", "Protein"], ["carbs", "Carbs"], ["fat", "Fat"]] as const).map(([k, l]) => (
                <View key={k} style={{ flex: 1, gap: 2 }}>
                  <Text style={{ fontFamily: font.numeralMedium, fontSize: 18, color: colors.ink }}>
                    {at(k) != null ? `${short(at(k)!)} g` : "–"}
                  </Text>
                  <Text style={type.metaSm}>{l}</Text>
                </View>
              ))}
            </View>
            <Text style={type.metaSm}>
              Figures for {known} of {NUTRIENTS.length} nutrients
            </Text>
          </View>

          <ErrorText>{error}</ErrorText>
        </ScrollView>
      )}

      <View
        style={{
          paddingHorizontal: space.xl,
          paddingTop: space.md,
          paddingBottom: Math.max(insets.bottom, space.md),
          borderTopWidth: 1,
          borderTopColor: colors.hairline,
        }}
      >
        <Button
          label={`Add to ${MEAL_LABEL[group]}`}
          onPress={save}
          disabled={!f || grams <= 0}
          loading={create.isPending}
        />
      </View>
    </View>
  );
}

/* ─── Pieces ─── */

function Header({
  title, left, onLeft, right, onRight,
}: {
  title: string;
  left?: string;
  onLeft?: () => void;
  right?: string;
  onRight?: () => void;
}) {
  const side = (label: string | undefined, onPress: (() => void) | undefined, align: "flex-start" | "flex-end") => (
    <View style={{ width: 72, alignItems: align }}>
      {label && (
        <Pressable
          onPress={onPress}
          hitSlop={HIT}
          accessibilityRole="button"
          style={({ pressed }) => ({ minHeight: 40, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}
        >
          <Text style={{ fontFamily: font.medium, fontSize: 16, color: colors.signalInk }}>{label}</Text>
        </Pressable>
      )}
    </View>
  );
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: space.lg,
        paddingVertical: space.sm,
        borderBottomWidth: 1,
        borderBottomColor: colors.hairline,
      }}
    >
      {side(left, onLeft, "flex-start")}
      <Text style={[type.headingSm, { flex: 1, textAlign: "center" }]} numberOfLines={1}>
        {title}
      </Text>
      {side(right, onRight, "flex-end")}
    </View>
  );
}

function Action({ label, icon, onPress }: { label: string; icon: React.ReactNode; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => ({
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: space.sm,
        minHeight: 44,
        borderRadius: radii.xl,
        borderWidth: 1,
        borderColor: colors.hairline2,
        backgroundColor: pressed ? colors.signalFaint : colors.panel,
      })}
    >
      {icon}
      <Text style={{ fontFamily: font.medium, fontSize: 15, color: colors.signalInk }}>{label}</Text>
    </Pressable>
  );
}

function List({ children }: { children: React.ReactNode }) {
  return (
    <View
      style={{
        borderRadius: radii.xl,
        borderWidth: 1,
        borderColor: colors.hairline,
        backgroundColor: colors.panel,
        overflow: "hidden",
      }}
    >
      {children}
    </View>
  );
}

function ResultRow({
  title, detail, figure, figureNote, first, onPress,
}: {
  title: string;
  detail: string;
  figure?: string;
  figureNote?: string;
  first: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${detail}.${figure ? ` ${figure}${figureNote ? ` ${figureNote}` : ""}.` : ""}`}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: space.md,
        paddingVertical: 12,
        paddingHorizontal: space.lg,
        minHeight: 60,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: colors.hairline,
        backgroundColor: pressed ? colors.panelRaised : colors.panel,
      })}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text numberOfLines={2} style={{ fontFamily: font.medium, fontSize: 16, lineHeight: 21, color: colors.ink }}>
          {title}
        </Text>
        <Text style={type.metaSm} numberOfLines={1}>{detail}</Text>
      </View>
      {figure && (
        <View style={{ alignItems: "flex-end" }}>
          <Text style={{ fontFamily: font.numeralMedium, fontSize: 15, color: colors.ink2 }}>{figure}</Text>
          {figureNote && <Text style={type.metaSm}>{figureNote}</Text>}
        </View>
      )}
      <ChevronRight size={14} color={colors.ink3} />
    </Pressable>
  );
}

function Pill({
  label, selected, onPress, grow,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  grow?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      style={({ pressed }) => ({
        flex: grow ? 1 : undefined,
        minHeight: 40,
        paddingHorizontal: 14,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 20,
        borderWidth: selected ? 1.5 : 1,
        borderColor: selected ? colors.signalInk : colors.hairline2,
        backgroundColor: selected ? colors.signalFaint : pressed ? colors.panelRaised : colors.panel,
      })}
    >
      <Text
        numberOfLines={1}
        style={{ fontFamily: selected ? font.semibold : font.regular, fontSize: 14, color: selected ? colors.signalInk : colors.ink2 }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
