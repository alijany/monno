/**
 * Reads the size of a JPEG out of its own header, with no decoder and no
 * dependency.
 *
 * It exists because the aspect-ratio half of Meta's feed contract
 * (`publishing.constants.ts`) cannot be enforced from a MIME type and a byte
 * count, and because a client-side check is a courtesy, not a boundary: the
 * upload endpoint takes files from anything that can send multipart. Adding
 * `sharp` to answer "how wide is this?" would pull a native image pipeline into
 * the API for two 16-bit integers that sit in plain sight 20 bytes into a
 * segment.
 *
 * It reads the *encoded* dimensions and deliberately ignores EXIF orientation,
 * which is also what the browser-side check in the planner does. Meta fetches
 * these same bytes, so the two guards agreeing with each other matters more
 * than either agreeing with a photo viewer's rotated preview.
 *
 * Everything it cannot parse fails closed. A file whose header we cannot walk
 * is a file we cannot promise Instagram will take.
 */

/** Why a buffer is not a publishable JPEG. A code — the caller does the wording. */
export type JpegProblem =
  /** No SOI: it is some other format wearing a `.jpg` name. */
  | 'not_jpeg'
  /** MPO or JPS — a multi-picture container Meta's guide excludes. */
  | 'extended_jpeg'
  /** Truncated, dimensionless, or encoded in a form we cannot verify. */
  | 'malformed';

export interface JpegRead {
  /** `null` is the only "this is publishable" answer. */
  problem: JpegProblem | null;
  /** Encoded size; `0` whenever `problem` is set. */
  width: number;
  height: number;
}

/**
 * Flat rather than a discriminated union because this app compiles with
 * `strictNullChecks: false`, under which TypeScript cannot narrow one — the
 * union would read better and silently give every caller `any`-ish access to
 * fields that are not there.
 */
const fail = (problem: JpegProblem): JpegRead => ({
  problem,
  width: 0,
  height: 0,
});

const SOI = 0xd8;
const EOI = 0xd9;
const SOS = 0xda;
const APP2 = 0xe2;
const COM = 0xfe;

/**
 * Baseline, extended sequential, and progressive — the three Huffman-coded
 * forms in general use. The other SOF markers (lossless, arithmetic-coded,
 * hierarchical) are legal JPEG that nothing in this pipeline, and very little
 * on the web, actually reads; they fail closed rather than being handed to Meta
 * on the strength of a width we could parse but a format we cannot vouch for.
 */
const SUPPORTED_SOF = new Set([0xc0, 0xc1, 0xc2]);

/** SOF-shaped markers. 0xC4/0xC8/0xCC are DHT/JPG/DAC, not frame headers. */
const isSofMarker = (marker: number) =>
  marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);

/** Markers that carry no length word and are simply stepped over. */
const isStandalone = (marker: number) =>
  marker === SOI || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7);

export function readJpeg(buffer: Buffer): JpegRead {
  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== SOI) {
    return fail('not_jpeg');
  }

  let width = 0;
  let height = 0;
  let offset = 2;

  // The header only. Entropy-coded scan data is never walked — the loop stops
  // at SOS, by which point every APP/COM segment and the frame header have been
  // seen. An MPO's MPF segment and a JPS comment both live up here.
  while (offset < buffer.length) {
    if (buffer[offset] !== 0xff) return fail('malformed');

    // Any number of 0xFF bytes may pad the gap before a marker.
    while (offset < buffer.length && buffer[offset] === 0xff) offset += 1;
    if (offset >= buffer.length) return fail('malformed');

    const marker = buffer[offset];
    offset += 1;

    if (isStandalone(marker)) continue;
    if (marker === SOS || marker === EOI) break;

    if (offset + 2 > buffer.length) return fail('malformed');

    const length = buffer.readUInt16BE(offset);
    const start = offset + 2;
    const end = offset + length;

    // `length` counts itself, so anything below 2 would move the cursor
    // backwards — a malformed file must not become an endless loop.
    if (length < 2 || end > buffer.length) return fail('malformed');

    if (marker === APP2 && startsWith(buffer, start, end, 'MPF\0')) {
      return fail('extended_jpeg');
    }

    if (marker === COM && startsWith(buffer, start, end, '_JPSJPS_')) {
      return fail('extended_jpeg');
    }

    if (isSofMarker(marker)) {
      if (!SUPPORTED_SOF.has(marker)) return fail('malformed');

      // SOF payload: precision(1), height(2), width(2), components(1).
      if (length < 8) return fail('malformed');

      // First frame header wins; a hierarchical file would have several, and it
      // is already refused above.
      if (!width) {
        height = buffer.readUInt16BE(start + 1);
        width = buffer.readUInt16BE(start + 3);
      }
    }

    offset = end;
  }

  if (!width || !height) return fail('malformed');

  return { problem: null, width, height };
}

function startsWith(
  buffer: Buffer,
  start: number,
  end: number,
  signature: string,
): boolean {
  if (end - start < signature.length) return false;

  return buffer
    .subarray(start, start + signature.length)
    .equals(Buffer.from(signature, 'latin1'));
}
