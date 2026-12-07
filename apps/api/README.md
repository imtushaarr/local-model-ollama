# @exorai/api

NestJS API for Exorai. All routes are under `/api`. See the root README for setup
and for the routes of each feature.

One folder per feature in `src/`. `GET /api/health` also checks the database
connection.

Data access is moving to Prisma: `customers/` uses it, the other features use
TypeORM, which also owns the migrations. See "Prisma" in the root README.
