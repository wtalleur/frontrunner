import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { BidRequestPayload } from "@frontrunner/shared";
import nifcFixture from "./__fixtures__/nifc-perimeters.json";
import nwsFixture from "./__fixtures__/nws-alerts.json";
import usacFixture from "./__fixtures__/usac-form-470.json";
import usgsFixture from "./__fixtures__/usgs-quakes.json";
import { parseNifcPerimeters, perimeterQuery, type NifcFeature } from "./nifc-wildfire-perimeters";
import { nwsAlertsAdapter, parseNwsAlerts, type NwsFeature } from "./nws-alerts";
import {
  ADDRESS_RADIUS_METERS,
  BUSINESS_LICENSE_DATASETS,
  PERMIT_DATASETS,
  classifyPermit,
  datasetQuery,
  parseSocrataRows,
} from "./socrata-city-records";
import {
  REPORT_RADIUS_METERS,
  convectiveDay,
  parseSpcReports,
  reportUrl,
  spcStormReportsAdapter,
} from "./spc-storm-reports";
import {
  form470Query,
  parseForm470Rows,
  usacErateForm470Adapter,
  type UsacForm470Row,
} from "./usac-erate-form-470";
import { parseUsgsFeed, quakeRadiusMeters, type UsgsFeature } from "./usgs-earthquakes";

describe("NWS alerts adapter", () => {
  const result = parseNwsAlerts(nwsFixture as unknown as { features: NwsFeature[] });

  it("splits a severe thunderstorm warning into hail and wind signals", () => {
    const storm = result.events.filter((e) => e.sourceRecordId.endsWith("aaa"));
    expect(storm.map((e) => e.signal).sort()).toEqual(["hail", "high_wind"]);
    expect(storm.find((e) => e.signal === "hail")?.severity).toBeCloseTo(0.7); // 1.75in / 2.5in
    expect(storm.find((e) => e.signal === "high_wind")?.severity).toBeCloseTo(0.6); // (70-40)/50
  });

  it("scores an observed tornado at full severity", () => {
    const tornado = result.events.find((e) => e.signal === "tornado");
    expect(tornado?.severity).toBe(1);
    expect(tornado?.occurredAt.toISOString()).toBe("2026-05-08T21:30:00.000Z");
  });

  it("skips alerts without a polygon and events we do not track", () => {
    expect(result.skipped).toBe(2);
    expect(result.events).toHaveLength(3);
  });

  it("keeps provenance on every event", () => {
    for (const e of result.events)
      expect(e.sourceUrl).toMatch(/^https:\/\/api\.weather\.gov\/alerts\//);
  });

  it("identifies itself to NWS with the configured User-Agent", async () => {
    const get = vi.fn().mockResolvedValue({ features: [] });
    await nwsAlertsAdapter("Frontrunner (test@example.com)", get).fetch();
    const [url, headers] = get.mock.calls[0]!;
    expect(url).toContain("status=actual");
    expect(headers).toEqual({ "user-agent": "Frontrunner (test@example.com)" });
  });
});

describe("USGS earthquakes adapter", () => {
  it("keeps quakes at M3.5 and above with a magnitude-based radius", () => {
    const { events, skipped } = parseUsgsFeed(
      usgsFixture as unknown as { features: UsgsFeature[] },
    );
    expect(skipped).toBe(1);
    expect(events).toHaveLength(1);
    expect(events[0]!.footprint).toEqual({
      kind: "radius",
      lng: -97.5,
      lat: 35.9,
      radiusMeters: quakeRadiusMeters(4.6),
    });
    expect(quakeRadiusMeters(4)).toBe(10_000);
    expect(quakeRadiusMeters(5)).toBe(20_000);
  });
});

const csv = (name: string) => readFileSync(join(__dirname, "__fixtures__", name), "utf8");

describe("SPC storm reports adapter", () => {
  const day = new Date(Date.UTC(2026, 4, 8));

  it("names files by convective day, which starts at 12:00 UTC", () => {
    expect(convectiveDay(new Date("2026-05-09T03:00:00Z")).toISOString()).toBe(day.toISOString());
    expect(convectiveDay(new Date("2026-05-08T12:00:00Z")).toISOString()).toBe(day.toISOString());
    expect(reportUrl(day, "hail")).toMatch(/\/260508_rpts_filtered_hail\.csv$/);
  });

  it("reads hail size in hundredths of an inch and keeps commas in comments", () => {
    const { events, skipped } = parseSpcReports(
      csv("spc-hail.csv"),
      { file: "hail", signal: "hail" },
      day,
    );
    expect(skipped).toBe(1);
    expect(events).toHaveLength(2);
    expect(events[0]!.severity).toBeCloseTo(0.7); // 1.75in / 2.5in
    expect(events[0]!.payload.comments).toContain("windows broken");
    expect(events[0]!.footprint).toEqual({
      kind: "radius",
      lng: -95.79,
      lat: 36.09,
      radiusMeters: REPORT_RADIUS_METERS.hail,
    });
    // 21:35 is the same calendar day; 02:10 is after midnight UTC, so the next one.
    expect(events[0]!.occurredAt.toISOString()).toBe("2026-05-08T21:35:00.000Z");
    expect(events[1]!.occurredAt.toISOString()).toBe("2026-05-09T02:10:00.000Z");
  });

  it("treats unmeasured wind damage as a 65 mph gust", () => {
    const { events } = parseSpcReports(
      csv("spc-wind.csv"),
      { file: "wind", signal: "high_wind" },
      day,
    );
    expect(events.map((e) => e.severity)).toEqual([0.5, 0.76]);
    expect(events[0]!.headline).toBe("Wind damage reported near Roanoke, VA");
  });

  it("fetches hail, wind and tornado files for today and yesterday", async () => {
    const get = vi.fn().mockResolvedValue("Time,Size,Location,County,State,Lat,Lon,Comments\n");
    const result = await spcStormReportsAdapter(get).fetch();
    expect(get).toHaveBeenCalledTimes(6);
    expect(result.events).toEqual([]);
  });
});

describe("NIFC wildfire perimeters adapter", () => {
  it("keeps wildfire polygons of 10 acres or more", () => {
    const { events, skipped } = parseNifcPerimeters(
      nifcFixture as unknown as { features: NifcFeature[] },
    );
    expect(skipped).toBe(2);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      signal: "wildfire",
      severity: 1,
      sourceRecordId: "2026-AZPNF-000123",
      headline: "Example Ridge Fire: 2,413 acres, Yavapai County, AZ",
    });
  });

  it("asks only for wildfires, not prescribed burns", () => {
    expect(new URL(perimeterQuery(0)).searchParams.get("where")).toBe(
      "attr_IncidentTypeCategory = 'WF'",
    );
  });
});

describe("USAC E-Rate Form 470 adapter", () => {
  const now = new Date("2026-12-18T12:00:00Z");
  const result = parseForm470Rows(usacFixture as UsacForm470Row[], now);

  it("groups service rows into one bid request per application", () => {
    expect(result.events).toHaveLength(1);
    const bid = result.events[0]!;
    const payload = bid.payload as unknown as BidRequestPayload;
    expect(bid.signal).toBe("bid_request");
    expect(bid.sourceRecordId).toBe("270000001");
    expect(payload.services).toHaveLength(2);
    expect(payload.serviceTypes).toEqual([
      "Data Transmission and/or Internet Access",
      "Internal Connections",
    ]);
    expect(payload.rfpUrls).toHaveLength(1);
    expect(payload.contact.email).toBe("pat@library.example");
    expect(payload.technicalContact?.title).toBe("IT Manager");
  });

  it("locates the buyer by state and ZIP, with no footprint", () => {
    const bid = result.events[0]!;
    expect(bid.footprint).toEqual({ kind: "none" });
    expect([bid.state, bid.zip]).toEqual(["AR", "72114"]);
  });

  it("keeps the request open through the allowable contract date", () => {
    const bid = result.events[0]!;
    expect(bid.occurredAt.toISOString()).toBe("2026-12-17T20:48:16.000Z");
    expect(bid.expiresAt?.toISOString()).toBe("2027-01-14T23:59:59.000Z");
  });

  it("skips closed bid windows and forms that are not certified", () => {
    expect(result.skipped).toBe(2);
  });

  it("asks USAC only for certified forms that are still open, and pages", async () => {
    expect(decodeURIComponent(form470Query(now, 5000).replaceAll("+", " "))).toContain(
      "fcc_form_470_status = 'Certified' AND allowable_contract_date >= '2026-12-17'",
    );
    const get = vi.fn().mockResolvedValue([]);
    await usacErateForm470Adapter("token", get).fetch();
    expect(get).toHaveBeenCalledTimes(1);
    expect(get.mock.calls[0]![1]).toEqual({ "x-app-token": "token" });
  });
});

describe("Socrata city records adapter", () => {
  const austin = PERMIT_DATASETS.find((d) => d.city === "Austin")!;
  const licenses = BUSINESS_LICENSE_DATASETS[0]!;

  it("maps an Austin permit to a point at the address, scored by valuation", () => {
    const { events, skipped } = parseSocrataRows("socrata_permits", austin, [
      {
        permit_number: "2026-000001 EP",
        permit_type_desc: "Electrical Permit",
        work_class: "Remodel",
        description: "Upgrade service to 200 amp and rewire kitchen",
        permit_class_mapped: "Residential",
        original_address1: "100 EXAMPLE DR",
        original_zip: "78704",
        total_job_valuation: "25000",
        issue_date: "2026-12-17T00:00:00.000",
        latitude: "30.2356",
        longitude: "-97.7495",
        contractor_full_name: "Someone Example",
      },
      { permit_number: "2026-000002 BP", issue_date: "2026-12-17T00:00:00.000" },
    ]);
    expect(skipped).toBe(1);
    expect(events[0]).toMatchObject({
      signal: "permit_filed",
      sourceRecordId: "austin:2026-000001 EP",
      severity: 0.5,
      state: "TX",
      zip: "78704",
      footprint: {
        kind: "radius",
        lat: 30.2356,
        lng: -97.7495,
        radiusMeters: ADDRESS_RADIUS_METERS,
      },
    });
    expect(events[0]!.payload).toMatchObject({ work: "electrical", valuationUsd: 25000 });
    // Names of applicants and contractors are not carried into the property graph.
    expect(JSON.stringify(events[0])).not.toContain("Someone Example");
  });

  it("classifies permits by the work described", () => {
    expect(classifyPermit("Building Permit", "Re-roof, replace shingles")).toBe("roofing");
    expect(classifyPermit("RENOVATION/ALTERATION", "Interior remodel of unit 2")).toBe("remodel");
    expect(classifyPermit("Sign Permit", null)).toBe("other");
  });

  it("keeps a new business's trading name, not the licensee's legal name", () => {
    const { events } = parseSocrataRows("socrata_business_licenses", licenses, [
      {
        id: "1-",
        legal_name: "PAT EXAMPLE",
        doing_business_as_name: "EXAMPLE BAKERY",
        address: "1 N EXAMPLE ST",
        zip_code: "60601",
        business_activity: "Retail Sales of Perishable Foods",
        date_issued: "2026-12-10T00:00:00.000",
        latitude: "41.88",
        longitude: "-87.63",
      },
    ]);
    expect(events[0]).toMatchObject({
      signal: "business_opened",
      headline: "EXAMPLE BAKERY licensed at 1 N EXAMPLE ST, Chicago",
    });
    expect(JSON.stringify(events[0])).not.toContain("PAT EXAMPLE");
  });

  it("asks only for recent records with coordinates, and only first licenses", () => {
    const where = new URL(
      datasetQuery(licenses, new Date("2026-12-18T12:00:00Z"), 0),
    ).searchParams.get("$where");
    expect(where).toBe(
      "date_issued >= '2026-11-18' AND latitude IS NOT NULL AND application_type = 'ISSUE'",
    );
  });
});
