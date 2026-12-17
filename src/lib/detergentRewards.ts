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

export function appendDetergentRewardLines<T extends { name: string; quantity?: number; unitPrice?: number; total: number; description?: string }>(
  lineItems: T[],
  serviceTotal: number,
): T[] {
  const existing = new Set(lineItems.map((item) => String(item.name ?? '').trim().toLowerCase()));
  const gifts = getDetergentRewardItems(serviceTotal)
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
