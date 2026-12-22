# Style guide

HoloChronicles uses [Tailwind CSS v4](https://tailwindcss.com/docs) with the shadcn/ui theme setup. All styling follows
one approach: every look is defined in `src/index.css`, as theme colours and named classes, so the app can be restyled
without touching page logic.

## Where things live

| What | Where |
| --- | --- |
| Colours, radius, light and dark values | `src/index.css`: `:root` (light) and `.dark` (dark) |
| Named building blocks (app shell, pages, cards, dialogs, tables, buttons, chips, talent tree…) | `src/index.css`: `@layer components` |
| Which button classes each `<Button>` variant and size uses | `src/components/ui/button.tsx` |
| Dice and symbol icons | `src/components/ui/diceIcons.tsx` (game colours, fixed on purpose) |

`src/index.css` is the only stylesheet.

## Colours

Pages don't name raw colours such as `bg-white` or `text-gray-500`. They use theme colours:
`bg-background`, `bg-card`, `bg-muted`, `text-foreground`, `text-muted-foreground`, `text-primary`, `bg-primary`,
`border-border`, `bg-info`, `text-success`, `text-destructive-text`, `bg-overlay`, and so on.

Each theme colour is a CSS variable with a light value in `:root` and a dark value in `.dark`. The dark-mode button in
the top bar puts the `dark` class on `<html>`, so changing a variable changes every place that uses it, in both modes.

To add a colour:

1. Add `--my-colour` to both `:root` and `.dark`.
2. Add `--color-my-colour: var(--my-colour);` to `@theme inline`.
3. Use it as `bg-my-colour`, `text-my-colour`, `border-my-colour/40`, etc.

## Named building blocks

Repeated pieces have a class name in `@layer components`, so restyling one of them changes it everywhere:

- App shell: `app-shell`, `app-body`, `main-content`, `topbar`, `topbar-brand`, `topbar-nav`, `nav-link`, `sidebar`,
  `sidebar-link`, `sidebar-link-disabled`, `sidebar-summary`
- Pages: `landing` (centred start pages), `page`, `page-split` (list left, details right), `page-title`, `subheading`, `card-title`, `section-title`
- Containers: `card`, `panel`, `panel-bar`, `callout`, `code-block`
- Dialogs: `modal-backdrop`, `dialog`, `dialog-title`, `dialog-actions` (and `modal` for the large filter pop-out)
- Tables and lists: `data-table`, `table-header`, `table-group-row`, `table-cell`, `table-cell-small`, `table-row`,
  `table-row-selected`, `list-row`
- Text and forms: `hint`, `error-text`, `link`, `input`
- Info buttons (optional background, shown on hover): `info-toggle`, `info-popover` (`info-popover-end` opens it
  leftwards); use `InfoToggle` or `Section`'s `help` in `components/character/detailCard.tsx`, or `HoverTip` for any other
  button with hover text
- Buttons: always the `<Button>` component, e.g. `<Button variant="outline" size="sm">`. Its variants (`default`,
  `outline`, `secondary`, `destructive`, `ghost`, `link`, `onPrimary`, `step` for the round −/+ that buy ranks) and sizes (`default`, `sm`, `lg`, `icon`,
  `inline`) map to `btn-primary`, `btn-outline`, … and `btn-md`, `btn-sm`, … in `index.css`. Bare icon buttons in table
  rows use `icon-button`.
- Filter chips: `chip` (with `chip-tag` for a marked chip, such as a Force talent) plus `chip-off`, `chip-include`, `chip-include-secondary`, `chip-exclude`, `chip-remove-overlay`
- Species card: `stat-tile`, `stat-label`, `choice-card`, `choice-card-selected`, `change-gain`, `change-loss`
- Range slider: `range-track`, `range-fill`
- Talent tree: `talent-sheet`, `talent-grid`, `talent-box` (with `active`, `unavailable`, `unaffordable`, `purchased`), `talent-toggle`, `talent-head` (slanted header band: `talent-passive` or `talent-active` colour token), `talent-check`, `talent-activation`, `talent-force` (star badge for Force talents, `force` colour token), `talent-cost-tab`, …
- Skills page: `skill-columns` (as wide as the widest skill table, two equal columns from the `3xl` breakpoint up) with `skill-notes`, `skill-row` (with `skill-row-highlight` for the skills of the hovered characteristic), `char-strip` with `char-tile`, `char-medallion` and `char-banner` for the characteristics strip (`char-tile-sm` for the smaller read-only version on the species card) (with `char-medallion-cyber` and `char-cyber-badge` when cybernetics raise it), `rank-pip` (with `rank-pip-free`, `rank-pip-bought`, and `rank-pip-cyber` for an extra box only when cybernetics add a rank); long
  hover text such as a skill's description uses `info-popover-wide`; the box opens upwards (`info-popover-above`)
  or leftwards when it would not fit
- Talent tree preview (read-only, in the specialization card): `talent-preview`, `talent-preview-owned`,
  `talent-preview-name`, `talent-preview-cost`, `talent-link-across`, `talent-link-down`

One-off layout (spacing, flex, grid, widths) stays as Tailwind utilities in the components, following Tailwind's own
guidance to keep layout in the markup and only name the pieces that repeat
([Tailwind: reusing styles](https://tailwindcss.com/docs/reusing-styles)). Utilities on an element win over a building
block's defaults, so a page can still adjust one instance.
