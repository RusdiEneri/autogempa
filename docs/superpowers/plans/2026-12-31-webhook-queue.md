# Discord recovery implementation plan

Goal: Preserve eligible alerts when the sender lacks a webhook. Keep server-mode publication independent.

Approach: use the existing pending queue, not a frozen scan cursor that depends on later feed availability. No new dependencies, schedule changes or shared checkpoint writes in README-only mode.

### Task 1: Delivery checkpoint
- [x] Reproduce loss with checkGempa in test/runtime.test.js: two disabled polls, one recovery and one repeat. Check FIFO, magnitude filtering, unhealthy status even without new events and readmeOnly isolation.
- [x] Separate queue admission from transport availability in src/index.js. Keep data updates, persist pending before sending and report missing configuration to the CLI.
- [x] Verify npm test, actionlint and git diff --check, then commit and push the feature branch only.
