import { useMemo } from 'react';

export interface TraceEvent {
  type: string;
  [key: string]: any;
}

export const stripAnsi = (str: string) => {
  return str ? str.replace(/\x1B\[[0-9;]*m/g, '') : '';
};

// --- Helper Functions ---

function parseStacksData(data: Uint8Array) {
  const stacksData = { files: [] as string[], stacks: new Map<string, any[]>() };
  try {
    const text = new TextDecoder().decode(data);
    const lines = text.split('\n').filter(Boolean);
    for (const line of lines) {
      const parsed = JSON.parse(line);
      if (parsed.files) {
        stacksData.files = parsed.files;
      }
      if (parsed.stacks) {
        for (const [callIdRaw, frames] of parsed.stacks) {
          const callIdStr = `call@${callIdRaw}`;
          stacksData.stacks.set(callIdStr, frames.map((f: any) => ({
            file: stacksData.files[f[0]],
            line: f[1],
            column: f[2],
            function: f[3]
          })));
        }
      }
    }
  } catch (e) {
    console.error('Error parsing stacks data', e);
  }
  return stacksData;
}

// Helper to extract the resource hash/filename across Playwright versions
const resolveResourceSha1 = (data: any): string | null => {
  if (!data) return null;
  if (data._sha1) return data._sha1;
  if (data._file) return data._file.replace(/^resources\//, '');
  return null;
};

function parseNetworkFile(data: Uint8Array) {
  const networkData: any[] = [];
  const text = new TextDecoder().decode(data);
  const lines = text.split('\n').filter(Boolean);
  
  for (const l of lines) {
    try { 
      const e = JSON.parse(l);
      if (e.type === 'resource-snapshot' && e.snapshot) {
        networkData.push({
          type: e.snapshot.response?.content?.mimeType || 'network',
          method: e.snapshot.request?.method || '-',
          status: e.snapshot.response?.status || '-',
          statusText: e.snapshot.response?.statusText || '',
          url: e.snapshot.request?.url || '-',
          timestamp: e.snapshot.startedDateTime || 0,
          duration: e.snapshot.time ? `${Math.round(e.snapshot.time)}ms` : '-',
          size: e.snapshot.response?.content?.size ? `${Math.round(e.snapshot.response.content.size / 1024 * 10) / 10}K` : '-',
          requestHeaders: e.snapshot.request?.headers || [],
          responseHeaders: e.snapshot.response?.headers || [],
          requestBody: e.snapshot.request?.postData?.text || null,
          requestBodySha1: resolveResourceSha1(e.snapshot.request?.postData),
          responseBodySha1: resolveResourceSha1(e.snapshot.response?.content),
          responseMimeType: e.snapshot.response?.content?.mimeType || null,
          _monotonicTime: e.snapshot._monotonicTime || 0,
        });
      } else {
        networkData.push(e);
      }
    } catch (err) {
      // ignore invalid json lines
    }
  }
  return networkData;
}

export interface ParsedAction {
  callId?: string;
  parentId?: string;
  apiName: string;
  params?: any;
  startTime: number;
  endTime: number;
  error?: any;
  result?: any;
  stack?: any[];
  children: ParsedAction[];
}

export interface ParsedConsoleLog {
  type: string;
  renderText: string;
  time: number;
  location?: any;
  [key: string]: any;
}

function parseConsoleLog(e: TraceEvent): ParsedConsoleLog {
  if (e.type === 'stdout' || e.type === 'stderr') {
    const text = e.text || (e.base64 ? atob(e.base64) : '') || '';
    return {
      ...e,
      type: e.type === 'stderr' ? 'error' : 'log',
      renderText: text.trim(),
      time: e.timestamp ?? 0,
      location: null,
    };
  }
  const messageType = e.messageType || (e.type !== 'console' ? e.type : 'log');
  const text = e.text || e.message || e.args?.map((a: any) => a.preview ?? a).join(' ') || '';
  return {
    ...e,
    type: messageType,
    renderText: text,
    time: e.time ?? e.timestamp ?? 0,
    location: e.location || null,
  };
}

function parseBeforeAction(e: TraceEvent, stacksData: any): ParsedAction | null {
  // Filter orphan APIRequestContext.fetch library calls (they are viewed in the Network tab)
  if (e.class === 'APIRequestContext' || (e.method === 'fetch' && !e.parentId)) {
    return null;
  }
  return {
    callId: e.callId,
    parentId: e.parentId || e.parentCallId,
    apiName: stripAnsi(e.title || `${e.class}.${e.method}`),
    params: e.params,
    startTime: e.startTime,
    endTime: e.startTime,
    error: null,
    result: null,
    stack: stacksData.stacks.get(e.callId) || e.stack || [],
    children: [],
  };
}

function processTraceEvents(traceData: string, stacksData: any) {
  const lines = traceData.split('\n').filter(Boolean);
  const events: TraceEvent[] = lines.map(l => {
    try {
      return JSON.parse(l);
    } catch {
      return null;
    }
  }).filter(Boolean);

  const callMap = new Map<string, ParsedAction>();
  const parsedActions: ParsedAction[] = [];
  const parsedScreencastFrames: any[] = [];
  const parsedConsoleLogs: ParsedConsoleLog[] = [];
  let traceWallTime = 0;

  for (const e of events) {
    if (e.type === 'context-options' && e.wallTime) {
      traceWallTime = e.wallTime;
    }

    switch (e.type) {
      case 'screencast-frame': {
        const frameKey = e.sha1 || e.file || e._file || '';
        parsedScreencastFrames.push({
          ...e,
          sha1: frameKey,
          file: e.file || e._file || e.sha1 || '',
        });
        break;
      }
      case 'console':
      case 'log':
      case 'stdout':
      case 'stderr':
        parsedConsoleLogs.push(parseConsoleLog(e));
        break;
      case 'page-error':
      case 'pageerror':
      case 'error':
        parsedConsoleLogs.push({
          ...e,
          type: 'error',
          renderText: e.error?.message || e.error?.stack || e.text || e.message || 'Page Error',
          time: e.time ?? e.timestamp ?? 0,
          location: e.location || null,
        });
        break;
      case 'before': {
        const action = parseBeforeAction(e, stacksData);
        if (!action) break;
        if (e.callId) callMap.set(e.callId, action);
        parsedActions.push(action);
        break;
      }
      case 'after': {
        const action = e.callId ? callMap.get(e.callId) : null;
        if (!action) break;
        action.endTime = e.endTime;
        if (e.error) action.error = e.error;
        if (e.result) action.result = e.result;
        break;
      }
      case 'action':
        parsedActions.push({
          apiName: stripAnsi(e.apiName),
          startTime: e.startTime,
          endTime: e.endTime,
          params: e.params,
          error: e.error,
          stack: stacksData.stacks.get(e.callId) || e.stack || [],
          children: []
        });
        break;
      default:
        break;
    }
  }

  parsedActions.sort((a, b) => a.startTime - b.startTime);

  const actionTreeRoots: ParsedAction[] = [];
  for (const a of parsedActions) {
    if (a.parentId && callMap.has(a.parentId)) {
      callMap.get(a.parentId)!.children.push(a);
      continue;
    }
    actionTreeRoots.push(a);
  }

  return { parsedActions, actionTreeRoots, parsedScreencastFrames, parsedConsoleLogs, traceWallTime };
}

// --- Main Hook ---

export const useTraceParser = (zip: Record<string, Uint8Array>) => {
  const { actions, actionTreeRoots, screencastFrames, consoleLogs, networkEvents, sourceFiles, traceStartTime, traceDuration } = useMemo(() => {
    let traceData = '';
    let networkData: any[] = [];
    let stacksData = { files: [] as string[], stacks: new Map<string, any[]>() };
    const sourceFiles: Record<string, string> = {};

    // 1. Unpack raw files from zip
    for (const [name, data] of Object.entries(zip)) {
      if (name.endsWith('.trace')) {
        traceData += new TextDecoder().decode(data) + '\n';
      } else if (name.endsWith('.stacks')) {
        const parsed = parseStacksData(data);
        stacksData.files.push(...parsed.files);
        for (const [callId, frames] of parsed.stacks.entries()) {
          stacksData.stacks.set(callId, frames);
        }
      } else if (name.endsWith('.network')) {
        networkData = networkData.concat(parseNetworkFile(data));
      } else if (name.startsWith('resources/src@')) {
        const sha1 = name.replace('resources/src@', '').replace('.txt', '');
        sourceFiles[sha1] = new TextDecoder().decode(data);
      } else if (name.startsWith('src/')) {
        const sha1 = name.replace(/^src\//, '').replace(/\.[^.]+$/, '');
        sourceFiles[sha1] = new TextDecoder().decode(data);
      }
    }

    // 2. Process Trace Events
    const { parsedActions, actionTreeRoots, parsedScreencastFrames, parsedConsoleLogs, traceWallTime } = processTraceEvents(traceData, stacksData);

    // 3. Normalize & Sort Network Data
    networkData.forEach((evt, i) => {
      if (!evt.id) {
        evt.id = `net-${i}`;
      }
      if (!evt._monotonicTime && traceWallTime) {
        const rawTime = typeof evt.timestamp === 'string' ? new Date(evt.timestamp).getTime() : evt.timestamp || 0;
        if (rawTime > traceWallTime) {
          evt._monotonicTime = rawTime - traceWallTime;
        }
      }
    });

    networkData.sort((a, b) => {
      const timeA = a._monotonicTime || (typeof a.timestamp === 'string' ? new Date(a.timestamp).getTime() : a.timestamp) || 0;
      const timeB = b._monotonicTime || (typeof b.timestamp === 'string' ? new Date(b.timestamp).getTime() : b.timestamp) || 0;
      return timeA - timeB;
    });

    // 4. Calculate Trace Duration
    let traceStartTime = Number.MAX_SAFE_INTEGER;
    let traceEndTime = 0;

    for (const a of parsedActions) {
      if (a.startTime < traceStartTime) traceStartTime = a.startTime;
      if (a.endTime > traceEndTime) traceEndTime = a.endTime;
    }
    for (const f of parsedScreencastFrames) {
      if (f.timestamp < traceStartTime) traceStartTime = f.timestamp;
      if (f.timestamp > traceEndTime) traceEndTime = f.timestamp;
    }

    if (traceStartTime === Number.MAX_SAFE_INTEGER) traceStartTime = 0;
    const traceDuration = Math.max(0, traceEndTime - traceStartTime);

    return { 
      actions: parsedActions,
      actionTreeRoots, 
      screencastFrames: parsedScreencastFrames,
      consoleLogs: parsedConsoleLogs,
      networkEvents: networkData,
      sourceFiles,
      traceStartTime,
      traceDuration,
    };
  }, [zip]);

  return { 
    actions,
    actionTreeRoots, 
    screencastFrames, 
    consoleLogs, 
    networkEvents, 
    sourceFiles, 
    traceStartTime,
    traceDuration,
  };
};
