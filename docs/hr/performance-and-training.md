# Performance and Training

## Performance evaluation

Configuration includes evaluation periods, templates, criteria, maximum scores, and weights.
Templates may target teaching staff, but teacher-specific criteria are optional configuration and
are not forced on every employee.

An evaluation stores employee, period, template, reviewer, self-assessment, reviewer comments,
status, final score, and approval metadata. Scores are stored per criterion. The weighted overall
score is calculated from criterion weights and maximum scores.

Statuses are `DRAFT`, `SELF_ASSESSMENT`, `SUBMITTED`, `UNDER_REVIEW`, `APPROVED`, and `REJECTED`.
Approved evaluations cannot be edited through the normal score workflow. Final scores and
confidential reviewer comments require `hr.evaluation.confidential.view`.

## Training

Training courses store title, provider, category, dates, duration, delivery method, location,
status, certificate reference, and attachments. Attendees store employee, completion status, score,
certificate reference, feedback, and completion date. Development plans store employee, title,
target date, status, and description.

No internet-based training service is required.

## Permissions

`hr.evaluation.view`, `hr.evaluation.manage`, `hr.evaluation.confidential.view`,
`hr.training.view`, and `hr.training.manage`.
