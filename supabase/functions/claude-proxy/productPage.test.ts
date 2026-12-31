import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { distinctiveWords, isPublicHttpsUrl, loadImage, loadProductPage, parseProductPage } from './productPage.ts'

const PAGE = 'https://shop.ch/wein/1'
const ld = (data: unknown) => `<script type="application/ld+json">${JSON.stringify(data)}</script>`

describe('isPublicHttpsUrl', () => {
  it.each(['https://shop.ch/a', 'https://www.shop.co.uk/a?b=1'])('accepts %s', (url) => {
    expect(isPublicHttpsUrl(url)).toBe(true)
  })

  it.each([
    'http://shop.ch',
    'https://localhost/a',
    'https://127.0.0.1/a',
    'https://2130706433/a',
    'https://0x7f.1/a',
    'https://[::1]/a',
    'https://169.254.169.254/latest',
    'https://db.internal/a',
    'https://printer.local/a',
    'https://shop.ch:8443/a',
    'https://user:pw@shop.ch/a',
    'file:///etc/passwd',
    'nonsense',
  ])('rejects %s', (url) => {
    expect(isPublicHttpsUrl(url)).toBe(false)
  })
})

it.each([
  ['Viña Vik Winery La Piu Belle', 'Viña Vik Winery', ['piu', 'belle']],
  ['Viña Vik Winery VIK', 'Viña Vik Winery', ['vina', 'vik', 'winery']],
  ['Barolo Rocche 2020', null, ['barolo', 'rocche']],
])('tells %s apart by its own words', (name, winery, expected) => {
  expect(distinctiveWords(name, winery)).toEqual(expected)
})

describe('parseProductPage', () => {
  it('reads picture and price from the product data', () => {
    const html = ld({
      '@graph': [{ '@type': 'Product', image: ['/img/bottle.jpg'], offers: { '@type': 'Offer', price: '52.50', priceCurrency: 'chf' } }],
    })
    expect(parseProductPage(html, PAGE)).toEqual({
      imageUrls: ['https://shop.ch/img/bottle.jpg'],
      offers: [{ price: 52.5, currency: 'CHF' }],
    })
  })

  it('falls back to the preview picture and decodes its address', () => {
    const html = `<meta content='https://cdn.shop.ch/b.jpg?w=1&amp;h=2' property='og:image'>`
    expect(parseProductPage(html, PAGE).imageUrls).toEqual(['https://cdn.shop.ch/b.jpg?w=1&h=2'])
  })

  it('skips logos and survives broken product data', () => {
    const html = `<script type="application/ld+json">{oops</script><meta property="og:image" content="/logo.png">`
    expect(parseProductPage(html, PAGE)).toEqual({ imageUrls: [], offers: [] })
  })

  it('adds pictures that mention the wine, also when they load lazily', () => {
    const html = `<meta property="og:image" content="/mood.jpg">
      <img src="data:image/gif;base64,R0" data-src="/x/la-piu-belle-2011.png" alt="">
      <img src="/7.jpg" alt="VIK La Più Belle"><img src="/other.jpg" alt="Milla Cala">`
    expect(parseProductPage(html, PAGE, ['piu', 'belle']).imageUrls).toEqual([
      'https://shop.ch/mood.jpg',
      'https://shop.ch/x/la-piu-belle-2011.png',
      'https://shop.ch/7.jpg',
    ])
  })

  it('reads a price from microdata', () => {
    const html = '<meta itemprop="price" content="59.50"><meta itemprop="priceCurrency" content="CHF">'
    expect(parseProductPage(html, PAGE).offers).toEqual([{ price: 59.5, currency: 'CHF' }])
  })

  it('never returns a private address as picture', () => {
    expect(parseProductPage('<meta property="og:image" content="https://10.0.0.1/x.jpg">', PAGE).imageUrls).toEqual([])
  })
})

describe('loading', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })
  const image = (size: number, type = 'image/jpeg') =>
    new Response(new Uint8Array(size), { headers: { 'content-type': type } })

  it('does not follow a redirect to a private host', async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(null, { status: 302, headers: { location: 'https://169.254.169.254/' } }),
    )
    expect(await loadProductPage(PAGE, fetchFn)).toBeNull()
    expect(fetchFn).toHaveBeenCalledTimes(1)
  })

  it('returns null instead of failing when a shop blocks or breaks', async () => {
    expect(await loadProductPage(PAGE, vi.fn<typeof fetch>().mockResolvedValue(new Response('', { status: 403 })))).toBeNull()
    expect(await loadProductPage(PAGE, vi.fn<typeof fetch>().mockRejectedValue(new Error('down')))).toBeNull()
  })

  it('loads a picture as base64', async () => {
    const loaded = await loadImage(PAGE, vi.fn<typeof fetch>().mockResolvedValue(image(5000)))
    expect(loaded?.mediaType).toBe('image/jpeg')
    expect(atob(loaded?.base64 ?? '')).toHaveLength(5000)
  })

  it.each([
    ['too large', image(5 * 1024 * 1024)],
    ['a tracking pixel', image(43)],
    ['not a picture', image(5000, 'text/html')],
    ['svg', image(5000, 'image/svg+xml')],
  ])('refuses a file that is %s', async (_, response) => {
    expect(await loadImage(PAGE, vi.fn<typeof fetch>().mockResolvedValue(response))).toBeNull()
  })
})
