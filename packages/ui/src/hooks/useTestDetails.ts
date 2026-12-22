import { useState, useEffect } from 'react';
import { useHash } from './useHash';
import { Step } from '../components/test-details/TestStepNode';

export interface Attempt {
  id: number;
  attempt: number;
  duration: number;
  status: string;
  stack_trace: string | null;
  tags: string | null;
}

export interface AttachmentItem {
  id: number;
  test_id: number;
  name: string;
  content_type: string;
  body?: Uint8Array | null;
}

export interface LogItem {
  stream: 'stdout' | 'stderr';
  text: string;
}

export function useTestDetails(testId: number, query: (sql: string, params?: any[]) => Promise<any[]>) {
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const { params, updateHash } = useHash();
  const runIdParam = params.get('runId');
  const activeAttemptId = runIdParam ? parseInt(runIdParam, 10) : testId;

  const setActiveAttemptId = (id: number) => updateHash({ runId: id.toString() });

  const [testName, setTestName] = useState<string>('');
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [steps, setSteps] = useState<Step[]>([]);
  const [logs, setLogs] = useState<LogItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Fetch all attempts for this test
  useEffect(() => {
    let active = true;
    query('SELECT name, project_id, file_id FROM tests WHERE id = ?', [testId])
      .then((rows) => {
        if (rows.length > 0) {
          const { name, project_id, file_id } = rows[0];
          setTestName(name);
          return query(
            'SELECT id, attempt, duration, status, stack_trace, tags FROM tests WHERE name = ? AND project_id = ? AND file_id = ? ORDER BY attempt ASC',
            [name, project_id, file_id]
          );
        }
        return [];
      })
      .then((rows) => {
        if (active) {
          setAttempts(rows);
          if (rows.length > 0) {
            if (!rows.find((r) => r.id === activeAttemptId)) {
              setActiveAttemptId(rows[rows.length - 1].id);
            }
          }
        }
      })
      .catch((err) => console.error('[useTestDetails] Error querying attempts:', err));

    return () => {
      active = false;
    };
  }, [testId, query]);

  // Fetch details for the currently active attempt
  useEffect(() => {
    if (!activeAttemptId) return;
    let active = true;
    setLoading(true);

    const loadDetails = async () => {
      try {
        const attRows = await query('SELECT id, name, content_type FROM attachments WHERE test_id = ? ORDER BY id ASC', [
          activeAttemptId,
        ]);

        for (const att of attRows) {
          if (att.content_type !== 'application/zip') {
            const bRows = await query('SELECT body FROM attachments WHERE id = ?', [att.id]);
            att.body = bRows[0]?.body;
          }
        }

        let stepRows: any[] = [];
        try {
          stepRows = await query(
            'SELECT id, parent_step_id, title, duration, error_id, subtitle, params FROM steps WHERE test_id = ? ORDER BY id ASC',
            [activeAttemptId]
          );
        } catch {
          stepRows = await query(
            'SELECT id, parent_step_id, title, duration, error_id FROM steps WHERE test_id = ? ORDER BY id ASC',
            [activeAttemptId]
          );
        }

        const logRows = await query('SELECT stream, text FROM logs WHERE test_id = ? ORDER BY id ASC', [activeAttemptId]);

        if (active) {
          setAttachments(attRows);
          setLogs(logRows);

          const stepMap = new Map<number, Step>();
          const roots: Step[] = [];
          stepRows.forEach((row: any) => {
            const step: Step = { ...row, children: [] };
            stepMap.set(step.id, step);
          });
          stepRows.forEach((row: any) => {
            const step = stepMap.get(row.id)!;
            if (step.parent_step_id && stepMap.has(step.parent_step_id)) {
              stepMap.get(step.parent_step_id)!.children!.push(step);
            } else {
              roots.push(step);
            }
          });
          setSteps(roots);
          setLoading(false);
        }
      } catch (err) {
        console.error('[useTestDetails] Error querying attempt details:', err);
        if (active) setLoading(false);
      }
    };

    loadDetails();

    return () => {
      active = false;
    };
  }, [activeAttemptId, query]);

  return {
    attempts,
    activeAttemptId,
    setActiveAttemptId,
    testName,
    attachments,
    steps,
    logs,
    loading,
  };
}
