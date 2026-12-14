// Reads a response body as utf8 with a hard byte cap. Shared by the usage and news fetchers.

/** `tooLarge` builds the error thrown past `maxBytes`; the read is cancelled first. */
export async function readCapped(res: Response, signal: AbortSignal, maxBytes: number, tooLarge: () => Error): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    if (signal.aborted) throw new DOMException("aborted", "AbortError");
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      void reader.cancel().catch(() => undefined);
      throw tooLarge();
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}
