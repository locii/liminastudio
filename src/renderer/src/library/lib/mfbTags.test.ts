import { describe, expect, it } from 'vitest'
import { reconcileTags, userTagsOnly } from './mfbTags'

describe('user tags', () => {
  it('survive a new match', () => {
    expect(reconcileTags(['Calm', 'mine'], ['Calm'], ['Intense']).tags).toEqual(['Intense', 'mine'])
  })
  it('survive removing a match', () => {
    expect(userTagsOnly(['Calm', 'mine'], ['Calm'])).toEqual(['mine'])
  })
  it('cannot be told apart without a snapshot', () => {
    expect(userTagsOnly(['Calm', 'mine'], undefined)).toEqual([])
  })
})
