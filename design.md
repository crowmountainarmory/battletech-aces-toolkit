# design.md

## Purpose
Guidelines for how UI/UX should be designed and built across the BattleTech Aces Toolkit.

---

## 1. Styling
- Use Tailwind CSS wherever possible.
- Avoid custom CSS classes; prefer Tailwind utility composition (with `classnames` for conditional classes).

## 2. Inline Editing Principle
The core UI design principle is **inline interaction** — users view and edit content in place, without navigating to separate forms or screens.

The commander workspace shows both card faces alongside the compact filter library. Each face has three filter columns and a single inline orders input. Filters can be dragged between the library and card groups or added using the keyboard, and can be reordered or removed in place.

Commander faces retain a 2.5:3.5 aspect ratio and scale their contents to fit. Filter tiles have a fixed height; groups accept up to five filters and strategy decisions are limited to four. Existing over-limit entries remain accessible through card scrolling for editing or removal.

Other interactive zones may use two modes:

### View Mode
- Displays the zone's current content read-only.
- Provides an explicit affordance to enter Edit Mode (e.g. an edit icon/button on the zone).

### Edit Mode
- The zone becomes an interactive "tray" that allows adding or removing items in place.
- **Adding items:** a clear placeholder button representing the empty/next slot (e.g. a dashed "+ Add filter action" button) lets the user add a new item directly inline.
- **Removing items:** each existing item exposes a floating delete button (e.g. a small "x" badge positioned on the item's corner) to remove it inline.
- Exiting Edit Mode returns the zone to View Mode, reflecting the updated content.

### Example: Card Zone
- View Mode: card renders its filters/actions as read-only content.
- Edit Mode: card shows placeholder "add" buttons where new filters/actions can be inserted, and each existing filter/action shows a floating delete button.
