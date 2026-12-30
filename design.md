# design.md

## Purpose
Guidelines for how UI/UX should be designed and built across the BattleTech Aces Toolkit.

---

## 1. Styling
- Use Tailwind CSS wherever possible.
- Avoid custom CSS classes; prefer Tailwind utility composition (with `classnames` for conditional classes).

## 2. Inline Editing Principle
The core UI design principle is **inline interaction** — users view and edit content in place, without navigating to separate forms or screens.

Action Cards are authored inside a deck workspace with **Create new action card**. Each face shows its editable role name above the Movement or Combat label, and both role inputs stay synchronized; the workspace loads one Action Card at a time without a multi-role selector. Cards in that deck remain grouped by role, and each card contains a movement face above a combat face. Both faces use an exact 7:5 landscape ratio (3.5" × 2.5"), with tan/brown movement styling and red combat styling. Both face headers display editable three-digit order numbers in 3rem text at the upper right; the Combat number follows Movement until a user edits it, preserving independent numbers once changed. Movement starts with three flexible filters whose profile names are inline-editable titles (aggressive, balanced, cautious by default) and allows one to four. Each filter's editable condition content sits directly below its profile name and supports inline Rule Filter drops, like Orders. Each movement filter has a Target filter group selected from Combat filters, followed by its separate group of Movement filters. All movement filters share one row, divide its width equally, and expand vertically to fill the movement face. The movement rule-filter group hides its redundant profile heading, expands to fill the remaining filter height, and uses a light tan background with black text. Left/right reorder and remove controls appear above each filter name at the upper-right on hover or keyboard focus without shifting the condition editor; edge moves are disabled. The shared filter palette is split into **Movement filters** and **Combat filters** tabs, with keyboard arrow/Home/End navigation; each tab only shows its matching Rule Filter type. Movement groups and the combat filter group use the same drag/drop, reorder, and remove interactions as commander filters; the combat group holds up to five filters. Overheat is an ordered inline-editable list of up to four entries, using the Strategy Decisions interaction pattern. The aggregate, side records, filter links, and deck membership are saved locally.

The Action Card deck tray shows a count and expands to selectable Movement-side miniatures, overlapping in a stack by role with each card's header accessible. Workspace drafts and edits save locally; **Save action card to deck** adds a draft to the tray. Save the draft to the deck before creating another card or opening a saved preview.

Order Cards are edited in the Order workspace beside the shared Movement/Combat **TabbedFilterPalette**. They use a single landscape face with a pale, ink-friendly color distinct from Commander and Action Cards, matching the Action Card 7:5 ratio (3.5" × 2.5"). The header includes an editable name, three-digit order number, and phase (Movement, Combat, or both). Below it, flavor text accepts inline Movement and Combat filters and takes two thirds of the available width; the remaining third contains one to four named filters, each with an optional condition, range bracket, up to two Movement or Combat target filters, and up to four ordered filters matching the card's phase (either type for both). Filter conditions accept inline Rule Filters; target and action groups support filter drag/drop, reorder, and removal. Edits save locally to the deck. Printing places each landscape face beside its matching **Action Card** back.

Either deck tray offers **Print deck / Save PDF**, which opens the browser print dialog for saved deck cards only. Choose Save as PDF and print at 100% scale with background graphics enabled. Letter-size sheets contain up to three Commander cards (fronts above matching backs) per page, followed by Action Cards grouped by role, up to four pairs per page. Overflow continues on additional pages without changing the 2.5" × 3.5" card size.
Order Cards print after Action Cards as landscape fronts and matching backs on consecutive letter-size pages, up to eight 3.5" × 2.5" cards per page.
If card text or filters cannot fit on a printed face, printing reports the affected area instead of silently clipping it.

The commander workspace shows both card faces alongside the compact filter library. Each face groups the commander name and faction beside a full-height mode field, and has three filter columns and a single wrapping orders field. Filters are added by dragging them between the library and card groups, and can be reordered or removed in place. Dragging a card filter back to the library removes it from the card.

Clicking either Action Card order number selects the entire value for replacement.

Movement target filter zones accept up to two Combat filters, start tall enough for one, and grow for a second. Existing Movement targets remain until removed. The zones match the light Movement filter styling and omit a visible heading while retaining accessible labels.

The Movement and Combat palette tabs each end with a **Create custom movement filter** / **Create custom combat filter** button that opens a tray in the palette. Authors type a name and the filter's text, and drag icons (or existing filters of the same type) into the text, or click an icon to insert it at the cursor; icons are optional, so a filter can be text only. Spaces and order are preserved. Saving stores the filter locally and adds it to the matching tab, where it can be dragged onto cards like any other filter. Custom Movement filters work in Movement groups and inline text; custom Combat filters work in the Combat filter group, Movement targets, Commander groups and inline text (including Overheat). A custom filter keeps its type, so it is never accepted by a group of the other type. They print with the card.

Palette filter groups are open by default; each heading is a button with a − / + icon to the left of the name that collapses or expands the group, and collapsed groups stay collapsed when switching tabs.

On the Combat face, the filter group (up to five filters) fills the left half of the space above the bottom-pinned Overheat section; the right half remains open for future use.

The Commander filter palette uses the same Movement/Combat tabs as the Action Card palette and defaults to Combat. Commander groups accept only Combat filters; Movement filters can be dragged into the Orders and Support orders fields as inline filters.

Empty commander name, faction, orders, and support orders fields display placeholder text without saving it as card content.

The commander deck tray collapses to a card count and expands to selectable front-face previews. Arrow buttons reorder cards, and removing one requires confirmation and only affects the current deck. Removing the active card opens a neighboring card, or a new draft if the deck is empty. Workspace edits save locally; use **Save commander to deck** to add a draft to the tray, then **New commander** to create another. Save a draft to the deck before switching cards so it cannot be accidentally lost. Selecting a saved preview opens it in the workspace.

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
