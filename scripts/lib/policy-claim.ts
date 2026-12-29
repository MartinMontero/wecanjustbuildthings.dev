/** What a catalog page may say about a tool's dependencies, given how much was read. */
export function policyClaim(depth: string | undefined): string {
  return depth === 'all' || depth === 'direct'
    ? ': it declares no dependency owned by Meta, OpenAI, or xAI at the direct level'
    : ': its maker is not Meta, OpenAI, or xAI. We could not read everything it depends on, so check that yourself before you rely on it';
}

/** The same line for a tool let in by the tested-lockdown exception (enforcement/dependency-check.ts). */
export const lockedClaim = (version: string): string =>
  `: it needs OpenAI's own \`openai\` code library, which can be pointed at another model. It is listed only because we tested its lockdown recipe, on version ${version}`;

/** Shown on a tool that is admitted only because a lockdown recipe covers it. */
export const lockdownNote = (recipe: string): string =>
  `<Aside type="caution" title="Lock it down first">This tool can be set to send data to Meta, OpenAI or xAI. Follow [its lockdown recipe](${recipe}) before you use it.</Aside>\n`;
