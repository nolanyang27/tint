// The runtime ships gzipped, so the download is about 4 MB on any host.
export async function unpack(url, heard) {
  const bytes = new Uint8Array(await watched(url, heard));
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes.buffer;   // the host already unpacked it
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}
export async function watched(url, heard = () => {}) {
  const res = await fetch(url), parts = [];
  if (!res.ok) throw new Error("missing");
  for (const r = res.body.getReader();;) {
    const { done, value } = await r.read();
    if (done) return new Blob(parts).arrayBuffer();
    parts.push(value); heard(value.length);
  }
}
