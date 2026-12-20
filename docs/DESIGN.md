# Poolsmith design standards

How Poolsmith looks and behaves, and the rules every screen follows. Most people will open Poolsmith on a phone, standing next to their pool, sometimes with wet hands, in bright sun. Design for that person first.

The look (palette, type, brand) is decided separately and recorded in `docs/decisions/`. These rules hold whatever the look turns out to be.

## 1. Principles

1. **Phone first.** Design the phone screen, then let it widen. Never the other way round.
2. **One answer per screen.** A homeowner opens Poolsmith to learn what to do next. Put that first; everything else is secondary.
3. **Components own their look.** A screen picks a component and a variant. It never adjusts size, radius, color or spacing at the call site.
4. **Every state is designed.** Loading, empty, error and success are part of the screen, not afterthoughts.
5. **Safe by default.** Anything about chemicals is precise, shows its units and says to follow the label.

## 2. Tokens

- Colors, radii, shadows and type sizes are **tokens**, defined once in the theme. Components use token names; no hex values or one-off sizes anywhere else.
- Semantic colors carry meaning and are used for nothing else:

| Token | Means |
|---|---|
| `good` | In range, done, balanced |
| `caution` | Drifting out of range, waiting on someone |
| `danger` | Out of range, unsafe, can't be undone |
| `info` | Neutral tips and explanations |

- Every color pairing passes WCAG AA contrast in both light and dark themes.
- Spacing comes from one scale. A value that doesn't fit the scale is rounded to the nearest step, not invented.

## 3. Type

- One type scale, set in the theme: page title, section title, body, small. Screens don't size text themselves.
- Body text is never below 16 px on a phone, so it can be read outdoors and doesn't make phones zoom into inputs.
- Numbers that people compare (readings, amounts) use tabular figures so columns line up.

## 4. Page structure

- Every page takes its title, one-line subtitle and actions from **one page-header component**. No hand-styled headings.
- Header actions stay on the same row as the title at every width; they never stack under it.
- Below the header: an optional filter or search row, then the content.
- Never nest a card inside a card. Use a divider or a section heading instead.
- **One header on every page** (the site header component): the name, which goes home, and the places to go. Each place has an icon and a word, the current one is marked, and every link is at least 44 px tall. A new place is added to that component, never to a single page. A left-hand menu can replace it on a desktop once there are more places than fit.

## 5. Buttons

- **Size and radius come from the button's own variants** (for example default, small, large, icon). Never pass height or radius classes to a button.
- **On a desktop,** buttons size to their content. In a row of actions, Back or Cancel is on the left and the main action on the right, on one line at every width.
- **On a phone,** the one main action of a screen may span the full width, at the foot of the screen within thumb reach. Never two equal full-width buttons side by side, and never stacked buttons.
- One primary button per view. Everything else is secondary, outline or text.
- Destructive buttons use the `danger` variant only, and always ask to confirm.
- A busy button shows a spinner, keeps its width and can't be pressed twice.
- An icon-only button has an accessible label and a tooltip.

## 6. Menus

- A menu that **acts** (edit, delete, share) shows each row with an icon, the action in bold and one short line saying what will happen. Destructive rows come last, after a divider.
- A menu that **picks a value** (a pool, a product, a unit) is a plain list.
- An unavailable action stays visible but disabled, and its line says why.
- The menu panel's shape belongs to the menu component, not the screen that opens it.

## 7. Popups

- **One popup shell for the whole app.** On a phone it rises from the bottom as a sheet with a grab handle; on a desktop it's a centered dialog. Screens never choose their own surface.
- **Every popup has the same header:** a title, a one-line subtitle, and a close button sitting in the header row, aligned with the title.
- A popup opens with focus on the panel, not in a field, so the phone keyboard doesn't cover it before it's been read.
- A popup whose body can run long scrolls inside itself; its header and actions stay visible.
- A confirmation that can't be undone does not close when the user taps outside it.
- Focus is trapped inside an open popup and returns to whatever opened it on close.

## 8. Forms

- The field's look belongs to the input component. One look everywhere.
- Every input has a visible label. Placeholder text is never the only label.
- Required fields are marked after the label. Errors appear inline under the field, in plain words, saying how to fix it.
- Show the fields most people need; tuck the rest behind a "More details" toggle.
- A value that can't be changed here isn't shown as a field. Show it as text, with where to change it.
- Use the right keyboard on phones: numeric for readings, email for email, tel for phone numbers.
- Dates use a date picker, never a bare browser date input.
- Readings accept what test kits produce: decimals for pH and free chlorine (kits read free chlorine in halves, like 1.5 ppm), whole numbers for every other ppm reading and for temperature. Out-of-range values are flagged at the field, before the form is sent.

## 9. Lists, tables and history

- Every list, table and chart has a **loading** state (skeletons shaped like the content, at least three rows), an **empty** state (an icon, one sentence, and the next step as a button), and an **error** state (what went wrong and a retry).
- On a phone, tables become stacked rows or cards; nothing scrolls sideways.
- Numbers are right-aligned with their units. Dates are formatted with date-fns, one style everywhere (for example `Apr 12, 2027`).
- Long text is truncated with an ellipsis, never allowed to break the layout.
- Long lists paginate or load more, and say how many there are.

## 10. Status and alerts

- Status is never shown by color alone. A status chip always includes a word ("Balanced", "Low", "High").
- A non-blocking message is an inline banner; a decision that blocks the user is a popup. Dismissible banners have a close button on the right.
- A toast confirms something just happened. It never carries information the user must act on.

## 11. Readings, doses and safety

These are specific to Poolsmith and matter more than any visual rule.

- Every reading and amount shows its unit: ppm, °F, fl oz, oz, lb, gallons.
- Amounts are rounded to what someone can actually measure, through one shared formatter: fluid ounces to the nearest whole ounce under a cup, then quarter cups; weights to a tenth of a pound or the nearest ounce.
- A reading's status uses the semantic colors and a word: in range, low, high.
- Every treatment plan lists steps in the order to add them, with waiting times between them, and says to follow the product label.
- Acid and chlorine are never in the same step, and the plan says why.
- A dose large enough to need staging says so plainly ("Add half now, retest in 4 hours").
- Chemistry is explained in plain English first; the number and its unit come second.

## 12. Icons and charts

- One icon library, chosen in the stack decision. Never mix libraries.
- Icon sizes come from a short fixed set (small in buttons and rows, medium in navigation and alerts, large in empty states).
- Navigation items and main actions always pair an icon with a text label.
- One chart library. Charts are responsive, have labeled axes with units, use the theme's chart colors in a fixed order, and show an empty state instead of a flat line when there's no data.
- A reading's chart shows its target range as a shaded band, so "in range" can be seen at a glance.

## 13. Motion

- Motion explains a change (a sheet rising, a row appearing). It's never decoration.
- Transitions are short: 300 ms at most. No bouncing or pulsing in production.
- Respect the system's reduced-motion setting.

## 14. Accessibility

- Everything works with a keyboard: Tab, Enter, Space and Escape.
- Focus is always visible. Never remove the focus outline without a replacement.
- Tap targets are at least 44 × 44 px.
- Every image has alt text; decorative images have empty alt text.
- Text meets WCAG AA contrast: 4.5:1 for body text, 3:1 for large text.
- Accessibility checks run automatically in CI once the app exists.

## 15. Before merging any screen

- [ ] Built phone-first, then checked on a desktop
- [ ] Page header from the page-header component
- [ ] No size, radius or color overrides at the call site; no hex values
- [ ] Buttons follow the phone and desktop rules; one primary action
- [ ] Popups use the shared shell and header; no field focused on open
- [ ] Loading, empty and error states present
- [ ] Every number shows its unit; amounts go through the shared formatter
- [ ] Every chemical instruction says to follow the label
- [ ] Keyboard, focus, labels and contrast checked

When the same rule is broken twice, turn it into a lint rule or a test instead of adding a reminder.
