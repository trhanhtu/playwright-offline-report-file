import type { CategorizedTrace } from './TraceExtractor';
import { TraceSkeletonBuilder } from './TraceSkeletonBuilder';

export interface DegradationOptions {
  maxTraceSize?: number;
  mode?: 'lightweight' | 'retain-dom' | string;
}

export interface DegradationResult {
  buffer: Buffer;
  degradationLevel: 0 | 1 | 2;
  originalSize: number;
  finalSize: number;
}

export class TraceDegradationEngine {
  public static readonly DEFAULT_MAX_SIZE = 5 * 1024 * 1024; // 5MB

  /**
   * Applies two-level graceful degradation on oversized trace archives:
   * Level 1: Drops .network logs and screencast video if skeleton zip > 5MB.
   * Level 2: Additionally strips non-essential console, stdout, and stdio events from *.trace.
   */
  public static applyDegradation(
    categorized: CategorizedTrace,
    options: DegradationOptions = {}
  ): DegradationResult {
    const maxTraceSize = options.maxTraceSize ?? this.DEFAULT_MAX_SIZE;
    const mode = options.mode || 'lightweight';

    // Baseline: Full skeleton zip
    const baselineZip = TraceSkeletonBuilder.createSkeletonZip(categorized, mode, {
      includeNetwork: true,
      includeScreencast: true,
      stripConsoleLogs: false,
    });

    if (baselineZip.length <= maxTraceSize) {
      return {
        buffer: baselineZip,
        degradationLevel: 0,
        originalSize: baselineZip.length,
        finalSize: baselineZip.length,
      };
    }

    // Level 1: Drop .network logs and screencast video
    const level1Zip = TraceSkeletonBuilder.createSkeletonZip(categorized, mode, {
      includeNetwork: false,
      includeScreencast: false,
      stripConsoleLogs: false,
    });

    if (level1Zip.length <= maxTraceSize) {
      return {
        buffer: level1Zip,
        degradationLevel: 1,
        originalSize: baselineZip.length,
        finalSize: level1Zip.length,
      };
    }

    // Level 2: Strip console, stdout, stderr, and stdio streams from *.trace
    const level2Zip = TraceSkeletonBuilder.createSkeletonZip(categorized, mode, {
      includeNetwork: false,
      includeScreencast: false,
      stripConsoleLogs: true,
    });

    return {
      buffer: level2Zip,
      degradationLevel: 2,
      originalSize: baselineZip.length,
      finalSize: level2Zip.length,
    };
  }
}
