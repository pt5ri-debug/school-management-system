# Preventive Maintenance and Inspections

## Preventive plans

Plans define a facility or fixed asset, category, task, frequency, interval, next due date, team, estimated minutes, required materials, and whether approval is required. Frequencies include daily, weekly, monthly, quarterly, semiannual, annual, and custom intervals.

Due generation creates work orders through the same work-order service used by requests. It does not bypass approval, assignment, safety checks, or history. `preventive-plans/generate` is idempotent per due date and plan.

## Inspections

Checklist templates contain ordered items with bilingual text, expected condition, safety flag, and optional photo requirement. Inspections are created against a facility, component, fixed asset, or work order.

Completion records each item result (`PASS`, `FAIL`, `NOT_APPLICABLE`), actual condition, notes, and overall result. A failed safety item blocks work-order verification unless an authorized exception reason is recorded.

Inspection items are a snapshot: editing a template later does not change an existing inspection.
