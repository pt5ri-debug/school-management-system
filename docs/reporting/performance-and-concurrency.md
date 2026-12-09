# Performance and Concurrency

## Query design

- Dashboard aggregates use `groupBy`, `count`, and `aggregate` rather than loading full tables.
- Source reports call existing module services, which already apply pagination and branch scope.
- Custom reports fetch at most 5,000 source rows and paginate the result.
- Export runs are bounded to 10,000 rows; PDF renders at most 600 rows and 9 columns per page set.
- Report run history is paginated to 100 rows per request.
- Dashboard reads are independent and use `Promise.all` only for independent aggregates.

## Concurrency

The reporting layer writes its own records only. Schedule dispatch uses a conditional
`updateMany` claim on `id`, `is_active`, and the expected `next_run_at`, so concurrent dispatchers
cannot both generate the same schedule. Export rows are created before file generation and marked
`FAILED` on error.

The test suite runs:

- 20 concurrent executive dashboard reads.
- Two concurrent schedule dispatches against one due schedule, asserting exactly one run.

The repository-wide SQLite concurrency check passed 100 writes from 4 processes. This is not a full
authenticated 10/15/20-user business load test. See the final delivery report for the honest status.
