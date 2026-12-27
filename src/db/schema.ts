import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  customType,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return 'bytea';
  },
});

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull(),
    phone: text('phone').notNull().default(''),
    phoneNormalized: text('phone_normalized'),
    fullName: text('full_name').notNull().default(''),
    preferredLanguage: text('preferred_language').notNull().default('sw'), // 'sw' | 'en'
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('users_phone_normalized_uidx')
      .on(table.phoneNormalized)
      .where(sql`${table.phoneNormalized} IS NOT NULL AND ${table.phoneNormalized} <> ''`),
  ],
);

export const businesses = pgTable(
  'businesses',
  {
    id: serial('id').primaryKey(),
    ownerUserId: integer('owner_user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    name: text('name').notNull(),
    category: text('category').notNull(),
    phone: text('phone').notNull(),
    location: text('location').notNull(),
    logoDataUrl: text('logo_data_url'),
    currency: text('currency').notNull().default('TZS'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('businesses_owner_idx').on(table.ownerUserId)],
);

export const subscriptions = pgTable(
  'subscriptions',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    planCode: text('plan_code').notNull().default('free'), // free | basic | standard | premium
    status: text('status').notNull().default('active'),
    priceTzs: integer('price_tzs').notNull().default(0),
    productLimit: integer('product_limit'), // null means unlimited
    userLimit: integer('user_limit').notNull().default(1),
    pendingUpgradePlan: text('pending_upgrade_plan'),
    pendingRequestedAt: timestamp('pending_requested_at'),
    expiresAt: timestamp('expires_at'),
    startedAt: timestamp('started_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('subscriptions_business_idx').on(table.businessId)],
);

export const products = pgTable(
  'products',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    sku: text('sku').notNull().default(''),
    barcode: text('barcode'),
    category: text('category').notNull().default('General'),
    unit: text('unit').notNull().default('pcs'),
    buyingPriceTzs: integer('buying_price_tzs').notNull().default(0),
    sellingPriceTzs: integer('selling_price_tzs').notNull(),
    stockQty: integer('stock_qty').notNull().default(0),
    lowStockThreshold: integer('low_stock_threshold').notNull().default(5),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('products_business_idx').on(table.businessId),
    uniqueIndex('products_business_barcode_uidx')
      .on(table.businessId, table.barcode)
      .where(sql`${table.barcode} IS NOT NULL AND ${table.barcode} <> ''`),
  ],
);

export const customers = pgTable(
  'customers',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    phone: text('phone').notNull().default(''),
    email: text('email').notNull().default(''),
    address: text('address').notNull().default(''),
    debtBalanceTzs: integer('debt_balance_tzs').notNull().default(0),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('customers_business_idx').on(table.businessId)],
);

export const suppliers = pgTable(
  'suppliers',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    contactPerson: text('contact_person').notNull().default(''),
    phone: text('phone').notNull().default(''),
    email: text('email').notNull().default(''),
    category: text('category').notNull().default('General'),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('suppliers_business_idx').on(table.businessId)],
);

export const sales = pgTable(
  'sales',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    customerId: integer('customer_id').references(() => customers.id, {
      onDelete: 'set null',
    }),
    productId: integer('product_id').references(() => products.id, {
      onDelete: 'set null',
    }),
    itemName: text('item_name').notNull(),
    quantity: integer('quantity').notNull(),
    unitPriceTzs: integer('unit_price_tzs').notNull(),
    unitCostTzs: integer('unit_cost_tzs').notNull().default(0),
    totalTzs: integer('total_tzs').notNull(),
    paymentMethod: text('payment_method').notNull().default('Cash'),
    paymentStatus: text('payment_status').notNull().default('Paid'), // Paid | Credit
    notes: text('notes').notNull().default(''),
    soldAt: timestamp('sold_at').defaultNow().notNull(),
  },
  (table) => [
    index('sales_business_idx').on(table.businessId),
    index('sales_sold_at_idx').on(table.soldAt),
  ],
);

export const expenses = pgTable(
  'expenses',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    category: text('category').notNull(),
    amountTzs: integer('amount_tzs').notNull(),
    paymentMethod: text('payment_method').notNull().default('Cash'),
    notes: text('notes').notNull().default(''),
    incurredAt: timestamp('incurred_at').defaultNow().notNull(),
  },
  (table) => [
    index('expenses_business_idx').on(table.businessId),
    index('expenses_incurred_at_idx').on(table.incurredAt),
  ],
);

export const subscriptionPayments = pgTable(
  'subscription_payments',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    subscriptionId: integer('subscription_id')
      .references(() => subscriptions.id, { onDelete: 'cascade' })
      .notNull(),
    planCode: text('plan_code').notNull(), // basic | standard | premium
    amountTzs: integer('amount_tzs').notNull().default(0),
    currency: text('currency').notNull().default('TZS'),
    provider: text('provider').notNull().default('manual'), // manual | stakaba
    environment: text('environment').notNull().default('manual'), // manual | sandbox | live
    paymentMethod: text('payment_method').notNull().default('M-Pesa'),
    network: text('network'), // Mpesa | TigoPesa | AirtelMoney | HaloPesa
    mobileNumber: text('mobile_number'),
    paymentReference: text('payment_reference').notNull().default(''),
    providerTransactionId: text('provider_transaction_id'),
    providerReference: text('provider_reference'),
    idempotencyKey: text('idempotency_key'),
    feeTzs: integer('fee_tzs').notNull().default(0),
    netAmountTzs: integer('net_amount_tzs').notNull().default(0),
    durationMonths: integer('duration_months').notNull().default(1),
    status: text('status').notNull().default('verified'), // pending | verified | failed | cancelled | rejected
    failureReason: text('failure_reason'),
    verifiedByEmail: text('verified_by_email').notNull(),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
    verifiedAt: timestamp('verified_at').defaultNow().notNull(),
  },
  (table) => [
    index('subscription_payments_business_idx').on(table.businessId),
    index('subscription_payments_status_idx').on(table.status),
    uniqueIndex('subscription_payments_reference_uidx')
      .on(table.paymentReference)
      .where(sql`${table.paymentReference} <> ''`),
    uniqueIndex('subscription_payments_idempotency_uidx')
      .on(table.idempotencyKey)
      .where(sql`${table.idempotencyKey} IS NOT NULL AND ${table.idempotencyKey} <> ''`),
  ],
);

export const paymentWebhookEvents = pgTable(
  'payment_webhook_events',
  {
    id: serial('id').primaryKey(),
    provider: text('provider').notNull().default('stakaba'),
    dedupKey: text('dedup_key').notNull().unique(),
    eventType: text('event_type').notNull(),
    internalReference: text('internal_reference').notNull().default(''),
    providerTransactionId: text('provider_transaction_id'),
    status: text('status').notNull().default(''),
    signatureVerified: boolean('signature_verified').notNull().default(false),
    serverVerified: boolean('server_verified').notNull().default(false),
    payloadJson: text('payload_json').notNull().default('{}'),
    processingResult: text('processing_result').notNull().default('received'),
    receivedAt: timestamp('received_at').defaultNow().notNull(),
  },
  (table) => [
    index('payment_webhook_events_ref_idx').on(table.internalReference),
  ],
);

export const debts = pgTable(
  'debts',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    customerId: integer('customer_id')
      .references(() => customers.id, { onDelete: 'cascade' })
      .notNull(),
    saleId: integer('sale_id')
      .references(() => sales.id, { onDelete: 'set null' })
      .unique(),
    description: text('description').notNull().default(''),
    originalAmountTzs: integer('original_amount_tzs').notNull(),
    amountPaidTzs: integer('amount_paid_tzs').notNull().default(0),
    balanceTzs: integer('balance_tzs').notNull(),
    status: text('status').notNull().default('Pending'), // Pending | Partially Paid | Paid | Overdue
    debtDate: timestamp('debt_date').defaultNow().notNull(),
    dueDate: timestamp('due_date'),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('debts_business_idx').on(table.businessId),
    index('debts_customer_idx').on(table.customerId),
    index('debts_status_idx').on(table.status),
    index('debts_due_date_idx').on(table.dueDate),
  ],
);

export const debtPayments = pgTable(
  'debt_payments',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    debtId: integer('debt_id')
      .references(() => debts.id, { onDelete: 'cascade' })
      .notNull(),
    customerId: integer('customer_id')
      .references(() => customers.id, { onDelete: 'cascade' })
      .notNull(),
    amountTzs: integer('amount_tzs').notNull(),
    paymentMethod: text('payment_method').notNull().default('Cash'),
    reference: text('reference').notNull().default(''),
    idempotencyKey: text('idempotency_key').unique(),
    notes: text('notes').notNull().default(''),
    paidAt: timestamp('paid_at').defaultNow().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('debt_payments_business_idx').on(table.businessId),
    index('debt_payments_debt_idx').on(table.debtId),
    index('debt_payments_customer_idx').on(table.customerId),
  ],
);

export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    type: text('type').notNull(), // low_stock | out_of_stock | plan_limit | subscription_expiry | sale_recorded | payment_confirmed
    severity: text('severity').notNull().default('info'), // info | warning | danger | success
    dedupKey: text('dedup_key').notNull(),
    titleKey: text('title_key').notNull(),
    messageKey: text('message_key').notNull(),
    paramsJson: text('params_json').notNull().default('{}'),
    isRead: boolean('is_read').notNull().default(false),
    readAt: timestamp('read_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('notifications_business_dedup_uidx').on(table.businessId, table.dedupKey),
    index('notifications_business_read_idx').on(table.businessId, table.isRead),
  ],
);

export const aiConversations = pgTable(
  'ai_conversations',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull().default('New conversation'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('ai_conversations_business_idx').on(table.businessId),
    index('ai_conversations_updated_idx').on(table.businessId, table.updatedAt),
  ],
);

export const aiMessages = pgTable(
  'ai_messages',
  {
    id: serial('id').primaryKey(),
    conversationId: integer('conversation_id')
      .references(() => aiConversations.id, { onDelete: 'cascade' })
      .notNull(),
    businessId: integer('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    role: text('role').notNull(), // user | assistant
    content: text('content').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('ai_messages_conversation_idx').on(table.conversationId, table.createdAt),
    index('ai_messages_business_idx').on(table.businessId),
  ],
);

export const aiMonthlyUsage = pgTable(
  'ai_monthly_usage',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    billingMonth: text('billing_month').notNull(), // YYYY-MM (UTC)
    messagesUsed: integer('messages_used').notNull().default(0),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('ai_monthly_usage_business_month_uidx').on(
      table.businessId,
      table.billingMonth,
    ),
    index('ai_monthly_usage_business_idx').on(table.businessId),
  ],
);

export const usersRelations = relations(users, ({ one }) => ({
  business: one(businesses, {
    fields: [users.id],
    references: [businesses.ownerUserId],
  }),
}));

export const businessesRelations = relations(businesses, ({ one, many }) => ({
  owner: one(users, {
    fields: [businesses.ownerUserId],
    references: [users.id],
  }),
  subscription: one(subscriptions, {
    fields: [businesses.id],
    references: [subscriptions.businessId],
  }),
  products: many(products),
  customers: many(customers),
  suppliers: many(suppliers),
  sales: many(sales),
  expenses: many(expenses),
  debts: many(debts),
  debtPayments: many(debtPayments),
  notifications: many(notifications),
  aiConversations: many(aiConversations),
  aiMonthlyUsage: many(aiMonthlyUsage),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  business: one(businesses, {
    fields: [products.businessId],
    references: [businesses.id],
  }),
  sales: many(sales),
}));

export const customersRelations = relations(customers, ({ one, many }) => ({
  business: one(businesses, {
    fields: [customers.businessId],
    references: [businesses.id],
  }),
  sales: many(sales),
  debts: many(debts),
  debtPayments: many(debtPayments),
}));

export const suppliersRelations = relations(suppliers, ({ one }) => ({
  business: one(businesses, {
    fields: [suppliers.businessId],
    references: [businesses.id],
  }),
}));

export const salesRelations = relations(sales, ({ one }) => ({
  business: one(businesses, {
    fields: [sales.businessId],
    references: [businesses.id],
  }),
  customer: one(customers, {
    fields: [sales.customerId],
    references: [customers.id],
  }),
  product: one(products, {
    fields: [sales.productId],
    references: [products.id],
  }),
  debt: one(debts, {
    fields: [sales.id],
    references: [debts.saleId],
  }),
}));

export const expensesRelations = relations(expenses, ({ one }) => ({
  business: one(businesses, {
    fields: [expenses.businessId],
    references: [businesses.id],
  }),
}));

export const debtsRelations = relations(debts, ({ one, many }) => ({
  business: one(businesses, {
    fields: [debts.businessId],
    references: [businesses.id],
  }),
  customer: one(customers, {
    fields: [debts.customerId],
    references: [customers.id],
  }),
  sale: one(sales, {
    fields: [debts.saleId],
    references: [sales.id],
  }),
  payments: many(debtPayments),
}));

export const debtPaymentsRelations = relations(debtPayments, ({ one }) => ({
  business: one(businesses, {
    fields: [debtPayments.businessId],
    references: [businesses.id],
  }),
  debt: one(debts, {
    fields: [debtPayments.debtId],
    references: [debts.id],
  }),
  customer: one(customers, {
    fields: [debtPayments.customerId],
    references: [customers.id],
  }),
}));

export const notificationsRelations = relations(notifications, ({ one }) => ({
  business: one(businesses, {
    fields: [notifications.businessId],
    references: [businesses.id],
  }),
}));

export const aiConversationsRelations = relations(aiConversations, ({ one, many }) => ({
  business: one(businesses, {
    fields: [aiConversations.businessId],
    references: [businesses.id],
  }),
  messages: many(aiMessages),
}));

export const aiMessagesRelations = relations(aiMessages, ({ one }) => ({
  conversation: one(aiConversations, {
    fields: [aiMessages.conversationId],
    references: [aiConversations.id],
  }),
  business: one(businesses, {
    fields: [aiMessages.businessId],
    references: [businesses.id],
  }),
}));

export const aiMonthlyUsageRelations = relations(aiMonthlyUsage, ({ one }) => ({
  business: one(businesses, {
    fields: [aiMonthlyUsage.businessId],
    references: [businesses.id],
  }),
}));

export const tutorialVideos = pgTable('tutorial_videos', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  videoSource: text('video_source').notNull().default('none'), // 'none' | 'url' | 'upload'
  videoUrl: text('video_url'),
  videoMimeType: text('video_mime_type'),
  videoFileName: text('video_file_name'),
  videoSizeBytes: integer('video_size_bytes'),
  captionsVtt: text('captions_vtt'),
  durationLabel: text('duration_label'),
  isNew: boolean('is_new').notNull().default(false),
  updatedByEmail: text('updated_by_email'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const tutorialVideoBlobs = pgTable('tutorial_video_blobs', {
  slug: text('slug')
    .primaryKey()
    .references(() => tutorialVideos.slug, { onDelete: 'cascade' }),
  mimeType: text('mime_type').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  content: bytea('content').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const tutorialVideosRelations = relations(tutorialVideos, ({ one }) => ({
  blob: one(tutorialVideoBlobs, {
    fields: [tutorialVideos.slug],
    references: [tutorialVideoBlobs.slug],
  }),
}));

export const tutorials = pgTable(
  'tutorials',
  {
    id: serial('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    sortOrder: integer('sort_order').notNull().default(1),
    title: text('title').notNull(),
    featureTag: text('feature_tag').notNull().default(''),
    shortDescription: text('short_description').notNull(),
    category: text('category').notNull().default('mwanzo'), // 'mwanzo' | 'mauzo' | 'fedha' | 'ripoti'
    visualKey: text('visual_key').notNull().default('dashboard'),
    targetSection: text('target_section').notNull().default('dashboard'),
    targetLabel: text('target_label').notNull().default('Fungua Sehemu Hii'),
    estimatedMinutes: integer('estimated_minutes').notNull().default(3),
    meaning: text('meaning').notNull().default(''),
    importance: text('importance').notNull().default(''),
    stepsJson: text('steps_json').notNull().default('[]'),
    exampleScenario: text('example_scenario').notNull().default(''),
    exampleOutcome: text('example_outcome').notNull().default(''),
    tipsJson: text('tips_json').notNull().default('[]'),
    mistakesJson: text('mistakes_json').notNull().default('[]'),
    isPublished: boolean('is_published').notNull().default(true),
    isFeatured: boolean('is_featured').notNull().default(false),
    updatedByEmail: text('updated_by_email'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('tutorials_order_idx').on(table.sortOrder)],
);

export const tutorialImages = pgTable(
  'tutorial_images',
  {
    id: serial('id').primaryKey(),
    tutorialId: integer('tutorial_id')
      .references(() => tutorials.id, { onDelete: 'cascade' })
      .notNull(),
    stepIndex: integer('step_index'), // null = cover screenshot
    caption: text('caption').notNull().default(''),
    annotationsJson: text('annotations_json').notNull().default('[]'),
    mimeType: text('mime_type').notNull(),
    imageDataUrl: text('image_data_url').notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    uploadedByEmail: text('uploaded_by_email'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('tutorial_images_tutorial_idx').on(table.tutorialId)],
);

export const tutorialProgress = pgTable(
  'tutorial_progress',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    tutorialId: integer('tutorial_id')
      .references(() => tutorials.id, { onDelete: 'cascade' })
      .notNull(),
    completedStepsJson: text('completed_steps_json').notNull().default('[]'),
    lastStepIndex: integer('last_step_index').notNull().default(0),
    isCompleted: boolean('is_completed').notNull().default(false),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('tutorial_progress_user_tutorial_uidx').on(table.userId, table.tutorialId),
    index('tutorial_progress_user_idx').on(table.userId),
  ],
);

export const tutorialsRelations = relations(tutorials, ({ many }) => ({
  images: many(tutorialImages),
  progress: many(tutorialProgress),
}));

export const tutorialImagesRelations = relations(tutorialImages, ({ one }) => ({
  tutorial: one(tutorials, {
    fields: [tutorialImages.tutorialId],
    references: [tutorials.id],
  }),
}));

export const tutorialProgressRelations = relations(tutorialProgress, ({ one }) => ({
  user: one(users, {
    fields: [tutorialProgress.userId],
    references: [users.id],
  }),
  tutorial: one(tutorials, {
    fields: [tutorialProgress.tutorialId],
    references: [tutorials.id],
  }),
}));

export const staffMembers = pgTable(
  'staff_members',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    email: text('email').notNull(),
    fullName: text('full_name').notNull().default(''),
    role: text('role').notNull().default('cashier'), // 'cashier'
    status: text('status').notNull().default('active'), // 'active' | 'disabled'
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('staff_members_business_email_uidx').on(table.businessId, table.email),
    index('staff_members_email_idx').on(table.email),
    index('staff_members_user_idx').on(table.userId),
  ],
);

export const staffMembersRelations = relations(staffMembers, ({ one }) => ({
  business: one(businesses, {
    fields: [staffMembers.businessId],
    references: [businesses.id],
  }),
  user: one(users, {
    fields: [staffMembers.userId],
    references: [users.id],
  }),
}));

