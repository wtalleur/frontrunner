import { createDb } from "./client";
import { Prisma } from "./generated/prisma/client";
import { ensureSignalSources } from "./sources";

/**
 * Local-development seed: a few hundred synthetic parcels around Tulsa, OK (hail belt)
 * and Phoenix, AZ (solar), so the Signal Explorer has something to show before the
 * Regrid import exists. Owner names are obviously fake.
 */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 2 ** 32;
    return s / 2 ** 32;
  };
}

const METROS = [
  {
    name: "Tulsa",
    state: "OK",
    fips: "40143",
    zip: ["74012", "74133", "74137"],
    lat: 36.06,
    lng: -95.85,
  },
  {
    name: "Phoenix",
    state: "AZ",
    fips: "04013",
    zip: ["85044", "85048", "85254"],
    lat: 33.5,
    lng: -112.02,
  },
];

async function main() {
  // Same local default as prisma.config.ts, so `pnpm db:migrate && pnpm db:seed` works as is.
  const url =
    process.env.DATABASE_URL ?? "postgres://frontrunner:frontrunner@localhost:5432/frontrunner";
  const { prisma, close } = createDb(url, { max: 1 });
  const rand = rng(42);
  try {
    await ensureSignalSources(prisma);
    for (const metro of METROS) {
      const rows = Array.from({ length: 250 }, (_, i) => {
        const yearBuilt = 1965 + Math.floor(rand() * 58);
        const sold = rand() < 0.15;
        return {
          fips: metro.fips,
          apn: `SEED-${metro.name.toUpperCase()}-${String(i).padStart(4, "0")}`,
          addressLine: `${100 + Math.floor(rand() * 9800)} Example St`,
          city: metro.name,
          state: metro.state,
          zip: metro.zip[i % metro.zip.length]!,
          lng: metro.lng + (rand() - 0.5) * 0.25,
          lat: metro.lat + (rand() - 0.5) * 0.2,
          yearBuilt,
          lotSizeSqft: 5000 + Math.floor(rand() * 40000),
          livingAreaSqft: 1100 + Math.floor(rand() * 3200),
          ownerName: `Sample Owner ${i}`,
          ownerOccupied: rand() < 0.7,
          lastSaleDate: sold ? new Date(Date.now() - Math.floor(rand() * 90) * 86_400_000) : null,
          lastSalePrice: sold ? 200_000 + Math.floor(rand() * 500_000) : null,
          roofYear: Math.max(yearBuilt, 1995 + Math.floor(rand() * 30)),
          lastHvacPermitYear: rand() < 0.5 ? yearBuilt + Math.floor(rand() * 20) : null,
          features: {
            solarSunHoursPerYear: Math.round((metro.state === "AZ" ? 1500 : 1150) + rand() * 350),
            roofAzimuthDeg: Math.round(rand() * 360),
            electricRateCentsKwh: metro.state === "AZ" ? 15.2 : 12.4,
            hasSolar: rand() < 0.1,
            hasPool: rand() < (metro.state === "AZ" ? 0.35 : 0.08),
            treeCanopyPct: Math.round(rand() * (metro.state === "AZ" ? 15 : 45)),
          },
          source: "seed",
        };
      });
      // `location` is PostGIS, which the Prisma client cannot write, so insert with raw SQL.
      const values = rows.map(
        (r) => Prisma.sql`(${r.fips}, ${r.apn}, ${r.addressLine}, ${r.city}, ${r.state}, ${r.zip},
          ST_SetSRID(ST_MakePoint(${r.lng}, ${r.lat}), 4326), ${r.yearBuilt}, ${r.lotSizeSqft},
          ${r.livingAreaSqft}, ${r.ownerName}, ${r.ownerOccupied}, ${r.lastSaleDate}::date,
          ${r.lastSalePrice}, ${r.roofYear}, ${r.lastHvacPermitYear}, ${JSON.stringify(r.features)}::jsonb,
          ${r.source})`,
      );
      await prisma.$executeRaw`
        INSERT INTO parcels (fips, apn, address_line, city, state, zip, location, year_built,
          lot_size_sqft, living_area_sqft, owner_name, owner_occupied, last_sale_date,
          last_sale_price, roof_year, last_hvac_permit_year, features, source)
        VALUES ${Prisma.join(values)}
        ON CONFLICT (fips, apn) DO NOTHING`;
    }
    console.log("Seeded synthetic parcels");
  } finally {
    await close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
