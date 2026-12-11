// Search: the sitemap's shop pages, each page's title, and a product's
// structured data.
import { describe, it, expect } from 'vitest'
import { shopPages } from '../../worker/index.js'
import { shopMeta } from '../../src/lib/pageMeta.js'
import { productSchema, EXCHANGE_DAYS } from '../../src/lib/productSchema.js'
import { DELIVERY } from '../../src/lib/catalog.js'

describe('sitemap — the shop pages products sit on', () => {
  it('sections, categories and drops with a product, each once', () => {
    const pages = shopPages([
      { category: 'full_sleeve_shirts', drop_name: 'Summer Drop' },
      { category: 'jeans', drop_name: 'Summer Drop' },
      { category: 'polo', drop_name: null },
    ])
    expect(pages).toEqual([
      // Sections in the menu's order.
      '/shop?category=shirt',
      '/shop?category=polo',
      '/shop?category=pant',
      '/shop?type=full_sleeve_shirts',
      '/shop?type=jeans',
      // polo is the whole Polos section: listed once, as the section.
      '/shop?drop=Summer%20Drop',
    ])
  })

  it('no products, no shop pages', () => {
    expect(shopPages([])).toEqual([])
    expect(shopPages(null)).toEqual([])
  })
})

describe('shop titles', () => {
  it('a section and a product category by their own names', () => {
    expect(shopMeta('?category=pant').title).toBe('Trousers for men')
    expect(shopMeta('?type=jeans').title).toBe('Jeans for men')
    expect(shopMeta('?type=leather_bags').title).toBe('Leather Bags for men')
    expect(shopMeta('?drop=Summer+Drop').title).toBe('Summer Drop')
  })
})

describe('product structured data', () => {
  const p = { id: 'abc-1', name: 'Linen Shirt', description: 'Soft.', images: ['https://x/1.jpg'], price: 1900 }

  it('its own address, new, in stock, in taka', () => {
    const s = productSchema(p, { origin: 'https://sundayclothin.com' })
    expect(s.url).toBe('https://sundayclothin.com/product/abc-1')
    expect(s.sku).toBe('abc-1')
    expect(s.offers).toMatchObject({ url: s.url, price: 1900, priceCurrency: 'BDT', itemCondition: 'https://schema.org/NewCondition', availability: 'https://schema.org/InStock' })
    expect(productSchema(p, { origin: 'https://sundayclothin.com', soldOut: true }).offers.availability).toBe('https://schema.org/OutOfStock')
  })

  it('delivery as checkout charges it, and the exchange policy', () => {
    const { shippingDetails, hasMerchantReturnPolicy } = productSchema(p, { origin: 'https://sundayclothin.com' }).offers
    expect(shippingDetails.map((d) => [d.shippingDestination.addressRegion || 'BD', d.shippingRate.value])).toEqual([['BD-13', DELIVERY.insideDhaka], ['BD', DELIVERY.outsideDhaka]])
    expect(hasMerchantReturnPolicy).toMatchObject({ merchantReturnDays: EXCHANGE_DAYS, refundType: 'https://schema.org/ExchangeRefund', merchantReturnLink: 'https://sundayclothin.com/support/exchange' })
  })
})
