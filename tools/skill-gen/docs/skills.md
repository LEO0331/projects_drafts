---
name: "sticky-notes"
description: Reusable UI skill generated from `index.html`, `style.css`, and `script.js`
source: "sticky-notes"
mode: preserve
---

# sticky-notes Skill

## Feature Summary
Treat the extracted values below as source data.

- Base title: `Sticky Notes`
- DOM anchors detected: `#noteForm`, `#noteInput`, `#noteList`
- CSS selectors detected: 9
- JS events detected: `submit`
- Behavior flags: local-storage

## Integration Steps
- [ ] Create target feature container/component and copy the DOM contract structure.
- [ ] Map CSS selectors and variables into the target style system (global CSS, CSS modules, or utility classes).
- [ ] Port behavior bindings (`addEventListener`, state, timers, fetch/local storage) into target app conventions.
- [ ] Replace hardcoded external endpoints/assets with environment-driven config.
- [ ] Run the checklist and visual regression test in the target project.

## DOM/Style/Behavior Contract
### DOM Contract
- Required IDs
- `noteForm`
- `noteInput`
- `noteList`
- Common classes
- `app`
- `note-form`
- `note-list`

### Style Contract
- CSS variables
- `--bg`
- `--ink`
- `--note`
- `--accent`
- High-signal selectors
- `:root`
- `*`
- `body`
- `.app`
- `.note-form`
- `.note-form input`
- `.note-form button`
- `.note-list`
- `.note-list li`
- Keyframes
- None detected
- Media query blocks: `0`

### Behavior Contract
- Event types
- `submit`
- Queried selectors
- `#noteForm`
- `#noteInput`
- `#noteList`
- Timers/RAF: `no`
- Uses fetch: `no`
- Uses localStorage: `yes`

## Dependency Notes
- External URLs
- None detected
- Uses `localStorage`; define storage keys and migration strategy in target project.
- Warnings: none

## Test Checklist
- [ ] Page renders without console errors.
- [ ] Primary interaction flow works for click/submit/keyboard behavior.
- [ ] Responsive behavior remains usable on mobile and desktop.
- [ ] All external URLs/dependencies resolve or are replaced.
- [ ] No hardcoded keys/secrets remain in script or markup.
