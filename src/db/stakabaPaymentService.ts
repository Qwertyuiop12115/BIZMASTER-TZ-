import crypto from 'crypto';
import { and, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  paymentWebhookEvents,
  subscriptionPayments,
  subscriptions,
} from './schema.ts';
import { emitNotification } from './debtAndNotificationService.ts';
import { PLAN_BY_CODE, type PlanCode } from '../shared/plans.ts';
import {
  fetchStakabaTransaction,
  mapStakabaNetworkToPaymentMethod,
  StakabaError,
  type StakabaNetwork,
  type StakabaTransactionDetails,
} from '../lib/stakaba.ts';

export type PaidPlanCode = 'basic' | 'standard' | 'premium';

export interface SubscriptionPaymentDto {
  id: number;
  businessId: number;
  subscriptionId: number;
  planCode: string;
  amountTzs: number;
  currency: string;
  provider: string;
  environment: string;
  paymentMethod: string;
  network: string | null;
  mobileNumber: string | null;
  paymentReference: string;
  providerTransactionId: string | null;
  providerReference: string | null;
  feeTzs: number;
  netAmountTzs: number;
  durationMonths: number;
  status: string;
  failureReason: string | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
  verifiedAt: string;
}

function serializePayment(row: typeof subscriptionPayments.$inferSelect): SubscriptionPaymentDto {
  return {
    id: row.id,
    businessId: row.businessId,
    subscriptionId: row.subscriptionId,
    planCode: row.planCode,
    amountTzs: row.amountTzs,
    currency: row.currency,
    provider: row.provider,
    environment: row.environment,
    paymentMethod: row.paymentMethod,
    network: row.network,
    mobileNumber: row.mobileNumber,
    paymentReference: row.paymentReference,
    providerTransactionId: row.providerTransactionId,
    providerReference: row.providerReference,
    feeTzs: row.feeTzs,
    netAmountTzs: row.netAmountTzs,
    durationMonths: row.durationMonths,
    status: row.status,
    failureReason: row.failureReason,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    verifiedAt: row.verifiedAt.toISOString(),
  };
}

export async function listBusinessSubscriptionPayments(
  businessId: number,
): Promise<SubscriptionPaymentDto[]> {
  const rows = await db
    .select()
    .from(subscriptionPayments)
    .where(eq(subscriptionPayments.businessId, businessId))
    .orderBy(desc(subscriptionPayments.createdAt), desc(subscriptionPayments.id))
    .limit(50);

  return rows.map(serializePayment);
}

/**
 * Step 1 of checkout: Creates a PENDING subscription_payments row BEFORE calling Stakaba.
 * Server computes authoritative TZS amount from PLAN_BY_CODE. Never trusts client amount.
 */
export async function createPendingStakabaPayment(input: {
  businessId: number;
  subscriptionId: number;
  userEmail: string;
  planCode: PaidPlanCode;
  durationMonths: number;
  network: StakabaNetwork;
  mobileNumber: string;
  environment: 'sandbox' | 'live';
  idempotencyKey?: string;
}): Promise<{ payment: SubscriptionPaymentDto; reused: boolean; orderId: string; idempotencyKey: string }> {
  const planDef = PLAN_BY_CODE[input.planCode];
  if (!planDef || planDef.priceTzs <= 0) {
    throw new StakabaError('Select a valid paid subscription plan.', 400, 'INVALID_PLAN');
  }

  const months = Math.min(12, Math.max(1, Math.round(input.durationMonths)));
  const amountTzs = Math.round(planDef.priceTzs * months);
  const cleanKey = (input.idempotencyKey || '').trim().slice(0, 120) ||
    `sub-${input.businessId}-${input.planCode}-${months}-${crypto.randomUUID()}`;

  // Check idempotency key first (scoped strictly to this business)
  const existingRows = await db
    .select()
    .from(subscriptionPayments)
    .where(eq(subscriptionPayments.idempotencyKey, cleanKey))
    .limit(1);

  if (existingRows[0]) {
    if (existingRows[0].businessId !== input.businessId) {
      throw new StakabaError('Duplicate idempotency key conflict.', 409, 'IDEMPOTENCY_CONFLICT');
    }
    return {
      payment: serializePayment(existingRows[0]),
      reused: true,
      orderId: `BIZ-SUB-${existingRows[0].id}`,
      idempotencyKey: cleanKey,
    };
  }

  const [created] = await db
    .insert(subscriptionPayments)
    .values({
      businessId: input.businessId,
      subscriptionId: input.subscriptionId,
      planCode: input.planCode,
      amountTzs,
      currency: 'TZS',
      provider: 'stakaba',
      environment: input.environment,
      paymentMethod: mapStakabaNetworkToPaymentMethod(input.network),
      network: input.network,
      mobileNumber: input.mobileNumber,
      paymentReference: '',
      idempotencyKey: cleanKey,
      durationMonths: months,
      status: 'pending',
      verifiedByEmail: 'stakaba-pending',
      notes: `Initiated by ${input.userEmail} via Stakaba ${input.environment} (${input.network})`,
      createdAt: new Date(),
      updatedAt: new Date(),
      verifiedAt: new Date(),
    })
    .returning();

  return {
    payment: serializePayment(created),
    reused: false,
    orderId: `BIZ-SUB-${created.id}`,
    idempotencyKey: cleanKey,
  };
}

/**
 * Records a direct HaloPesa transfer (0616085714 · AHMADI SEIF ATHUMANI) strictly as PENDING.
 * Never self-activates subscriptions from client-submitted reference codes.
 */
export async function createManualHaloPesaPayment(input: {
  businessId: number;
  subscriptionId: number;
  userEmail: string;
  planCode: PaidPlanCode;
  durationMonths: number;
  senderPhone: string;
  transactionReference: string;
}): Promise<SubscriptionPaymentDto> {
  const planDef = PLAN_BY_CODE[input.planCode];
  if (!planDef || planDef.priceTzs <= 0) {
    throw new StakabaError('Chagua mpango sahihi wa kulipia.', 400, 'INVALID_PLAN');
  }

  const months = Math.min(12, Math.max(1, Math.round(input.durationMonths)));
  const amountTzs = Math.round(planDef.priceTzs * months);
  const cleanRef = input.transactionReference.trim().toUpperCase().slice(0, 80);
  if (cleanRef.length < 4) {
    throw new StakabaError('Weka kumbukumbu (Transaction ID) sahihi ya HaloPesa.', 400, 'INVALID_REFERENCE');
  }

  const duplicate = await db
    .select({ id: subscriptionPayments.id })
    .from(subscriptionPayments)
    .where(eq(subscriptionPayments.paymentReference, cleanRef))
    .limit(1);

  if (duplicate[0]) {
    throw new StakabaError(
      'Kumbukumbu hii ya malipo tayari imetumwa. Tafadhali subiri uthibitisho au wasiliana WhatsApp.',
      409,
      'DUPLICATE_REFERENCE',
    );
  }

  const now = new Date();
  const [created] = await db
    .insert(subscriptionPayments)
    .values({
      businessId: input.businessId,
      subscriptionId: input.subscriptionId,
      planCode: input.planCode,
      amountTzs,
      currency: 'TZS',
      provider: 'manual',
      environment: 'manual',
      paymentMethod: 'HaloPesa',
      network: 'HaloPesa',
      mobileNumber: input.senderPhone.trim().slice(0, 32),
      paymentReference: cleanRef,
      idempotencyKey: `halopesa-${input.businessId}-${cleanRef}`,
      durationMonths: months,
      status: 'pending',
      verifiedByEmail: 'halopesa-pending',
      notes: `Direct HaloPesa transfer to 0616085714 (AHMADI SEIF ATHUMANI) submitted by ${input.userEmail || 'owner'}`,
      createdAt: now,
      updatedAt: now,
      verifiedAt: now,
    })
    .returning();

  return serializePayment(created);
}

export async function attachStakabaReference(
  paymentId: number,
  businessId: number,
  internalReference: string,
): Promise<SubscriptionPaymentDto> {
  const [updated] = await db
    .update(subscriptionPayments)
    .set({
      paymentReference: internalReference.trim(),
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(subscriptionPayments.id, paymentId),
        eq(subscriptionPayments.businessId, businessId),
      ),
    )
    .returning();

  if (!updated) {
    throw new StakabaError('Pending payment record not found.', 404, 'PAYMENT_NOT_FOUND');
  }
  return serializePayment(updated);
}

export async function markStakabaPaymentFailedLocal(
  paymentId: number,
  businessId: number,
  reason: string,
  status: 'failed' | 'cancelled' = 'failed',
): Promise<SubscriptionPaymentDto | null> {
  const [updated] = await db
    .update(subscriptionPayments)
    .set({
      status,
      failureReason: reason.trim().slice(0, 300),
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(subscriptionPayments.id, paymentId),
        eq(subscriptionPayments.businessId, businessId),
        eq(subscriptionPayments.status, 'pending'),
      ),
    )
    .returning();

  return updated ? serializePayment(updated) : null;
}

export async function cancelPendingStakabaPayment(
  paymentId: number,
  businessId: number,
): Promise<{ ok: true; payment: SubscriptionPaymentDto } | { ok: false; status: 400 | 404; error: string }> {
  const rows = await db
    .select()
    .from(subscriptionPayments)
    .where(
      and(
        eq(subscriptionPayments.id, paymentId),
        eq(subscriptionPayments.businessId, businessId),
      ),
    )
    .limit(1);

  const row = rows[0];
  if (!row) {
    return { ok: false, status: 404, error: 'Payment transaction not found.' };
  }
  if (row.status === 'verified') {
    return {
      ok: false,
      status: 400,
      error: 'A verified payment cannot be cancelled.',
    };
  }
  if (row.status === 'cancelled') {
    return { ok: true, payment: serializePayment(row) };
  }
  if (row.status !== 'pending') {
    return {
      ok: false,
      status: 400,
      error: `Cannot cancel a payment with status "${row.status}".`,
    };
  }

  const [updated] = await db
    .update(subscriptionPayments)
    .set({
      status: 'cancelled',
      failureReason: 'Cancelled by customer before verification completed.',
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(subscriptionPayments.id, paymentId),
        eq(subscriptionPayments.businessId, businessId),
        eq(subscriptionPayments.status, 'pending'),
      ),
    )
    .returning();

  return { ok: true, payment: serializePayment(updated ?? row) };
}

export interface SettlementResult {
  payment: SubscriptionPaymentDto;
  subscription: typeof subscriptions.$inferSelect | null;
  verifiedStatus: StakabaTransactionDetails['status'];
  alreadyProcessed: boolean;
  activated: boolean;
  message: string;
}

/**
 * Authoritatively verifies a Stakaba payment server-to-server and activates/upgrades
 * the business subscription ONLY when Stakaba confirms:
 * - status === 'SUCCESS'
 * - currency === 'TZS'
 * - grossAmount === stored payment.amountTzs
 * - internalReference === stored payment.paymentReference
 *
 * Uses a PostgreSQL transaction with row-level locking (`FOR UPDATE`) so concurrent
 * webhooks + manual verify calls can never double-activate or double-extend a subscription.
 */
export async function verifyAndSettleStakabaPayment(input: {
  paymentId?: number;
  internalReference?: string;
  businessId?: number; // REQUIRED when called from authenticated customer route
  source: 'customer_poll' | 'webhook' | 'admin_check';
}): Promise<SettlementResult> {
  // 1. Locate payment row first (outside lock) so we know its Stakaba internalReference
  const lookupRows = input.paymentId
    ? await db
        .select()
        .from(subscriptionPayments)
        .where(
          input.businessId
            ? and(
                eq(subscriptionPayments.id, input.paymentId),
                eq(subscriptionPayments.businessId, input.businessId),
              )
            : eq(subscriptionPayments.id, input.paymentId),
        )
        .limit(1)
    : input.internalReference
      ? await db
          .select()
          .from(subscriptionPayments)
          .where(
            input.businessId
              ? and(
                  eq(subscriptionPayments.paymentReference, input.internalReference.trim()),
                  eq(subscriptionPayments.businessId, input.businessId),
                )
              : eq(subscriptionPayments.paymentReference, input.internalReference.trim()),
          )
          .limit(1)
      : [];

  const initialRow = lookupRows[0];
  if (!initialRow) {
    throw new StakabaError('Payment transaction not found.', 404, 'PAYMENT_NOT_FOUND');
  }
  if (initialRow.provider !== 'stakaba') {
    throw new StakabaError('This payment was not initiated through Stakaba.', 400, 'NOT_STAKABA_PAYMENT');
  }
  if (initialRow.status === 'verified') {
    const subRows = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.id, initialRow.subscriptionId))
      .limit(1);
    return {
      payment: serializePayment(initialRow),
      subscription: subRows[0] ?? null,
      verifiedStatus: 'SUCCESS',
      alreadyProcessed: true,
      activated: false,
      message: 'Payment was already verified and subscription is active.',
    };
  }
  if (!initialRow.paymentReference) {
    throw new StakabaError(
      'This payment does not have a Stakaba transaction reference yet.',
      400,
      'MISSING_PROVIDER_REFERENCE',
    );
  }

  // 2. Authoritative server-to-server call to Stakaba API (NEVER trust client/webhook body!)
  const txData = await fetchStakabaTransaction(initialRow.paymentReference);

  // 3. Atomic row-locked settlement in PostgreSQL
  return await db.transaction(async (tx) => {
    const lockedRows = await tx
      .select()
      .from(subscriptionPayments)
      .where(eq(subscriptionPayments.id, initialRow.id))
      .for('update')
      .limit(1);

    const payment = lockedRows[0];
    if (!payment) {
      throw new StakabaError('Payment record disappeared during verification.', 404, 'PAYMENT_NOT_FOUND');
    }

    // Double-check after acquiring FOR UPDATE lock
    if (payment.status === 'verified') {
      const subRows = await tx
        .select()
        .from(subscriptions)
        .where(eq(subscriptions.id, payment.subscriptionId))
        .limit(1);
      return {
        payment: serializePayment(payment),
        subscription: subRows[0] ?? null,
        verifiedStatus: 'SUCCESS',
        alreadyProcessed: true,
        activated: false,
        message: 'Payment was already verified and subscription is active.',
      };
    }

    // Strict reference match
    if (txData.internalReference !== payment.paymentReference) {
      throw new StakabaError(
        'Transaction reference mismatch during verification.',
        409,
        'REFERENCE_MISMATCH',
      );
    }

    // Non-terminal PENDING state
    if (txData.status === 'PENDING' || txData.status === 'UNKNOWN') {
      const [updatedPending] = await tx
        .update(subscriptionPayments)
        .set({
          providerTransactionId: txData.id || payment.providerTransactionId,
          updatedAt: new Date(),
        })
        .where(eq(subscriptionPayments.id, payment.id))
        .returning();
      return {
        payment: serializePayment(updatedPending ?? payment),
        subscription: null,
        verifiedStatus: 'PENDING',
        alreadyProcessed: false,
        activated: false,
        message: 'Payment is still pending confirmation from your mobile money provider.',
      };
    }

    // FAILED or CANCELLED state
    if (txData.status === 'FAILED' || txData.status === 'CANCELLED') {
      const nextStatus = txData.status === 'CANCELLED' ? 'cancelled' : 'failed';
      // Preserve an existing customer 'cancelled' status if already cancelled
      const finalStatus = payment.status === 'cancelled' ? 'cancelled' : nextStatus;
      const [updatedFailed] = await tx
        .update(subscriptionPayments)
        .set({
          status: finalStatus,
          providerTransactionId: txData.id || payment.providerTransactionId,
          providerReference: txData.providerReference || payment.providerReference,
          failureReason:
            finalStatus === 'cancelled'
              ? 'Payment was cancelled before completion.'
              : 'Payment was declined, failed, or expired at the mobile money provider.',
          updatedAt: new Date(),
        })
        .where(eq(subscriptionPayments.id, payment.id))
        .returning();

      return {
        payment: serializePayment(updatedFailed ?? payment),
        subscription: null,
        verifiedStatus: txData.status,
        alreadyProcessed: false,
        activated: false,
        message:
          finalStatus === 'cancelled'
            ? 'Payment was cancelled. Your subscription plan was not changed.'
            : 'Payment failed or was declined. Your subscription plan was not changed.',
      };
    }

    // SUCCESS: Strictly verify currency and exact amount BEFORE activating subscription!
    if (txData.currency !== 'TZS') {
      const [flagged] = await tx
        .update(subscriptionPayments)
        .set({
          status: 'failed',
          failureReason: `Currency mismatch: expected TZS, received ${txData.currency || 'unknown'}.`,
          providerTransactionId: txData.id || payment.providerTransactionId,
          updatedAt: new Date(),
        })
        .where(eq(subscriptionPayments.id, payment.id))
        .returning();

      throw new StakabaError(
        `Payment currency mismatch (expected TZS, got ${txData.currency || 'unknown'}). Subscription not activated.`,
        409,
        'CURRENCY_MISMATCH',
      );
    }

    if (txData.grossAmount !== payment.amountTzs) {
      await tx
        .update(subscriptionPayments)
        .set({
          status: 'failed',
          failureReason: `Amount mismatch: expected TZS ${payment.amountTzs}, received TZS ${txData.grossAmount}.`,
          providerTransactionId: txData.id || payment.providerTransactionId,
          updatedAt: new Date(),
        })
        .where(eq(subscriptionPayments.id, payment.id));

      throw new StakabaError(
        `Payment amount mismatch (expected TZS ${payment.amountTzs}, got TZS ${txData.grossAmount}). Subscription not activated.`,
        409,
        'AMOUNT_MISMATCH',
      );
    }

    const planCode = payment.planCode as PlanCode;
    const planDef = PLAN_BY_CODE[planCode];
    if (!planDef || planDef.code === 'free') {
      throw new StakabaError('Invalid target plan on payment record.', 400, 'INVALID_PLAN');
    }

    // Lock subscription row as well
    const subRows = await tx
      .select()
      .from(subscriptions)
      .where(
        and(
          eq(subscriptions.id, payment.subscriptionId),
          eq(subscriptions.businessId, payment.businessId),
        ),
      )
      .for('update')
      .limit(1);

    const sub = subRows[0];
    if (!sub) {
      throw new StakabaError('Subscription record not found.', 404, 'SUBSCRIPTION_NOT_FOUND');
    }

    const baseTime =
      sub.expiresAt && new Date(sub.expiresAt).getTime() > Date.now()
        ? new Date(sub.expiresAt)
        : new Date();
    const nextExpiry = new Date(baseTime);
    nextExpiry.setMonth(nextExpiry.getMonth() + Math.max(1, payment.durationMonths));

    const [updatedSub] = await tx
      .update(subscriptions)
      .set({
        planCode: planDef.code,
        status: 'active',
        priceTzs: planDef.priceTzs,
        productLimit: planDef.productLimit,
        userLimit: planDef.userLimit,
        pendingUpgradePlan: null,
        pendingRequestedAt: null,
        expiresAt: nextExpiry,
        updatedAt: new Date(),
      })
      .where(eq(subscriptions.id, sub.id))
      .returning();

    const now = new Date();
    const [updatedPayment] = await tx
      .update(subscriptionPayments)
      .set({
        status: 'verified',
        providerTransactionId: txData.id || payment.providerTransactionId,
        providerReference: txData.providerReference || payment.providerReference,
        feeTzs: txData.stakabaFee + txData.providerFee,
        netAmountTzs: txData.netAmount,
        failureReason: null,
        verifiedByEmail: `stakaba-${input.source}`,
        verifiedAt: now,
        updatedAt: now,
      })
      .where(eq(subscriptionPayments.id, payment.id))
      .returning();

    await emitNotification(tx, payment.businessId, {
      type: 'payment_confirmed',
      severity: 'success',
      dedupKey: `sub_pay:${payment.id}`,
      titleKey: 'subPaymentTitle',
      messageKey: 'subPaymentMsg',
      params: {
        plan: planDef.code,
        amount: payment.amountTzs,
        reference: payment.paymentReference,
      },
    });

    return {
      payment: serializePayment(updatedPayment),
      subscription: updatedSub,
      verifiedStatus: 'SUCCESS',
      alreadyProcessed: false,
      activated: true,
      message: `Payment verified! Your ${planDef.name} is now active.`,
    };
  });
}

/**
 * Idempotently records a Stakaba webhook delivery keyed on (transactionId, status).
 * Returns { isDuplicate: true } if this exact event was already received before.
 */
export async function recordWebhookEventIdempotent(input: {
  dedupKey: string;
  eventType: string;
  internalReference: string;
  providerTransactionId: string | null;
  status: string;
  signatureVerified: boolean;
  payloadJson: string;
}): Promise<{ id: number; isDuplicate: boolean }> {
  const inserted = await db
    .insert(paymentWebhookEvents)
    .values({
      provider: 'stakaba',
      dedupKey: input.dedupKey,
      eventType: input.eventType,
      internalReference: input.internalReference,
      providerTransactionId: input.providerTransactionId,
      status: input.status,
      signatureVerified: input.signatureVerified,
      serverVerified: false,
      payloadJson: input.payloadJson.slice(0, 10_000),
      processingResult: 'received',
    })
    .onConflictDoNothing({ target: paymentWebhookEvents.dedupKey })
    .returning({ id: paymentWebhookEvents.id });

  if (!inserted[0]) {
    return { id: 0, isDuplicate: true };
  }
  return { id: inserted[0].id, isDuplicate: false };
}

export async function updateWebhookEventResult(
  id: number,
  serverVerified: boolean,
  processingResult: string,
): Promise<void> {
  if (!id) return;
  await db
    .update(paymentWebhookEvents)
    .set({
      serverVerified,
      processingResult: processingResult.slice(0, 240),
    })
    .where(eq(paymentWebhookEvents.id, id));
}
