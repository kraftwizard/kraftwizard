# Accessibility: draft self-assessment

**This is a draft self-assessment, not a conformance claim.** It comes from
our own review against WCAG 2.2 AA. A conformance statement needs an audit by
someone outside the team; that audit, and a VPAT built from it, are still to
come, and this page will change with them.

## Scope and status

- **What it covers:** `@kraftwizard/workflow-builder` 0.x: the editor
  (`<WorkflowBuilder>`), the run list, the run inspector and the ops screens,
  as React components and as custom elements, in all seven bundled languages,
  left to right and right to left, light and dark themes, with the default
  accent colour.
- **Standard:** WCAG 2.2, Levels A and AA.
- **Our assessment:** some parts don't yet meet the standard; they're listed
  below, each with what we're doing about it. We make no conformance claim
  until the outside audit.
- **Date of our review:** 28 October 2026.

A host that changes `accent` or the theme tokens owns the contrast of its
choices; the numbers here are for the defaults.

## How it was checked

- **Automated, on every test run:** axe-core with every WCAG 2.0–2.2 A and AA
  rule on each screen (`src/a11y.test.tsx`), in jsdom, which can't measure
  colour contrast.
- **Automated, in a real browser, on every release:** the smoke test checks in
  Chromium that a focused toolbar button shows its focus ring, that menus open
  in full, that connections are named and can be removed from the keyboard,
  and that the editor works as a custom element in Vue and Angular.
- **By hand, in Chromium:** keyboard-only use (Tab order, selecting, moving,
  connecting and removing steps), widths from 320 to 1280 px and 200 % zoom in
  English and German, the WCAG text-spacing override, the accessibility tree,
  and axe with colour contrast in both themes. Contrast ratios were computed
  from the colour tokens.
- **Not yet checked:** real screen readers (NVDA, JAWS, VoiceOver, TalkBack),
  Windows forced colours, mobile assistive technology, Firefox and Safari.

## Known limitations

These parts don't yet meet the criteria shown. Each is planned work.

| Area | Criteria | Limitation |
|---|---|---|
| Contrast of controls | 1.4.11 | Text-field borders, the switch's off state, connection lines, connection points and selected rows are below 3:1 (1.2–1.8:1). Focus rings meet it. |
| Contrast of status text | 1.4.3 | In the light theme, status badges (success, warning, danger: 4.3:1), accent-coloured text (4.3:1) and skipped steps and log rows (down to 1.9:1) are below 4.5:1, as are the dark theme's diff colours (2.8–3.7:1). |
| Narrow editors | 1.4.4, 1.4.10, 2.4.11 | Between about 640 and 700 px wide (200 % zoom on a laptop screen), Publish can be clipped off the toolbar. Below 640 px, Redo and the unsaved-changes marker are hidden. |
| Focus after closing | 2.4.3 | Focus returns to the page, not the opener, after closing a side panel or deleting a step from its toolbar. At narrow widths the slide-over panels don't keep focus inside them. |
| Toasts | 2.2.1, 4.1.3 | Toasts close after 3.5–6 seconds and can't be paused. A failed save or publish is reported only by a toast. |
| Small targets | 2.5.8 | A connection's remove button (22 px), the note colour dots (12 px) and a few small text buttons are under 24 px. |
| Structure | 1.3.1, 4.1.2 | Panel and dialog titles aren't headings. The panel rail is a tab list whose tabs toggle panels. The run list names a run by status and ID only. |
| Single-key shortcuts | 2.1.4 | `?`, `/`, `!`, `+`, `-` and `0` work wherever focus is in the editor, outside text fields, and can't be turned off. |
| Colour alone | 1.4.1 | When comparing versions, added and changed steps differ only by ring colour. |
| Motion | 2.2.2 | The "Live" dot in the run screens blinks until live updates stop. It stops under `prefers-reduced-motion`. |
| Hover content | 1.4.13 | A step's hover toolbar covers its run-time chip and can't be dismissed with Escape. |
| Labels | 3.3.2 | Some filters and flow-control fields are labelled only by a placeholder or a screen-reader label. |

## Fixed in this release

- Every drag has a single-pointer alternative (2.5.7): Move on a step's or a
  note's toolbar, then a click where it goes. Checked each release against
  this list: adding a step (click in the library, or its search's arrows
  and Enter), connecting (Connect to…), inserting into a connection ("+"),
  moving a step or note (Move, or the arrow keys for a step), and inserting
  a variable (Insert variable).
- Dialogs keep Tab inside them while open, and Undo from a toast leaves
  focus in the editor (2.4.3). Pans and zooms don't animate under
  `prefers-reduced-motion` (2.3.3).
- The minimap is hidden from assistive technology; the Outline is the list
  to use (1.3.1). Each step's name says its place in run order and its branch.

- Every control shows a focus ring (2.4.7, 1.4.11): most buttons showed none.
- Steps and connections can be selected, moved and removed from the keyboard,
  and arrow-key moves are saved as one undo step (2.1.1). Enter, Delete and
  Backspace on a toolbar button no longer act on the selected steps.
- Steps and connections have names, in the editor's language, with their
  type, problems, last run and selection; the canvas's built-in descriptions
  and announcements are translated and describe the keys that work (4.1.2,
  2.4.6, 3.1.2).
- Save and Publish keep their names when their text is hidden; the test-run
  button is named by what it shows (1.1.1, 2.5.3).
- The status region for toasts is always present, so the first one is read
  (4.1.3).
- The toolbar's menus open in full (they showed one row).

## Criteria

**Supports** means no known failure. **Partially supports** means some
content fails; see the limitations above.

| Criterion | Level | Status |
|---|---|---|
| 1.1.1 Non-text Content | A | Partially supports (compare rings, breakpoint dot) |
| 1.2.1–1.2.5 Time-based media | A/AA | Not applicable |
| 1.3.1 Info and Relationships | A | Partially supports |
| 1.3.2 Meaningful Sequence | A | Supports |
| 1.3.3 Sensory Characteristics | A | Supports |
| 1.3.4 Orientation | AA | Supports |
| 1.3.5 Identify Input Purpose | AA | Not applicable (no fields about the user) |
| 1.4.1 Use of Color | A | Partially supports |
| 1.4.2 Audio Control | A | Not applicable |
| 1.4.3 Contrast (Minimum) | AA | Partially supports |
| 1.4.4 Resize Text | AA | Partially supports |
| 1.4.5 Images of Text | AA | Supports |
| 1.4.10 Reflow | AA | Partially supports |
| 1.4.11 Non-text Contrast | AA | Does not support |
| 1.4.12 Text Spacing | AA | Supports |
| 1.4.13 Content on Hover or Focus | AA | Partially supports |
| 2.1.1 Keyboard | A | Partially supports (notes) |
| 2.1.2 No Keyboard Trap | A | Supports |
| 2.1.4 Character Key Shortcuts | A | Partially supports |
| 2.2.1 Timing Adjustable | A | Partially supports |
| 2.2.2 Pause, Stop, Hide | A | Partially supports |
| 2.3.1 Three Flashes or Below Threshold | A | Supports |
| 2.4.1 Bypass Blocks | A | Supports |
| 2.4.2 Page Titled | A | Not applicable (the host owns the page) |
| 2.4.3 Focus Order | A | Partially supports |
| 2.4.4 Link Purpose (In Context) | A | Supports |
| 2.4.5 Multiple Ways | AA | Not applicable |
| 2.4.6 Headings and Labels | AA | Supports |
| 2.4.7 Focus Visible | AA | Supports |
| 2.4.11 Focus Not Obscured (Minimum) | AA | Partially supports |
| 2.5.1 Pointer Gestures | A | Supports |
| 2.5.2 Pointer Cancellation | A | Supports |
| 2.5.3 Label in Name | A | Supports |
| 2.5.4 Motion Actuation | A | Not applicable |
| 2.5.7 Dragging Movements | AA | Supports |
| 2.5.8 Target Size (Minimum) | AA | Partially supports |
| 3.1.1 Language of Page | A | Supports (`lang` and `dir` on each root) |
| 3.1.2 Language of Parts | AA | Supports |
| 3.2.1 On Focus | A | Supports |
| 3.2.2 On Input | A | Supports |
| 3.2.3 Consistent Navigation | AA | Supports |
| 3.2.4 Consistent Identification | AA | Supports |
| 3.2.6 Consistent Help | A | Supports |
| 3.3.1 Error Identification | A | Supports |
| 3.3.2 Labels or Instructions | A | Partially supports |
| 3.3.3 Error Suggestion | AA | Supports |
| 3.3.4 Error Prevention (Legal, Financial, Data) | AA | Supports |
| 3.3.7 Redundant Entry | A | Supports |
| 3.3.8 Accessible Authentication (Minimum) | AA | Not applicable (no sign-in) |
| 4.1.2 Name, Role, Value | A | Partially supports |
| 4.1.3 Status Messages | AA | Partially supports |

4.1.1 Parsing is obsolete in WCAG 2.2.

## Feedback

Tell us about a barrier at accessibility@kraftwizard.com. We aim to reply
within five working days.
