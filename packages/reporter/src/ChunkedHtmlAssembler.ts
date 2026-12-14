import zlib from 'zlib';

export interface OfflineReportState {
  version: string;
  createdAt: string;
  totalChunks: number;
  compressedSize: number;
  uncompressedSize: number;
  chunkPrefix: string;
  [key: string]: unknown;
}

export class ChunkedHtmlAssembler {
  public static readonly DEFAULT_CHUNK_SIZE = 2 * 1024 * 1024; // 2MB Base64 characters

  /**
   * Compresses SQLite database buffer using zlib.createGzip({ level: 9 }).
   */
  public static async compressDatabase(dbBuffer: Buffer): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const gzip = zlib.createGzip({ level: 9 });
      const chunks: Buffer[] = [];
      gzip.on('data', (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
      gzip.on('error', reject);
      gzip.on('end', () => resolve(Buffer.concat(chunks)));
      gzip.end(dbBuffer);
    });
  }

  /**
   * Slices compressed buffer into Base64 chunk strings of given size (default: 2MB).
   */
  public static createBase64Chunks(
    compressedBuffer: Buffer,
    chunkSize: number = this.DEFAULT_CHUNK_SIZE
  ): string[] {
    const base64Str = compressedBuffer.toString('base64');
    const chunks: string[] = [];
    for (let i = 0; i < base64Str.length; i += chunkSize) {
      chunks.push(base64Str.slice(i, i + chunkSize));
    }
    return chunks;
  }

  /**
   * Generates HTML template elements: <template id="orf-chunk-*">...base64...</template>
   */
  public static generateChunkTemplates(chunks: string[]): string {
    return chunks
      .map((chunk, index) => `<template id="orf-chunk-${index}">${chunk}</template>`)
      .join('\n');
  }

  /**
   * Generates window.__OFFLINE_REPORT_STATE__ script block for injection into HTML <head>.
   */
  public static generateStateScript(state: OfflineReportState): string {
    return `<script>window.__OFFLINE_REPORT_STATE__ = ${JSON.stringify(state, null, 2)};</script>`;
  }

  /**
   * Assembles a self-contained offline HTML report document by injecting
   * window.__OFFLINE_REPORT_STATE__ and chunked <template id="orf-chunk-*"> elements.
   */
  public static assembleHtml(params: {
    uiTemplate?: string;
    compressedDb: Buffer;
    uncompressedSize: number;
    metadata?: Record<string, unknown>;
    chunkSize?: number;
  }): string {
    const {
      uiTemplate = '<!DOCTYPE html>\n<html>\n<head>\n  <meta charset="UTF-8">\n  <title>Playwright Offline Report</title>\n</head>\n<body>\n  <div id="root"></div>\n</body>\n</html>',
      compressedDb,
      uncompressedSize,
      metadata = {},
      chunkSize = this.DEFAULT_CHUNK_SIZE,
    } = params;

    const chunks = this.createBase64Chunks(compressedDb, chunkSize);
    const chunkTemplates = this.generateChunkTemplates(chunks);

    const state: OfflineReportState = {
      version: '1.0.0',
      createdAt: new Date().toISOString(),
      totalChunks: chunks.length,
      compressedSize: compressedDb.length,
      uncompressedSize,
      chunkPrefix: 'orf-chunk-',
      ...metadata,
    };

    const stateScript = this.generateStateScript(state);

    if (uiTemplate.includes('</head>')) {
      const withState = uiTemplate.replace('</head>', `  ${stateScript}\n</head>`);
      if (withState.includes('</body>')) {
        return withState.replace('</body>', `  ${chunkTemplates}\n</body>`);
      }
      return `${withState}\n${chunkTemplates}`;
    }

    return `${stateScript}\n${chunkTemplates}\n${uiTemplate}`;
  }
}
