import { useState, useEffect, useRef } from 'react';

type QueryResource = (sha1: string) => Promise<[Uint8Array | null, string | null]>;

function getImageMime(data: Uint8Array): string {
  if (data.length >= 4 && data[0] === 0x89 && data[1] === 0x50 && data[2] === 0x4E && data[3] === 0x47) {
    return 'image/png';
  }
  if (data.length >= 3 && data[0] === 0xFF && data[1] === 0xD8 && data[2] === 0xFF) {
    return 'image/jpeg';
  }
  if (
    data.length >= 12 &&
    data[0] === 0x52 && data[1] === 0x49 && data[2] === 0x46 && data[3] === 0x46 &&
    data[8] === 0x57 && data[9] === 0x45 && data[10] === 0x42 && data[11] === 0x50
  ) {
    return 'image/webp';
  }
  return 'image/jpeg';
}

function findDataInZip(zip: Record<string, Uint8Array>, keys: string[]): Uint8Array | undefined {
  for (const rawKey of keys) {
    if (!rawKey) continue;
    const norm = rawKey.replace(/\\/g, '/');
    const bare = norm.replace(/^resources\//, '').replace(/^screencast\//, '');
    const candidates = [
      norm,
      bare,
      `screencast/${bare}`,
      `resources/${bare}`,
      `resources/${norm}`,
      `resources/screencast/${bare}`,
    ];
    for (const cand of candidates) {
      if (zip[cand]) return zip[cand];
    }
  }
  return undefined;
}

function getFrameKeys(frame: { sha1?: string; file?: string; _file?: string }): string[] {
  const keys = new Set<string>();
  for (const val of [frame.sha1, frame.file, frame._file]) {
    if (val) {
      const norm = val.replace(/\\/g, '/');
      keys.add(norm);
      const bare = norm.replace(/^resources\//, '').replace(/^screencast\//, '');
      keys.add(bare);
    }
  }
  return Array.from(keys);
}

function registerUrls(
  target: Record<string, string>,
  keys: string[],
  url: string,
) {
  for (const k of keys) {
    target[k] = url;
    const bare = k.replace(/^resources\//, '').replace(/^screencast\//, '');
    target[bare] = url;
    target[`screencast/${bare}`] = url;
    target[`resources/${bare}`] = url;
  }
}

/**
 * Lazily resolves screencast frame sha1s / filenames → Object URLs.
 *
 * Priority order:
 * 1. Already in the zip (synchronous, zero cost) — checks screencast/, resources/, or root paths.
 * 2. queryResource (live SQLite query) — async, loads on demand.
 *
 * Object URLs are revoked on unmount to prevent memory leaks.
 */
export function useScreencastUrls(
  screencastFrames: { sha1?: string; file?: string; _file?: string; timestamp: number }[],
  zip: Record<string, Uint8Array>,
  queryResource?: QueryResource,
): Record<string, string> {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const revokeRef = useRef<string[]>([]);

  useEffect(() => {
    const nextUrls: Record<string, string> = {};

    // Pass 1: resolve from zip synchronously (free)
    for (const frame of screencastFrames) {
      const keys = getFrameKeys(frame);
      const data = findDataInZip(zip, keys);
      if (!data) continue;
      const mime = getImageMime(data);
      const blob = new Blob([data as unknown as BlobPart], { type: mime });
      const url = URL.createObjectURL(blob);
      revokeRef.current.push(url);
      registerUrls(nextUrls, keys, url);
    }

    // Collect frames that need async fetch
    const unresolved: { frame: any; keys: string[] }[] = [];
    for (const frame of screencastFrames) {
      const keys = getFrameKeys(frame);
      const isResolved = keys.some(k => nextUrls[k]);
      if (!isResolved && keys.length > 0) {
        unresolved.push({ frame, keys });
      }
    }

    // Publish synchronous results immediately
    if (Object.keys(nextUrls).length > 0) {
      setUrls(prev => ({ ...prev, ...nextUrls }));
    }

    // Pass 2: async fetch remaining via queryResource
    if (unresolved.length === 0 || !queryResource) return;

    let cancelled = false;
    const fetchPending = async () => {
      for (const item of unresolved) {
        if (cancelled) return;
        let data: Uint8Array | null = null;
        for (const k of item.keys) {
          const bare = k.replace(/^resources\//, '').replace(/^screencast\//, '');
          const candidates = [k, bare, `screencast/${bare}`, `resources/${bare}`];
          for (const cand of candidates) {
            const [res] = await queryResource(cand);
            if (res) {
              data = res;
              break;
            }
          }
          if (data) break;
        }

        if (cancelled || !data) continue;
        const mime = getImageMime(data);
        const blob = new Blob([data as unknown as BlobPart], { type: mime });
        const url = URL.createObjectURL(blob);
        revokeRef.current.push(url);
        const batch: Record<string, string> = {};
        registerUrls(batch, item.keys, url);
        setUrls(prev => ({ ...prev, ...batch }));
      }
    };

    fetchPending();

    return () => { cancelled = true; };
  }, [screencastFrames, zip, queryResource]);

  // Revoke all object URLs on unmount
  useEffect(() => {
    const toRevoke = revokeRef.current;
    return () => { toRevoke.forEach(url => URL.revokeObjectURL(url)); };
  }, []);

  return urls;
}
