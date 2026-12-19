import { useMutation, useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { PLAN_KEYS, PLANS, isSelfServePlan, type PlanKey } from "@frontrunner/shared";
import { api, loginUrl } from "../lib/api";
import { useCan, useMe } from "../lib/session";

/** Scale is sold by a person. */
const SALES_EMAIL = import.meta.env.VITE_SALES_EMAIL || "sales@getfrontrunner.ai";

/** Plan cards for the public pricing page and the billing settings page. */
export function PlanCards({ current }: { current?: PlanKey }) {
  const me = useMe();
  const canBuy = useCan("admin");
  const checkout = useMutation({
    mutationFn: api.checkout,
    onSuccess: ({ url }) => window.location.assign(url),
  });

  return (
    <>
      {checkout.isError && <p className="error">{checkout.error.message}</p>}
      <div className="plans">
        {PLAN_KEYS.map((key) => {
          const plan = PLANS[key];
          const isCurrent = current === key;
          return (
            <article key={key} className={`plan plan-${key}${isCurrent ? " current" : ""}`}>
              <h2>
                {plan.name}
                {key === "pro" && !current && <span className="plan-tag">Recommended</span>}
              </h2>
              <p className="muted">{plan.tagline}</p>
              <p className="price">
                {plan.priceFrom && <span className="muted">from </span>}${plan.priceMonthlyUsd}
                <span className="muted"> / month</span>
              </p>
              <ul>
                {plan.features.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
              {isCurrent ? (
                <span className="chip">Current plan</span>
              ) : !plan.selfServe ? (
                <a
                  className="button"
                  href={`mailto:${SALES_EMAIL}?subject=${encodeURIComponent("Frontrunner Scale")}`}
                >
                  Talk to sales
                </a>
              ) : !me.data ? (
                <a
                  className="button primary"
                  href={loginUrl({ screen: "sign-up", returnTo: "/settings/billing" })}
                >
                  {key === "free" ? "Start free" : `Start with ${plan.name}`}
                </a>
              ) : isSelfServePlan(key) && canBuy && current !== "scale" ? (
                <button
                  type="button"
                  className="button primary"
                  disabled={checkout.isPending}
                  onClick={() => checkout.mutate(key)}
                >
                  {current === "free" ? `Upgrade to ${plan.name}` : `Switch to ${plan.name}`}
                </button>
              ) : null}
            </article>
          );
        })}
      </div>
    </>
  );
}

export function Pricing() {
  const me = useMe();
  return (
    <section className="page page-wide">
      <header className="page-head">
        <p className="kicker">Pricing</p>
        <h1>One won job pays for a year.</h1>
        <p className="lede">
          Start free. Upgrade when Frontrunner is finding you work. Plans are priced on the ZIP
          codes you watch and the households you unlock.
        </p>
      </header>
      <PlanCards current={me.data?.organization.plan} />
      <p className="muted page-note">
        One credit unlocks one household's owner and contact details. Prices in US dollars.
      </p>
    </section>
  );
}

export function BillingSettings() {
  const [params] = useSearchParams();
  const canManage = useCan("admin");
  const billing = useQuery({ queryKey: ["billing"], queryFn: api.billing });
  const portal = useMutation({
    mutationFn: api.billingPortal,
    onSuccess: ({ url }) => window.location.assign(url),
  });
  const b = billing.data;

  return (
    <section className="page">
      <h1>Billing</h1>
      {params.get("checkout") === "success" && (
        <p className="notice">Thanks! Your plan updates as soon as Stripe confirms the payment.</p>
      )}
      {billing.isError && <p className="error">{billing.error.message}</p>}
      {b && (
        <div className="billing-summary">
          <p>
            You're on <strong>{PLANS[b.plan].name}</strong>
            {b.status && b.status !== "active" ? ` (${b.status.replace("_", " ")})` : ""}.{" "}
            {b.seatLimit === null
              ? `${b.seatsUsed} ${b.seatsUsed === 1 ? "seat" : "seats"} in use.`
              : `${b.seatsUsed} of ${b.seatLimit} ${b.seatLimit === 1 ? "seat" : "seats"} in use.`}
          </p>
          {b.currentPeriodEnd && (
            <p className="muted">
              {b.cancelAtPeriodEnd ? "Ends" : "Renews"} on{" "}
              {new Date(b.currentPeriodEnd).toLocaleDateString()}.
            </p>
          )}
          {!b.enabled && <p className="muted">Billing isn't set up on this server yet.</p>}
          {canManage && b.hasBillingAccount && b.enabled && (
            <button
              type="button"
              className="button"
              disabled={portal.isPending}
              onClick={() => portal.mutate()}
            >
              Manage payment and invoices
            </button>
          )}
          {portal.isError && <p className="error">{portal.error.message}</p>}
          {!canManage && (
            <p className="muted">Ask an admin of this workspace to change the plan.</p>
          )}
        </div>
      )}
      {b && <PlanCards current={b.plan} />}
    </section>
  );
}
