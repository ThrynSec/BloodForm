import { describe, expect, it } from 'vitest';
import { createDefaultForm } from './schema';
import { generateHandlerBlood, generateViewBlood } from './codegen';
import { hasBloodUiDrawFunction, importBloodToForm } from './bloodImporter';

describe('Blood UI importer', () => {
  it('detects Blood files containing a ui.View draw function', () => {
    expect(hasBloodUiDrawFunction('fn draw(s: State, mut v: ui.View<Msg>) {}')).toBe(true);
    expect(hasBloodUiDrawFunction('pub fn main() -> u8 { 0 }')).toBe(false);
  });

  it('imports a handwritten Blood pkg/ui app into a BFormDocument', () => {
    const src = `
namespace counter

@derive(Copy, Eq) pub enum Msg { Add, Reset }
@derive(Copy) pub struct State { count: u64 = 0, dark: bool = true }

fn draw(s: State, mut v: ui.View<Msg>) {
    let root_st = v.style(ui.Style { bg: .Some(ui.Color.from_rgb(0x14161D, 1.0)), radius: 8.0 })
    v.col("root", ui.Box { h: .Fill, gap: 12.0, pad: ui.Insets.all(24.0), style: root_st }) { mut v =>
        v.text("count", "Clicked", ui.StyleId.none())
        v.row("buttons", ui.Box { gap: 8.0, align: .Center }) { mut v =>
            v.button("add", "Add one", .Add)
            v.button("reset", "Reset", .Reset)
        }
        ui.kit.switch(mut v, "dark", "Dark mode", s.dark, .Reset, .Dark)
    }
    v.key(ui.KeyIn.Escape, ui.Mods {}, .Reset)
}

pub fn main() -> u8 {
    provide { ui.WindowHost } { ui.app.run("Counter", 400.0, 240.0, State {}, draw, on) }
}
`;

    const doc = importBloodToForm(src, 'counter');
    expect(doc.namespace).toBe('counter');
    expect(doc.formName).toBe('counter');
    expect(doc.window).toEqual({ title: 'Counter', width: 400, height: 240, theme: 'dark' });
    expect(doc.stateFields).toEqual([
      { name: 'count', type: 'u64', defaultValue: '0' },
      { name: 'dark', type: 'bool', defaultValue: 'true' },
    ]);
    expect(doc.messages.map((m) => m.name)).toEqual(['Add', 'Reset']);
    expect(doc.root.kind).toBe('col');
    expect(doc.root.key).toBe('root');
    expect(doc.root.style.bg?.hex).toBe('#14161D');
    expect(doc.root.box.gap).toBe(12);
    expect(doc.root.children).toHaveLength(3);
    expect(doc.root.children[1].kind).toBe('row');
    expect(doc.root.children[1].children).toHaveLength(2);
    expect(doc.root.children[1].children[0].onClickMsg).toBe('Add');
    expect(doc.root.children[2].kind).toBe('switch');
    expect(doc.root.children[2].stateBinding).toBe('dark');
    expect(doc.shortcuts?.[0]).toMatchObject({ key: 'Escape', msg: 'Reset' });
  });

  it('round-trips BloodForm-generated freeform code back into a freeform BFormDocument', () => {
    const orig = createDefaultForm('free_menu', 'app');
    orig.root.freeform = true;
    orig.root.children[0].box.x = 50;
    orig.root.children[0].box.y = 40;
    const combined = generateViewBlood(orig) + '\n' + generateHandlerBlood(orig);

    const imported = importBloodToForm(combined, 'free_menu');
    expect(imported.root.freeform).toBe(true);
    expect(imported.root.children[0].box.x).toBe(50);
    expect(imported.root.children[0].box.y).toBe(40);
  });
});
