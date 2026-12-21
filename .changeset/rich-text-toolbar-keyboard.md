---
'@kraftwizard/forms-components': patch
---

Make the rich-text toolbar work from the keyboard.

Its buttons acted on mouse-down only, so Enter and Space did nothing and lists,
headings, links and quotes were out of reach without a mouse (only bold, italic
and underline had shortcuts); they had no focus indicator; the button component
was defined inside render, so React replaced every button whenever the editor
re-rendered and the one with focus went with it; and links and images were
asked for with `window.prompt`.

The buttons act on click (keeping the editor's selection), show a focus ring,
mark the formatting the selection is in with `aria-pressed`, and form one tab
stop moved along with the arrow keys, Home and End. A link or image address is
asked for in the toolbar itself, Enter to add and Escape to cancel, and an
address that is not a web address is refused there.
