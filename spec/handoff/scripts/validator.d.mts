// Types for validator.mjs, for consumers written in TypeScript.
export declare const LIMITS: { maxBytes: number; maxDepth: number; reservedKeys: string[] };
/** Size, depth, reserved-key and duplicate-piece-id problems in a file's text (decision D7). Empty means none. */
export declare function consumerLimits(text: string): string[];
/** Problems found checking `value` against `schema`. Empty means the value matches. */
export declare function validate(schema: object, value: unknown, path?: string, out?: string[], root?: object): string[];
