# Legacy stack (archived)

This folder contains the earlier Phase 0 PostgreSQL + NestJS + Docker Compose implementation. It is
kept for reference only. It is **not** part of the active npm workspaces, CI, build, or deployment.

The active application is `apps/web`: a single Next.js application using SQLite, Prisma 7, and local
filesystem storage. See the root `README.md` and `docs/architecture/architecture.md`.

Do not copy these files back into the active tree, run their Docker Compose file, or point the
active application at PostgreSQL without an approved architecture change.
