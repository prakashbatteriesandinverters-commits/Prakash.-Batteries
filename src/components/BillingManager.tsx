import React, { useState } from "react";
import { Product, Customer, Invoice, BusinessProfile } from "../types";
import POSBilling from "./POSBilling";
import InvoiceList from "./InvoiceList";

interface BillingManagerProps {
  products: Product[];
  customers: Customer[];
  setCustomers: React.Dispatch<React.SetStateAction<Customer[]>>;
  invoices: Invoice[];
  businessProfile: BusinessProfile;
  onAddInvoice: (invoice: Invoice) => void;
  onUpdateInvoice?: (invoice: Invoice) => void;
  onUpdateCustomerBalance: (customerId: string, amount: number) => void;
  onAdjustStockLevels: (adjustments: { productId: string; qty: number }[]) => void;
  onLogAudit: (action: string, details: string) => void;
  onAddProduct: (product: Product) => void;
}

export default function BillingManager({
  products,
  customers,
  setCustomers,
  invoices,
  businessProfile,
  onAddInvoice,
  onUpdateInvoice,
  onUpdateCustomerBalance,
  onAdjustStockLevels,
  onLogAudit,
  onAddProduct
}: BillingManagerProps) {
  const [viewMode, setViewMode] = useState<"list" | "create" | "edit">("list");
  const [documentType, setDocumentType] = useState<"Invoice" | "Quotation">("Invoice");
  const [editingInvoice, setEditingInvoice] = useState<Invoice | null>(null);

  const handleInvoiceCreated = (invoice: Invoice) => {
    onAddInvoice(invoice);
    setViewMode("list");
  };

  const handleInvoiceUpdated = (invoice: Invoice) => {
    if (onUpdateInvoice) {
      onUpdateInvoice(invoice);
    }
    setEditingInvoice(null);
    setViewMode("list");
  };

  if (viewMode === "edit" && editingInvoice) {
    const isQuo = editingInvoice.type === "Quotation" || (editingInvoice.invoiceNo && editingInvoice.invoiceNo.startsWith("QUO"));
    return (
      <POSBilling
        documentType={isQuo ? "Quotation" : "Invoice"}
        initialInvoice={editingInvoice}
        invoices={invoices}
        products={products}
        customers={customers}
        setCustomers={setCustomers}
        businessProfile={businessProfile}
        onAddInvoice={handleInvoiceCreated}
        onUpdateInvoice={handleInvoiceUpdated}
        onUpdateCustomerBalance={onUpdateCustomerBalance}
        onAdjustStockLevels={onAdjustStockLevels}
        onLogAudit={onLogAudit}
        onAddProduct={onAddProduct}
        onBack={() => {
          setEditingInvoice(null);
          setViewMode("list");
        }}
      />
    );
  }

  if (viewMode === "create") {
    return (
      <POSBilling
        documentType={documentType}
        invoices={invoices}
        products={products}
        customers={customers}
        setCustomers={setCustomers}
        businessProfile={businessProfile}
        onAddInvoice={handleInvoiceCreated}
        onUpdateInvoice={handleInvoiceUpdated}
        onUpdateCustomerBalance={onUpdateCustomerBalance}
        onAdjustStockLevels={onAdjustStockLevels}
        onLogAudit={onLogAudit}
        onAddProduct={onAddProduct}
        onBack={() => setViewMode("list")}
      />
    );
  }

  return (
    <InvoiceList 
      invoices={invoices}
      customers={customers}
      businessProfile={businessProfile}
      onCreateInvoice={() => { setDocumentType("Invoice"); setViewMode("create"); }}
      onCreateQuotation={() => { setDocumentType("Quotation"); setViewMode("create"); }}
      onUpdateInvoice={onUpdateInvoice}
      onEditInvoice={(inv) => {
        setEditingInvoice(inv);
        setViewMode("edit");
      }}
    />
  );
}
