export function getFinancialYears(dates: Array<string | null | undefined>): string[] {
  return Array.from(new Set(
    dates
      .filter((date): date is string => typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date))
      .map(date => date.slice(0, 4)),
  )).sort((a, b) => b.localeCompare(a));
}
