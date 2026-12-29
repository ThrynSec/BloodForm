import {
  type BAlign,
  type BBox,
  type BColor,
  type BFormDocument,
  type BFormNode,
  type BGridTrack,
  type BInsets,
  type BJustify,
  type BMessageDef,
  type BShortcut,
  type BSizing,
  type BStateField,
  type BStateType,
  type BStyle,
  type BTextAlign,
  createNode,
  nextNodeId,
  toSnakeCase,
} from './schema';

function findMatchingDelimiter(src: string, openIdx: number, openCh: string, closeCh: string): number {
  let depth = 0;
  let inStr = false;
  let inChar = false;
  let inLineComment = false;

  for (let i = openIdx; i < src.length; i++) {
    const ch = src[i];
    const next = src[i + 1];

    if (inLineComment) {
      if (ch === '\n') inLineComment = false;
      continue;
    }
    if (inStr) {
      if (ch === '\\') { i += 1; continue; }
      if (ch === '"') inStr = false;
      continue;
    }
    if (inChar) {
      if (ch === '\\') { i += 1; continue; }
      if (ch === '\'') inChar = false;
      continue;
    }

    if (ch === '/' && next === '/') { inLineComment = true; i += 1; continue; }
    if (ch === '"') { inStr = true; continue; }
    if (ch === '\'') { inChar = true; continue; }

    if (ch === openCh) depth += 1;
    else if (ch === closeCh) {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function splitTopLevel(input: string, sep = ','): string[] {
  const parts: string[] = [];
  let depthParen = 0;
  let depthBrace = 0;
  let depthBracket = 0;
  let depthAngle = 0;
  let inStr = false;
  let inChar = false;
  let cur = '';

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (inStr) {
      cur += ch;
      if (ch === '\\' && i + 1 < input.length) { cur += input[++i]; continue; }
      if (ch === '"') inStr = false;
      continue;
    }
    if (inChar) {
      cur += ch;
      if (ch === '\\' && i + 1 < input.length) { cur += input[++i]; continue; }
      if (ch === '\'') inChar = false;
      continue;
    }

    if (ch === '"') { inStr = true; cur += ch; continue; }
    if (ch === '\'') { inChar = true; cur += ch; continue; }

    if (ch === '(') depthParen += 1;
    else if (ch === ')' && depthParen > 0) depthParen -= 1;
    else if (ch === '{') depthBrace += 1;
    else if (ch === '}' && depthBrace > 0) depthBrace -= 1;
    else if (ch === '[') depthBracket += 1;
    else if (ch === ']' && depthBracket > 0) depthBracket -= 1;
    else if (ch === '<') depthAngle += 1;
    else if (ch === '>' && depthAngle > 0) depthAngle -= 1;

    if (
      ch === sep &&
      depthParen === 0 &&
      depthBrace === 0 &&
      depthBracket === 0 &&
      depthAngle === 0
    ) {
      if (cur.trim()) parts.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

function unquoteBloodStr(raw: string): string {
  const s = raw.trim();
  if (s.startsWith('"') && s.endsWith('"') && s.length >= 2) {
    return s
      .slice(1, -1)
      .replace(/\\n/g, '\n')
      .replace(/\\r/g, '\r')
      .replace(/\\t/g, '\t')
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, '\\');
  }
  return s;
}

function parseColorExpr(expr: string): BColor | undefined {
  const fromRgb = expr.match(/ui\.Color\.from_rgb\(\s*0x([0-9a-fA-F]{6})\s*,\s*([0-9.]+)\s*\)/);
  if (fromRgb) {
    return { hex: `#${fromRgb[1].toUpperCase()}`, alpha: parseFloat(fromRgb[2]) || 1 };
  }
  const srgb = expr.match(/ui\.Color\.srgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([0-9.]+)\s*\)/);
  if (srgb) {
    const toHex = (n: string) => Math.max(0, Math.min(255, parseInt(n, 10))).toString(16).padStart(2, '0').toUpperCase();
    return { hex: `#${toHex(srgb[1])}${toHex(srgb[2])}${toHex(srgb[3])}`, alpha: parseFloat(srgb[4]) || 1 };
  }
  return undefined;
}

function parseSizingExpr(expr: string): BSizing | undefined {
  const s = expr.trim();
  if (s === '.Fill' || s === 'ui.Sizing.Fill') return { kind: 'fill' };
  if (s === '.Hug' || s === 'ui.Sizing.Hug') return { kind: 'hug' };
  const fixedStruct = s.match(/Fixed\s*\{\s*pt\s*:\s*([0-9.]+)\s*\}/);
  if (fixedStruct) return { kind: 'fixed', pt: parseFloat(fixedStruct[1]) || 0 };
  const fixedCall = s.match(/Fixed\(\s*([0-9.]+)\s*\)/);
  if (fixedCall) return { kind: 'fixed', pt: parseFloat(fixedCall[1]) || 0 };
  return undefined;
}

function parseInsetsExpr(expr: string): BInsets | undefined {
  const s = expr.trim();
  const all = s.match(/ui\.Insets\.all\(\s*([0-9.]+)\s*\)/);
  if (all) {
    const n = parseFloat(all[1]) || 0;
    return { top: n, right: n, bottom: n, left: n };
  }
  const xy = s.match(/ui\.Insets\.xy\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*\)/);
  if (xy) {
    const x = parseFloat(xy[1]) || 0;
    const y = parseFloat(xy[2]) || 0;
    return { top: y, right: x, bottom: y, left: x };
  }
  const full = s.match(/ui\.Insets\s*\{([^}]*)\}/);
  if (full) {
    const ins: BInsets = { top: 0, right: 0, bottom: 0, left: 0 };
    for (const pair of splitTopLevel(full[1], ',')) {
      const [k, v] = pair.split(':').map((p) => p.trim());
      const num = parseFloat(v) || 0;
      if (k === 'top') ins.top = num;
      else if (k === 'right') ins.right = num;
      else if (k === 'bottom') ins.bottom = num;
      else if (k === 'left') ins.left = num;
    }
    return ins;
  }
  return undefined;
}

function parseStyleBlock(inner: string): BStyle {
  const st: BStyle = {};
  const entries = splitTopLevel(inner.replace(/\n/g, ','), ',');
  for (const entry of entries) {
    const colonIdx = entry.indexOf(':');
    if (colonIdx < 0) continue;
    const k = entry.slice(0, colonIdx).trim();
    const v = entry.slice(colonIdx + 1).trim();

    if (k === 'bg') st.bg = parseColorExpr(v);
    else if (k === 'hover_bg') st.hoverBg = parseColorExpr(v);
    else if (k === 'pressed_bg') st.pressedBg = parseColorExpr(v);
    else if (k === 'color') st.color = parseColorExpr(v);
    else if (k === 'border') st.border = parseColorExpr(v);
    else if (k === 'border_w') st.borderW = parseFloat(v) || undefined;
    else if (k === 'radius') st.radius = parseFloat(v) || undefined;
    else if (k === 'opacity') st.opacity = parseFloat(v);
    else if (k === 'scale') st.scale = parseFloat(v);
    else if (k === 'clip_children') st.clipChildren = v === 'true';
    else if (k === 'overlay') st.overlay = v === 'true';
    else if (k === 'blocks_input') st.blocksInput = v !== 'false';
    else if (k === 'animate') st.animate = v === 'true';
    else if (k === 'fade_enter') st.fadeEnter = v === 'true';
    else if (k === 'fade_exit') st.fadeExit = v === 'true';
    else if (k === 'font') {
      const sz = v.match(/size_pt\s*:\s*([0-9.]+)/) ?? v.match(/ui\.Font\.(?:sized|aligned)\(\s*([0-9.]+)/);
      if (sz) st.fontSize = parseFloat(sz[1]) || undefined;
      const fc = v.match(/face\s*:\s*(\d+)/);
      if (fc) st.fontFace = parseInt(fc[1], 10);
      const al = v.match(/align\s*:\s*\.(Left|Center|Right)/);
      if (al) st.textAlign = al[1] as BTextAlign;
    }
  }
  return st;
}

function parseBoxExpr(expr: string, styleMap: Map<string, BStyle>): { box: BBox; style: BStyle } {
  const box: BBox = {};
  let style: BStyle = {};

  if (expr.trim() === 'ui.Box.fill()') {
    return { box: { w: { kind: 'fill' }, h: { kind: 'fill' } }, style };
  }

  const openBrace = expr.indexOf('{');
  const closeBrace = openBrace >= 0 ? findMatchingDelimiter(expr, openBrace, '{', '}') : -1;
  if (openBrace < 0 || closeBrace < 0) return { box, style };

  const inner = expr.slice(openBrace + 1, closeBrace);
  for (const entry of splitTopLevel(inner.replace(/\n/g, ','), ',')) {
    const colonIdx = entry.indexOf(':');
    if (colonIdx < 0) continue;
    const k = entry.slice(0, colonIdx).trim();
    const v = entry.slice(colonIdx + 1).trim();

    if (k === 'w') box.w = parseSizingExpr(v);
    else if (k === 'h') box.h = parseSizingExpr(v);
    else if (k === 'gap') box.gap = parseFloat(v) || undefined;
    else if (k === 'min_w') box.minW = parseFloat(v) || undefined;
    else if (k === 'max_w') box.maxW = parseFloat(v) || undefined;
    else if (k === 'min_h') box.minH = parseFloat(v) || undefined;
    else if (k === 'max_h') box.maxH = parseFloat(v) || undefined;
    else if (k === 'align') {
      const m = v.match(/\.(Start|Center|End|Baseline)/);
      if (m) box.align = m[1] as BAlign;
    } else if (k === 'justify') {
      const m = v.match(/\.(Start|Center|End|SpaceBetween|SpaceAround|SpaceEvenly)/);
      if (m) box.justify = m[1] as BJustify;
    } else if (k === 'pad') {
      box.pad = parseInsetsExpr(v);
    } else if (k === 'style') {
      const inlineSt = v.match(/v\.style\(\s*ui\.Style\s*\{([\s\S]*)\}\s*\)/);
      if (inlineSt) {
        style = parseStyleBlock(inlineSt[1]);
      } else if (styleMap.has(v)) {
        style = { ...styleMap.get(v)! };
      }
    }
  }

  return { box, style };
}

function parseGridCols(expr: string): BGridTrack[] {
  const s = expr.trim().replace(/^\[|\]$/g, '');
  const tracks: BGridTrack[] = [];
  for (const part of splitTopLevel(s, ',')) {
    const fixed = part.match(/Fixed\s*\{\s*pt\s*:\s*([0-9.]+)\s*\}/) ?? part.match(/Fixed\(\s*([0-9.]+)\s*\)/);
    if (fixed) { tracks.push({ kind: 'fixed', pt: parseFloat(fixed[1]) || 100 }); continue; }
    const fr = part.match(/Fr\s*\{\s*n\s*:\s*([0-9.]+)\s*\}/) ?? part.match(/Fr\(\s*([0-9.]+)\s*\)/);
    if (fr) { tracks.push({ kind: 'fr', n: parseFloat(fr[1]) || 1 }); continue; }
    if (part.includes('Auto')) tracks.push({ kind: 'auto' });
  }
  return tracks.length > 0 ? tracks : [{ kind: 'fr', n: 1 }];
}

function extractMsgName(expr: string): string | undefined {
  const s = expr.trim();
  const m = s.match(/(?:[A-Za-z0-9_]+\.)?\.?([A-Z][A-Za-z0-9_]*)/);
  return m?.[1];
}

function parseBlockStatements(
  body: string,
  parentStyleMap: Map<string, BStyle>,
  shortcuts: BShortcut[],
): { nodes: BFormNode[]; onClickMsg?: string } {
  const styleMap = new Map(parentStyleMap);
  const nodes: BFormNode[] = [];
  let containerClickMsg: string | undefined;

  let i = 0;
  const len = body.length;

  while (i < len) {
    // Skip whitespace & comments
    while (i < len && /\s/.test(body[i])) i += 1;
    if (i >= len) break;
    if (body[i] === '/' && body[i + 1] === '/') {
      const nl = body.indexOf('\n', i);
      i = nl < 0 ? len : nl + 1;
      continue;
    }

    // Check `let <name> = v.style(ui.Style { ... })`
    const letMatch = body.slice(i).match(/^let\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*v\.style\(\s*ui\.Style\s*\{/);
    if (letMatch) {
      const varName = letMatch[1];
      const styleBraceOpen = i + letMatch[0].length - 1;
      const styleBraceClose = findMatchingDelimiter(body, styleBraceOpen, '{', '}');
      if (styleBraceClose > styleBraceOpen) {
        styleMap.set(varName, parseStyleBlock(body.slice(styleBraceOpen + 1, styleBraceClose)));
        const closeParen = body.indexOf(')', styleBraceClose);
        i = closeParen >= 0 ? closeParen + 1 : styleBraceClose + 1;
        continue;
      }
    }

    // Check `v.<method>(...)` or `ui.kit.<method>(...)`
    const callMatch = body.slice(i).match(/^(v|ui\.kit)\.([a-zA-Z_][a-zA-Z0-9_]*)\s*\(/);
    if (!callMatch) {
      const nl = body.indexOf('\n', i);
      i = nl < 0 ? len : nl + 1;
      continue;
    }

    const receiver = callMatch[1];
    const method = callMatch[2];
    const openParen = i + callMatch[0].length - 1;
    const closeParen = findMatchingDelimiter(body, openParen, '(', ')');
    if (closeParen < 0) break;

    const argsRaw = body.slice(openParen + 1, closeParen);
    const args = splitTopLevel(argsRaw, ',');
    i = closeParen + 1;

    // Check for trailing `{ mut v => ... }` block
    let trailingBody: string | null = null;
    let probe = i;
    while (probe < len && (body[probe] === ' ' || body[probe] === '\t')) probe += 1;
    if (body[probe] === '{') {
      const closeBrace = findMatchingDelimiter(body, probe, '{', '}');
      if (closeBrace > probe) {
        let inner = body.slice(probe + 1, closeBrace);
        inner = inner.replace(/^\s*(?:mut\s+)?[a-zA-Z_][a-zA-Z0-9_]*\s*=>/, '');
        trailingBody = inner;
        i = closeBrace + 1;
      }
    }

    // Handle `v.on_click(msg)`
    if (receiver === 'v' && method === 'on_click') {
      const msg = extractMsgName(args[0] ?? '');
      if (msg) {
        if (nodes.length > 0) nodes[nodes.length - 1].onClickMsg = msg;
        else containerClickMsg = msg;
      }
      continue;
    }

    // Handle `v.key(key, mods, msg)`
    if (receiver === 'v' && method === 'key' && args.length >= 3) {
      const keyArg = args[0].trim();
      const chMatch = keyArg.match(/ch\s*:\s*'([^']+)'/);
      const namedMatch = keyArg.match(/ui\.KeyIn\.([A-Za-z0-9_]+)/);
      const keyStr = chMatch?.[1] ?? namedMatch?.[1] ?? 'Escape';
      const modsArg = args[1] ?? '';
      const msg = extractMsgName(args[2] ?? '') ?? 'Shortcut';
      shortcuts.push({
        id: nextNodeId(),
        key: keyStr,
        cmd: /cmd\s*:\s*true/.test(modsArg),
        shift: /shift\s*:\s*true/.test(modsArg),
        alt: /alt\s*:\s*true/.test(modsArg),
        msg,
      });
      continue;
    }

    // Containers
    if (receiver === 'v' && ['col', 'row', 'stack', 'scroll', 'grid', 'vstack', 'hstack', 'zstack'].includes(method)) {
      const kindMap: Record<string, 'col' | 'row' | 'stack' | 'scroll' | 'grid'> = {
        col: 'col',
        row: 'row',
        stack: 'stack',
        scroll: 'scroll',
        grid: 'grid',
        vstack: 'col',
        hstack: 'row',
        zstack: 'stack',
      };
      const kind = kindMap[method];
      const isShort = method === 'vstack' || method === 'hstack' || method === 'zstack';
      const key = isShort ? `${kind}_${nodes.length + 1}` : unquoteBloodStr(args[0] ?? kind);
      const node = createNode(kind, key);

      if (isShort) {
        const gap = parseFloat(args[0] ?? '');
        if (Number.isFinite(gap)) node.box.gap = gap;
      } else {
        const { box, style } = parseBoxExpr(args[1] ?? 'ui.Box {}', styleMap);
        node.box = box;
        node.style = style;
        if (kind === 'grid' && args[2]) {
          node.gridCols = parseGridCols(args[2]);
        }
      }

      if (trailingBody !== null) {
        const parsedChildren = parseBlockStatements(trailingBody, styleMap, shortcuts);
        node.children = parsedChildren.nodes;
        if (parsedChildren.onClickMsg) node.onClickMsg = parsedChildren.onClickMsg;

        // Detect freeform `v.stack` with `pos_*` positioned wrappers
        if (
          kind === 'stack' &&
          node.children.length > 0 &&
          node.children.every((c) => c.kind === 'col' && c.key.startsWith('pos_') && c.children.length === 1)
        ) {
          node.freeform = true;
          node.children = node.children.map((wrapper) => {
            const inner = wrapper.children[0];
            inner.box.x = wrapper.box.pad?.left ?? 0;
            inner.box.y = wrapper.box.pad?.top ?? 0;
            return inner;
          });
        }
      }
      nodes.push(node);
      continue;
    }

    // Leaves
    if (receiver === 'v' && (method === 'label' || method === 'label_styled')) {
      const node = createNode('label', `label_${nodes.length + 1}`);
      node.text = unquoteBloodStr(args[0] ?? 'Label');
      if (method === 'label_styled' && args[1] && styleMap.has(args[1].trim())) {
        node.style = { ...styleMap.get(args[1].trim())! };
      }
      nodes.push(node);
    } else if (receiver === 'v' && (method === 'text' || method === 'text_box')) {
      const node = createNode('label', unquoteBloodStr(args[0] ?? 'text'));
      node.text = unquoteBloodStr(args[1] ?? '');
      const stArg = (method === 'text' ? args[2] : args[4])?.trim();
      if (stArg && styleMap.has(stArg)) node.style = { ...styleMap.get(stArg)! };
      nodes.push(node);
    } else if (receiver === 'v' && (method === 'button' || method === 'button_styled')) {
      const node = createNode('button', unquoteBloodStr(args[0] ?? 'btn'));
      node.text = unquoteBloodStr(args[1] ?? 'Button');
      if (method === 'button_styled') {
        const stArg = args[2]?.trim();
        if (stArg && styleMap.has(stArg)) node.style = { ...styleMap.get(stArg)! };
        node.onClickMsg = extractMsgName(args[3] ?? '');
      } else {
        node.style = {};
        node.onClickMsg = extractMsgName(args[2] ?? '');
      }
      nodes.push(node);
    } else if (receiver === 'v' && (method === 'toggle' || method === 'toggle_on' || method === 'toggle_on_styled' || method === 'toggle_styled')) {
      const node = createNode('toggle', unquoteBloodStr(args[0] ?? 'toggle'));
      node.text = unquoteBloodStr(args[1] ?? 'Toggle');
      const stateMatch = (args[2] ?? '').trim().match(/^s\.([a-zA-Z_][a-zA-Z0-9_]*)$/);
      if (stateMatch) node.stateBinding = stateMatch[1];
      const isStyled = method.endsWith('_styled');
      if (isStyled && args[3] && styleMap.has(args[3].trim())) {
        node.style = { ...styleMap.get(args[3].trim())! };
      }
      const msgArg = isStyled ? args[4] : args[3];
      node.onChangeMsg = extractMsgName(msgArg ?? '');
      nodes.push(node);
    } else if (receiver === 'v' && method === 'field') {
      const node = createNode('field', unquoteBloodStr(args[0] ?? 'field'));
      node.text = unquoteBloodStr(args[1] ?? 'Input');
      const stateMatch = (args[2] ?? '').trim().match(/^s\.([a-zA-Z_][a-zA-Z0-9_]*)$/);
      if (stateMatch) node.stateBinding = stateMatch[1];
      node.onChangeMsg = extractMsgName(args[4] ?? '');
      nodes.push(node);
    } else if (receiver === 'v' && method === 'rect') {
      const node = createNode('rect', unquoteBloodStr(args[0] ?? 'rect'));
      const { box, style } = parseBoxExpr(args[1] ?? 'ui.Box {}', styleMap);
      node.box = box;
      node.style = style;
      nodes.push(node);
    } else if (receiver === 'v' && (method === 'spacer' || method === 'spacer_styled' || method === 'space')) {
      const node = createNode('spacer', method === 'space' ? `space_${nodes.length + 1}` : unquoteBloodStr(args[0] ?? 'spacer'));
      if (method !== 'space') {
        node.box.w = parseSizingExpr(args[1] ?? '') ?? { kind: 'fixed', pt: 12 };
        node.box.h = parseSizingExpr(args[2] ?? '') ?? { kind: 'fixed', pt: 12 };
      }
      nodes.push(node);
    } else if (receiver === 'ui.kit' && method === 'switch') {
      const node = createNode('switch', unquoteBloodStr(args[1] ?? 'switch'));
      node.text = unquoteBloodStr(args[2] ?? 'Switch');
      const stateMatch = (args[3] ?? '').trim().match(/^s\.([a-zA-Z_][a-zA-Z0-9_]*)$/);
      if (stateMatch) node.stateBinding = stateMatch[1];
      node.onClickMsg = extractMsgName(args[4] ?? '');
      nodes.push(node);
    } else if (receiver === 'ui.kit' && method === 'segments') {
      const node = createNode('segments', unquoteBloodStr(args[1] ?? 'segments'));
      const rawLabels = (args[2] ?? '').trim().replace(/^\[|\]$/g, '');
      node.segmentLabels = splitTopLevel(rawLabels, ',').map(unquoteBloodStr).filter(Boolean);
      const stateMatch = (args[3] ?? '').trim().match(/^s\.([a-zA-Z_][a-zA-Z0-9_]*)$/);
      if (stateMatch) node.stateBinding = stateMatch[1];
      const wNum = parseFloat(args[4] ?? '');
      if (Number.isFinite(wNum)) node.segmentWidth = wNum;
      node.onChangeMsg = extractMsgName(args[6] ?? '');
      nodes.push(node);
    }
  }

  return { nodes, onClickMsg: containerClickMsg };
}

export function hasBloodUiDrawFunction(source: string): boolean {
  return /fn\s+[a-zA-Z_][a-zA-Z0-9_]*\s*(?:<[^>]*>)?\s*\([^)]*mut\s+\w+\s*:\s*(?:ui\.)?View\s*</.test(source);
}

/**
 * Parses an existing Blood UI source file into a BloodFormDocument.
 */
export function importBloodToForm(source: string, fallbackFormName = 'imported_form'): BFormDocument {
  const nsMatch = source.match(/^\s*namespace\s+([a-zA-Z0-9_.]+)/m);
  const namespace = nsMatch?.[1] ?? 'app';

  // Window metadata from `ui.app.run("Title", 640.0, 420.0, ...)` or `ui.run(...)`
  const runMatch = source.match(/ui(?:\.app)?\.run\(\s*"([^"]*)"\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)/);
  const winTitle = runMatch?.[1] ?? 'BloodForm';
  const winW = runMatch ? Math.round(parseFloat(runMatch[2]) || 640) : 640;
  const winH = runMatch ? Math.round(parseFloat(runMatch[3]) || 420) : 420;
  const theme: 'dark' | 'light' = /\.Light\b/.test(source) && !/\.Dark\b/.test(source) ? 'light' : 'dark';

  // Parse `struct State { ... }`
  const stateFields: BStateField[] = [];
  const stateHead = source.match(/struct\s+State\s*\{/);
  if (stateHead && stateHead.index !== undefined) {
    const open = stateHead.index + stateHead[0].length - 1;
    const close = findMatchingDelimiter(source, open, '{', '}');
    if (close > open) {
      const inner = source.slice(open + 1, close);
      for (const part of splitTopLevel(inner.replace(/\n/g, ','), ',')) {
        const m = part.match(/^(?:pub\s+|priv\s+)?([a-zA-Z_][a-zA-Z0-9_]*)\s*:\s*(bool|u64|i64|f32|str)(?:\s*=\s*(.+))?$/);
        if (m) {
          const type = m[2] as BStateType;
          const rawDef = m[3]?.trim() ?? (type === 'bool' ? 'false' : type === 'str' ? '""' : '0');
          stateFields.push({
            name: m[1],
            type,
            defaultValue: type === 'str' ? unquoteBloodStr(rawDef) : rawDef,
          });
        }
      }
    }
  }

  // Parse `enum *Msg { ... }`
  const messages: BMessageDef[] = [];
  const enumHead = source.match(/enum\s+([A-Za-z0-9_]*Msg)\s*\{/);
  if (enumHead && enumHead.index !== undefined) {
    const open = enumHead.index + enumHead[0].length - 1;
    const close = findMatchingDelimiter(source, open, '{', '}');
    if (close > open) {
      const inner = source.slice(open + 1, close);
      for (const part of splitTopLevel(inner.replace(/\n/g, ','), ',')) {
        const m = part.match(/^([A-Z][A-Za-z0-9_]*)(?:\(\s*(bool|u64|str)\s*\))?$/);
        if (m) {
          messages.push({
            name: m[1],
            payload: m[2] as BMessageDef['payload'],
          });
        }
      }
    }
  }

  // Find primary `draw` function
  const drawHead = source.match(/fn\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*(?:<[^>]*>)?\s*\([^)]*mut\s+\w+\s*:\s*(?:ui\.)?View\s*<[^>]*>[^)]*\)\s*\{/);
  const shortcuts: BShortcut[] = [];
  let rootNodes: BFormNode[] = [];

  if (drawHead && drawHead.index !== undefined) {
    const open = drawHead.index + drawHead[0].length - 1;
    const close = findMatchingDelimiter(source, open, '{', '}');
    if (close > open) {
      const body = source.slice(open + 1, close);
      rootNodes = parseBlockStatements(body, new Map(), shortcuts).nodes;
    }
  }

  let root: BFormNode;
  if (rootNodes.length === 1 && ['col', 'row', 'stack', 'scroll', 'grid'].includes(rootNodes[0].kind)) {
    root = rootNodes[0];
  } else {
    root = createNode('col', 'root');
    root.box = { w: { kind: 'fill' }, h: { kind: 'fill' }, gap: 12, pad: { top: 20, right: 20, bottom: 20, left: 20 } };
    root.children = rootNodes;
  }

  const formName = toSnakeCase(fallbackFormName.replace(/_view$/i, ''));

  return {
    schemaVersion: 1,
    namespace,
    formName,
    window: {
      title: winTitle,
      width: winW,
      height: winH,
      theme,
    },
    stateFields,
    messages,
    shortcuts,
    timers: [],
    root,
  };
}
