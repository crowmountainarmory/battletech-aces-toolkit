import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createServer } from 'vite'

let server
let createActionCardDraft
let validateActionCardDetails
let updateActionCardRole
let updateActionCardOrderNumber
let moveActionCardMovementFilter
let resolveActionCardConditionFilter

before(async () => {
  server = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' })
  ;({ createActionCardDraft, validateActionCardDetails, updateActionCardRole, updateActionCardOrderNumber, moveActionCardMovementFilter, resolveActionCardConditionFilter } = await server.ssrLoadModule('/src/application/actionCards.ts'))
})

after(async () => {
  await server?.close()
})

function draft(role = '  Heavy   Brawler  ') {
  let nextId = 0
  return createActionCardDraft(role, () => `id-${++nextId}`, '2026-01-01T00:00:00.000Z')
}

test('creating a role produces a linked Action Card with three editable movement filters and one combat slot', () => {
  const details = draft()

  assert.equal(details.actionCard.role, 'Heavy Brawler')
  assert.equal(details.movementCard.unitRole, details.actionCard.role)
  assert.equal(details.combatCard.role, details.actionCard.role)
  assert.equal(details.actionCard.movementCardId, details.movementCard.id)
  assert.equal(details.actionCard.combatCardId, details.combatCard.id)
  assert.deepEqual(details.movementFilters.map(({ profile }) => profile), ['aggressive', 'balanced', 'cautious'])
  assert.deepEqual(details.movementFilters.map(({ targetFilterIds, condition }) => [targetFilterIds, condition]), [
    [[], null],
    [[], null],
    [[], null],
  ])
  assert.ok(details.movementFilters.every((filter) => !Object.hasOwn(filter, 'movementType')))
  assert.equal(Object.hasOwn(details.movementFilters[0], 'label'), false)
  assert.deepEqual(details.combatFilterIds, [])
  assert.deepEqual(details.combatCard.overheat, [])
  assert.deepEqual(details.movementFilterActions, {
    'id-4': [],
    'id-5': [],
    'id-6': [],
  })

  assert.equal(validateActionCardDetails(details).movementFilters.length, 3)
})

test('movement target filters allow at most two distinct references', () => {
  const details = draft()
  details.movementFilters[0].targetFilterIds = ['first', 'second']
  assert.deepEqual(validateActionCardDetails(details).movementFilters[0].targetFilterIds, ['first', 'second'])
  details.movementFilters[0].targetFilterIds = ['first', 'second', 'third']
  assert.throws(() => validateActionCardDetails(details), /at most two/i)
  details.movementFilters[0].targetFilterIds = ['first', 'first']
  assert.throws(() => validateActionCardDetails(details), /unique/i)
  details.movementFilters[0].targetFilterIds = ['']
  assert.throws(() => validateActionCardDetails(details), /target filter/i)
})

test('combat filters allow up to five distinct references in order', () => {
  const details = draft()
  details.combatFilterIds = ['a', 'b', 'c', 'd', 'e']
  assert.deepEqual(validateActionCardDetails(details).combatFilterIds, ['a', 'b', 'c', 'd', 'e'])
  details.combatFilterIds = ['a', 'b', 'c', 'd', 'e', 'f']
  assert.throws(() => validateActionCardDetails(details), /at most five/i)
  details.combatFilterIds = ['a', 'a']
  assert.throws(() => validateActionCardDetails(details), /unique/i)
  details.combatFilterIds = ['']
  assert.throws(() => validateActionCardDetails(details), /combat filters/i)
})

test('movement filters must remain between one and four and retain continuous ordering', () => {
  const details = draft()
  assert.doesNotThrow(() => validateActionCardDetails({
    ...details,
    movementFilters: [details.movementFilters[0]],
  }))
  assert.doesNotThrow(() => validateActionCardDetails({
    ...details,
    movementFilters: [
      ...details.movementFilters,
      { ...details.movementFilters[0], id: 'fourth-filter', sortOrder: 3 },
    ],
  }))
  assert.throws(() => validateActionCardDetails({ ...details, movementFilters: [] }), /between one and four/i)
  assert.throws(() => validateActionCardDetails({
    ...details,
    movementFilters: [...details.movementFilters, { ...details.movementFilters[0], id: 'fifth-filter', sortOrder: 3 }, { ...details.movementFilters[0], id: 'sixth-filter', sortOrder: 4 }],
  }), /between one and four/i)
  assert.throws(() => validateActionCardDetails({
    ...details,
    movementFilters: [details.movementFilters[1], details.movementFilters[0], details.movementFilters[2]],
  }), /continuous order/i)
})

test('movement filter profiles accept user-defined names', () => {
  const details = draft()
  const renamed = {
    ...details,
    movementFilters: details.movementFilters.map((filter, index) =>
      index === 0 ? { ...filter, profile: 'Fast advance' } : filter),
  }

  assert.equal(validateActionCardDetails(renamed).movementFilters[0].profile, 'Fast advance')
  assert.throws(() => validateActionCardDetails({
    ...details,
    movementFilters: details.movementFilters.map((filter, index) =>
      index === 0 ? { ...filter, profile: null } : filter),
  }), /profile name must be a string/i)
})

test('movement conditions accept available Rule Filters and reject stale card filters', () => {
  const filters = [
    { id: 'movement-filter', type: 'movement', label: 'In Range', iconName: 'in_range' },
    { id: 'combat-filter', type: 'combat', label: 'Highest Armor', iconName: null },
    { id: 'card-movement-filter', type: 'movement', label: 'Bracket Any', iconName: 'range_bracket' },
  ]
  const groups = {
    'movement-group': ['card-movement-filter'],
    'combat-group': ['combat-filter'],
  }

  assert.deepEqual(resolveActionCardConditionFilter(
    JSON.stringify({ kind: 'library', filterId: 'movement-filter' }),
    groups,
    filters,
  ), { type: 'filter', filterId: 'movement-filter', label: 'In Range', iconName: 'in_range' })
  assert.deepEqual(resolveActionCardConditionFilter(
    JSON.stringify({ kind: 'library', filterId: 'combat-filter' }),
    groups,
    filters,
  ), { type: 'filter', filterId: 'combat-filter', label: 'Highest Armor', iconName: null })
  assert.deepEqual(resolveActionCardConditionFilter(
    JSON.stringify({ kind: 'card', field: 'movement-group', index: 0, value: 'card-movement-filter' }),
    groups,
    filters,
  ), { type: 'filter', filterId: 'card-movement-filter', label: 'Bracket Any', iconName: 'range_bracket' })
  assert.throws(() => resolveActionCardConditionFilter(
    JSON.stringify({ kind: 'card', field: 'movement-group', index: 0, value: 'stale-filter' }),
    groups,
    filters,
  ), /filter changed/i)
})

test('role values stay consistent across the aggregate and both side records', () => {
  const details = draft()
  assert.throws(() => validateActionCardDetails({
    ...details,
    combatCard: { ...details.combatCard, role: 'Striker' },
  }), /combat side does not match/i)
  assert.throws(() => createActionCardDraft('  '), /role is required/i)
})

test('editing the role on either face updates the shared Action Card role', () => {
  const details = draft()
  const updated = updateActionCardRole(details, 'Striker')

  assert.equal(updated.actionCard.role, 'Striker')
  assert.equal(updated.movementCard.unitRole, 'Striker')
  assert.equal(updated.combatCard.role, 'Striker')
  assert.equal(details.actionCard.role, 'Heavy Brawler')
})

test('movement order changes sync the combat number only when it is not dirty', () => {
  const details = draft()
  const synchronized = updateActionCardOrderNumber(details, 'movement', 7, true)
  assert.equal(synchronized.movementCard.defaultOrderNumber, 7)
  assert.equal(synchronized.combatCard.defaultOrderNumber, 7)

  const independent = updateActionCardOrderNumber(details, 'movement', 7, false)
  assert.equal(independent.movementCard.defaultOrderNumber, 7)
  assert.equal(independent.combatCard.defaultOrderNumber, 1)

  const combatOnly = updateActionCardOrderNumber(details, 'combat', 9)
  assert.equal(combatOnly.movementCard.defaultOrderNumber, 1)
  assert.equal(combatOnly.combatCard.defaultOrderNumber, 9)
})

test('moving a movement filter updates order without changing its action group', () => {
  const details = draft()
  const firstFilterId = details.movementFilters[0].id
  const secondFilterId = details.movementFilters[1].id
  const withActions = {
    ...details,
    movementFilterActions: {
      ...details.movementFilterActions,
      [firstFilterId]: ['rule-1'],
      [secondFilterId]: ['rule-2'],
    },
  }
  const moved = moveActionCardMovementFilter(withActions, 2, 0)

  assert.deepEqual(moved.movementFilters.map(({ profile, sortOrder }) => [profile, sortOrder]), [
    ['cautious', 0],
    ['aggressive', 1],
    ['balanced', 2],
  ])
  assert.deepEqual(moved.movementFilterActions, withActions.movementFilterActions)
  assert.deepEqual(withActions.movementFilters.map(({ profile }) => profile), ['aggressive', 'balanced', 'cautious'])
  assert.throws(() => moveActionCardMovementFilter(withActions, -1, 0), /position changed/i)
  assert.throws(() => moveActionCardMovementFilter(withActions, 0, 3), /position changed/i)
})

test('overheat uses an ordered list capped at four entries', () => {
  const details = draft()
  assert.doesNotThrow(() => validateActionCardDetails({
    ...details,
    combatCard: { ...details.combatCard, overheat: ['one', 'two', 'three', 'four'] },
  }))
  assert.throws(() => validateActionCardDetails({
    ...details,
    combatCard: { ...details.combatCard, overheat: ['one', 'two', 'three', 'four', 'five'] },
  }), /at most four/i)
})

test('movement rule-filter groups use unique entries and the commander group limit', () => {
  const details = draft()
  const filterId = details.movementFilters[0].id
  assert.doesNotThrow(() => validateActionCardDetails({
    ...details,
    movementFilterActions: { ...details.movementFilterActions, [filterId]: ['a', 'b', 'c', 'd', 'e', 'f'] },
  }))
  assert.throws(() => validateActionCardDetails({
    ...details,
    movementFilterActions: { ...details.movementFilterActions, [filterId]: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] },
  }), /at most six/i)
  assert.throws(() => validateActionCardDetails({
    ...details,
    movementFilterActions: { ...details.movementFilterActions, [filterId]: ['a', 'a'] },
  }), /must be unique/i)
})
