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
import type { MediaOptimizer as MediaOptimizerType } from './MediaOptimizer';
import { TraceExtractor, type CategorizedTrace, type CategorizedTraceResource, type CategorizedTraceEntry } from './TraceExtractor';
import { TraceSkeletonBuilder } from './TraceSkeletonBuilder';
import { TraceDegradationEngine, type DegradationResult } from './TraceDegradationEngine';
import { ChunkedHtmlAssembler, type OfflineReportState } from './ChunkedHtmlAssembler';

export {
  TraceExtractor,
  type CategorizedTrace,
  type CategorizedTraceResource,
  type CategorizedTraceEntry,
  TraceSkeletonBuilder,
  TraceDegradationEngine,
  type DegradationResult,
  ChunkedHtmlAssembler,
  type OfflineReportState,
};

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

function normalizeReportName(prefix: 'report-data' | 'report-view' | 'orf-data' | 'orf-view', name?: string): string {
  if (!name || name === prefix) return prefix;
  return name.startsWith(`${prefix}-`) ? name : `${prefix}-${name}`;
}

/**
 * Attaches structured JSON data for Custom Report Views (`orf-data`).
 */
export async function attachOfflineData(
  testInfo: ReportAttachmentTarget,
  data: Record<string, unknown>,
  name?: string
): Promise<void> {
  await testInfo.attach(normalizeReportName('orf-data', name), {
    body: JSON.stringify(data),
    contentType: 'application/json',
  });
}

/**
 * Attaches a Markdown + widget template (`orf-view`) rendered in the Custom Report panel.
 */
export async function attachOfflineView(
  testInfo: ReportAttachmentTarget,
  markdown: string,
  name?: string
): Promise<void> {
  await testInfo.attach(normalizeReportName('orf-view', name), {
    body: markdown,
    contentType: 'text/markdown',
  });
}

/**
 * Backward compatibility alias for attachOfflineData.
 */
export async function attachReportData(
  testInfo: ReportAttachmentTarget,
  data: Record<string, unknown>,
  name?: string
): Promise<void> {
  return attachOfflineData(testInfo, data, name);
}

/**
 * Backward compatibility alias for attachOfflineView.
 */
export async function attachReportView(
  testInfo: ReportAttachmentTarget,
  markdown: string,
  name?: string
): Promise<void> {
  return attachOfflineView(testInfo, markdown, name);
}

export interface OfflineReporterOptions {
  mode?: 'lightweight' | 'retain-dom' | 'discard-attachments' | 'cloud-upload';
  outputFile?: string;
  uiTemplate?: string;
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
  private outputFilePath!: string;
  private options: OfflineReporterOptions;
  private projectRoot: string = process.cwd();

  // In-memory log aggregator per test to avoid aggressive disk I/O for stdout/stderr
  private logAggregator = new Map<string, { stdout: string[]; stderr: string[] }>();

  // Queue traces to be processed in onEnd to avoid EBUSY file locks
  private traceQueue: { testRowId: number; name: string; path?: string; body?: Buffer }[] = [];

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
    this.outputFilePath = path.resolve(process.cwd(), this.options.outputFile || defaultOutputFile);
    const outputDir = path.dirname(this.outputFilePath);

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

  onStdOut(chunk: string | Buffer, test: void | TestCase, result: void | TestResult): void {
    if (!test || !result) return;
    this.aggregateLog(test.id, 'stdout', chunk.toString());
  }

  onStdErr(chunk: string | Buffer, test: void | TestCase, result: void | TestResult): void {
    if (!test || !result) return;
    this.aggregateLog(test.id, 'stderr', chunk.toString());
  }

  private aggregateLog(testId: string, stream: 'stdout' | 'stderr', text: string): void {
    if (!this.logAggregator.has(testId)) {
      this.logAggregator.set(testId, { stdout: [], stderr: [] });
    }
    this.logAggregator.get(testId)![stream].push(text);
  }

  async onTestEnd(test: TestCase, result: TestResult): Promise<void> {
    const { MediaOptimizer } = require('./MediaOptimizer') as {
      MediaOptimizer: typeof MediaOptimizerType;
    };
    await MediaOptimizer.init();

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

    // 4. Insert Aggregated Logs from RAM buffer
    const logs = this.logAggregator.get(test.id);
    if (logs) {
      if (logs.stdout.length > 0) {
        this.db.insertLog(testRowId, 'stdout', logs.stdout.join(''));
      }
      if (logs.stderr.length > 0) {
        this.db.insertLog(testRowId, 'stderr', logs.stderr.join(''));
      }
      this.logAggregator.delete(test.id);
    }

    // 5. Insert Attachments with budget and tombstone handling
    const screenshotBudget = this.options.screenshotBudget ?? 1;
    const screenshots = result.attachments.filter(a => a.contentType.startsWith('image/'));
    const keepScreenshots = new Set(screenshots.slice(-Math.max(screenshotBudget, 0)));
    const maxSize = parseBytes(this.options.tombstoneMaxSize || '5mb');
    const blacklist = this.options.tombstoneBlacklist || [];

    for (const attachment of result.attachments) {
      if (
        this.options.mode === 'discard-attachments' &&
        (attachment.contentType.startsWith('image/') || attachment.name === 'trace')
      ) {
        continue;
      }

      if (attachment.contentType.startsWith('image/') && !keepScreenshots.has(attachment)) {
        continue;
      }

      if (attachment.name === 'trace' && (attachment.path || attachment.body)) {
        this.traceQueue.push({
          testRowId: testRowId,
          name: attachment.name,
          path: attachment.path,
          body: attachment.body,
        });
        continue;
      }

      let body: Buffer | null = null;
      if (attachment.body) {
        body = attachment.body;
      } else if (attachment.path && fs.existsSync(attachment.path)) {
        body = fs.readFileSync(attachment.path);
      }

      const isReportAttachment =
        attachment.name === 'orf-data' ||
        attachment.name.startsWith('orf-data-') ||
        attachment.name === 'orf-view' ||
        attachment.name.startsWith('orf-view-') ||
        attachment.name === 'report-data' ||
        attachment.name.startsWith('report-data-') ||
        attachment.name === 'report-view' ||
        attachment.name.startsWith('report-view-');
      const isBlacklisted =
        !isReportAttachment &&
        blacklist.some(b => attachment.contentType === b || attachment.name.endsWith(b));

      if (body && (body.length > maxSize || isBlacklisted)) {
        if (this.options.mode === 'cloud-upload' && this.options.tombstoneUploader) {
          try {
            const url = await this.options.tombstoneUploader(attachment.name, body);
            this.db.insertAttachment(testRowId, attachment.name, 'text/uri-list', Buffer.from(url));
            continue;
          } catch (e) {
            console.error(`Cloud upload failed for ${attachment.name}:`, e);
          }
        }
        const tombstoneMessage = `[Attachment omitted: ${attachment.name} exceeded limits or matched blacklist]`;
        this.db.insertAttachment(testRowId, attachment.name, 'text/plain', Buffer.from(tombstoneMessage));
      } else if (body) {
        let finalBody = body;
        let finalContentType = attachment.contentType;

        if (finalContentType.startsWith('image/')) {
          const conversion = await MediaOptimizer.convertToWebP(body);
          finalBody = conversion.buffer;
          finalContentType = conversion.mime;
        }

        this.db.insertAttachment(testRowId, attachment.name, finalContentType, finalBody);
      }
    }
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

  async onEnd(result?: FullResult): Promise<void> {
    await this.processTraceQueue();

    if (this.db) {
      this.db.close();
    }

    if (!this.tempDbPath || !fs.existsSync(this.tempDbPath)) {
      return;
    }

    try {
      const dbBuffer = fs.readFileSync(this.tempDbPath);
      const uncompressedSize = dbBuffer.length;

      const compressedDb = await ChunkedHtmlAssembler.compressDatabase(dbBuffer);

      let uiTemplate: string | undefined;
      if (this.options.uiTemplate) {
        if (fs.existsSync(this.options.uiTemplate)) {
          uiTemplate = fs.readFileSync(this.options.uiTemplate, 'utf8');
        } else {
          uiTemplate = this.options.uiTemplate;
        }
      }
      if (!uiTemplate) {
        try {
          const mod = require('./uiTemplate');
          uiTemplate = mod.uiTemplate;
        } catch {
          // fallback to default in ChunkedHtmlAssembler
        }
      }

      if (!this.outputFilePath) {
        const now = new Date();
        const localTime = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
        const timestamp = localTime.toISOString().replace(/[:.]/g, '-').slice(0, 19);
        this.outputFilePath = path.resolve(process.cwd(), `playwright-report/offline-report-${timestamp}.html`);
      }

      const outputDir = path.dirname(this.outputFilePath);
      if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
      }

      const html = ChunkedHtmlAssembler.assembleHtml({
        uiTemplate,
        compressedDb,
        uncompressedSize,
        metadata: {
          status: result?.status || 'unknown',
          duration: result?.duration || 0,
          mode: this.options.mode || 'lightweight',
          projectRoot: this.projectRoot,
        },
      });

      fs.writeFileSync(this.outputFilePath, html, 'utf8');
    } finally {
      // Dọn dẹp file SQLite tạm
      try {
        if (fs.existsSync(this.tempDbPath)) {
          fs.unlinkSync(this.tempDbPath);
        }
        const wal = `${this.tempDbPath}-wal`;
        if (fs.existsSync(wal)) fs.unlinkSync(wal);
        const shm = `${this.tempDbPath}-shm`;
        if (fs.existsSync(shm)) fs.unlinkSync(shm);
      } catch (cleanupErr) {
        // Ignore cleanup failure on locked files
      }
    }
  }

  /**
   * Persists extracted trace assets (resources, source files, screencasts) into SQLite
   * using SHA-1 Content-Addressed Storage to eliminate duplication across tests.
   */
  public deduplicateAndStoreTraceResources(categorized: CategorizedTrace): void {
    // 1. Store resources/* by SHA-1
    for (const res of categorized.resources) {
      this.db.insertTraceResource(res.sha1, res.data);
    }
    // 2. Store src/* source files by SHA-1
    for (const src of categorized.sources) {
      this.db.insertTraceResource(src.sha1, src.data);
    }
    // 3. Store screencast videos by SHA-1
    for (const sc of categorized.screencasts) {
      this.db.insertTraceResource(sc.sha1, sc.data);
    }
  }

  /**
   * Processes the queued trace.zip files collected during onTestEnd.
   * Defers extraction to onEnd to avoid Windows EBUSY file locks while Playwright writers are closing.
   */
  public async processTraceQueue(): Promise<Map<number, CategorizedTrace>> {
    const processedTraces = new Map<number, CategorizedTrace>();
    for (const item of this.traceQueue) {
      try {
        const source = item.path || item.body;
        if (!source) continue;
        if (typeof source === 'string' && !fs.existsSync(source)) continue;
        const categorized = TraceExtractor.extractAndCategorize(source);
        this.deduplicateAndStoreTraceResources(categorized);

        // Generate compact skeleton zip with graceful degradation and save to attachments table
        const maxTraceSize = parseBytes(this.options.tombstoneMaxSize || '5mb');
        const degradationResult = TraceDegradationEngine.applyDegradation(categorized, {
          maxTraceSize,
          mode: this.options.mode || 'lightweight',
        });

        if (degradationResult.degradationLevel > 0) {
          console.warn(
            `[PlaywrightOfflineReporter] Trace for testRowId ${item.testRowId} exceeded limit. ` +
            `Applied Level ${degradationResult.degradationLevel} degradation ` +
            `(${degradationResult.originalSize} -> ${degradationResult.finalSize} bytes).`
          );
        }

        this.db.insertAttachment(item.testRowId, 'trace', 'application/zip', degradationResult.buffer);

        processedTraces.set(item.testRowId, categorized);
      } catch (err) {
        console.warn(`[PlaywrightOfflineReporter] Failed to extract trace for testRowId ${item.testRowId}:`, err);
      }
    }
    return processedTraces;
  }
}

export default PlaywrightOfflineReporter;
