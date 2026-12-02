import { useState } from 'react';

// --- Small Helper Functions ---

const downloadBlob = (content: string, filename: string) => {
  const blob = new Blob([content], { type: 'application/javascript' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

export const isPollingLoop = (currentEvt: any, previousEvt: any): boolean => {
  if (!previousEvt) return false;
  if (currentEvt.method !== previousEvt.method) return false;
  
  const currentUrl = currentEvt.url.split('?')[0];
  const previousUrl = previousEvt.url.split('?')[0];
  return currentUrl === previousUrl;
};

export const extractHeaders = (headers?: { name: string; value: string }[]): string => {
  if (!headers || headers.length === 0) return '{}';
  const headerObj = headers.reduce((acc, h) => {
    acc[h.name] = h.value;
    return acc;
  }, {} as Record<string, string>);
  return JSON.stringify(headerObj, null, 4);
};

export const formatFetchRequest = (evt: any, bodyContent: string | null): string => {
  const headers = extractHeaders(evt.requestHeaders);
  const isLargePayload = !bodyContent && evt.requestBodySha1;

  let script = `\n// Request to ${evt.url}\n`;
  const reqId = String(evt._monotonicTime || Date.now()).replace(/\./g, '_');
  script += `const req_${reqId} = await fetch(${JSON.stringify(evt.url)}, {\n`;
  script += `    method: "${evt.method}",\n`;
  script += `    headers: ${headers.replace(/\n/g, '\n    ')}`;
  
  if (isLargePayload) {
    script += `,\n    // WARNING: Payload exceeded 5MB limit or was missing. Attach body manually.\n`;
    script += `    // body: "..."\n`;
  } else if (bodyContent && evt.method !== 'GET' && evt.method !== 'HEAD') {
    script += `,\n    body: ${JSON.stringify(bodyContent)}\n`;
  } else {
    script += `\n`;
  }
  
  script += `});\n`;
  return script;
};

export const formatPlaywrightRequest = (evt: any, bodyContent: string | null): string => {
  const method = (evt.method || 'get').toLowerCase();
  const headers = extractHeaders(evt.requestHeaders);

  let script = `\n// Playwright API Request to ${evt.url}\n`;
  script += `const res_${String(evt.id || Date.now()).replace(/[^a-zA-Z0-9_]/g, '_')} = await request.${method}(${JSON.stringify(evt.url)}, {\n`;
  script += `  headers: ${headers.replace(/\n/g, '\n  ')}`;

  if (bodyContent && evt.method !== 'GET' && evt.method !== 'HEAD') {
    try {
      const parsed = JSON.parse(bodyContent);
      script += `,\n  data: ${JSON.stringify(parsed, null, 2).replace(/\n/g, '\n  ')}\n`;
    } catch {
      script += `,\n  data: ${JSON.stringify(bodyContent)}\n`;
    }
  } else {
    script += `\n`;
  }

  script += `});\n`;
  return script;
};

export const formatCurlRequest = (evt: any, bodyContent: string | null): string => {
  let curl = `curl '${evt.url}' \\\n`;
  if (evt.method && evt.method !== 'GET') curl += `  -X '${evt.method}' \\\n`;
  (evt.requestHeaders || []).forEach((h: { name: string; value: string }) => {
    curl += `  -H '${h.name}: ${h.value.replace(/'/g, "'\\''")}' \\\n`;
  });
  if (bodyContent && evt.method !== 'GET' && evt.method !== 'HEAD') {
    curl += `  --data-raw '${bodyContent.replace(/'/g, "'\\''")}' `;
  }
  return curl.endsWith(' \\\n') ? curl.slice(0, -3) : curl;
};

const getEventTime = (evt: any): number => {
  return evt._monotonicTime || (typeof evt.timestamp === 'string' ? new Date(evt.timestamp).getTime() : evt.timestamp) || 0;
};

// --- Custom Hook ---

export const useNetworkScriptGenerator = (
  queryResource?: (sha1: string) => Promise<[Uint8Array | null, string | null]>
) => {
  const [isGenerating, setIsGenerating] = useState(false);

  const fetchBodySafe = async (sha1: string | null, sizeInfo: string): Promise<string | null> => {
    if (!sha1 || !queryResource) return null;
    
    // Size check (size format is usually "123K" or "5M" or bytes)
    if (sizeInfo.includes('M')) {
      const mb = parseFloat(sizeInfo.replace('M', ''));
      if (mb > 5) return null; // Guard: skip > 5MB
    }

    const [buffer] = await queryResource(sha1);
    if (!buffer) return null;

    try {
      return new TextDecoder().decode(buffer);
    } catch {
      return null;
    }
  };

  const generateScript = async (
    filteredEvents: any[], 
    actions: any[] = [], 
    targetType: 'fetch' | 'playwright' = 'fetch'
  ) => {
    setIsGenerating(true);
    
    // Yield to allow UI to render spinner
    await new Promise(r => setTimeout(r, 10));

    try {
      let scriptContent = '';
      if (targetType === 'playwright') {
        scriptContent += `import { test, expect } from '@playwright/test';\n\n`;
        scriptContent += `test('replayed trace network flow', async ({ request }) => {\n`;
        scriptContent += `  console.log("Starting Playwright network replay...");\n`;
      } else {
        scriptContent += `import { setTimeout } from 'node:timers/promises';\n\n`;
        scriptContent += `async function replayTrace() {\n`;
        scriptContent += `  console.log("Starting network replay...");\n`;
      }

      let previousEvt: any = null;
      let actionIndex = 0;

      for (const evt of filteredEvents) {
        const evtTime = getEventTime(evt);

        // Interleave Actions (UI Steps) chronologically
        while (actionIndex < actions.length) {
          const action = actions[actionIndex];
          if (action.startTime > evtTime) break; // Action happens after this network request
          
          scriptContent += `\n  // ==========================================\n`;
          scriptContent += `  // UI STEP: ${action.apiName}\n`;
          scriptContent += `  // ==========================================\n`;
          scriptContent += `  console.log(${JSON.stringify(`--- Action: ${action.apiName} ---`)});\n`;
          actionIndex++;
        }

        // Deduplicate polling
        if (isPollingLoop(evt, previousEvt)) {
          previousEvt = evt;
          continue; // Guard: skip identical consecutive request
        }

        // Fetch DB body if needed
        const bodyContent = evt.requestBody || await fetchBodySafe(evt.requestBodySha1, evt.size || '');

        // Format and append
        const formattedCode = targetType === 'playwright' 
          ? formatPlaywrightRequest(evt, bodyContent)
          : formatFetchRequest(evt, bodyContent);
          
        scriptContent += formattedCode.split('\n').map(l => l ? `  ${l}` : '').join('\n');
        
        if (targetType === 'fetch') {
          scriptContent += `  await setTimeout(500); // Simulated delay\n`;
        }

        previousEvt = evt;

        // CRITICAL: Yield to main thread to prevent UI freezing
        await new Promise(r => setTimeout(r, 0));
      }

      if (targetType === 'playwright') {
        scriptContent += `\n  console.log("Playwright replay complete.");\n`;
        scriptContent += `});\n`;
      } else {
        scriptContent += `\n  console.log("Replay complete.");\n`;
        scriptContent += `}\n\n`;
        scriptContent += `replayTrace().catch(console.error);\n`;
      }

      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const ext = targetType === 'playwright' ? 'spec.ts.txt' : 'js.txt';
      downloadBlob(scriptContent, `replay-trace-${timestamp}.${ext}`);

    } catch (error) {
      console.error('Failed to generate script:', error);
      alert('Failed to generate script. Check console for details.');
    } finally {
      setIsGenerating(false);
    }
  };

  return { isGenerating, generateScript, fetchBodySafe };
};
