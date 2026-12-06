// A stand-in for a Cloudflare R2 bucket, in memory. Only what the functions use: head, get, put.
export function fakeR2() {
  const m = new Map();
  return {
    map: m,
    head: async (k) => (m.has(k) ? { key: k, size: m.get(k).bytes.byteLength } : null),
    get: async (k) => (m.has(k) ? { body: m.get(k).bytes, httpMetadata: m.get(k).meta } : null),
    put: async (k, v, o = {}) => { m.set(k, { bytes: new Uint8Array(v instanceof ArrayBuffer ? v : await new Response(v).arrayBuffer()), meta: o.httpMetadata }); return { key: k }; },
  };
}
