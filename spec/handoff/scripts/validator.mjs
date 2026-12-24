// A small JSON Schema checker for this contract, with no dependencies, plus the consumer rules that sit
// outside the schema (decision D7: size, depth, reserved keys, unique piece ids). It implements only the keywords the contract uses and throws on any
// other, so a schema change cannot silently go unchecked. Products copy this file next to the schema.
export const LIMITS = { maxBytes: 262144, maxDepth: 8, reservedKeys: ["__proto__", "constructor", "prototype"] };
export function consumerLimits(text) {
  const out = [];
  if (new TextEncoder().encode(text).length > LIMITS.maxBytes) out.push(`file is larger than ${LIMITS.maxBytes} bytes`);
  let value;
  try { value = JSON.parse(text); } catch (e) { return [...out, "not valid JSON"]; }
  const walk = (v, depth, path) => {
    if (v === null || typeof v !== "object") return;
    if (depth > LIMITS.maxDepth) { out.push(`${path} nests deeper than ${LIMITS.maxDepth} levels`); return; }
    for (const k of Object.keys(v)) {
      if (LIMITS.reservedKeys.includes(k)) out.push(`${path}.${k}: reserved key`);
      walk(v[k], depth + 1, `${path}.${k}`);
    }
  };
  walk(value, 1, "$");
  // Pieces are acknowledged and reconciled by source_id, so it must be unique within a brief.
  if (value && Array.isArray(value.pieces)) {
    const ids = value.pieces.map(p => (p && typeof p === "object" ? p.source_id : undefined)).filter(id => id !== undefined);
    const dup = [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
    if (dup.length) out.push(`$.pieces: source_id ${dup.map(d => JSON.stringify(d)).join(", ")} is used by more than one piece`);
  }
  return out;
}

const KNOWN = new Set(["$schema", "$id", "title", "description", "type", "required", "properties", "items", "enum", "const", "pattern", "minLength", "maxLength", "maxItems", "minimum", "$ref", "$defs"]);
const typeOf = v => (v === null ? "null" : Array.isArray(v) ? "array" : Number.isInteger(v) ? "integer" : typeof v);
const resolve = (root, ref) => {
  if (!ref.startsWith("#/")) throw new Error(`unsupported $ref ${ref}`);
  return ref.slice(2).split("/").reduce((o, k) => o[k], root);
};
// validate(schema, value) returns a list of problems; an empty list means the value matches.
export function validate(s, v, path = "$", out = [], root = s) {
  for (const k of Object.keys(s)) if (!KNOWN.has(k)) throw new Error(`schema keyword "${k}" at ${path} is not supported by this checker`);
  if (s.$ref) return validate(resolve(root, s.$ref), v, path, out, root);
  if (s.type) {
    const types = [].concat(s.type), t = typeOf(v);
    if (!types.includes(t) && !(t === "integer" && types.includes("number"))) { out.push(`${path}: expected ${types.join(" or ")}, got ${t}`); return out; }
  }
  if ("const" in s && v !== s.const) out.push(`${path}: must be ${JSON.stringify(s.const)}`);
  if (s.enum && !s.enum.includes(v)) out.push(`${path}: must be one of ${s.enum.join(", ")}`);
  if (typeof v === "string") {
    if (s.minLength != null && [...v].length < s.minLength) out.push(`${path}: shorter than ${s.minLength}`);
    if (s.maxLength != null && [...v].length > s.maxLength) out.push(`${path}: longer than ${s.maxLength}`);
    if (s.pattern && !new RegExp(s.pattern, "u").test(v)) out.push(`${path}: does not match ${s.pattern}`);
  }
  if (typeof v === "number" && s.minimum != null && v < s.minimum) out.push(`${path}: below ${s.minimum}`);
  if (Array.isArray(v)) {
    if (s.maxItems != null && v.length > s.maxItems) out.push(`${path}: more than ${s.maxItems} items`);
    if (s.items) v.forEach((x, i) => validate(s.items, x, `${path}[${i}]`, out, root));
  }
  if (typeOf(v) === "object") {
    for (const r of s.required || []) if (!(r in v)) out.push(`${path}.${r}: required`);
    for (const [k, sub] of Object.entries(s.properties || {})) if (k in v) validate(sub, v[k], `${path}.${k}`, out, root);
  }
  return out;
}
