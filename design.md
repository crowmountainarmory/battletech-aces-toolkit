# design.md

## Purpose
Guidelines for how UI/UX should be designed and built across the BattleTech Aces Toolkit.

---

## 1. Styling
- Use Tailwind CSS wherever possible.
- Avoid custom CSS classes; prefer Tailwind utility composition (with `classnames` for conditional classes).

## 2. Inline Editing Principle
The core UI design principle is **inline interaction** — users view and edit content in place, without navigating to separate forms or screens.

The commander workspace shows both card faces alongside the compact filter library. Each face groups the commander name and faction beside a full-height mode field, and has three filter columns and a single wrapping orders field. Filters can be dragged between the library and card groups or added using the keyboard, and can be reordered or removed in place. Dragging a card filter back to the library removes it from the card.

Dragging a filter into Orders, Support Orders, or a Strategy Decision inserts an inline icon and label at the drop position. Card-group filters are copied, not removed; inline text and its filter references are saved with a plain-text fallback for older records.

Save activity is logged for debugging, and errors appear without shifting the workspace.

Filter zones accept custom header content with a text fallback. The front color groups use labeled color badges as their headers.

Commander faces retain a 2.5:3.5 aspect ratio and scale their contents to fit. Filter tiles have a fixed height; front groups reserve room for six filters, groups accept up to six filters, and strategy decisions are limited to four. Existing over-limit entries remain accessible through card scrolling for editing or removal.

The front face places a vertically expanding, wrapping Orders field beside a commander photo that occupies half the card's content width and expands vertically into the available space. Clicking the photo or its placeholder opens an accessible chooser for bundled portraits grouped by gender or locally uploaded portraits. In the crop preview, drag to pan and scroll to zoom; arrow keys pan and + / - zoom. Uploads can be reused by other commanders. The image fills the available area without distortion; changing its proportions can clip additional edges.

Uploads never leave the browser. The original image and the commander's crop are saved locally; clearing site data removes uploaded images. JPEG, PNG, and WebP files up to 20 MB and 40 megapixels are supported.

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
