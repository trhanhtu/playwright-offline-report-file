import assert from 'assert';
import fs from 'fs';
import path from 'path';
import AdmZip from 'adm-zip';
import crypto from 'crypto';
import zlib from 'zlib';

import {
  PlaywrightOfflineReporter,
  TraceExtractor,
  TraceSkeletonBuilder,
  TraceDegradationEngine,
  ChunkedHtmlAssembler,
  attachOfflineData,
  attachOfflineView,
  attachReportData,
  attachReportView,
} from '../packages/reporter/src/index';
import { runCli } from '../packages/reporter/src/bin/cli';
import { OfflineReportDatabase } from '../packages/reporter/src/database/OfflineReportDatabase';

async function runTests() {
  console.log('=== Running PlaywrightOfflineReporter Comprehensive Test Suite ===\n');
  const tempDir = path.resolve(__dirname, '../temp-test-artifacts');
  if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir, { recursive: true });
  }

  try {
    // -------------------------------------------------------------
    // Test 1: TraceExtractor categorizes all trace components
    // -------------------------------------------------------------
    console.log('Test 1: TraceExtractor extraction and categorization');
    const zip = new AdmZip();
    zip.addFile('0.trace', Buffer.from('{"type":"action","action":"click"}\n{"type":"frame-snapshot"}'));
    zip.addFile('0.network', Buffer.from('{"type":"request","url":"https://api.test/data"}\n'));
    zip.addFile('resources/0123456789abcdef0123456789abcdef01234567.png', Buffer.from('fake-png-data'));
    zip.addFile('src/auth.spec.ts', Buffer.from('test("auth", () => {});'));
    zip.addFile('screencast.webm', Buffer.from('fake-video-stream'));
    zip.addFile('callstack.stacks', Buffer.from('stacks'));
    const zipBuffer = zip.toBuffer();

    const categorized = TraceExtractor.extractAndCategorize(zipBuffer);
    assert.strictEqual(categorized.traces.length, 1, 'Should extract 1 trace file');
    assert.strictEqual(categorized.networks.length, 1, 'Should extract 1 network file');
    assert.strictEqual(categorized.resources.length, 1, 'Should extract 1 resource');
    assert.strictEqual(categorized.sources.length, 1, 'Should extract 1 source file');
    assert.strictEqual(categorized.screencasts.length, 1, 'Should extract 1 screencast');
    assert.strictEqual(categorized.others.length, 1, 'Should extract 1 other file');
    assert.strictEqual(
      categorized.resources[0].sha1,
      '0123456789abcdef0123456789abcdef01234567',
      'Should preserve resource SHA-1'
    );
    console.log('  -> PASS: TraceExtractor successfully partitioned trace.zip\n');

    // -------------------------------------------------------------
    // Test 2: Global Trace Content-Addressed Storage (CAS) Deduplication
    // -------------------------------------------------------------
    console.log('Test 2: Global SHA-1 Content-Addressed Storage deduplication');
    const dbTestPath = path.join(tempDir, 'dedup-test.db');
    if (fs.existsSync(dbTestPath)) fs.unlinkSync(dbTestPath);
    const db = new OfflineReportDatabase(dbTestPath);

    const sharedAssetData = Buffer.from('shared-css-asset-content-12345');
    const assetSha1 = crypto.createHash('sha1').update(sharedAssetData).digest('hex');

    // Insert twice from two different test runs
    db.insertTraceResource(assetSha1, sharedAssetData);
    db.insertTraceResource(assetSha1, sharedAssetData);

    assert.strictEqual(db.hasTraceResource(assetSha1), true, 'Asset should exist in database');
    const retrieved = db.getTraceResource(assetSha1);
    assert.deepStrictEqual(retrieved, sharedAssetData, 'Retrieved body must match original content');

    // Verify count in SQLite is exactly 1 (no duplicate rows)
    const rawSqlite = (db as any).db;
    const rowCount = rawSqlite.prepare('SELECT COUNT(*) as count FROM trace_resources WHERE sha1 = ?').get(assetSha1);
    assert.strictEqual(rowCount.count, 1, 'Resource must be deduplicated to exactly 1 record');
    db.close();
    console.log('  -> PASS: Global trace deduplication verified with SQLite CAS\n');

    // -------------------------------------------------------------
    // Test 3: TraceSkeletonBuilder lightweight vs retain-dom mode
    // -------------------------------------------------------------
    console.log('Test 3: TraceSkeletonBuilder filtering modes (lightweight vs retain-dom)');
    const rawTrace = [
      '{"type":"context-options","viewport":{"width":1280,"height":720}}',
      '{"type":"frame-snapshot","snapshot":{"doctype":"html"}}',
      '{"type":"action","apiName":"page.click","selector":"button#submit"}',
      '{"type":"frame-snapshot","snapshot":{"doctype":"html","nodes":[]}}',
      '{"type":"event","class":"Page","method":"domcontentloaded"}',
    ].join('\n');

    const lightweightTrace = TraceSkeletonBuilder.filterTraceEvents(rawTrace, 'lightweight').toString('utf8');
    assert.strictEqual(lightweightTrace.includes('"type":"frame-snapshot"'), false, 'Lightweight mode must filter frame-snapshots');
    assert.strictEqual(lightweightTrace.includes('page.click'), true, 'Lightweight mode must keep action events');

    const retainDomTrace = TraceSkeletonBuilder.filterTraceEvents(rawTrace, 'retain-dom').toString('utf8');
    assert.strictEqual(retainDomTrace.includes('"type":"frame-snapshot"'), true, 'Retain-dom mode must preserve frame-snapshots');
    console.log('  -> PASS: Lightweight and retain-dom filtering modes function as expected\n');

    // -------------------------------------------------------------
    // Test 4: downsampleNetworkLog merges consecutive polling
    // -------------------------------------------------------------
    console.log('Test 4: downsampleNetworkLog consecutive polling downsampling');
    const pollingNetworkLog = [
      '{"snapshot":{"request":{"method":"GET","url":"https://api.test/status"},"response":{"status":200}}}',
      '{"snapshot":{"request":{"method":"GET","url":"https://api.test/status"},"response":{"status":200}}}',
      '{"snapshot":{"request":{"method":"GET","url":"https://api.test/status"},"response":{"status":200}}}',
      '{"snapshot":{"request":{"method":"POST","url":"https://api.test/submit"},"response":{"status":201}}}',
      '{"snapshot":{"request":{"method":"GET","url":"https://api.test/status"},"response":{"status":200}}}',
      '{"snapshot":{"request":{"method":"GET","url":"https://api.test/status"},"response":{"status":200}}}',
    ].join('\n');

    const downsampled = TraceSkeletonBuilder.downsampleNetworkLog(pollingNetworkLog).toString('utf8');
    const keptLines = downsampled.trim().split('\n');
    assert.strictEqual(keptLines.length, 3, 'Consecutive repeated polling must be collapsed to single instances');
    assert.strictEqual(keptLines[0].includes('https://api.test/status'), true);
    assert.strictEqual(keptLines[1].includes('https://api.test/submit'), true);
    assert.strictEqual(keptLines[2].includes('https://api.test/status'), true);
    console.log('  -> PASS: HTTP polling requests downsampled correctly\n');

    // -------------------------------------------------------------
    // Test 5: TraceDegradationEngine two-level graceful degradation
    // -------------------------------------------------------------
    console.log('Test 5: Two-level Graceful Degradation Engine');
    const largeCategorized: any = {
      resources: [],
      sources: [{ name: 'src/app.spec.ts', sha1: '1', data: Buffer.from('test') }],
      screencasts: [{ name: 'video.webm', sha1: '2', data: crypto.randomBytes(8192) }],
      traces: [{
        name: '0.trace',
        sha1: '3',
        data: Buffer.from('{"type":"action"}\n{"type":"console","text":"debug log"}\n{"type":"action"}')
      }],
      networks: [{
        name: '0.network',
        sha1: '4',
        data: crypto.randomBytes(8192)
      }],
      others: [],
    };

    // Threshold 1: > normal zip, <= level 1 zip -> should apply Level 1
    const smallThreshold = 5 * 1024; // 5KB limit triggers Level 1 or 2
    const degResult = TraceDegradationEngine.applyDegradation(largeCategorized, {
      maxTraceSize: smallThreshold,
    });
    assert.ok(degResult.degradationLevel >= 1, 'Should trigger at least Level 1 degradation');
    const zipEntries = new AdmZip(degResult.buffer).getEntries().map(e => e.entryName);
    assert.strictEqual(zipEntries.includes('0.network'), false, 'Level 1+ must omit 0.network');
    assert.strictEqual(zipEntries.includes('video.webm'), false, 'Level 1+ must omit video.webm');
    console.log(`  -> PASS: Graceful degradation activated at Level ${degResult.degradationLevel}\n`);

    // -------------------------------------------------------------
    // Test 6: ChunkedHtmlAssembler Gzip & orf-chunk template generation
    // -------------------------------------------------------------
    console.log('Test 6: ChunkedHtmlAssembler Gzip compression and orf-chunk assembler');
    const repetitiveContent = Buffer.from('SQLite format 3\0' + 'X'.repeat(50000));
    const compressedRepetitive = await ChunkedHtmlAssembler.compressDatabase(repetitiveContent);
    assert.ok(compressedRepetitive.length < repetitiveContent.length, 'Gzip level 9 should compress repetitive content');

    // Decompress verification
    const decompressed = zlib.gunzipSync(compressedRepetitive);
    assert.deepStrictEqual(decompressed, repetitiveContent, 'Gzip decompressed data must match original byte-for-byte');

    // Multi-chunk verification using uncompressible random payload
    const uncompressiblePayload = crypto.randomBytes(10000);
    const compressedRandom = await ChunkedHtmlAssembler.compressDatabase(uncompressiblePayload);
    const testChunks = ChunkedHtmlAssembler.createBase64Chunks(compressedRandom, 1024);
    assert.ok(testChunks.length > 1, 'Should split into multiple chunks');
    const templates = ChunkedHtmlAssembler.generateChunkTemplates(testChunks);
    assert.ok(templates.includes('<template id="orf-chunk-0">'), 'Must contain orf-chunk-0');
    assert.ok(templates.includes('<template id="orf-chunk-1">'), 'Must contain orf-chunk-1');

    const assembledHtml = ChunkedHtmlAssembler.assembleHtml({
      compressedDb: compressedRandom,
      uncompressedSize: uncompressiblePayload.length,
      metadata: { suite: 'e2e' },
      chunkSize: 1024,
    });
    assert.ok(assembledHtml.includes('window.__OFFLINE_REPORT_STATE__'), 'Must inject window.__OFFLINE_REPORT_STATE__');
    assert.ok(assembledHtml.includes('orf-chunk-0'), 'Must inject orf-chunk-0 template');
    console.log('  -> PASS: Chunked HTML Assembler and Gzip pipeline verified\n');

    // -------------------------------------------------------------
    // Test 7: Full PlaywrightOfflineReporter Lifecycle & Log Aggregation
    // -------------------------------------------------------------
    console.log('Test 7: Full PlaywrightOfflineReporter lifecycle & log RAM buffering');
    const reportHtmlPath = path.join(tempDir, 'offline-report-test.html');
    if (fs.existsSync(reportHtmlPath)) fs.unlinkSync(reportHtmlPath);

    const reporter = new PlaywrightOfflineReporter({
      outputFile: reportHtmlPath,
      mode: 'lightweight',
    });

    const mockConfig: any = { rootDir: path.resolve(__dirname, '..') };
    const mockSuite: any = {};
    reporter.onBegin(mockConfig, mockSuite);

    const mockTest: any = {
      id: 'test-12345',
      title: 'Lifecycle Verification Test',
      location: { file: 'tests/sample.spec.ts', line: 1 },
      parent: { project: () => ({ name: 'chromium' }) },
      tags: ['@smoke'],
    };

    const mockResult: any = {
      status: 'passed',
      duration: 150,
      retry: 0,
      steps: [
        { title: 'Step A', duration: 50, steps: [] },
        { title: 'Step B', duration: 100, steps: [] },
      ],
      attachments: [],
    };

    // Test log aggregation (RAM buffering)
    reporter.onStdOut('Line 1 of stdout\n', mockTest, mockResult);
    reporter.onStdOut('Line 2 of stdout\n', mockTest, mockResult);
    reporter.onStdErr('Error warning log\n', mockTest, mockResult);

    await reporter.onTestEnd(mockTest, mockResult);

    // Call onEnd to trigger database closing, compression, HTML generation, and cleanup
    await reporter.onEnd({ status: 'passed', duration: 200 } as any);

    assert.ok(fs.existsSync(reportHtmlPath), 'Offline HTML report file must be written to disk');
    const generatedHtml = fs.readFileSync(reportHtmlPath, 'utf8');
    assert.ok(generatedHtml.includes('window.__OFFLINE_REPORT_STATE__'), 'Report must contain state');
    assert.ok(generatedHtml.includes('orf-chunk-0'), 'Report must contain chunk templates');

    // Verify temp SQLite DB was cleaned up
    const filesInTemp = fs.readdirSync(tempDir);
    const tempDbFiles = filesInTemp.filter(f => f.startsWith('temp-report-') && f.endsWith('.db'));
    assert.strictEqual(tempDbFiles.length, 0, 'Temporary SQLite database file must be removed after onEnd');

    console.log('  -> PASS: Full PlaywrightOfflineReporter onBegin->onTestEnd->onEnd lifecycle verified\n');

    // -------------------------------------------------------------
    // Test 8: Custom Report View helpers & CLI entrypoint (Day 29)
    // -------------------------------------------------------------
    console.log('Test 8: Custom Report View helpers & CLI entrypoint');
    const mockAttachments: Array<{ name: string; options: any }> = [];
    const mockTarget = {
      attach: async (name: string, options: any) => {
        mockAttachments.push({ name, options });
      },
    };

    // Test attachOfflineData
    await attachOfflineData(mockTarget, { metric: 42 }, 'metrics');
    assert.strictEqual(mockAttachments[0].name, 'orf-data-metrics');
    assert.strictEqual(mockAttachments[0].options.contentType, 'application/json');
    assert.strictEqual(JSON.parse(mockAttachments[0].options.body).metric, 42);

    // Test attachOfflineView
    await attachOfflineView(mockTarget, '## Performance\n{{chart: metrics}}', 'perf');
    assert.strictEqual(mockAttachments[1].name, 'orf-view-perf');
    assert.strictEqual(mockAttachments[1].options.contentType, 'text/markdown');
    assert.ok(mockAttachments[1].options.body.includes('{{chart: metrics}}'));

    // Test backward compatible aliases
    await attachReportData(mockTarget, { legacy: true });
    assert.strictEqual(mockAttachments[2].name, 'orf-data');
    await attachReportView(mockTarget, '# Legacy View');
    assert.strictEqual(mockAttachments[3].name, 'orf-view');

    // Test CLI invocation
    let cliHelpOutput = '';
    const origLog = console.log;
    console.log = (...args: any[]) => {
      cliHelpOutput += args.join(' ') + '\n';
      origLog(...args);
    };
    try {
      await runCli(['--help']);
    } finally {
      console.log = origLog;
    }
    assert.ok(cliHelpOutput.includes('playwright-offline-reporter CLI'), 'CLI should print help banner');
    console.log('  -> PASS: Custom report view helpers and CLI entrypoint verified\n');

    console.log('=== ALL 8 TESTS PASSED SUCCESSFULLY! ===');
  } finally {
    // Cleanup test artifacts dir
    try {
      if (fs.existsSync(tempDir)) {
        fs.rmSync(tempDir, { recursive: true, force: true });
      }
    } catch {}
  }
}

runTests().catch(err => {
  console.error('Test suite failed:', err);
  process.exit(1);
});
