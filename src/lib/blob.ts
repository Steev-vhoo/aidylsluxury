import "server-only";

/**
 * Vercel Blob can be connected two ways:
 * - newer stores: BLOB_STORE_ID, authenticated with Vercel's built-in OIDC token
 * - older stores: BLOB_READ_WRITE_TOKEN
 * The SDK picks whichever is available, so we only need to know that one is set.
 */
export function blobEnabled() {
  return Boolean(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);
}

/** This project's store ID, worked out the same way the @vercel/blob SDK does. */
function storeId() {
  const fromId = process.env.BLOB_STORE_ID?.trim();
  if (fromId) return fromId.replace(/^store_/, "");
  // vercel_blob_rw_<storeId>_<secret>
  const fromToken = process.env.BLOB_READ_WRITE_TOKEN?.split("_")[3];
  return fromToken || null;
}

/**
 * True only for public files in this project's own Blob store
 * (https://<storeId>.public.blob.vercel-storage.com/...), so nobody can slip in
 * a link to a file hosted in someone else's store.
 */
export function isOwnBlobUrl(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return false;
    const id = storeId();
    if (id) return url.hostname === `${id.toLowerCase()}.public.blob.vercel-storage.com`;
    return url.hostname.endsWith(".blob.vercel-storage.com");
  } catch {
    return false;
  }
}
