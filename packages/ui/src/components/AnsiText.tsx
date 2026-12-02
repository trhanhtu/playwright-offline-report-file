import React from 'react';

const ansiToCss = (code: number): string => {
  switch (code) {
    case 30: return 'var(--vscode-terminal-ansiBlack)';
    case 31: return 'var(--vscode-terminal-ansiRed)';
    case 32: return 'var(--vscode-terminal-ansiGreen)';
    case 33: return 'var(--vscode-terminal-ansiYellow)';
    case 34: return 'var(--vscode-terminal-ansiBlue)';
    case 35: return 'var(--vscode-terminal-ansiMagenta)';
    case 36: return 'var(--vscode-terminal-ansiCyan)';
    case 37: return 'var(--vscode-terminal-ansiWhite)';
    case 90: return 'var(--vscode-terminal-ansiBrightBlack)';
    case 91: return 'var(--vscode-terminal-ansiBrightRed)';
    case 92: return 'var(--vscode-terminal-ansiBrightGreen)';
    case 93: return 'var(--vscode-terminal-ansiBrightYellow)';
    case 94: return 'var(--vscode-terminal-ansiBrightBlue)';
    case 95: return 'var(--vscode-terminal-ansiBrightMagenta)';
    case 96: return 'var(--vscode-terminal-ansiBrightCyan)';
    case 97: return 'var(--vscode-terminal-ansiBrightWhite)';
    default: return 'inherit';
  }
};

export const AnsiText: React.FC<{ text: string }> = ({ text }) => {
  if (!text) return null;
  // Match ANSI escape codes like \x1b[31m or \u001b[31;1m
  const parts = text.split(/\x1b\[(\d+(?:;\d+)*)?m/g);
  
  const spans: React.ReactNode[] = [];
  let currentColor = 'inherit';
  let currentBgColor = 'inherit';
  let currentFontWeight = 'normal';
  
  for (let i = 0; i < parts.length; i++) {
    if (i % 2 === 0) {
      // Text chunk
      if (parts[i]) {
        spans.push(
          <span key={i} style={{ color: currentColor, backgroundColor: currentBgColor, fontWeight: currentFontWeight as any }}>
            {parts[i]}
          </span>
        );
      }
    } else {
      // ANSI code chunk
      const codes = parts[i] ? parts[i].split(';').map(Number) : [0];
      for (const code of codes) {
        if (code === 0) {
          currentColor = 'inherit';
          currentBgColor = 'inherit';
          currentFontWeight = 'normal';
        } else if (code === 1) {
          currentFontWeight = 'bold';
        } else if ((code >= 30 && code <= 37) || (code >= 90 && code <= 97)) {
          currentColor = ansiToCss(code);
        } else if ((code >= 40 && code <= 47) || (code >= 100 && code <= 107)) {
          currentBgColor = ansiToCss(code - 10);
        } else if (code === 39) {
          currentColor = 'inherit';
        } else if (code === 49) {
          currentBgColor = 'inherit';
        } else if (code === 22) {
          currentFontWeight = 'normal';
        }
      }
    }
  }
  return <>{spans}</>;
};
