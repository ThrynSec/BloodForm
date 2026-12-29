import {
  type CustomComponentDef,
  type CustomComponentManifest,
  type CustomPropDef,
  type CustomPropType,
  toUpperCamel,
} from './schema';

function splitTopLevelCommas(input: string): string[] {
  const parts: string[] = [];
  let depthAngle = 0;
  let depthParen = 0;
  let depthBracket = 0;
  let depthBrace = 0;
  let cur = '';

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === '<') depthAngle += 1;
    else if (ch === '>' && depthAngle > 0) depthAngle -= 1;
    else if (ch === '(') depthParen += 1;
    else if (ch === ')' && depthParen > 0) depthParen -= 1;
    else if (ch === '[') depthBracket += 1;
    else if (ch === ']' && depthBracket > 0) depthBracket -= 1;
    else if (ch === '{') depthBrace += 1;
    else if (ch === '}' && depthBrace > 0) depthBrace -= 1;

    if (ch === ',' && depthAngle === 0 && depthParen === 0 && depthBracket === 0 && depthBrace === 0) {
      if (cur.trim()) parts.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

function mapBloodTypeToPropType(rawType: string): CustomPropType {
  const t = rawType.trim();
  if (t === 'str') return 'str';
  if (t === 'bool') return 'bool';
  if (/^(f32|f64|u8|u16|u32|u64|i8|i16|i32|i64)$/.test(t)) return 'number';
  if (t === 'Msg' || t.endsWith('Msg')) return 'msg';
  if (t === 'ui.tokens.Theme' || t === 'Theme') return 'theme';
  return 'expr';
}

function defaultForPropType(type: CustomPropType, name: string): string {
  switch (type) {
    case 'str': return toUpperCamel(name);
    case 'bool': return 'false';
    case 'number': return '0';
    case 'msg': return `${toUpperCamel(name)}Event`;
    case 'theme': return '.Dark';
    case 'expr': return '.Default';
  }
}

/**
 * Scans a Blood source file for UI component functions whose first parameter is `mut v: ui.View<...>`.
 */
export function parseBloodComponentsFromSource(source: string): CustomComponentDef[] {
  const nsMatch = source.match(/^\s*namespace\s+([a-zA-Z0-9_.]+)/m);
  const ns = nsMatch?.[1] ?? '';

  const results: CustomComponentDef[] = [];
  const fnHeadRegex = /(?:^|\n)\s*(pub\s+|priv\s+)?fn\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*(?:<[^>]*>)?\s*\(/g;

  let match: RegExpExecArray | null;
  while ((match = fnHeadRegex.exec(source)) !== null) {
    const vis = (match[1] ?? '').trim();
    const fnName = match[2];

    // Scan balanced parentheses for parameter list (handles nested fn types like `(mut ui.View<Msg>) -> ()`)
    const openIdx = fnHeadRegex.lastIndex - 1;
    let depth = 1;
    let i = openIdx + 1;
    while (i < source.length && depth > 0) {
      if (source[i] === '(') depth += 1;
      else if (source[i] === ')') depth -= 1;
      i += 1;
    }
    if (depth !== 0) continue;
    const paramsRaw = source.slice(openIdx + 1, i - 1);
    fnHeadRegex.lastIndex = i;

    if (vis === 'priv') continue;
    if (fnName === 'main' || fnName === 'on' || fnName.startsWith('draw_')) continue;

    const params = splitTopLevelCommas(paramsRaw);
    if (params.length === 0) continue;

    // First param must be `mut v: ui.View<...>` (or `mut v: View<...>`)
    if (!/\bmut\s+\w+\s*:\s*(?:ui\.)?View\s*</.test(params[0])) continue;

    let startIdx = 1;
    let takesKey = false;
    if (params.length > 1 && /^\s*key\s*:\s*str\b/.test(params[1])) {
      takesKey = true;
      startIdx = 2;
    }

    let endIdx = params.length;
    let isContainer = false;
    if (endIdx > startIdx) {
      const last = params[endIdx - 1];
      if (/(?:ui\.)?View\s*</.test(last) && /->/.test(last)) {
        isContainer = true;
        endIdx -= 1;
      }
    }

    const props: CustomPropDef[] = [];
    for (let i = startIdx; i < endIdx; i++) {
      const p = params[i].replace(/^\s*(?:move|mut)\s+/, '');
      const colonIdx = p.indexOf(':');
      if (colonIdx < 0) continue;
      const pName = p.slice(0, colonIdx).trim();
      const rest = p.slice(colonIdx + 1).trim();
      const eqIdx = rest.indexOf('=');
      const pTypeRaw = (eqIdx >= 0 ? rest.slice(0, eqIdx) : rest).trim();
      const explicitDefault = eqIdx >= 0 ? rest.slice(eqIdx + 1).trim() : undefined;
      const propType = mapBloodTypeToPropType(pTypeRaw);
      props.push({
        name: pName,
        type: propType,
        default: explicitDefault ?? defaultForPropType(propType, pName),
      });
    }

    const call = ns ? `${ns}.${fnName}` : fnName;
    results.push({
      id: call,
      label: toUpperCamel(fnName),
      call,
      category: ns ? `Workspace (${ns})` : 'Workspace',
      description: `Discovered Blood UI function ${call}`,
      isContainer,
      takesKey,
      previewKind: isContainer ? 'card' : 'box',
      props,
      source: 'workspace',
    });
  }

  return results;
}

export function parseComponentManifest(jsonText: string): CustomComponentDef[] {
  const parsed = JSON.parse(jsonText) as CustomComponentManifest;
  if (!parsed || !Array.isArray(parsed.components)) {
    return [];
  }
  const defaultCategory = parsed.library?.trim() || 'Custom';
  return parsed.components
    .filter((c) => c && typeof c.id === 'string' && typeof c.call === 'string')
    .map((c) => ({
      id: c.id,
      label: c.label || c.id,
      call: c.call,
      category: c.category || defaultCategory,
      description: c.description,
      isContainer: Boolean(c.isContainer),
      takesKey: c.takesKey ?? true,
      previewKind: c.previewKind ?? (c.isContainer ? 'card' : 'box'),
      props: Array.isArray(c.props) ? c.props : [],
      source: 'manifest',
    }));
}

export function mergeCustomComponents(
  manifestComponents: CustomComponentDef[],
  workspaceComponents: CustomComponentDef[],
): CustomComponentDef[] {
  const byCall = new Map<string, CustomComponentDef>();
  for (const w of workspaceComponents) {
    byCall.set(w.call, w);
  }
  // Manifest definitions take precedence over auto-discovered workspace signatures
  for (const m of manifestComponents) {
    byCall.set(m.call, m);
  }
  return Array.from(byCall.values());
}
