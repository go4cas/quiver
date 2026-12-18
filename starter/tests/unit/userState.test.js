import { describe, it, expect } from 'vitest'
import { matchUsers, userState } from '../../src/state/userState.js'

describe('matchUsers', () => {
  const names = (/** @type {string} */ term) => matchUsers(userState.users, term).map((u) => u.name)

  it('returns every member for an empty or blank term', () => {
    expect(names('')).toHaveLength(3)
    expect(names('   ')).toHaveLength(3)
  })

  it('matches name, role and team, ignoring case', () => {
    expect(names('alice')).toEqual(['Alice Nkosi'])
    expect(names('SUPPORT')).toEqual(['Alice Nkosi', 'Bob Jacobs'])
    expect(names('platform')).toEqual(['Charlie Adams'])
  })

  it('returns nothing when no member matches', () => {
    expect(names('zebra')).toEqual([])
  })
})
