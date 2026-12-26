import { useState, useEffect, useRef } from 'react';
import { calculateSha1 } from '../utils/sha1';

// ── Path normalization ──────────────────────────────────────────────────────

const normalizePath = (filePath: string): string => {
  const projectRoot = window.__OFFLINE_REPORT_STATE__?.projectRoot || '';
  const normalized = filePath.replace(/\\/g, '/');
  if (!projectRoot) return normalized;

  const root = projectRoot.replace(/\\/g, '/');
  if (normalized.startsWith(root)) return normalized.substring(root.length).replace(/^\//, '');
  if (normalized.includes(root)) return normalized.split(root).pop()!.replace(/^\//, '');
  return normalized;
};

// ── Hook ───────────────────────────────────────────────────────────────────

export const useSourceFrame = (
  selectedAction: any,
  sourceFiles: Record<string, string>,
  queryResource?: (sha1: string) => Promise<[Uint8Array | null, string | null]>,
) => {
  const [activeFileHash, setActiveFileHash] = useState<string | null>(null);
  const [activeFilePath, setActiveFilePath] = useState<string | null>(null);
  const [activeLine, setActiveLine] = useState<number | null>(null);
  const [asyncCode, setAsyncCode] = useState<string | null>(null);
  const [selectedFrameIndex, setSelectedFrameIndex] = useState<number>(0);
  const activeLineRef = useRef<HTMLDivElement>(null);

  // Reset frame index to first non-node_modules frame when action changes
  useEffect(() => {
    if (!selectedAction?.stack?.length) { setSelectedFrameIndex(0); return; }
    const defaultIndex = selectedAction.stack.findIndex((f: any) => f.file && !f.file.includes('node_modules'));
    setSelectedFrameIndex(defaultIndex >= 0 ? defaultIndex : 0);
  }, [selectedAction]);

  // Resolve selected frame → file hash + async load if not in zip
  useEffect(() => {
    let isMounted = true;

    const clearState = () => {
      if (!isMounted) return;
      setActiveFileHash(null);
      setActiveFilePath(null);
      setActiveLine(null);
      setAsyncCode(null);
    };

    const resolveSource = async () => {
      const stack = selectedAction?.stack;
      if (!stack?.length || selectedFrameIndex < 0 || selectedFrameIndex >= stack.length) { clearState(); return; }

      const frame = stack[selectedFrameIndex];
      if (!frame?.file) { clearState(); return; }

      try {
        const hashHex = calculateSha1(normalizePath(frame.file));
        if (!isMounted) return;

        setActiveFileHash(hashHex);
        setActiveFilePath(frame.file);
        setActiveLine(frame.line);

        if (!sourceFiles[hashHex] && queryResource) {
          queryResource(`src@${hashHex}.txt`).then(([data]) => {
            if (data && isMounted) setAsyncCode(new TextDecoder().decode(data));
          }).catch(console.error);
        } else {
          setAsyncCode(null);
        }
      } catch (err) {
        console.error('Failed to hash source file path', err);
      }
    };

    resolveSource();
    return () => { isMounted = false; };
  }, [selectedAction, selectedFrameIndex, sourceFiles, queryResource]);

  // Auto-scroll to active line
  useEffect(() => {
    activeLineRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [activeLine, activeFileHash]);

  const code = (activeFileHash ? sourceFiles[activeFileHash] : null) || asyncCode;

  return { activeFileHash, activeFilePath, activeLine, selectedFrameIndex, setSelectedFrameIndex, code, activeLineRef };
};
