import AdmZip from 'adm-zip';
import crypto from 'crypto';

export interface CategorizedTraceResource {
  name: string;
  sha1: string;
  data: Buffer;
}

export interface CategorizedTraceEntry {
  name: string;
  data: Buffer;
}

export interface CategorizedTrace {
  resources: CategorizedTraceResource[];
  sources: CategorizedTraceEntry[];
  screencasts: CategorizedTraceEntry[];
  traces: CategorizedTraceEntry[];
  networks: CategorizedTraceEntry[];
  others: CategorizedTraceEntry[];
}

export class TraceExtractor {
  /**
   * Opens and decomposes a Playwright trace.zip file (from a file path or Buffer)
   * into categorized entries: resources/*, src/*, screencast videos, *.trace, *.network.
   */
  public static extractAndCategorize(zipSource: string | Buffer): CategorizedTrace {
    const zip = typeof zipSource === 'string' ? new AdmZip(zipSource) : new AdmZip(zipSource);
    const entries = zip.getEntries();

    const categorized: CategorizedTrace = {
      resources: [],
      sources: [],
      screencasts: [],
      traces: [],
      networks: [],
      others: [],
    };

    for (const entry of entries) {
      if (entry.isDirectory) {
        continue;
      }

      const rawName = entry.entryName;
      const normalizedName = rawName.replace(/\\/g, '/');
      const data = entry.getData();

      if (
        normalizedName.includes('screencast') ||
        normalizedName.endsWith('.webm') ||
        normalizedName.endsWith('.mp4') ||
        normalizedName.endsWith('.ogv')
      ) {
        categorized.screencasts.push({ name: normalizedName, data });
      } else if (normalizedName.startsWith('resources/')) {
        const baseName = normalizedName.slice('resources/'.length);
        const cleanSha1 = baseName.split('.')[0];
        const sha1 = /^[0-9a-f]{40}$/i.test(cleanSha1)
          ? cleanSha1.toLowerCase()
          : crypto.createHash('sha1').update(data).digest('hex');

        categorized.resources.push({
          name: normalizedName,
          sha1,
          data,
        });
      } else if (normalizedName.startsWith('src/')) {
        categorized.sources.push({ name: normalizedName, data });
      } else if (normalizedName.endsWith('.trace')) {
        categorized.traces.push({ name: normalizedName, data });
      } else if (normalizedName.endsWith('.network')) {
        categorized.networks.push({ name: normalizedName, data });
      } else {
        categorized.others.push({ name: normalizedName, data });
      }
    }

    return categorized;
  }
}
