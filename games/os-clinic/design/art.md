# Art Bible — Clinic Scheduler (门诊调度室)

## Visual Direction
- **Dimension & View**: Top-down 2D crisp pixel-art outpatient hospital floor plan (`image-rendering: pixelated`), staging walk-in gate, registration desk with live PCB archive rack, two exam rooms, waiting hall with physical memory chairs, lab room with animated scanner, outdoor swap pavilion (Ready Suspended & Blocked Suspended), and a live seven-state directed-arrow LED transition board.
- **Palette (Copper-Berry-Teal Cozy Pixel)**:
  - `#4c2b44` (`--ga-sky`): twilight clinic exterior & backdrop
  - `#f9ce9e` (`--ga-surface`): warm cream clinic tiles & primary UI panels
  - `#38243a` (`--ga-ink`): crisp 2–3px pixel outlines & body ink
  - `#ae4f43` (`--ga-accent`): terracotta primary action & clinic trim
  - `#ffffff` (`--ga-on-accent`): crisp doctor coats, lab tiles, and high-contrast text on dark chips
  - `#9b3546` (`--ga-danger`): urgent triage & walkout/full-RAM alerts
  - `#35614e` (`--ga-success`): lab emerald-teal, nurse scrubs, reclaimed PCB stamps
  - `#8b4860` (`--ga-mid`): outdoor patio tiles & secondary trim
  - `#302033` (`--ga-night`): dark telemetry HUD & seven-state LED board
  - `#d48764` (`--ga-ground`): wooden desks, benches & floor tile checkerboard shading
- **Typography**: Local `Silkscreen` (`game/assets/style-cozy-pixel/display.woff2`, OFL-1.1) paired with CJK system sans fallback (`PingFang SC` / `Noto Sans CJK SC`).
- **Motion & Feedback**: Linear deterministic character walking with two-stage registration creation walkthrough, expanding pixel pulse rings, floating `+PCB` creation and `-PCB` reclamation folder animations, subtle breathing lamp light pools and sunlit dust motes; `prefers-reduced-motion: reduce` freezes all ambient and transit motion immediately.
