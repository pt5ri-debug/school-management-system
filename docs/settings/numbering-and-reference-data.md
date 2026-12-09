# Numbering schemes and reference data

## Numbering schemes

A numbering scheme defines a stable reference format for a business entity. It stores:

- Stable scheme code.
- Bilingual name.
- Numbered entity type.
- Organization or branch scope.
- Prefix, separator, and minimum digit width.
- Optional branch-code and year components.
- Reset policy: never, yearly, or monthly.
- Active flag.

Issued references are written to `numbering_issuances` and are never rewritten when a scheme is
edited. A scheme's code, entity type, and scope are immutable after creation.

Allocation is transactional. The sequence is incremented and the issuance row is inserted in the same
transaction, with a unique constraint on organization, scheme, and period plus sequence. Concurrent
allocation therefore produces unique references; the integration test exercises 20 concurrent
allocations.

Existing module-specific numbering (admission numbers, document numbers, invoice numbers) remains
owned by each module until an approved integration changes it. The central scheme is available for
new cross-module needs and migration preparation.

## Reference data

Reference data is for administrative lookup lists that are not owned by a specialized module. Each
category has a stable code, bilingual name and description, scope, display order, active flag, and
optional values. Each value has a stable code, bilingual labels, display order, active flag, and
optional effective dates.

Rules:

- Category and value codes are immutable after creation.
- Codes are unique within their scope.
- System categories and values cannot be deactivated or overwritten by import.
- Effective dates are optional and do not delete historical values.
- Specialized lookups such as fee categories, document categories, leave types, and library
  categories must stay in their owning modules.

Both numbering and reference data changes append configuration history and audit events.
