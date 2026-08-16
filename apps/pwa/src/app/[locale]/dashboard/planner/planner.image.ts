/**
 * The picker's half of Meta's feed-image contract.
 *
 * Instagram fetches the file we store, unchanged — there is no transcode step
 * anywhere in this product — so a file it will not take is a post that fails at
 * its slot, hours or days after the agency stopped looking. Everything below is
 * answered while the file chooser is still open instead.
 *
 * The bounds are Meta's own (verified 2026-08-16, IG User `/media` reference)
 * and are duplicated deliberately in `publishing.constants.ts` on the API side:
 * a browser check is a courtesy, the upload endpoint is the boundary. Change
 * one and change the other.
 *
 * Width is not checked (Meta scales 320–1440 itself) and neither is colour
 * space (Meta converts to sRGB), so neither is a reason to refuse an agency's
 * photograph.
 */

export const PLANNER_IMAGE_MIME = 'image/jpeg';
export const PLANNER_IMAGE_MAX_MB = 8;
export const PLANNER_IMAGE_MAX_BYTES = PLANNER_IMAGE_MAX_MB * 1024 * 1024;
export const PLANNER_IMAGE_MIN_RATIO = 4 / 5;
export const PLANNER_IMAGE_MAX_RATIO = 1.91;

/** Why a picked file cannot be published. A code — the caller does the wording. */
export type ImageProblem = 'type' | 'size' | 'broken' | 'extended' | 'ratio';

export interface ImageIssue {
  problem: ImageProblem;
  /** Present for `ratio`, so the sentence can name what was actually picked. */
  width?: number;
  height?: number;
}

/**
 * What is wrong with this file, or null when Instagram's stated limits allow it.
 *
 * Dimensions come from the JPEG's own frame header rather than from an
 * `<img>`'s `naturalWidth`, for one reason that matters at the boundary: the
 * browser applies EXIF orientation and the API — which has no decoder — cannot.
 * A rotated portrait photo would be measured 1350×1080 here and 1080×1350
 * there, and the two guards would disagree about the exact file Meta fetches.
 * Reading the encoded size makes both sides answer the same question.
 */
export async function imageProblem(file: File): Promise<ImageIssue | null> {
  if (file.type !== PLANNER_IMAGE_MIME) return { problem: 'type' };
  if (file.size > PLANNER_IMAGE_MAX_BYTES) return { problem: 'size' };

  // The whole file, capped by the size check above: a header is not reliably in
  // the first N kilobytes once a camera has written an EXIF thumbnail and an
  // ICC profile, and a slice that stops mid-segment would read as truncated.
  const bytes = new Uint8Array(await file.arrayBuffer());
  const read = readJpeg(bytes);

  if (!read.ok) return { problem: read.problem };

  const { width, height } = read;
  const ratio = width / height;

  // Both bounds inclusive, with room for binary division: an exact 1080×1350
  // must not fail on its last decimal place.
  return ratio >= PLANNER_IMAGE_MIN_RATIO - 1e-6 &&
    ratio <= PLANNER_IMAGE_MAX_RATIO + 1e-6
    ? null
    : { problem: 'ratio', width, height };
}

type JpegRead =
  | { ok: true; width: number; height: number }
  | { ok: false; problem: 'broken' | 'extended' };

const BROKEN = { ok: false, problem: 'broken' } as const;
const EXTENDED = { ok: false, problem: 'extended' } as const;

/**
 * Walks the marker segments of a JPEG header to its frame header. Mirrors
 * `apps/core-api/src/publishing/publish-image.reader.ts`, including its refusals
 * — anything unparseable fails closed rather than being previewed as fine and
 * refused by the API a second later.
 */
function readJpeg(bytes: Uint8Array): JpegRead {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return BROKEN;

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let width = 0;
  let height = 0;
  let offset = 2;

  while (offset < bytes.length) {
    if (bytes[offset] !== 0xff) return BROKEN;

    // Any number of 0xFF bytes may pad the gap before a marker.
    while (offset < bytes.length && bytes[offset] === 0xff) offset += 1;
    if (offset >= bytes.length) return BROKEN;

    const marker = bytes[offset];
    offset += 1;

    // SOI, TEM and the restart markers carry no payload.
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7))
      continue;

    // Start of scan, or end of image: the header is over either way.
    if (marker === 0xda || marker === 0xd9) break;

    if (offset + 2 > bytes.length) return BROKEN;

    const length = view.getUint16(offset);
    const start = offset + 2;
    const end = offset + length;

    // `length` counts itself; below 2 it would move the cursor backwards.
    if (length < 2 || end > bytes.length) return BROKEN;

    // MPO stores its second picture behind an APP2/MPF segment and JPS tags a
    // comment; Meta's content-publishing guide excludes both.
    if (marker === 0xe2 && matches(bytes, start, end, 'MPF\0')) return EXTENDED;
    if (marker === 0xfe && matches(bytes, start, end, '_JPSJPS_'))
      return EXTENDED;

    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      // Baseline, extended sequential and progressive only. Lossless,
      // arithmetic-coded and hierarchical JPEG are legal and unreadable here.
      if (![0xc0, 0xc1, 0xc2].includes(marker)) return BROKEN;
      if (length < 8) return BROKEN;

      if (!width) {
        // precision(1), height(2), width(2), components(1)
        height = view.getUint16(start + 1);
        width = view.getUint16(start + 3);
      }
    }

    offset = end;
  }

  if (!width || !height) return BROKEN;

  return { ok: true, width, height };
}

function matches(
  bytes: Uint8Array,
  start: number,
  end: number,
  signature: string,
): boolean {
  if (end - start < signature.length) return false;

  for (let i = 0; i < signature.length; i += 1) {
    if (bytes[start + i] !== signature.charCodeAt(i)) return false;
  }

  return true;
}
