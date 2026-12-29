import {
  type BBox,
  type BColor,
  type BFormDocument,
  type BFormNode,
  type BGridTrack,
  type BInsets,
  type BMessageDef,
  type BShortcut,
  type BSizing,
  type BStyle,
  isContainerKind,
  toKebabCase,
  toSnakeCase,
  toUpperCamel,
} from './schema';

function escapeBloodStr(s: string): string {
  return s
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t');
}

function fmtF32(n: number): string {
  if (!Number.isFinite(n)) return '0.0';
  const s = Number(n.toFixed(4)).toString();
  return s.includes('.') ? s : `${s}.0`;
}

function fmtColor(c: BColor): string {
  const clean = c.hex.replace(/^#/, '');
  const hexNum = /^[0-9a-fA-F]{6}$/.test(clean) ? clean.toUpperCase() : '000000';
  const alpha = Math.max(0, Math.min(1, c.alpha ?? 1));
  return `ui.Color.from_rgb(0x${hexNum}, ${fmtF32(alpha)})`;
}

function fmtSizing(s: BSizing): string {
  switch (s.kind) {
    case 'fill':
      return '.Fill';
    case 'hug':
      return '.Hug';
    case 'fixed':
      return `ui.Sizing.Fixed { pt: ${fmtF32(s.pt)} }`;
  }
}

function fmtInsets(p: BInsets): string | null {
  if (p.top === 0 && p.right === 0 && p.bottom === 0 && p.left === 0) {
    return null;
  }
  if (p.top === p.right && p.right === p.bottom && p.bottom === p.left) {
    return `ui.Insets.all(${fmtF32(p.top)})`;
  }
  if (p.top === p.bottom && p.left === p.right) {
    return `ui.Insets.xy(${fmtF32(p.left)}, ${fmtF32(p.top)})`;
  }
  return `ui.Insets { left: ${fmtF32(p.left)}, top: ${fmtF32(p.top)}, right: ${fmtF32(p.right)}, bottom: ${fmtF32(p.bottom)} }`;
}

function fmtGridTrack(t: BGridTrack): string {
  switch (t.kind) {
    case 'fixed':
      return `ui.GridTrack.Fixed { pt: ${fmtF32(t.pt)} }`;
    case 'fr':
      return `ui.GridTrack.Fr { n: ${fmtF32(t.n)} }`;
    case 'auto':
      return 'ui.GridTrack.Auto';
  }
}

function fmtKeyIn(key: string): string {
  const k = key.trim();
  const named = new Set(['Escape', 'Enter', 'Tab', 'Backspace', 'Delete', 'Up', 'Down', 'Left', 'Right', 'Home', 'End']);
  if (named.has(k)) return `ui.KeyIn.${k}`;
  const ch = k.length > 0 ? k[0] : 'a';
  return `ui.KeyIn.Char { ch: '${ch.replace(/'/g, "\\'")}' }`;
}

function fmtMods(sc: BShortcut): string {
  const parts: string[] = [];
  if (sc.cmd) parts.push('cmd: true');
  if (sc.shift) parts.push('shift: true');
  if (sc.alt) parts.push('alt: true');
  return parts.length === 0 ? 'ui.Mods {}' : `ui.Mods { ${parts.join(', ')} }`;
}

function hasAnyStyle(st: BStyle): boolean {
  return Boolean(
    st.bg ||
      st.hoverBg ||
      st.pressedBg ||
      st.color ||
      st.border ||
      (st.borderW && st.borderW > 0) ||
      (st.radius && st.radius > 0) ||
      (st.opacity !== undefined && st.opacity < 1) ||
      (st.scale !== undefined && st.scale !== 1) ||
      (st.fontSize && st.fontSize > 0) ||
      (st.fontFace && st.fontFace > 0) ||
      (st.textAlign && st.textAlign !== 'Left') ||
      st.clipChildren ||
      st.overlay ||
      st.blocksInput === false ||
      st.animate ||
      st.fadeEnter ||
      st.fadeExit,
  );
}

function fmtStyleExpr(st: BStyle): string {
  const fields: string[] = [];
  if (st.bg) fields.push(`bg: .Some(${fmtColor(st.bg)})`);
  if (st.hoverBg) fields.push(`hover_bg: .Some(${fmtColor(st.hoverBg)})`);
  if (st.pressedBg) fields.push(`pressed_bg: .Some(${fmtColor(st.pressedBg)})`);
  if (st.color) fields.push(`color: .Some(${fmtColor(st.color)})`);
  if (st.border) fields.push(`border: .Some(${fmtColor(st.border)})`);
  if (st.borderW && st.borderW > 0) fields.push(`border_w: ${fmtF32(st.borderW)}`);
  if (st.radius && st.radius > 0) fields.push(`radius: ${fmtF32(st.radius)}`);
  if (st.opacity !== undefined && st.opacity < 1) fields.push(`opacity: ${fmtF32(st.opacity)}`);
  if (st.scale !== undefined && st.scale !== 1) fields.push(`scale: ${fmtF32(st.scale)}`);

  const hasFont = (st.fontSize && st.fontSize > 0) || (st.fontFace && st.fontFace > 0) || (st.textAlign && st.textAlign !== 'Left');
  if (hasFont) {
    const fontFields: string[] = [];
    if (st.fontSize && st.fontSize > 0) fontFields.push(`size_pt: ${fmtF32(st.fontSize)}`);
    if (st.fontFace && st.fontFace > 0) {
      fontFields.push(`face: ${st.fontFace}u8`);
      fontFields.push('explicit_face: true');
    }
    if (st.textAlign && st.textAlign !== 'Left') fontFields.push(`align: .${st.textAlign}`);
    fields.push(`font: ui.Font { ${fontFields.join(', ')} }`);
  }

  if (st.clipChildren) fields.push('clip_children: true');
  if (st.overlay) fields.push('overlay: true');
  if (st.blocksInput === false) fields.push('blocks_input: false');
  if (st.animate) fields.push('animate: true');
  if (st.fadeEnter) fields.push('fade_enter: true');
  if (st.fadeExit) fields.push('fade_exit: true');

  return `v.style(ui.Style { ${fields.join(', ')} })`;
}

function fmtBoxExpr(box: BBox, styleVar: string | null): string {
  const fields: string[] = [];
  if (styleVar) fields.push(`style: ${styleVar}`);
  if (box.w && box.w.kind !== 'fill') fields.push(`w: ${fmtSizing(box.w)}`);
  if (box.h && box.h.kind !== 'hug') fields.push(`h: ${fmtSizing(box.h)}`);
  if (box.gap && box.gap > 0) fields.push(`gap: ${fmtF32(box.gap)}`);
  if (box.align && box.align !== 'Start') fields.push(`align: .${box.align}`);
  if (box.justify && box.justify !== 'Start') fields.push(`justify: .${box.justify}`);
  if (box.pad) {
    const ins = fmtInsets(box.pad);
    if (ins) fields.push(`pad: ${ins}`);
  }
  if (box.minW && box.minW > 0) fields.push(`min_w: ${fmtF32(box.minW)}`);
  if (box.maxW && box.maxW > 0) fields.push(`max_w: ${fmtF32(box.maxW)}`);
  if (box.minH && box.minH > 0) fields.push(`min_h: ${fmtF32(box.minH)}`);
  if (box.maxH && box.maxH > 0) fields.push(`max_h: ${fmtF32(box.maxH)}`);

  return fields.length === 0 ? 'ui.Box {}' : `ui.Box { ${fields.join(', ')} }`;
}

export function collectMessages(doc: BFormDocument): BMessageDef[] {
  const map = new Map<string, BMessageDef>();
  for (const m of doc.messages) {
    if (m.name.trim()) {
      const name = toUpperCamel(m.name.trim());
      map.set(name, { name, payload: m.payload });
    }
  }

  for (const sc of doc.shortcuts ?? []) {
    if (sc.msg.trim()) {
      const name = toUpperCamel(sc.msg.trim());
      if (!map.has(name)) map.set(name, { name });
    }
  }

  for (const tm of doc.timers ?? []) {
    if (tm.msg.trim()) {
      const name = toUpperCamel(tm.msg.trim());
      if (!map.has(name)) map.set(name, { name });
    }
  }

  const walk = (n: BFormNode) => {
    if (n.onClickMsg?.trim()) {
      const name = toUpperCamel(n.onClickMsg.trim());
      if (!map.has(name)) map.set(name, { name });
    }
    if (n.onChangeMsg?.trim()) {
      const name = toUpperCamel(n.onChangeMsg.trim());
      if (!map.has(name)) {
        const payload = n.kind === 'toggle' ? 'bool' : n.kind === 'segments' ? 'u64' : n.kind === 'field' ? 'str' : undefined;
        map.set(name, { name, payload });
      }
    }
    if (n.kind === 'custom' && n.customPropDefs && n.customProps) {
      for (const def of n.customPropDefs) {
        if (def.type === 'msg') {
          const val = n.customProps[def.name]?.trim();
          if (val) {
            const name = toUpperCamel(val);
            if (!map.has(name)) map.set(name, { name });
          }
        }
      }
    }
    for (const c of n.children) walk(c);
  };
  walk(doc.root);

  if (map.size === 0) {
    map.set('None', { name: 'None' });
  }
  return Array.from(map.values());
}

export function getMsgTypeName(doc: BFormDocument): string {
  return `${toUpperCamel(doc.formName)}Msg`;
}

export function getDrawFnName(doc: BFormDocument): string {
  return `draw_${toSnakeCase(doc.formName)}`;
}

export function generateViewBlood(doc: BFormDocument): string {
  const ns = doc.namespace.trim() || 'app';
  const msgType = getMsgTypeName(doc);
  const drawFn = getDrawFnName(doc);
  const themeToken = doc.window.theme === 'light' ? '.Light' : '.Dark';
  const messages = collectMessages(doc);
  const hasStrPayload = messages.some((m) => m.payload === 'str');
  const lines: string[] = [];

  lines.push('// AUTO-GENERATED by BloodForm - do not edit manually.');
  lines.push(`// Source: ${toSnakeCase(doc.formName)}.bform.json`);
  lines.push(`namespace ${ns}`);
  lines.push('');

  const derive = hasStrPayload ? '@derive(Clone, Eq)' : '@derive(Copy, Eq)';
  lines.push(`${derive} pub enum ${msgType} {`);
  for (const m of messages) {
    if (m.payload) {
      lines.push(`    ${m.name}(${m.payload})`);
    } else {
      lines.push(`    ${m.name}`);
    }
  }
  lines.push('}');
  lines.push('');

  // Emit Timer helper functions if any timers are defined in the Component Tray
  for (const tm of doc.timers ?? []) {
    if (!tm.name.trim() || !tm.msg.trim()) continue;
    const fnName = `start_${toSnakeCase(tm.name)}`;
    const variant = `${msgType}.${toUpperCamel(tm.msg.trim())}`;
    const ms = Math.max(1, Math.round(tm.delayMs || 500));
    lines.push(`fn ${fnName}(mut cmds: ui.Cmds<${msgType}>) {`);
    lines.push(`    cmds.after(std.time.millis(${ms}), ${variant})`);
    lines.push('}');
    lines.push('');
  }

  lines.push(`fn ${drawFn}(s: State, mut v: ui.View<${msgType}>) {`);

  let styleCounter = 0;

  const emitNode = (node: BFormNode, depth: number) => {
    const ind = '    '.repeat(depth);
    const key = escapeBloodStr(node.key || 'node');
    let styleVar: string | null = null;

    if (hasAnyStyle(node.style)) {
      styleCounter += 1;
      styleVar = `st_${styleCounter}`;
      lines.push(`${ind}let ${styleVar} = ${fmtStyleExpr(node.style)}`);
    }

    const msgFallback = `${msgType}.${messages[0].name}`;
    const clickVariant = node.onClickMsg?.trim()
      ? `${msgType}.${toUpperCamel(node.onClickMsg.trim())}`
      : msgFallback;

    if (isContainerKind(node.kind)) {
      const boxExpr = fmtBoxExpr(node.box, styleVar);
      if (node.freeform) {
        lines.push(`${ind}v.stack("${key}", ${boxExpr}) { mut v =>`);
      } else if (node.kind === 'grid') {
        const cols = (node.gridCols && node.gridCols.length > 0 ? node.gridCols : [{ kind: 'fr', n: 1 } as BGridTrack])
          .map(fmtGridTrack)
          .join(', ');
        lines.push(`${ind}v.grid("${key}", ${boxExpr}, [${cols}]) { mut v =>`);
      } else if (node.kind === 'card' || node.kind === 'dialog') {
        lines.push(`${ind}v.col("${key}", ${boxExpr}) { mut v =>`);
      } else {
        lines.push(`${ind}v.${node.kind}("${key}", ${boxExpr}) { mut v =>`);
      }

      if (node.onClickMsg?.trim()) {
        lines.push(`${ind}    v.on_click(${clickVariant})`);
      }

      // Optional header text for card/dialog templates
      if ((node.kind === 'card' || node.kind === 'dialog') && node.text?.trim()) {
        styleCounter += 1;
        const hdrSt = `st_${styleCounter}`;
        lines.push(`${ind}    let ${hdrSt} = v.style(ui.Style { font: ui.Font { size_pt: 13.0, face: 2u8, explicit_face: true } })`);
        lines.push(`${ind}    v.text("${key}_title", "${escapeBloodStr(node.text)}", ${hdrSt})`);
      }

      for (const child of node.children) {
        if (node.freeform) {
          const cx = child.box.x ?? 0;
          const cy = child.box.y ?? 0;
          const cKey = escapeBloodStr(child.key || 'node');
          const childInd = '    '.repeat(depth + 1);
          lines.push(
            `${childInd}v.col("pos_${cKey}", ui.Box { w: .Hug, h: .Hug, pad: ui.Insets { left: ${fmtF32(cx)}, top: ${fmtF32(cy)}, right: 0.0, bottom: 0.0 } }) { mut v =>`,
          );
          emitNode(child, depth + 2);
          lines.push(`${childInd}}`);
        } else {
          emitNode(child, depth + 1);
        }
      }
      lines.push(`${ind}}`);
      return;
    }

    const textExpr = node.stateBinding?.trim()
      ? `"${escapeBloodStr(node.text ? `${node.text}: ` : '')}\${s.${node.stateBinding.trim()}}"`
      : `"${escapeBloodStr(node.text ?? '')}"`;

    switch (node.kind) {
      case 'rect': {
        const boxExpr = fmtBoxExpr(node.box, styleVar);
        lines.push(`${ind}v.rect("${key}", ${boxExpr})`);
        if (node.onClickMsg?.trim()) {
          lines.push(`${ind}v.on_click(${clickVariant})`);
        }
        break;
      }
      case 'spacer': {
        const w = fmtSizing(node.box.w ?? { kind: 'fixed', pt: 12 });
        const h = fmtSizing(node.box.h ?? { kind: 'fixed', pt: 12 });
        if (styleVar) {
          lines.push(`${ind}v.spacer_styled("${key}", ${w}, ${h}, ${styleVar})`);
        } else {
          lines.push(`${ind}v.spacer("${key}", ${w}, ${h})`);
        }
        break;
      }
      case 'label': {
        const stArg = styleVar ?? 'ui.StyleId.none()';
        lines.push(`${ind}v.text("${key}", ${textExpr}, ${stArg})`);
        break;
      }
      case 'button': {
        const label = `"${escapeBloodStr(node.text ?? 'Button')}"`;
        if (styleVar) {
          lines.push(`${ind}v.button_styled("${key}", ${label}, ${styleVar}, ${clickVariant})`);
        } else {
          lines.push(`${ind}v.button("${key}", ${label}, ${clickVariant})`);
        }
        break;
      }
      case 'toggle': {
        const label = `"${escapeBloodStr(node.text ?? 'Toggle')}"`;
        const checkedExpr = node.stateBinding?.trim() ? `s.${node.stateBinding.trim()}` : 'false';
        const changeMsg = node.onChangeMsg?.trim()
          ? `${msgType}.${toUpperCamel(node.onChangeMsg.trim())}(val)`
          : clickVariant;
        if (styleVar) {
          lines.push(`${ind}v.toggle_on_styled("${key}", ${label}, ${checkedExpr}, ${styleVar}, |val| ${changeMsg})`);
        } else {
          lines.push(`${ind}v.toggle_on("${key}", ${label}, ${checkedExpr}, |val| ${changeMsg})`);
        }
        break;
      }
      case 'field': {
        const label = `"${escapeBloodStr(node.text ?? 'Input')}"`;
        const valExpr = node.stateBinding?.trim() ? `s.${node.stateBinding.trim()}` : '""';
        const specParts: string[] = [];
        if (node.box.w && node.box.w.kind !== 'fill') specParts.push(`w: ${fmtSizing(node.box.w)}`);
        if (node.box.h) specParts.push(`h: ${fmtSizing(node.box.h)}`);
        if (styleVar) specParts.push(`style: ${styleVar}`);
        const spec = specParts.length === 0 ? 'ui.FieldSpec {}' : `ui.FieldSpec { ${specParts.join(', ')} }`;
        const changeMsg = node.onChangeMsg?.trim()
          ? `${msgType}.${toUpperCamel(node.onChangeMsg.trim())}(move next)`
          : clickVariant;
        lines.push(`${ind}v.field("${key}", ${label}, ${valExpr}, ${spec}, |move next| ${changeMsg})`);
        break;
      }
      case 'switch': {
        const label = `"${escapeBloodStr(node.text ?? 'Switch')}"`;
        const checkedExpr = node.stateBinding?.trim() ? `s.${node.stateBinding.trim()}` : 'false';
        lines.push(`${ind}ui.kit.switch(mut v, "${key}", ${label}, ${checkedExpr}, ${clickVariant}, ${themeToken})`);
        break;
      }
      case 'segments': {
        const labels = (node.segmentLabels && node.segmentLabels.length > 0 ? node.segmentLabels : ['One', 'Two'])
          .map((l) => `"${escapeBloodStr(l)}"`)
          .join(', ');
        const choiceExpr = node.stateBinding?.trim() ? `s.${node.stateBinding.trim()}` : '0u64';
        const width = fmtF32(node.segmentWidth ?? 240);
        const pickMsg = node.onChangeMsg?.trim()
          ? `${msgType}.${toUpperCamel(node.onChangeMsg.trim())}(ix)`
          : clickVariant;
        lines.push(`${ind}ui.kit.segments(mut v, "${key}", [${labels}], ${choiceExpr}, ${width}, ${themeToken}, |ix| ${pickMsg})`);
        break;
      }
      case 'rolling_number': {
        const stArg = styleVar ?? 'ui.StyleId.none()';
        const display = node.stateBinding?.trim() ? `"\${s.${node.stateBinding.trim()}}"` : `"${escapeBloodStr(node.text ?? '0')}"`;
        lines.push(`${ind}// Tip: swap for ui.kit.rolling_number with a motion.Odometer field in State`);
        lines.push(`${ind}v.text("${key}", ${display}, ${stArg})`);
        break;
      }
      case 'progress': {
        const pct = Math.max(0, Math.min(100, node.progressValue ?? 50));
        const trackBg = node.style.bg ? fmtColor(node.style.bg) : 'ui.Color.from_rgb(0x262936, 1.0)';
        const fillBg = node.style.color ? fmtColor(node.style.color) : 'ui.Color.from_rgb(0xDC2626, 1.0)';
        const rad = fmtF32(node.style.radius ?? 5);
        const h = fmtSizing(node.box.h ?? { kind: 'fixed', pt: 10 });
        styleCounter += 1;
        const trSt = `st_${styleCounter}`;
        styleCounter += 1;
        const flSt = `st_${styleCounter}`;
        lines.push(`${ind}let ${trSt} = v.style(ui.Style { bg: .Some(${trackBg}), radius: ${rad}, clip_children: true })`);
        lines.push(`${ind}let ${flSt} = v.style(ui.Style { bg: .Some(${fillBg}), radius: ${rad} })`);
        lines.push(`${ind}v.stack("${key}", ui.Box { style: ${trSt}, h: ${h} }) { mut v =>`);
        lines.push(`${ind}    v.rect("${key}_fill", ui.Box { style: ${flSt}, w: ui.Sizing.Fixed { pt: ${fmtF32(pct * 2)} }, h: .Fill })`);
        lines.push(`${ind}}`);
        break;
      }
      case 'image':
      case 'canvas':
      case 'editor': {
        const boxExpr = fmtBoxExpr(node.box, styleVar);
        lines.push(`${ind}// TODO: wire ${node.kind} "${key}" (${escapeBloodStr(node.text ?? '')})`);
        lines.push(`${ind}v.rect("${key}", ${boxExpr})`);
        break;
      }
      case 'subform': {
        const fnCall = toSnakeCase(node.subformFn || 'draw_sub_panel');
        lines.push(`${ind}${fnCall}(s, mut v)`);
        break;
      }
      case 'custom': {
        const call = node.customCall?.trim() || 'custom_widget';
        const args: string[] = ['mut v'];
        if (node.customTakesKey !== false) {
          args.push(`"${key}"`);
        }
        for (const pDef of node.customPropDefs ?? []) {
          const raw = (node.customProps?.[pDef.name] ?? pDef.default ?? '').trim();
          if (raw.startsWith('s.')) {
            args.push(raw);
            continue;
          }
          switch (pDef.type) {
            case 'str':
              args.push(`"${escapeBloodStr(raw)}"`);
              break;
            case 'bool':
              args.push(raw === 'true' ? 'true' : 'false');
              break;
            case 'number':
              args.push(raw || '0');
              break;
            case 'msg':
              args.push(raw ? `${msgType}.${toUpperCamel(raw)}` : msgFallback);
              break;
            case 'theme':
              args.push(raw === '.Light' ? '.Light' : raw === '.Dark' ? '.Dark' : themeToken);
              break;
            case 'expr':
              args.push(raw || '.Default');
              break;
          }
        }
        if (node.customIsContainer) {
          lines.push(`${ind}${call}(${args.join(', ')}) { mut v =>`);
          for (const child of node.children) {
            emitNode(child, depth + 1);
          }
          lines.push(`${ind}}`);
        } else {
          lines.push(`${ind}${call}(${args.join(', ')})`);
        }
        break;
      }
    }
  };

  emitNode(doc.root, 1);

  // Window-level keyboard shortcuts from Component Tray
  for (const sc of doc.shortcuts ?? []) {
    if (!sc.key.trim() || !sc.msg.trim()) continue;
    const variant = `${msgType}.${toUpperCamel(sc.msg.trim())}`;
    lines.push(`    v.key(${fmtKeyIn(sc.key)}, ${fmtMods(sc)}, ${variant})`);
  }

  lines.push('}');
  lines.push('');

  return lines.join('\n');
}

export function generateHandlerBlood(doc: BFormDocument): string {
  const ns = doc.namespace.trim() || 'app';
  const msgType = getMsgTypeName(doc);
  const drawFn = getDrawFnName(doc);
  const messages = collectMessages(doc);
  const hasStrField = doc.stateFields.some((f) => f.type === 'str');
  const lines: string[] = [];

  lines.push(`namespace ${ns}`);
  lines.push('');

  const derive = hasStrField ? '@derive(Clone)' : '@derive(Copy)';
  lines.push(`${derive} pub struct State {`);
  if (doc.stateFields.length === 0) {
    lines.push('    ready: bool = true');
  } else {
    for (const f of doc.stateFields) {
      const name = toSnakeCase(f.name);
      const val = f.type === 'str' ? `"${escapeBloodStr(f.defaultValue)}"` : f.defaultValue || (f.type === 'bool' ? 'false' : '0');
      lines.push(`    ${name}: ${f.type} = ${val}`);
    }
  }
  lines.push('}');
  lines.push('');

  lines.push(`fn on(mut s: State, move msg: ${msgType}, mut cmds: ui.Cmds<${msgType}>) {`);
  lines.push('    match move msg {');
  for (const m of messages) {
    if (m.payload) {
      lines.push(`        ${msgType}.${m.name}(_val) => {}`);
    } else if (m.name.toLowerCase().includes('quit')) {
      lines.push(`        ${msgType}.${m.name} => cmds.quit()`);
    } else {
      lines.push(`        ${msgType}.${m.name} => {}`);
    }
  }
  lines.push('    }');
  lines.push('}');
  lines.push('');

  const title = escapeBloodStr(doc.window.title || 'BloodForm');
  const w = fmtF32(doc.window.width || 640);
  const h = fmtF32(doc.window.height || 420);
  lines.push('pub fn main() -> u8 {');
  lines.push(`    provide { ui.WindowHost } { ui.app.run("${title}", ${w}, ${h}, State {}, ${drawFn}, on) }`);
  lines.push('}');
  lines.push('');

  return lines.join('\n');
}

export function generateTestsBlood(doc: BFormDocument): string {
  const ns = doc.namespace.trim() || 'app';
  const msgType = getMsgTypeName(doc);
  const drawFn = getDrawFnName(doc);
  const w = fmtF32(doc.window.width || 640);
  const h = fmtF32(doc.window.height || 420);

  return [
    '// Headless smoke test generated by BloodForm',
    `namespace ${ns}`,
    '',
    `test "${toSnakeCase(doc.formName)} renders without errors" {`,
    '    let s = State {}',
    `    let w = ui.Scene.open<${msgType}>(128, ${w}, ${h})`,
    '    let sh = ui.FakeShell {}',
    `    let _ = w.step_with(s, mut sh, ui.OutlineText {}, ${drawFn})`,
    '    assert w.slab.v.decl.len() > 0',
    '}',
    '',
  ].join('\n');
}

export function generatePackageBlood(appName: string, namespace = 'app'): string {
  const pkg = toKebabCase(appName);
  const ns = namespace.trim() || 'app';
  return [
    'Package {',
    `    name: "${pkg}"`,
    `    entry: "${ns}.main"`,
    '    deps: [',
    '        Dep { name: "ui", source: .Blood, allow_ffi: true, allow_callbacks: ["blood_ui_live_relayout_cb"] }',
    '        Dep { name: "ui.app", source: .Blood, allow_ffi: true }',
    '    ]',
    '}',
    '',
  ].join('\n');
}
