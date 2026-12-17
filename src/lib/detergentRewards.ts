export interface DetergentReward {
  threshold: number;
  items: string[];
}

const REWARD_TIERS: DetergentReward[] = [
  { threshold: 15000, items: ['5L Multipurpose detergent', '2L Toilet cleaner', '5L Stain remover'] },
  { threshold: 10000, items: ['5L Multipurpose detergent', '2L Toilet cleaner'] },
  { threshold: 7000, items: ['5L Multipurpose detergent'] },
];

export function getDetergentRewardItems(serviceTotal: number): string[] {
  const amount = Number(serviceTotal);
  if (!Number.isFinite(amount) || amount < 7000) return [];
  return REWARD_TIERS.find((tier) => amount >= tier.threshold)?.items ?? [];
}

const NON_SERVICE_FEE = /\\b(transport(?:ation)?|travel|delivery|call[- ]?out|mobilization|fuel|parking|admin(?:istration)? fee|service fee|other fee|surcharge)\\b/i;

export function getDetergentRewardEligibleTotal(
  lineItems: Array<{ name?: string; quantity?: number; unitPrice?: number; total?: number }>,
  finalTotal: number,
): number {
  const rows = lineItems.map((item) => {
    const lineTotal = Number(item.total);
    const amount = Number.isFinite(lineTotal)
      ? Math.max(0, lineTotal)
      : Math.max(0, Number(item.quantity || 1) * Number(item.unitPrice || 0));
    return { name: String(item.name ?? ''), amount };
  });
  const grossAll = rows.reduce((sum, row) => sum + row.amount, 0);
  const grossServices = rows
    .filter((row) => !NON_SERVICE_FEE.test(row.name))
    .reduce((sum, row) => sum + row.amount, 0);
  if (grossAll <= 0 || grossServices >= grossAll) return Math.max(0, Number(finalTotal) || 0);
  // Allocate any overall discount proportionally so non-service fees never unlock gifts.
  return Math.max(0, (Number(finalTotal) || 0) * grossServices / grossAll);
}

export function appendDetergentRewardLines<T extends { name: string; quantity?: number; unitPrice?: number; total: number; description?: string }>(
  lineItems: T[],
  finalTotal: number,
): T[] {
  const existing = new Set(lineItems.map((item) => String(item.name ?? '').trim().toLowerCase()));
  const eligibleTotal = getDetergentRewardEligibleTotal(lineItems, finalTotal);
  const gifts = getDetergentRewardItems(eligibleTotal)
    .filter((gift) => !existing.has(gift.toLowerCase()))
    .map((gift) => ({
      name: gift,
      description: 'Complimentary detergent gift — FREE (KES 0)',
      quantity: 1,
      unitPrice: 0,
      total: 0,
    } as T));
  return [...lineItems, ...gifts];
}
