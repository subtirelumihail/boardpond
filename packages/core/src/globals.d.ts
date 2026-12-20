// Globals available in browsers, Node and React Native. Declared here so the
// core package doesn't depend on the DOM lib.
declare function setTimeout(handler: () => void, ms?: number): unknown;
declare function clearTimeout(id: unknown): void;
declare const console: { error(...args: unknown[]): void; warn(...args: unknown[]): void; log(...args: unknown[]): void };
