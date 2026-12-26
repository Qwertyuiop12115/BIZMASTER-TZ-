import { formatTZS } from './plans';

/**
 * Normalize Tanzanian phone numbers to international WhatsApp digits (e.g. 255712345678).
 * Returns null if empty or not a valid phone number format.
 */
export function normalizeTanzaniaPhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');
  if (!digits) return null;

  // Already in 255XXXXXXXXX format (12 digits, Tanzanian mobile/landline)
  if (digits.startsWith('255') && digits.length === 12) {
    return digits;
  }
  // Local format starting with 0 (e.g. 0712345678, 0688123456, 0222123456)
  if (digits.startsWith('0') && digits.length === 10) {
    return `255${digits.slice(1)}`;
  }
  // 9 digits without leading 0 or country code (e.g. 712345678 / 655123456)
  if (digits.length === 9 && (digits.startsWith('6') || digits.startsWith('7'))) {
    return `255${digits}`;
  }
  // Handle double-prefixed 00255XXXXXXXXX
  if (digits.startsWith('00255') && digits.length === 14) {
    return digits.slice(2);
  }
  // Allow other valid international numbers (10-15 digits) without breaking non-TZ contacts
  if (digits.length >= 10 && digits.length <= 15 && !digits.startsWith('0')) {
    return digits;
  }
  return null;
}

export function formatPhoneDisplay(normalizedDigits: string | null): string {
  if (!normalizedDigits) return '';
  if (normalizedDigits.startsWith('255') && normalizedDigits.length === 12) {
    return `+255 ${normalizedDigits.slice(3, 6)} ${normalizedDigits.slice(6, 9)} ${normalizedDigits.slice(9)}`;
  }
  return `+${normalizedDigits}`;
}

export function buildWhatsAppUrl(rawPhone: string | null | undefined, message: string): string {
  const normalized = normalizeTanzaniaPhone(rawPhone);
  const encodedText = encodeURIComponent(message);
  if (normalized) {
    return `https://wa.me/${normalized}?text=${encodedText}`;
  }
  return `https://wa.me/?text=${encodedText}`;
}

export function formatReceiptNumber(saleId: number, soldAtIso: string): string {
  const year = new Date(soldAtIso).getUTCFullYear() || new Date().getUTCFullYear();
  return `BM-${year}-${String(saleId).padStart(5, '0')}`;
}

export interface ReceiptLineItem {
  itemName: string;
  quantity: number;
  unitPriceTzs: number;
  subtotalTzs: number;
}

export interface ReceiptData {
  receiptNumber: string;
  businessName: string;
  businessPhone?: string;
  businessLocation?: string;
  businessLogoUrl?: string | null;
  soldAtIso: string;
  customerName?: string | null;
  customerPhone?: string | null;
  items: ReceiptLineItem[];
  discountTzs?: number;
  grandTotalTzs: number;
  amountPaidTzs: number;
  balanceTzs: number;
  paymentMethod: string;
  paymentStatus: 'Paid' | 'Credit';
  dueDateIso?: string | null;
  notes?: string;
  isReprint?: boolean;
}

export function buildSaleReceiptWhatsAppMessage(
  receipt: ReceiptData,
  lang: 'en' | 'sw',
  labels: { paymentMethod: string; paymentStatus: string; dateTime: string },
): string {
  const lines: string[] = [];
  const isSw = lang === 'sw';

  lines.push(`*${receipt.businessName}*`);
  lines.push(isSw ? 'RISITI YA MAUZO' : 'SALES RECEIPT');
  lines.push('------------------------');
  lines.push(`${isSw ? 'Namba ya Risiti' : 'Receipt No'}: ${receipt.receiptNumber}`);
  lines.push(`${isSw ? 'Tarehe' : 'Date'}: ${labels.dateTime}`);
  if (receipt.customerName) {
    lines.push(`${isSw ? 'Mteja' : 'Customer'}: ${receipt.customerName}`);
  }
  lines.push('');
  lines.push(isSw ? '*Bidhaa:*' : '*Items:*');
  for (const item of receipt.items) {
    lines.push(
      `• ${item.itemName} (${item.quantity} × ${formatTZS(item.unitPriceTzs)}) = ${formatTZS(item.subtotalTzs)}`,
    );
  }
  lines.push('------------------------');
  if (receipt.discountTzs && receipt.discountTzs > 0) {
    lines.push(`${isSw ? 'Punguzo' : 'Discount'}: -${formatTZS(receipt.discountTzs)}`);
  }
  lines.push(`*${isSw ? 'Jumla Kuu' : 'Total'}: ${formatTZS(receipt.grandTotalTzs)}*`);
  lines.push(`${isSw ? 'Kiasi Kilicholipwa' : 'Amount Paid'}: ${formatTZS(receipt.amountPaidTzs)}`);
  if (receipt.balanceTzs > 0) {
    lines.push(`${isSw ? 'Salio Linalodaiwa' : 'Balance Due'}: ${formatTZS(receipt.balanceTzs)}`);
  }
  lines.push(`${isSw ? 'Njia ya Malipo' : 'Payment Method'}: ${labels.paymentMethod}`);
  lines.push(`${isSw ? 'Hali ya Malipo' : 'Payment Status'}: ${labels.paymentStatus}`);
  lines.push('');
  lines.push(
    isSw
      ? `Asante kwa kufanya biashara na ${receipt.businessName}!`
      : `Thank you for your business with ${receipt.businessName}!`,
  );
  if (receipt.businessPhone) {
    lines.push(`${isSw ? 'Mawasiliano' : 'Contact'}: ${receipt.businessPhone}`);
  }
  return lines.join('\n');
}

export function buildDebtWhatsAppMessage(
  params: {
    businessName: string;
    businessPhone?: string;
    customerName: string;
    description?: string;
    originalAmountTzs: number;
    amountPaidTzs: number;
    balanceTzs: number;
    dueDateLabel: string;
    statusLabel: string;
    itemsCount?: number;
  },
  lang: 'en' | 'sw',
): string {
  const isSw = lang === 'sw';
  const lines: string[] = [];

  lines.push(`*${params.businessName}*`);
  lines.push(isSw ? 'TAARIFA YA DENI' : 'DEBT STATEMENT');
  lines.push('------------------------');
  lines.push(`${isSw ? 'Mteja' : 'Customer'}: ${params.customerName}`);
  if (params.description) {
    lines.push(`${isSw ? 'Bidhaa / Maelezo' : 'Item / Description'}: ${params.description}`);
  } else if (params.itemsCount && params.itemsCount > 0) {
    lines.push(`${isSw ? 'Idadi ya Madeni' : 'Debt Records'}: ${params.itemsCount}`);
  }
  lines.push(`${isSw ? 'Deni la Awali' : 'Original Debt'}: ${formatTZS(params.originalAmountTzs)}`);
  lines.push(`${isSw ? 'Kiasi Kilicholipwa' : 'Amount Paid'}: ${formatTZS(params.amountPaidTzs)}`);
  lines.push(`*${isSw ? 'Salio Linalodaiwa' : 'Outstanding Balance'}: ${formatTZS(params.balanceTzs)}*`);
  lines.push(`${isSw ? 'Tarehe ya Kulipa' : 'Due Date'}: ${params.dueDateLabel}`);
  lines.push(`${isSw ? 'Hali' : 'Status'}: ${params.statusLabel}`);
  lines.push('');
  if (params.balanceTzs > 0) {
    lines.push(
      isSw
        ? 'Tafadhali wasiliana nasi ili kukamilisha malipo. Asante!'
        : 'Please contact us to settle the outstanding balance. Thank you!',
    );
  } else {
    lines.push(
      isSw
        ? 'Asante kwa kukamilisha malipo ya deni hili!'
        : 'Thank you for settling this balance in full!',
    );
  }
  if (params.businessPhone) {
    lines.push(`${isSw ? 'Mawasiliano' : 'Contact'}: ${params.businessPhone}`);
  }
  return lines.join('\n');
}

export function buildReportWhatsAppMessage(
  params: {
    businessName: string;
    dateLabel: string;
    totalSalesTzs: number;
    collectedCashTzs: number;
    creditSalesTzs: number;
    grossProfitTzs: number;
    totalExpensesTzs: number;
    estimatedNetProfitTzs: number;
    totalCustomerDebtTzs: number;
    inventoryValueTzs: number;
    salesCount: number;
    paymentMethods: { label: string; amountTzs: number }[];
  },
  lang: 'en' | 'sw',
): string {
  const isSw = lang === 'sw';
  const lines: string[] = [];

  lines.push(`*${params.businessName}*`);
  lines.push(isSw ? 'MUHTASARI WA RIPOTI YA BIASHARA' : 'BUSINESS REPORT SUMMARY');
  lines.push(`${isSw ? 'Tarehe' : 'Date'}: ${params.dateLabel}`);
  lines.push('------------------------');
  lines.push(`${isSw ? 'Idadi ya Mauzo' : 'Sales Count'}: ${params.salesCount}`);
  lines.push(`${isSw ? 'Jumla ya Mauzo' : 'Total Sales'}: ${formatTZS(params.totalSalesTzs)}`);
  lines.push(`${isSw ? 'Pesa Taslimu Zilizokusanywa' : 'Collected Cash'}: ${formatTZS(params.collectedCashTzs)}`);
  lines.push(`${isSw ? 'Mauzo ya Mkopo' : 'Credit Sales'}: ${formatTZS(params.creditSalesTzs)}`);
  lines.push(`${isSw ? 'Jumla ya Matumizi' : 'Total Expenses'}: ${formatTZS(params.totalExpensesTzs)}`);
  lines.push(`${isSw ? 'Faida Ghafi' : 'Gross Profit'}: ${formatTZS(params.grossProfitTzs)}`);
  lines.push(`*${isSw ? 'Kadirio la Faida Halisi' : 'Estimated Net Profit'}: ${formatTZS(params.estimatedNetProfitTzs)}*`);
  lines.push(`${isSw ? 'Thamani ya Stoo' : 'Inventory Value'}: ${formatTZS(params.inventoryValueTzs)}`);
  lines.push(`${isSw ? 'Madeni ya Wateja' : 'Customer Debts'}: ${formatTZS(params.totalCustomerDebtTzs)}`);

  if (params.paymentMethods.length > 0) {
    lines.push('');
    lines.push(isSw ? '*Pesa kwa Njia ya Malipo:*' : '*Cash by Payment Method:*');
    for (const pm of params.paymentMethods.slice(0, 5)) {
      lines.push(`• ${pm.label}: ${formatTZS(pm.amountTzs)}`);
    }
  }
  lines.push('');
  lines.push(isSw ? 'Imetolewa na BIZMASTER TZ' : 'Generated with BIZMASTER TZ');
  return lines.join('\n');
}

export function buildDailyClosingWhatsAppMessage(
  params: {
    businessName: string;
    dateLabel: string;
    salesCount: number;
    totalSalesTzs: number;
    cashSalesTzs: number;
    mobileMoneySalesTzs: number;
    bankCardSalesTzs: number;
    creditSalesTzs: number;
    debtPaymentsTotalTzs: number;
    debtPaymentsCashTzs: number;
    totalExpensesTzs: number;
    cashExpensesTzs: number;
    expectedCashInDrawerTzs: number;
    estimatedProfitTzs: number;
  },
  lang: 'en' | 'sw',
): string {
  const isSw = lang === 'sw';
  const lines: string[] = [];

  lines.push(`*${params.businessName}*`);
  lines.push(isSw ? 'UFUNGAJI WA HESABU ZA SIKU' : 'DAILY CASH CLOSING REPORT');
  lines.push(`${isSw ? 'Tarehe' : 'Date'}: ${params.dateLabel}`);
  lines.push('------------------------');
  lines.push(`${isSw ? 'Idadi ya Mauzo' : 'Sales Count'}: ${params.salesCount}`);
  lines.push(`${isSw ? 'Jumla ya Mauzo' : 'Total Sales'}: ${formatTZS(params.totalSalesTzs)}`);
  lines.push(`• ${isSw ? 'Taslimu (Cash)' : 'Cash Sales'}: ${formatTZS(params.cashSalesTzs)}`);
  lines.push(`• ${isSw ? 'Simu (M-Pesa/Tigo/Airtel/Halo)' : 'Mobile Money'}: ${formatTZS(params.mobileMoneySalesTzs)}`);
  if (params.bankCardSalesTzs > 0) {
    lines.push(`• ${isSw ? 'Benki / Kadi' : 'Bank / Card'}: ${formatTZS(params.bankCardSalesTzs)}`);
  }
  lines.push(`• ${isSw ? 'Mauzo ya Mkopo' : 'Credit Sales'}: ${formatTZS(params.creditSalesTzs)}`);
  lines.push('');
  lines.push(`${isSw ? 'Malipo ya Madeni (Jumla)' : 'Debt Payments Collected'}: ${formatTZS(params.debtPaymentsTotalTzs)}`);
  lines.push(`${isSw ? 'Matumizi ya Siku' : 'Expenses Today'}: ${formatTZS(params.totalExpensesTzs)}`);
  lines.push(`(${isSw ? 'Matumizi kwa Taslimu' : 'Cash Expenses'}: ${formatTZS(params.cashExpensesTzs)})`);
  lines.push('------------------------');
  lines.push(`*${isSw ? 'PESA HALISI KWENYE DROO' : 'EXPECTED CASH IN DRAWER'}: ${formatTZS(params.expectedCashInDrawerTzs)}*`);
  lines.push(`${isSw ? 'Kadirio la Faida ya Siku' : 'Estimated Daily Profit'}: ${formatTZS(params.estimatedProfitTzs)}`);
  lines.push('');
  lines.push(isSw ? 'Imetolewa na BIZMASTER TZ' : 'Generated with BIZMASTER TZ');
  return lines.join('\n');
}

