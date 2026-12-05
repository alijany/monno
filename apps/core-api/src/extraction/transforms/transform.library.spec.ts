import { applyTransforms } from './transform.library';

/**
 * Amounts and dates against literals worked out by hand, never against the
 * transform's own output: the validation comparator runs these same
 * transforms, so agreement with it proves nothing about correctness.
 */
describe('transform library', () => {
  const ctx = { pageUrl: 'https://agency.example/tours/a' };
  const price = (value: string | number) =>
    applyTransforms(value, ['parsePrice'], ctx);
  const date = (value: string, calendar: 'jalali' | 'gregorian') =>
    applyTransforms(value, [`parseDate:${calendar}`], ctx);

  describe('parsePrice', () => {
    it.each([
      ['۱۸,۹۸۰,۰۰۰ تومان', 18_980_000],
      ['از ۲۱٬۵۰۰٬۰۰۰ تومان', 21_500_000],
      ['٤٥٠٬٠٠٠ ريال', 450_000],
      ['۱۲،۵۰۰،۰۰۰ تومان', 12_500_000],
      ['18980000', 18_980_000],
      ['12.500.000 تومان', 12_500_000],
      ['$1,234.56', 1234.56],
      ['USD 1234.5', 1234.5],
      ['۱۲۳۴٫۵۶ دلار', 1234.56],
      ['AED 7,450', 7450],
      ['€2,150.00', 2150],
      [125_000_000, 125_000_000],
    ])('reads %p as %p', (input, expected) => {
      expect(price(input)).toBe(expected);
    });

    it.each([
      ['a range', 'از ۳۲,۰۰۰,۰۰۰ تا ۳۸,۰۰۰,۰۰۰ تومان'],
      ['a hyphenated range', '$1,200 - $1,500'],
      ['two numbers', 'برای ۲ نفر ۲۵,۰۰۰,۰۰۰ تومان'],
      ['comma decimal', '12,50 €'],
      ['dot-grouped comma decimal', '€1.890,00'],
      ['a lone dot group', '12.500 تومان'],
      ['misplaced grouping', '1,23,456'],
      ['space-grouped digits', '12 500 000'],
      ['a scale word', '۱۸ میلیون تومان'],
      ['thousand toman', '۱۸,۹۸۰ هزار تومان'],
      ['no digits', 'تماس بگیرید'],
      ['zero', '0'],
      ['a negative number', -5],
    ])('refuses %s', (_label, input) => {
      expect(price(input)).toBeNull();
    });
  });

  describe('detectCurrency', () => {
    const currency = (value: string) =>
      applyTransforms(value, ['detectCurrency'], ctx);

    it.each([
      ['۱۸,۹۸۰,۰۰۰ تومان', 'IRT'],
      ['200 دلار + نرخ پرواز', 'USD'],
      // Mixed price: the main amount's currency is the one written first.
      ['990 دلار + 149,900,000 تومان', 'USD'],
      ['149,900,000 تومان + 990 دلار', 'IRT'],
      ['€2,150 + ۵۰,۰۰۰,۰۰۰ تومان', 'EUR'],
    ])('reads %p as %p', (input, expected) => {
      expect(currency(input)).toBe(expected);
    });

    it('refuses text without a currency', () => {
      expect(currency('تماس بگیرید')).toBeNull();
    });
  });

  describe('parseDate', () => {
    it.each([
      ['۱۴۰۵/۰۴/۲۳', '2026-07-14T00:00:00.000Z'],
      ['1405-06-01', '2026-08-23T00:00:00.000Z'],
      ['1405/1/1', '2026-03-21T00:00:00.000Z'],
      // 1403 is a Jalali leap year: 30 Esfand exists.
      ['1403/12/30', '2025-03-20T00:00:00.000Z'],
      ['1405/06/31', '2026-09-22T00:00:00.000Z'],
    ])('reads Jalali %p as %p', (input, expected) => {
      expect(date(input, 'jalali')).toBe(expected);
    });

    it.each([
      ['30 Esfand of a common year', '1404/12/30'],
      ['31 Mehr', '1405/07/31'],
      ['month 13', '1405/13/01'],
      ['day 0', '1405/04/00'],
      ['a Gregorian year', '2026/07/14'],
      ['trailing digits', '1405/04/231'],
    ])('refuses Jalali %s', (_label, input) => {
      expect(date(input, 'jalali')).toBeNull();
    });

    it.each([
      ['2026-09-14', '2026-09-14T00:00:00.000Z'],
      ['2028/02/29', '2028-02-29T00:00:00.000Z'],
      ['2026-12-31', '2026-12-31T00:00:00.000Z'],
    ])('reads Gregorian %p as %p', (input, expected) => {
      expect(date(input, 'gregorian')).toBe(expected);
    });

    it.each([
      ['29 February of a common year', '2027-02-29'],
      ['31 April', '2026-04-31'],
      ['month 13', '2026-13-01'],
      ['a Jalali year', '1405-04-23'],
      ['a day-first date', '14/09/2026'],
    ])('refuses Gregorian %s', (_label, input) => {
      expect(date(input, 'gregorian')).toBeNull();
    });
  });
});
