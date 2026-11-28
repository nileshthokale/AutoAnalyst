import type { ParsedDataset, RawRow } from './types';

/**
 * Deterministic PRNG (Mulberry32) so sample datasets are reproducible, fast, and realistic.
 */
function createRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickWeighted<T>(rng: () => number, items: { value: T; weight: number }[]): T {
  const total = items.reduce((s, x) => s + x.weight, 0);
  let r = rng() * total;
  for (const item of items) {
    r -= item.weight;
    if (r <= 0) return item.value;
  }
  return items[items.length - 1].value;
}

function formatDateMixed(date: Date, rng: () => number): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  const mode = rng();
  if (mode < 0.55) return `${dd}/${mm}/${yyyy}`; // Indian dd/mm/yyyy
  if (mode < 0.85) return `${yyyy}-${mm}-${dd}`; // ISO
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${dd} ${months[date.getMonth()]} ${yyyy}`;
}

function formatRupeeText(amount: number, rng: () => number): string {
  const rounded = Math.round(amount);
  const str = String(rounded);
  const formatted =
    str.length > 3
      ? `${str.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${str.slice(-3)}`
      : str;
  if (rng() < 0.65) return `₹${formatted}`;
  if (rng() < 0.85) return `Rs. ${formatted}`;
  return formatted;
}

export interface SampleDatasetInfo {
  id: 'ecommerce' | 'food_delivery' | 'banking';
  title: string;
  subtitle: string;
  industry: string;
  rowCountLabel: string;
  columnCountLabel: string;
  highlights: string;
  build: () => ParsedDataset;
}

/**
 * (A) E-Commerce Orders (Amazon/Flipkart style) — 260 rows, Jan–Jun 2026
 */
export function buildEcommerceSample(): ParsedDataset {
  const rng = createRng(4201);
  const columns = [
    'order_id',
    'product',
    'brand',
    'category',
    'price_inr',
    'discount_pct',
    'quantity',
    'order_date',
    'city',
    'pin_code',
    'payment_mode',
    'rating',
    'returned',
  ];

  const catalog: Record<
    string,
    { brand: string; product: string; basePrice: number }[]
  > = {
    Electronics: [
      { brand: 'boAt', product: 'Airdopes 141 Earbuds', basePrice: 1499 },
      { brand: 'Samsung', product: 'Galaxy M35 5G Phone', basePrice: 18999 },
      { brand: 'Sony', product: 'WH-CH720N Headphones', basePrice: 8990 },
      { brand: 'OnePlus', product: 'Nord Buds 3 Pro', basePrice: 3299 },
      { brand: 'Noise', product: 'ColorFit Pro 5 Watch', basePrice: 3999 },
      { brand: 'HP', product: 'Pavilion 15 Laptop', basePrice: 54990 },
    ],
    Fashion: [
      { brand: 'Allen Solly', product: 'Slim Fit Cotton Shirt', basePrice: 1699 },
      { brand: 'Nike', product: 'Downshifter Running Shoes', basePrice: 4295 },
      { brand: 'Levi’s', product: '511 Tapered Jeans', basePrice: 2799 },
      { brand: 'Biba', product: 'Embroidered Kurta Set', basePrice: 2499 },
    ],
    'Home & Kitchen': [
      { brand: 'Philips', product: 'Air Fryer 4.1L', basePrice: 7495 },
      { brand: 'Prestige', product: 'Induction Cooktop', basePrice: 2890 },
      { brand: 'Milton', product: 'Thermosteel Flask 1L', basePrice: 1099 },
    ],
    Beauty: [
      { brand: 'Minimalist', product: 'Niacinamide Serum', basePrice: 599 },
      { brand: 'Lakmé', product: 'Matte Cushion Compact', basePrice: 850 },
    ],
  };

  const cities = [
    { value: { name: 'Bengaluru', pin: '560034', priceBoost: 1.32 }, weight: 30 },
    { value: { name: 'Mumbai', pin: '400051', priceBoost: 1.18 }, weight: 25 },
    { value: { name: 'Delhi NCR', pin: '110019', priceBoost: 1.05 }, weight: 20 },
    { value: { name: 'Hyderabad', pin: '500081', priceBoost: 0.96 }, weight: 12 },
    { value: { name: 'Pune', pin: '411045', priceBoost: 0.85 }, weight: 8 },
    { value: { name: 'Jaipur', pin: '302018', priceBoost: 0.68 }, weight: 5 },
  ];

  const payments = [
    { value: 'UPI', weight: 48 },
    { value: 'Credit Card', weight: 24 },
    { value: 'Cash on Delivery', weight: 16 },
    { value: 'Debit Card', weight: 8 },
    { value: 'Net Banking', weight: 4 },
  ];

  const rows: RawRow[] = [];
  const totalOrders = 256;

  // Build Jan–Jun 2026 orders with rising trend in June (+24% over May) and one mega-sale day (15 Jun)
  for (let i = 0; i < totalOrders; i++) {
    // Distribute months: slightly higher volume in Jun 2026 so period comparison shows clear growth
    const monthRoll = rng();
    let monthIdx = 0;
    if (monthRoll < 0.14) monthIdx = 0; // Jan
    else if (monthRoll < 0.28) monthIdx = 1; // Feb
    else if (monthRoll < 0.43) monthIdx = 2; // Mar
    else if (monthRoll < 0.58) monthIdx = 3; // Apr
    else if (monthRoll < 0.75) monthIdx = 4; // May
    else monthIdx = 5; // Jun (25% of orders!)

    // Make 8 orders fall on 14 Jun 2026 (Mid-Year Mega Sale anomaly day)
    const isSaleDay = i >= 240 && i < 248;
    const day = isSaleDay ? 14 : 1 + Math.floor(rng() * 27);
    const date = new Date(2026, isSaleDay ? 5 : monthIdx, day);

    // Electronics dominates (>46% share)
    const category = pickWeighted(rng, [
      { value: 'Electronics', weight: 48 },
      { value: 'Fashion', weight: 25 },
      { value: 'Home & Kitchen', weight: 17 },
      { value: 'Beauty', weight: 10 },
    ]);

    const items = catalog[category];
    const item = items[Math.floor(rng() * items.length)];
    const cityInfo = pickWeighted(rng, cities);
    const payment = pickWeighted(rng, payments);

    // Month growth factor & discount
    const monthBoost = monthIdx === 5 ? 1.15 : 1.0;
    const discountPct = Math.round((5 + rng() * 35) * 10) / 10;
    let unitPrice = item.basePrice * cityInfo.priceBoost * monthBoost * (0.94 + rng() * 0.12);
    if (isSaleDay) unitPrice *= 1.35;

    // 2 realistic outlier bulk/premium orders
    if (i === 44 || i === 189) {
      unitPrice = 148500;
    }

    const quantity = rng() < 0.72 ? 1 : rng() < 0.92 ? 2 : 3;
    const returned = rng() < (category === 'Fashion' ? 0.22 : 0.06) ? 'Yes' : 'No';

    // Rating 1–5 (Fashion returns lower rating slightly)
    let ratingNum = pickWeighted(rng, [
      { value: 5, weight: 44 },
      { value: 4, weight: 31 },
      { value: 3, weight: 14 },
      { value: 2, weight: 7 },
      { value: 1, weight: 4 },
    ]);
    if (returned === 'Yes' && ratingNum > 3) ratingNum = Math.max(1, ratingNum - 2);

    // Intentional realistic missing values (approx 2%)
    const missingDiscount = i === 19 || i === 103 || i === 211;
    const missingRating = i === 33 || i === 142;

    rows.push({
      order_id: `ORD-2026-${String(1001 + i)}`,
      product: item.product,
      brand: item.brand,
      category,
      price_inr: formatRupeeText(unitPrice, rng),
      discount_pct: missingDiscount ? '' : `${discountPct}%`,
      quantity: String(quantity),
      order_date: formatDateMixed(date, rng),
      city: cityInfo.name,
      pin_code: cityInfo.pin,
      payment_mode: payment,
      rating: missingRating ? '' : String(ratingNum),
      returned,
    });
  }

  // Inject 4 exact duplicate rows to demonstrate automatic deduplication
  rows.push({ ...rows[12] }, { ...rows[57] }, { ...rows[120] }, { ...rows[201] });

  return {
    fileName: 'ecommerce_orders_india_2026.csv',
    fileFormat: 'Sample',
    columns,
    rows,
  };
}

/**
 * (B) Food Delivery Orders (Zomato/Swiggy style) — 255 rows, Jan–Jun 2026
 * Features a strong negative relationship between delivery_minutes and rating!
 */
export function buildFoodDeliverySample(): ParsedDataset {
  const rng = createRng(7731);
  const columns = [
    'order_id',
    'restaurant',
    'cuisine',
    'order_value_inr',
    'delivery_minutes',
    'distance_km',
    'order_datetime',
    'city_area',
    'payment_mode',
    'rating',
    'dietary_type',
  ];

  const cuisines: Record<string, { restaurants: string[]; avgVal: number; vegProb: number }> = {
    'North Indian': {
      restaurants: ['Punjab Grill', 'Haldiram’s Express', 'Biryani Blues', 'Tandoor Junction'],
      avgVal: 540,
      vegProb: 0.54,
    },
    'South Indian': {
      restaurants: ['MTR Tiffins', 'Rameshwaram Cafe', 'A2B Veg'],
      avgVal: 320,
      vegProb: 0.96,
    },
    Chinese: {
      restaurants: ['Wow! Momo', 'Mainland Express', 'Wok & Roll'],
      avgVal: 460,
      vegProb: 0.45,
    },
    'Pizza & Fast Food': {
      restaurants: ['Oven Story', 'La Pino’z Pizza', 'Burger Singh'],
      avgVal: 610,
      vegProb: 0.48,
    },
    Desserts: {
      restaurants: ['Theobroma', 'Naturals Ice Cream'],
      avgVal: 360,
      vegProb: 1.0,
    },
  };

  const areas = [
    { value: { name: 'Koramangala', boost: 1.28, baseMins: 20 }, weight: 28 },
    { value: { name: 'Indiranagar', boost: 1.22, baseMins: 22 }, weight: 22 },
    { value: { name: 'HSR Layout', boost: 0.98, baseMins: 26 }, weight: 20 },
    { value: { name: 'Whitefield', boost: 0.92, baseMins: 38 }, weight: 18 },
    { value: { name: 'Electronic City', boost: 0.74, baseMins: 42 }, weight: 12 },
  ];

  const payments = [
    { value: 'UPI', weight: 62 },
    { value: 'Credit Card', weight: 19 },
    { value: 'Wallet', weight: 11 },
    { value: 'Cash on Delivery', weight: 8 },
  ];

  const rows: RawRow[] = [];
  const totalOrders = 250;

  // Deterministic balanced month counts across Jan–Jun 2026 so May vs June are comparable full months
  // Jan: 39, Feb: 40, Mar: 42, Apr: 42, May: 46 (includes May 22 match-day spike), Jun: 41 (modest monsoon dip)
  const monthQuotas = [39, 40, 42, 42, 46, 41];
  const monthSchedule: number[] = [];
  monthQuotas.forEach((count, mIdx) => {
    for (let k = 0; k < count; k++) monthSchedule.push(mIdx);
  });
  // Shuffle deterministically using rng
  for (let i = monthSchedule.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [monthSchedule[i], monthSchedule[j]] = [monthSchedule[j], monthSchedule[i]];
  }

  let cricketDayAssigned = 0;

  for (let i = 0; i < totalOrders; i++) {
    const monthIdx = monthSchedule[i];
    // Assign 8 of May's natural orders onto May 22 (cricket final evening peak) without draining June
    const isCricketFinalDay = monthIdx === 4 && cricketDayAssigned < 8;
    if (isCricketFinalDay) cricketDayAssigned += 1;

    const day = isCricketFinalDay ? 22 : 1 + Math.floor(rng() * 28);
    const hour = 12 + Math.floor(rng() * 11);
    const minute = Math.floor(rng() * 60);
    const date = new Date(2026, monthIdx, day, hour, minute);

    const cuisine = pickWeighted(rng, [
      { value: 'North Indian', weight: 45 },
      { value: 'Pizza & Fast Food', weight: 22 },
      { value: 'South Indian', weight: 15 },
      { value: 'Chinese', weight: 11 },
      { value: 'Desserts', weight: 7 },
    ]);

    const cInfo = cuisines[cuisine];
    const restaurant = cInfo.restaurants[Math.floor(rng() * cInfo.restaurants.length)];
    const area = pickWeighted(rng, areas);
    const dietaryType = rng() < cInfo.vegProb ? 'Veg' : 'Non-Veg';
    const payment = pickWeighted(rng, payments);

    // Realistic city delivery distances (skewed shorter: most 1.2–5.5 km, some longer 6–9 km)
    const distanceKm = Math.round((1.0 + Math.pow(rng(), 1.35) * 8.2) * 10) / 10;
    let deliveryMins = Math.round(
      13 + distanceKm * 3.1 + (area.baseMins - 24) * 0.55 + (rng() - 0.5) * 5
    );
    deliveryMins = Math.max(14, Math.min(62, deliveryMins));

    // Realistic right-skewed rating distribution (4★ & 5★ dominant, avg ~4.0★)
    // with very late deliveries (>42 min) dropping sharply into 1★–2★ (r < -0.78)
    const latePenalty = deliveryMins > 38 ? (deliveryMins - 38) * 0.095 : 0;
    const rawRating = 5.85 - deliveryMins * 0.055 - latePenalty + (rng() - 0.5) * 0.7;
    const rating = Math.max(1, Math.min(5, Math.round(rawRating)));

    let orderValue = cInfo.avgVal * area.boost * (0.72 + rng() * 0.72);
    if (isCricketFinalDay) orderValue *= 1.45;
    if (i === 71 || i === 198) orderValue = 4850; // Party order outlier

    const dd = String(date.getDate()).padStart(2, '0');
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const hh = String(hour).padStart(2, '0');
    const minStr = String(minute).padStart(2, '0');
    const dateStr =
      rng() < 0.6 ? `${dd}/${mm}/2026 ${hh}:${minStr}` : `2026-${mm}-${dd} ${hh}:${minStr}`;

    rows.push({
      order_id: `FD-${String(50001 + i)}`,
      restaurant,
      cuisine,
      order_value_inr: formatRupeeText(orderValue, rng),
      delivery_minutes: i === 61 ? '' : String(deliveryMins),
      distance_km: String(distanceKm),
      order_datetime: dateStr,
      city_area: area.name,
      payment_mode: payment,
      rating: i === 112 || i === 180 ? '' : String(rating),
      dietary_type: dietaryType,
    });
  }

  // Add 3 duplicates
  rows.push({ ...rows[8] }, { ...rows[94] }, { ...rows[150] });

  return {
    fileName: 'food_delivery_orders_2026.csv',
    fileFormat: 'Sample',
    columns,
    rows,
  };
}

/**
 * (C) Banking Transactions (HDFC/Axis fictional style) — 245 rows, Jan–Jun 2026
 */
export function buildBankingSample(): ParsedDataset {
  const rng = createRng(9183);
  const columns = [
    'customer_id',
    'account_type',
    'branch_city',
    'transaction_date',
    'transaction_amount_inr',
    'balance_inr',
    'transaction_type',
    'loan_amount_inr',
    'interest_pct',
    'credit_tier',
    'satisfaction',
  ];

  const accountTypes = [
    { value: { name: 'Savings', avgBal: 185000, avgTxn: 14500 }, weight: 47 },
    { value: { name: 'Current', avgBal: 640000, avgTxn: 58000 }, weight: 24 },
    { value: { name: 'Salary', avgBal: 142000, avgTxn: 18500 }, weight: 19 },
    { value: { name: 'NRI', avgBal: 890000, avgTxn: 74000 }, weight: 10 },
  ];

  const branches = [
    { value: { name: 'Mumbai', boost: 1.35 }, weight: 30 },
    { value: { name: 'Delhi', boost: 1.12 }, weight: 22 },
    { value: { name: 'Bengaluru', boost: 1.18 }, weight: 20 },
    { value: { name: 'Chennai', boost: 0.92 }, weight: 14 },
    { value: { name: 'Ahmedabad', boost: 0.85 }, weight: 9 },
    { value: { name: 'Kochi', boost: 0.72 }, weight: 5 },
  ];

  const txnTypes = [
    { value: 'UPI Transfer', weight: 42 },
    { value: 'NEFT / RTGS', weight: 26 },
    { value: 'Card Spend', weight: 18 },
    { value: 'EMI Debit', weight: 9 },
    { value: 'ATM Withdrawal', weight: 5 },
  ];

  const creditTiers = [
    { value: { name: 'Low', rate: 13.8, sat: 2.8 }, weight: 16 },
    { value: { name: 'Medium', rate: 10.6, sat: 3.9 }, weight: 46 },
    { value: { name: 'High', rate: 8.4, sat: 4.6 }, weight: 38 },
  ];

  const rows: RawRow[] = [];
  const totalTxns = 240;

  for (let i = 0; i < totalTxns; i++) {
    const monthRoll = rng();
    let monthIdx = 0;
    if (monthRoll < 0.15) monthIdx = 0;
    else if (monthRoll < 0.30) monthIdx = 1;
    else if (monthRoll < 0.45) monthIdx = 2;
    else if (monthRoll < 0.61) monthIdx = 3;
    else if (monthRoll < 0.77) monthIdx = 4;
    else monthIdx = 5;

    const isQuarterEnd = i >= 220 && i < 228;
    const day = isQuarterEnd ? 28 : 1 + Math.floor(rng() * 27);
    const date = new Date(2026, isQuarterEnd ? 5 : monthIdx, day);

    const acc = pickWeighted(rng, accountTypes);
    const branch = pickWeighted(rng, branches);
    const txnType = pickWeighted(rng, txnTypes);
    const credit = pickWeighted(rng, creditTiers);

    let balance = acc.avgBal * branch.boost * (0.55 + rng() * 0.95);
    let txnAmount = acc.avgTxn * branch.boost * (0.45 + rng() * 1.15);
    if (isQuarterEnd) txnAmount *= 2.1;

    // Strong positive relationship between balance and loan eligibility
    const loanAmount = Math.round(balance * (0.65 + rng() * 0.32));
    const interestPct = Math.round((credit.rate + (rng() - 0.5) * 1.2) * 10) / 10;

    if (i === 52 || i === 177) {
      txnAmount = 985000; // Large corporate transfer outlier
    }

    const sat = Math.max(1, Math.min(5, Math.round(credit.sat + (rng() - 0.5) * 1.2)));

    rows.push({
      customer_id: `CUST-${String(81001 + i)}`,
      account_type: acc.name,
      branch_city: branch.name,
      transaction_date: formatDateMixed(date, rng),
      transaction_amount_inr: formatRupeeText(txnAmount, rng),
      balance_inr: formatRupeeText(balance, rng),
      transaction_type: txnType,
      loan_amount_inr: i === 29 || i === 133 ? '' : formatRupeeText(loanAmount, rng),
      interest_pct: `${interestPct}%`,
      credit_tier: credit.name,
      satisfaction: i === 88 ? '' : String(sat),
    });
  }

  // Add 3 duplicate entries
  rows.push({ ...rows[15] }, { ...rows[105] }, { ...rows[190] });

  return {
    fileName: 'retail_banking_transactions_2026.csv',
    fileFormat: 'Sample',
    columns,
    rows,
  };
}

export const SAMPLE_DATASETS: SampleDatasetInfo[] = [
  {
    id: 'ecommerce',
    title: 'E-Commerce Orders',
    subtitle: 'Amazon / Flipkart style retail orders with ₹ pricing, discounts, cities & returns',
    industry: 'E-Commerce',
    rowCountLabel: '260 rows',
    columnCountLabel: '13 columns',
    highlights: 'Mixed dates · ₹ commas · 4 duplicates · Mega-sale spike',
    build: buildEcommerceSample,
  },
  {
    id: 'food_delivery',
    title: 'Food Delivery Orders',
    subtitle: 'Zomato / Swiggy style orders with delivery minutes, distance, ratings & veg/non-veg',
    industry: 'Food Delivery',
    rowCountLabel: '253 rows',
    columnCountLabel: '11 columns',
    highlights: 'Delivery time vs rating drop · 1–5★ ratings · Peak match day',
    build: buildFoodDeliverySample,
  },
  {
    id: 'banking',
    title: 'Banking Transactions',
    subtitle: 'Fictional HDFC / Axis retail accounts, balances, loans, interest % & credit tiers',
    industry: 'Banking',
    rowCountLabel: '243 rows',
    columnCountLabel: '11 columns',
    highlights: 'Lakh/Crore balances · Ordered credit tiers · Quarter-end surge',
    build: buildBankingSample,
  },
];

export function buildSampleById(id: SampleDatasetInfo['id']): ParsedDataset {
  if (id === 'ecommerce') return buildEcommerceSample();
  if (id === 'food_delivery') return buildFoodDeliverySample();
  return buildBankingSample();
}

