import { NavLink, Outlet } from "react-router-dom";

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
