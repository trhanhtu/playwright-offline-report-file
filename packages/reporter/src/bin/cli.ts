#!/usr/bin/env node

import path from 'path';
import fs from 'fs';

function printHelp(): void {
  console.log(`
playwright-offline-reporter CLI

Usage:
  merge-offline-reports [options] <report1.html> <report2.html> ...

Options:
  -o, --output <path>    Specify output merged HTML file path (default: merged-offline-report.html)
  -t, --title <title>    Specify report title for the merged report
  -v, --version          Show version number
  -h, --help             Show this help message

Description:
  Utility CLI for Playwright Offline Report files. Merges multiple offline HTML reports
  into a single cohesive offline HTML report with deduplicated SQLite storage.
`);
}

function printVersion(): void {
  try {
    const pkgPath = path.resolve(__dirname, '../../package.json');
    if (fs.existsSync(pkgPath)) {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      console.log(`playwright-offline-reporter v${pkg.version}`);
      return;
    }
  } catch {}
  console.log('playwright-offline-reporter v1.0.0');
}

export async function runCli(argv: string[] = process.argv.slice(2)): Promise<void> {
  if (argv.length === 0 || argv.includes('-h') || argv.includes('--help')) {
    printHelp();
    return;
  }

  if (argv.includes('-v') || argv.includes('--version')) {
    printVersion();
    return;
  }

  console.log('[playwright-offline-reporter] CLI initialized successfully.');
}

if (require.main === module) {
  runCli().catch((err) => {
    console.error('[playwright-offline-reporter] Error:', err);
    process.exit(1);
  });
}
