export type ContainerKind = 'col' | 'row' | 'stack' | 'scroll' | 'grid' | 'card' | 'dialog';
export type LeafKind =
  | 'rect'
  | 'spacer'
  | 'label'
  | 'button'
  | 'toggle'
  | 'field'
  | 'switch'
  | 'segments'
  | 'rolling_number'
  | 'progress'
  | 'image'
  | 'canvas'
  | 'editor'
  | 'subform'
  | 'custom';

export type BNodeKind = ContainerKind | LeafKind;

export const CONTAINER_KINDS: ReadonlySet<BNodeKind> = new Set<ContainerKind>([
  'col',
  'row',
  'stack',
  'scroll',
  'grid',
  'card',
  'dialog',
]);

export function isContainerKind(kind: BNodeKind): kind is ContainerKind {
  return CONTAINER_KINDS.has(kind);
}

export function isContainerNode(node: BFormNode): boolean {
  return isContainerKind(node.kind) || (node.kind === 'custom' && Boolean(node.customIsContainer));
}

export type CustomPropType = 'str' | 'bool' | 'number' | 'expr' | 'msg' | 'theme';

export interface CustomPropDef {
  name: string;
  type: CustomPropType;
  default?: string;
  options?: string[];
  description?: string;
}

export interface CustomComponentDef {
  id: string;
  label: string;
  call: string;
  category: string;
  description?: string;
  isContainer: boolean;
  takesKey?: boolean;
  previewKind?: 'box' | 'button' | 'card' | 'badge' | 'input';
  props: CustomPropDef[];
  source?: 'manifest' | 'workspace';
}

export interface CustomComponentManifest {
  library?: string;
  components: Array<Omit<CustomComponentDef, 'source' | 'category'> & { category?: string }>;
}

export type BSizing =
  | { kind: 'fill' }
  | { kind: 'hug' }
  | { kind: 'fixed'; pt: number };

export type BAlign = 'Start' | 'Center' | 'End' | 'Baseline';
export type BJustify =
  | 'Start'
  | 'Center'
  | 'End'
  | 'SpaceBetween'
  | 'SpaceAround'
  | 'SpaceEvenly';

export type BTextAlign = 'Left' | 'Center' | 'Right';

export interface BInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export type BGridTrack =
  | { kind: 'fixed'; pt: number }
  | { kind: 'fr'; n: number }
  | { kind: 'auto' };

export interface BColor {
  hex: string; // #RRGGBB
  alpha: number; // 0..1
}

export interface BBox {
  w?: BSizing;
  h?: BSizing;
  x?: number;
  y?: number;
  gap?: number;
  align?: BAlign;
  justify?: BJustify;
  pad?: BInsets;
  minW?: number;
  maxW?: number;
  minH?: number;
  maxH?: number;
}

export interface BStyle {
  bg?: BColor;
  hoverBg?: BColor;
  pressedBg?: BColor;
  color?: BColor;
  border?: BColor;
  borderW?: number;
  radius?: number;
  opacity?: number;
  scale?: number;
  fontSize?: number;
  fontFace?: number; // 0 regular, 1 medium, 2 bold
  textAlign?: BTextAlign;
  clipChildren?: boolean;
  overlay?: boolean;
  blocksInput?: boolean;
  animate?: boolean;
  fadeEnter?: boolean;
  fadeExit?: boolean;
}

export type BStateType = 'bool' | 'u64' | 'i64' | 'f32' | 'str';

export interface BStateField {
  name: string;
  type: BStateType;
  defaultValue: string;
}

export interface BMessageDef {
  name: string;
  payload?: 'bool' | 'u64' | 'str';
}

export interface BShortcut {
  id: string;
  key: string; // e.g. 's', 'Escape', 'Enter'
  cmd?: boolean;
  shift?: boolean;
  alt?: boolean;
  msg: string;
}

export interface BTimer {
  id: string;
  name: string;
  delayMs: number;
  msg: string;
}

export interface BFormNode {
  id: string;
  kind: BNodeKind;
  key: string;
  freeform?: boolean;
  box: BBox;
  style: BStyle;
  text?: string;
  stateBinding?: string;
  onClickMsg?: string;
  onChangeMsg?: string;
  gridCols?: BGridTrack[];
  segmentLabels?: string[];
  segmentWidth?: number;
  progressValue?: number; // 0..100
  subformFn?: string; // e.g. draw_header
  customId?: string;
  customCall?: string;
  customLabel?: string;
  customIsContainer?: boolean;
  customTakesKey?: boolean;
  customPreviewKind?: 'box' | 'button' | 'card' | 'badge' | 'input';
  customProps?: Record<string, string>;
  customPropDefs?: CustomPropDef[];
  children: BFormNode[];
}

export interface BFormWindow {
  title: string;
  width: number;
  height: number;
  theme: 'dark' | 'light';
}

export interface BFormDocument {
  schemaVersion: 1;
  namespace: string;
  formName: string;
  window: BFormWindow;
  stateFields: BStateField[];
  messages: BMessageDef[];
  shortcuts?: BShortcut[];
  timers?: BTimer[];
  root: BFormNode;
}

export interface NodeCatalogEntry {
  kind: BNodeKind;
  label: string;
  bloodCall: string;
  category: 'Containers' | 'Controls' | 'UI Kit' | 'Templates';
  description: string;
}

export const NODE_CATALOG: NodeCatalogEntry[] = [
  { kind: 'col', label: 'Column (VBox)', bloodCall: 'v.col', category: 'Containers', description: 'Vertical stack container' },
  { kind: 'row', label: 'Row (HBox)', bloodCall: 'v.row', category: 'Containers', description: 'Horizontal row container' },
  { kind: 'stack', label: 'Stack (ZBox)', bloodCall: 'v.stack', category: 'Containers', description: 'Layered overlay container' },
  { kind: 'scroll', label: 'Scroll', bloodCall: 'v.scroll', category: 'Containers', description: 'Scrollable vertical container' },
  { kind: 'grid', label: 'Grid', bloodCall: 'v.grid', category: 'Containers', description: 'Multi-column track grid' },
  { kind: 'label', label: 'Label / Text', bloodCall: 'v.text', category: 'Controls', description: 'Text display node' },
  { kind: 'button', label: 'Button', bloodCall: 'v.button', category: 'Controls', description: 'Clickable push button' },
  { kind: 'toggle', label: 'Toggle', bloodCall: 'v.toggle_on', category: 'Controls', description: 'Boolean on/off toggle' },
  { kind: 'field', label: 'Text Field', bloodCall: 'v.field', category: 'Controls', description: 'Single-line text input' },
  { kind: 'rect', label: 'Rect / Surface', bloodCall: 'v.rect', category: 'Controls', description: 'Styled box or divider' },
  { kind: 'spacer', label: 'Spacer', bloodCall: 'v.spacer', category: 'Controls', description: 'Flexible or fixed spacing' },
  { kind: 'image', label: 'Image', bloodCall: 'v.image', category: 'Controls', description: 'Image slot placeholder' },
  { kind: 'canvas', label: 'Canvas', bloodCall: 'v.canvas', category: 'Controls', description: 'Vector drawing canvas' },
  { kind: 'editor', label: 'Code / Text Editor', bloodCall: 'v.editor', category: 'Controls', description: 'Multi-line document editor' },
  { kind: 'switch', label: 'Switch', bloodCall: 'ui.kit.switch', category: 'UI Kit', description: 'Animated kit switch' },
  { kind: 'segments', label: 'Segments', bloodCall: 'ui.kit.segments', category: 'UI Kit', description: 'Segmented tab/choice picker' },
  { kind: 'rolling_number', label: 'Rolling Number', bloodCall: 'ui.kit.rolling_number', category: 'UI Kit', description: 'Animated numeric readout' },
  { kind: 'card', label: 'Card / GroupBox', bloodCall: 'v.col (card)', category: 'Templates', description: 'Elevated container with title' },
  { kind: 'progress', label: 'Progress Bar', bloodCall: 'v.stack (bar)', category: 'Templates', description: 'Styled progress indicator' },
  { kind: 'dialog', label: 'Dialog Overlay', bloodCall: 'overlay: true', category: 'Templates', description: 'Modal overlay container' },
  { kind: 'subform', label: 'Sub-Form', bloodCall: 'draw_sub(...)', category: 'Templates', description: 'Embed another BloodForm view' },
];

let idCounter = 1;
export function nextNodeId(): string {
  idCounter += 1;
  return `n_${Date.now().toString(36)}_${idCounter.toString(36)}`;
}

export function createNode(kind: BNodeKind, key?: string): BFormNode {
  const defaultKey = key ?? `${kind}_${Math.floor(Math.random() * 900 + 100)}`;
  const base: BFormNode = {
    id: nextNodeId(),
    kind,
    key: defaultKey,
    box: {},
    style: {},
    children: [],
  };

  switch (kind) {
    case 'col':
      base.box = { w: { kind: 'fill' }, h: { kind: 'hug' }, gap: 8 };
      break;
    case 'row':
      base.box = { w: { kind: 'fill' }, h: { kind: 'hug' }, gap: 8, align: 'Center' };
      break;
    case 'stack':
      base.box = { w: { kind: 'fill' }, h: { kind: 'hug' } };
      break;
    case 'scroll':
      base.box = { w: { kind: 'fill' }, h: { kind: 'fill' }, gap: 6 };
      break;
    case 'grid':
      base.box = { w: { kind: 'fill' }, h: { kind: 'hug' }, gap: 8 };
      base.gridCols = [{ kind: 'fr', n: 1 }, { kind: 'fr', n: 1 }];
      break;
    case 'card':
      base.text = 'Section';
      base.box = {
        w: { kind: 'fill' },
        h: { kind: 'hug' },
        gap: 10,
        pad: { top: 14, right: 14, bottom: 14, left: 14 },
      };
      base.style = {
        bg: { hex: '#1d202b', alpha: 1 },
        border: { hex: '#2f3447', alpha: 1 },
        borderW: 1,
        radius: 10,
      };
      break;
    case 'dialog':
      base.text = 'Dialog';
      base.box = {
        w: { kind: 'fixed', pt: 320 },
        h: { kind: 'hug' },
        gap: 12,
        pad: { top: 18, right: 18, bottom: 18, left: 18 },
      };
      base.style = {
        bg: { hex: '#1a1d27', alpha: 1 },
        border: { hex: '#3b4254', alpha: 1 },
        borderW: 1,
        radius: 12,
        overlay: true,
        blocksInput: true,
      };
      break;
    case 'rect':
      base.box = { w: { kind: 'fill' }, h: { kind: 'fixed', pt: 40 } };
      base.style = { bg: { hex: '#262936', alpha: 1 }, radius: 8 };
      break;
    case 'spacer':
      base.box = { w: { kind: 'fixed', pt: 12 }, h: { kind: 'fixed', pt: 12 } };
      break;
    case 'label':
      base.text = 'Label';
      base.style = { fontSize: 14 };
      break;
    case 'button':
      base.text = 'Click me';
      base.style = {
        bg: { hex: '#b91c1c', alpha: 1 },
        hoverBg: { hex: '#dc2626', alpha: 1 },
        color: { hex: '#ffffff', alpha: 1 },
        radius: 6,
      };
      break;
    case 'toggle':
      base.text = 'Enable option';
      break;
    case 'field':
      base.text = 'Input';
      base.box = { w: { kind: 'fill' }, h: { kind: 'fixed', pt: 34 } };
      break;
    case 'switch':
      base.text = 'Dark mode';
      break;
    case 'segments':
      base.segmentLabels = ['General', 'Audio', 'Video'];
      base.segmentWidth = 260;
      break;
    case 'rolling_number':
      base.text = '0';
      break;
    case 'progress':
      base.progressValue = 65;
      base.box = { w: { kind: 'fill' }, h: { kind: 'fixed', pt: 10 } };
      base.style = {
        bg: { hex: '#262936', alpha: 1 },
        color: { hex: '#dc2626', alpha: 1 },
        radius: 5,
      };
      break;
    case 'image':
      base.text = 'logo.png';
      base.box = { w: { kind: 'fixed', pt: 120 }, h: { kind: 'fixed', pt: 80 } };
      base.style = { bg: { hex: '#222634', alpha: 1 }, radius: 6 };
      break;
    case 'canvas':
      base.text = 'paint_fn';
      base.box = { w: { kind: 'fill' }, h: { kind: 'fixed', pt: 120 } };
      base.style = { bg: { hex: '#161922', alpha: 1 }, border: { hex: '#2f3447', alpha: 1 }, borderW: 1, radius: 6 };
      break;
    case 'editor':
      base.text = 'Notes';
      base.box = { w: { kind: 'fill' }, h: { kind: 'fixed', pt: 120 } };
      base.style = { bg: { hex: '#12141a', alpha: 1 }, border: { hex: '#2f3447', alpha: 1 }, borderW: 1, radius: 6 };
      break;
    case 'subform':
      base.subformFn = 'draw_sub_panel';
      base.box = { w: { kind: 'fill' }, h: { kind: 'hug' } };
      break;
  }

  return base;
}

export function createCustomNode(def: CustomComponentDef, key?: string): BFormNode {
  const shortName = toSnakeCase(def.id.split('.').pop() || def.label || 'custom');
  const propsRecord: Record<string, string> = {};
  for (const p of def.props) {
    propsRecord[p.name] = p.default ?? (p.type === 'bool' ? 'false' : p.type === 'number' ? '0' : p.type === 'theme' ? '.Dark' : '');
  }
  return {
    id: nextNodeId(),
    kind: 'custom',
    key: key ?? `${shortName}_${Math.floor(Math.random() * 900 + 100)}`,
    box: def.isContainer
      ? { w: { kind: 'fill' }, h: { kind: 'hug' }, gap: 8, pad: { top: 12, right: 12, bottom: 12, left: 12 } }
      : { w: { kind: 'hug' }, h: { kind: 'hug' } },
    style: def.previewKind === 'card'
      ? { bg: { hex: '#1d202b', alpha: 1 }, border: { hex: '#2f3447', alpha: 1 }, borderW: 1, radius: 10 }
      : {},
    customId: def.id,
    customCall: def.call,
    customLabel: def.label,
    customIsContainer: def.isContainer,
    customTakesKey: def.takesKey ?? true,
    customPreviewKind: def.previewKind ?? (def.isContainer ? 'card' : 'box'),
    customProps: propsRecord,
    customPropDefs: def.props.map((p) => ({ ...p })),
    children: [],
  };
}

export function createDefaultForm(formName = 'main_menu', namespace = 'app'): BFormDocument {
  const root: BFormNode = {
    id: nextNodeId(),
    kind: 'col',
    key: 'root',
    box: {
      w: { kind: 'fill' },
      h: { kind: 'fill' },
      gap: 16,
      pad: { top: 24, right: 24, bottom: 24, left: 24 },
    },
    style: {
      bg: { hex: '#14161d', alpha: 1 },
    },
    children: [
      {
        id: nextNodeId(),
        kind: 'label',
        key: 'title',
        box: {},
        style: { fontSize: 22, fontFace: 2, color: { hex: '#f4f4f8', alpha: 1 } },
        text: 'BloodForm Menu',
        children: [],
      },
      {
        id: nextNodeId(),
        kind: 'card',
        key: 'card',
        text: 'Settings',
        box: {
          w: { kind: 'fill' },
          h: { kind: 'hug' },
          gap: 12,
          pad: { top: 16, right: 16, bottom: 16, left: 16 },
        },
        style: {
          bg: { hex: '#1d202b', alpha: 1 },
          border: { hex: '#2f3447', alpha: 1 },
          borderW: 1,
          radius: 10,
        },
        children: [
          {
            id: nextNodeId(),
            kind: 'switch',
            key: 'dark_toggle',
            box: {},
            style: {},
            text: 'Enable option',
            stateBinding: 'enabled',
            onClickMsg: 'ToggleEnabled',
            children: [],
          },
          {
            id: nextNodeId(),
            kind: 'row',
            key: 'actions',
            box: { w: { kind: 'fill' }, h: { kind: 'hug' }, gap: 10, align: 'Center' },
            style: {},
            children: [
              {
                id: nextNodeId(),
                kind: 'button',
                key: 'start_btn',
                box: {},
                style: {
                  bg: { hex: '#b91c1c', alpha: 1 },
                  hoverBg: { hex: '#dc2626', alpha: 1 },
                  color: { hex: '#ffffff', alpha: 1 },
                  radius: 6,
                },
                text: 'Start',
                onClickMsg: 'StartClicked',
                children: [],
              },
              {
                id: nextNodeId(),
                kind: 'button',
                key: 'quit_btn',
                box: {},
                style: {
                  bg: { hex: '#2a2e3d', alpha: 1 },
                  hoverBg: { hex: '#383d52', alpha: 1 },
                  color: { hex: '#e5e7eb', alpha: 1 },
                  radius: 6,
                },
                text: 'Quit',
                onClickMsg: 'QuitClicked',
                children: [],
              },
            ],
          },
        ],
      },
    ],
  };

  return {
    schemaVersion: 1,
    namespace,
    formName,
    window: {
      title: 'BloodForm Menu',
      width: 640,
      height: 420,
      theme: 'dark',
    },
    stateFields: [
      { name: 'enabled', type: 'bool', defaultValue: 'true' },
    ],
    messages: [
      { name: 'ToggleEnabled' },
      { name: 'StartClicked' },
      { name: 'QuitClicked' },
    ],
    shortcuts: [
      { id: nextNodeId(), key: 'Escape', msg: 'QuitClicked' },
    ],
    timers: [],
    root,
  };
}

export function findNodeById(root: BFormNode, id: string): BFormNode | null {
  if (root.id === id) return root;
  for (const child of root.children) {
    const found = findNodeById(child, id);
    if (found) return found;
  }
  return null;
}

export function findParentOf(root: BFormNode, id: string): BFormNode | null {
  for (const child of root.children) {
    if (child.id === id) return root;
    const found = findParentOf(child, id);
    if (found) return found;
  }
  return null;
}

export function findDuplicateSiblingKeys(node: BFormNode): Set<string> {
  const dupIds = new Set<string>();
  const walk = (parent: BFormNode) => {
    const byKey = new Map<string, string[]>();
    for (const child of parent.children) {
      const list = byKey.get(child.key) ?? [];
      list.push(child.id);
      byKey.set(child.key, list);
      walk(child);
    }
    for (const ids of byKey.values()) {
      if (ids.length > 1) {
        for (const id of ids) dupIds.add(id);
      }
    }
  };
  walk(node);
  return dupIds;
}

export function toSnakeCase(input: string): string {
  return input
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase() || 'form';
}

export function toUpperCamel(input: string): string {
  const parts = input
    .trim()
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean);
  if (parts.length === 0) return 'Form';
  return parts
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join('');
}

export function toKebabCase(input: string): string {
  return input
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase() || 'blood-app';
}
