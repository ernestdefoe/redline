import app from 'flarum/forum/app';
import Editor from './Editor';
import { flatten } from './render';

/** iOS Safari refuses larger canvases (about 16.7 million pixels): bigger pictures are scaled down first. */
const MAX_PIXELS = 16_000_000;

const TYPES: Record<string, [string, string]> = {
  'image/png': ['image/png', 'png'],
  'image/jpeg': ['image/jpeg', 'jpg'],
  'image/webp': ['image/webp', 'webp'],
};

export const EDITABLE = Object.keys(TYPES);

async function decode(source: Blob | HTMLImageElement): Promise<ImageBitmap> {
  const bitmap = await createImageBitmap(source, { imageOrientation: 'from-image' });
  const pixels = bitmap.width * bitmap.height;
  if (pixels <= MAX_PIXELS) return bitmap;

  const k = Math.sqrt(MAX_PIXELS / pixels);
  const smaller = await createImageBitmap(bitmap, {
    resizeWidth: Math.floor(bitmap.width * k),
    resizeHeight: Math.floor(bitmap.height * k),
    resizeQuality: 'high',
  });
  bitmap.close();
  return smaller;
}

function encode(canvas: HTMLCanvasElement, type: string): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('toBlob'))), type, 0.92));
}

function renamed(name: string, extension: string): string {
  const stem = name.replace(/\.[^.]*$/, '') || 'image';
  return `${stem}.${extension}`;
}

/**
 * Opens the editor on a picture and resolves with the edited picture as a new file, or null when
 * the member cancels. The file is drawn fresh from a canvas: it carries no EXIF, GPS or camera
 * data, and nothing under a cover or a blur.
 */
export default async function open(picture: Blob | HTMLImageElement, type: string, name: string, primary: string): Promise<File | null> {
  const [, extension] = TYPES[type] ?? TYPES['image/png'];
  const source = await decode(picture);
  const host = document.createElement('div');
  host.className = 'Redline-host';
  document.body.appendChild(host);
  document.documentElement.classList.add('Redline-open');

  try {
    const result = await new Promise<{ scene: import('./scene').Scene; base: HTMLCanvasElement } | null>((resolve) => {
      m.mount(host, {
        view: () =>
          m(Editor, {
            source,
            name,
            primary,
            onDone: (scene: import('./scene').Scene | null, base: HTMLCanvasElement | null) => resolve(scene && base ? { scene, base } : null),
          }),
      });
    });

    if (!result) return null;

    let out = await encode(flatten(result.base, result.scene, type === 'image/jpeg'), type);
    // Safari has no WebP encoder and quietly hands back a PNG.
    const real = TYPES[out.type] ? out.type : 'image/png';
    if (out.type !== real) out = new Blob([out], { type: real });

    const max = (app.forum.attribute<number>('redlineMaxSize') || 0) * 1024;
    if (max && out.size > max && real !== 'image/jpeg') {
      // A screenshot saved as PNG can outgrow the upload limit: JPEG says the same in far less.
      out = await encode(flatten(result.base, result.scene, true), 'image/jpeg');
    }

    return new File([out], renamed(name, TYPES[out.type]?.[1] ?? extension), { type: out.type });
  } finally {
    m.mount(host, null);
    host.remove();
    document.documentElement.classList.remove('Redline-open');
    source.close();
  }
}
