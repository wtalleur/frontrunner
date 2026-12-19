# Compliance guardrails in the code

This is engineering documentation, not legal advice. Have counsel review before launch.

| Rule from the plan                                                 | Where it lives                                                                                                                                |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| No targeting on protected traits                                   | Plays can only filter on the allow-list in `packages/shared/src/parcel-fields.ts`; the API rejects any other field                            |
| Direct mail and door-knocking by default                           | `DEFAULT_CHANNELS` in `packages/shared/src/compliance.ts`                                                                                     |
| DNC and litigator scrub before calls; opt-outs block every channel | `canContact()` in `packages/shared/src/compliance.ts`, `suppressions` table                                                                   |
| No bulk texting or autodialer at launch                            | There is no SMS or dialer channel in `OUTREACH_CHANNELS`                                                                                      |
| Keep provenance                                                    | `source_url`, `source_record_id` and `fetched_at` on every ingested row                                                                       |
| Attribute government data, no implied endorsement                  | `attribution` on each source in the catalog; site footer                                                                                      |
| Owners hidden until unlocked                                       | Explorer previews blur owner names in the API, not only in the UI                                                                             |
| Outreach copy cites facts and avoids fear tactics                  | System prompt in `apps/api/src/outreach/opener.service.ts`                                                                                    |
| Honor each source's terms                                          | NWS requests identify the client with a contact User-Agent; adapters use official APIs                                                        |
| Organization signals stay out of household targeting               | Plays accept only property signals (`PROPERTY_EVENT_SIGNAL_KEYS`); AI openers too                                                             |
| Contacts from public filings shown to signed-in users only         | `apps/api/src/signals/bids.controller.ts` strips them for signed-out callers; the page links to the filing and notes the E-Rate bidding rules |
