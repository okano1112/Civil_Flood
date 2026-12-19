import { BlobError, BlobPreconditionFailedError, get, put } from "@vercel/blob";

const PATH = "admin/simulation-alerts.json";
const MAX_BYTES = 16 * 1024;

// Limit the whole operation, including streaming the response and SDK retry delays.
async function bounded(run) {
  const controller = new AbortController();
  let timer;
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error("Simulation store timed out"));
    }, 3_000);
  });
  try {
    return await Promise.race([run(controller.signal), deadline]);
  } finally {
    clearTimeout(timer);
  }
}

function validTag(etag) {
  return typeof etag === "string" && /^[!-~]{1,256}$/.test(etag) && !/[*,]/.test(etag);
}

function requireObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid simulation state");
}

export function createSimulationStore(env = process.env, sdk = { get, put }) {
  if (env.VERCEL_ENV && env.VERCEL_ENV !== "production") return null;
  // Let the SDK resolve the current function's OIDC token for every request.
  const storeId = env.VERCEL_ENV === "production" && env.BLOB_STORE_ID?.trim();
  const token = env.BLOB_READ_WRITE_TOKEN?.trim();
  if (!storeId && !token) return null;
  const access = { access: "private", ...(storeId ? { storeId } : { token }) };

  async function read() {
    return bounded(async (abortSignal) => {
      const result = await sdk.get(PATH, { ...access, useCache: false, abortSignal });
      if (result === null) return { value: null, etag: null };
      const { stream, blob, statusCode } = result;
      if (statusCode !== 200 || blob?.pathname !== PATH || !validTag(blob.etag)
        || !/^application\/json(?:;|$)/i.test(blob.contentType) || blob.size > MAX_BYTES) {
        await stream?.cancel();
        throw new Error("Invalid simulation blob");
      }
      let size = 0;
      const chunks = [];
      for await (const chunk of stream) {
        size += chunk.byteLength;
        if (size > MAX_BYTES) throw new Error("Simulation state too large");
        chunks.push(chunk);
      }
      const value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)));
      requireObject(value);
      return { value, etag: blob.etag };
    });
  }

  async function write(value, previousEtag) {
    requireObject(value);
    const body = JSON.stringify(value);
    if (Buffer.byteLength(body) > MAX_BYTES) throw new Error("Simulation state too large");
    if (previousEtag !== null && !validTag(previousEtag)) throw new Error("Invalid simulation version");
    try {
      const blob = await bounded((abortSignal) => sdk.put(PATH, body, {
        ...access, abortSignal, addRandomSuffix: false, contentType: "application/json",
        ...(previousEtag === null ? { allowOverwrite: false } : { ifMatch: previousEtag }),
      }));
      if (blob?.pathname !== PATH || !validTag(blob.etag)) throw new Error("Invalid simulation write result");
      return true;
    } catch (error) {
      if (error instanceof BlobPreconditionFailedError) return false;
      // A create racing the first write returns a generic bad_request in Blob v3.
      if (previousEtag === null && error instanceof BlobError && /already exists/i.test(error.message)) return false;
      throw error;
    }
  }

  return { read, write };
}
