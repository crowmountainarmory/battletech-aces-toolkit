# architecture.md

## 1. System Goal
Build a Vue 3 + Vite PWA for BattleTech Alpha Strike Aces card workflows:
- Browse and manage rule cards and decks.
- Author custom cards with custom abilities/rules.
- Persist all user data locally with IndexedDB.
- Evaluate rule interactions through a deterministic rules engine.
- Prepare clean integration boundaries for future live simulations (e.g., MekBay).

---

## 2. Architectural Style
Layered, domain-centered architecture with explicit boundaries:

1. **UI Layer (Atomic Design)**
2. **Application Layer (orchestration/use cases)**
3. **Domain Layer (entities + rules model)**
4. **Infrastructure Layer (IndexedDB + external adapters)**

This keeps rendering concerns, business logic, and persistence/integration details independent and reusable.

---

## 3. UI Architecture (Atomic Design)

### Atoms
Reusable primitives such as labels, inputs, chips, tags, icon buttons.

### Molecules
Small composites such as card stat rows, rule snippet blocks, filter controls.

### Organisms
Feature sections such as card list panels, deck editor panels, rule dependency viewers.

### Templates
Screen structures for card browser and card creator.

### Pages
Route-level assembly and data wiring only.

### State and Selectors

**Rule:** put data fetching/orchestration in composables/application services, not in leaf components.
**Rule:** Enforce tailwind css styles wherever possible and eschew custom classes.
**Rule:** Common state and selectors should be pulled out

---

## 4. Vue Computed Best Practices (Required)
Follow Vue guidance for computed properties:
- Use computed for **derived state** only.
- Keep computed getters **pure** (no mutation, no persistence writes, no async side effects).
- Prefer composing small computed values over one monolithic computed block.
- Use methods instead of computed when caching is not needed.
- Keep source state minimal; expose rich derived view models from computed selectors in composables.

Applied to this app:
- Deck summaries, effective rule stacks, validation badges, and filtered/sorted card lists should be computed-derived.
- Rules engine execution should occur in explicit actions/use cases, not inside computed getters.

---

## 5. Domain Model (Initial)

### Core Entities
- **Action Card**: role-grouped aggregate that references exactly one Movement Card and one Combat Card. Multiple Action Cards may share the same role.
- **Order Card**: deck-owned card with an order number, name, Movement/Combat/Both phase, inline-filter flavor text, and one to four conditional filters. Each filter has a name, optional condition, range bracket, up to two target filters, and up to four ordered action Rule Filters.
- **Movement Card**: UUID identity, unit role, and a default order number. Each has 1-4 ordered Movement Filters, grouped by aggressive/balanced/cautious profile.
- **Movement Filter**: a profile-named filter belonging to one Movement Card, with an optional editable condition, up to two ordered `combat`-typed target filters, and an ordered list of Movement Filter Actions. Existing movement targets and legacy movement type values are retained when older records are read and saved; legacy single target filters are converted on read.
- **Movement Filter Action**: an ordered action within a Movement Filter. Each action references a `movement`-typed Rule Filter.
- **Combat Card**: UUID identity, role, up to five ordered combat Rule Filter selections, an ordered overheat text list, and a default order number.
- **Commander Card**: UUID identity, commander name, faction, and one or more commander modes.
- **Commander Mode**: per-commander configuration identified by a single-character mode (such as `A`, `B`, `C`) plus orders, ordered Rule Filter target groups, support orders, and strategy decisions.
- **Deck**: UUID identity, name, saved commander cards, a workspace commander, ordered Action Card memberships, a workspace Action Card, Order Cards, a workspace Order Card, timestamps, and recent-use metadata. Order Cards default to number order until manually reordered; an optional persisted ID list preserves the chosen tray and print order independently of card numbers.
- **Deck Card Link**: ordered join record associating a deck with an Action Card.
- **Deck trays**: a shared tray handles expansion, counts, printing, and per-card move/remove controls. Commander previews retain their existing behavior; Action Cards move within their role stack, while Order Card tray ordering does not change order numbers.
- **Deck print pages**: a transient, local print view built from saved deck membership; Commander faces precede role-grouped Action Card faces and landscape Order Cards paired side by side with their automatically generated “Action Card” backs.
- **Rule Filter**: a preset or custom rule reference with a stable UUID/key and a `movement` or `combat` type, reusable across cards. Custom filters (either type) store text with optional icons and can be used on Commander, Action, and Order Cards wherever a filter of their type is accepted.
- **Rule**: trigger, conditions, effects, priority, dependencies, scope.
- **Simulation Profile** (future): external mapping and run configuration.
- **Garbage Collection** (future): clean up orphaned data (cards filters, etc) with a background process that scans the database after loading to find and remove this data.

### Value Objects
- RuleCondition, RuleEffect, RulePriority, CardReference, DeckConstraint, EvaluationContext.

### Relationship Rules
- All persisted primary identifiers use UUIDs.
- Movement, Combat, and Commander are distinct card types with separate DTOs and storage concerns.
- An Action Card references one Movement Card and one Combat Card. Those records are created and updated in one transaction through the Action Card authoring workflow; both side role fields match the Action Card role.
- Defining a new role creates one initial Action Card workspace draft. Additional Action Cards may share that role. Drafts are stored locally and are linked to the deck explicitly; a draft must be linked before switching or creating another. Existing linked Action Cards remain available, and legacy decks without a workspace selection open their first linked card. Existing deck movement/combat pairs remain unchanged and are not migrated into Action Cards.
- Deck and Card use a **many-to-many** relationship, but deck composition is specialized by card type.
- A Deck can contain multiple saved Commander Cards and has one current workspace commander, which may be an unsaved draft.
- Each Commander Card can contain many Commander Modes.
- Order Cards belong to one deck, are saved locally as they are edited, and use an explicit workspace ID on the deck. Their inline flavor/condition references and target lists may use Movement or Combat Rule Filters. The editor limits the lower filter list to the card's phase (Movement, Combat, or either for Both); entries already on a card are kept when its phase changes.
- Movement Filters belong to exactly one Movement Card and are grouped/ordered by profile (aggressive/balanced/cautious), with up to 4 filters per card.
- Movement Filter Actions belong to exactly one Movement Filter and are ordered many-to-many references to `movement`-typed Rule Filters.
- Combat card target entries are ordered Rule Filter links (`sortOrder`); an Action Card's combat side holds at most five. Database version 11 relaxes the former one-link-per-card index on `combatCardId`; existing single links load as a one-item list.
- Commander mode red/yellow/blue/emplacement/artillery/BSP target entries are ordered many-to-many references to Rule Filters.
- Movement Filter Actions may only reference `movement` Rule Filters; Condition inline references retain the selected Rule Filter type.
- New Action Card movement targets reference `combat` Rule Filters; existing movement targets remain until removed. The combat side accepts up to five unique `combat` Rule Filters. New Commander group filters must be `combat`; existing movement references remain until removed.
- Range Rule Filters are `combat` filters in the `Combat Range` group. Database version 14 converts earlier movement range filters (built-in filters and custom filters in the former `Movement Range` group) without changing their IDs, and deletes their references from Movement Filter Actions and Order Card movement lists. Combat, Commander, target, and inline text references are kept.
- Each Deck has many Movement/Combat pairs.
- Inside a Deck, Movement and Combat cards are associated in a **1:1 pair record**.
- A Movement card in a Deck must always be paired to exactly one Combat card.
- Pair membership must be represented with an explicit join model so card reuse, ordering, and pair-level metadata can evolve without changing the Deck record shape.
- There is no theoretical hard limit on Movement/Combat pairs per Deck, but UI layouts should optimize for the common case of roughly 12 units.

---

## 6. Rules Engine Architecture

## 6.1 Pipeline
1. **Normalize input** (deck + context).
2. **Expand deck composition** into commander context plus movement/combat pair instances.
3. **Resolve active rules** (trigger/condition checks).
4. **Build dependency graph** among rules/effects.
5. **Topologically order** rule execution by dependency + priority.
6. **Apply effects** deterministically to an immutable state snapshot chain.
7. **Emit evaluation result** (final state + trace + warnings/conflicts).

## 6.2 Conflict/Dependency Policy
- Priority first, dependency second, stable tie-breaker third.
- Detect cycles and surface explicit error states.
- Keep effect handlers pure and unit-testable.
- Separate evaluation from side effects (logging/persistence outside core evaluator).

## 6.3 Traceability
Persist optional evaluation traces for replay/debugging:
- rule activation decisions
- execution order
- state deltas per effect
- conflict resolutions

---

## 7. IndexedDB Architecture

## 7.1 Object Stores (initial)
- `movementCards`
- `combatCards`
- `actionCards`
- `commanderCards`
- `commanderModes`
- `orderCards`
- `ruleFilters`
- `movementFilters`
- `movementFilterActions`
- `combatCardRuleFilterLinks`
- `commanderModeRuleFilterLinks`
- `decks`
- `deckMovementCombatPairs`
- `rules`
- `cardRuleLinks`
- `simulationProfiles` (future-ready)
- `metadata` (schema/app metadata)

## 7.2 Indexing (initial)
- movement cards by `unitRole`, `defaultOrderNumber`, `updatedAt`
- combat cards by `role`, `defaultOrderNumber`, `updatedAt`
- action cards by `role`, unique `movementCardId`, unique `combatCardId`, `updatedAt`
- commander cards by `name`, `faction`, `updatedAt`
- commander modes by `commanderCardId`, `mode`
- rule filters by `type`, `key`, `label`
- movement filters by `movementCardId`, `movementCardId + profile + sortOrder`
- movement filter actions by `movementFilterId`, `movementFilterId + sortOrder`
- combat-card rule-filter links by `combatCardId`, `ruleFilterId`, `combatCardId + filterGroup + sortOrder`
- commander-mode rule-filter links by `commanderModeId`, `ruleFilterId`, `commanderModeId + filterGroup + sortOrder`
- decks by `name`, `updatedAt`, `lastUsedAt`
- Order Cards by `deckId`, unique `deckId + orderNumber`, and `updatedAt`
- deck-card links by `deckId`, `cardId`, `deckId + sortOrder`
- deck movement/combat pairs by `deckId`, `movementCardId`, `combatCardId`, `deckId + movementOrderNumber`
- rules by `trigger`, `priority`, `updatedAt`
- link table by `cardId`, `ruleId`

## 7.3 DTO Modeling Guidance
- Store Movement and Combat cards independently so they can be authored and reused separately.
- Store Action Cards as role-grouped aggregates that reference their Movement and Combat side records. Use ordered deck-card links for deck membership without converting existing deck pair records.
- Store Order Cards as deck-owned records with inline text segments and ordered embedded filter arrays; each embedded movement filter references existing Movement Rule Filters by ID. The deck stores the active Order Card workspace ID.
- Store Commander Modes separately from Commander Cards so one commander can expose many modes without duplicating name/faction data.
- Store Rule Filters in their own table and reference them through ordered join records rather than duplicating rule text inside cards.
- The commander workspace stores cards and modes in IndexedDB. Deck records hold ordered saved commander IDs and the current workspace ID; legacy `commanderCardId` records are treated as saved cards without a schema migration. Drafts are persisted locally but must be added to the deck before switching. Its mode filter arrays accept filter IDs for library entries and retain legacy text entries.
- Commander portraits use stable references to bundled assets or locally stored uploaded blobs. Uploaded originals live in the `portraits` store and can be reused; the commander stores its own crop rectangle. Portrait uploads and commander changes are committed together through the serialized save queue. Old commander records need no portrait migration.
- Commander orders and support orders remain arrays for compatibility. The editor displays existing entries joined by commas and saves an edited input as a single entry (or an empty array when cleared).
- Rule Filters may name an Aces icon from `src/assets/aces_icons/`; a null icon means the label is displayed without one. Existing filter labels and IDs remain unchanged when icons are added.
- Use separate ordered join DTOs for each owner/group combination so movement profiles and commander target groups remain explicit and queryable.
- Use Rule Filter `type` as a validation guard so movement profiles cannot accidentally consume combat filters and vice versa.
- Treat card-level order numbers as **defaults/templates**.
- Treat deck pair order numbers as **deck-instance values** so reused cards can participate in different decks without mutation.

## 7.4 Repository Pattern
- Application layer calls repository interfaces.
- Infrastructure layer implements IndexedDB details and migrations.
- Domain/application never depend on IndexedDB APIs directly.

## 7.5 Versioning and Migrations
- Maintain explicit schema versions.
- Forward migrations must be deterministic and idempotent.
- Never silently drop data on migration failure; surface actionable errors.

---

## 8. PWA/Offline-First Behavior
- Card/deck CRUD and evaluation must operate without network.
- Production builds cache the application shell and bundled portrait catalog for offline use after installation. The portrait catalog currently requires approximately 75 MB of browser cache; installation errors are surfaced. User-uploaded files remain in IndexedDB and are never transmitted.
- External integration features are additive and optional.
- Queue/sync behavior for integration workflows should be explicit and user-visible.

---

## 9. Third-Party Integration Boundary (MekBay and others)
- Define adapter interface in application/domain terms (not provider DTOs).
- Map internal entities to external payloads in infrastructure adapters only.
- Keep simulation launch/readback flows behind use cases:
  - export deck/rules
  - start simulation
  - ingest simulation results

---

## 10. Recommended Scaffolding (Review First)
Proposed structure for your approval before implementation:

```text
src/
  domain/
    entities/
    value-objects/
    rules/
  application/
    use-cases/
    services/
    selectors/
  infrastructure/
    indexeddb/
      schema/
      repositories/
      dto/
    integrations/
      mekbay/
  rules-engine/
    evaluator/
    resolver/
    effects/
    tracing/
  ui/
    atoms/
    molecules/
    organisms/
    templates/
    pages/
  composables/
    selectors/
  router/
```

---

## 11. Alignment Reference
Role boundaries and interaction ownership are defined in [Agents.md](./Agents.md).
UI/UX styling and interaction-mode conventions are defined in [design.md](./design.md).

## 12. Testing rules
1. Never validate text content such as labels unless that test is to validate that text content was inserted correctly.
2. Only select based on classes when no other selectors are available. Its always preferable to select on less mutable things such as dom structure or data-test-id property.