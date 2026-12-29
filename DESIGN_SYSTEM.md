# PlavSky Design System

## Tactile Academic Editorial & Coding Studio

**Status:** Active design constitution; Graphite Studio Dark is the canonical authenticated workspace theme
**Audience:** Product design and frontend implementation  
**Product:** Interactive coding and computer science learning web app

PlavSky should feel like a focused coding studio: quiet graphite surfaces, precise rules, readable code and technical notation, and clear learning progression. The interface should feel ordered, legible, and useful to learners as they study programming and computer science.

Every visual choice must support one of three things: understanding programming and computer science concepts, seeing learning progress clearly, or completing a coding task with confidence. Decoration must never compete with the lesson.

---

## 1. Anti-AI Cliché Blacklist (Strictly Forbidden)

These are hard constraints for all new and refactored UI. A component or page that breaks them does not conform to this system.

### Color and effects

- **No generic purple, indigo, or cyan SaaS gradients.** Do not use gradients as a default way to make a panel look modern. Brand color is applied as deliberate ink, rule, label, or diagram emphasis.
- **No glowing neon shadows**, blurred colored halos, glassmorphism, or luminous borders.
- Do not use large decorative gradient orbs, blobs, or abstract floating shapes as substitutes for meaningful educational illustration.
- Avoid sterile all-white surfaces and the default cool `#F8FAFC` dashboard canvas.

### Layout and component clichés

- **No “three icon-above-title cards” feature grids.** Explain a concept with editorial hierarchy, a numbered sequence, a worked example, or a comparison when that better fits the content.
- **No repetitive SaaS KPI boxes** with a large number, tiny label, and floating pill badge repeated across every dashboard.
- Do not force every section into the same equal-width card grid. Use grids only when the items are truly peers and comparison benefits from alignment.
- Do not wrap every piece of content in a card. Use open sections, ruled rows, tables, annotations, and whitespace where they communicate structure better.
- Avoid decorative floating badges, icon tiles, circular progress rings, and avatars when they do not carry useful information.

### Shape and copy

- **No bubbly cards with `border-radius: 20px` or greater.** Standard surfaces use crisp architectural corners between `4px` and `8px`; larger radii require a documented, content-specific reason.
- Do not use pill shapes for ordinary navigation, buttons, labels, or status. Reserve fully rounded shapes for genuinely circular controls or compact indicators whose meaning requires it.
- No generic placeholder copy, empty corporate claims, or SaaS buzzwords such as “supercharge”, “unlock your potential”, or “seamless experience”. Write concrete, age-appropriate Vietnamese or English copy that tells the learner what to do or understand.
- Avoid emoji as a substitute for a coherent icon or mathematical notation system.

---

## 2. Color & Surface Tokens

### Design intent

Use **Graphite Studio Dark** as the canonical authenticated workspace palette. The canvas, panels, and raised cards use distinct graphite levels; semantic accents identify progress, focus, attention, and errors. Public marketing pages may retain a separate palette only when explicitly scoped and documented.

### Core palette

| Token | Value | Use |
|---|---|---|
| `--studio-canvas` | `#181A1D` | Main authenticated workspace canvas |
| `--studio-panel` | `#202327` | Sidebar, panels, lesson reading surface |
| `--studio-raised` | `#272B30` | Raised cards, inputs, selected work surfaces |
| `--studio-hover` | `#2F343A` | Hover surface |
| `--studio-border` | `#32373E` | Default border and divider |
| `--studio-highlight` | `#3A4048` | Strong border and keycap edge |
| `--studio-text` | `#F3F4F6` | Primary text and mathematical content |
| `--studio-text-secondary` | `#9CA3AF` | Supporting text and descriptions |
| `--studio-text-muted` | `#8B929B` | Quiet metadata with readable contrast on graphite surfaces |
| `--studio-cyan` | `#22D3EE` | Active lesson, focus, selected controls, primary action |
| `--studio-teal` | `#14B8A6` | Mathematical emphasis and progress accents |
| `--studio-emerald` | `#10B981` | Verified completion and correct answers |
| `--studio-amber` | `#F59E0B` | XP, hints, and attention states |
| `--studio-coral` | `#EF4444` | Errors and destructive actions |

The authenticated stylesheet also exposes `--font-ui`, `--font-editorial`, and `--font-mono`, the `--space-*` scale, `--radius-control` / `--radius-surface`, and `--motion-fast` / `--motion-standard`. Legacy `--color-*` aliases in `studio-dark.css` map older component styles to the graphite palette while those consumers are migrated.

### Semantic color rules

- Use the studio accents as semantic colors, not as decoration. A color must retain the same meaning throughout the product.
- Use coral for an incorrect answer or actionable error; do not use it for ordinary emphasis.
- Use emerald for verified correctness or completion; do not imply that a neutral state is successful.
- Use amber for XP, hints, caution, or attention. Do not use it for destructive actions.
- Use cyan for interactive focus, links, active lessons, selected states, and mathematical construction marks; use teal for secondary mathematical emphasis.
- Pair every semantic color with text, an icon, a shape, or another non-color cue. Color alone must never communicate correctness or status.
- Maintain WCAG AA contrast for normal text and visible controls. Recheck every foreground/background pairing when tokens are changed.

### Surface and border rules

- Main authenticated canvas: `--studio-canvas`.
- Primary reading/work surface: `--studio-panel`; raised controls and cards use `--studio-raised`.
- Separate surfaces through graphite tone and a `1px solid var(--studio-border)` boundary.
- Prefer solid borders and tonal separation over shadows. Never use a colored glow.
- Standard corner radius: `5px–6px`. Allowed range for ordinary components: `4px–8px`.
- Use `1px` solid borders by default. Use `1.5px` for a selected or high-priority mathematical boundary where the stronger line is meaningful.

### CSS variable naming convention

All shared design tokens must use lowercase, kebab-case names with a category prefix:

- Colors: `--color-*`
- Typography: `--font-*`, `--text-*`, `--leading-*`, `--tracking-*`
- Spacing: `--space-*`
- Borders and radii: `--border-*`, `--radius-*`
- Shadows: `--shadow-*`
- Layer order: `--z-*`
- Motion: `--motion-*`

Component-specific variables may be scoped under a component, but must retain the category prefix (for example `--button-color-bg`). Do not introduce new generic names such as `--blue`, `--surface`, or `--shadow2` in the refactored token layer. Map legacy variables to the new tokens during migration, then remove the aliases when all consumers have moved.

---

## 3. Typography & Hierarchy

Typography should combine editorial character with classroom clarity. Headings may carry personality; lesson instructions, questions, and explanations must remain exceptionally easy to read.

### Font roles

- **Interface and body:** use `Manrope`, with a sans-serif fallback and full Vietnamese diacritic support.
- **Mathematics, identifiers, keycaps, and measured values:** use `DM Mono` with `font-variant-numeric: tabular-nums`.
- **Brand wordmark:** `Sora` may remain reserved for the PlavSky wordmark. Do not use it as a fourth competing text voice across ordinary UI.

### Hierarchy rules

- Page title: one clear editorial headline per page. Use a controlled size and line length; avoid oversized marketing-style headings inside authenticated workspaces.
- Section heading: identify the subject or task directly. Keep section headings visually subordinate to the page title.
- Body copy: prioritize comfortable reading width, generous line height, and plain language. Lesson explanations should generally use `1.55–1.75` line height.
- Labels and metadata: remain readable and useful. Do not shrink important instructions into tiny uppercase captions.
- Use uppercase and letter spacing only for short editorial labels, section markers, or table headings—not full sentences.
- Do not use font weight alone to establish every level. Combine size, spacing, alignment, and rules to create hierarchy.

### Numeric and mathematical typography

- Enable tabular figures (`font-variant-numeric: tabular-nums`) for XP, scores, percentages, durations, counts, dates, progress metrics, and keycap labels.
- Use the monospace numeric style for Student IDs and other fixed-format identifiers.
- Student IDs must follow `PPSEYYNNNN`: `PPSE` prefix, two-digit school-year segment, and four-digit student-number segment. Render the entire identifier consistently; never insert spaces or use proportional numerals.
- Mathematical expressions must be visually distinct from prose and must preserve conventional notation. Use a proper math renderer/font where needed; do not imitate equations with arbitrary letter spacing.
- Align columns of numbers by their decimal or unit position when the data benefits from comparison.

---

## 4. Layout & Structural Rhythm

The interface should feel composed like an editorial page or a carefully ruled exercise book. Use a consistent underlying grid, then vary the composition according to the learning task.

### Page composition

- Establish a stable page margin and readable content measure. Do not stretch lesson text across the full desktop viewport.
- Use a 50/50 split-screen studio for a focused lesson: theory and worked guidance on the left, interactive practice on the right. Collapse to a single-column reading order on narrow screens.
- Use a connected node progression for lessons: emerald completed nodes, a cyan active node with a clear Start/Continue action, and muted slate upcoming nodes. Keep the sequence understandable without color alone.
- On desktop, `.lesson-workspace` uses equal `minmax(0, 1fr)` columns for the 50/50 theory and practice split. At `900px` and below it becomes a single-column reading flow; at `620px` pane padding and option spacing tighten for mobile.
- Use compact dark stat strips and crisp progress bars for XP and completion. Give the next useful action visual priority.
- Use ruled ledger rows for histories, assignment lists, account records, and progress logs. Give rows clear labels, aligned tabular values, and predictable separators.
- Use hairline dividers to group related material without enclosing every group in a card.
- Use generous whitespace to separate conceptual sections. Spacing should reveal hierarchy, not merely fill a grid.
- Reserve dense data grids for content that truly benefits from row/column comparison, such as teacher analytics or question banks.
- On small screens, convert asymmetric splits into a deliberate reading order. Preserve task context and primary actions; do not simply shrink desktop columns.
- **Container padding is mandatory:** bordered panels, cards, modal bodies, and empty-state surfaces must provide `20px–24px` of inner padding at desktop widths. Use at least `16px` on narrow screens when space is constrained. Headings and first/last content rows must never touch a container edge.
- **Row spacing is mandatory:** sibling rows in lists, histories, filters, and action toolbars require a minimum `12px` gap or an equivalent `12px` vertical separation. Use `12px` as the default row gap; compact controls may use `8px` only within a single control group.
- **Full-page chat constraint:** the PlavSky AI workspace occupies the viewport below the `64px` authenticated top bar (`height: calc(100vh - 64px)`). Keep its header compact, message history independently scrollable, and composer visible at the bottom. The chat panel must use a min-height-safe flex column so long conversations never push the input below the viewport.
- **Modal dismissal:** clicking the backdrop outside a modal dialog closes it. The dialog surface must stop click propagation so interaction inside the dialog never dismisses it. Backdrop and dialog behavior must remain keyboard-accessible.
- **Progress presentation:** never render long, repetitive stacks of full-width progress bars for every available track. Summarize learner metrics, give active tracks visual priority, and show untouched tracks as a compact, scannable grid. Use progress bars only where they help explain meaningful in-progress work.

### Spacing scale

Use a consistent `4px` base unit. The shared scale is:

| Token | Value | Typical use |
|---|---:|---|
| `--space-1` | `4px` | Tight icon/label gap |
| `--space-2` | `8px` | Compact control gap |
| `--space-3` | `12px` | Related inline content |
| `--space-4` | `16px` | Standard component padding/gap |
| `--space-5` | `20px` | Comfortable grouping |
| `--space-6` | `24px` | Section-internal spacing |
| `--space-8` | `32px` | Major content separation |
| `--space-10` | `40px` | Page/section rhythm |
| `--space-12` | `48px` | Large editorial separation |
| `--space-16` | `64px` | Major page sections |

Use the nearest scale value for most layout decisions. A one-off value is acceptable when the composition clearly requires it; repeated one-off values should become a token.

### Mathematical workspaces and graph texture

- Use a subtle dot grid or drafting grid only in spaces where learners construct, calculate, plot, or annotate mathematics.
- Build grid backgrounds with low-contrast CSS `radial-gradient` or `linear-gradient` patterns. Keep the lines subordinate to the writing surface and verify text contrast over them.
- Grid spacing should reflect the activity: a fine square grid for coordinate work, a restrained dot grid for notes, and ruled lines for written reasoning.
- Do not apply graph-paper texture to every page or every card. It is a functional surface for mathematical work, not a global decoration.
- Keep the grid behind content and avoid moving, animated, or glowing patterns.

---

## 5. Tactile Micro-Interactions

Interactions should feel like deliberate physical controls: a button has a clear edge, a focus state resembles a precise drafting mark, and state changes are easy to understand.

### Buttons and controls

- Use a crisp `1px` border and a clear pressed state. On activation, a button may move down by `1px–2px` while its border or inset edge changes to suggest physical contact.
- Avoid blurry drop shadows as the main feedback mechanism. A subtle neutral shadow may support separation, but the pressed offset and border must carry the interaction.
- Use a short, restrained transition. Do not animate layout, bounce, pulse, or overshoot for ordinary controls.
- Disabled controls must be visibly disabled and must not resemble active controls.
- Provide hover feedback for pointer devices and equivalent focus/active feedback for keyboard and touch users.

### Focus and state

- Keyboard focus must be obvious: use a `2px` cyan outline with a precise offset. Never remove the browser outline without an equally visible replacement.
- Focus must not depend on color alone. Preserve a visible outline shape and offset.
- Selected, correct, incorrect, pending, and completed states need distinct visual treatments and explicit text labels where the meaning is important.
- Respect `prefers-reduced-motion`. State changes must remain understandable when transitions are disabled.
- Use motion to clarify a state change, not to decorate an idle screen.

---

## 6. Component Rules (`UI.jsx` & `Layouts.jsx`)

The shared UI layer must expose a small, consistent vocabulary. Components should own their visual variants so pages do not create slightly different versions of the same control.

### Component class and variant convention

Use a component root class with BEM-style modifiers and elements:

- Root: `.button`, `.card`, `.badge`, `.table`, `.stat-block`
- Variant: `.button--primary`, `.card--worksheet`, `.badge--success`, `.table--ledger`, `.stat-block--compact`
- Element: `.button__icon`, `.card__header`, `.badge__label`, `.table__cell`, `.stat-block__value`
- State: `.is-active`, `.is-selected`, `.is-disabled`, `.is-error`, `.is-complete`

Do not encode variants as unrelated extra classes such as `.primary` or `.blue`. Do not use element selectors to style a component's internal structure when a component class can express the intent clearly.

### `Button`

Supported variants:

- `primary`: the single highest-priority action in a local context; cyan fill with dark high-contrast text and a crisp border.
- `secondary`: a normal alternative action; raised graphite surface, primary text, and visible rule.
- `outline`: a low-emphasis action with a clear boundary and no filled surface.
- `ghost`: a low-priority contextual action; transparent until hover/focus/press.
- `danger`: destructive action; coral semantic treatment and explicit wording.

Rules: use sentence case, preserve a visible focus ring, provide a real disabled state, and keep button heights and horizontal padding consistent. Avoid pill buttons. Icon-only buttons require an accessible name and a sufficiently large hit target.

### `Card`

Cards are reserved for content that forms a distinct work surface, such as a worksheet, lesson panel, or grouped record. They are not the default wrapper for every section.

Supported variants:

- `default`: graphite panel surface, `1px` studio border, `6px` radius, no or minimal shadow.
- `worksheet`: raised graphite surface with optional activity-specific grid/ruled background.
- `inset`: canvas surface for supporting information.
- `interactive`: clear hover, focus, and pressed states; only use when the entire surface is actionable.
- `flat`: no enclosing border or shadow; use when spacing and dividers provide sufficient structure.

Cards must have content-led padding. Avoid identical card heights and repeated icon tiles when content lengths or importance differ.

### `Badge`

Badges communicate compact metadata or a clearly defined status. They must not become decoration.

Supported semantic variants: `neutral`, `info`, `success`, `warning`, and `danger`, mapped respectively to graphite/rule, cyan, emerald, amber, and coral treatments.

Use compact rectangular geometry with a `4px` radius. Keep labels short and readable. Do not use a badge for a primary action or repeat a status that is already obvious in the surrounding text.

### `Table`

Tables are for real comparisons and records. Use semantic table markup with a caption or accessible label, column headers, and appropriate row/column scope.

Supported variants:

- `ledger`: ruled rows, open graphite surface, minimal vertical borders; default for histories and records.
- `data`: denser alignment for teacher/admin analytics and question data.
- `comparison`: deliberate column alignment for comparing mathematical methods, answers, or learning options.

Use tabular numerals for numeric columns, align values consistently, and keep row labels easy to scan. On narrow screens, provide a deliberate horizontal scroll region or an alternate stacked presentation; never silently clip important data.

### `StatBlock`

Use a stat block only when a single value is meaningful without a full card. It should read like a printed margin note or ledger annotation, not a generic SaaS KPI tile.

Required content: a clear label, a tabular value, and optional context or comparison. Use a rule or open spacing for separation. Avoid floating pill badges, oversized decorative icons, and a four-up grid by default. Limit the number of prominent stats and give the learner's next useful action visual priority.

### `Layouts.jsx` responsibilities

- `PublicLayout`, `AuthLayout`, and `AppLayout` must share the same token, typography, surface, and interaction rules while retaining layouts appropriate to their tasks.
- Navigation should use typography, alignment, and a clear active rule or surface to show location. Avoid a wall of rounded pills.
- Role-specific navigation may differ in content and information architecture; its visual grammar must remain consistent.
- Main content should establish one page title, a clear reading order, and a consistent content measure. Avoid adding dashboard decoration that competes with learning content.
- Responsive navigation must preserve accessible names, keyboard focus, and clear active states.
- Layout components should define structure. Page-specific learning content belongs in the page layer, and shared visual decisions belong in tokens and UI primitives.

---

## 7. Educational Content & Data Presentation

- Treat a lesson, worked solution, exercise, and review as different content forms. Give each a layout that supports its learning purpose.
- Worked examples should show the problem, reasoning steps, and result in a clear sequence. Distinguish teacher annotations from the learner's own work.
- Questions and answer choices must have generous hit areas and clear selected/correct/incorrect states.
- Lesson workspaces expose `1`–`4` to select an answer and `Enter` to submit or advance. Ignore these shortcuts while focus is in an input, textarea, select, or editable region; show keycap hints beside the related action.
- Progress should be described with meaningful labels and values. A bar or mark may support the explanation, but must not be the only signal.
- Use age-appropriate language for Vietnamese learners in Grades 1–9. Keep mathematical vocabulary consistent with the lesson and curriculum level.
- Do not rely on color to distinguish geometric objects, graph lines, or answer states. Add labels, line styles, markers, or patterns.
- Ensure equations, fractions, exponents, diagrams, and tables remain legible at mobile widths and when browser zoom is increased.

---

## 8. Accessibility, Responsiveness & Quality Bar

- Meet WCAG 2.2 AA contrast for text and controls wherever applicable.
- Every interactive element must work with a keyboard and expose a meaningful accessible name, role, and state.
- Maintain visible focus indicators and logical focus order. Do not use hover as the only way to reveal essential information.
- Support reduced motion and browser zoom. Avoid fixed-height containers that clip translated Vietnamese text or mathematical content.
- Use responsive layouts that preserve reading order and task priority. Test at narrow mobile, tablet, and desktop widths.
- Use semantic HTML before adding ARIA. Tables must remain tables; buttons must perform actions; links must navigate.
- Verify Vietnamese diacritics in every font, weight, size, and state. Font fallback must not cause clipping or broken line height.
- Empty, loading, error, disabled, selected, and completed states are part of the component design—not afterthoughts.

---

## 9. Refactoring Sequence & Acceptance Criteria

Refactor in this order so the visual system becomes consistent from the foundation upward:

1. **Tokens and stylesheet foundation:** establish the new color, typography, spacing, border, shadow, layer, and motion tokens; confirm import order and remove conflicting legacy definitions as each layer migrates.
2. **Core UI primitives:** refactor `Button`, `Card`, `Badge`, `Table`, and `StatBlock` variants, then align forms, progress indicators, and feedback states with the same rules.
3. **Layouts:** refactor public, authentication, and authenticated shells; establish navigation, page measure, responsive behavior, and consistent page-title rhythm.
4. **Role pages:** migrate Student, Teacher, Parent, and Admin pages by learning task and information hierarchy. Start with representative pages, then apply the validated patterns across each role.

A layer is ready to proceed when:

- It uses the shared token names and documented component variants.
- It contains no forbidden gradients, glowing effects, bubbly surfaces, or repetitive decorative KPI/card patterns.
- Typography, Vietnamese glyphs, numeric alignment, and mathematical notation remain clear.
- Keyboard focus, semantic states, contrast, and reduced-motion behavior are preserved.
- Desktop and mobile layouts retain a clear reading order and usable controls.
- The page feels like a mathematics learning environment built from graphite surfaces, precise rules, and readable notation—not a reskinned generic SaaS dashboard.

---

## 10. Historical Baseline Audit (Before Graphite Studio Dark)

This section records the observed baseline so future changes can be measured against the actual implementation.

### CSS architecture

- The frontend uses **plain CSS**. There is no Tailwind utility layer or CSS-in-JS system in the inspected entrypoint.
- `src/main.jsx` imports global, layout, component, page, application, brand, sidebar-collapse, goals, and Graphite Studio Dark stylesheets. `studio-dark.css` is loaded last so its authenticated workspace tokens and component rules take precedence.
- `app.css` is the large page-specific stylesheet; it contains many feature and role-page rules. `studio-dark.css` owns the canonical authenticated workspace tokens and the student learning-studio compositions.
- `global.css` defines the current `:root` variables and global element defaults. Other stylesheets mix those variables with repeated literal colors, radii, borders, and spacing values.
- The current shared primitives in `src/components/UI.jsx` are small class-name wrappers: `Button`, `Card`, `ProgressBar`, `Badge`, and `Empty`. Variants are mostly passed as extra class strings rather than a formal component contract.
- `BrandLogo.jsx` draws the emblem as inline SVG and defines navy, white, and monochrome tones. Its current brand colors are navy `#0E2A6E` and silver `#9AA3B2`; the wordmark uses Sora.
- `Layouts.jsx` provides public, authenticated, and authentication layouts. The authenticated shell includes a fixed dark sidebar, top bar, role-specific navigation, and a mobile navigation variant.

### Palette and typography at the baseline inspection

- Before Graphite Studio Dark was introduced, global colors were navy `#0B1F3A`, blue `#168FE5`, pale blue `#E8F5FF`, ink `#12233B`, muted slate `#68758A`, light blue-gray rules `#DCE5EE`, white surfaces, and canvas `#F7F9FC`.
- The baseline semantic colors included green success `#16856C` and red danger `#BD4B55`, alongside local pastel status backgrounds.
- The baseline global body text used Manrope. Playfair Display appeared in selected editorial headings, DM Mono in terminal-like content, and Sora in the brand wordmark. The active authenticated stack now uses Manrope for interface/editorial text and DM Mono for mathematical notation, keycaps, identifiers, and tabular values.
- Tabular numeral alignment was not consistently applied at baseline. The active studio styles now apply `font-variant-numeric: tabular-nums` to scores, XP, percentages, IDs, and measured values.

### Existing spacing, surfaces, and controls

- At baseline, spacing was mostly authored as literal pixel values across feature stylesheets without a shared scale. The active studio root now provides the documented `--space-*` values.
- The baseline `.card` used a white surface, `1px` border, `14px` radius, `23px` padding, and a soft shadow. Active authenticated surfaces use graphite levels, `1px solid var(--studio-border)`, and a standard `6px` radius.
- Baseline buttons used an `8px` radius, bright blue fill, blue shadow, and upward hover transform; baseline inputs used a `9px` radius and blue focus glow. The active studio uses crisp graphite controls and a visible cyan focus outline.
- Baseline badges were blue-tinted and many status tags used fully rounded geometry. The active studio uses compact rectangular status treatments.
- The baseline used flexbox and CSS Grid across feature and dashboard areas. The active learning studio uses a connected node sequence, expandable curriculum sections, a 50/50 desktop workspace, and ledger rows; it collapses to one column at tablet widths.

### Specific patterns to replace or constrain

- The baseline `.continue-card` in `src/styles/app.css` used a dark blue gradient and a circular progress ring. The Student dashboard now uses a node progression with an explicit next lesson and a restrained progress bar.
- `src/styles/pages.css` uses a rotated dashboard preview with a large shadow and a floating card. The benefits section and “how” section use repeated three-column layouts with icon/number-led content. These patterns should be replaced with purposeful editorial composition and content-led sequences.
- The pre-refactor shared `.card` and many page-specific card classes repeated white rounded rectangles with soft shadows. The `14px–16px` radii and uniform card treatment conflict with the current Graphite Studio Dark language.
- `.goals-summary` uses four equal KPI cards, while `.role-dashboard-grid`, `.path-grid`, `.benefit-grid`, and other repeated grids make unrelated content feel like the same SaaS template.
- `.demo-chip`, `.classroom-state`, `.goal-status`, and related status tags use pill-like geometry. Keep semantic labels, but move to compact, consistent rectangular badges.
- `.auth-panel` uses a split dark-blue marketing panel and a decorative outlined orb with concentric glow-like rings. Recompose it around calm editorial typography and useful sign-in context.
- The baseline fixed dark navy sidebar and white top bar created a generic SaaS shell. The authenticated shell now uses graphite surfaces, restrained active states, and cyan focus marks.
- The pre-refactor bright blue focus outlines, soft blue button shadows, and card elevation relied on glow/shadow feedback. The active Graphite Studio Dark rules use precise borders, cyan focus marks, and mechanical pressed states.

The audit is a baseline, not a requirement to remove every existing pattern indiscriminately. Preserve any composition that clearly improves mathematical understanding or task completion, then restyle it under the shared rules above.

---

## 11. UI Defect Prevention Ruleset

These rules are release-blocking for shared UI and every affected route. Apply them during implementation and verify them at desktop `1440x900` and mobile `390x844`.

### Root canvas and overscroll

- Set `html`, `body`, and `#root` to `background-color: #181A1D`, `color-scheme: dark`, and `overscroll-behavior-y: none`.
- Keep the root canvas dark across the full document so macOS rubber-band scrolling cannot expose a white browser background above or below the application.

### Header popovers

- Header popovers are mutually exclusive. Opening a popover closes any other open header popover.
- Support dismissal with `Escape` and an outside click. Restore or preserve sensible focus behavior when a popover closes.
- Do not let a popover remain visually open after its owning route or header state changes.

### Secondary actions and modal dismissal

- Secondary and cancel buttons use a high-contrast graphite treatment: surface `#272B30`, border `#3E444D`, and text `#F3F4F6`.
- Maintain visible hover, pressed, disabled, and keyboard-focus states. Do not reduce text or border contrast to make secondary actions appear quiet.
- Clicking the modal backdrop outside the dialog closes the modal. Stop propagation inside the dialog so its controls do not trigger backdrop dismissal. Preserve keyboard dismissal and usable focus management.

### Full-viewport chat and split-screen containment

- Use a strict three-tier flex column for full-viewport chat and split-screen workspaces:

  ```css
  .workspace-header { flex: 0 0 auto; }
  .workspace-body {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
  }
  .workspace-footer { flex: 0 0 auto; }
  ```

- The header remains fixed within the workspace, the body owns vertical scrolling, and the footer stays pinned and visible. The chat composer must remain reachable while message history grows.
- Every intermediate flex/grid ancestor that must shrink needs `min-height: 0` (and `min-width: 0` where horizontal sizing requires it). Avoid fixed heights that clip content at mobile sizes.

### Regression gate

- Check both reference viewports for clipping, overflow, overlapping actions, contrast failures, and unreachable controls.
- Verify keyboard operation, focus visibility, popover dismissal, modal dismissal, and pinned composer behavior on affected routes.
- Keep lesson and learning content within the product's programming and computer science scope.
