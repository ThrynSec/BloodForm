import { toUpperCamel } from './schema';

export interface HandlerPatchResult {
  content: string;
  line: number; // 0-indexed line number for VS Code cursor
  inserted: boolean;
}

/**
 * Ensures `msgType.Variant => {}` exists inside `match move msg { ... }` in a user's `*.blood` file.
 * If already present, returns its 0-indexed line number without modifying the file.
 */
export function ensureMessageHandlerArm(
  source: string,
  msgType: string,
  msgName: string,
  payload?: 'bool' | 'u64' | 'str',
): HandlerPatchResult {
  const variant = toUpperCamel(msgName);
  const lines = source.split(/\r?\n/);

  // Check if arm already exists (either `MsgType.Variant` or `.Variant`)
  const armRegex = new RegExp(`\\b(?:${escapeRegExp(msgType)}\\.)?\\.?${escapeRegExp(variant)}\\b\\s*(?:\\([^)]*\\))?\\s*=>`);
  for (let i = 0; i < lines.length; i++) {
    if (armRegex.test(lines[i])) {
      return { content: source, line: i, inserted: false };
    }
  }

  // Find `match move msg` (or `match msg`) block and insert before its closing brace
  let matchStart = -1;
  for (let i = 0; i < lines.length; i++) {
    if (/\bmatch\s+(?:move\s+)?msg\b/.test(lines[i])) {
      matchStart = i;
      break;
    }
  }

  const armLine = payload
    ? `        ${msgType}.${variant}(_val) => {}`
    : `        ${msgType}.${variant} => {}`;

  if (matchStart >= 0) {
    let depth = 0;
    let opened = false;
    for (let i = matchStart; i < lines.length; i++) {
      for (const ch of lines[i]) {
        if (ch === '{') {
          depth += 1;
          opened = true;
        } else if (ch === '}') {
          depth -= 1;
          if (opened && depth === 0) {
            lines.splice(i, 0, armLine);
            return { content: lines.join('\n'), line: i, inserted: true };
          }
        }
      }
    }
  }

  // Fallback: append comment stub at end of file
  lines.push(`// TODO: handle ${msgType}.${variant}`);
  return { content: lines.join('\n'), line: lines.length - 1, inserted: true };
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
