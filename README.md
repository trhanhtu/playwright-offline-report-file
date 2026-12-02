# Playwright Offline Report File

A next-generation, offline-first Playwright test reporter that packages test results, traces, logs, and media attachments into a single, self-contained HTML file.

**Author:** Tu Tran <tr.ho.anh.tu@gmail.com>  
**License:** MIT

---

## Key Features

- **Single-File Offline Report**: Generates a 100% self-contained HTML report with zero external CDN dependencies. Open and inspect your tests anywhere, anytime without an active web server or internet connection.
- **SQLite Relational Storage**: Embeds test metadata, step trees, logs, and trace resources inside an ultra-compact SQLite database engine powered by WebAssembly (`wa-sqlite`).
- **Media Optimization & WebP Compression**: Automatic image detection via magic bytes and on-the-fly lossless/lossy WebP compression (via `sharp` with graceful fallback) to minimize report bundle size.
- **Tombstone Strategy & Budgeting**: Smart attachment handling with configurable screenshot budgets, size limits, and blacklists to protect report stability.
- **Native Trace Viewer Integration**: Seamless trace exploration directly inside the report UI without external tooling.
- **Full Monorepo Architecture**: Clean separation between reporter logic (`packages/reporter`) and modern React/Vite viewer (`packages/ui`).

---

## Monorepo Packages

- `packages/reporter` (`playwright-offline-reporter`): The core Playwright test reporter package.
- `packages/ui` (`playwright-offline-viewer`): The embedded standalone single-bundle report viewer UI.

---

## Installation & Quick Start

```bash
npm install -D playwright-offline-reporter
```

In your `playwright.config.ts`:

```typescript
import { defineConfig } from '@playwright/test';

export default defineConfig({
  reporter: [
    ['list'],
    ['playwright-offline-reporter', {
      outputFile: 'playwright-report/offline-report.html',
      mode: 'lightweight',
      screenshotBudget: 1,
      tombstoneMaxSize: '5mb'
    }]
  ]
});
```
