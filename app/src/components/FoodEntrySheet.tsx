/*
ONE ENTRY IN THE FOOD LOG, being written or corrected.

THE ONLY REQUIRED FIELD IS THE TITLE. Everything else on this sheet is
optional and most of it will be left empty, which is the design rather than
a shortcoming: published diary research finds effort is the top reason food
logging is abandoned -- "too much effort", "time-consuming", "tedious" are
the three most common complaints -- and the usual response to that is a
search box over a licensed food database. This app has no such database and
is not going to buy one, so the honest alternative is a log that accepts
"lunch out" and asks for nothing more.

Open, type, save: three actions, which is what the fastest logger in a
published benchmark manages for a quick add. Everything below the title is
there for the entry somebody does want to measure, and does not slow down
the entry they do not.

WHAT IS HERE THAT A CALORIE COUNTER HAS NOWHERE TO PUT.

  HOW MUCH OF IT WAS EATEN. Three steps, not a slider, because nobody knows
  what 60% of a plate is. On a drug whose main effect is appetite
  suppression, "chicken and rice, barely any" and "chicken and rice,
  finished" are the same meal on opposite days, and no amount of calorie
  arithmetic recovers that distinction once it is lost.

  WHETHER IT SAT WELL. Clinical guidance for people on these drugs tells
  them to track which foods make symptoms worse. A generic tracker records
  the food and throws the rest away. This records the user's own four-step
  answer and does nothing else with it: there is no threshold, no flag, no
  "this may be serious", and no suggestion about what to eat instead.

Both are collapsed by default. A sheet that opens with seven fields showing
is a sheet that teaches people the entry is expensive.
*/
import { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PhoneModalFrame } from "./PhoneModalFrame";
import { Button, Chip, ErrorText, SectionLabel } from "./primitives";
import { Disclosure } from "./icons";
import {
  type FoodEntry,
  MEAL_GROUPS,
  MEAL_LABEL,
  type MealGroup,
  groupForTime,
  groupOf,
  PORTIONS,
  PORTION_LABEL,
  type Portion,
  SYMPTOM_LABEL,
  mealClock,
} from "../lib/food";
import { type FoodDraft, useDeleteFood, useLogFood, useUpdateFood } from "../lib/queries";
import { HIT, colors, font, radii, space, type } from "../theme";

/*
  A NUMBER FIELD THAT CAN BE EMPTY, which is most of the point.

  Held as the raw string rather than a number, because a controlled numeric
  input that coerces on every keystroke cannot represent "" and will not let
  anybody delete the last digit. Empty parses back to null, which the server
  stores as unknown rather than as zero.
*/
function NumberField({
  label, unit, value, onChange, max,
}: {
  label: string;
  unit: string;
  value: string;
  onChange: (v: string) => void;
  max: number;
}) {
  return (
    <View style={{ flex: 1, gap: 4 }}>
      <Text style={type.metaSm}>{label}</Text>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          borderWidth: 1,
          borderColor: colors.hairline2,
          backgroundColor: colors.panel,
          borderRadius: radii.md,
          paddingHorizontal: 10,
          minHeight: 44,
        }}
      >
        <TextInput
          value={value}
          onChangeText={(v) => {
            /* Digits only, and capped, so the field cannot carry something
               the server will refuse after the sheet has closed. */
            const digits = v.replace(/[^0-9]/g, "").slice(0, 6);
            if (digits === "") return onChange("");
            onChange(String(Math.min(max, Number(digits))));
          }}
          keyboardType="number-pad"
          placeholder="—"
          placeholderTextColor={colors.ink3}
          accessibilityLabel={`${label} in ${unit}`}
          style={{
            flex: 1,
            fontFamily: font.numeralMedium,
            fontSize: 17,
            color: colors.ink,
            padding: 0,
          }}
        />
        <Text style={{ fontFamily: font.regular, fontSize: 14, color: colors.ink3 }}>{unit}</Text>
      </View>
    </View>
  );
}

/** A collapsed group, so the sheet opens short. */
function More({
  label, open, onToggle, children,
}: {
  label: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <View style={{ gap: space.sm }}>
      <Pressable
        onPress={onToggle}
        hitSlop={HIT}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "center",
          gap: space.sm,
          minHeight: 40,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <Text style={[type.label, { flex: 1 }]}>{label}</Text>
        <Disclosure size={16} color={colors.ink3} open={open} />
      </Pressable>
      {open && children}
    </View>
  );
}

export function FoodEntrySheet({
  visible, entry, prefill, group, loggedAt, onClose,
}: {
  visible: boolean;
  /** The entry being corrected, or null when writing a new one. */
  entry: FoodEntry | null;
  /** A title to start from, when repeating something already logged. */
  prefill?: FoodEntry | null;
  /** The meal a new entry goes in. Defaults to the one this hour belongs to. */
  group?: MealGroup;
  /** When a new entry happened, for a past day. Absent: now. */
  loggedAt?: string;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const create = useLogFood();
  const update = useUpdateFood();
  const remove = useDeleteFood();

  const [meal, setMeal] = useState("");
  const [kcal, setKcal] = useState("");
  const [protein, setProtein] = useState("");
  const [carbs, setCarbs] = useState("");
  const [fat, setFat] = useState("");
  const [portion, setPortion] = useState<Portion | null>(null);
  const [symptom, setSymptom] = useState<number | null>(null);
  const [notes, setNotes] = useState("");
  const [grams, setGrams] = useState("");
  const [meal_, setMealGroup] = useState<MealGroup>("SNACK");
  const [openNumbers, setOpenNumbers] = useState(false);
  const [openHow, setOpenHow] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const n = (v: number | null) => (v === null ? "" : String(v));

  /*
    Reloaded every time the sheet opens, from whichever of the three things
    it was opened with: an entry being corrected, an earlier entry being
    repeated, or nothing at all. Keyed off `visible` rather than done once,
    because the sheet is mounted for the life of the screen.
  */
  useEffect(() => {
    if (!visible) return;
    const from = entry ?? prefill ?? null;
    setMeal(from?.meal ?? "");
    setKcal(n(from?.kcal ?? null));
    setProtein(n(from?.proteinG ?? null));
    setCarbs(n(from?.carbsG ?? null));
    setFat(n(from?.fatG ?? null));
    setPortion(from?.portion ?? null);
    /* A repeated meal brings its figures, which is the point of repeating
       it, but NOT how it sat last time -- that is a fact about one
       occasion and carrying it forward would be the app inventing a
       symptom report nobody made. */
    setSymptom(entry?.symptom ?? null);
    setNotes(entry?.notes ?? "");
    setGrams(from?.grams != null ? String(from.grams) : "");
    setMealGroup(entry ? groupOf(entry) : (group ?? groupForTime(new Date())));
    setOpenNumbers(
      (from?.kcal ?? null) !== null ||
        (from?.proteinG ?? null) !== null ||
        (from?.carbsG ?? null) !== null ||
        (from?.fatG ?? null) !== null,
    );
    setOpenHow((entry?.symptom ?? null) !== null || !!entry?.notes);
    setConfirmDelete(false);
    setError(null);
  }, [visible, entry, prefill, group]);

  /*
    An entry from the food database is corrected by its amount: its
    figures are the food's, and the server recomputes them from the grams.
  */
  const from = entry ?? prefill ?? null;
  const foodId = from?.foodId ?? null;
  const gramsNum = Number(grams.replace(",", "."));
  const gramsOk = foodId == null || (Number.isFinite(gramsNum) && gramsNum > 0);

  const title = meal.trim();
  const busy = create.isPending || update.isPending || remove.isPending;

  const save = async () => {
    if (title.length === 0) return;
    setError(null);
    /* Empty parses to null, never to 0: see the note on NumberField. The
       server stores null as "not measured" and the day total leaves it out
       while saying it did. */
    const toNum = (v: string) => (v.trim() === "" ? null : Number(v));
    const draft: FoodDraft = {
      meal: title,
      ...(foodId != null
        ? { foodId, grams: Math.round(gramsNum * 10) / 10 }
        : { kcal: toNum(kcal), proteinG: toNum(protein), carbsG: toNum(carbs), fatG: toNum(fat) }),
      mealGroup: meal_,
      portion,
      symptom,
      notes: notes.trim() === "" ? null : notes.trim(),
    };

    try {
      if (entry) await update.mutateAsync({ id: entry.id, ...draft });
      else await create.mutateAsync(loggedAt ? { ...draft, loggedAt } : draft);
      onClose();
    } catch {
      setError("Could not save that.");
    }
  };

  const destroy = async () => {
    if (!entry) return;
    setError(null);
    try {
      await remove.mutateAsync(entry.id);
      onClose();
    } catch {
      setError("Could not delete that.");
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <PhoneModalFrame backgroundColor={colors.bg}>
        <View style={{ flex: 1 }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              paddingHorizontal: space.xl,
              paddingVertical: space.md,
              borderBottomWidth: 1,
              borderBottomColor: colors.hairline,
            }}
          >
            <View style={{ flex: 1 }}>
              <Text style={type.headingSm}>{entry ? "Edit entry" : "Add food"}</Text>
              {entry && <Text style={type.metaSm}>{mealClock(entry.loggedAt)}</Text>}
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={HIT}
              accessibilityRole="button"
              accessibilityLabel="Cancel"
              style={({ pressed }) => ({ minHeight: 40, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}
            >
              <Text style={{ fontFamily: font.medium, fontSize: 15, color: colors.ink2 }}>Cancel</Text>
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={{
              padding: space.xl,
              paddingBottom: space.section,
              gap: space.lg,
            }}
            keyboardShouldPersistTaps="handled"
          >
            <View style={{ gap: 4 }}>
              <SectionLabel>What</SectionLabel>
              <TextInput
                value={meal}
                onChangeText={setMeal}
                placeholder="Chicken and rice"
                placeholderTextColor={colors.ink3}
                autoFocus={!entry}
                maxLength={120}
                accessibilityLabel="What you ate"
                style={{
                  borderWidth: 1,
                  borderColor: colors.hairline2,
                  backgroundColor: colors.panel,
                  borderRadius: radii.md,
                  paddingHorizontal: 12,
                  minHeight: 46,
                  fontFamily: font.regular,
                  fontSize: 16,
                  color: colors.ink,
                }}
              />
            </View>

            <View style={{ gap: space.sm }}>
              <SectionLabel>Meal</SectionLabel>
              <View style={{ flexDirection: "row", gap: space.xs }}>
                {MEAL_GROUPS.map((g) => (
                  <Chip key={g} label={MEAL_LABEL[g]} selected={meal_ === g} onPress={() => setMealGroup(g)} />
                ))}
              </View>
            </View>

            {foodId != null && (
              <View style={{ gap: 4 }}>
                <SectionLabel>Grams</SectionLabel>
                <TextInput
                  value={grams}
                  onChangeText={(v) => setGrams(v.replace(/[^0-9.,]/g, "").slice(0, 6))}
                  keyboardType="decimal-pad"
                  accessibilityLabel="Grams"
                  style={{
                    borderWidth: 1,
                    borderColor: colors.hairline2,
                    backgroundColor: colors.panel,
                    borderRadius: radii.md,
                    paddingHorizontal: 12,
                    minHeight: 46,
                    fontFamily: font.numeralMedium,
                    fontSize: 17,
                    color: colors.ink,
                  }}
                />
              </View>
            )}

            {/*
              HOW MUCH, which on this drug is often the whole story and is
              one tap. Tapping the selected step again clears it, because
              "I would rather not say" has to stay reachable once a chip
              has been pressed by accident.
            */}
            <View style={{ gap: space.sm }}>
              <SectionLabel>How much</SectionLabel>
              <View style={{ flexDirection: "row", gap: space.xs }}>
                {PORTIONS.map((p) => (
                  <Chip
                    key={p}
                    label={PORTION_LABEL[p]}
                    selected={portion === p}
                    onPress={() => setPortion((cur) => (cur === p ? null : p))}
                  />
                ))}
              </View>
            </View>

            {foodId == null && <More
              label="Numbers"
              open={openNumbers}
              onToggle={() => setOpenNumbers((v) => !v)}
            >
              <View style={{ gap: space.sm }}>
                <View style={{ flexDirection: "row", gap: space.sm }}>
                  <NumberField label="Calories" unit="kcal" value={kcal} onChange={setKcal} max={20000} />
                  <NumberField label="Protein" unit="g" value={protein} onChange={setProtein} max={2000} />
                </View>
                <View style={{ flexDirection: "row", gap: space.sm }}>
                  <NumberField label="Carbs" unit="g" value={carbs} onChange={setCarbs} max={2000} />
                  <NumberField label="Fat" unit="g" value={fat} onChange={setFat} max={2000} />
                </View>
                {/*
                  Said once, here, where somebody is deciding whether to
                  bother. Leaving a number out is a supported answer and the
                  day total will say so rather than treating it as nothing.
                */}
                <Text style={type.metaSm}>Leave blank if you do not know.</Text>
              </View>
            </More>}

            <More label="How it sat" open={openHow} onToggle={() => setOpenHow((v) => !v)}>
              <View style={{ gap: space.sm }}>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs }}>
                  {[0, 1, 2, 3].map((s) => (
                    <Chip
                      key={s}
                      label={SYMPTOM_LABEL[s]}
                      selected={symptom === s}
                      onPress={() => setSymptom((cur) => (cur === s ? null : s))}
                    />
                  ))}
                </View>
                <TextInput
                  value={notes}
                  onChangeText={setNotes}
                  placeholder="Note"
                  placeholderTextColor={colors.ink3}
                  multiline
                  maxLength={500}
                  accessibilityLabel="Note"
                  style={{
                    borderWidth: 1,
                    borderColor: colors.hairline2,
                    backgroundColor: colors.panel,
                    borderRadius: radii.md,
                    paddingHorizontal: 12,
                    paddingTop: 11,
                    minHeight: 72,
                    fontFamily: font.regular,
                    fontSize: 15,
                    lineHeight: 21,
                    color: colors.ink,
                  }}
                />
              </View>
            </More>

            <ErrorText>{error}</ErrorText>
          </ScrollView>

          <View
            style={{
              gap: space.sm,
              paddingHorizontal: space.xl,
              paddingTop: space.md,
              paddingBottom: Math.max(insets.bottom, space.md),
              borderTopWidth: 1,
              borderTopColor: colors.hairline,
            }}
          >
            <Button
              label={entry ? "Save" : "Add"}
              onPress={save}
              disabled={title.length === 0 || !gramsOk}
              loading={create.isPending || update.isPending}
            />

            {/* Two taps, because there is no undo behind it. */}
            {entry && (
              <Pressable
                onPress={() => (confirmDelete ? destroy() : setConfirmDelete(true))}
                disabled={busy}
                accessibilityRole="button"
                accessibilityLabel={confirmDelete ? "Confirm, delete this entry" : "Delete this entry"}
                style={({ pressed }) => ({
                  minHeight: 44,
                  alignItems: "center",
                  justifyContent: "center",
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <Text
                  style={{
                    fontFamily: confirmDelete ? font.bold : font.medium,
                    fontSize: 14,
                    color: confirmDelete ? colors.amber : colors.ink3,
                  }}
                >
                  {confirmDelete ? "Confirm, delete" : "Delete"}
                </Text>
              </Pressable>
            )}
          </View>
        </View>
      </PhoneModalFrame>
    </Modal>
  );
}
