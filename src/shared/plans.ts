export type PlanCode = 'free' | 'basic' | 'standard' | 'premium';

export interface SubscriptionPlanDef {
  code: PlanCode;
  name: string;
  audience: string;
  priceTzs: number;
  priceLabel: string;
  cadenceLabel: string;
  productLimit: number | null; // null = unlimited
  userLimit: number;
  branchesLabel: string;
  features: string[];
  highlighted?: boolean;
}

export const SUBSCRIPTION_PLANS: SubscriptionPlanDef[] = [
  {
    code: 'free',
    name: 'Free Plan',
    audience: 'For solo shops getting started',
    priceTzs: 0,
    priceLabel: 'TZS 0',
    cadenceLabel: 'Free forever',
    productLimit: 60,
    userLimit: 1,
    branchesLabel: '1 branch',
    features: [
      'Maximum 60 products',
      'One user',
      'Basic sales management',
      'Basic dashboard',
    ],
  },
  {
    code: 'basic',
    name: 'Basic Plan',
    audience: 'For growing retail stores',
    priceTzs: 5000,
    priceLabel: 'TZS 5,000',
    cadenceLabel: 'per month',
    productLimit: 500,
    userLimit: 2,
    branchesLabel: '1 branch',
    features: [
      'Maximum 500 products',
      'Two users',
      'Sales and expense management',
      'Customer management',
      'Basic reports',
    ],
  },
  {
    code: 'standard',
    name: 'Standard Plan',
    audience: 'For established SMEs & wholesalers',
    priceTzs: 10000,
    priceLabel: 'TZS 10,000',
    cadenceLabel: 'per month',
    productLimit: 3000,
    userLimit: 5,
    branchesLabel: '1 branch',
    highlighted: true,
    features: [
      'Maximum 3,000 products',
      'Five users',
      'Advanced reports',
      'Inventory management',
      'Customer debt management',
    ],
  },
  {
    code: 'premium',
    name: 'Premium Plan',
    audience: 'For multi-branch operations',
    priceTzs: 20000,
    priceLabel: 'TZS 20,000',
    cadenceLabel: 'per month',
    productLimit: null,
    userLimit: 20,
    branchesLabel: 'Multiple branches',
    features: [
      'Unlimited products',
      'Up to 20 users',
      'Multiple branches',
      'Advanced analytics',
      'All available features',
    ],
  },
];

export const PLAN_BY_CODE: Record<PlanCode, SubscriptionPlanDef> = {
  free: SUBSCRIPTION_PLANS[0],
  basic: SUBSCRIPTION_PLANS[1],
  standard: SUBSCRIPTION_PLANS[2],
  premium: SUBSCRIPTION_PLANS[3],
};

export const BUSINESS_CATEGORIES = [
  'Retail & General Store (Duka)',
  'Wholesale & Distribution',
  'Pharmacy & Medical Supplies',
  'Hardware & Construction',
  'Electronics & Mobile Shop',
  'Food, Cafe & Restaurant',
  'Clothing & Fashion Boutique',
  'Salon & Beauty Services',
  'Auto Parts & Garage',
  'Agriculture & Agro-Vet',
  'Stationery & Printing',
  'Other SME Business',
] as const;

export const EXPENSE_CATEGORIES = [
  'Rent & Premises',
  'Stock Restocking',
  'Salaries & Wages',
  'Electricity & Water (TANESCO/DAWASA)',
  'Transport & Delivery',
  'Mobile & Internet',
  'Taxes & Licenses (TRA/BRELA)',
  'Marketing & Advertising',
  'Repairs & Maintenance',
  'Other Operating Expense',
] as const;

export const PAYMENT_METHODS = [
  'Cash',
  'M-Pesa',
  'Tigo Pesa',
  'Airtel Money',
  'HaloPesa',
  'Bank Transfer',
  'Card',
] as const;

export const PRODUCT_UNITS = [
  'pcs',
  'kg',
  'g',
  'litres',
  'box',
  'carton',
  'pack',
  'bag',
  'bottle',
  'roll',
  'service',
] as const;

export function formatTZS(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `TZS ${safe.toLocaleString('en-US')}`;
}

export function formatCompactTZS(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}TZS ${(abs / 1_000_000_000).toFixed(1)}B`;
  if (abs >= 1_000_000) return `${sign}TZS ${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}TZS ${(abs / 1_000).toFixed(0)}k`;
  return `${sign}TZS ${Math.round(abs)}`;
}
