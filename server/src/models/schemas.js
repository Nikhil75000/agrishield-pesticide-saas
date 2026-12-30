import mongoose from 'mongoose';

const { Schema } = mongoose;

const OrganizationSchema = new Schema(
  {
    name: { type: String, required: true },
    shopTier: { type: String, enum: ['small', 'medium', 'wholesale'], default: 'wholesale' },
    gstin: String,
    phone: String,
    email: String,
    address: String,
    city: String,
    state: String,
    upiId: String,
    invoicePrefix: { type: String, default: 'AS' },
    maxDiscountPercent: { type: Number, default: 12 },
    lowStockDefault: { type: Number, default: 20 },
    expiryAlertDays: { type: Number, default: 90 },
    currency: { type: String, default: 'INR' },
    ownerName: { type: String, default: '' },
    ownerPicture: { type: String, default: '' },
    authSettings: {
      googleClientId: String,
      oidcIssuer: String,
      oidcClientId: String,
      oidcClientSecret: String,
      oidcRedirectUri: String,
    },
    aiSettings: {
      geminiApiKey: String,
      groqApiKey: String,
      hfApiToken: String,
      whatsappAccessToken: String,
      whatsappPhoneNumberId: String,
      weatherLat: { type: Number, default: 19.9975 },
      weatherLon: { type: Number, default: 73.7898 },
      weatherLocationName: { type: String, default: 'Nashik, Maharashtra' },
    },
  },
  { timestamps: true }
);

const BranchSchema = new Schema(
  {
    orgId: { type: String, index: true },
    name: { type: String, required: true },
    code: { type: String, required: true },
    address: String,
    city: String,
    state: String,
    phone: String,
    licenceNo: String,
    isMain: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const UserSchema = new Schema(
  {
    orgId: { type: String, index: true },
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    phone: String,
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['owner', 'manager', 'cashier', 'storekeeper'], default: 'cashier' },
    branchId: String,
    avatarUrl: { type: String, default: '' },
    authProvider: { type: String, enum: ['local', 'google', 'oidc'], default: 'local' },
    oidcSub: { type: String, default: '' },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const ProductSchema = new Schema(
  {
    orgId: { type: String, index: true },
    brand: { type: String, required: true },
    technicalName: { type: String, required: true },
    formulation: String,
    packSize: String,
    company: String,
    hsnCode: { type: String, default: '3808' },
    gstRate: { type: Number, default: 18 },
    mrp: { type: Number, default: 0 },
    sellingPrice: { type: Number, default: 0 },
    dealerPrice: { type: Number, default: 0 },
    purchasePrice: { type: Number, default: 0 },
    barcode: String,
    unit: { type: String, default: 'bottle' },
    baseUnit: { type: String, default: 'ml' },
    baseUnitQty: { type: Number, default: 500 },
    unitsPerCarton: { type: Number, default: 20 },
    reorderLevel: { type: Number, default: 25 },
    category: { type: String, default: 'Insecticide' },
    crops: [String],
    season: { type: String, enum: ['Kharif', 'Rabi', 'Both'], default: 'Both' },
    banned: { type: Boolean, default: false },
    recalled: { type: Boolean, default: false },
    recallReason: String,
  },
  { timestamps: true }
);

const BatchSchema = new Schema(
  {
    orgId: { type: String, index: true },
    productId: { type: String, required: true },
    branchId: { type: String, required: true },
    batchNo: { type: String, required: true },
    mfgDate: String,
    expiryDate: { type: String, required: true },
    qty: { type: Number, default: 0 },
    damagedQty: { type: Number, default: 0 },
    purchaseRate: { type: Number, default: 0 },
    mrp: { type: Number, default: 0 },
    supplierId: String,
    invoiceNo: String,
    lastSoldAt: String,
  },
  { timestamps: true }
);

const SupplierSchema = new Schema(
  {
    orgId: { type: String, index: true },
    name: { type: String, required: true },
    gstin: String,
    phone: String,
    email: String,
    address: String,
    leadTimeDays: { type: Number, default: 5 },
    creditDays: { type: Number, default: 30 },
    balance: { type: Number, default: 0 },
  },
  { timestamps: true }
);

const PurchaseSchema = new Schema(
  {
    orgId: { type: String, index: true },
    poNumber: String,
    invoiceNo: String,
    invoiceDate: String,
    supplierId: String,
    supplierName: String,
    branchId: String,
    type: { type: String, enum: ['purchase', 'return', 'expiry_claim'], default: 'purchase' },
    status: { type: String, enum: ['draft', 'ordered', 'received', 'returned'], default: 'received' },
    items: [
      {
        productId: String,
        brand: String,
        batchNo: String,
        mfgDate: String,
        expiryDate: String,
        qty: Number,
        rate: Number,
        gstRate: Number,
        mrp: Number,
        schemeFreeQty: { type: Number, default: 0 },
      },
    ],
    subtotal: Number,
    gstAmount: Number,
    discount: { type: Number, default: 0 },
    creditNoteAmount: { type: Number, default: 0 },
    total: Number,
    paidAmount: { type: Number, default: 0 },
    dueDate: String,
    schemeNotes: String,
    ocrSource: { type: Boolean, default: false },
    createdBy: String,
  },
  { timestamps: true }
);

const CustomerSchema = new Schema(
  {
    orgId: { type: String, index: true },
    name: { type: String, required: true },
    phone: String,
    village: String,
    crops: [String],
    landAreaAcres: { type: Number, default: 0 },
    creditLimit: { type: Number, default: 25000 },
    balance: { type: Number, default: 0 },
    harvestRepaymentDate: String,
    loyaltyPoints: { type: Number, default: 0 },
    optedInWhatsApp: { type: Boolean, default: true },
    customerType: { type: String, enum: ['farmer', 'dealer'], default: 'farmer' },
    lastPurchaseDate: String,
  },
  { timestamps: true }
);

const SaleSchema = new Schema(
  {
    orgId: { type: String, index: true },
    invoiceNo: { type: String, required: true },
    date: String,
    branchId: String,
    customerId: String,
    customerName: String,
    customerPhone: String,
    items: [
      {
        productId: String,
        brand: String,
        technicalName: String,
        batchId: String,
        batchNo: String,
        expiryDate: String,
        hsnCode: String,
        qty: Number,
        unit: String,
        rate: Number,
        mrp: Number,
        gstRate: Number,
        discountPercent: { type: Number, default: 0 },
        taxableAmount: Number,
        gstAmount: Number,
        lineTotal: Number,
      },
    ],
    subtotal: Number,
    gstAmount: Number,
    discount: { type: Number, default: 0 },
    discountPercent: { type: Number, default: 0 },
    total: Number,
    paymentMode: { type: String, enum: ['cash', 'upi', 'card', 'credit', 'mixed'], default: 'cash' },
    paidAmount: Number,
    dueAmount: { type: Number, default: 0 },
    status: { type: String, enum: ['completed', 'returned', 'offline_synced'], default: 'completed' },
    unusualDiscountFlag: { type: Boolean, default: false },
    offlineId: String,
    notes: String,
    createdBy: String,
  },
  { timestamps: true }
);

const LedgerEntrySchema = new Schema(
  {
    orgId: { type: String, index: true },
    entityType: { type: String, enum: ['customer', 'supplier'], required: true },
    entityId: { type: String, required: true },
    entityName: String,
    date: String,
    type: String,
    referenceNo: String,
    debit: { type: Number, default: 0 },
    credit: { type: Number, default: 0 },
    balanceAfter: { type: Number, default: 0 },
    notes: String,
    createdBy: String,
  },
  { timestamps: true }
);

const ExpenseSchema = new Schema(
  {
    orgId: { type: String, index: true },
    branchId: String,
    date: String,
    category: String,
    description: String,
    amount: Number,
    paymentMode: String,
    createdBy: String,
  },
  { timestamps: true }
);

const CashClosingSchema = new Schema(
  {
    orgId: { type: String, index: true },
    branchId: String,
    date: String,
    openingCash: Number,
    cashSales: Number,
    cashExpenses: Number,
    expectedCash: Number,
    actualCash: Number,
    variance: Number,
    closedBy: String,
    notes: String,
  },
  { timestamps: true }
);

const LicenceSchema = new Schema(
  {
    orgId: { type: String, index: true },
    branchId: String,
    type: String,
    licenceNo: String,
    issuedBy: String,
    issueDate: String,
    expiryDate: String,
    notes: String,
  },
  { timestamps: true }
);

const AuditLogSchema = new Schema(
  {
    orgId: { type: String, index: true },
    userId: String,
    userName: String,
    role: String,
    action: String,
    entity: String,
    entityId: String,
    summary: String,
    details: Schema.Types.Mixed,
    timestamp: String,
  },
  { timestamps: true }
);

const CropLabelSchema = new Schema(
  {
    crop: String,
    pestOrDisease: String,
    productId: String,
    brand: String,
    technicalName: String,
    dosagePerLitre: String,
    dosagePerAcre: String,
    waitingPeriodDays: Number,
    approvedSource: String,
    notes: String,
  },
  { timestamps: true }
);

const DiseaseScanSchema = new Schema(
  {
    orgId: { type: String, index: true },
    customerId: String,
    customerName: String,
    crop: String,
    symptoms: String,
    imageName: String,
    detectedDisease: String,
    confidence: Number,
    status: { type: String, enum: ['pending_review', 'expert_approved'], default: 'pending_review' },
    matchedLabelId: String,
    advice: String,
    expertNotes: String,
  },
  { timestamps: true }
);

const TransferSchema = new Schema(
  {
    orgId: { type: String, index: true },
    fromBranchId: String,
    fromBranchName: String,
    toBranchId: String,
    toBranchName: String,
    productId: String,
    brand: String,
    batchId: String,
    batchNo: String,
    qty: Number,
    status: { type: String, enum: ['in_transit', 'completed'], default: 'completed' },
    requestedBy: String,
    notes: String,
  },
  { timestamps: true }
);

const DeliverySchema = new Schema(
  {
    orgId: { type: String, index: true },
    saleId: String,
    invoiceNo: String,
    customerName: String,
    village: String,
    phone: String,
    address: String,
    driverName: String,
    status: { type: String, enum: ['packed', 'dispatched', 'delivered'], default: 'packed' },
    scheduledDate: String,
    notes: String,
  },
  { timestamps: true }
);

const ReminderSchema = new Schema(
  {
    orgId: { type: String, index: true },
    type: String,
    title: String,
    message: String,
    targetPhone: String,
    status: { type: String, enum: ['pending', 'sent', 'approved'], default: 'pending' },
    dueDate: String,
    channel: { type: String, default: 'whatsapp' },
    payload: Schema.Types.Mixed,
  },
  { timestamps: true }
);

const ChatMessageSchema = new Schema(
  {
    orgId: { type: String, index: true },
    sessionId: String,
    role: { type: String, enum: ['user', 'assistant'] },
    text: String,
    language: String,
    pendingAction: Schema.Types.Mixed,
    actionStatus: String,
    createdAtIso: String,
  },
  { timestamps: true }
);

const OidcClientSchema = new Schema(
  {
    orgId: { type: String, index: true },
    name: { type: String, required: true },
    clientId: { type: String, required: true, unique: true },
    clientSecret: { type: String, required: true },
    redirectUris: [String],
    scopes: { type: [String], default: ['openid', 'profile', 'email'] },
    active: { type: Boolean, default: true },
    createdBy: String,
  },
  { timestamps: true }
);

export const Models = {
  organizations: mongoose.models.Organization || mongoose.model('Organization', OrganizationSchema),
  branches: mongoose.models.Branch || mongoose.model('Branch', BranchSchema),
  users: mongoose.models.User || mongoose.model('User', UserSchema),
  products: mongoose.models.Product || mongoose.model('Product', ProductSchema),
  batches: mongoose.models.Batch || mongoose.model('Batch', BatchSchema),
  suppliers: mongoose.models.Supplier || mongoose.model('Supplier', SupplierSchema),
  purchases: mongoose.models.Purchase || mongoose.model('Purchase', PurchaseSchema),
  customers: mongoose.models.Customer || mongoose.model('Customer', CustomerSchema),
  sales: mongoose.models.Sale || mongoose.model('Sale', SaleSchema),
  ledgerEntries: mongoose.models.LedgerEntry || mongoose.model('LedgerEntry', LedgerEntrySchema),
  expenses: mongoose.models.Expense || mongoose.model('Expense', ExpenseSchema),
  cashClosings: mongoose.models.CashClosing || mongoose.model('CashClosing', CashClosingSchema),
  licences: mongoose.models.Licence || mongoose.model('Licence', LicenceSchema),
  auditLogs: mongoose.models.AuditLog || mongoose.model('AuditLog', AuditLogSchema),
  cropLabels: mongoose.models.CropLabel || mongoose.model('CropLabel', CropLabelSchema),
  diseaseScans: mongoose.models.DiseaseScan || mongoose.model('DiseaseScan', DiseaseScanSchema),
  transfers: mongoose.models.Transfer || mongoose.model('Transfer', TransferSchema),
  deliveries: mongoose.models.Delivery || mongoose.model('Delivery', DeliverySchema),
  reminders: mongoose.models.Reminder || mongoose.model('Reminder', ReminderSchema),
  chatMessages: mongoose.models.ChatMessage || mongoose.model('ChatMessage', ChatMessageSchema),
  oidcClients: mongoose.models.OidcClient || mongoose.model('OidcClient', OidcClientSchema),
};
