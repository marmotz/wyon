/** Side, in pixels, of the stored avatar thumbnail. */
export const AVATAR_SIZE = 128;

/**
 * Turns an image file into a square PNG thumbnail: the largest centered square of the image, scaled to
 * {@link AVATAR_SIZE}. Rejects when the file is not a readable image.
 */
export async function toAvatarPng(file: Blob): Promise<Uint8Array> {
  const bitmap = await createImageBitmap(file);
  try {
    const side = Math.min(bitmap.width, bitmap.height);
    if (side <= 0) {
      throw new Error('empty image');
    }
    const canvas = document.createElement('canvas');
    canvas.width = AVATAR_SIZE;
    canvas.height = AVATAR_SIZE;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('canvas unavailable');
    }
    context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
    const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!png) {
      throw new Error('png encoding failed');
    }
    return new Uint8Array(await png.arrayBuffer());
  } finally {
    bitmap.close();
  }
}
