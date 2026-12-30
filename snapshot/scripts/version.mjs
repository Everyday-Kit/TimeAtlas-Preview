import { execFileSync } from "node:child_process";
const anchor = "0981053a98cac779a3ac93ef29046f1f6f98b663";
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
if (git("rev-parse", "--is-shallow-repository") === "true")
  throw Error("Full git history required. Check out with fetch-depth 0.");
const timestamps = git(
  "log",
  "--first-parent",
  "--format=%ct",
  anchor + "..HEAD",
)
  .split("\n")
  .map(Number);
const latest = timestamps.reduce(
  (t, n) => Math.max(t, n),
  Date.UTC(2026, 11, 30) / 1000,
);
const day = new Date((latest + 8 * 3600) * 1000)
  .toISOString()
  .slice(2, 10)
  .replaceAll("-", "");
export const version = day + "-" + (87 + timestamps.length);
