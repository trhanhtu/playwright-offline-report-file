export class MediaOptimizer {
  private static sharpInstance: any = null;
  private static initAttempted = false;

  public static async init() {
    if (this.initAttempted) return;
    this.initAttempted = true;
    try {
      this.sharpInstance = (await import('sharp')).default;
    } catch (err) {
      console.warn('[OfflineReporter] Sharp failed to load. Graceful fallback: Images will not be converted to WebP.', err);
    }
  }

  public static isImage(buffer: Buffer): boolean {
    if (!buffer || buffer.length < 3) return false;
    // PNG: 89 50 4E 47
    if (buffer.length >= 4 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4E && buffer[3] === 0x47) {
      return true;
    }
    // JPEG: FF D8 FF
    if (buffer[0] === 0xFF && buffer[1] === 0xD8 && buffer[2] === 0xFF) {
      return true;
    }
    // WebP: RIFF....WEBP
    if (buffer.length >= 12 &&
        buffer.toString('ascii', 0, 4) === 'RIFF' &&
        buffer.toString('ascii', 8, 12) === 'WEBP') {
      return true;
    }
    // GIF: 47 49 46 ("GIF")
    if (buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46) {
      return true;
    }
    // SVG: <svg or <?xml ... <svg
    if (buffer.length >= 4) {
      const head = buffer.subarray(0, Math.min(buffer.length, 256)).toString('utf8').trim().toLowerCase();
      if (head.startsWith('<svg') || (head.startsWith('<?xml') && head.includes('<svg'))) {
        return true;
      }
    }
    return false;
  }

  public static async convertToWebP(buffer: Buffer): Promise<{ buffer: Buffer, mime: string }> {
    const currentMime = this.getMimeType(buffer);

    // If it's already WebP, SVG, or GIF, avoid unnecessary recompression
    if (currentMime === 'image/webp' || currentMime === 'image/svg+xml' || currentMime === 'image/gif') {
      return { buffer, mime: currentMime };
    }

    // If sharp is not loaded or the buffer is not an image, return the original with resolved mime
    if (!this.sharpInstance || !this.isImage(buffer)) {
      return { buffer, mime: currentMime };
    }

    try {
      const converted = await this.sharpInstance(buffer)
        .webp({ quality: 65 })
        .toBuffer();
      return { buffer: converted, mime: 'image/webp' };
    } catch (err) {
      console.warn('[OfflineReporter] Failed to convert image to WebP, falling back to original.', err);
      return { buffer, mime: currentMime };
    }
  }

  public static getMimeType(buffer: Buffer): string {
    if (!buffer || buffer.length < 3) return 'application/octet-stream';

    // WebP: RIFF....WEBP
    if (buffer.length >= 12 &&
        buffer.toString('ascii', 0, 4) === 'RIFF' &&
        buffer.toString('ascii', 8, 12) === 'WEBP') {
      return 'image/webp';
    }

    // PNG: 89 50 4E 47
    if (buffer.length >= 4 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4E && buffer[3] === 0x47) {
      return 'image/png';
    }

    // JPEG: FF D8 FF
    if (buffer[0] === 0xFF && buffer[1] === 0xD8 && buffer[2] === 0xFF) {
      return 'image/jpeg';
    }

    // GIF: 47 49 46 ("GIF")
    if (buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46) {
      return 'image/gif';
    }

    // SVG
    if (buffer.length >= 4) {
      const head = buffer.subarray(0, Math.min(buffer.length, 256)).toString('utf8').trim().toLowerCase();
      if (head.startsWith('<svg') || (head.startsWith('<?xml') && head.includes('<svg'))) {
        return 'image/svg+xml';
      }
    }

    return 'application/octet-stream';
  }
}
