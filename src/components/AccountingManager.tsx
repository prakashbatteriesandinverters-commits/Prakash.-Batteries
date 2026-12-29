/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import {
  Receipt,
  Plus,
  ArrowUpRight,
  ArrowDownRight,
  TrendingUp,
  Percent,
  CheckCircle,
  FileText,
  DollarSign,
  Briefcase,
  Users,
  Building,
  Bell,
  AlertTriangle,
  FileSpreadsheet,
  Calendar
} from "lucide-react";
import { Invoice, Expense, Customer, Vendor, UserRole, PurchaseBill, Product, Warehouse } from "../types";
import PurchasesManager from "./PurchasesManager";
import { exportGSTR1ToCSV } from "../utils/csvHelper";
import { exportGSTR1Workbook, getGstr1PeriodSummary, parseInvoiceYMD } from "../utils/gstr1Export";

interface AccountingManagerProps {
  invoices: Invoice[];
  expenses: Expense[];
  customers: Customer[];
  vendors: Vendor[];
  purchaseBills?: PurchaseBill[];
  products?: Product[];
  warehouses?: Warehouse[];
  onAddExpense: (expense: Expense) => void;
  onClearCustomerOutstanding: (customerId: string, amount: number) => void;
  onClearVendorOutstanding: (vendorId: string, amount: number) => void;
  onAddPurchaseBill?: (bill: PurchaseBill) => void;
  onReceivePurchaseStock?: (billId: string, warehouseId: string) => void;
  onLogAudit: (action: string, details: string) => void;
}

export default function AccountingManager({
  invoices,
  expenses,
  customers,
  vendors,
  purchaseBills = [],
  products = [],
  warehouses = [],
  onAddExpense,
  onClearCustomerOutstanding,
  onClearVendorOutstanding,
  onAddPurchaseBill,
  onReceivePurchaseStock,
  onLogAudit
}: AccountingManagerProps) {
  // Navigation
  const [subTab, setSubTab] = React.useState<"daybook" | "khata" | "tax" | "pl" | "purchases">("daybook");

  // Form States: Expense
  const [showExpenseModal, setShowExpenseModal] = React.useState(false);
  const [expCategory, setExpCategory] = React.useState("Salary");
  const [expAmount, setExpAmount] = React.useState<number>(0);
  const [expDesc, setExpDesc] = React.useState("");

  // Customer settlement states
  const [settleCustId, setSettleCustId] = React.useState("");
  const [settleCustAmt, setSettleCustAmt] = React.useState<number>(0);

  // Vendor settlement states
  const [settleVenId, setSettleVenId] = React.useState("");
  const [settleVenAmt, setSettleVenAmt] = React.useState<number>(0);

  // GSTR-1 Return Period Selector (default to latest non-quotation invoice month/year or current month/year)
  const defaultPeriod = React.useMemo(() => {
    const taxInvs = invoices.filter(
      (i) => i.type !== "Quotation" && !(i.invoiceNo || "").toUpperCase().startsWith("QUO")
    );
    if (taxInvs.length > 0) {
      const sorted = [...taxInvs].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      const ymd = parseInvoiceYMD(sorted[0].date);
      return { month: ymd.month, year: ymd.year };
    }
    const now = new Date();
    return { month: now.getMonth(), year: now.getFullYear() };
  }, [invoices]);

  const [gstrMonth, setGstrMonth] = React.useState<number>(defaultPeriod.month);
  const [gstrYear, setGstrYear] = React.useState<number>(defaultPeriod.year);

  const availableYears = React.useMemo(() => {
    const yrs = new Set<number>([new Date().getFullYear(), gstrYear]);
    invoices.forEach((i) => {
      if (i.date) yrs.add(parseInvoiceYMD(i.date).year);
    });
    return Array.from(yrs).sort((a, b) => b - a);
  }, [invoices, gstrYear]);

  const gstrSummary = React.useMemo(
    () => getGstr1PeriodSummary(invoices, customers, products, gstrMonth, gstrYear),
    [invoices, customers, products, gstrMonth, gstrYear]
  );

  // ---------------------------------------------------------
  // Financial Calculators
  // ---------------------------------------------------------
  const totalSales = invoices.reduce((sum, i) => sum + i.grandTotal, 0);
  const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);

  // Estimate Cost of Goods Sold (COGS) based on invoice margins (roughly 72% of sales in retail)
  const estimatedCogs = invoices.reduce((sum, i) => sum + i.grandTotal * 0.72, 0);
  const grossProfit = Math.max(0, totalSales - estimatedCogs);
  const netProfit = grossProfit - totalExpenses;

  // Tax calculations
  let cgstLiability = 0;
  let sgstLiability = 0;
  let igstLiability = 0;

  invoices.forEach((inv) => {
    const lines = inv.products || [];
    lines.forEach((product) => {
      cgstLiability += product.cgst || 0;
      sgstLiability += product.sgst || 0;
      igstLiability += product.igst || 0;
    });
  });

  const totalGstLiability = cgstLiability + sgstLiability + igstLiability;

  // ---------------------------------------------------------
  // Handlers
  // ---------------------------------------------------------
  const handleCreateExpense = (e: React.FormEvent) => {
    e.preventDefault();
    if (expAmount <= 0) {
      alert("Please provide a positive expense amount.");
      return;
    }

    const newExpense: Expense = {
      id: `exp-${Date.now()}`,
      category: expCategory as any,
      amount: expAmount,
      date: new Date().toISOString(),
      description: expDesc.trim() || "Operating Overhead",
      paymentMode: "Cash"
    };

    onAddExpense(newExpense);
    onLogAudit("Record Expense", `Recorded overhead expense: ${expCategory} worth ₹${expAmount.toLocaleString()}.`);
    alert(`Successfully recorded ₹${expAmount} operating overhead!`);
    
    setExpAmount(0);
    setExpDesc("");
    setShowExpenseModal(false);
  };

  const handleSettleCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    const cust = customers.find((c) => c.id === settleCustId);
    if (!cust) return;

    if (settleCustAmt <= 0 || settleCustAmt > cust.outstandingBalance) {
      alert(`Invalid settlement amount. Outstanding balance is ₹${cust.outstandingBalance}`);
      return;
    }

    onClearCustomerOutstanding(settleCustId, settleCustAmt);
    onLogAudit("Settle Khata Credit", `Settle ₹${settleCustAmt} of ${cust.name}'s outstanding credit book balance.`);
    alert(`Successfully recorded ₹${settleCustAmt} customer receipt!`);
    setSettleCustId("");
    setSettleCustAmt(0);
  };

  const handleSettleVendor = (e: React.FormEvent) => {
    e.preventDefault();
    const ven = vendors.find((v) => v.id === settleVenId);
    if (!ven) return;

    if (settleVenAmt <= 0 || settleVenAmt > ven.outstandingBalance) {
      alert(`Invalid settlement amount. Outstanding balance is ₹${ven.outstandingBalance}`);
      return;
    }

    onClearVendorOutstanding(settleVenId, settleVenAmt);
    onLogAudit("Pay Vendor Khata", `Settle ₹${settleVenAmt} of ${ven.name}'s procurement dues.`);
    alert(`Successfully recorded ₹${settleVenAmt} cash payment to vendor!`);
    setSettleVenId("");
    setSettleVenAmt(0);
  };

  const triggerMockReminder = (name: string, phone: string, amount: number) => {
    alert(`WhatsApp Ledger Reminder Prepared!\nRecipient: ${name} (${phone})\nMessage: "Dear Sir, please clear your outstanding Khata balance of ₹${amount.toLocaleString()} at our storefront. Thank you!"`);
  };

  return (
    <div className="space-y-6">
      
      {/* Sub Tabs controller */}
      <div className="flex border-b border-slate-200 gap-6 shrink-0">
        {[
          { id: "daybook", label: "Ledger Daybook" },
          { id: "purchases", label: "Purchases & POs" },
          { id: "khata", label: "Customer & Vendor Khata" },
          { id: "tax", label: "GST Liability Statement" },
          { id: "pl", label: "Dynamic Profit & Loss" }
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setSubTab(tab.id as any)}
            className={`pb-3 text-xs font-bold tracking-tight border-b-2 transition-all cursor-pointer ${
              subTab === tab.id
                ? "border-emerald-600 text-emerald-600 font-black"
                : "border-transparent text-slate-400 hover:text-slate-600"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: Ledger Daybook */}
      {subTab === "daybook" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          <div className="lg:col-span-2 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500">Chronological daybook combining storefront sales and operational cash outflows.</span>
              <button
                onClick={() => setShowExpenseModal(true)}
                className="bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs px-3.5 py-2 rounded-xl flex items-center space-x-1 cursor-pointer"
              >
                <Plus size={13} />
                <span>Post Expense</span>
              </button>
            </div>

            {/* Daybook listing */}
            <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/50 text-[10px] font-bold text-slate-400 uppercase tracking-wider font-mono">
                    <th className="py-3 px-4">Transaction Details</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4 text-right">Inflow (+)</th>
                    <th className="py-3 px-4 text-right">Outflow (-)</th>
                    <th className="py-3 px-4">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {/* Map Invoices */}
                  {invoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-50/30">
                      <td className="py-3.5 px-4">
                        <span className="font-bold text-slate-800 block">Sale Invoice Receipt</span>
                        <span className="text-[10px] font-mono font-bold text-slate-400 mt-0.5">{inv.invoiceNo} • {inv.customerName} • <span className="text-blue-600 font-extrabold">{inv.shopBranch || "Branch 1"}</span></span>
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-slate-500">Commercial Sale</td>
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-emerald-600">
                        ₹{inv.grandTotal.toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-slate-400">—</td>
                      <td className="py-3.5 px-4 font-mono text-slate-400">
                        {new Date(inv.date).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                  {/* Map Expenses */}
                  {expenses.map((exp) => (
                    <tr key={exp.id} className="hover:bg-slate-50/30">
                      <td className="py-3.5 px-4">
                        <span className="font-bold text-slate-800 block">{exp.description || "Overhead Outflow"}</span>
                        <span className="text-[10px] font-mono text-slate-400 mt-0.5">Payment Mode: {exp.paymentMode}</span>
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-slate-500">{exp.category}</td>
                      <td className="py-3.5 px-4 text-right font-mono text-slate-400">—</td>
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-rose-600">
                        ₹{exp.amount.toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-slate-400">
                        {new Date(exp.date).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Quick Expense stats card */}
          <div className="space-y-5">
            <div className="bg-white border border-slate-200 p-5 rounded-2xl shadow-sm space-y-4">
              <h4 className="font-bold text-sm tracking-tight text-slate-900 pb-2 border-b">Overhead Cash Flow Breakdowns</h4>
              <div className="space-y-3 font-mono text-xs text-slate-500">
                <div className="flex justify-between">
                  <span>Store Operational Inflow:</span>
                  <span className="font-bold text-emerald-600">₹{totalSales.toLocaleString()}</span>
                </div>
                <div className="flex justify-between">
                  <span>Operational Outflow (Salary etc):</span>
                  <span className="font-bold text-rose-600">₹{totalExpenses.toLocaleString()}</span>
                </div>
                <div className="h-[1px] bg-slate-100" />
                <div className="flex justify-between text-slate-800 text-sm font-bold">
                  <span>Net Ledger Flow:</span>
                  <span>₹{(totalSales - totalExpenses).toLocaleString()}</span>
                </div>
              </div>
            </div>
          </div>

        </div>
      )}

      {/* TAB 1.5: Purchases & POs */}
      {subTab === "purchases" && (
        <PurchasesManager
          purchaseBills={purchaseBills}
          vendors={vendors}
          products={products}
          warehouses={warehouses}
          onAddPurchaseBill={onAddPurchaseBill!}
          onReceivePurchaseStock={onReceivePurchaseStock!}
          onLogAudit={onLogAudit}
        />
      )}

      {/* TAB 2: Customer & Vendor Khata */}
      {subTab === "khata" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          
          {/* Customer Khata outstanding ledger */}
          <div className="bg-white border border-slate-200 p-5 rounded-2xl shadow-sm">
            <div className="flex justify-between items-center pb-3 border-b mb-4">
              <h4 className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
                <Users size={16} className="text-emerald-600" /> Customer Credit Book (Khata Book)
              </h4>
              <span className="text-xs font-mono font-bold text-slate-500">
                ₹{customers.reduce((s, c) => s + c.outstandingBalance, 0).toLocaleString()} Dues
              </span>
            </div>

            <div className="space-y-3 max-h-[360px] overflow-y-auto mb-5">
              {customers.filter(c => c.outstandingBalance > 0).map((c) => (
                <div key={c.id} className="p-3 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between hover:bg-slate-100/50 transition-all">
                  <div>
                    <span className="font-bold text-slate-800 block">{c.name}</span>
                    <span className="text-[10px] text-slate-400 font-mono">Phone: {c.phone}</span>
                  </div>
                  <div className="text-right pl-4">
                    <span className="block text-xs font-bold text-rose-600 font-mono">₹{c.outstandingBalance.toLocaleString()} Due</span>
                    <button
                      onClick={() => triggerMockReminder(c.name, c.phone, c.outstandingBalance)}
                      className="text-[10px] text-emerald-600 font-bold hover:underline flex items-center space-x-0.5 mt-1 cursor-pointer ml-auto"
                    >
                      <Bell size={10} />
                      <span>Reminder</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Settlement form */}
            <form onSubmit={handleSettleCustomer} className="p-3.5 bg-emerald-50/50 rounded-xl border border-emerald-100/50 space-y-3 text-xs">
              <div className="text-[10px] uppercase font-mono font-bold text-emerald-800">Clear Customer Outstanding</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <select
                  value={settleCustId}
                  onChange={(e) => setSettleCustId(e.target.value)}
                  className="bg-white border rounded p-1.5 cursor-pointer text-xs"
                >
                  <option value="">Select Debtor...</option>
                  {customers.filter(c => c.outstandingBalance > 0).map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                <input
                  type="number"
                  placeholder="Settlement Amt (₹)"
                  value={settleCustAmt || ""}
                  onChange={(e) => setSettleCustAmt(parseFloat(e.target.value) || 0)}
                  className="bg-white border rounded p-1.5 font-mono text-xs"
                />
              </div>
              <button type="submit" className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-1.5 rounded text-xs cursor-pointer">
                Commit Credit Settlement Receipt
              </button>
            </form>
          </div>

          {/* Vendor Credit ledger */}
          <div className="bg-white border border-slate-200 p-5 rounded-2xl shadow-sm">
            <div className="flex justify-between items-center pb-3 border-b mb-4">
              <h4 className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
                <Building size={16} className="text-emerald-600" /> Supplier Procurement Payable Book
              </h4>
              <span className="text-xs font-mono font-bold text-slate-500">
                ₹{vendors.reduce((s, v) => s + v.outstandingBalance, 0).toLocaleString()} Payable
              </span>
            </div>

            <div className="space-y-3 max-h-[360px] overflow-y-auto mb-5">
              {vendors.filter(v => v.outstandingBalance > 0).map((v) => (
                <div key={v.id} className="p-3 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between hover:bg-slate-100/50 transition-all">
                  <div>
                    <span className="font-bold text-slate-800 block">{v.name}</span>
                    <span className="text-[10px] text-slate-400 font-mono">GSTIN: {v.gstin || "Unregistered"}</span>
                  </div>
                  <div className="text-right">
                    <span className="block text-xs font-bold text-rose-600 font-mono">₹{v.outstandingBalance.toLocaleString()} Dues</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Vendor Settlement Form */}
            <form onSubmit={handleSettleVendor} className="p-3.5 bg-slate-100 rounded-xl border space-y-3 text-xs">
              <div className="text-[10px] uppercase font-mono font-bold text-slate-700">Clear Vendor Procurement Outstanding</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <select
                  value={settleVenId}
                  onChange={(e) => setSettleVenId(e.target.value)}
                  className="bg-white border rounded p-1.5 cursor-pointer text-xs"
                >
                  <option value="">Select Supplier...</option>
                  {vendors.filter(v => v.outstandingBalance > 0).map((v) => (
                    <option key={v.id} value={v.id}>{v.name}</option>
                  ))}
                </select>
                <input
                  type="number"
                  placeholder="Pay Amount (₹)"
                  value={settleVenAmt || ""}
                  onChange={(e) => setSettleVenAmt(parseFloat(e.target.value) || 0)}
                  className="bg-white border rounded p-1.5 font-mono text-xs"
                />
              </div>
              <button type="submit" className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold py-1.5 rounded text-xs cursor-pointer">
                Commit Supplier Cash Settlement
              </button>
            </form>
          </div>

        </div>
      )}

      {/* TAB 3: GST Liability Statement */}
      {subTab === "tax" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white border border-slate-200 p-5 rounded-2xl shadow-sm space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b">
                <div>
                  <h4 className="font-bold text-sm tracking-tight text-slate-900">
                    GSTR-1 &amp; GST-3B Return Summary — {gstrSummary.periodLabel}
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Prakash Battery &amp; Inverters • GSTIN: <span className="font-mono font-bold text-slate-700">27ASIPP2128C1ZY</span> • Maharashtra
                  </p>
                </div>

                {/* Month / Year Selector */}
                <div className="flex items-center gap-2">
                  <Calendar size={14} className="text-slate-400 shrink-0" />
                  <select
                    aria-label="Return Month"
                    value={gstrMonth}
                    onChange={(e) => setGstrMonth(parseInt(e.target.value, 10))}
                    className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-700 outline-none focus:border-blue-500 cursor-pointer"
                  >
                    {["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"].map((mName, idx) => (
                      <option key={mName} value={idx}>{mName}</option>
                    ))}
                  </select>
                  <select
                    aria-label="Return Year"
                    value={gstrYear}
                    onChange={(e) => setGstrYear(parseInt(e.target.value, 10))}
                    className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-700 font-mono outline-none focus:border-blue-500 cursor-pointer"
                  >
                    {availableYears.map((yr) => (
                      <option key={yr} value={yr}>{yr}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Invoices</span>
                  <span className="font-mono font-bold text-slate-900 text-sm">{gstrSummary.invoiceCount}</span>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">B2B / B2CL / B2CS</span>
                  <span className="font-mono font-bold text-slate-900 text-sm">
                    {gstrSummary.b2bCount} / {gstrSummary.b2clCount} / {gstrSummary.b2csCount}
                  </span>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Excluded (Other Months)</span>
                  <span className="font-mono font-bold text-slate-700 text-sm">{gstrSummary.excludedCount}</span>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Total Invoice Value</span>
                  <span className="font-mono font-bold text-slate-900 text-sm">₹{gstrSummary.totalInvoiceValue.toFixed(2)}</span>
                </div>
              </div>

              <div className="space-y-3 font-mono text-xs text-slate-700">
                <div className="flex justify-between items-center p-3 bg-slate-50 rounded-lg">
                  <span className="font-semibold text-slate-600">Total Taxable Value ({gstrSummary.periodLabel}):</span>
                  <span className="font-bold text-slate-900">₹{gstrSummary.totalTaxableValue.toFixed(2)}</span>
                </div>
                <div className="flex justify-between items-center p-3 bg-slate-50 rounded-lg">
                  <span className="font-semibold text-slate-600">Accrued Intra CGST (9%):</span>
                  <span className="font-bold text-slate-900">₹{gstrSummary.cgst.toFixed(2)}</span>
                </div>
                <div className="flex justify-between items-center p-3 bg-slate-50 rounded-lg">
                  <span className="font-semibold text-slate-600">Accrued Intra SGST (9%):</span>
                  <span className="font-bold text-slate-900">₹{gstrSummary.sgst.toFixed(2)}</span>
                </div>
                <div className="flex justify-between items-center p-3 bg-slate-50 rounded-lg">
                  <span className="font-semibold text-slate-600">Accrued Inter IGST (18%):</span>
                  <span className="font-bold text-slate-900">₹{gstrSummary.igst.toFixed(2)}</span>
                </div>
                <div className="h-[1px] bg-slate-200" />
                <div className="flex justify-between items-center p-3.5 bg-emerald-50 text-emerald-800 rounded-lg text-sm font-bold">
                  <span>Net GST Outward Liability ({gstrSummary.periodLabel}):</span>
                  <span>₹{(gstrSummary.cgst + gstrSummary.sgst + gstrSummary.igst).toFixed(2)}</span>
                </div>
              </div>
            </div>

            <div className="bg-slate-900 text-white p-5 rounded-2xl shadow-md border border-slate-800 flex flex-col justify-between">
              <div className="space-y-2.5">
                <h5 className="font-bold text-sm tracking-tight flex items-center gap-1.5">
                  <FileSpreadsheet size={16} className="text-emerald-400" /> Export GSTR-1 Return
                </h5>
                <p className="text-xs text-slate-400 leading-normal">
                  Generates a multi-sheet <span className="text-white font-semibold">.xlsx</span> workbook for <span className="text-emerald-400 font-semibold">{gstrSummary.periodLabel}</span> with formula totals, B2B/B2CL/B2CS splits, 6-digit HSN(B2B/B2C), docs, Missing Check, and Excluded sheets.
                </p>
                {gstrSummary.warnings.length > 0 ? (
                  <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-400/30 text-amber-200 text-[11px] flex items-start gap-2">
                    <AlertTriangle size={14} className="text-amber-400 shrink-0 mt-0.5" />
                    <span>
                      <strong>{gstrSummary.warnings.length} validation warning(s)</strong> detected below. Review before filing.
                    </span>
                  </div>
                ) : (
                  <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 text-[11px] flex items-center gap-2">
                    <CheckCircle size={14} className="text-emerald-400 shrink-0" />
                    <span>All GSTR-1 validation checks passed.</span>
                  </div>
                )}
              </div>

              <div className="space-y-2.5 mt-6">
                <button
                  type="button"
                  onClick={() => {
                    if (gstrSummary.warnings.length > 0) {
                      const previewList = gstrSummary.warnings
                        .slice(0, 5)
                        .map((w) => `• [${w.category}] ${w.reference}: ${w.message}`)
                        .join("\n");
                      const more = gstrSummary.warnings.length > 5 ? `\n...and ${gstrSummary.warnings.length - 5} more warning(s).` : "";
                      const proceed = window.confirm(
                        `GSTR-1 Validation Warnings (${gstrSummary.warnings.length}):\n\n${previewList}${more}\n\nDo you still want to download the Excel (.xlsx) workbook?`
                      );
                      if (!proceed) return;
                    }
                    const { filename } = exportGSTR1Workbook(invoices, customers, products, gstrMonth, gstrYear);
                    onLogAudit("Export GSTR-1 Excel", `Generated ${filename} for ${gstrSummary.periodLabel} (${gstrSummary.invoiceCount} invoices).`);
                  }}
                  className="w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold py-2.5 px-3 rounded-xl text-xs cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <FileSpreadsheet size={15} />
                  <span>Export GSTR-1 Excel (.xlsx)</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const monthShort = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][gstrMonth];
                    const filename = `GSTR1_${monthShort}_${gstrYear}.csv`;
                    exportGSTR1ToCSV(invoices, filename, gstrMonth, gstrYear);
                    onLogAudit("Export GST CSV", `Generated ${filename} for ${gstrSummary.periodLabel}.`);
                  }}
                  className="w-full bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-semibold py-2 px-3 rounded-xl text-xs cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <FileText size={14} />
                  <span>Export Flat CSV (.csv)</span>
                </button>
              </div>
            </div>
          </div>

          {/* Pre-Download Validation Warnings Panel */}
          <div className={`border rounded-2xl p-5 shadow-sm ${
            gstrSummary.warnings.length > 0
              ? "bg-amber-50/70 border-amber-200"
              : "bg-emerald-50/60 border-emerald-200"
          }`}>
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-black/5">
              <div className="flex items-center gap-2">
                {gstrSummary.warnings.length > 0 ? (
                  <AlertTriangle size={16} className="text-amber-600" />
                ) : (
                  <CheckCircle size={16} className="text-emerald-600" />
                )}
                <h5 className="font-bold text-xs uppercase tracking-wider text-slate-800">
                  Pre-Export GSTR-1 Validation Checks ({gstrSummary.warnings.length} Warnings)
                </h5>
              </div>
              <span className="text-[11px] font-medium text-slate-500">
                Checks HSN/SAC types, Lithium 850760, Tax totals &amp; 15-char GSTIN
              </span>
            </div>

            {gstrSummary.warnings.length === 0 ? (
              <p className="text-xs text-emerald-700 font-medium mt-3">
                No issues detected for {gstrSummary.periodLabel}. All HSN/SAC codes, lithium battery codes, tax totals, and customer GSTINs look valid.
              </p>
            ) : (
              <div className="mt-3 max-h-60 overflow-y-auto divide-y divide-amber-200/70 text-xs">
                {gstrSummary.warnings.map((w, idx) => (
                  <div key={idx} className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <div>
                      <span className="inline-block px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-bold text-[10px] mr-2">
                        {w.category}
                      </span>
                      <span className="font-bold text-slate-800">{w.reference}</span>
                    </div>
                    <span className="text-slate-600 text-[11px]">{w.message}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: Profit & Loss */}
      {subTab === "pl" && (
        <div className="max-w-2xl bg-white border border-slate-200 p-6 rounded-2xl shadow-sm space-y-6">
          <div className="pb-3 border-b border-slate-100 flex items-center justify-between">
            <h4 className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
              <TrendingUp size={16} className="text-emerald-600" /> Profit & Loss Statement
            </h4>
            <span className="text-[10px] font-mono text-slate-500">Live projection</span>
          </div>

          {/* Statement details */}
          <div className="space-y-4 font-mono text-xs">
            
            <div className="space-y-2">
              <div className="flex justify-between font-bold text-slate-800 text-sm">
                <span>Revenue from Operations</span>
                <span>₹{totalSales.toLocaleString()}</span>
              </div>
              <div className="flex justify-between text-slate-500 pl-4">
                <span>Gross Storefront Invoiced Sales</span>
                <span>₹{totalSales.toLocaleString()}</span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between font-bold text-rose-600">
                <span>Less: Cost of Goods Sold (COGS) *</span>
                <span>-₹{estimatedCogs.toLocaleString()}</span>
              </div>
              <div className="flex justify-between text-slate-500 pl-4">
                <span>Est. Cost of physical goods procured</span>
                <span>₹{estimatedCogs.toLocaleString()}</span>
              </div>
            </div>

            <div className="h-[1px] bg-slate-200" />

            <div className="flex justify-between font-bold text-slate-800 text-sm">
              <span>Gross Profit (Margin)</span>
              <span>₹{grossProfit.toLocaleString()}</span>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between font-bold text-rose-600">
                <span>Less: Operating Overhead Expenses</span>
                <span>-₹{totalExpenses.toLocaleString()}</span>
              </div>
              {expenses.map((e) => (
                <div key={e.id} className="flex justify-between text-slate-500 pl-4">
                  <span>{e.category} ({e.description || "Overhead Outflow"})</span>
                  <span>₹{e.amount.toLocaleString()}</span>
                </div>
              ))}
            </div>

            <div className="h-[2px] bg-slate-900" />

            <div className="flex justify-between font-black text-slate-950 text-base">
              <span>Net profit before Tax</span>
              <span className={netProfit >= 0 ? "text-emerald-600" : "text-rose-600"}>
                ₹{netProfit.toLocaleString()}
              </span>
            </div>

            <p className="text-[10px] text-slate-400 italic font-sans leading-relaxed pt-2">
              * Note: Cost of Goods Sold (COGS) is estimated at standard retail average ratios matching stock list selling prices. Overhead operating costs represent raw salary and packaging expenses posted in daybook.
            </p>

          </div>
        </div>
      )}

      {/* CREATE NEW EXPENSE MODAL */}
      {showExpenseModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-sm w-full shadow-2xl p-6 relative">
            <button
              onClick={() => setShowExpenseModal(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <CheckCircle className="rotate-45" size={18} />
            </button>

            <div className="flex items-center space-x-2 pb-3 border-b mb-4">
              <Receipt size={18} className="text-emerald-600" />
              <h3 className="font-bold text-slate-800">Post Overhead Expense</h3>
            </div>

            <form onSubmit={handleCreateExpense} className="space-y-4 text-xs text-slate-700">
              <div className="space-y-1">
                <label className="font-bold text-slate-500 uppercase tracking-wide">Expense Category *</label>
                <select
                  value={expCategory}
                  onChange={(e) => setExpCategory(e.target.value)}
                  className="w-full text-xs bg-slate-50 border rounded-lg p-2 outline-none focus:border-emerald-500 cursor-pointer"
                >
                  <option value="Salary">Salaries & Wages</option>
                  <option value="Rent">Store Rental</option>
                  <option value="Logistics">Transport & Fuel</option>
                  <option value="Power">Electricity & Power</option>
                  <option value="Office">Office Supplies</option>
                  <option value="Marketing">Marketing & Banners</option>
                  <option value="Packaging">Packing Box & Wraps</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-500 uppercase tracking-wide">Expense Amount (₹) *</label>
                <input
                  type="number"
                  min={1}
                  required
                  placeholder="e.g. 15000"
                  value={expAmount || ""}
                  onChange={(e) => setExpAmount(parseFloat(e.target.value) || 0)}
                  className="w-full text-xs bg-slate-50 border rounded-lg p-2 outline-none focus:border-emerald-500 font-mono"
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-500 uppercase tracking-wide">Description / Remarks *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Paid weekly shop boy allowance"
                  value={expDesc}
                  onChange={(e) => setExpDesc(e.target.value)}
                  className="w-full text-xs bg-slate-50 border rounded-lg p-2 outline-none focus:border-emerald-500"
                />
              </div>

              <div className="pt-4 border-t flex justify-end space-x-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowExpenseModal(false)}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold px-4 py-2 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-4 py-2 rounded-lg cursor-pointer"
                >
                  Post Expense Flow
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
