# Multi-Currency Data Integrity

## 1. Scope

Task 006 implements currency and exchange-rate **configuration** only. It does not implement
invoices, payments, accounting, tax, or fee workflows. Future finance modules must follow the rules
below and add the missing transaction tables in an approved phase.

## 2. ISO 4217 and precision

- `Currency.code` is a three-letter uppercase ISO 4217 alphabetic code.
- `Currency.minorUnits` records the currency's ISO minor-unit precision, constrained 0–4.
- `Organization.baseCurrencyCode` selects the organization's base currency and references
  `Currency` with RESTRICT.
- `Organization.currencyPrecision` is the organization-level default precision, 0–4.
- `Organization.roundingMode` is one of `half_up`, `half_even`, `down`, `up`.
- `OrganizationCurrency` enables a currency for an organization and can override precision.
- Currency reference data is not a floating-point amount.

The application must not invent a currency's legal precision. The configured minor units and
organization policy are the source of truth.

## 3. Exchange-rate configuration

`ExchangeRate` stores a historical rate:

```text
1 base_currency = rate quote_currency
```

Fields:

- `organization_id` — tenant scope;
- `base_currency_code`;
- `quote_currency_code`;
- `rate` — exact positive decimal text;
- `effective_from` / `effective_to` — validity interval;
- `source` — optional reference;
- `created_at` — UTC timestamp.

Rules:

- base and quote must differ;
- rate is positive and stored as text, never JavaScript floating point;
- effective-to must be later than effective-from;
- duplicate `(organization, base, quote, effective_from)` is rejected;
- deleting an organization cascades its rates; deleting a referenced currency is restricted.

The database does not automatically pick a rate. Future finance code must select an effective rate
using an explicit policy, for example the latest `effective_from` not after the transaction time.

## 4. Transaction-level snapshots

Every future foreign-currency transaction row must store an immutable snapshot, not only a foreign
key to the rate table:

```text
currency_code
base_currency_code
exchange_rate            exact decimal text
rate_effective_at
rate_source
currency_precision
rounding_mode
amount_minor_units       integer, or exact decimal text
base_amount_minor_units  integer, or exact decimal text
```

The exact storage representation (integer minor units vs. exact decimal string) is still an open
Phase 5 decision. It must be approved and tested before finance tables are created. It must never be
`REAL`, `FLOAT`, or JavaScript `number` for money.

Historical transactions must reproduce their original values even after a newer rate is added. Do
not recompute old invoices or payments from the current rate.

## 5. Rounding

- Rounding happens once, using the approved currency precision and rounding mode.
- Do not round intermediate values repeatedly.
- Store the policy used on the transaction.
- Currency-specific precision overrides must be applied explicitly.
- Tests must cover half-up/half-even/down/up, negative values, zero, and precision overflow.

Phase 0 stores configuration only, so no financial rounding calculation is claimed as implemented.

## 6. Exchange-rate effective dates

- Store timestamps as UTC instants.
- A transaction uses the rate effective at its accounting date, not the wall-clock time of entry,
  unless the approved accounting policy says otherwise.
- Overlapping intervals are not yet prevented by the database; the finance module must define and
  test the selection rule.
- Adding a new rate never mutates an old transaction.

## 7. Current tests

Passing:

- exact text round trip (`3.7500` stays `3.7500`);
- base and quote must differ;
- zero, exponent, multiple decimal points, and negative rates rejected;
- duplicate effective timestamp rejected;
- effective-to before effective-from rejected;
- currency foreign keys enforced.

Deferred:

- invoice/payment amount precision;
- payment idempotency;
- allocation balance;
- historical revaluation;
- multi-currency reporting;
- tax/accounting policy.

No finance table exists in Task 006. The synthetic load harness contains representative invoice and
payment tables, but they are not production schema and are not used by the application.
