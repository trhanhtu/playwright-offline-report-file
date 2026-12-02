import { test, expect } from '@playwright/test';
import { attachReportData, attachReportView } from '../packages/reporter/src/index';

test.describe('Offline Reporter Sample Suite', () => {
  test('sample test with custom report attachments and assertion', async ({}, testInfo) => {
    expect(1 + 1).toBe(2);

    await attachReportData(testInfo, {
      module: 'auth',
      passed: true,
      metrics: { executionTimeMs: 42 },
    });

    await attachReportView(
      testInfo,
      '### Sample Report View\nAll systems operational.'
    );
  });

  test('sample test with steps and logs', async () => {
    await test.step('Step 1: initialize test state', async () => {
      console.log('Initializing test state...');
    });

    await test.step('Step 2: execute verification', async () => {
      console.log('Verifying conditions...');
      expect('playwright-offline-report').toContain('offline');
    });
  });
});
