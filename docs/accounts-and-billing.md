# Accounts, workspaces and billing

Frontrunner is product-led: anyone can sign up free, invite teammates and upgrade from inside
the app. Three pieces make that work.

- **WorkOS AuthKit** signs people in: email and password, magic link, and Google. WorkOS owns
  identity; our `users` table links to it by `workos_user_id`.
- **Workspaces** (`organizations`) are the tenants. People join through `memberships` with a
  role, through `invitations`, or automatically through a claimed email domain
  (`organization_domains`).
- **Stripe** bills the Starter, Pro and Scale plans. Stripe is the source of truth for subscriptions; a
  webhook copies their state onto the workspace.

## Sign-in flow

```
web /login ──> GET /api/v1/auth/login ──> WorkOS AuthKit (email or Google)
                                                │
web /explorer <── set cookies, redirect <── GET /api/v1/auth/callback?code=…
                                                │
                                   ProvisioningService.provision()
```

1. `/auth/login` sets a short-lived state cookie and redirects to AuthKit.
   `?provider=google` skips the AuthKit screen; `?screen=sign-up` opens sign-up.
2. `/auth/callback` checks the state, exchanges the code with
   `authenticateWithCode({ session: { sealSession: true } })`, provisions the user and stores
   the sealed session in the `fr_session` cookie (httpOnly, SameSite=Lax, Secure in prod).
3. On each request `AuthGuard` unseals the cookie, refreshes the access token when it has
   expired and resolves the active workspace from the `x-organization-id` header, the
   `fr_org` cookie or the user's last workspace.

Writes that carry the session cookie from another origin are refused (`sameOriginWrites` in
`apps/api/src/bootstrap.ts`), on top of SameSite=Lax.

## Provisioning: who lands where

Runs in one transaction at every sign-in (`apps/api/src/auth/provisioning.service.ts`):

1. Find the user by WorkOS id, else by email. An existing row is linked only when WorkOS says
   the email is verified, so nobody can claim a pre-created user by typing its address.
2. **Invitations.** If the email is verified, every pending invitation for it is accepted: the
   user joins each workspace with the invited role (or keeps a higher role they already had).
3. **Domain auto-join.** If the email's domain is claimed by a workspace with auto-join on, and
   that workspace has a free seat, the user joins with the domain's role (member or admin).
   Consumer domains (gmail.com, outlook.com…) can never be claimed.
4. **Personal workspace.** If the user still belongs to no workspace, they get
   "<First name>'s workspace" on Free, as owner.

So someone whose email is already part of a tenant, by invitation or by company domain, is
provisioned straight into it.

A workspace claims a domain from Team settings. Proof of control today is that the admin is
signed in with a verified address at that domain. For stricter proof, add DNS TXT verification
(WorkOS Domain Verification can do this) before allowing claims of domains with many users.

## Roles

| Role   | Can                                                                             |
| ------ | ------------------------------------------------------------------------------- |
| Owner  | Everything, including adding or removing owners. A workspace keeps one at least |
| Admin  | Manage members and admins, invitations, domains, plan and billing               |
| Member | Use the product; leave the workspace                                            |

The rules live in `packages/shared/src/tenancy.ts` (`roleChangeError`, `removalError`,
`canInviteAs`) so the API enforces them and the web app hides what a role can't do. Guard a
route with `@UseGuards(AuthGuard)` and `@MinRole("admin")`; read the caller with `@Auth()`.
Scope every tenant query by `auth.organization.id`, never by an id from the request body.

## Invitations

`POST /api/v1/workspace/invitations { email, role }` stores the invitation (7 days) and asks
WorkOS to email a sign-up link. Access comes from our row, matched by verified email at
sign-in, so if the email can't be sent the API returns `emailSent: false` and a `signUpUrl` to
share. A new invitation to the same address replaces the old one. Pending invitations hold a
seat.

## Plans

From the business plan: price on areas (ZIPs) and credits, so one model fits a solar installer,
a lawn crew and an insurance agent. One credit unlocks one household's contacts. Defined once in
`packages/shared/src/billing.ts`, which the pricing page and the API both read.

| Plan    | Price          | ZIPs   | Credits / mo | Seats  | Rows per play | Plays               | Includes                                        |
| ------- | -------------- | ------ | ------------ | ------ | ------------- | ------------------- | ----------------------------------------------- |
| Free    | $0             | 1      | 10           | 1      | 25            | Templates only      | Explorer, alerts 48 hours late                  |
| Starter | $99 / month    | 5      | 300          | 2      | 250           | Templates           | Real-time alerts, CSV and CRM export, DNC lists |
| Pro     | $299 / month   | 25     | 1,200        | 5      | 1,000         | Custom play builder | Outreach automation, premium signals, scoring   |
| Scale   | from $799 / mo | Custom | Custom       | Custom | 5,000         | Custom + API        | Territory locks, custom sources, rep support    |

The business plan doesn't set seats for Free and Starter or rows per play above Free; the values
above are placeholders to tune. Extra credits (about $0.25 each) and annual plans aren't sold in
the app yet.

Enforced today: seats (invitations and domain auto-join) and rows per play. ZIPs, credits,
custom plays and alert delay are defined for the features that will use them.

## Stripe setup

1. In Stripe, create Products for Starter ($99) and Pro ($299), each with a recurring monthly
   Price, and set `STRIPE_PRICE_STARTER` and `STRIPE_PRICE_PRO`.
2. Scale is sold by a person. Create its Price (or one per deal), list the IDs in
   `STRIPE_PRICE_SCALE` (comma-separated), and create the subscription in the Stripe dashboard
   with metadata `organizationId=<workspace id>`. The webhook moves the workspace to Scale.
3. Set `STRIPE_SECRET_KEY`. Add a webhook endpoint at `https://<host>/api/v1/billing/webhook` for
   `checkout.session.completed` and `customer.subscription.created|updated|deleted|paused|resumed`,
   and set `STRIPE_WEBHOOK_SECRET`. Locally:
   `stripe listen --forward-to localhost:3000/api/v1/billing/webhook`.
4. Turn on the customer portal (Settings → Billing → Customer portal) so people can update cards,
   see invoices and cancel.

How it behaves:

- **Upgrade** to Starter or Pro with no subscription goes to Stripe Checkout. With a live one,
  the price is swapped in place with proration. Scale workspaces change plans through their rep.
- **Webhook** events are verified against the raw body, handled once (`stripe_events`), and the
  subscription is re-read from Stripe so out-of-order events still leave the latest state.
- `active`, `trialing` and `past_due` keep the paid plan; anything else drops the workspace to
  Free. Members are kept on a downgrade; new invitations wait for a free seat.

## WorkOS setup

1. In the WorkOS dashboard, enable AuthKit, and under Authentication turn on Email + Password
   and/or Magic Auth, and Google OAuth (add your own Google client for production).
2. Add the redirect URI `https://<host>/api/v1/auth/callback` (locally
   `http://localhost:5173/api/v1/auth/callback`, through the Vite proxy) and set the logout
   redirect to the app URL.
3. Set `WORKOS_API_KEY`, `WORKOS_CLIENT_ID` and `WORKOS_COOKIE_PASSWORD` (32+ random
   characters). Require email verification in AuthKit so invitations and domain auto-join work
   for email sign-ups; Google addresses arrive verified.

In Kubernetes the keys come from Secret Manager (`infra/k8s/base/external-secret.yaml`); add
the values with `gcloud secrets versions add`. `APP_URL` and `CORS_ORIGINS` are set per
environment in the overlays, and the Stripe Price IDs in `infra/k8s/base/configmap.yaml`.
