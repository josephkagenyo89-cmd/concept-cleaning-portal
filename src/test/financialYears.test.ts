import { describe, expect, it } from 'vitest';
import { getFinancialYears } from '@/lib/financialYears';

describe('getFinancialYears', () => {
  it('returns unique years in descending order, including years beyond the original fixed list', () => {
    expect(getFinancialYears(['2025-01-01', '2027-01-01', '2026-12-31', '2027-06-01']))
      .toEqual(['2027', '2026', '2025']);
  });

  it('ignores missing and malformed dates', () => {
    expect(getFinancialYears([null, undefined, '', 'not-a-date', '2027-01-01']))
      .toEqual(['2027']);
  });

  it('returns an empty list when no valid dates exist', () => {
    expect(getFinancialYears([])).toEqual([]);
  });
});
