/**
 * Open bid requests: an organization (a school district, a library, an agency) has published
 * what it wants to buy and by when. Unlike a household signal there is nothing to infer, and
 * the buyer's contact is part of the public filing.
 */

/** One line of a request: what is being bought. */
export interface BidServiceLine {
  /** Program category, e.g. "Category 2" for E-Rate. */
  category: string | null;
  /** E.g. "Internal Connections". */
  type: string | null;
  /** E.g. "Wireless Access Points and Necessary Software and Licenses". */
  function: string | null;
  quantity: number | null;
  unit: string | null;
  manufacturer: string | null;
  minCapacity: string | null;
  maxCapacity: string | null;
}

export interface BidContact {
  name: string | null;
  title: string | null;
  email: string | null;
  phone: string | null;
}

/** Stored as `signal_events.payload` for the `bid_request` signal; adapters write this shape. */
export interface BidRequestPayload {
  /** The program the request was filed under, e.g. "E-Rate". */
  program: string;
  fundingYear: string | null;
  nickname: string | null;
  buyer: {
    name: string;
    /** E.g. "School District", "Library System". */
    type: string | null;
    /** The buyer's id in the source register (E-Rate Billed Entity Number). */
    registryId: string | null;
    address: string | null;
    city: string | null;
    website: string | null;
  };
  /** Sites (schools, branches) the request covers. */
  sites: number | null;
  services: BidServiceLine[];
  /** Distinct service types across `services`, for filtering. */
  serviceTypes: string[];
  description: string | null;
  rfpUrls: string[];
  contact: BidContact;
  technicalContact: BidContact | null;
}

/** What the API returns for the open bids list. */
export interface BidRequest extends Omit<BidRequestPayload, "contact" | "technicalContact"> {
  id: string;
  source: string;
  /** The filing itself, on the publisher's site. */
  sourceUrl: string | null;
  state: string | null;
  zip: string | null;
  /** When the request was published. */
  postedAt: string;
  /** Bids stay open at least until this date. */
  openUntil: string | null;
  /** Null for signed-out callers: contacts show with a free account. */
  contact: BidContact | null;
  technicalContact: BidContact | null;
}

export interface BidRequestList {
  /** Open requests matching the filters, before `limit`. */
  total: number;
  bids: BidRequest[];
}

/** E-Rate service types as USAC names them, with a short label for filters. */
export const ERATE_SERVICE_TYPES = [
  { value: "Internal Connections", label: "Wi-Fi, switches and cabling" },
  { value: "Data Transmission and/or Internet Access", label: "Internet and data circuits" },
  { value: "Managed Internal Broadband Services", label: "Managed Wi-Fi and LAN" },
  { value: "Basic Maintenance of Internal Connections", label: "Network maintenance" },
] as const;

/** E-Rate applicants must wait this long after posting before choosing a vendor. */
export const ERATE_BID_WINDOW_DAYS = 28;
