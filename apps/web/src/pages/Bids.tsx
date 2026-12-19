import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { ERATE_BID_WINDOW_DAYS, ERATE_SERVICE_TYPES, type BidRequest } from "@frontrunner/shared";
import { api, loginUrl } from "../lib/api";
import { useMe } from "../lib/session";

const STATES =
  "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY PR".split(
    " ",
  );

const SERVICE_LABEL = new Map<string, string>(ERATE_SERVICE_TYPES.map((t) => [t.value, t.label]));

const day = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });

function daysLeft(iso: string | null): string {
  if (!iso) return "";
  const days = Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000);
  return days <= 1 ? "last day" : `${days} days left`;
}

/**
 * Open bid requests: buyers that have published what they want. Filters live in the URL so
 * a filtered list can be shared or linked from a marketing page: /bids?state=TX
 */
export function Bids() {
  const [params, setParams] = useSearchParams();
  const filters = {
    state: params.get("state") ?? "",
    serviceType: params.get("serviceType") ?? "",
    q: params.get("q") ?? "",
  };
  const [search, setSearch] = useState(filters.q);
  const me = useMe();
  const signedIn = Boolean(me.data);
  const bids = useQuery({
    queryKey: ["bids", filters, signedIn],
    queryFn: () => api.bids(filters),
  });

  function setFilter(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }

  function onSearch(e: FormEvent) {
    e.preventDefault();
    setFilter("q", search.trim());
  }

  const shown = bids.data?.bids.length ?? 0;
  const total = bids.data?.total ?? 0;

  return (
    <section className="page page-wide">
      <header className="page-head">
        <p className="kicker">Open bids</p>
        <h1>Buyers who have already asked.</h1>
        <p className="lede">
          Schools and libraries must post a public request (FCC Form 470) before they buy internet
          service, Wi-Fi or network gear with E-Rate funding, then wait at least{" "}
          {ERATE_BID_WINDOW_DAYS} days before choosing a vendor. These are the requests still inside
          that window, from USAC Open Data.
        </p>
      </header>

      <form className="bid-filters" onSubmit={onSearch}>
        <label>
          State
          <select value={filters.state} onChange={(e) => setFilter("state", e.target.value)}>
            <option value="">All states</option>
            {STATES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          They want
          <select
            value={filters.serviceType}
            onChange={(e) => setFilter("serviceType", e.target.value)}
          >
            <option value="">Anything</option>
            {ERATE_SERVICE_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        <label className="grow">
          Buyer
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="District or library name"
          />
        </label>
        <button className="button primary" type="submit">
          Search
        </button>
      </form>

      {bids.isPending && <p className="muted">Loading open bids…</p>}
      {bids.isError && <p className="error">Could not load bids: {bids.error.message}</p>}
      {bids.data && (
        <p className="summary">
          <strong>{total.toLocaleString()}</strong> open {total === 1 ? "request" : "requests"}
          {total > shown ? `. Showing the ${shown} closing soonest; paid plans show more` : ""}.
          {!signedIn && (
            <>
              {" "}
              <a href={loginUrl({ screen: "sign-up", returnTo: `/bids?${params}` })}>
                Create a free account
              </a>{" "}
              to see each buyer's contact.
            </>
          )}
        </p>
      )}
      {bids.data && total === 0 && (
        <p className="muted">
          No open requests match. Bid requests sync every six hours; the{" "}
          <a href="/sources">data sources page</a> shows the last run.
        </p>
      )}

      {shown > 0 && (
        <table className="households bids">
          <thead>
            <tr>
              <th>Buyer</th>
              <th>Wants</th>
              <th>Sites</th>
              <th>Open until</th>
              <th>Contact</th>
              <th>Filing</th>
            </tr>
          </thead>
          <tbody>
            {bids.data!.bids.map((b) => (
              <BidRow key={b.id} bid={b} signedIn={signedIn} />
            ))}
          </tbody>
        </table>
      )}
      <p className="page-note">
        Source: Universal Service Administrative Company (USAC) Open Data, E-Rate FCC Form 470. Not
        endorsed by USAC or the FCC. E-Rate has its own competitive bidding rules for vendors; read
        the request and the program rules before you respond.
      </p>
    </section>
  );
}

function BidRow({ bid, signedIn }: { bid: BidRequest; signedIn: boolean }) {
  const functions = [...new Set(bid.services.flatMap((s) => (s.function ? [s.function] : [])))];
  return (
    <tr>
      <td>
        {bid.buyer.name}
        <div className="muted">
          {[bid.buyer.type, [bid.buyer.city, bid.state].filter(Boolean).join(", ")]
            .filter(Boolean)
            .join(" · ")}
        </div>
      </td>
      <td>
        {bid.serviceTypes.map((t) => (
          <span key={t} className="chip">
            {SERVICE_LABEL.get(t) ?? t}
          </span>
        ))}
        {functions.length > 0 && (
          <div className="muted">
            {functions.slice(0, 3).join("; ")}
            {functions.length > 3 ? `; +${functions.length - 3} more` : ""}
          </div>
        )}
      </td>
      <td>{bid.sites ?? "—"}</td>
      <td>
        {bid.openUntil ? day(bid.openUntil) : "—"}
        <div className="muted">
          {daysLeft(bid.openUntil)} · posted {day(bid.postedAt)}
        </div>
      </td>
      <td>
        {!signedIn ? (
          <span className="muted">With a free account</span>
        ) : bid.contact?.name || bid.contact?.email ? (
          <>
            {bid.contact.name}
            <div className="muted">
              {bid.contact.email && <a href={`mailto:${bid.contact.email}`}>{bid.contact.email}</a>}
              {bid.contact.email && bid.contact.phone ? " · " : ""}
              {bid.contact.phone}
            </div>
          </>
        ) : (
          "—"
        )}
      </td>
      <td>
        {bid.sourceUrl && (
          <a href={bid.sourceUrl} target="_blank" rel="noreferrer">
            Form 470
          </a>
        )}
        {bid.rfpUrls[0] && (
          <div>
            <a href={bid.rfpUrls[0]} target="_blank" rel="noreferrer">
              RFP
            </a>
          </div>
        )}
      </td>
    </tr>
  );
}
