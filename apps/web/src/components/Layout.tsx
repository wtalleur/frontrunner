import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { PLAY_TEMPLATES } from "@frontrunner/shared";
import { loginUrl } from "../lib/api";
import { signOut, useMe, useSwitchWorkspace } from "../lib/session";

export function Layout() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  // The marketing page has a dark hero; the header matches it there.
  const dark = pathname === "/";

  useEffect(() => setOpen(false), [pathname]);

  return (
    <div className="shell">
      <header className={`topbar${dark ? " topbar-dark" : ""}${open ? " open" : ""}`}>
        <div className="topbar-inner">
          <NavLink to="/" className="brand">
            <BrandMark />
            Frontrunner
          </NavLink>
          <button
            type="button"
            className="nav-toggle"
            aria-expanded={open}
            aria-controls="site-nav"
            onClick={() => setOpen((v) => !v)}
          >
            <span className="sr-only">Menu</span>
            <i />
            <i />
          </button>
          <nav id="site-nav">
            <div className="nav-links">
              <NavLink to="/explorer">Signal Explorer</NavLink>
              <NavLink to="/bids">Open bids</NavLink>
              <NavLink to="/sources">Data sources</NavLink>
              <NavLink to="/pricing">Pricing</NavLink>
            </div>
            <div className="nav-account">
              <AccountNav />
            </div>
          </nav>
        </div>
      </header>
      <main>
        <Outlet />
      </main>
      <footer className="footer">
        <div className="footer-inner">
          <div className="footer-brand">
            <Link to="/" className="brand">
              <BrandMark />
              Frontrunner
            </Link>
            <p>Know which homes need you before they start looking.</p>
          </div>
          <div className="footer-col">
            <h4>Product</h4>
            <Link to="/explorer">Signal Explorer</Link>
            <Link to="/bids">Open bids</Link>
            <Link to="/sources">Data sources</Link>
            <Link to="/pricing">Pricing</Link>
          </div>
          <div className="footer-col">
            <h4>Plays</h4>
            {PLAY_TEMPLATES.map((t) => (
              <Link key={t.slug} to={`/explorer?play=${t.slug}`}>
                {t.name}
              </Link>
            ))}
          </div>
          <div className="footer-col">
            <h4>Account</h4>
            <Link to="/login">Sign in</Link>
            <a href={loginUrl({ screen: "sign-up" })}>Start free</a>
          </div>
        </div>
        <p className="footer-legal">
          Frontrunner AI · getfrontrunner.ai · Public data from NOAA, NWS, USGS, NIFC and USAC; not
          endorsed by them.
        </p>
      </footer>
    </div>
  );
}

function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 32 32" width="26" height="26" aria-hidden="true">
      <rect width="32" height="32" rx="8" />
      <path d="M9 23V9h12v3.2h-8.2v2.6h7v3.1h-7V23z" />
    </svg>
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
        <a className="button accent small" href={loginUrl({ screen: "sign-up" })}>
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
