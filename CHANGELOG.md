# Changelog

## 0.1.0 - Initial Release

- Visual custom editor for `*.bform.json` targeting official Blood `pkg/ui` (0.0.26).
- WinForms-style draggable Toolbox, View Tree, Viewport with directional drop indicators, resize handles, and Unsnap (Freeform) mode.
- Inline text editing on double-click, quick-edit bar, and color picker with hex input + preset palette.
- Automatic `*_view.blood` code generation, one-time `*.blood` handler scaffolding, Messages tab with Go-to-Handler (`Ctrl+Double-click` or `⚡`), and Component Tray (`v.key` shortcuts & `cmds.after` timers).
- One-click `blood check`, `blood run`, headless `*_tests.blood` generator, and `BloodForm: New App` command.
- Custom component support via workspace `*.blood` auto-discovery plus **New Manifest** / **Import JSON** (`*bloodform.components.json`).
