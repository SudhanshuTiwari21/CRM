import { spawnSync } from "node:child_process";

function run(command, args) {
  const result = spawnSync(command, args, { stdio: "inherit", env: process.env });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

// Production deploys apply pending Prisma migrations before the Next.js build.
// Preview and local builds skip this so they cannot change the production schema.
if (process.env.VERCEL_ENV === "production") {
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL is required to run production migrations.");
    process.exit(1);
  }
  console.log("Applying production database migrations...");
  run("npx", ["prisma", "migrate", "deploy"]);
}

run("npx", ["next", "build"]);
