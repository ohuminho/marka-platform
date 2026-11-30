# MARKA Mobility — competitive pricing sources and operating policy

## Decision

MARKA uses the established ride-hailing fare structure (base fare + distance + duration + applicable waiting/pickup fees), but does not copy another operator's tariff table or depend on undocumented competitor APIs.

The product objective is a consistently affordable, predictable passenger price, including peak periods, while preserving the agreed driver earnings split:
- Taxi: 88% driver / 12% MARKA.
- Motorcycle taxi: 90% driver / 10% MARKA.

The target passenger advantage is MARKA-funded and fixed:
- Taxi: 1,000 AOA below the approved comparable reference when the promotion is eligible and funded.
- Motorcycle taxi: 500 AOA below the approved comparable reference when the promotion is eligible and funded.

These are commercial targets, not a guarantee that MARKA is always cheaper than every competitor. No competitor comparison may be published or used to calculate an automatic discount unless the source, use, freshness and legal permission are documented.

## Source assessment (reviewed 2026-11-30)

### Yango Angola public tariff page

- Public source: https://yango.com/luanda/tariff/
- The page currently indexed during this review showed Luanda Economy rates with minimum price, included distance/time, per-kilometre and per-minute charges, waiting rules and a Rush Hour multiplier caveat.
- The same page states that its rates were valid until 2026-09-15. That validity date has passed; those values MUST NOT be loaded as current production benchmark values.
- The page is useful as a reference for fare structure, not as a live price feed.
- Yango's published ride-request API documentation says trip and region information can be requested using a client ID and API key obtained from Yango integration support (integration-support@yango.com). The trip response can include price, distance, duration and pickup waiting time.
- Yango's API/widget Terms of Use impose material restrictions: absent Yango's prior written consent, the service/widget/code may not be used to compare Yango materials with competitor data; the same terms also restrict embedding it in an internet service/software with similar mobility-ordering functionality. MARKA is a mobility ordering platform. Therefore, MARKA MUST NOT integrate Yango's price API/widget for competitive benchmarking or embed its widget unless Yango provides explicit written permission covering MARKA's intended use.
- Contact: integration-support@yango.com. Request written confirmation of (1) availability in Angola, (2) permitted use of route quote and tariff API, (3) whether competitive comparison in MARKA is permitted, (4) data retention/display requirements, (5) rate limits and commercial terms. Do not put API keys in query strings or client-side code; use server-side secret storage and the documented authorization header if approved.

### Uber

- Official price estimator: https://www.uber.com/global/en/price-estimate/
- Uber's official developer price-estimate endpoint requires approval.
- The official developer documentation expressly says using the Uber API to offer price comparisons with competitive third-party services violates the Uber API Terms of Use. It is therefore not an eligible automated source for MARKA competitor price comparison.
- MARKA must not scrape Uber app/web price endpoints, reverse engineer private APIs, or use an Uber developer credential for competitor comparisons.
- Any future commercial data arrangement requires written authorization that explicitly permits MARKA's intended use.

### Other local operators and aggregators

- Public local services and comparison sites can be studied as market context, but their claims of live synchronization are not evidence of MARKA's permission to consume, copy or redistribute their data.
- No third-party aggregator is a production dependency until MARKA has a written data licence/partnership and verified source provenance, route comparability, update cadence, service availability, and permitted use.
- Manual market observations may be considered for internal research only after checking each operator's app terms and applicable law. No automated scraping, account circumvention, or public competitor-price claims are permitted under this policy.

## Approved benchmark data contract

If MARKA later receives lawful permission or completes a legally reviewed manual research process, each observation must include:
- operator and product/service class;
- origin/destination coordinates or a stable route fingerprint;
- quote amount and currency;
- quote timestamp in UTC and local timezone;
- route distance and estimated duration;
- pickup ETA/availability, where supplied;
- peak/surge state and any disclosed fee;
- source method, source URL/reference and evidence location;
- permission/contract reference and permitted-use scope;
- expiry time and collector/system identity.

Reject an observation if currency is not AOA, route/class is not comparable, timestamp is stale, price is not a passenger-facing quote, source permission is missing, or the quote includes undisclosed or non-comparable fees. Do not infer a competitor's motorcycle-taxi fare from its car or courier product.

Benchmark snapshots must be versioned and auditable. They are not live unless the source explicitly guarantees live updates and the integration is monitored. Never tell passengers that MARKA is cheaper than Yango/Uber/Bolt based on stale, inferred, or non-like-for-like data.

## MARKA price policy

1. Calculate the normal fare server-side from configured base, distance and duration rates, plus only disclosed and configured fees.
2. Do not automatically raise passenger prices solely because demand is high. Peak periods are eligible for the MARKA-funded fixed promotion, not an automatic surge increase.
3. Apply the 1,000 AOA taxi / 500 AOA motorcycle-taxi discount only when:
   - the server identifies the trip as long-distance OR it falls within an approved Africa/Luanda peak window;
   - the passenger fare remains at or above the configured minimum payable fare;
   - an atomic, centrally accounted promotion-budget reservation succeeds;
   - the quote is bound to the authenticated passenger, service class, route, tariff/policy versions and expiry.
4. Preserve driver earnings. The discount is a MARKA commercial expense; do not deduct it from the driver's agreed percentage or settlement.
5. If the promotion budget is exhausted, the quote is not eligible for the advertised saving. Do not create an unfunded discount, negative platform margin or partial discount.
6. If a future approved market benchmark is available, the target price may be checked against it, but only within the funded budget and driver/minimum-fare protections. The market benchmark must never override these safeguards.
7. Keep quote generation, budget reservation, quote expiry, ride creation and settlement idempotent and auditable. Repeated map refreshes must not consume promotional budget.

## Activation gates

The existing pure promotion policy and Africa/Luanda peak-window evaluator are domain components; they are not proof of live promotion activation.

Do not activate peak discounts until all of the following exist and pass tests:
- persisted, centrally funded promotion budget with atomic reservation, expiry/release and reconciliation;
- immutable quote records with unique ID, passenger/service binding, route measurements, tariff/policy versions, complete price breakdown and expiry;
- ride creation bound to that quote (reject altered, expired, reused, cross-user or wrong-service quote IDs);
- a financial ledger entry for the MARKA-funded discount separate from driver earnings and commission;
- production migration verification and concurrency/idempotency tests;
- approved server-side peak windows and long-distance threshold based on measured Luanda trip data;
- a monitoring/kill switch and a hard daily/monthly subsidy cap.

Until these gates are implemented, the production route quote remains the configured MARKA tariff estimate; the promotion evaluator must not be represented as an active discount.

## Operating cadence

- Review tariff structure and unit economics monthly, and after material fuel/operating-cost changes.
- Review a legally approved benchmark sample at least weekly; expire observations automatically.
- Monitor contribution margin per ride, driver net earnings, quote-to-book conversion, driver acceptance, cancellation, repeat usage and subsidy spend.
- Prefer a stable lower base fare and MARKA-funded peak incentives over surge pricing that surprises passengers.
- Reassess the 1,000/500 AOA targets if driver supply, fuel costs or contribution margin deteriorate. Never silently reduce driver earnings to preserve a marketing claim.

## Official references

- Yango Luanda tariff page: https://yango.com/luanda/tariff/
- Yango partner API documentation: https://yango.com/en_int/partner-program/documentation/
- Yango API/widget Terms of Use: https://yango.com/en_int/partner-program/termsofuse/
- Uber price estimator: https://www.uber.com/global/en/price-estimate/
- Uber developer price estimates: https://developer.uber.com/docs/riders/references/api/v1.2/estimates-price-get
