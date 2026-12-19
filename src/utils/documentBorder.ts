import { getAssetUrl } from './assets';

/**
 * Frames for printed documents (Khmer «ក្បាច់» borders, the gold name plaque).
 * The app ships the teacher's templates (public/images/frames, teacher's decision 2026-11-20);
 * a teacher can also upload their own image, stored only in this browser (settings table,
 * so it also travels in backups).
 */
export type DocumentBorderKey =
  | 'certificateBorder'
  | 'honorRollBorder'
  | 'honorRollNameBanner'
  | 'honorRollFramedBorder';

export type CertificateRank = 1 | 2 | 3 | 4 | 5;
export const CERTIFICATE_RANKS: readonly CertificateRank[] = [1, 2, 3, 4, 5] as const;

export type CertificateRankBorderKey = `certificateBorder_${CertificateRank}`;

export function certificateRankBorderKey(rank: CertificateRank): CertificateRankBorderKey {
  return `certificateBorder_${rank}`;
}

export interface DocumentBorderImage {
  /** Image URL: a data URL (uploaded) or a built-in asset URL. */
  dataUrl: string;
  width: number;
  height: number;
  /** Original file name or built-in frame name, shown to the teacher. */
  fileName?: string;
  /** Draw turned 90° (a built-in landscape frame on a portrait page). Uploads are turned already. */
  rotate?: boolean;
  /**
   * Width of the frame on each side as a fraction of the page (as drawn), measured to the
   * innermost line of the frame, so the text can be kept clear of it.
   */
  inner?: FrameInset;
}

export interface FrameInset {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** Page padding (mm) that keeps the text `marginMm` clear of the frame, never below `minMm`. */
export function framePaddingMm(
  inner: FrameInset | undefined,
  pageWidthMm: number,
  pageHeightMm: number,
  minMm: FrameInset,
  marginMm = 4
): FrameInset {
  const side = (frac: number | undefined, dim: number, min: number) =>
    Math.max(min, frac === undefined ? min : Math.ceil(frac * dim + marginMm));
  return {
    top: side(inner?.top, pageHeightMm, minMm.top),
    right: side(inner?.right, pageWidthMm, minMm.right),
    bottom: side(inner?.bottom, pageHeightMm, minMm.bottom),
    left: side(inner?.left, pageWidthMm, minMm.left),
  };
}

/** A frame shipped with the app. */
export interface BuiltInFrame {
  id: string;
  label: string;
  /** Path under public/ (resolved with getAssetUrl). */
  path: string;
  width: number;
  height: number;
  /** Frame width per side (fraction of the image), measured from the image to its innermost line. */
  inner: FrameInset;
}

/** The app's own drawn kbach frames (scripts/gen-kbach-frames.mjs): innermost line at 150 of 2048 x 1448. */
const KBACH_INNER: FrameInset = { top: 0.104, right: 0.073, bottom: 0.104, left: 0.073 };

/** Page frames (landscape images; turned for portrait pages). */
export const BUILT_IN_PAGE_FRAMES: BuiltInFrame[] = [
  {
    id: 'frame-orange',
    label: 'ក្បាច់ទឹកក្រូច',
    path: 'images/frames/frame-orange.jpg',
    width: 2048,
    height: 1403,
    inner: { top: 0.083, right: 0.06, bottom: 0.086, left: 0.059 },
  },
  {
    id: 'frame-blue',
    label: 'ក្បាច់ខៀវ',
    path: 'images/frames/frame-blue.jpg',
    width: 2048,
    height: 1403,
    inner: { top: 0.083, right: 0.06, bottom: 0.086, left: 0.059 },
  },
  {
    id: 'frame-gold',
    label: 'ក្បាច់មាស',
    path: 'images/frames/frame-gold.jpg',
    width: 2048,
    height: 1404,
    inner: { top: 0.1, right: 0.084, bottom: 0.1, left: 0.083 },
  },
  {
    id: 'frame-gold-crest',
    label: 'ក្បាច់មាស (កំពូល)',
    path: 'images/frames/frame-gold-crest.jpg',
    width: 2048,
    height: 1449,
    inner: { top: 0.164, right: 0.072, bottom: 0.164, left: 0.071 },
  },
  {
    id: 'frame-peach',
    label: 'ក្បាច់ស្រាល',
    path: 'images/frames/frame-peach.jpg',
    width: 2048,
    height: 1417,
    inner: { top: 0.117, right: 0.079, bottom: 0.117, left: 0.079 },
  },
  {
    id: 'frame-blue-lace',
    label: 'ក្បាច់ខៀវស្រាល',
    path: 'images/frames/frame-blue-lace.jpg',
    width: 2048,
    height: 1405,
    inner: { top: 0.083, right: 0.057, bottom: 0.083, left: 0.056 },
  },
  {
    id: 'frame-gold-rings',
    label: 'ស៊ុមមាសរង្វង់',
    path: 'images/frames/frame-gold-rings.jpg',
    width: 2048,
    height: 1448,
    inner: { top: 0.095, right: 0.064, bottom: 0.095, left: 0.063 },
  },
  {
    id: 'kbach-red',
    label: 'ក្បាច់ក្រហម',
    path: 'images/frames/kbach-red.svg',
    width: 2048,
    height: 1448,
    inner: KBACH_INNER,
  },
  {
    id: 'kbach-navy',
    label: 'ក្បាច់ខៀវចាស់',
    path: 'images/frames/kbach-navy.svg',
    width: 2048,
    height: 1448,
    inner: KBACH_INNER,
  },
  {
    id: 'kbach-green',
    label: 'ក្បាច់បៃតង',
    path: 'images/frames/kbach-green.svg',
    width: 2048,
    height: 1448,
    inner: KBACH_INNER,
  },
  {
    id: 'kbach-purple',
    label: 'ក្បាច់ស្វាយ',
    path: 'images/frames/kbach-purple.svg',
    width: 2048,
    height: 1448,
    inner: KBACH_INNER,
  },
  {
    id: 'kbach-gold',
    label: 'ក្បាច់មាសលំអ',
    path: 'images/frames/kbach-gold.svg',
    width: 2048,
    height: 1448,
    inner: KBACH_INNER,
  },
];

/** Clear area of the drawn name plates (scripts/gen-kbach-frames.mjs): the light centre panel. */
export const PLATE_INNER: FrameInset = { top: 0.3, right: 0.14, bottom: 0.3, left: 0.14 };

/** Wide, low name plates (about 3.5:1, kbach flame ends) for the framed honor roll; drawn for KruDesk. */
export const BUILT_IN_NAME_PLATES: BuiltInFrame[] = [
  {
    id: 'plate-gold',
    label: 'ផ្ទាំងឈ្មោះមាស',
    path: 'images/frames/plate-gold.svg',
    width: 1400,
    height: 400,
    inner: PLATE_INNER,
  },
  {
    id: 'plate-blue',
    label: 'ផ្ទាំងឈ្មោះខៀវ',
    path: 'images/frames/plate-blue.svg',
    width: 1400,
    height: 400,
    inner: PLATE_INNER,
  },
  {
    id: 'plate-red',
    label: 'ផ្ទាំងឈ្មោះក្រហម',
    path: 'images/frames/plate-red.svg',
    width: 1400,
    height: 400,
    inner: PLATE_INNER,
  },
  {
    id: 'plate-green',
    label: 'ផ្ទាំងឈ្មោះបៃតង',
    path: 'images/frames/plate-green.svg',
    width: 1400,
    height: 400,
    inner: PLATE_INNER,
  },
  {
    id: 'plate-orange',
    label: 'ផ្ទាំងឈ្មោះទឹកក្រូច',
    path: 'images/frames/plate-orange.svg',
    width: 1400,
    height: 400,
    inner: PLATE_INNER,
  },
];

/** Name plaques for the honor roll (transparent PNG). */
export const BUILT_IN_NAME_PLAQUES: BuiltInFrame[] = [
  {
    id: 'plaque-gold',
    label: 'ផ្ទាំងមាស',
    path: 'images/frames/name-plaque.png',
    width: 1200,
    height: 347,
    inner: { top: 0, right: 0, bottom: 0, left: 0 },
  },
];

/** Which built-in choices each document offers, and its default (null = the drawn indigo frame). */
export const DOCUMENT_FRAME_CHOICES: Record<
  DocumentBorderKey,
  { frames: BuiltInFrame[]; defaultId: string | null }
> = {
  certificateBorder: { frames: BUILT_IN_PAGE_FRAMES, defaultId: 'frame-orange' },
  // The crest frame's ornaments land in the middle of the long sides on a portrait page and
  // leave too little width for the photos, so it is offered for the certificate only.
  honorRollBorder: {
    frames: BUILT_IN_PAGE_FRAMES.filter((f) => f.id !== 'frame-gold-crest'),
    defaultId: null,
  },
  honorRollNameBanner: { frames: BUILT_IN_NAME_PLAQUES, defaultId: 'plaque-gold' },
  // Name plates of the framed top-5 layout (a PNG/SVG with a transparent background can be uploaded).
  honorRollFramedBorder: { frames: BUILT_IN_NAME_PLATES, defaultId: 'plate-gold' },
};

/** What is stored in settings: an uploaded image, or the id of a built-in frame (or of none). */
export type StoredDocumentBorder = DocumentBorderImage | { presetId: string | null };

/** Page orientation of each document that can carry a border image. */
export const DOCUMENT_BORDER_ORIENTATION: Record<DocumentBorderKey, 'landscape' | 'portrait'> = {
  certificateBorder: 'landscape',
  honorRollBorder: 'portrait',
  honorRollNameBanner: 'landscape',
  honorRollFramedBorder: 'landscape',
};

/**
 * Name banners are small and drawn over the photo, so they keep their transparency (PNG)
 * and need fewer pixels; page frames become JPEG on white.
 */
export const DOCUMENT_BORDER_FORMAT: Record<
  DocumentBorderKey,
  { transparent: boolean; maxLongSide: number }
> = {
  certificateBorder: { transparent: false, maxLongSide: 2400 },
  honorRollBorder: { transparent: false, maxLongSide: 2400 },
  honorRollNameBanner: { transparent: true, maxLongSide: 1200 },
  honorRollFramedBorder: { transparent: true, maxLongSide: 1600 },
};

export function builtInFrameImage(
  key: DocumentBorderKey,
  frame: BuiltInFrame
): DocumentBorderImage {
  const frameIsLandscape = frame.width >= frame.height;
  const rotate = frameIsLandscape !== (DOCUMENT_BORDER_ORIENTATION[key] === 'landscape');
  const i = frame.inner;
  return {
    dataUrl: getAssetUrl(frame.path),
    width: frame.width,
    height: frame.height,
    fileName: frame.label,
    rotate,
    // Turned 90° clockwise: the image's left side becomes the page's top, and so on.
    inner: rotate ? { top: i.left, right: i.top, bottom: i.right, left: i.bottom } : i,
  };
}

/** The teacher's current choice for a document: 'upload', a built-in id, or null (drawn frame). */
export function documentBorderSelection(key: DocumentBorderKey, stored: unknown): string | null {
  if (isDocumentBorderImage(stored)) return 'upload';
  if (stored && typeof stored === 'object' && 'presetId' in stored) {
    const id = (stored as { presetId: unknown }).presetId;
    if (id === null) return null;
    if (typeof id === 'string' && DOCUMENT_FRAME_CHOICES[key].frames.some((f) => f.id === id)) {
      return id;
    }
  }
  return DOCUMENT_FRAME_CHOICES[key].defaultId;
}

/** Image to draw for a document, or undefined for the drawn (built-in SVG) frame. */
export function resolveDocumentBorder(
  key: DocumentBorderKey,
  stored: unknown
): DocumentBorderImage | undefined {
  if (isDocumentBorderImage(stored)) return stored;
  const id = documentBorderSelection(key, stored);
  const frame = DOCUMENT_FRAME_CHOICES[key].frames.find((f) => f.id === id);
  return frame ? builtInFrameImage(key, frame) : undefined;
}

/**
 * Resolves a per-rank certificate frame override (`certificateBorder_1` / `_2` / `_3`).
 * Returns `undefined` when no override is stored so the caller falls back to the shared
 * `certificateBorder` setting.
 */
export function resolveCertificateRankBorder(stored: unknown): DocumentBorderImage | undefined {
  if (stored === undefined || stored === null) return undefined;
  return resolveDocumentBorder('certificateBorder', stored);
}

/**
 * Current selection for a specific certificate rank: `'inherit'` when using the shared frame,
 * `'upload'` when an image was uploaded for this rank, or a built-in frame ID.
 */
export function certificateRankBorderSelection(stored: unknown): string {
  if (stored === undefined || stored === null) return 'inherit';
  if (isDocumentBorderImage(stored)) return 'upload';
  if (stored && typeof stored === 'object' && 'presetId' in stored) {
    const id = (stored as { presetId: unknown }).presetId;
    if (
      typeof id === 'string' &&
      DOCUMENT_FRAME_CHOICES.certificateBorder.frames.some((f) => f.id === id)
    ) {
      return id;
    }
  }
  return 'inherit';
}

export function isDocumentBorderImage(value: unknown): value is DocumentBorderImage {
  if (!value || typeof value !== 'object') return false;
  const v = value as Partial<DocumentBorderImage>;
  return (
    typeof v.dataUrl === 'string' &&
    v.dataUrl.startsWith('data:image/') &&
    typeof v.width === 'number' &&
    typeof v.height === 'number'
  );
}

export const FRAME_UPLOAD_MAX_BYTES = 5 * 1024 * 1024;
export const FRAME_SVG_MAX_BYTES = 600 * 1024;
/** Stored frames stay below this so the settings row syncs (a Firestore doc is capped at 900 KB). */
const FRAME_STORED_MAX_CHARS = 700 * 1024;
const FRAME_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];

export type FrameUploadErrorCode = 'type' | 'size' | 'decode';

/** Why an uploaded frame was refused; `message` is Khmer, ready for a toast. */
export class FrameUploadError extends Error {
  code: FrameUploadErrorCode;
  constructor(code: FrameUploadErrorCode) {
    super(
      code === 'type'
        ? 'ប្រភេទឯកសារមិនត្រឹមត្រូវ សូមជ្រើស PNG, JPG ឬ SVG។'
        : code === 'size'
          ? 'ឯកសារធំពេក។ រូបភាពមិនលើស ៥ MB ហើយ SVG មិនលើស ៦០០ KB។'
          : 'មិនអាចអានរូបនេះបានទេ សូមសាកល្បងរូបផ្សេង។'
    );
    this.code = code;
  }
}

/** Returns the reason a file cannot be a frame, or null when it is acceptable. */
export function validateFrameFile(file: Pick<File, 'type' | 'size' | 'name'>): FrameUploadError | null {
  const type = file.type || (/\.svg$/i.test(file.name) ? 'image/svg+xml' : '');
  if (!FRAME_TYPES.includes(type)) return new FrameUploadError('type');
  if (file.size > FRAME_UPLOAD_MAX_BYTES) return new FrameUploadError('size');
  if (type === 'image/svg+xml' && file.size > FRAME_SVG_MAX_BYTES) return new FrameUploadError('size');
  return null;
}

const readAsDataUrl = (file: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Cannot read image file'));
    reader.readAsDataURL(file);
  });

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Cannot decode image'));
    el.src = src;
  });

/**
 * Reads an image file, turns it 90° when its orientation does not match the page
 * (a landscape frame becomes a portrait frame), scales the long side down to `maxLongSide`
 * and re-encodes it as JPEG on a white background (keeps backups small), or as PNG when
 * `transparent` is set (name banners laid over photos). An SVG is kept as vector (sharp at any
 * size) and drawn turned (`rotate`) when needed. Throws `FrameUploadError` for a wrong or
 * oversized file.
 */
export async function prepareDocumentBorderImage(
  file: File,
  orientation: 'landscape' | 'portrait',
  maxLongSide = 2400,
  quality = 0.9,
  transparent = false
): Promise<DocumentBorderImage> {
  const invalid = validateFrameFile(file);
  if (invalid) throw invalid;
  const isSvg = file.type === 'image/svg+xml' || /\.svg$/i.test(file.name);

  let srcUrl: string;
  if (isSvg) {
    const text = await file.text();
    if (!/<svg[\s>]/i.test(text)) throw new FrameUploadError('decode');
    srcUrl = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(text)))}`;
  } else {
    srcUrl = await readAsDataUrl(file);
  }

  let img: HTMLImageElement;
  try {
    img = await loadImage(srcUrl);
  } catch {
    throw new FrameUploadError('decode');
  }

  // An SVG without width/height has no natural size: assume A4-landscape proportions.
  const srcW = img.naturalWidth || img.width || (isSvg ? 2000 : 0);
  const srcH = img.naturalHeight || img.height || (isSvg ? 1414 : 0);
  if (!srcW || !srcH) throw new FrameUploadError('decode');

  const srcIsLandscape = srcW >= srcH;
  const rotate = srcIsLandscape !== (orientation === 'landscape');
  const scale = Math.min(1, (isSvg ? 1200 : maxLongSide) / Math.max(srcW, srcH));

  const render = (sc: number, flat: boolean) => {
    const drawW = Math.max(1, Math.round(srcW * sc));
    const drawH = Math.max(1, Math.round(srcH * sc));
    const outW = rotate ? drawH : drawW;
    const outH = rotate ? drawW : drawH;
    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    if (flat) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, outW, outH);
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (rotate) {
      ctx.translate(outW, 0);
      ctx.rotate(Math.PI / 2);
    }
    ctx.drawImage(img, 0, 0, drawW, drawH);
    return { canvas, ctx, outW, outH };
  };

  const measure = (ctx: CanvasRenderingContext2D, w: number, h: number): FrameInset | undefined => {
    try {
      return measureFrameInset(ctx.getImageData(0, 0, w, h));
    } catch {
      return undefined;
    }
  };

  if (isSvg) {
    // Measure on a white raster; the stored image stays the vector file.
    const { ctx, outW, outH } = render(scale, true);
    const inner = !transparent ? measure(ctx, outW, outH) : undefined;
    return {
      dataUrl: srcUrl,
      width: srcW,
      height: srcH,
      fileName: file.name,
      ...(rotate ? { rotate: true } : {}),
      ...(inner ? { inner } : {}),
    };
  }

  let sc = scale;
  for (let attempt = 0; attempt < 6; attempt++) {
    const { canvas, ctx, outW, outH } = render(sc, !transparent);
    const inner = !transparent ? measure(ctx, outW, outH) : undefined;
    const q = Math.max(0.6, quality - attempt * 0.1);
    const dataUrl = transparent ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', q);
    if (dataUrl.length <= FRAME_STORED_MAX_CHARS || attempt === 5) {
      return { dataUrl, width: outW, height: outH, fileName: file.name, ...(inner ? { inner } : {}) };
    }
    sc *= 0.8;
  }
  throw new FrameUploadError('size');
}

/**
 * Frame width per side, as fractions: from the centre of the image, walk outwards along a few
 * lines until the first non-white pixel (the innermost line of the frame) and keep the deepest.
 */
export function measureFrameInset(
  data: Pick<ImageData, 'data' | 'width' | 'height'>,
  threshold = 235
): FrameInset {
  const { width: W, height: H } = data;
  const lum = (x: number, y: number) => {
    const o = (y * W + x) * 4;
    return 0.299 * data.data[o] + 0.587 * data.data[o + 1] + 0.114 * data.data[o + 2];
  };
  const fractions = [0.2, 0.35, 0.5, 0.65, 0.8];
  const walk = (x0: number, y0: number, dx: number, dy: number): number => {
    let x = x0;
    let y = y0;
    let steps = 0;
    while (x >= 0 && y >= 0 && x < W && y < H) {
      if (lum(x, y) < threshold) return steps;
      x += dx;
      y += dy;
      steps += 1;
    }
    return steps;
  };
  const cx = Math.floor(W / 2);
  const cy = Math.floor(H / 2);
  let top = 0;
  let bottom = 0;
  let left = 0;
  let right = 0;
  for (const f of fractions) {
    const x = Math.floor(W * f);
    const y = Math.floor(H * f);
    top = Math.max(top, (cy - walk(x, cy, 0, -1)) / H);
    bottom = Math.max(bottom, 1 - (cy + walk(x, cy, 0, 1)) / H);
    left = Math.max(left, (cx - walk(cx, y, -1, 0)) / W);
    right = Math.max(right, 1 - (cx + walk(cx, y, 1, 0)) / W);
  }
  return { top, right, bottom, left };
}
