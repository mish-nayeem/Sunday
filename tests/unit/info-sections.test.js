import { describe, expect, it } from 'vitest'
import { cleanFolds, DEFAULT_FOLDS, foldsOf } from '../../src/lib/infoSections.js'

describe('product page folds', () => {
  it('a product with none set shows the usual three', () => {
    expect(foldsOf({})).toEqual(DEFAULT_FOLDS)
    expect(foldsOf({ info_sections: null })).toEqual(DEFAULT_FOLDS)
    expect(foldsOf({ info_sections: [] })).toEqual(DEFAULT_FOLDS)
  })

  it('its own folds, in order, a missing title filled in, empty own folds left out', () => {
    const folds = foldsOf({ info_sections: [
      { kind: 'text', title: 'Fabric & care', body: 'Cold wash.' },
      { kind: 'look', title: '' },
      { kind: 'text', title: 'Empty', body: '  ' },
      { kind: 'nonsense', title: 'x' },
      { kind: 'sizing', title: 'Fit' },
    ] })
    expect(folds.map((f) => [f.kind, f.title])).toEqual([['text', 'Fabric & care'], ['look', 'Shop the look'], ['sizing', 'Fit']])
  })

  it('saving the usual three as they come stores nothing; anything else stores the list', () => {
    expect(cleanFolds(DEFAULT_FOLDS)).toBeNull()
    expect(cleanFolds([])).toBeNull()
    expect(cleanFolds([DEFAULT_FOLDS[1], DEFAULT_FOLDS[0], DEFAULT_FOLDS[2]])).toHaveLength(3)
    expect(cleanFolds([{ kind: 'details', title: 'About it' }, DEFAULT_FOLDS[1], DEFAULT_FOLDS[2]])[0]).toEqual({ kind: 'details', title: 'About it', body: '' })
  })

  it('an own fold needs a title and text; a fold kind goes in once', () => {
    expect(cleanFolds([
      { kind: 'text', title: ' Fabric ', body: ' Linen. ' },
      { kind: 'text', title: '', body: 'no title' },
      { kind: 'sizing' }, { kind: 'sizing' },
    ])).toEqual([{ kind: 'text', title: 'Fabric', body: 'Linen.' }, { kind: 'sizing', title: 'Sizing', body: '' }])
  })
})
