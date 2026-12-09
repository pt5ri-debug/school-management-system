# Dashboard and Workspace Known Limitations

## Scope limits

- The dashboard is an aggregation layer over existing modules. It does not add new business
  processes or authoritative calculations.
- The owner portal is read-only and organization/branch scoped. It does not replace financial
  statements or statutory reporting.
- There is no configurable widget builder, drag-and-drop layout, or per-role default layout managed
  by an administrator. Users can select and order the workspaces they already have permission to
  access.
- There is no materialized analytics database. Large deployments may need query optimization or a
  separate reporting store, which requires a new architecture decision.

## Finance and payroll

- Payroll amounts are not shown to ordinary users or on the owner portal unless the source
  reporting definition and permission explicitly allow it.
- The portal does not calculate profit, tax, equity, payroll cost, or per-branch financial
  allocation.
- Invoice totals are billed amounts; collected cash is reported separately.
- No bank integration, payment gateway, or external accounting export is added.

## Notifications and real-time behavior

- Dashboard data is generated on request. There is no websocket, push, or background refresh.
- Notification counts reflect the existing in-app notification store. Email, SMS, and external
  messaging are not added.
- There is no cross-device synchronization or cloud cache.

## Accessibility and localization

- Arabic and English labels are provided for dashboard navigation, workspace cards, owner portal,
  search, account, and system views.
- A full WCAG audit, screen-reader certification, and browser matrix test have not been performed.
- Dynamic UUID breadcrumb segments are abbreviated, not resolved to entity names.

## Deployment

- The feature is tested on the development Linux container with SQLite. Windows 11 and physical LAN
  validation remain **NOT TESTED** for this task unless separately recorded.
- The application remains a single-writer SQLite deployment. Horizontal write scaling is not
  supported.

## Deferred

- Admin-managed dashboard layouts and role templates.
- Saved report subscriptions from the dashboard.
- Drill-down charts and historical trend snapshots.
- Owner-specific capital, budget, and multi-year comparison modules.
- Employee self-service expansion beyond existing HR/payroll self-service routes.
