// Lightweight Workers stub for `undici` (only referenced by unused OpenAPI proxy
// and remote $ref fetcher; local bundled swagger.json never invokes it).
export const fetch = globalThis.fetch.bind(globalThis);

export class Agent {}

export default { fetch, Agent };
