import { Link, NavLink, Outlet } from "react-router-dom";
import { loginUrl } from "../lib/api";
import { signOut, useMe, useSwitchWorkspace } from "../lib/session";

export function Layout() {
  return (
    <div className="shell">
      <header className="topbar">
        <NavLink to="/" className="brand">
          <img src="/favicon.svg" alt="" width={26} height={26} />
          Frontrunner
        </NavLink>
        <nav>
          <NavLink to="/explorer">Signal Explorer</NavLink>
          <NavLink to="/sources">Data sources</NavLink>
          <NavLink to="/pricing">Pricing</NavLink>
          <AccountNav />
        </nav>
      </header>
      <main>
        <Outlet />
      </main>
      <footer className="footer">
        Frontrunner AI · getfrontrunner.ai · Public data from NOAA, NWS and USGS; not endorsed by
        them.
      </footer>
    </div>
  );
}

function AccountNav() {
  const me = useMe();
  const switchWorkspace = useSwitchWorkspace();
  if (me.isPending) return null;
  if (!me.data) {
    return (
      <>
        <Link to="/login">Sign in</Link>
        <a className="button primary small" href={loginUrl({ screen: "sign-up" })}>
          Start free
        </a>
      </>
    );
  }
  const { organization, organizations } = me.data;
  return (
    <>
      {organizations.length > 1 ? (
        <select
          aria-label="Workspace"
          className="workspace-select"
          value={organization.id}
          disabled={switchWorkspace.isPending}
          onChange={(e) => switchWorkspace.mutate(e.target.value)}
        >
          {organizations.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
      ) : (
        <span className="muted">{organization.name}</span>
      )}
      <NavLink to="/settings/team">Team</NavLink>
      <NavLink to="/settings/billing">Billing</NavLink>
      <button type="button" className="link-button" onClick={() => void signOut()}>
        Sign out
      </button>
    </>
  );
}
