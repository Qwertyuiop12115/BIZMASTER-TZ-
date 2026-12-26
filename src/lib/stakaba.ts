import crypto from 'crypto';

/**
 * Official Stakaba supported mobile money network codes (case-sensitive).
 * Source: https://docs.stakaba.com/payments/mobile-money-collections
 */
export const STAKABA_NETWORKS = [
  'Mpesa',
  'AirtelMoney',
  'TigoPesa',
  'HaloPesa',
] as const;

export type StakabaNetwork = (typeof STAKABA_NETWORKS)[number];

export const STAKABA_NETWORK_LABELS: Record<StakabaNetwork, string> = {
  Mpesa: 'M-Pesa (Vodacom)',
  AirtelMoney: 'Airtel Money',
  TigoPesa: 'Mixx by Yas (Tigo Pesa)',
  HaloPesa: 'HaloPesa (Halotel)',
};

const ALLOWED_STAKABA_HOSTS = new Set(['api.stakaba.com']);
const DEFAULT_STAKABA_BASE_URL = 'https://api.stakaba.com';
const SAFE_REF_REGEX = /^[A-Za-z0-9_-]{4,80}$/;

export type StakabaEnvMode = 'sandbox' | 'live' | 'live_blocked' | 'unconfigured';

export interface StakabaConfigStatus {
  configured: boolean;
  mode: StakabaEnvMode;
  allowLive: boolean;
  baseUrl: string;
  webhookSignatureConfigured: boolean;
  supportedNetworks: readonly StakabaNetwork[];
}

export class StakabaError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, status = 502, code = 'STAKABA_ERROR') {
    super(message);
    this.name = 'StakabaError';
    this.status = status;
    this.code = code;
  }
}

function getStakabaBaseUrl(): string {
  const raw = (process.env.STAKABA_BASE_URL || DEFAULT_STAKABA_BASE_URL).trim();
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' || !ALLOWED_STAKABA_HOSTS.has(parsed.hostname)) {
      return DEFAULT_STAKABA_BASE_URL;
    }
    return parsed.origin;
  } catch {
    return DEFAULT_STAKABA_BASE_URL;
  }
}

function getStakabaSecretKey(): string {
  return (process.env.STAKABA_SECRET_KEY || '').trim();
}

export function getStakabaConfigStatus(): StakabaConfigStatus {
  const key = getStakabaSecretKey();
  const allowLive = process.env.STAKABA_ALLOW_LIVE === 'true';
  const baseUrl = getStakabaBaseUrl();
  const webhookSignatureConfigured = Boolean((process.env.STAKABA_WEBHOOK_SECRET || '').trim());

  if (!key) {
    return {
      configured: false,
      mode: 'unconfigured',
      allowLive,
      baseUrl,
      webhookSignatureConfigured,
      supportedNetworks: STAKABA_NETWORKS,
    };
  }

  if (key.startsWith('sk_test_')) {
    return {
      configured: true,
      mode: 'sandbox',
      allowLive,
      baseUrl,
      webhookSignatureConfigured,
      supportedNetworks: STAKABA_NETWORKS,
    };
  }

  if (key.startsWith('sk_live_')) {
    return {
      configured: true,
      mode: allowLive ? 'live' : 'live_blocked',
      allowLive,
      baseUrl,
      webhookSignatureConfigured,
      supportedNetworks: STAKABA_NETWORKS,
    };
  }

  return {
    configured: true,
    mode: 'live_blocked',
    allowLive,
    baseUrl,
    webhookSignatureConfigured,
    supportedNetworks: STAKABA_NETWORKS,
  };
}

function requireStakabaApiKey(): { apiKey: string; baseUrl: string; environment: 'sandbox' | 'live' } {
  const apiKey = getStakabaSecretKey();
  const allowLive = process.env.STAKABA_ALLOW_LIVE === 'true';

  if (!apiKey) {
    throw new StakabaError(
      'Stakaba payment gateway is not configured on the server.',
      503,
      'STAKABA_NOT_CONFIGURED',
    );
  }

  if (apiKey.startsWith('sk_test_')) {
    return {
      apiKey,
      baseUrl: getStakabaBaseUrl(),
      environment: 'sandbox',
    };
  }

  if (apiKey.startsWith('sk_live_')) {
    if (!allowLive) {
      throw new StakabaError(
        'Live Stakaba credentials are blocked until STAKABA_ALLOW_LIVE=true is set on the server.',
        403,
        'STAKABA_LIVE_BLOCKED',
      );
    }
    return {
      apiKey,
      baseUrl: getStakabaBaseUrl(),
      environment: 'live',
    };
  }

  throw new StakabaError(
    'Invalid Stakaba API key format. Expected a key starting with sk_test_ or sk_live_.',
    400,
    'STAKABA_INVALID_KEY_PREFIX',
  );
}

/**
 * Normalizes Tanzanian mobile money MSISDN to Stakaba's required `255XXXXXXXXX` format.
 * Allows Stakaba's documented Sandbox failure test number `255000000001`.
 */
export function normalizeTanzanianMsisdn(input: string, isSandbox = true): string | null {
  const digits = input.replace(/[^\d]/g, '');
  let normalized = '';

  if (digits.startsWith('255') && digits.length === 12) {
    normalized = digits;
  } else if (digits.startsWith('0') && digits.length === 10) {
    normalized = `255${digits.slice(1)}`;
  } else if ((digits.startsWith('6') || digits.startsWith('7')) && digits.length === 9) {
    normalized = `255${digits}`;
  } else {
    return null;
  }

  // Official Stakaba Sandbox deterministic failure test number
  if (isSandbox && normalized === '255000000001') {
    return normalized;
  }

  // Valid Tanzanian mobile subscriber prefixes start with 2556 or 2557 followed by 8 digits
  if (/^255[67]\d{8}$/.test(normalized)) {
    return normalized;
  }

  return null;
}

export function isValidStakabaReference(ref: string): boolean {
  return SAFE_REF_REGEX.test(ref.trim());
}

export function mapStakabaNetworkToPaymentMethod(network: StakabaNetwork): string {
  switch (network) {
    case 'Mpesa':
      return 'M-Pesa';
    case 'TigoPesa':
      return 'Tigo Pesa';
    case 'AirtelMoney':
      return 'Airtel Money';
    case 'HaloPesa':
      return 'HaloPesa';
  }
}

export interface StakabaCollectionResult {
  internalReference: string;
  status: string;
  environment: 'sandbox' | 'live';
}

export interface StakabaTransactionDetails {
  id: string;
  internalReference: string;
  provider: string;
  providerReference: string | null;
  type: string;
  status: 'PENDING' | 'SUCCESS' | 'FAILED' | 'CANCELLED' | 'UNKNOWN';
  grossAmount: number;
  stakabaFee: number;
  providerFee: number;
  netAmount: number;
  currency: string;
  mobileNumber: string | null;
  network: string | null;
  createdAt: string | null;
}

function normalizeStatus(raw: unknown): StakabaTransactionDetails['status'] {
  const s = typeof raw === 'string' ? raw.trim().toUpperCase() : '';
  if (s === 'SUCCESS' || s === 'COMPLETED' || s === 'SUCCEEDED') return 'SUCCESS';
  if (s === 'PENDING' || s === 'PROCESSING' || s === 'INITIATED') return 'PENDING';
  if (s === 'CANCELLED' || s === 'CANCELED') return 'CANCELLED';
  if (s === 'FAILED' || s === 'REJECTED' || s === 'EXPIRED') return 'FAILED';
  return 'UNKNOWN';
}

async function parseErrorEnvelope(response: Response): Promise<{ code: string; message: string }> {
  let text = '';
  try {
    text = await response.text();
  } catch {
    return { code: 'STAKABA_ERROR', message: `Stakaba returned HTTP ${response.status}.` };
  }
  try {
    const parsed = JSON.parse(text) as { error?: string; message?: string; detail?: unknown };
    const msg =
      typeof parsed.message === 'string' && parsed.message.trim()
        ? parsed.message.trim()
        : typeof parsed.detail === 'string' && parsed.detail.trim()
          ? parsed.detail.trim()
          : `Stakaba returned HTTP ${response.status}.`;
    const code =
      typeof parsed.error === 'string' && parsed.error.trim()
        ? parsed.error.trim()
        : 'STAKABA_API_ERROR';
    return { code, message: msg.slice(0, 260) };
  } catch {
    return {
      code: 'STAKABA_API_ERROR',
      message: `Stakaba returned HTTP ${response.status}.`,
    };
  }
}

/**
 * Initiates a Tanzanian Mobile Money STK/USSD Push collection via Stakaba.
 * Official endpoint: POST https://api.stakaba.com/api/v1/payments/collection
 */
export async function initiateStakabaCollection(input: {
  grossAmount: number;
  mobileNumber: string;
  network: StakabaNetwork;
  orderId: string;
  idempotencyKey: string;
  businessId: number;
  planCode: string;
  durationMonths: number;
}): Promise<StakabaCollectionResult> {
  const { apiKey, baseUrl, environment } = requireStakabaApiKey();

  const amount = Math.round(input.grossAmount);
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new StakabaError('Payment amount must be a positive whole TZS integer.', 400, 'INVALID_AMOUNT');
  }

  const msisdn = normalizeTanzanianMsisdn(input.mobileNumber, environment === 'sandbox');
  if (!msisdn) {
    throw new StakabaError(
      'Enter a valid Tanzanian mobile number (e.g. 0742000331 or 255742000331).',
      400,
      'INVALID_PHONE',
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20_000);

  try {
    const response = await fetch(`${baseUrl}/api/v1/payments/collection`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'x-api-key': apiKey,
      },
      body: JSON.stringify({
        grossAmount: amount,
        currency: 'TZS',
        mobileNumber: msisdn,
        network: input.network,
        metadata: {
          orderId: input.orderId,
          businessId: input.businessId,
          planCode: input.planCode,
          durationMonths: input.durationMonths,
          idempotencyKey: input.idempotencyKey,
          source: 'bizmaster-tz-subscription',
        },
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const err = await parseErrorEnvelope(response);
      throw new StakabaError(
        err.message,
        response.status >= 400 && response.status < 500 ? response.status : 502,
        err.code,
      );
    }

    const data = (await response.json()) as Record<string, unknown>;
    const refCandidate =
      typeof data.internalReference === 'string'
        ? data.internalReference
        : typeof data.internal_reference === 'string'
          ? data.internal_reference
          : typeof (data.transaction as Record<string, unknown> | undefined)?.internalReference === 'string'
            ? String((data.transaction as Record<string, unknown>).internalReference)
            : '';

    const internalReference = refCandidate.trim();
    if (!internalReference || !isValidStakabaReference(internalReference)) {
      throw new StakabaError(
        'Stakaba did not return a valid transaction reference.',
        502,
        'STAKABA_MISSING_REFERENCE',
      );
    }

    return {
      internalReference,
      status: normalizeStatus(data.status ?? 'PENDING'),
      environment,
    };
  } catch (error) {
    if (error instanceof StakabaError) throw error;
    if (error instanceof Error && error.name === 'AbortError') {
      throw new StakabaError(
        'Stakaba took too long to respond. Please check payment status before retrying.',
        504,
        'STAKABA_TIMEOUT',
      );
    }
    throw new StakabaError(
      'Unable to reach Stakaba payment gateway right now.',
      502,
      'STAKABA_NETWORK_ERROR',
    );
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Authoritatively retrieves and verifies a single transaction directly from Stakaba.
 * Official endpoint: GET https://api.stakaba.com/api/v1/transactions/{internalReference}
 */
export async function fetchStakabaTransaction(
  internalReference: string,
): Promise<StakabaTransactionDetails> {
  const { apiKey, baseUrl } = requireStakabaApiKey();
  const cleanRef = internalReference.trim();

  if (!isValidStakabaReference(cleanRef)) {
    throw new StakabaError('Invalid Stakaba transaction reference format.', 400, 'INVALID_REFERENCE');
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);

  try {
    const response = await fetch(
      `${baseUrl}/api/v1/transactions/${encodeURIComponent(cleanRef)}`,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'x-api-key': apiKey,
        },
        signal: controller.signal,
      },
    );

    if (!response.ok) {
      const err = await parseErrorEnvelope(response);
      throw new StakabaError(
        err.message,
        response.status >= 400 && response.status < 500 ? response.status : 502,
        err.code,
      );
    }

    const body = (await response.json()) as {
      transaction?: Record<string, unknown>;
    } & Record<string, unknown>;
    const tx = body.transaction && typeof body.transaction === 'object' ? body.transaction : body;

    const grossRaw = Number(tx.grossAmount ?? tx.gross_amount ?? tx.amount ?? 0);
    const feeRaw = Number(tx.stakabaFee ?? tx.stakaba_fee ?? 0);
    const provFeeRaw = Number(tx.providerFee ?? tx.provider_fee ?? 0);
    const netRaw = Number(tx.netAmount ?? tx.net_amount ?? Math.max(0, grossRaw - feeRaw - provFeeRaw));

    const refOut = String(tx.internalReference ?? tx.internal_reference ?? cleanRef).trim();

    return {
      id: String(tx.id ?? '').trim(),
      internalReference: refOut,
      provider: String(tx.provider ?? 'STAKABA').trim(),
      providerReference:
        typeof tx.providerReference === 'string' && tx.providerReference.trim()
          ? tx.providerReference.trim()
          : typeof tx.provider_reference === 'string' && tx.provider_reference.trim()
            ? tx.provider_reference.trim()
            : null,
      type: String(tx.type ?? 'COLLECTION').trim(),
      status: normalizeStatus(tx.status),
      grossAmount: Number.isFinite(grossRaw) ? Math.round(grossRaw) : 0,
      stakabaFee: Number.isFinite(feeRaw) ? Math.round(feeRaw) : 0,
      providerFee: Number.isFinite(provFeeRaw) ? Math.round(provFeeRaw) : 0,
      netAmount: Number.isFinite(netRaw) ? Math.round(netRaw) : 0,
      currency: String(tx.currency ?? '').trim().toUpperCase(),
      mobileNumber:
        typeof tx.mobileNumber === 'string'
          ? tx.mobileNumber.trim()
          : typeof tx.mobile_number === 'string'
            ? tx.mobile_number.trim()
            : null,
      network: typeof tx.network === 'string' ? tx.network.trim() : null,
      createdAt:
        typeof tx.createdAt === 'string'
          ? tx.createdAt
          : typeof tx.created_at === 'string'
            ? tx.created_at
            : null,
    };
  } catch (error) {
    if (error instanceof StakabaError) throw error;
    if (error instanceof Error && error.name === 'AbortError') {
      throw new StakabaError('Verification request timed out.', 504, 'STAKABA_TIMEOUT');
    }
    throw new StakabaError(
      'Unable to verify transaction with Stakaba right now.',
      502,
      'STAKABA_VERIFY_ERROR',
    );
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Optional HMAC-SHA256 webhook signature verification when STAKABA_WEBHOOK_SECRET is configured.
 * Note: Stakaba's official webhooks.md mandates idempotent deduplication + server-to-server
 * GET /api/v1/transactions/{internalReference} re-verification as the authoritative trust check.
 */
export function verifyStakabaWebhookSignature(
  rawBody: Buffer | undefined,
  headers: Record<string, string | string[] | undefined>,
): { configured: boolean; valid: boolean; reason?: string } {
  const secret = (process.env.STAKABA_WEBHOOK_SECRET || '').trim();
  if (!secret) {
    return { configured: false, valid: false };
  }

  const rawHeader =
    headers['x-stakaba-signature'] ??
    headers['x-webhook-signature'] ??
    headers['x-signature'];
  const headerValue = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;

  if (!headerValue || typeof headerValue !== 'string') {
    return { configured: true, valid: false, reason: 'Missing webhook signature header.' };
  }

  if (!rawBody || rawBody.length === 0) {
    return { configured: true, valid: false, reason: 'Missing raw request body.' };
  }

  const provided = headerValue.trim().replace(/^sha256=/i, '');
  if (!/^[a-f0-9]{64}$/i.test(provided)) {
    return { configured: true, valid: false, reason: 'Malformed webhook signature.' };
  }

  const computed = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  try {
    const a = Buffer.from(computed, 'hex');
    const b = Buffer.from(provided, 'hex');
    if (a.length !== b.length) {
      return { configured: true, valid: false, reason: 'Signature length mismatch.' };
    }
    const ok = crypto.timingSafeEqual(a, b);
    return ok
      ? { configured: true, valid: true }
      : { configured: true, valid: false, reason: 'Invalid webhook signature.' };
  } catch {
    return { configured: true, valid: false, reason: 'Signature comparison failed.' };
  }
}
