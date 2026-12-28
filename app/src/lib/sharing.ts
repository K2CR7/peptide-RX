/*
Sharing a record with a provider, client side.

Both halves of the relationship live here because they are one feature seen
from two ends: `useGrants` is the list of people you have let in,
`usePatients` is the list of people who have let you in, and they read the
same rows from opposite directions.

SCOPES ARE NOT A CLIENT CONCERN, beyond showing them. The server decides
what a provider may read and refuses the rest; nothing here hides a field
to keep it safe. If a scope toggle in this file disagreed with the server
it would be a cosmetic bug, not a leak -- which is the only arrangement
worth having.
*/
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import type { Checkin, InjectionLog, StackItem } from "./queries";

export type ScopeKey = "scopeStack" | "scopeLogs" | "scopeCheckins" | "scopePhotos" | "scopeNutrition";

/** Label order is the order they appear in the UI: most expected first. */
export const SCOPES: { key: ScopeKey; label: string }[] = [
  { key: "scopeStack", label: "Stack" },
  { key: "scopeLogs", label: "Doses" },
  { key: "scopeCheckins", label: "Check-ins" },
  { key: "scopePhotos", label: "Photos" },
  { key: "scopeNutrition", label: "Nutrition" },
];

export interface Party {
  id: string;
  name: string | null;
  email: string;
}

export interface ShareGrant {
  id: string;
  label: string | null;
  code: string;
  createdAt: string;
  expiresAt: string;
  acceptedAt: string | null;
  revokedAt: string | null;
  scopeStack: boolean;
  scopeLogs: boolean;
  scopeCheckins: boolean;
  scopePhotos: boolean;
  scopeNutrition: boolean;
  clinician?: Party | null;
  patient?: Party | null;
}

export interface ShareMessage {
  id: string;
  body: string;
  senderId: string;
  createdAt: string;
  readAt: string | null;
}

/** Live means redeemed and not withdrawn: the only state that reads data. */
export const isLive = (g: ShareGrant) => g.acceptedAt !== null && g.revokedAt === null;
export const isPending = (g: ShareGrant) =>
  g.acceptedAt === null && g.revokedAt === null && new Date(g.expiresAt) > new Date();

/* ------------------------------------------------------------ as patient */

export function useGrants() {
  return useQuery({ queryKey: ["grants"], queryFn: () => api.get<ShareGrant[]>("/share/grants") });
}

export function useCreateGrant() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: { label?: string } & Partial<Record<ScopeKey, boolean>>) =>
      api.post<ShareGrant>("/share/grants", data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["grants"] }),
  });
}

export function useUpdateGrantScopes() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...scopes }: { id: string } & Partial<Record<ScopeKey, boolean>>) =>
      api.patch<ShareGrant>(`/share/grants/${id}`, scopes),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["grants"] }),
  });
}

export function useRevokeGrant() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete<void>(`/share/grants/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["grants"] }),
  });
}

/* ---------------------------------------------------------- as clinician */

export function usePatients() {
  return useQuery({ queryKey: ["patients"], queryFn: () => api.get<ShareGrant[]>("/share/patients") });
}

export function useAcceptInvite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (code: string) => api.post<ShareGrant>("/share/accept", { code }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["patients"] }),
  });
}

/* ---- one patient's record, read through a grant ---- */

export function usePatientStack(patientId: string | null) {
  return useQuery({
    queryKey: ["stackItems", patientId],
    queryFn: () => api.get<StackItem[]>(`/stack-items?patient=${patientId}`),
    enabled: patientId !== null,
  });
}

export function usePatientLogs(patientId: string | null) {
  return useQuery({
    queryKey: ["injectionLogs", patientId],
    queryFn: () => api.get<InjectionLog[]>(`/injection-logs?patient=${patientId}`),
    enabled: patientId !== null,
  });
}

/* --------------------------------------------------------------- thread */

/**
 * Polled rather than pushed.
 *
 * A socket would be the right answer for a chat people live in; this is a
 * handful of messages between two people who are not both looking at it,
 * and a ten second poll costs one small request against a server that is
 * already answering several. Worth revisiting the day anyone complains
 * that a reply took ten seconds to appear, and not before.
 */
export function useThread(grantId: string | null) {
  return useQuery({
    queryKey: ["thread", grantId],
    queryFn: () => api.get<{ messages: ShareMessage[]; canPost: boolean }>(`/share/grants/${grantId}/messages`),
    enabled: grantId !== null,
    refetchInterval: 10000,
  });
}

export function useSendMessage(grantId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: string) => api.post<ShareMessage>(`/share/grants/${grantId}/messages`, { body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["thread", grantId] }),
  });
}

/* ---- the rest of the record ---- */

/*
  WHY EACH OF THESE IS ITS OWN QUERY, AND WHY A 403 IS NOT A BUG HERE.

  A provider is granted categories one at a time, so for any given patient
  some of these calls will be refused and that is the feature working. The
  refusal is the only honest source of truth about what was granted -- the
  grant row the client holds is a copy, and a client that decided what to
  render from its own copy would be reporting its own guess as the
  patient's wishes.

  So each reader fetches independently, `retry: false` because a 403 is an
  answer rather than a blip worth asking twice for, and the screen renders
  whatever came back alongside a plain statement about what did not.
*/
export function usePatientCheckins(patientId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: ["checkins", patientId],
    queryFn: () => api.get<Checkin[]>(`/checkins?patient=${patientId}`),
    enabled: patientId !== null && enabled,
    retry: false,
  });
}

export function usePatientNutritionLogs(patientId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: ["nutritionLogs", patientId],
    queryFn: () => api.get<unknown[]>(`/nutrition/logs?patient=${patientId}`),
    enabled: patientId !== null && enabled,
    retry: false,
  });
}
