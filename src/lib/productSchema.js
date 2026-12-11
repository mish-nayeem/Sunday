import { DELIVERY } from './catalog.js';

// A product page's structured data for Google (schema.org Product), what it
// needs for product results and merchant listings: the page's own address,
// the price and stock, new condition, delivery across Bangladesh and the
// exchange policy. Kept here so a unit test can check it.
//
// Delivery: Tk 80 in Dhaka (BD-13), Tk 150 anywhere else in Bangladesh.
// Exchanges, not cash refunds, asked within 3 days of delivery through the
// Return & Exchange Portal; the policy is at /support/exchange; the customer
// pays the second parcel's delivery unless the mistake was ours.
export const EXCHANGE_DAYS = 3;

const shipping = (region, rate) => ({
  '@type': 'OfferShippingDetails',
  shippingRate: { '@type': 'MonetaryAmount', value: rate, currency: 'BDT' },
  shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'BD', ...(region ? { addressRegion: region } : {}) },
});

export function productSchema(product, { origin, soldOut = false } = {}) {
  const url = `${origin}/product/${encodeURIComponent(product.id)}`;
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    '@id': url,
    url,
    sku: String(product.sku || product.id),
    name: product.name,
    description: product.description,
    image: product.images,
    brand: { '@type': 'Brand', name: 'SUNDAY' },
    offers: {
      '@type': 'Offer',
      url,
      price: product.price,
      priceCurrency: 'BDT',
      itemCondition: 'https://schema.org/NewCondition',
      availability: soldOut ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock',
      shippingDetails: [shipping('BD-13', DELIVERY.insideDhaka), shipping(null, DELIVERY.outsideDhaka)],
      hasMerchantReturnPolicy: {
        '@type': 'MerchantReturnPolicy',
        applicableCountry: 'BD',
        returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
        merchantReturnDays: EXCHANGE_DAYS,
        refundType: 'https://schema.org/ExchangeRefund',
        returnFees: 'https://schema.org/ReturnFeesCustomerResponsibility',
        merchantReturnLink: `${origin}/support/exchange`,
      },
    },
  };
}
