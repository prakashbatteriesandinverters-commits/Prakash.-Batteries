/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  Product,
  Warehouse,
  WarehouseStock,
  Customer,
  Vendor,
  Invoice,
  PurchaseBill,
  Expense,
  AuditLog,
  BusinessProfile,
  UserRole,
  StockTransfer,
  StockAdjustment
} from "../types";
import { DEFAULT_WHATSAPP_TEMPLATE } from "../utils/whatsapp";

export const initialBusinessProfile: BusinessProfile = {
  name: "Prakash Battery & Inverters",
  logoUrl: "/pbi-logo.png",
  gstin: "27ASIPP2128C1ZY",
  pan: "ASIPP2128C",
  address: "Shop No 1, Pawar Properties, Grant Rd,\nOpp. to Police Station, Rakshak Nagar,\nKharadi, Pune, Maharashtra - 411014",
  phone: "+91 79726 84197 / +91 99223 27731",
  email: "bestbatterywala@gmail.com",
  bankName: "HDFC Bank",
  bankAccountNo: "50100234567890",
  bankIfsc: "HDFC0000123",
  invoicePrefix: "INVDDMMYYYYNO",
  invoiceNextNumber: 1,
  whatsappMessageTemplate: DEFAULT_WHATSAPP_TEMPLATE
};

export const initialWarehouses: Warehouse[] = [
  {
    id: "w-1",
    name: "Main Branch (Kharadi)",
    address: "Shop No 1, Pawar Properties, Grant Rd, Opp. Police Station, Kharadi, Pune, Maharashtra - 411014",
    active: true
  }
];

export const initialWarehouseStocks: WarehouseStock[] = [];
export const initialProducts: Product[] = [];
export const initialCustomers: Customer[] = [];
export const initialVendors: Vendor[] = [];
export const initialInvoices: Invoice[] = [];
export const initialSalesHistory: any[] = [];
export const initialPurchaseBills: PurchaseBill[] = [];
export const initialExpenses: Expense[] = [];
export const initialAuditLogs: AuditLog[] = [];
export const initialTransfers: StockTransfer[] = [];
export const initialAdjustments: StockAdjustment[] = [];
