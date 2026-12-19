import {
  bidSeverity,
  type BidContact,
  type BidRequestPayload,
  type BidServiceLine,
} from "@frontrunner/shared";
import {
  httpGetJson,
  type FetchResult,
  type HttpGetJson,
  type NormalizedEvent,
  type SourceAdapter,
} from "./types";

/**
 * FCC Form 470: a school or library asks vendors to bid on internet service, Wi-Fi and network
 * gear under the E-Rate program. USAC publishes every form, with the applicant's contact, as
 * public-domain open data (Socrata). The dataset has one row per service requested, so rows
 * are grouped into one event per application.
 */
const DATASET_URL = "https://opendata.usac.org/resource/jt8s-3q52.json";
const PAGE_SIZE = 5000;
/** About 22,000 rows were open in December 2026; this bound only stops a runaway loop. */
const MAX_PAGES = 40;

/** Only what the product shows; the dataset has 80 columns. */
const COLUMNS = [
  "application_number",
  "form_nickname",
  "form_pdf",
  "rfp_documents",
  "funding_year",
  "fcc_form_470_status",
  "allowable_contract_date",
  "certified_date_time",
  "billed_entity_number",
  "billed_entity_name",
  "applicant_type",
  "website_url",
  "ben_address_1",
  "billed_entity_city",
  "billed_entity_state",
  "billed_entity_zip",
  "number_of_eligible_entities",
  "contact_name",
  "contact_phone",
  "contact_email",
  "technical_contact_name",
  "technical_contact_title",
  "technical_contact_phone",
  "technical_contact_email",
  "category_one_description",
  "category_two_description",
  "service_category",
  "service_type",
  "function",
  "quantity",
  "unit",
  "minimum_capacity",
  "maximum_capacity",
  "manufacturer",
] as const;

export type UsacForm470Row = Partial<
  Record<Exclude<(typeof COLUMNS)[number], "form_pdf" | "rfp_documents">, string>
> & {
  form_pdf?: { url?: string };
  rfp_documents?: { url?: string };
};

const text = (v: string | undefined): string | null => {
  const t = v?.trim();
  return t ? t : null;
};

const count = (v: string | undefined): number | null => {
  const n = Number(v);
  return v !== undefined && Number.isFinite(n) ? n : null;
};

/**
 * USAC timestamps carry no zone (they are US Eastern). Read as UTC: a few hours' error on
 * "posted" doesn't matter, and the bid window below is kept open to the end of its last day.
 */
const parseTime = (v: string | undefined): Date | null => {
  if (!v) return null;
  const d = new Date(`${v.replace(/Z$/, "")}Z`);
  return Number.isNaN(d.getTime()) ? null : d;
};

function contact(
  name: string | undefined,
  title: string | undefined,
  email: string | undefined,
  phone: string | undefined,
): BidContact | null {
  const c = { name: text(name), title: text(title), email: text(email), phone: text(phone) };
  return c.name || c.email || c.phone ? c : null;
}

/** Pure mapping from dataset rows to one `bid_request` event per application. */
export function parseForm470Rows(rows: UsacForm470Row[], now: Date = new Date()): FetchResult {
  const byApplication = new Map<string, UsacForm470Row[]>();
  let skipped = 0;
  for (const row of rows) {
    const id = text(row.application_number);
    if (!id || row.fcc_form_470_status !== "Certified") {
      skipped++;
      continue;
    }
    const group = byApplication.get(id);
    if (group) group.push(row);
    else byApplication.set(id, [row]);
  }

  const events: NormalizedEvent[] = [];
  for (const [applicationNumber, group] of byApplication) {
    const head = group[0]!;
    const posted = parseTime(head.certified_date_time);
    const allowable = parseTime(head.allowable_contract_date);
    const buyerName = text(head.billed_entity_name);
    // The applicant may sign a contract on the allowable date, so bids are open through the
    // day before at the least; keep the request listed until that date has passed.
    const openUntil = allowable ? new Date(allowable.getTime() + 86_400_000 - 1000) : null;
    if (!posted || !openUntil || !buyerName || openUntil < now) {
      skipped += group.length;
      continue;
    }

    const services: BidServiceLine[] = group
      .filter((r) => r.service_type || r.function)
      .map((r) => ({
        category: text(r.service_category),
        type: text(r.service_type),
        function: text(r.function),
        quantity: count(r.quantity),
        unit: text(r.unit),
        manufacturer: text(r.manufacturer),
        minCapacity: text(r.minimum_capacity),
        maxCapacity: text(r.maximum_capacity),
      }));
    const serviceTypes = [...new Set(services.flatMap((s) => (s.type ? [s.type] : [])))].sort();
    const rfpUrls = [
      ...new Set(group.flatMap((r) => (r.rfp_documents?.url ? [r.rfp_documents.url] : []))),
    ];
    const sites = count(head.number_of_eligible_entities);
    const description =
      [text(head.category_one_description), text(head.category_two_description)]
        .filter(Boolean)
        .join("\n\n")
        .slice(0, 2000) || null;

    const payload: BidRequestPayload = {
      program: "E-Rate",
      fundingYear: text(head.funding_year),
      nickname: text(head.form_nickname),
      buyer: {
        name: buyerName,
        type: text(head.applicant_type),
        registryId: text(head.billed_entity_number),
        address: text(head.ben_address_1),
        city: text(head.billed_entity_city),
        website: text(head.website_url),
      },
      sites,
      services,
      serviceTypes,
      description,
      rfpUrls,
      contact: contact(head.contact_name, undefined, head.contact_email, head.contact_phone) ?? {
        name: null,
        title: null,
        email: null,
        phone: null,
      },
      technicalContact: contact(
        head.technical_contact_name,
        head.technical_contact_title,
        head.technical_contact_email,
        head.technical_contact_phone,
      ),
    };

    const what = serviceTypes.length ? serviceTypes.join("; ") : "E-Rate services";
    events.push({
      sourceKey: "usac_erate_form_470",
      sourceRecordId: applicationNumber,
      signal: "bid_request",
      severity: bidSeverity(sites ?? 1),
      headline: `${buyerName} is taking bids: ${what}`.slice(0, 300),
      footprint: { kind: "none" },
      state: text(head.billed_entity_state)?.toUpperCase().slice(0, 2) ?? null,
      zip: text(head.billed_entity_zip)?.slice(0, 5) ?? null,
      occurredAt: posted,
      expiresAt: openUntil,
      sourceUrl: head.form_pdf?.url ?? null,
      payload: payload as unknown as Record<string, unknown>,
    });
  }
  return { events, skipped };
}

/** Certified forms whose bid window is still open, newest first within an application. */
export function form470Query(now: Date, offset: number): string {
  // A day of slack so a form isn't dropped early over the Eastern/UTC difference.
  const since = new Date(now.getTime() - 86_400_000).toISOString().slice(0, 10);
  const params = new URLSearchParams({
    $select: COLUMNS.join(","),
    $where: `fcc_form_470_status = 'Certified' AND allowable_contract_date >= '${since}'`,
    $order: "application_number, service_request_id, :id",
    $limit: String(PAGE_SIZE),
    $offset: String(offset),
  });
  return `${DATASET_URL}?${params}`;
}

export function usacErateForm470Adapter(
  appToken?: string,
  get: HttpGetJson = httpGetJson,
): SourceAdapter {
  return {
    key: "usac_erate_form_470",
    async fetch() {
      const now = new Date();
      const headers: Record<string, string> = appToken ? { "x-app-token": appToken } : {};
      const rows: UsacForm470Row[] = [];
      for (let page = 0; page < MAX_PAGES; page++) {
        const batch = (await get(form470Query(now, page * PAGE_SIZE), headers)) as UsacForm470Row[];
        if (!Array.isArray(batch)) throw new Error("USAC Form 470 dataset returned a non-array");
        rows.push(...batch);
        if (batch.length < PAGE_SIZE) break;
      }
      return parseForm470Rows(rows, now);
    },
  };
}
