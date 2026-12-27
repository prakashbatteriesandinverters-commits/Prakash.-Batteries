/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export enum UserRole {
  OWNER = "Owner",
  MANAGER = "Manager",
  ACCOUNTANT = "Accountant",
  CASHIER = "Cashier",
  STAFF = "Staff"
}

export interface BusinessProfile {
  name: string;
  logoUrl?: string;
  gstin?: string;
  pan?: string;
  address: string;
  phone: string;
  email: string;
  bankName?: string;
  bankAccountNo?: string;
  bankIfsc?: string;
  invoicePrefix: string;
  invoiceNextNumber: number;
  whatsappMessageTemplate?: string;
  autoSendWhatsApp?: boolean;
}

export type ProductType = "product" | "service" | "composite" | "variant";

export interface BatchDetail {
  batchNo: string;
  expiryDate: string; // ISO date string
  stock: number;
}

export interface Product {
  id: string;
  sku: string;
  barcode: string;
  name: string;
  type: ProductType;
  description?: string;
  hsnSac?: string;
  unit: string; // e.g., 'Box', 'Piece', 'Kg', 'Litre'
  mrp: number;
  sellingPrice: number;
  purchasePrice: number;
  taxRate: number; // e.g., 5, 12, 18, 28
  category: string;
  brand: string;
  warranty?: string;
  stockLevel: number; // Total stock across all warehouses
  reorderPoint: number;
  minOrderQty?: number;
  batchEnabled?: boolean;
  batches?: BatchDetail[];
  priceLists?: {
    retail: number;
    wholesale: number;
    preferred?: number;
  };
  customFields?: Record<string, string>;
  imageUrl?: string;
  pseudoName?: string;
}

export interface Warehouse {
  id: string;
  name: string;
  address: string;
  active: boolean;
}

export interface WarehouseStock {
  productId: string;
  warehouseId: string;
  stock: number;
}

export interface StockTransfer {
  id: string;
  sourceWarehouseId: string;
  targetWarehouseId: string;
  products: {
    productId: string;
    sku: string;
    name: string;
    quantity: number;
  }[];
  status: "Pending" | "Approved" | "Rejected";
  requestedBy: string;
  requestedAt: string;
  approvedBy?: string;
  approvedAt?: string;
  remarks?: string;
}

export interface StockAdjustment {
  id: string;
  productId: string;
  warehouseId: string;
  type: "addition" | "reduction";
  quantity: number;
  reason: string;
  adjustedBy: string;
  createdAt: string;
}

export interface InvoiceProduct {
  productId: string;
  sku: string;
  name: string;
  brand?: string;
  category?: string;
  hsnSac?: string;
  warranty?: string;
  quantity: number;
  mrp: number;
  price: number; // rate after product discount
  discount: number; // flat or percentage converted
  taxRate: number;
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
}

export interface Invoice {
  id: string;
  type?: 'Invoice' | 'Quotation';
  invoiceNo: string;
  shopBranch?: 'Branch 1' | 'Branch 2' | string;
  date: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerAddress?: string;
  customerEmail?: string;
  customerGstin?: string;
  customerVehicle?: string;
  customerProfileRating?: string;
  products: InvoiceProduct[];
  subtotal: number;
  billDiscount: number; // flat discount applied to entire invoice
  totalTax: number;
  grandTotal: number;
  taxableAmount?: number;
  discountPercentage?: number;
  paymentMode: "Cash" | "UPI" | "Card" | "Credit" | "Split";
  splitPayments?: {
    cash?: number;
    upi?: number;
    card?: number;
  };
  paymentStatus: "Paid" | "Unpaid" | "Partial" | "Pending";
  paidAmount: number;
  dueAmount: number;
  dueDate?: string;
  stateOfSupply: string; // State name for GST calculation
  isGstCompliant: boolean;
  isSynced: boolean;
  offlineCreated: boolean;
  notes?: string;
  isRental?: boolean;
  rentalMonths?: number;
  rentalDeposit?: number;
}

export interface PurchaseProduct {
  productId: string;
  sku: string;
  name: string;
  quantity: number;
  cost: number;
  taxRate: number;
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
}

export interface PurchaseBill {
  id: string;
  billNo: string;
  poNo?: string;
  date: string;
  vendorId: string;
  vendorName: string;
  products: PurchaseProduct[];
  subtotal: number;
  landedCost?: number; // freight, handling etc
  totalTax: number;
  grandTotal: number;
  paymentStatus: "Paid" | "Unpaid" | "Partial";
  paidAmount?: number;
  dueAmount?: number;
  paymentMode?: string;
  isGstCompliant?: boolean;
  status?: "Draft" | "Sent" | "Received";
  remarks?: string;
  isSynced?: boolean;
  offlineCreated?: boolean;
}

export interface Vendor {
  id: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  gstin?: string;
  outstandingBalance: number;
  paymentTerms: string; // e.g., Net 30, COD
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  gstin?: string;
  vehicleNumber?: string;
  outstandingBalance: number;
  creditLimit: number;
  loyaltyPoints: number;
  group: "retail" | "wholesale" | "preferred";
  salutation?: string;
  customerType?: string;
  landmark?: string;
  city?: string;
  pincode?: string;
  gstTreatment?: string;
  stateOfSupply?: string;
  profileRating?: string;
  remarks?: string;
  totalPurchased: number;
  pendingDue: number;
  lastPurchaseDate: string;
}

export interface Expense {
  id: string;
  category: "Rent" | "Salary" | "Utility" | "Freight" | "Marketing" | "Other";
  date: string;
  amount: number;
  description: string;
  referenceNo?: string;
  paymentMode: string;
}

export interface AuditLog {
  id: string;
  userId: string;
  userName: string;
  role: UserRole;
  action: string; // e.g., 'Create Invoice', 'Edit Item', 'Adjust Stock'
  details: string;
  timestamp: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "model";
  content: string;
  timestamp: string;
}
