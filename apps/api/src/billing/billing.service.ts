import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common";
import type Stripe from "stripe";
import type { DbHandle, Organization, User } from "@frontrunner/db";
import { isEntitledStatus, PLANS, type PaidPlanKey, type PlanKey } from "@frontrunner/shared";
import { ENV } from "../config/config.module";
import type { Env } from "../config/env";
import { DB_HANDLE } from "../database/database.module";
import { STRIPE } from "./stripe.provider";

/** Events that can change a workspace's plan. Everything else is acknowledged and ignored. */
const SUBSCRIPTION_EVENTS = new Set([
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.paused",
  "customer.subscription.resumed",
]);

export interface BillingSummary {
  enabled: boolean;
  plan: PlanKey;
  status: string | null;
  seatsUsed: number;
  seatLimit: number | null;
  seatQuantity: number | null;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
  hasBillingAccount: boolean;
}

/**
 * Stripe is the source of truth for subscriptions. We start Checkout and the customer portal,
 * and the webhook copies the subscription's state onto the workspace. Plans map to Stripe
 * Prices through STRIPE_PRICE_PRO and STRIPE_PRICE_TEAM.
 */
@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);

  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(STRIPE) private readonly stripe: Stripe | null,
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
  ) {}

  get enabled(): boolean {
    return Boolean(this.stripe && this.env.STRIPE_PRICE_PRO && this.env.STRIPE_PRICE_TEAM);
  }

  private requireStripe(): Stripe {
    if (!this.stripe || !this.enabled) {
      throw new ServiceUnavailableException("Billing is not configured.");
    }
    return this.stripe;
  }

  priceFor(plan: PaidPlanKey): string {
    const price = plan === "pro" ? this.env.STRIPE_PRICE_PRO : this.env.STRIPE_PRICE_TEAM;
    if (!price) throw new ServiceUnavailableException("Billing is not configured.");
    return price;
  }

  planForPrice(priceId: string | undefined): PaidPlanKey | null {
    if (!priceId) return null;
    if (priceId === this.env.STRIPE_PRICE_PRO) return "pro";
    if (priceId === this.env.STRIPE_PRICE_TEAM) return "team";
    return null;
  }

  async summary(org: Organization): Promise<BillingSummary> {
    return {
      enabled: this.enabled,
      plan: org.plan,
      status: org.subscriptionStatus,
      seatsUsed: await this.seatsUsed(org.id),
      seatLimit: PLANS[org.plan].limits.seats,
      seatQuantity: org.seatQuantity,
      currentPeriodEnd: org.currentPeriodEnd,
      cancelAtPeriodEnd: org.cancelAtPeriodEnd,
      hasBillingAccount: Boolean(org.stripeCustomerId),
    };
  }

  /** Members plus pending invitations: both hold a seat. */
  async seatsUsed(organizationId: string): Promise<number> {
    const prisma = this.handle.prisma;
    const [members, pending] = await Promise.all([
      prisma.membership.count({ where: { organizationId } }),
      prisma.invitation.count({
        where: { organizationId, acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
      }),
    ]);
    return members + pending;
  }

  /**
   * Upgrade or switch plans. Without a live subscription this returns a Checkout URL; with one,
   * it swaps the price in place (prorated) and returns the billing page.
   */
  async checkout(org: Organization, user: User, plan: PaidPlanKey): Promise<{ url: string }> {
    const stripe = this.requireStripe();
    const price = this.priceFor(plan);
    const quantity =
      plan === "team"
        ? Math.max(
            1,
            await this.handle.prisma.membership.count({ where: { organizationId: org.id } }),
          )
        : 1;
    const billingPage = `${this.env.APP_URL}/settings/billing`;

    if (org.stripeSubscriptionId && isEntitledStatus(org.subscriptionStatus)) {
      const sub = await stripe.subscriptions.retrieve(org.stripeSubscriptionId);
      const item = sub.items.data[0];
      if (!item) throw new BadRequestException("The current subscription has no items.");
      if (item.price.id === price) return { url: billingPage };
      const updated = await stripe.subscriptions.update(sub.id, {
        items: [{ id: item.id, price, quantity }],
        proration_behavior: "create_prorations",
        metadata: { organizationId: org.id, plan },
      });
      await this.applySubscription(updated, org.id);
      return { url: `${billingPage}?changed=${plan}` };
    }

    const customer = await this.ensureCustomer(org, user);
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer,
      client_reference_id: org.id,
      line_items: [{ price, quantity }],
      allow_promotion_codes: true,
      success_url: `${billingPage}?checkout=success`,
      cancel_url: `${billingPage}?checkout=canceled`,
      metadata: { organizationId: org.id, plan },
      subscription_data: { metadata: { organizationId: org.id, plan } },
    });
    if (!session.url) throw new ServiceUnavailableException("Stripe did not return a URL.");
    return { url: session.url };
  }

  /** Stripe's hosted portal: payment methods, invoices, cancel. */
  async portal(org: Organization): Promise<{ url: string }> {
    const stripe = this.requireStripe();
    if (!org.stripeCustomerId) {
      throw new BadRequestException(
        "This workspace has no billing account yet. Pick a plan first.",
      );
    }
    const session = await stripe.billingPortal.sessions.create({
      customer: org.stripeCustomerId,
      return_url: `${this.env.APP_URL}/settings/billing`,
    });
    return { url: session.url };
  }

  /** Verifies the signature, then handles each event at most once. */
  async handleWebhook(rawBody: Buffer | undefined, signature: string | undefined) {
    const stripe = this.requireStripe();
    const secret = this.env.STRIPE_WEBHOOK_SECRET;
    if (!secret) throw new ServiceUnavailableException("Stripe webhooks are not configured.");
    if (!rawBody || !signature) throw new BadRequestException("Missing Stripe signature.");

    let event: Stripe.Event;
    try {
      event = stripe.webhooks.constructEvent(rawBody, signature, secret);
    } catch {
      throw new BadRequestException("Invalid Stripe signature.");
    }

    const prisma = this.handle.prisma;
    if (await prisma.stripeEvent.findUnique({ where: { id: event.id } })) {
      return { received: true, duplicate: true };
    }
    await this.dispatch(event);
    // Recorded after handling, so a failure makes Stripe retry instead of losing the event.
    await prisma.stripeEvent.upsert({
      where: { id: event.id },
      create: { id: event.id, type: event.type },
      update: {},
    });
    return { received: true };
  }

  private async dispatch(event: Stripe.Event) {
    if (event.type === "checkout.session.completed") {
      const session = event.data.object;
      if (session.mode !== "subscription" || !session.subscription) return;
      const subscriptionId =
        typeof session.subscription === "string" ? session.subscription : session.subscription.id;
      await this.syncSubscription(subscriptionId, session.client_reference_id ?? undefined);
      return;
    }
    if (SUBSCRIPTION_EVENTS.has(event.type)) {
      const sub = event.data.object as Stripe.Subscription;
      await this.syncSubscription(sub.id);
    }
  }

  /**
   * Re-reads the subscription from Stripe rather than trusting the event body, so events that
   * arrive out of order still leave the latest state.
   */
  async syncSubscription(subscriptionId: string, organizationHint?: string) {
    const sub = await this.requireStripe().subscriptions.retrieve(subscriptionId);
    await this.applySubscription(sub, organizationHint);
  }

  private async applySubscription(sub: Stripe.Subscription, organizationHint?: string) {
    const prisma = this.handle.prisma;
    const customerId = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
    const orgId = sub.metadata?.organizationId ?? organizationHint;
    const org = orgId
      ? await prisma.organization.findUnique({ where: { id: orgId } })
      : await prisma.organization.findUnique({ where: { stripeCustomerId: customerId } });
    if (!org) {
      this.logger.warn(`No workspace for Stripe subscription ${sub.id} (customer ${customerId})`);
      return;
    }

    const entitled = isEntitledStatus(sub.status);
    // A replaced subscription ending must not downgrade the workspace's newer one.
    if (org.stripeSubscriptionId && org.stripeSubscriptionId !== sub.id && !entitled) return;

    const item = sub.items.data[0];
    const plan = this.planForPrice(item?.price.id);
    if (!plan && entitled) {
      this.logger.warn(`Subscription ${sub.id} uses unknown price ${item?.price.id}`);
    }
    await prisma.organization.update({
      where: { id: org.id },
      data: {
        stripeCustomerId: customerId,
        stripeSubscriptionId: sub.id,
        subscriptionStatus: sub.status,
        plan: entitled && plan ? plan : "free",
        seatQuantity: item?.quantity ?? null,
        currentPeriodEnd: item ? new Date(item.current_period_end * 1000) : null,
        cancelAtPeriodEnd: sub.cancel_at_period_end,
      },
    });
  }

  /** Team bills per member: keep the subscription quantity equal to the member count. */
  async syncSeats(organizationId: string) {
    if (!this.stripe || !this.enabled) return;
    const org = await this.handle.prisma.organization.findUnique({ where: { id: organizationId } });
    if (
      !org?.stripeSubscriptionId ||
      org.plan !== "team" ||
      !isEntitledStatus(org.subscriptionStatus)
    ) {
      return;
    }
    const members = await this.handle.prisma.membership.count({ where: { organizationId } });
    const quantity = Math.max(1, members);
    if (org.seatQuantity === quantity) return;

    const sub = await this.stripe.subscriptions.retrieve(org.stripeSubscriptionId);
    const item = sub.items.data[0];
    if (!item) return;
    const updated = await this.stripe.subscriptions.update(sub.id, {
      items: [{ id: item.id, quantity }],
      proration_behavior: "create_prorations",
    });
    await this.applySubscription(updated, org.id);
  }

  private async ensureCustomer(org: Organization, user: User): Promise<string> {
    if (org.stripeCustomerId) return org.stripeCustomerId;
    const stripe = this.requireStripe();
    const customer = await stripe.customers.create(
      { name: org.name, email: user.email, metadata: { organizationId: org.id } },
      // Two quick clicks must not make two customers.
      { idempotencyKey: `customer-${org.id}` },
    );
    await this.handle.prisma.organization.updateMany({
      where: { id: org.id, stripeCustomerId: null },
      data: { stripeCustomerId: customer.id },
    });
    const fresh = await this.handle.prisma.organization.findUniqueOrThrow({
      where: { id: org.id },
    });
    return fresh.stripeCustomerId ?? customer.id;
  }
}
