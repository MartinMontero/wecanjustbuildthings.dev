import { lookupManifestParser } from '../../enforcement/layer1-direct/parsers/index.ts';

/** The packages a dependency file requires. Optional, development and test ones are left out. */
export function requiredPackages(file: string, text: string): string[] {
  const parser = lookupManifestParser(file);
  if (!parser) throw new Error(`no parser for ${file}`);
  return parser(text, file).deps
    .filter((d) => !d.optional && !/dev|optional|test|extra|group/i.test(d.dep_type ?? ''))
    .map((d) => d.name);
}
