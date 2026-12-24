// Checks the contract against its own fixtures. No dependencies. Run: node scripts/check.mjs
// 1. The schema parses and its checksum matches schema/SHA256SUMS.
// 2. Every fixture in fixtures/index.json is accepted or rejected as the index says,
//    by the schema plus the consumer limits that sit outside it (size, depth, reserved keys).
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { validate, consumerLimits } from "./validator.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const schemaFile = "schema/aiw.handoff-1.0.schema.json";
const schemaText = readFileSync(join(root, schemaFile), "utf8");
const schema = JSON.parse(schemaText);
const problems = [];

const sums = readFileSync(join(root, "schema/SHA256SUMS"), "utf8").trim().split("\n").map(l => l.split(/\s+/));
const want = sums.find(([, f]) => f === schemaFile.replace("schema/", ""))?.[0];
const got = createHash("sha256").update(schemaText).digest("hex");
if (want !== got) problems.push(`${schemaFile}: checksum ${got} does not match SHA256SUMS (${want || "missing"})`);

const { fixtures } = JSON.parse(readFileSync(join(root, "fixtures/index.json"), "utf8"));
let passed = 0;
for (const f of fixtures) {
  const text = readFileSync(join(root, "fixtures", f.file), "utf8");
  const errs = consumerLimits(text);
  if (!errs.length) {
    try { validate(schema, JSON.parse(text), "$", errs); } catch (e) { problems.push(e.message); break; }
  }
  const ok = errs.length === 0;
  if (process.env.VERBOSE) console.log(`${f.file}: ${ok ? "valid" : errs.join("; ")}`);
  if (ok !== f.valid) problems.push(`fixtures/${f.file}: expected ${f.valid ? "valid" : "invalid"}, got ${ok ? "valid" : "invalid: " + errs.join("; ")}`);
  else passed++;
}
if (problems.length) { console.error(problems.join("\n")); process.exit(1); }
console.log(`OK: schema checksum matches; ${passed} of ${fixtures.length} fixtures behave as index.json says.`);
