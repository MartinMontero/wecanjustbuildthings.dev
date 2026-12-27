import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// Every catalog entry is screened against the exclusion policy, but only some
// have a confirmed license; the rest are `under_review`. So no page may describe
// the whole catalog, or whatever Build Studio picks from it, as verified, vetted,
// safe or license-checked. Each entry's own receipt is where that claim belongs.

const DOCS = 'src/content/docs';
// Single catalog entries and skills state their own, individual status.
const OWN_STATUS = [/^(es\/|ar\/)?catalog\/(?!index\.mdx$)/, /^(es\/|ar\/)?skills\//];

const pages = (readdirSync(DOCS, { recursive: true }) as string[])
  .map((f) => f.replaceAll('\\', '/'))
  .filter((f) => /\.mdx?$/.test(f) && !OWN_STATUS.some((re) => re.test(f)))
  .map((f) => join(DOCS, f));
const files = [...pages, 'src/components/CatalogExplorer.svelte', 'src/components/BuildStudio.svelte'];

const OVERCLAIMS = [
  // English
  /\bvetted,? (independent |tools?|stack|components?|ingredients?|shelf|shortlist|license)/i,
  /\bverified (catalog|dependency catalog|open-source tools)/i,
  /\bverified, values-enforced catalog/i,
  /\blicense-(checked|verified)\b/i,
  /license was confirmed\. Search/i,
  /every option is safe/i,
  /human-verified/i, // the status comes from an automatic license check
  // Spanish (lower case: "Licencia verificada en el commit" is one tool's receipt)
  /catálogo (de dependencias )?verificado/,
  /herramientas (de código abierto )?verificadas/,
  /(ingredientes|componentes) (verificados|evaluados|revisados)/,
  /(stack|estante) verificado/,
  /licencia (verificada|comprobada|revisada)/,
  /verificada por licencia/,
  /se confirmó la licencia de cada una/,
  /cada opción es segura/,
  // Arabic
  /(الكتالوج|كتالوج|كتالوج التبعيات) (المُتحقَّق|مُتحقَّق|المُوثَّق)/,
  /فهرس موثَّق/,
  /الأدوات (الموثّقة|الموثوقة)/,
  /أدوات (مستقلة ومُوثَّقة|مُتحقَّقًا|مفتوحة المصدر مُتحقَّق)/,
  /(المكوّنات|المكونات|مكوّنات الكتالوج) المدق/,
  /الحزمة التقنية المُتحقَّق/,
  /ولكلٍّ منها \*\*ترخيص مُتحقَّق/,
  /التحقق من (ترخيصه|ترخيصها|تراخيصها)/,
  /وتُؤكَّد ترخيص كلٍّ منها/,
  /كل خيار آمن/,
];

test('no page calls the whole catalog verified while entries are still under review', () => {
  const found: string[] = [];
  for (const file of files) {
    const text = readFileSync(file, 'utf8').replace(/\s+/g, ' ');
    for (const re of OVERCLAIMS) {
      const hit = text.match(re);
      if (hit) found.push(`${file}: "${hit[0]}"`);
    }
  }
  assert.deepEqual(found, []);
});
