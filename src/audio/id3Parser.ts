export interface ParsedAudioTags {
  title?: string;
  artist?: string;
  album?: string;
  genre?: string;
  artworkDataUrl?: string;
}

function readSynchsafeInt(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] & 0x7f) << 21) |
    ((bytes[offset + 1] & 0x7f) << 14) |
    ((bytes[offset + 2] & 0x7f) << 7) |
    (bytes[offset + 3] & 0x7f)
  );
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) >>> 0) +
    (bytes[offset + 1] << 16) +
    (bytes[offset + 2] << 8) +
    bytes[offset + 3]
  );
}

function decodeTextFrame(data: Uint8Array): string {
  if (data.length <= 1) return '';
  const encoding = data[0];
  const payload = data.subarray(1);
  try {
    if (encoding === 0) {
      return new TextDecoder('iso-8859-1').decode(payload).replace(/\0/g, '').trim();
    }
    if (encoding === 1 || encoding === 2) {
      const decoderName = encoding === 2 ? 'utf-16be' : 'utf-16le';
      return new TextDecoder(decoderName).decode(payload).replace(/^\ufeff|\0/g, '').trim();
    }
    return new TextDecoder('utf-8').decode(payload).replace(/\0/g, '').trim();
  } catch {
    return '';
  }
}

function parseApicFrame(data: Uint8Array): string | undefined {
  if (data.length < 10) return undefined;
  const encoding = data[0];
  let idx = 1;
  while (idx < data.length && data[idx] !== 0) idx++;
  const mime = new TextDecoder('iso-8859-1').decode(data.subarray(1, idx)) || 'image/jpeg';
  idx += 2; // skip null terminator + picture type byte

  if (encoding === 1 || encoding === 2) {
    while (idx + 1 < data.length && !(data[idx] === 0 && data[idx + 1] === 0)) {
      idx += 2;
    }
    idx += 2;
  } else {
    while (idx < data.length && data[idx] !== 0) idx++;
    idx += 1;
  }

  if (idx >= data.length) return undefined;
  const imageBytes = data.subarray(idx);
  if (imageBytes.length < 32 || imageBytes.length > 2_500_000) return undefined;

  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < imageBytes.length; i += chunkSize) {
    binary += String.fromCharCode(...imageBytes.subarray(i, i + chunkSize));
  }
  return `data:${mime};base64,${btoa(binary)}`;
}

export async function parseAudioTags(file: File): Promise<ParsedAudioTags> {
  const fallbackTitle = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  const result: ParsedAudioTags = { title: fallbackTitle || 'Untitled Track' };

  try {
    const headerSlice = new Uint8Array(await file.slice(0, 512 * 1024).arrayBuffer());
    if (
      headerSlice.length < 10 ||
      headerSlice[0] !== 0x49 ||
      headerSlice[1] !== 0x44 ||
      headerSlice[2] !== 0x33
    ) {
      return result;
    }

    const version = headerSlice[3];
    const tagSize = readSynchsafeInt(headerSlice, 6);
    const limit = Math.min(headerSlice.length, tagSize + 10);
    let offset = 10;

    // Skip extended header if present (bit 6 of flags)
    if ((headerSlice[5] & 0x40) !== 0 && offset + 4 <= limit) {
      const extSize =
        version === 4 ? readSynchsafeInt(headerSlice, offset) : readUint32BE(headerSlice, offset);
      offset += extSize + (version === 4 ? 0 : 4);
    }

    while (offset + 10 <= limit) {
      const frameId = String.fromCharCode(
        headerSlice[offset],
        headerSlice[offset + 1],
        headerSlice[offset + 2],
        headerSlice[offset + 3]
      );
      if (!/^[A-Z0-9]{4}$/.test(frameId)) break;

      const frameSize =
        version === 4
          ? readSynchsafeInt(headerSlice, offset + 4)
          : readUint32BE(headerSlice, offset + 4);

      if (frameSize <= 0 || offset + 10 + frameSize > limit) break;

      const frameData = headerSlice.subarray(offset + 10, offset + 10 + frameSize);
      if (frameId === 'TIT2') {
        const val = decodeTextFrame(frameData);
        if (val) result.title = val;
      } else if (frameId === 'TPE1') {
        const val = decodeTextFrame(frameData);
        if (val) result.artist = val;
      } else if (frameId === 'TALB') {
        const val = decodeTextFrame(frameData);
        if (val) result.album = val;
      } else if (frameId === 'TCON') {
        const val = decodeTextFrame(frameData).replace(/^\(\d+\)/, '').trim();
        if (val) result.genre = val;
      } else if (frameId === 'APIC' && !result.artworkDataUrl) {
        result.artworkDataUrl = parseApicFrame(frameData);
      }

      offset += 10 + frameSize;
    }
  } catch {
    // Gracefully return filename-based title
  }

  return result;
}
