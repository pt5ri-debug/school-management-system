export function sanitizeText(value: string, max = 2000): string {
  return value
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .slice(0, max);
}

const SECRET_PATTERNS: Array<[RegExp, string]> = [
  [/(password|passwd|pwd)\s*[:=]\s*[^\s,;]+/gi, '$1=[redacted]'],
  [/(authorization)\s*:\s*[^\s,;]+/gi, '$1=[redacted]'],
  [/(cookie)\s*:\s*[^\s,;]+/gi, '$1=[redacted]'],
  [/(token|secret|api[_-]?key)\s*[:=]\s*[^\s,;]+/gi, '$1=[redacted]'],
  [/file:\/\/[^\s,;]+/gi, 'file:[redacted]'],
  [/[A-Za-z]:\\[^\s,;]+/g, '[path]'],
  [/\/(?:[A-Za-z0-9._-]+\/){2,}[A-Za-z0-9._-]+/g, '[path]'],
];

export function redactSecrets(value: string): string {
  return SECRET_PATTERNS.reduce((current, [pattern, replacement]) => {
    pattern.lastIndex = 0;
    return current.replace(pattern, replacement);
  }, value);
}

export function safeErrorMessage(error: unknown): string {
  if (error instanceof Error) return redactSecrets(sanitizeText(error.message));
  return 'Unknown operational error';
}
