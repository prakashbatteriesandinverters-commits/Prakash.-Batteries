import mongoose from 'mongoose';

// Business Profile Schema
const BusinessProfileSchema = new mongoose.Schema({
  id: { type: String, default: "default" },
  name: { type: String, default: "Prakash Battery & Inverters" },
  logoUrl: String,
  gstin: String,
  pan: String,
  address: { type: String, default: "" },
  phone: { type: String, default: "" },
  email: { type: String, default: "" },
  bankName: String,
  bankAccountNo: String,
  bankIfsc: String,
  invoicePrefix: { type: String, default: "INV-" },
  invoiceNextNumber: { type: Number, default: 1001 },
  whatsappMessageTemplate: String,
  autoSendWhatsApp: { type: Boolean, default: false },
}, { strict: false });

// Product Schema
const BatchDetailSchema = new mongoose.Schema({
  batchNo: String,
  expiryDate: String,
  stock: Number,
});

const ProductSchema = new mongoose.Schema({
  id: { type: String, required: true },
  sku: { type: String, default: "" },
  barcode: { type: String, default: "" },
  name: { type: String, required: true },
  type: { type: String, default: "product" },
  description: String,
  hsnSac: String,
  unit: { type: String, default: "Piece" },
  mrp: { type: Number, default: 0 },
  sellingPrice: { type: Number, default: 0 },
  purchasePrice: { type: Number, default: 0 },
  taxRate: { type: Number, default: 0 },
  category: { type: String, default: "General" },
  brand: { type: String, default: "General" },
  warranty: String,
  pseudoName: String,
  stockLevel: { type: Number, default: 0 },
  reorderPoint: { type: Number, default: 0 },
  minOrderQty: Number,
  batchEnabled: Boolean,
  batches: [BatchDetailSchema],
  priceLists: {
    retail: Number,
    wholesale: Number,
    preferred: Number,
  },
  customFields: { type: Map, of: String },
  imageUrl: String,
}, { strict: false });

// Customer Schema
const CustomerSchema = new mongoose.Schema({
  id: { type: String, required: true },
  name: { type: String, required: true },
  phone: { type: String, default: "" },
  email: String,
  address: String,
  gstin: String,
  outstandingBalance: { type: Number, default: 0 },
  creditLimit: { type: Number, default: 0 },
  loyaltyPoints: { type: Number, default: 0 },
  group: { type: String, default: "retail" },
  salutation: String,
  customerType: String,
  landmark: String,
  city: String,
  pincode: String,
  gstTreatment: String,
  stateOfSupply: String,
  profileRating: String,
  remarks: String,
  totalPurchased: { type: Number, default: 0 },
  pendingDue: { type: Number, default: 0 },
  lastPurchaseDate: String,
}, { strict: false });

// Vendor Schema
const VendorSchema = new mongoose.Schema({
  id: { type: String, required: true },
  name: { type: String, required: true },
  phone: { type: String, default: "" },
  email: String,
  address: String,
  gstin: String,
  outstandingBalance: { type: Number, default: 0 },
  paymentTerms: { type: String, default: "Net 30" },
}, { strict: false });

// Invoice Schema
const InvoiceProductSchema = new mongoose.Schema({
  productId: String,
  sku: String,
  name: String,
  brand: String,
  category: String,
  hsnSac: String,
  warranty: String,
  pseudoName: String,
  quantity: Number,
  mrp: Number,
  price: Number,
  discount: Number,
  taxRate: Number,
  cgst: Number,
  sgst: Number,
  igst: Number,
  total: Number,
});

const InvoiceSchema = new mongoose.Schema({
  id: { type: String, required: true },
  type: { type: String, default: "Invoice" },
  invoiceNo: { type: String, default: "" },
  shopBranch: { type: String, default: "Branch 2" },
  date: { type: String, default: () => new Date().toISOString() },
  customerId: { type: String, default: "" },
  customerName: { type: String, default: "" },
  customerPhone: { type: String, default: "" },
  products: [InvoiceProductSchema],
  subtotal: { type: Number, default: 0 },
  billDiscount: { type: Number, default: 0 },
  totalTax: { type: Number, default: 0 },
  grandTotal: { type: Number, default: 0 },
  paymentMode: { type: String, default: "Cash" },
  splitPayments: {
    cash: Number,
    upi: Number,
    card: Number,
  },
  paymentStatus: { type: String, default: "Paid" },
  paidAmount: { type: Number, default: 0 },
  dueAmount: { type: Number, default: 0 },
  dueDate: String,
  stateOfSupply: { type: String, default: "" },
  isGstCompliant: Boolean,
  isSynced: Boolean,
  offlineCreated: Boolean,
  notes: String,
}, { strict: false });

// Purchase Bill Schema
const PurchaseProductSchema = new mongoose.Schema({
  productId: String,
  sku: String,
  name: String,
  quantity: Number,
  cost: Number,
  taxRate: Number,
  cgst: Number,
  sgst: Number,
  igst: Number,
  total: Number,
});

const PurchaseBillSchema = new mongoose.Schema({
  id: { type: String, required: true },
  billNo: { type: String, default: "" },
  poNo: String,
  date: { type: String, default: () => new Date().toISOString() },
  vendorId: { type: String, default: "" },
  vendorName: { type: String, default: "" },
  products: [PurchaseProductSchema],
  subtotal: { type: Number, default: 0 },
  landedCost: Number,
  totalTax: { type: Number, default: 0 },
  grandTotal: { type: Number, default: 0 },
  paymentStatus: { type: String, default: "Paid" },
  paidAmount: Number,
  dueAmount: Number,
  paymentMode: String,
  isGstCompliant: Boolean,
  status: String,
  remarks: String,
  isSynced: Boolean,
  offlineCreated: Boolean,
}, { strict: false });

// Expense Schema
const ExpenseSchema = new mongoose.Schema({
  id: { type: String, required: true },
  category: { type: String, default: "General" },
  date: { type: String, default: () => new Date().toISOString() },
  amount: { type: Number, default: 0 },
  description: { type: String, default: "" },
  referenceNo: String,
  paymentMode: { type: String, default: "Cash" },
}, { strict: false });

// Warehouse Schema
const WarehouseSchema = new mongoose.Schema({
  id: { type: String, required: true },
  name: { type: String, default: "" },
  address: { type: String, default: "" },
  active: { type: Boolean, default: true },
}, { strict: false });

// WarehouseStock Schema
const WarehouseStockSchema = new mongoose.Schema({
  productId: { type: String, required: true },
  warehouseId: { type: String, required: true },
  stock: { type: Number, default: 0 },
}, { strict: false });

// StockTransfer Schema
const StockTransferSchema = new mongoose.Schema({
  id: { type: String, required: true },
  sourceWarehouseId: { type: String, default: "" },
  targetWarehouseId: { type: String, default: "" },
  products: [{
    productId: String,
    sku: String,
    name: String,
    quantity: Number,
  }],
  status: { type: String, default: "Pending" },
  requestedBy: { type: String, default: "Admin" },
  requestedAt: { type: String, default: () => new Date().toISOString() },
  approvedBy: String,
  approvedAt: String,
  remarks: String,
}, { strict: false });

// StockAdjustment Schema
const StockAdjustmentSchema = new mongoose.Schema({
  id: { type: String, required: true },
  productId: { type: String, default: "" },
  warehouseId: { type: String, default: "" },
  type: { type: String, default: "Quantity" },
  quantity: { type: Number, default: 0 },
  reason: { type: String, default: "" },
  adjustedBy: { type: String, default: "Admin" },
  createdAt: { type: String, default: () => new Date().toISOString() },
}, { strict: false });

// AuditLog Schema
const AuditLogSchema = new mongoose.Schema({
  id: { type: String, required: true },
  userId: { type: String, default: "admin" },
  userName: { type: String, default: "Admin" },
  role: { type: String, default: "Admin" },
  action: { type: String, default: "" },
  details: { type: String, default: "" },
  timestamp: { type: String, default: () => new Date().toISOString() },
}, { strict: false });

const CounterSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true }, // e.g. 'invoice' or 'quotation'
  prefix: { type: String, default: "INV" },
  seq: { type: Number, default: 0 },
}, { strict: false });

// Compressed OpenWA (Baileys) session snapshot stored in MongoDB so restarts/redeploys never lose WhatsApp login
const OpenWaSessionBackupSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true, default: "default_baileys" },
  engine: { type: String, default: "baileys" },
  phone: String,
  pushName: String,
  fileCount: { type: Number, default: 0 },
  sizeBytes: { type: Number, default: 0 },
  payloadGzip: { type: Buffer, required: true },
  updatedAt: { type: String, default: () => new Date().toISOString() },
});

// Export all models
export const BusinessProfileModel = mongoose.model('BusinessProfile', BusinessProfileSchema);
export const ProductModel = mongoose.model('Product', ProductSchema);
export const CustomerModel = mongoose.model('Customer', CustomerSchema);
export const VendorModel = mongoose.model('Vendor', VendorSchema);
export const InvoiceModel = mongoose.model('Invoice', InvoiceSchema);
export const PurchaseBillModel = mongoose.model('PurchaseBill', PurchaseBillSchema);
export const ExpenseModel = mongoose.model('Expense', ExpenseSchema);
export const WarehouseModel = mongoose.model('Warehouse', WarehouseSchema);
export const WarehouseStockModel = mongoose.model('WarehouseStock', WarehouseStockSchema);
export const StockTransferModel = mongoose.model('StockTransfer', StockTransferSchema);
export const StockAdjustmentModel = mongoose.model('StockAdjustment', StockAdjustmentSchema);
export const AuditLogModel = mongoose.model('AuditLog', AuditLogSchema);
export const CounterModel = mongoose.model('Counter', CounterSchema);
export const OpenWaSessionBackupModel = mongoose.model('OpenWaSessionBackup', OpenWaSessionBackupSchema);
