import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { roleAtLeast, type MemberRoleKey } from "@frontrunner/shared";
import { api } from "./api";

/** The signed-in user and active workspace; `data` is null when signed out. */
export function useMe() {
  return useQuery({ queryKey: ["me"], queryFn: api.me, staleTime: 60_000 });
}

export function useCan(min: MemberRoleKey) {
  const me = useMe();
  return Boolean(me.data && roleAtLeast(me.data.role, min));
}

/** Everything cached belongs to the old workspace, so switching refetches it all. */
export function useSwitchWorkspace() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: api.switchWorkspace,
    onSuccess: () => client.invalidateQueries(),
  });
}

export async function signOut() {
  const { logoutUrl } = await api.logout().catch(() => ({ logoutUrl: "/" }));
  window.location.assign(logoutUrl);
}
