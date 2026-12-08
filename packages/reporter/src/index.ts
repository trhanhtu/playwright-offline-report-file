import type {
  FullConfig,
  FullResult,
  Reporter,
  Suite,
  TestCase,
  TestResult,
  TestStep,
} from '@playwright/test/reporter';
import fs from 'fs';
import path from 'path';
import type { OfflineReportDatabase as OfflineReportDatabaseType } from './database/OfflineReportDatabase';

/**
 * Structural subset of Playwright's `TestInfo` / `TestStepInfo` used by report helpers.
 * Avoids importing `@playwright/test` runtime inside worker bundles.
 */
export interface ReportAttachmentTarget {
  attach(
    name: string,
    options?: {
      body?: string | Buffer;
      contentType?: string;
      path?: string;
    }
  ): Promise<void>;
}

function normalizeReportName(prefix: 'report-data' | 'report-view', name?: string): string {
  if (!name || name === prefix) return prefix;
  return name.startsWith(`${prefix}-`) ? name : `${prefix}-${name}`;
}

/**
 * Attaches structured JSON data for Custom Report Views (`report-data`).
 */
export async function attachReportData(
  testInfo: ReportAttachmentTarget,
  data: Record<string, unknown>,
  name?: string
): Promise<void> {
  await testInfo.attach(normalizeReportName('report-data', name), {
    body: JSON.stringify(data),
    contentType: 'application/json',
  });
}

/**
 * Attaches a Markdown + widget template (`report-view`) rendered in the Custom Report panel.
 */
export async function attachReportView(
  testInfo: ReportAttachmentTarget,
  markdown: string,
  name?: string
): Promise<void> {
  await testInfo.attach(normalizeReportName('report-view', name), {
    body: markdown,
    contentType: 'text/markdown',
  });
}

export interface OfflineReporterOptions {
  mode?: 'lightweight' | 'retain-dom' | 'discard-attachments' | 'cloud-upload';
  outputFile?: string;
  hotTierLimit?: number;
  screenshotBudget?: number;
  tombstoneBlacklist?: string[];
  tombstoneMaxSize?: string; // e.g., '5mb', '500kb'
  tombstoneUploader?: (filename: string, buffer: Buffer) => Promise<string>;
}

export function parseBytes(sizeStr: string): number {
  const match = sizeStr.trim().match(/^(\d+(?:\.\d+)?)\s*(kb|mb|gb)?$/i);
  if (!match) return 5 * 1024 * 1024; // Default 5MB
  const val = parseFloat(match[1]);
  const unit = match[2]?.toLowerCase();
  if (unit === 'kb') return val * 1024;
  if (unit === 'mb') return val * 1024 * 1024;
  if (unit === 'gb') return val * 1024 * 1024 * 1024;
  return val;
}

export class PlaywrightOfflineReporter implements Reporter {
  private db!: OfflineReportDatabaseType;
  private tempDbPath!: string;
  private options: OfflineReporterOptions;
  private projectRoot: string = process.cwd();

  constructor(options: OfflineReporterOptions = {}) {
    this.options = {
      mode: 'lightweight',
      hotTierLimit: 50,
      screenshotBudget: 1,
      tombstoneMaxSize: '5mb',
      tombstoneBlacklist: [
        'application/pdf',
        'application/zip',
        'video/mp4',
        'application/wasm',
        'font/woff2',
        'application/octet-stream',
      ],
      ...options,
    };
  }

  private normalizePath(filePath: string): string {
    const relativePath = path.relative(this.projectRoot, filePath);
    return relativePath.replace(/\\/g, '/');
  }

  onBegin(config: FullConfig, suite: Suite): void {
    this.projectRoot = config.rootDir || process.cwd();
    
    // Determine output file path
    const now = new Date();
    const localTime = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
    const timestamp = localTime.toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const defaultOutputFile = `playwright-report/offline-report-${timestamp}.html`;
    const outputFile = path.resolve(process.cwd(), this.options.outputFile || defaultOutputFile);
    const outputDir = path.dirname(outputFile);

    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    // Set temp SQLite DB path alongside output file
    this.tempDbPath = path.join(outputDir, `temp-report-${timestamp}.db`);

    // Initialize Database with memory journal
    const { OfflineReportDatabase } = require('./database/OfflineReportDatabase') as {
      OfflineReportDatabase: typeof OfflineReportDatabaseType;
    };
    this.db = new OfflineReportDatabase(this.tempDbPath);
  }

  async onTestEnd(test: TestCase, result: TestResult): Promise<void> {
    // 1. Resolve dictionary IDs
    const projectId = this.db.getProjectId(test.parent.project()?.name || 'unknown');
    const fileId = this.db.getFileId(this.normalizePath(test.location.file));
    const errorId = result.error?.message ? this.db.getErrorId(result.error.message) : null;
    const stackTrace = result.error?.stack || null;

    // 2. Insert Test Record
    const tags = test.tags && test.tags.length > 0 ? JSON.stringify(test.tags) : null;
    const testUid = test.id || null;
    const lock = (test as any).lock || null;
    const testRowId = this.db.insertTest(
      test.title,
      result.status,
      result.duration,
      result.retry,
      projectId,
      fileId,
      errorId,
      stackTrace,
      tags,
      testUid,
      lock
    );

    // 3. Insert Steps Recursively
    this.insertStepsRecursive(testRowId, null, result.steps);
  }

  private insertStepsRecursive(
    testRowId: number,
    parentStepRowId: number | null,
    steps: TestStep[]
  ): void {
    for (const step of steps) {
      const errorId = step.error?.message ? this.db.getErrorId(step.error.message) : null;
      const subtitle = (step as any).subtitle || null;
      const params = (step as any).params ? JSON.stringify((step as any).params) : null;
      const stepRowId = this.db.insertStep(
        testRowId,
        parentStepRowId,
        step.title,
        step.duration,
        errorId,
        subtitle,
        params
      );

      if (step.steps && step.steps.length > 0) {
        this.insertStepsRecursive(testRowId, stepRowId, step.steps);
      }
    }
  }
}

export default PlaywrightOfflineReporter;
