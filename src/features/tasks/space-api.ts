"use client";

/* Member list of a private client (space). Same shape and optimistic behaviour as the project members hooks. */

import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { STALE } from "@/lib/cache/stale";
import type { ProjectPermission, UserSummary } from "@/lib/api/types";
import type { SpaceMember } from "../spaces-chat-contract";

export const spaceMembersKey = (spaceId: string) => ["space", spaceId, "members"] as const;

export const spaceMembersOptions = (spaceId: string | undefined, enabled = true) =>
  queryOptions({
    queryKey: spaceMembersKey(spaceId ?? ""),
    queryFn: ({ signal }) => api<SpaceMember[]>(`/v1/spaces/${spaceId}/members`, { signal }),
    enabled: Boolean(spaceId) && enabled,
    staleTime: STALE.PEOPLE,
  });

export function useSpaceMembers(spaceId: string | undefined, enabled = true) {
  return useQuery(spaceMembersOptions(spaceId, enabled));
}

export function useSetSpaceMember(spaceId: string) {
  const qc = useQueryClient();
  const key = spaceMembersKey(spaceId);
  return useMutation({
    mutationFn: ({ user, permission }: { user: UserSummary; permission: ProjectPermission }) =>
      api<SpaceMember>(`/v1/spaces/${spaceId}/members/${user.id}`, { method: "PUT", body: { permission } }),
    onMutate: async ({ user, permission }) => {
      await qc.cancelQueries({ queryKey: key, exact: true });
      const prev = qc.getQueryData<SpaceMember[]>(key);
      qc.setQueryData<SpaceMember[]>(key, (rows = []) =>
        rows.some((r) => r.user.id === user.id) ? rows.map((r) => (r.user.id === user.id ? { ...r, permission } : r)) : [...rows, { user, permission }],
      );
      return { prev };
    },
    onError: (_e, _v, ctx) => qc.setQueryData(key, ctx?.prev),
    onSettled: () => qc.invalidateQueries({ queryKey: key, exact: true }),
  });
}

export function useRemoveSpaceMember(spaceId: string) {
  const qc = useQueryClient();
  const key = spaceMembersKey(spaceId);
  return useMutation({
    mutationFn: (userId: string) => api<void>(`/v1/spaces/${spaceId}/members/${userId}`, { method: "DELETE" }),
    onMutate: async (userId) => {
      await qc.cancelQueries({ queryKey: key, exact: true });
      const prev = qc.getQueryData<SpaceMember[]>(key);
      qc.setQueryData<SpaceMember[]>(key, (rows = []) => rows.filter((r) => r.user.id !== userId));
      return { prev };
    },
    onError: (_e, _v, ctx) => qc.setQueryData(key, ctx?.prev),
    onSettled: () => qc.invalidateQueries({ queryKey: key, exact: true }),
  });
}
