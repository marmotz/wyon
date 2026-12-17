import { afterEach, describe, expect, it, vi } from 'vitest';
import { AVATAR_SIZE, toAvatarPng } from './avatar-image';

const stubCanvas = (blob: Blob | null = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' })) => {
  const drawImage = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage } as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) => cb(blob));
  return drawImage;
};
const stubBitmap = (width: number, height: number) => {
  const bitmap = { width, height, close: vi.fn() };
  vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue(bitmap));
  return bitmap;
};

describe('toAvatarPng', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('crops the largest centered square of a landscape image and scales it to 128x128', async () => {
    const bitmap = stubBitmap(400, 200);
    const drawImage = stubCanvas();
    const bytes = await toAvatarPng(new Blob(['x']));
    expect(drawImage).toHaveBeenCalledWith(bitmap, 100, 0, 200, 200, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
    expect([...bytes]).toEqual([1, 2, 3]);
    expect(bitmap.close).toHaveBeenCalled();
  });

  it('centers the crop of a portrait image', async () => {
    stubBitmap(100, 300);
    const drawImage = stubCanvas();
    await toAvatarPng(new Blob(['x']));
    expect(drawImage.mock.calls[0]!.slice(1, 5)).toEqual([0, 100, 100, 100]);
  });

  it('rejects a file that cannot be decoded', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new Error('bad image')));
    await expect(toAvatarPng(new Blob(['nope']))).rejects.toThrow('bad image');
  });

  it('rejects when the PNG cannot be encoded, and still releases the bitmap', async () => {
    const bitmap = stubBitmap(10, 10);
    stubCanvas(null);
    await expect(toAvatarPng(new Blob(['x']))).rejects.toThrow();
    expect(bitmap.close).toHaveBeenCalled();
  });
});
