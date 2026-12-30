import type { FoodEntry, MealGroup, Portion } from "./food";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import { type AuthUser, useAuthStore } from "../store/authStore";

export interface StackItem {
  id: string;
  peptideName: string;
  dose: number;
  unit: string;
  /** Free text for the reader. Never the source of truth for a computation. */
  frequency: string;
  /** How many doses this item asks for on a day it is scheduled. */
  dosesPerDay: number;
  scheduleDays: number[];
  route: string | null;
  startedAt: string;
  cycleOnDays: number | null;
  cycleOffDays: number | null;
  archivedAt: string | null;
}

export function useStackItems() {
  return useQuery({
    queryKey: ["stackItems"],
    queryFn: () => api.get<StackItem[]>("/stack-items"),
  });
}

export function useCreateStackItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Omit<StackItem, "id" | "startedAt" | "archivedAt">) =>
      api.post<StackItem>("/stack-items", data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["stackItems"] }),
  });
}

/*
  REMOVING AND PUTTING BACK.

  Removing an item archives it instead of deleting it, so the injection
  history behind it survives and past weeks keep reading truthfully. That is
  the right call. The half that was missing is that NOTHING IN THE APP COULD
  SEE AN ARCHIVED ITEM OR BRING ONE BACK.

  The server had the whole contract the entire time: GET accepts
  ?includeArchived=true, and PATCH accepts archived:false to undo. The client
  used exactly the half that hides things. So a mis-tap on "Yes, remove it"
  put a compound, and every dose logged against it, somewhere the owner of
  the data could not reach it again -- present in the database, reachable by
  the API, invisible to every screen.

  Both halves are here now, and the Stack screen has a Removed section.
*/
export function useArchiveStackItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.patch(`/stack-items/${id}`, { archived: true }),
    // ["stackItems"] is a PREFIX of ["stackItems", "archived"], and
    // invalidateQueries matches by prefix unless told otherwise, so this one
    // call refetches the stack and the removed list together.
    onSuccess: () => qc.invalidateQueries({ queryKey: ["stackItems"] }),
  });
}

/** Items the user has removed. Separate key so the stack itself is untouched. */
export function useArchivedStackItems() {
  return useQuery({
    queryKey: ["stackItems", "archived"],
    queryFn: async () => {
      const all = await api.get<StackItem[]>("/stack-items?includeArchived=true");
      return all.filter((i) => i.archivedAt !== null);
    },
  });
}

export function useRestoreStackItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.patch(`/stack-items/${id}`, { archived: false }),
    // ["stackItems"] is a PREFIX of ["stackItems", "archived"], and
    // invalidateQueries matches by prefix unless told otherwise, so this one
    // call refetches the stack and the removed list together.
    onSuccess: () => qc.invalidateQueries({ queryKey: ["stackItems"] }),
  });
}

export interface InjectionLog {
  id: string;
  stackItemId: string;
  /** Null for oral and nasal doses — nothing to pin. */
  site: string | null;
  takenAt: string;
  notes: string | null;
}

export function useInjectionLogs(stackItemId?: string) {
  return useQuery({
    queryKey: ["injectionLogs", stackItemId ?? "all"],
    queryFn: () =>
      api.get<InjectionLog[]>(
        `/injection-logs${stackItemId ? `?stackItemId=${stackItemId}` : ""}`,
      ),
  });
}

export function useLogInjection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: { stackItemId: string; site: string | null; notes?: string }) =>
      api.post<InjectionLog>("/injection-logs", data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["injectionLogs"] }),
  });
}

export interface Checkin {
  id: string;
  weightKg: number | null;
  /*
    Never captured by any screen, never displayed, and null in every row that
    exists. The server no longer accepts it. Kept on the type because the
    column is still there and still comes back in the payload.
  */
  bodyFatPct: number | null;
  energy: number | null;
  mood: number | null;
  notes: string | null;
  tags: string[];
  createdAt: string;
  photos: { id: string; angle: string; url: string }[];
}

export function useCheckins() {
  return useQuery({
    queryKey: ["checkins"],
    queryFn: () => api.get<Checkin[]>("/checkins"),
  });
}

export function useCreateCheckin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Partial<Omit<Checkin, "id" | "createdAt" | "photos">> & {
      photos?: { angle: string; url: string }[];
    }) => api.post<Checkin>("/checkins", data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["checkins"] }),
  });
}

export function useDeleteCheckin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/checkins/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["checkins"] }),
  });
}

export function useCheckinUploadUrl() {
  return useMutation({
    mutationFn: (data: { angle: "front" | "side" | "back"; contentType?: string }) =>
      api.post<{ uploadUrl: string; publicUrl: string }>("/checkins/upload-url", data),
  });
}

/*
  THE FOOD LOG.

  Fetched whole rather than a day at a time, and that is a deliberate
  trade. The screen needs three things off the same data -- the day being
  looked at, a seven day average, and the list of titles this person has
  logged before -- and a per-day query would need three requests to answer
  them, two of which would be ranges nobody is looking at.

  A food log is a few hundred short rows for the life of an account. If it
  ever stops being, the server already takes from and to.
*/
export function useFoodLog() {
  return useQuery({
    queryKey: ["foodLog"],
    queryFn: () => api.get<FoodEntry[]>("/nutrition/logs"),
  });
}

/** Everything an entry can carry. Only the title is required. */
export type FoodDraft = {
  meal: string;
  notes?: string | null;
  loggedAt?: string;
  kcal?: number | null;
  proteinG?: number | null;
  carbsG?: number | null;
  fatG?: number | null;
  portion?: Portion | null;
  symptom?: number | null;
  /* A food from the database and how much of it. The server works out
     the nutrients; the client never sends them. */
  foodId?: number | null;
  grams?: number | null;
  mealGroup?: MealGroup | null;
};

/* ─── The food database ─── */

export interface FoodPortion {
  label: string;
  grams: number;
}

export interface FoodItem {
  id: number;
  /** FOUNDATION | SR_LEGACY | FNDDS | OFF */
  source: string;
  name: string;
  category: string | null;
  /** Per 100 g. A missing key is unknown, not zero. */
  nutrients: Record<string, number>;
  portions: FoodPortion[];
}

export function useFoodSearch(q: string) {
  const term = q.trim();
  return useQuery({
    queryKey: ["foodSearch", term.toLowerCase()],
    queryFn: () => api.get<FoodItem[]>("/foods/search?q=" + encodeURIComponent(term)),
    enabled: term.length >= 2,
    staleTime: 10 * 60 * 1000,
  });
}

export function useFood(id: number | null | undefined) {
  return useQuery({
    queryKey: ["food", id],
    queryFn: () => api.get<FoodItem>("/foods/" + id),
    enabled: id != null,
    staleTime: Infinity,
  });
}

export function lookupBarcode(code: string) {
  return api.get<FoodItem>("/foods/barcode/" + encodeURIComponent(code));
}

export function useLogFood() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: FoodDraft) => api.post<FoodEntry>("/nutrition/logs", data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["foodLog"] }),
  });
}

export function useUpdateFood() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: { id: string } & Partial<FoodDraft>) =>
      api.patch<FoodEntry>("/nutrition/logs/" + id, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["foodLog"] }),
  });
}

export function useDeleteFood() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete("/nutrition/logs/" + id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["foodLog"] }),
  });
}

/**
 * Completion is sent as a boolean, not a date — the server stamps the time,
 * so a wrong device clock can't write a bogus one.
 */
/*
  The three timestamps are omitted deliberately and come back as booleans
  below: the client reports that a thing happened and the server decides
  when, so a wrong device clock cannot write a bogus date and re-sending
  cannot move an original.

  confirmedAdult is spelled out here, AND passed as a plain property rather
  than a conditional spread at the call site. Both halves are load-bearing.
  Naming it in this type is not enough on its own: `...(x !== null ? { k: v }
  : {})` is exempt from excess-property checking, so a field misspelled
  inside a spread still type-checks, still goes over the wire, and is still
  dropped by the server's strict schema without a word from either side. I
  wrote the type first, assumed that fixed it, and only found out it had not
  by deliberately misspelling the field and watching tsc pass. Written as
  `confirmedAdult: isAdult ?? undefined` the check applies and the same typo
  fails to compile, which is the version that is actually here.
*/
export type ProfileUpdate = Partial<
  Omit<AuthUser, "id" | "email" | "onboardedAt" | "tourCompletedAt" | "confirmedAdultAt">
> & {
  onboarded?: boolean;
  tourCompleted?: boolean;
  confirmedAdult?: boolean;
};

export function useUpdateProfile() {
  const setUser = useAuthStore((s) => s.setUser);
  return useMutation({
    mutationFn: (data: ProfileUpdate) => api.patch<AuthUser>("/auth/me", data),
    onSuccess: (user) => setUser(user),
  });
}

export interface AssistantAnswer {
  answer: string;
}

/*
  THE QUESTION AND NOTHING ELSE.

  This used to send `context` (what the screen was showing) and
  `history` (the prior turns, with their roles). Both were spliced into
  the system prompt that holds the assistant's refusal rules, which made the
  boundary something the client could reach into: a modified app could write
  words the assistant never said, label them as the assistant's own, and ask
  it to carry on from there.

  The server reads the conversation from its own rows now, and rejects a
  request carrying either field, so sending them is a 400 rather than a field
  quietly ignored.
*/
export function useAskAssistant() {
  return useMutation({
    mutationFn: (data: { question: string }) =>
      api.post<AssistantAnswer>("/assistant/ask", data),
  });
}

export function useUpdateStackItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: { id: string } & Partial<Omit<StackItem, "id" | "startedAt" | "archivedAt">>) =>
      api.patch<StackItem>(`/stack-items/${id}`, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["stackItems"] }),
  });
}

/**
 * Start over. `clearData` wipes tracked records; `replayFirstRun` re-runs the
 * survey and tour. Separate flags so replaying the tutorial doesn't cost you
 * your history, and vice versa.
 */
export function useResetAccount() {
  const qc = useQueryClient();
  const setUser = useAuthStore((s) => s.setUser);
  return useMutation({
    mutationFn: (opts: { clearData?: boolean; replayFirstRun?: boolean }) =>
      api.post<AuthUser>("/auth/me/reset", opts),
    onSuccess: (user) => {
      setUser(user);
      // Every list on screen is now stale.
      qc.invalidateQueries();
    },
  });
}

/**
 * Records that the app was opened today and returns every day it has been
 * opened on — which is what a rest day in the streak is counted from.
 *
 * Modelled as a query despite issuing a POST, because the endpoint is an
 * upsert against a (user, day) unique key: calling it twice on one day is
 * the same as calling it once. That makes it safe to treat as a read, and
 * it gives the streak a reactive, cached value instead of a one-shot
 * mutation result the UI would have to re-read by hand.
 */
export function useAppOpens() {
  return useQuery({
    queryKey: ["appOpens"],
    queryFn: async () => (await api.post<{ days: string[] }>("/app-opens")).days,
    staleTime: 1000 * 60 * 30,
  });
}
