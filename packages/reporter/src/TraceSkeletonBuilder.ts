import AdmZip from 'adm-zip';
import type { CategorizedTrace } from './TraceExtractor';

export class TraceSkeletonBuilder {
  /**
   * Filters out DOM frame snapshots from *.trace JSONL content in lightweight mode,
   * while preserving all user actions, context options, and execution events.
   */
  public static filterTraceEvents(
    traceContent: string | Buffer,
    mode: 'lightweight' | 'retain-dom' | string = 'lightweight'
  ): Buffer {
    const contentStr = Buffer.isBuffer(traceContent)
      ? traceContent.toString('utf8')
      : traceContent;

    if (mode === 'retain-dom') {
      return Buffer.isBuffer(traceContent) ? traceContent : Buffer.from(contentStr, 'utf8');
    }

    const lines = contentStr.split('\n');
    const filteredLines: string[] = [];

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      // Filter out frame snapshots in lightweight mode
      if (trimmed.includes('"type":"frame-snapshot"')) {
        continue;
      }

      filteredLines.push(trimmed);
    }

    return Buffer.from(filteredLines.join('\n') + (filteredLines.length > 0 ? '\n' : ''), 'utf8');
  }

  /**
   * Downsamples *.network JSONL log by merging consecutive duplicate HTTP polling requests.
   */
  public static downsampleNetworkLog(networkLogContent: string | Buffer): Buffer {
    const contentStr = Buffer.isBuffer(networkLogContent)
      ? networkLogContent.toString('utf8')
      : networkLogContent;

    const lines = contentStr.split('\n');
    const keptLines: string[] = [];
    let lastSignature = '';

    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      if (!trimmed) continue;

      let signature = '';
      try {
        const parsed = JSON.parse(trimmed);
        const req = parsed.snapshot?.request || parsed.request || parsed;
        const res = parsed.snapshot?.response || parsed.response;
        const method = req?.method || '';
        const url = req?.url || '';
        const status = res?.status ?? '';

        if (url) {
          signature = `${method} ${url} ${status}`;
        } else if (parsed.type) {
          signature = `${parsed.type} ${parsed.pageId || ''}`;
        } else {
          signature = trimmed;
        }
      } catch {
        signature = trimmed;
      }

      // Merge / collapse consecutive duplicate polling requests
      if (signature && signature === lastSignature) {
        continue;
      }

      lastSignature = signature;
      keptLines.push(trimmed);
    }

    return Buffer.from(keptLines.join('\n') + (keptLines.length > 0 ? '\n' : ''), 'utf8');
  }

  /**
   * Assembles a compact trace skeleton zip containing filtered trace events,
   * downsampled network logs, screencast videos, and source/stack entries.
   */
  public static createSkeletonZip(
    categorized: CategorizedTrace,
    mode: 'lightweight' | 'retain-dom' | string = 'lightweight',
    options?: { includeNetwork?: boolean; includeScreencast?: boolean; stripConsoleLogs?: boolean }
  ): Buffer {
    const zip = new AdmZip();
    const includeNetwork = options?.includeNetwork ?? true;
    const includeScreencast = options?.includeScreencast ?? true;
    const stripConsoleLogs = options?.stripConsoleLogs ?? false;

    // 1. Filter and add *.trace files
    for (const traceEntry of categorized.traces) {
      let filtered = this.filterTraceEvents(traceEntry.data, mode);
      if (stripConsoleLogs) {
        const lines = filtered.toString('utf8').split('\n');
        const strippedLines = lines.filter(l => {
          const t = l.trim();
          if (!t) return false;
          // Strip non-essential console / stdout / stderr / stdio events
          if (
            t.includes('"type":"console"') ||
            t.includes('"type":"stdio"') ||
            t.includes('"type":"stdout"') ||
            t.includes('"type":"stderr"') ||
            t.includes('"type":"log"')
          ) {
            return false;
          }
          return true;
        });
        filtered = Buffer.from(strippedLines.join('\n') + (strippedLines.length > 0 ? '\n' : ''), 'utf8');
      }
      zip.addFile(traceEntry.name, filtered);
    }

    // 2. Downsample and add *.network files (if not stripped)
    if (includeNetwork) {
      for (const networkEntry of categorized.networks) {
        const downsampled = this.downsampleNetworkLog(networkEntry.data);
        zip.addFile(networkEntry.name, downsampled);
      }
    }

    // 3. Add screencast videos (if not stripped)
    if (includeScreencast) {
      for (const screencast of categorized.screencasts) {
        zip.addFile(screencast.name, screencast.data);
      }
    }

    // 4. Add sources (src/*)
    for (const src of categorized.sources) {
      zip.addFile(src.name, src.data);
    }

    // 5. Add other entries (stacks, metadata, etc.)
    for (const other of categorized.others) {
      zip.addFile(other.name, other.data);
    }

    return zip.toBuffer();
  }
}
