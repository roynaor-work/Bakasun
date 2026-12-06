/** Offline decoder for an ADI1 candidate. The caller supplies the verified file entry. */
export async function decodeAsset(input, entry, getVerifiedSource) {
  const bytes = new Uint8Array(input);
  const view = new DataView(bytes.buffer);
  if (bytes.length !== entry.candidateBytes || view.getUint32(0) !== 0x41444931) {
    throw new Error("Unexpected asset header or size");
  }
  const mode = bytes[4], start = view.getUint32(5, true);
  const stream = new Blob([bytes.subarray(9)]).stream().pipeThrough(new DecompressionStream("gzip"));
  const output = new Uint8Array(entry.decodedBytes);
  const packed = mode === 1 ? new Uint8Array(output.length + 1024) : new Uint8Array(output.length);
  const reader = stream.getReader();
  let length = 0;
  for (;;) {
    const {value, done} = await reader.read();
    if (done) break;
    if (length + value.length > packed.length) {
      await reader.cancel();
      throw new Error("Unexpected decompressed length");
    }
    packed.set(value, length);
    length += value.length;
  }
  if (length !== packed.length) throw new Error("Incomplete asset");
  if (mode === 0) {
    output.set(packed);
  } else if (mode === 1) {
    const counts = new DataView(packed.buffer);
    const cursor = new Uint32Array(256);
    let offset = 1024;
    for (let i = 0; i < 256; i++) {
      cursor[i] = offset;
      offset += counts.getUint32(i * 4, true);
    }
    if (offset !== packed.length) throw new Error("Invalid context lengths");
    let previous = 0;
    for (let i = 0; i < output.length; i++) {
      previous = packed[cursor[previous]++];
      output[i] = previous;
    }
  } else if (mode === 32) {
    if (!entry.anchor || start > length) throw new Error("Missing paired model");
    const base = new Uint8Array(await getVerifiedSource(entry.anchor));
    const baseStart = 28 + new DataView(base.buffer).getUint32(12, true);
    output.set(packed);
    const count = Math.min(length - start, base.length - baseStart);
    for (let i = 0; i < count; i++) output[start+i] ^= base[baseStart+i];
  } else {
    if (![2,4,8,12,16].includes(mode) || start > length) throw new Error("Invalid binary layout");
    output.set(packed.subarray(0, start));
    let cursor = start;
    for (let lane = 0; lane < mode; lane++) {
      for (let i = start + lane; i < length; i += mode) output[i] = packed[cursor++];
    }
  }
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", output));
  const hex = Array.from(digest, byte => byte.toString(16).padStart(2, "0")).join("");
  if (hex !== entry.decodedSha256) throw new Error("Asset content mismatch");
  return output.buffer;
}
