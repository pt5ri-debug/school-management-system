# Contractors, Contracts, and Warranties

Supplier and contractor records are owned by procurement. This module reads suppliers in the same organization and branch and never creates a duplicate supplier master.

## Contractor services

A contractor service links a work order to a supplier, service type, service date, quotation, actual cost, currency, warranty-until date, evidence attachment, and review status. Review approval is separate from work-order completion.

## Contracts

Maintenance contracts store a generated contract number, supplier, title, type, start and end dates, response hours, service frequency, attachment, notes, and coverage rows. Coverage may target a facility, component, or fixed asset. Every coverage target is checked against the same organization and branch before the contract is written.

Status values include `DRAFT`, `ACTIVE`, `EXPIRED`, `RENEWED`, and `TERMINATED`. Renewal creates a new contract and links the previous contract instead of overwriting history.

## Warranties

Component warranty dates and contract end dates power the warranty-expiry report. Internal notifications are generated for upcoming expiry. No legal interpretation of warranty terms is provided.
