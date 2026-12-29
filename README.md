# BloodForm - Visual UI Builder for Blood `pkg/ui`

BloodForm is a VS Code custom editor extension (Vue 3 + TypeScript) for designing native **Blood `pkg/ui` (0.0.26)** interfaces visually.

## Install in VS Code

```sh
code --install-extension bloodform-0.1.0.vsix
```

Or develop locally:

```sh
npm install
npm run build
npm test
```

Press **F5** in VS Code to launch the Extension Development Host, then open `examples/main_menu.bform.json` or run **BloodForm: New App (with package.blood)** from the Command Palette.

## Features

- **Workspace Form Scanner & Blood Importer:** The **BloodForm Forms** section in VS Code's Explorer lists all `*.bform.json` forms and detects premade Blood UI `*.blood` files. Click any detected `.blood` file (or right-click -> **BloodForm: Import from .blood**) to convert it into a visual form.
- **WinForms-Style Toolbox & Canvas Drag-and-Drop:** Drag controls from the searchable Toolbox directly onto the Viewport or View Tree, reorder/reparent on canvas, and resize controls & the window frame with handles.
- **Unsnap / Freeform Checkbox:** Toggle **Unsnap** on any container to freely drag children to any `(x, y)` position (emits `v.stack` + positioned `ui.Insets` wrappers in Blood).
- **Direct Editing:** Double-click any text/button/toggle/switch/field/card/dialog on the canvas to edit inline, or use the quick-edit bar and Inspector color palette.
- **Messages (`Msg`) & Go-to-Handler (`⚡`):** Wire `on_click` / `on_change` / shortcuts / timers, then click `⚡` (or `Ctrl+Double-click` on the canvas) to auto-insert and jump straight to the matching `match move msg` arm in `*.blood`.
- **Component Tray:** Manage window-level keyboard shortcuts (`v.key`) and delayed timers (`cmds.after`) below the canvas.
- **Templates & Composition:** `Card / GroupBox`, `Progress Bar`, `Dialog` overlay (`overlay: true`), `Image` / `Canvas` / `Editor` slots, and reusable `Sub-Form` composition.
- **Blood CLI Integration:** One-click **Check** (`blood check`), **Run** (`blood run`), **Gen Tests** (`*_tests.blood` using `ui.FakeShell`), and **BloodForm: New App** (`package.blood` scaffolding).
- **Custom Components & Third-Party Libraries (e.g. SerumUI):**
  - Automatically scans workspace `*.blood` files for UI functions whose first parameter is `mut v: ui.View<...>` (both leaf controls and `{ mut v => ... }` containers).
  - Loads any `*bloodform.components.json` manifest in the workspace (click **New Manifest** to create an empty one, or **Import JSON** to pick an existing manifest file) - see `examples/bloodform.components.json`.
