import type { SnapshotInput, SnapshotResult } from './snapshot';

export type { SnapshotInput, SnapshotResult };

// A 4:5 portrait: the shape feeds and stories show without cropping.
const WIDTH = 1080;
const HEIGHT = 1350;
const SERIF = 'Newsreader_400Regular, Georgia, serif';
const SANS = 'Inter, system-ui, sans-serif';

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Draws the verse on a canvas (the browser cannot capture a view), then shares or downloads the PNG. */
export async function shareSnapshot({ text, reference, filename }: SnapshotInput): Promise<SnapshotResult> {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) return 'unavailable';

  const size = text.length <= 70 ? 84 : text.length <= 140 ? 68 : text.length <= 220 ? 56 : 46;
  await document.fonts.load(`${size}px Newsreader_400Regular`).catch(() => {});

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.font = `${size}px ${SERIF}`;
  const lines = wrap(ctx, text, 840);
  const lineHeight = size * 1.32;
  const gap = 64;
  const blockHeight = lines.length * lineHeight + gap + 30;
  let y = (HEIGHT - blockHeight) / 2 + lineHeight / 2;

  ctx.fillStyle = '#141416';
  for (const line of lines) {
    ctx.fillText(line, WIDTH / 2, y);
    y += lineHeight;
  }

  ctx.font = `600 30px ${SANS}`;
  ctx.fillStyle = '#8A5A12';
  // Not every browser tracks letters on canvas; the image is fine without it.
  if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '4px';
  ctx.fillText(reference.toUpperCase(), WIDTH / 2, y - lineHeight / 2 + gap);

  if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '0px';
  ctx.font = `40px ${SERIF}`;
  ctx.fillStyle = '#9A9AA3';
  ctx.fillText('Selah', WIDTH / 2, HEIGHT - 96);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return 'unavailable';

  const file = new File([blob], filename, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'shared';
    } catch (error) {
      if ((error as Error).name === 'AbortError') return 'cancelled';
      // Sharing was refused (no user gesture, or an unsupported target): fall through to a download.
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'downloaded';
}
