import { describe, expect, it } from 'vitest';
import {
  createCustomNode,
  createDefaultForm,
  createNode,
  findDuplicateSiblingKeys,
  toKebabCase,
  toSnakeCase,
  toUpperCamel,
} from './schema';
import {
  generateHandlerBlood,
  generatePackageBlood,
  generateTestsBlood,
  generateViewBlood,
} from './codegen';
import {
  mergeCustomComponents,
  parseBloodComponentsFromSource,
  parseComponentManifest,
} from './componentDiscovery';
import { ensureMessageHandlerArm } from './handlerPatch';

describe('schema helpers', () => {
  it('normalizes names to Blood conventions', () => {
    expect(toSnakeCase('MainMenu')).toBe('main_menu');
    expect(toSnakeCase('settings-panel')).toBe('settings_panel');
    expect(toUpperCamel('main_menu')).toBe('MainMenu');
    expect(toUpperCamel('save-clicked')).toBe('SaveClicked');
    expect(toKebabCase('MyBloodApp')).toBe('my-blood-app');
  });

  it('detects duplicate sibling keys', () => {
    const doc = createDefaultForm('test_form', 'app');
    const a = createNode('label', 'dup');
    const b = createNode('label', 'dup');
    const c = createNode('label', 'unique');
    doc.root.children.push(a, b, c);
    const dups = findDuplicateSiblingKeys(doc.root);
    expect(dups.has(a.id)).toBe(true);
    expect(dups.has(b.id)).toBe(true);
    expect(dups.has(c.id)).toBe(false);
  });
});

describe('Blood 0.0.26 codegen', () => {
  it('generates valid *_view.blood, *.blood, *_tests.blood, and package.blood', () => {
    const doc = createDefaultForm('main_menu', 'app');
    const viewCode = generateViewBlood(doc);
    const handlerCode = generateHandlerBlood(doc);
    const testCode = generateTestsBlood(doc);
    const pkgCode = generatePackageBlood('MyApp', 'app');

    expect(viewCode).toContain('namespace app');
    expect(viewCode).toContain('pub enum MainMenuMsg');
    expect(viewCode).toContain('fn draw_main_menu(s: State, mut v: ui.View<MainMenuMsg>)');
    expect(viewCode).toContain('v.col("root"');
    expect(viewCode).toContain('ui.kit.switch(mut v, "dark_toggle"');
    expect(viewCode).toContain('v.button_styled("start_btn"');
    expect(viewCode).toContain('v.key(ui.KeyIn.Escape, ui.Mods {}, MainMenuMsg.QuitClicked)');

    expect(handlerCode).toContain('fn on(mut s: State, move msg: MainMenuMsg, mut cmds: ui.Cmds<MainMenuMsg>)');
    expect(handlerCode).toContain('ui.app.run("BloodForm Menu", 640.0, 420.0, State {}, draw_main_menu, on)');

    expect(testCode).toContain('ui.Scene.open<MainMenuMsg>');
    expect(testCode).toContain('ui.FakeShell {}');
    expect(pkgCode).toContain('name: "my-app"');
    expect(pkgCode).toContain('blood_ui_live_relayout_cb');
  });

  it('generates grid, field, toggle, segments, progress, timers, and shortcuts', () => {
    const doc = createDefaultForm('settings', 'app');
    doc.stateFields.push(
      { name: 'username', type: 'str', defaultValue: '' },
      { name: 'tab', type: 'u64', defaultValue: '0' },
    );
    doc.shortcuts = [{ id: 's1', key: 's', cmd: true, msg: 'SaveAll' }];
    doc.timers = [{ id: 't1', name: 'auto_save', delayMs: 1500, msg: 'AutoSaveTick' }];

    const grid = createNode('grid', 'form_grid');
    grid.gridCols = [{ kind: 'fixed', pt: 120 }, { kind: 'fr', n: 1 }];

    const field = createNode('field', 'name_input');
    field.text = 'Username';
    field.stateBinding = 'username';
    field.onChangeMsg = 'UsernameChanged';

    const segs = createNode('segments', 'tabs');
    segs.segmentLabels = ['General', 'Audio'];
    segs.segmentWidth = 220;
    segs.stateBinding = 'tab';
    segs.onChangeMsg = 'TabPicked';

    const tog = createNode('toggle', 'mute');
    tog.text = 'Mute';
    tog.stateBinding = 'enabled';
    tog.onChangeMsg = 'MuteToggled';

    const prog = createNode('progress', 'load_bar');
    prog.progressValue = 75;

    grid.children.push(field, segs, tog, prog);
    doc.root.children.push(grid);

    const viewCode = generateViewBlood(doc);
    expect(viewCode).toContain('@derive(Clone, Eq) pub enum SettingsMsg');
    expect(viewCode).toContain('fn start_auto_save(mut cmds: ui.Cmds<SettingsMsg>)');
    expect(viewCode).toContain('cmds.after(std.time.millis(1500), SettingsMsg.AutoSaveTick)');
    expect(viewCode).toContain("v.key(ui.KeyIn.Char { ch: 's' }, ui.Mods { cmd: true }, SettingsMsg.SaveAll)");
    expect(viewCode).toContain('v.stack("load_bar"');
  });

  it('generates stack + positioned wrappers for freeform (unsnapped) containers', () => {
    const doc = createDefaultForm('free_canvas', 'app');
    doc.root.freeform = true;
    const btn = createNode('button', 'ok_btn');
    btn.box.x = 120;
    btn.box.y = 85;
    doc.root.children = [btn];

    const viewCode = generateViewBlood(doc);
    expect(viewCode).toContain('v.stack("root"');
    expect(viewCode).toContain('v.col("pos_ok_btn", ui.Box { w: .Hug, h: .Hug, pad: ui.Insets { left: 120.0, top: 85.0, right: 0.0, bottom: 0.0 } })');
  });
});

describe('handler arm patcher', () => {
  it('finds existing handler arm without modifying source', () => {
    const doc = createDefaultForm('main_menu', 'app');
    const src = generateHandlerBlood(doc);
    const res = ensureMessageHandlerArm(src, 'MainMenuMsg', 'StartClicked');
    expect(res.inserted).toBe(false);
    expect(res.content).toBe(src);
    expect(res.line).toBeGreaterThan(0);
  });

  it('inserts missing handler arm inside match move msg', () => {
    const doc = createDefaultForm('main_menu', 'app');
    const src = generateHandlerBlood(doc);
    const res = ensureMessageHandlerArm(src, 'MainMenuMsg', 'SaveClicked');
    expect(res.inserted).toBe(true);
    expect(res.content).toContain('MainMenuMsg.SaveClicked => {}');
    expect(res.content.split('\n')[res.line]).toContain('MainMenuMsg.SaveClicked');
  });
});

describe('custom component discovery & codegen', () => {
  it('auto-discovers leaf and container components from Blood source', () => {
    const bloodSrc = `
namespace serum

pub fn badge<Msg>(mut v: ui.View<Msg>, key: str, text: str, active: bool) {
    v.label(text)
}

pub fn panel<Msg>(mut v: ui.View<Msg>, key: str, title: str, body: (mut ui.View<Msg>) -> ()) {
    v.col(key, ui.Box {}) { mut v => body(mut v) }
}
`;
    const comps = parseBloodComponentsFromSource(bloodSrc);
    expect(comps).toHaveLength(2);
    expect(comps[0].call).toBe('serum.badge');
    expect(comps[0].isContainer).toBe(false);
    expect(comps[0].props.map((p) => `${p.name}:${p.type}`)).toEqual(['text:str', 'active:bool']);

    expect(comps[1].call).toBe('serum.panel');
    expect(comps[1].isContainer).toBe(true);
    expect(comps[1].props.map((p) => `${p.name}:${p.type}`)).toEqual(['title:str']);
  });

  it('parses manifest, merges overrides, and generates custom Blood calls', () => {
    const manifestJson = JSON.stringify({
      library: 'SerumUI',
      components: [
        {
          id: 'serum.button',
          label: 'Serum Button',
          call: 'serum.button',
          isContainer: false,
          previewKind: 'button',
          props: [
            { name: 'label', type: 'str', default: 'Save' },
            { name: 'variant', type: 'expr', default: '.Primary' },
            { name: 'msg', type: 'msg', default: 'SaveNow' },
          ],
        },
        {
          id: 'serum.card',
          label: 'Serum Card',
          call: 'serum.card',
          isContainer: true,
          previewKind: 'card',
          props: [{ name: 'title', type: 'str', default: 'Profile' }],
        },
      ],
    });

    const parsed = parseComponentManifest(manifestJson);
    const merged = mergeCustomComponents(parsed, []);
    expect(merged).toHaveLength(2);

    const doc = createDefaultForm('custom_test', 'app');
    const cardNode = createCustomNode(merged[1], 'profile_card');
    const btnNode = createCustomNode(merged[0], 'save_btn');
    cardNode.children.push(btnNode);
    doc.root.children = [cardNode];

    const viewCode = generateViewBlood(doc);
    expect(viewCode).toContain('SaveNow');
    expect(viewCode).toContain('serum.card(mut v, "profile_card", "Profile") { mut v =>');
    expect(viewCode).toContain('serum.button(mut v, "save_btn", "Save", .Primary, CustomTestMsg.SaveNow)');
  });
});
