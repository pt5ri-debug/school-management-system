# Maintenance Operations Runbook

## Daily

1. Open `/{locale}/admin/facilities`.
2. Review open, emergency, and overdue counters.
3. Triage submitted requests and assign approved work.
4. Confirm preventive occurrences due today.
5. Review pending contractor services and safety inspections.

## Weekly

1. Run preventive compliance and overdue maintenance reports.
2. Review contract expiry and warranty expiry.
3. Verify closed work orders have completion notes and costs.

## Monthly

1. Review technician workload and contractor performance.
2. Reconcile spare-part requests with procurement stock issues.
3. Export required reports for school administration.

## Safety-critical work

Do not verify safety-critical work without a passed inspection or an authorized exception reason. Do not clear an `UNSAFE` restriction without a written reason and the `facilities.restrictions.clear` permission.

## Database migration

Back up first, then apply pending migrations:

```bash
npm run backup
npm run db:setup
```

If the local database was not migrated, the facility tables are absent and the API returns database errors. Restore from the verified backup only through the documented restore procedure if a migration fails.
