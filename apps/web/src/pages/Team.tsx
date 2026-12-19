import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { MEMBER_ROLES, roleAtLeast, type MemberRoleKey } from "@frontrunner/shared";
import { api, ApiError, type SentInvitation } from "../lib/api";
import { useMe } from "../lib/session";

const ROLE_LABELS: Record<MemberRoleKey, string> = {
  owner: "Owner",
  admin: "Admin",
  member: "Member",
};

export function TeamSettings() {
  const me = useMe();
  const client = useQueryClient();
  const role = me.data?.role ?? "member";
  const isAdmin = roleAtLeast(role, "admin");
  const refresh = () => client.invalidateQueries({ queryKey: ["team"] });

  const members = useQuery({ queryKey: ["team", "members"], queryFn: api.members });
  const invitations = useQuery({
    queryKey: ["team", "invitations"],
    queryFn: api.invitations,
    enabled: isAdmin,
  });
  const changeRole = useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: MemberRoleKey }) =>
      api.changeRole(userId, role),
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: api.removeMember,
    onSuccess: async (_data, userId) => {
      if (userId === me.data?.user.id) await client.invalidateQueries();
      else await refresh();
    },
  });
  const revoke = useMutation({ mutationFn: api.revokeInvitation, onSettled: refresh });
  const error = changeRole.error ?? remove.error ?? revoke.error;

  // Only owners can hand out or take away the owner role.
  const roleOptions = MEMBER_ROLES.filter((r) => r !== "owner" || role === "owner");

  return (
    <section className="page">
      <h1>Team</h1>
      <p className="lede">
        People in <strong>{me.data?.organization.name}</strong>. Owners manage billing and owners;
        admins manage people, invitations and domains.
      </p>
      {error && <p className="error">{error.message}</p>}

      <table className="households">
        <thead>
          <tr>
            <th>Name</th>
            <th>Email</th>
            <th>Role</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {members.data?.map((m) => {
            const self = m.userId === me.data?.user.id;
            const editable = isAdmin && (m.role !== "owner" || role === "owner");
            return (
              <tr key={m.userId}>
                <td>
                  {m.name ?? "—"} {self && <span className="muted">(you)</span>}
                </td>
                <td>{m.email}</td>
                <td>
                  {editable ? (
                    <select
                      aria-label={`Role for ${m.email}`}
                      value={m.role}
                      onChange={(e) =>
                        changeRole.mutate({
                          userId: m.userId,
                          role: e.target.value as MemberRoleKey,
                        })
                      }
                    >
                      {roleOptions.map((r) => (
                        <option key={r} value={r}>
                          {ROLE_LABELS[r]}
                        </option>
                      ))}
                    </select>
                  ) : (
                    ROLE_LABELS[m.role]
                  )}
                </td>
                <td>
                  {(self || editable) && (
                    <button
                      type="button"
                      className="link-button"
                      onClick={() => remove.mutate(m.userId)}
                    >
                      {self ? "Leave" : "Remove"}
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {isAdmin && (
        <>
          <InviteForm canInviteOwner={role === "owner"} onSent={refresh} />
          {invitations.data && invitations.data.length > 0 && (
            <>
              <h2>Pending invitations</h2>
              <table className="households">
                <tbody>
                  {invitations.data.map((i) => (
                    <tr key={i.id}>
                      <td>{i.email}</td>
                      <td>{ROLE_LABELS[i.role]}</td>
                      <td className="muted">
                        Expires {new Date(i.expiresAt).toLocaleDateString()}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="link-button"
                          onClick={() => revoke.mutate(i.id)}
                        >
                          Revoke
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
          <Domains />
        </>
      )}
    </section>
  );
}

function InviteForm({ canInviteOwner, onSent }: { canInviteOwner: boolean; onSent: () => void }) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<MemberRoleKey>("member");
  const [sent, setSent] = useState<SentInvitation | null>(null);
  const invite = useMutation({
    mutationFn: () => api.invite(email, role),
    onSuccess: (result) => {
      setSent(result);
      setEmail("");
      onSent();
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    invite.mutate();
  };
  const needsUpgrade = invite.error instanceof ApiError && invite.error.status === 402;

  return (
    <form className="inline-form" onSubmit={submit}>
      <h2>Invite someone</h2>
      <div className="row">
        <input
          type="email"
          required
          placeholder="name@company.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <select value={role} onChange={(e) => setRole(e.target.value as MemberRoleKey)}>
          <option value="member">Member</option>
          <option value="admin">Admin</option>
          {canInviteOwner && <option value="owner">Owner</option>}
        </select>
        <button type="submit" className="button primary" disabled={invite.isPending}>
          Send invite
        </button>
      </div>
      {invite.isError && (
        <p className="error">
          {invite.error.message} {needsUpgrade && <Link to="/settings/billing">See plans</Link>}
        </p>
      )}
      {sent && (
        <p className="notice">
          {sent.emailSent
            ? `Invitation emailed to ${sent.email}.`
            : `Invitation saved. We couldn't email ${sent.email}, so send them this link: `}
          {!sent.emailSent && <code>{sent.signUpUrl}</code>}
        </p>
      )}
    </form>
  );
}

function Domains() {
  const me = useMe();
  const client = useQueryClient();
  const domains = useQuery({ queryKey: ["team", "domains"], queryFn: api.domains });
  const ownDomain = me.data?.user.email.split("@")[1] ?? "";
  const [domain, setDomain] = useState(ownDomain);
  const refresh = () => client.invalidateQueries({ queryKey: ["team", "domains"] });
  const add = useMutation({
    mutationFn: () => api.addDomain(domain, "member"),
    onSuccess: refresh,
  });
  const toggle = useMutation({
    mutationFn: ({ id, autoJoin }: { id: string; autoJoin: boolean }) =>
      api.updateDomain(id, { autoJoin }),
    onSettled: refresh,
  });
  const remove = useMutation({ mutationFn: api.removeDomain, onSettled: refresh });

  return (
    <div className="inline-form">
      <h2>Company domain</h2>
      <p className="muted">
        Anyone who signs up with a verified email at a claimed domain joins this workspace
        automatically, while you have seats. To claim a domain, sign in with an address there.
      </p>
      {domains.data?.map((d) => (
        <div key={d.id} className="row">
          <strong>{d.domain}</strong>
          <label>
            <input
              type="checkbox"
              checked={d.autoJoin}
              onChange={(e) => toggle.mutate({ id: d.id, autoJoin: e.target.checked })}
            />{" "}
            Auto-join as {d.role}
          </label>
          <button type="button" className="link-button" onClick={() => remove.mutate(d.id)}>
            Remove
          </button>
        </div>
      ))}
      {domains.data?.length === 0 && (
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            add.mutate();
          }}
        >
          <input
            value={domain}
            onChange={(e) => setDomain(e.target.value)}
            placeholder="acme.com"
          />
          <button type="submit" className="button" disabled={add.isPending}>
            Claim domain
          </button>
        </form>
      )}
      {add.isError && <p className="error">{add.error.message}</p>}
    </div>
  );
}
