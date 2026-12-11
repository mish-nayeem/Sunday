import { describe, it, expect } from 'vitest'
import { cardImages } from '../../src/lib/catalog.js'

describe('the photos a shop card shows', () => {
  const images = ['a', 'b', 'c']
  it('every photo when none is picked', () => {
    expect(cardImages({ images })).toEqual(images)
    expect(cardImages({ images, card_images: [] })).toEqual(images)
    expect(cardImages({ images, card_images: null })).toEqual(images)
  })
  it('the picked ones, in the order picked, leaving out removed photos', () => {
    expect(cardImages({ images, card_images: ['c', 'a'] })).toEqual(['c', 'a'])
    expect(cardImages({ images, card_images: ['gone', 'b'] })).toEqual(['b'])
    expect(cardImages({ images, card_images: ['gone'] })).toEqual(images)
  })
})
