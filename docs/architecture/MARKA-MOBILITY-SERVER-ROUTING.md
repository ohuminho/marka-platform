# MARKA Mobility — server-side routing and fare policy

## Product decision

MARKA owns its fare model, configuration, customer promises and financial controls. The passenger receives a transparent estimate before requesting a trip. The server remains the sole authority for route measurements and fare calculation.

The pricing model is:

`passenger fare = base fare + distance charge + duration charge + configured fees`

All money is calculated in integer minor units. For AOA, 100 minor units equal 1 Kz. The client must never submit an authoritative fare, distance, duration, discount or peak-period flag.

## Routing implementation

The Mobility backend uses a server-only OSRM adapter at
`src/services/mobility/pricing/mobility-routing.service.ts`.

- Accepts validated WGS84 origin/destination coordinates.
- Requests driving distance, duration and GeoJSON geometry.
- Enforces bounded timeouts and rejects malformed or implausible measurements.
- Does not trust distance or duration supplied by the browser.
- Uses the public OSRM demo endpoint as a zero-cost pilot fallback when no server URL is configured.
- Supports an operator-managed OSRM endpoint through `MOBILITY_ROUTING_BASE_URL`.

The public demo endpoint has no production SLA and must not receive sustained high-volume commercial traffic. Before scaling, operate a dedicated open-source routing instance and configure `MOBILITY_ROUTING_BASE_URL` in Vercel.

The passenger entry point is `/app/mobility`. It uses MapLibre, OpenFreeMap tiles, OpenStreetMap attribution and Photon destination search. Public geospatial services are suitable for a zero-cost pilot only; preserve attribution and respect fair-use limits.

## Tariff configuration

The server reads MARKA-controlled production environment variables. For each service class, the required values are:

- `MARKA_MOBILITY_<SERVICE>_BASE_FARE_MINOR`
- `MARKA_MOBILITY_<SERVICE>_DISTANCE_RATE_MINOR_PER_KM`
- `MARKA_MOBILITY_<SERVICE>_DURATION_RATE_MINOR_PER_MINUTE`

Optional values:

- `MARKA_MOBILITY_<SERVICE>_BOOKING_FEE_MINOR`
- `MARKA_MOBILITY_<SERVICE>_MINIMUM_FARE_MINOR`

The service keys currently supported by the route include TAXI, EXECUTIVE, MOTO_TAXI, VAN, MINIBUS, BUS, COACH, PICKUP, LIGHT_TRUCK, MEDIUM_TRUCK, TIPPER_TRUCK and HEAVY_TRUCK.

If any required rate is missing or invalid, the API returns `TARIFF_NOT_CONFIGURED`; it must not invent a fallback fare. Production values are managed in Vercel Project Settings, not in Supabase.

## Fare calculation rules

1. Calculate the base amount once.
2. Calculate distance charge from server-measured metres, normalized against the configured per-kilometre rate.
3. Calculate duration charge from server-measured seconds, normalized against the configured per-minute rate.
4. Add only fees that are explicitly configured and disclosed to the passenger.
5. Apply the configured minimum fare as a floor.
6. Keep all monetary arithmetic in `bigint` minor units and round ratios half-up.
7. Do not introduce automatic demand-based price increases. Peak periods must not silently increase the passenger fare.
8. Any future waiting, pickup, cancellation or stop fee requires a separately specified rule, customer disclosure, server-side event measurement and tests before activation. Do not infer or silently add such fees.

### Reference calculation

MARKA's tariff architecture is independently defined as base fare + measured distance + measured duration + explicitly configured fees, subject to a disclosed minimum fare. Optional included distance/time, waiting allowances, pickup/cancellation fees and rounding increments remain MARKA product decisions and must not be enabled until their amounts, measurement events, customer disclosures and provider economics are specified and tested. No external tariff table or third-party pricing feed is part of the MARKA runtime, configuration, documentation contract or commercial promise.

MARKA must set and periodically review its own values from verified operating costs, provider economics, measured trip data, customer conversion and contribution margin.

For a 5 km / 10 minute illustration using the last tariff values recorded during the previous MARKA audit (taxi: 250 Kz base, 75 Kz/km, 30 Kz/min; moto-táxi: 150 Kz base, 100 Kz/km, 20 Kz/min), the arithmetic is:

| Service | Base | Distance | Duration | Estimated fare |
| --- | ---: | ---: | ---: | ---: |
| Taxi | 250 Kz | 375 Kz | 300 Kz | 925 Kz |
| Moto-táxi | 150 Kz | 500 Kz | 200 Kz | 850 Kz |

These are illustrative calculations from previously observed configuration, not a confirmation of current production environment values. Re-read the Vercel Production variables before changing or advertising a fare.

## MARKA-funded passenger promotions

The existing pure promotion evaluator defines the following fixed saving targets:

| Service | Maximum fixed saving |
| --- | ---: |
| Taxi | 1,000 Kz |
| Moto-táxi | 500 Kz |

Eligibility is long-distance OR a server-resolved peak period in `Africa/Luanda`; the two conditions do not stack. The complete fixed discount must fit the available MARKA budget and must not push the passenger below the configured minimum payable fare. If either safeguard fails, no discount is applied.

The promotion is a MARKA commercial expense. It must never reduce the driver's agreed earnings:
- Taxi: 88% driver / 12% MARKA.
- Moto-táxi: 90% driver / 10% MARKA.
- Carga: 90% provider / 10% MARKA.

The evaluator is currently a domain component only. It is not connected to the live quote or ride-creation flow. Do not advertise or activate these savings until the controls below are implemented.

## Required controls before promotion activation

- A persistent central promotion budget with atomic reservation, expiry/release and reconciliation.
- Immutable quote records with unique ID, authenticated passenger, service class, route measurements, tariff/policy versions, complete price breakdown and expiry.
- Ride creation that consumes the exact quote atomically and rejects expired, altered, reused, cross-user or wrong-service quote IDs.
- Idempotency across quote creation, budget reservation, ride creation and release.
- A financial ledger entry for the MARKA-funded discount, separate from driver earnings, platform commission and partner settlement.
- Verified production migration, concurrency tests, monitoring, hard daily/monthly subsidy caps and an operational kill switch.
- Peak windows and long-distance thresholds configured from measured Luanda trip data, not guesses.

## Immutable quote architecture — target behaviour

The current geometry endpoint returns a route and a fare estimate. That response is not an immutable commercial quote. Ride creation currently recalculates the route and fare, so the amount can differ from the preview.

The production-grade flow must be:

1. The client requests a quote for a selected service.
2. The server authenticates the passenger, resolves the route, loads the active tariff version and evaluates policy.
3. The server reserves promotional budget atomically only if the quote is eligible and funded.
4. The server persists a quote snapshot with a short expiry and returns its opaque ID plus the itemized fare.
5. Ride creation submits that quote ID and an idempotency key; it does not accept a client-calculated amount.
6. A single database transaction verifies ownership, service, expiry and unused state; creates the ride; consumes the quote and commits the budget reservation.
7. Expired or abandoned quotes release their reservation through a safe, idempotent expiry process.
8. Settlement uses the persisted pricing snapshot. The passenger subsidy is accounted for independently of provider earnings.

Do not create a real ride as a smoke test without explicit approval.

## Peak-period policy

The server-side evaluator in `mobility-peak-period.service.ts` resolves time in `Africa/Luanda`, supports overnight windows and uses inclusive start / exclusive end boundaries. Missing configuration means no peak promotion is eligible.

`MOBILITY_PEAK_WINDOWS` is server-owned JSON. Never accept a peak flag or local clock from the browser. No production peak windows should be invented; configure them only after analysing local trip demand.

## International readiness

Global map search does not mean the service is commercially enabled worldwide. Before activating a country, configure and verify its currency, tariffs, commissions, taxes, timezone, licensing, insurance, driver checks, payment rails, consumer-protection requirements, privacy obligations, emergency procedures and routing quality. Angola remains the initial configured market.

## Operational metrics

Review monthly and after material operating-cost changes:
- contribution margin per completed trip;
- driver net earnings and acceptance rate;
- quote-to-book conversion;
- cancellation and no-driver rates;
- repeat passenger usage;
- promotional spend, budget utilization and subsidy per completed trip;
- routing latency, failures and route-distance outliers.

Never silently reduce provider earnings to preserve a passenger promotion. Keep the fare model predictable, auditable and financially sustainable.
