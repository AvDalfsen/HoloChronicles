# Style guide

HoloChronicles uses [Tailwind CSS v4](https://tailwindcss.com/docs) with the shadcn/ui theme setup. All styling follows
one approach: every look is defined in `src/index.css`, as theme colours and named classes, so the app can be restyled
without touching page logic.

## Where things live

| What | Where |
| --- | --- |
| Theme colours and radius | `src/index.css`: `:root, [data-theme]` (light base), `.dark` (dark base) and one `[data-theme="…"]` block per further theme |
| Theme names and their order in the menu | `src/components/ui/themes.ts` |
| Theme menu in the top bar | `src/components/ui/themeMenu.tsx` |
| Fonts, bundled with their licences | `src/assets/fonts`, loaded at the top of `src/index.css` |
| Named building blocks (app shell, pages, cards, dialogs, tables, buttons, chips, talent tree…) | `src/index.css`: `@layer components` |
| Which button classes each `<Button>` variant and size uses | `src/components/ui/button.tsx` |
| Dice and symbol icons in text | `src/components/ui/diceIcons.tsx` (game colours, fixed on purpose) |
| Dice with their sides, and the roll panel | `src/components/dice`, with the die colours in `src/index.css` (`die-…`); the 3D dice in `src/components/dice/dice3d` use the same colours and symbols, and their sounds are in `src/assets/sounds/dice` |

`src/index.css` is the only stylesheet.

## Colours

Pages don't name raw colours such as `bg-white` or `text-gray-500`. They use theme colours:
`bg-background`, `bg-card`, `bg-muted`, `text-foreground`, `text-muted-foreground`, `text-primary`, `bg-primary`,
`border-border`, `bg-info`, `text-success`, `text-destructive-text`, `bg-overlay`, and so on.

### Themes

| Dark | Light |
| --- | --- |
| Holo Blue (`holo`, the default and the dark base) | Hoth Ice (`hoth`, the light base) |
| Datapad Amber (`datapad`) | Tatooine Sand (`tatooine`) |
| Endor Green (`endor`) | Naboo Meadow (`naboo`) |
| Sith Red (`sith`) | |

Each theme colour is a CSS variable. The theme menu puts `data-theme` on `<html>`, plus the `dark` class for a dark
theme, and saves the choice in `localStorage`. A theme starts from the light or dark base and changes only what differs.
The menu puts the same attributes on each entry, so an entry always shows its theme's real colours.

To add a theme:

1. Add its key, name and `dark` flag to `themes.ts`.
2. Add a `[data-theme="key"]` block to `index.css`, after the bases.
3. Check that normal text keeps a contrast of at least 4.5:1, also on tinted backgrounds such as `change-gain`.

To add a colour:

1. Add `--my-colour` to both bases, and to any theme where it should differ.
2. Add `--color-my-colour: var(--my-colour);` to `@theme inline`.
3. Use it as `bg-my-colour`, `text-my-colour`, `border-my-colour/40`, etc.

### What each colour means

| Colour | Means |
| --- | --- |
| `primary` | Can be clicked, is selected, or is yours. Not for decoration. |
| `todo` | Still to do: unspent XP, free ranks to pick. Never the same hue as `primary`. |
| `success`, `destructive` | Gain and loss, or an error. They shift hue in themes where `primary` is green or red. |
| `force` | The Force |
| `cyber` | Cybernetics |
| `talent-passive`, `talent-active` | Talent headers |

Dice and symbol colours are fixed by the game.

## Type

`font-display` (Barlow Condensed) is for page names, section titles, talent names and big numbers. Everything else uses
Inter, the default. Nothing is smaller than `text-xs` (12 px).

## Screen sizes

The builder pages are made for windows from 1,024 px wide up; there is no mobile layout yet. Pages adapt to the room they
have, not to the window, with container queries on `main-content` (`main`), `split-list` (`list`) and `split-detail`
(`detail`).

## Named building blocks

Repeated pieces have a class name in `@layer components`, so restyling one of them changes it everywhere:

- App shell: `app-shell`, `app-body`, `main-content`, `topbar`, `topbar-brand`, `topbar-nav`, `nav-link`, `btn-bar`, `theme-menu`, `theme-option`, `theme-swatch`, `sidebar`,
  `sidebar-link`, `sidebar-link-current`, `sidebar-link-disabled`, `sidebar-summary`
- Pages: `landing` (centred start pages), `page`, `page-split` (list left, details right) with `split-list` and `split-detail`, `tree-page` with `tree-switch`, `tree-list` and `tree-area` (the Talents page, whose list folds away on narrow windows), `page-title`, `subheading`, `card-title`, `section-title`
- Containers: `card`, `panel`, `panel-bar`, `callout`, `code-block`
- Dialogs: `modal-backdrop`, `dialog`, `dialog-title`, `dialog-actions` (and `modal` for the large filter pop-out)
- Tables and lists: `data-table`, `table-header`, `table-group-row`, `table-cell`, `table-cell-small`, `table-row`,
  `table-row-selected`, `list-row`. Where a click on a row selects it, the up and down arrow keys should too: give each
  row its key as `data-key` and call `useArrowKeys` (`src/lib/useArrowKeys.ts`)
- Text and forms: `hint`, `todo` (what is left to pick), `error-text`, `link`, `input`, `switch` (on a checkbox with `role="switch"`, for a setting that works at once)
- Info buttons (optional background, shown on hover): `info-toggle`, `info-popover` (`info-popover-end` opens it
  leftwards); use `InfoToggle` or `Section`'s `help` in `components/character/detailCard.tsx`, or `HoverTip` for any other
  button with hover text
- Buttons: always the `<Button>` component, e.g. `<Button variant="outline" size="sm">`. Its variants (`default`,
  `outline`, `secondary`, `destructive`, `ghost`, `link`, `onPrimary`, `step` for the round −/+ that buy ranks) and sizes (`default`, `sm`, `lg`, `icon`,
  `inline`) map to `btn-primary`, `btn-outline`, … and `btn-md`, `btn-sm`, … in `index.css`. Bare icon buttons in table
  rows use `icon-button`.
- Filter chips: `chip` (with `chip-tag` for a marked chip, such as a Force talent) plus `chip-off`, `chip-include`, `chip-include-secondary`, `chip-exclude`, `chip-remove-overlay`
- Pictures: `picture-box` (the bordered box for species art and portraits, use `PictureBox`; its size comes from `--picture-width`, never from the picture), `picture-full` (a picture at its own size, after a click)
- Species card: `species-head`, `species-intro`, `species-chars` (always six across), `stat-tile`, `stat-label`, `choice-card`, `choice-card-selected`, `change-gain`, `change-loss`
- Character Details page: `details-columns` (two columns when the main area is at least 48rem wide) with `details-biography`
- Range slider: `range-track`, `range-fill`
- Talent tree: `talent-sheet`, `talent-grid`, `talent-box` (with `active`, `unavailable`, `unaffordable`, `purchased`), `talent-toggle`, `talent-head` (slanted header band: `talent-passive` or `talent-active` colour token), `talent-check`, `talent-activation`, `talent-force` (star badge for Force talents, `force` colour token), `talent-cost-tab`, …
- Skills page: `skills-page` (grows with the window by enlarging `--spacing` and the text sizes together, so it fills large screens), `skill-columns` (two equal columns when the main area is at least 80rem wide) with `skill-notes`, `skill-row` (with `skill-row-highlight` for the skills of the hovered characteristic), `char-strip` with `char-tile`, `char-medallion` and `char-banner` for the characteristics strip (`char-tile-sm` for the smaller read-only version on the species card) (with `char-medallion-cyber` and `char-cyber-badge` when cybernetics raise it), `rank-pip` (with `rank-pip-free`, `rank-pip-bought`, and `rank-pip-cyber` for an extra box only when cybernetics add a rank); long
  hover text such as a skill's description uses `info-popover-wide`; the box opens upwards (`info-popover-above`)
  or leftwards when it would not fit
- Dice: `dice-bubble` (custom roll, bottom right), `roll-panel` with `roll-actions` (the buttons, always in view), `roll-result`, `roll-outcome` and `roll-symbol`, `roll-history` with `roll-history-toggle`, `die` with
  `die-<type>` for its colour (as large as its font size), `die-rolled` and `die-rare` (Triumph and Despair) for the
  animation, which is skipped when the system asks for reduced motion, `dice-pool-button` for a pool that can be rolled,
  and `dice-tray` for the 3D dice, which are drawn on `dice-canvas` over the whole window
- Talent tree preview (read-only, in the specialization card): `talent-preview`, `talent-preview-owned`,
  `talent-preview-name`, `talent-preview-cost`, `talent-link-across`, `talent-link-down`

One-off layout (spacing, flex, grid, widths) stays as Tailwind utilities in the components, following Tailwind's own
guidance to keep layout in the markup and only name the pieces that repeat
([Tailwind: reusing styles](https://tailwindcss.com/docs/reusing-styles)). Utilities on an element win over a building
block's defaults, so a page can still adjust one instance.
