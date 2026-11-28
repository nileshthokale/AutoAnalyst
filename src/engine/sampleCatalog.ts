export type SampleDatasetId = 'ecommerce' | 'food_delivery' | 'banking';

export interface SampleDatasetMeta {
  id: SampleDatasetId;
  title: string;
  subtitle: string;
  industry: string;
  rowCountLabel: string;
  columnCountLabel: string;
  highlights: string;
}

/**
 * Lightweight metadata-only catalog rendered on the landing page.
 * Heavy dataset generators live in src/engine/samples.ts and are lazy-loaded only on click.
 */
export const SAMPLE_CATALOG: SampleDatasetMeta[] = [
  {
    id: 'ecommerce',
    title: 'E-Commerce Orders',
    subtitle: 'Amazon / Flipkart style retail orders with ₹ pricing, discounts, cities & returns',
    industry: 'E-Commerce',
    rowCountLabel: '260 rows',
    columnCountLabel: '13 columns',
    highlights: 'Mixed dates · ₹ commas · 4 duplicates · Mega-sale spike',
  },
  {
    id: 'food_delivery',
    title: 'Food Delivery Orders',
    subtitle: 'Zomato / Swiggy style orders with delivery minutes, distance, ratings & veg/non-veg',
    industry: 'Food Delivery',
    rowCountLabel: '253 rows',
    columnCountLabel: '11 columns',
    highlights: 'Delivery time vs rating drop · 1–5★ ratings · Peak match day',
  },
  {
    id: 'banking',
    title: 'Banking Transactions',
    subtitle: 'Fictional HDFC / Axis retail accounts, balances, loans, interest % & credit tiers',
    industry: 'Banking',
    rowCountLabel: '243 rows',
    columnCountLabel: '11 columns',
    highlights: 'Lakh/Crore balances · Ordered credit tiers · Quarter-end surge',
  },
];
