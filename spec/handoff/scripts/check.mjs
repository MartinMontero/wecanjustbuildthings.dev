// Checks the contract against its own fixtures. No dependencies. Run: node scripts/check.mjs
// 1. The schema parses and its checksum matches schema/SHA256SUMS.
// 2. Every fixture in fixtures/index.json is accepted or rejected as the index says,
//    by the schema plus the consumer limits that sit outside it (size, depth, reserved keys).
// 3. Every link in fixtures/links.json opens to the plan it names, or is refused for the reason it gives (D11).
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { inflateRawSync } from "node:zlib";
import { isDeepStrictEqual } from "node:util";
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
// A plan in a link. Returns its text, or the reason it is refused.
function openLink(data) {
  if (data.length > 16000) return { reason: "too_big" };
  if (!data.startsWith("1.")) return { reason: /^\d+\./.test(data) ? "version" : "unreadable" };
  const packed = data.slice(2);
  if (!/^[A-Za-z0-9_-]+$/.test(packed) || packed.length % 4 === 1) return { reason: "unreadable" };
  const bytes = Buffer.from(packed, "base64url");
  const inflate = b => inflateRawSync(b, { maxOutputLength: 262144 });
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(inflate(bytes));
    // It must stop opening without its last byte. If it still opens, something follows the end.
    try { inflate(bytes.subarray(0, -1)); } catch { return { text }; }
    return { reason: "unreadable" };
  } catch (e) { return { reason: e.code === "ERR_BUFFER_TOO_LARGE" ? "too_big" : "unreadable" }; }
}
const { links } = JSON.parse(readFileSync(join(root, "fixtures/links.json"), "utf8"));
let opened = 0;
for (const l of links) {
  const got = openLink(l.data);
  let plan;
  try { plan = JSON.parse(got.text); } catch { /* not a plan: reported below */ }
  const right = l.ok ? plan !== undefined && isDeepStrictEqual(plan, JSON.parse(readFileSync(join(root, "fixtures", l.same_as), "utf8"))) : got.reason === l.reason;
  if (l.ok && plan && (plan.source_brief_markdown !== undefined || plan.pieces.some(p => p.notes !== undefined))) problems.push(`fixtures/links.json, ${l.name}: holds notes or the written plan, which may travel only in a file`);
  if (right) opened++;
  else problems.push(`fixtures/links.json, ${l.name}: expected ${l.ok ? "the plan in " + l.same_as : l.reason}, got ${got.reason ?? "a different plan"}`);
}
if (problems.length) { console.error(problems.join("\n")); process.exit(1); }
console.log(`OK: schema checksum matches; ${passed} of ${fixtures.length} fixtures behave as index.json says; ${opened} of ${links.length} links behave as links.json says.`);
