---
'@kraftwizard/forms-builder': minor
---

The Rules tab builds, shows and edits "and" and "or" conditions and an "otherwise". A condition takes "and" conditions that must also hold and "or" conditions that stand in for it (**+ And**, **+ Or**), each with its own, two levels deep, and a rule can say what happens **Otherwise** — the engine's `when.and`, `when.or` and `else`, which the editor used to show only as "kept as written". A rule left alone keeps its shape: no empty lists are added and no keys move. The conditions editor loads the first time the Rules tab opens, so the designer's entry is smaller (53.7 kB gzipped).
