import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

import { AuthConfig } from "@/core/authentication/auth.config";
import { reserveApiRequest } from "@/core/security/api-rate-limit";
import { SessionService } from "@/core/auth/sessions/session.service";
import { prisma } from "@/database/client/prisma";
import { isPointInsideAngola } from "@/core/geo/is-point-inside-angola";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function normalizeSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export async function GET(request: NextRequest) {
  const token = (await cookies()).get(AuthConfig.cookies.name)?.value;
  if (!token) {
    return NextResponse.json({ places: [], error: "AUTHENTICATION_REQUIRED" }, { status: 401 });
  }

  const session = await new SessionService().validate(token);
  if (!session) {
    return NextResponse.json({ places: [], error: "SESSION_EXPIRED" }, { status: 401 });
  }


  const rawQuery = request.nextUrl.searchParams.get("q") ?? "";
  const query = normalizeSearch(rawQuery);
  const rawCountryCode = request.nextUrl.searchParams.get("country")?.trim().toUpperCase() ?? "";
  if (rawCountryCode && !/^[A-Z]{2}$/.test(rawCountryCode)) {
    return NextResponse.json({ places: [], error: "INVALID_COUNTRY_CODE" }, { status: 400 });
  }
  const countryCode = rawCountryCode || null;
  if (query.length < 2 || query.length > 100) {
    return NextResponse.json({ places: [] }, { status: 200 });
  }

  const privileged = session.isFounder || ["ADMIN", "SUPER_ADMIN", "SYSTEM_ADMIN"].includes(session.role);
  const quota = await reserveApiRequest({
    scope: "MOBILITY_LANDMARK_SEARCH",
    actorUserId: session.userId,
    bypass: privileged,
    windows: [
      { limit: 30, windowMs: 60_000 },
      { limit: 300, windowMs: 24 * 60 * 60 * 1_000 },
    ],
  });
  if (!quota.allowed) {
    return NextResponse.json({ places: [] }, {
      status: 429,
      headers: { "Retry-After": String(quota.retryAfterSeconds) },
    });
  }

  let catalogPlaces: Array<{
    id: string;
    label: string;
    lat: number;
    lon: number;
    category: string;
    source: string;
  }> = [];

  try {
    const pattern = `%${query}%`;
    const prefixPattern = `${query}%`;
    const places = await prisma.$queryRaw<Array<{
      id: string;
      name: string;
      province: string | null;
      municipality: string | null;
      category: string;
      latitude: number;
      longitude: number;
    }>>`
      SELECT "id", "name", "province", "municipality", "category", "latitude", "longitude"
      FROM "MobilityLandmark"
      WHERE (${countryCode}::char(2) IS NULL OR "countryCode" = ${countryCode})
        AND "isActive" = true
        AND (
          "normalizedName" ILIKE ${pattern}
          OR EXISTS (
            SELECT 1
            FROM unnest("aliases") AS alias(value)
            WHERE value ILIKE ${pattern}
          )
          OR translate(lower(COALESCE("municipality", '')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc') ILIKE ${pattern}
          OR translate(lower(COALESCE("province", '')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc') ILIKE ${pattern}
        )
      ORDER BY
        CASE
          WHEN "normalizedName" = ${query} THEN 0
          WHEN "normalizedName" LIKE ${prefixPattern} THEN 1
          WHEN translate(lower(COALESCE("municipality", '')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc') = ${query} THEN 2
          WHEN translate(lower(COALESCE("municipality", '')), 'áàâãäéèêëíìîïóòôöúùûüç', 'aaaaaeeeeiiiiooooouuuuc') LIKE ${prefixPattern} THEN 3
          WHEN translate(lower(COALESCE("province", '')), 'áàâãäéèêëíìîïóòôöúùûüç', 'aaaaaeeeeiiiiooooouuuuc') = ${query} THEN 4
          WHEN translate(lower(COALESCE("province", '')), 'áàâãäéèêëíìîïóòôöúùûüç', 'aaaaaeeeeiiiiooooouuuuc') LIKE ${prefixPattern} THEN 5
          WHEN EXISTS (
            SELECT 1 FROM unnest("aliases") AS alias(value)
            WHERE value = ${query}
          ) THEN 6
          WHEN "normalizedName" ILIKE ${pattern} THEN 7
          WHEN EXISTS (
            SELECT 1 FROM unnest("aliases") AS alias(value)
            WHERE value ILIKE ${pattern}
          ) THEN 8
          WHEN translate(lower(COALESCE("municipality", '')), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc') ILIKE ${pattern} THEN 9
          ELSE 10
        END,
        "verifiedAt" DESC NULLS LAST,
        CASE WHEN "province" IS NULL THEN 1 ELSE 0 END,
        CASE WHEN "municipality" IS NULL THEN 1 ELSE 0 END,
        "name" ASC
      LIMIT 8
    `;

    catalogPlaces = places.map((place) => ({
      id: place.id,
      label: [place.name, place.municipality, place.province].filter(Boolean).join(", "),
      lat: place.latitude,
      lon: place.longitude,
      category: place.category,
      source: "MARKA_CATALOG",
    }));
  } catch {
    // The public geocoder remains available if the optional landmark catalogue is not migrated.
  }

  let geocodedPlaces: Array<{
    label: string;
    lat: number;
    lon: number;
    category: string;
    source: string;
  }> = [];
  let geocoderUnavailable = false;

  if (countryCode === "AO" && catalogPlaces.length < 8) {
    try {
      const url = new URL("https://photon.komoot.io/api/");
      // Search the user's exact text first. Appending "Angola" to every query
      // can suppress local POIs and neighbourhood names in the geocoder index.
      url.searchParams.set("q", rawQuery);
      url.searchParams.set("limit", "12");
      url.searchParams.set("lang", "pt");
      // Bias results toward Luanda without restricting the national search area.
      url.searchParams.set("lat", "-8.83");
      url.searchParams.set("lon", "13.23");
      const response = await fetch(url, {
        headers: { Accept: "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) {
        geocoderUnavailable = true;
      } else {
        const data = await response.json() as {
          features?: Array<{
            geometry?: { coordinates?: [number, number] };
            properties?: Record<string, unknown>;
          }>;
        };
        geocodedPlaces = (data.features ?? []).flatMap((feature) => {
          const coordinates = feature.geometry?.coordinates;
          const properties = feature.properties ?? {};
          if (!coordinates || !Number.isFinite(coordinates[0]) || !Number.isFinite(coordinates[1])) return [];
          const [lon, lat] = coordinates;
          // Enforce the national outline, including the Cabinda exclave.
          // Photon features without country metadata are accepted only when their
          // coordinates are actually inside the Angola polygon.
          if (!isPointInsideAngola(lon, lat)) return [];
          const country = typeof properties.country === "string" ? properties.country : "";
          if (country && !/angola/i.test(country)) return [];
          const label = [
            properties.name,
            properties.street,
            properties.district,
            properties.city,
            properties.county,
            properties.state,
            country || "Angola",
          ]
            .filter((part): part is string => typeof part === "string" && part.trim().length > 0)
            .filter((part, index, all) => all.indexOf(part) === index)
            .join(", ");
          return label ? [{ label, lat, lon, category: "GEOCODED_PLACE", source: "PHOTON" }] : [];
        });
      }
    } catch {
      geocoderUnavailable = true;
    }
  }

  const seen = new Set(catalogPlaces.map((place) => place.label.toLocaleLowerCase("pt-PT")));
  const mergedPlaces = [
    ...catalogPlaces,
    ...geocodedPlaces.filter((place) => !seen.has(place.label.toLocaleLowerCase("pt-PT"))),
  ].slice(0, 8);

  if (mergedPlaces.length === 0 && geocoderUnavailable) {
    return NextResponse.json({
      places: [],
      error: "PLACE_SEARCH_UNAVAILABLE",
      message: "O serviço externo de pesquisa de lugares não respondeu. Tente novamente ou marque o ponto no mapa.",
      catalogUnavailable: catalogPlaces.length === 0,
    }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }

  return NextResponse.json({
    places: mergedPlaces,
    catalogUnavailable: catalogPlaces.length === 0,
    geocoderUnavailable,
  }, {
    headers: {
      "Cache-Control": "private, max-age=30, stale-while-revalidate=120",
    },
  });
}
