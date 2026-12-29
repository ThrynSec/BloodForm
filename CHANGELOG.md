# Changelog

## 0.2.0 - Premade Form Scanner & Blood Importer

- Added **BloodForm Forms** sidebar in VS Code Explorer that automatically lists all `*.bform.json` forms and detects premade Blood UI `*.blood` files in the workspace.
- Added **BloodForm: Import from .blood** (right-click any `.blood` file or click a detected file in the sidebar) to parse existing `draw(..., mut v: ui.View<...>)` functions, `State`, `Msg`, styles, and shortcuts into a `*.bform.json` and open it in the visual designer.

## 0.1.0 - Initial Release

- Visual custom editor for `*.bform.json` targeting official Blood `pkg/ui` (0.0.26).
- WinForms-style draggable Toolbox, View Tree, Viewport with directional drop indicators, resize handles, and Unsnap (Freeform) mode.
- Inline text editing on double-click, quick-edit bar, and color picker with hex input + preset palette.
- Automatic `*_view.blood` code generation, one-time `*.blood` handler scaffolding, Messages tab with Go-to-Handler (`Ctrl+Double-click` or `⚡`), and Component Tray (`v.key` shortcuts & `cmds.after` timers).
- One-click `blood check`, `blood run`, headless `*_tests.blood` generator, and `BloodForm: New App` command.
- Custom component support via workspace `*.blood` auto-discovery plus **New Manifest** / **Import JSON** (`*bloodform.components.json`).
