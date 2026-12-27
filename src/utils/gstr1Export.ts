import * as XLSX from "xlsx";
import { Customer, Invoice, Product } from "../types";
import { formatGstr1PlaceOfSupply } from "./gstStates";

export interface Gstr1ValidationWarning {
  category: "HSN/SAC Mismatch" | "Lithium Battery HSN" | "Tax Total Mismatch" | "Invalid GSTIN";
  reference: string;
  message: string;
}

export interface Gstr1PeriodSummary {
  month: number; // 0-11
  year: number;
  periodLabel: string;
  invoiceCount: number;
  cancelledCount: number;
  excludedCount: number;
  totalInvoiceValue: number;
  totalTaxableValue: number;
  cgst: number;
  sgst: number;
  igst: number;
  b2bCount: number;
  b2clCount: number;
  b2csCount: number;
  warnings: Gstr1ValidationWarning[];
}

const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_FULL = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function round2(val: number): number {
  return Math.round((Number(val || 0) + Number.EPSILON) * 100) / 100;
}

export function parseInvoiceYMD(dateInput?: string): { year: number; month: number; day: number } {
  if (dateInput) {
    const ymd = String(dateInput).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (ymd) {
      return {
        year: parseInt(ymd[1], 10),
        month: parseInt(ymd[2], 10) - 1,
        day: parseInt(ymd[3], 10)
      };
    }
    const d = new Date(dateInput);
    if (!isNaN(d.getTime())) {
      return { year: d.getFullYear(), month: d.getMonth(), day: d.getDate() };
    }
  }
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth(), day: now.getDate() };
}

export function formatDdMmmYyyy(dateInput?: string): string {
  const { year, month, day } = parseInvoiceYMD(dateInput);
  return `${String(day).padStart(2, "0")}-${MONTHS_SHORT[month] || "Jan"}-${year}`;
}

export function formatYmdKey(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function isQuotationDoc(inv: Invoice): boolean {
  return inv.type === "Quotation" || (inv.invoiceNo || "").trim().toUpperCase().startsWith("QUO");
}

function isCancelledInvoice(inv: Invoice): boolean {
  const statusStr = String((inv as any).status || inv.paymentStatus || "").toLowerCase();
  if (statusStr === "cancelled" || statusStr === "canceled") return true;
  if (/\bcancel(?:led|ed)?\b/i.test(inv.notes || "")) return true;
  return false;
}

function normalizeHsn6(rawHsn?: string, isService = false, category = "", name = ""): string {
  const cleaned = String(rawHsn || "").replace(/[^0-9A-Za-z]/g, "");
  if (cleaned) {
    if (cleaned.length >= 6) return cleaned.slice(0, 6);
    return cleaned.padEnd(6, "0");
  }
  const catLower = `${category} ${name}`.toLowerCase();
  if (isService || catLower.includes("service") || catLower.includes("repair")) return "998719";
  if (catLower.includes("lithium") || catLower.includes("li-ion") || catLower.includes("lifepo4")) return "850760";
  if (catLower.includes("inverter") || catLower.includes("ups")) return "850440";
  return "850720";
}

function getHsnDescription(hsn6: string, fallbackName: string, category = ""): string {
  if (hsn6 === "850720") return "Lead-Acid Electric Accumulators (Batteries)";
  if (hsn6 === "850760") return "Lithium-Ion Electric Accumulators";
  if (hsn6 === "850440") return "Static Converters / Inverters & UPS";
  if (hsn6.startsWith("99")) return "Maintenance, Repair & Installation Services";
  if (hsn6.startsWith("8544")) return "Insulated Wires & Cables";
  return category || fallbackName || "Goods";
}

interface NormalizedInvoice {
  raw: Invoice;
  invoiceNo: string;
  dateStr: string; // dd-mmm-yyyy
  ymdKey: string;  // YYYY-MM-DD
  ymd: { year: number; month: number; day: number };
  customerName: string;
  gstin: string;
  placeOfSupply: string;
  isInterState: boolean;
  isRegistered: boolean;
  isCancelled: boolean;
  invoiceValue: number;
  taxableValue: number;
  gstAmount: number;
  cgst: number;
  sgst: number;
  igst: number;
  rate: number;
}

interface PreparedGstr1 {
  periodLabel: string;
  activeInvoices: NormalizedInvoice[];
  cancelledInvoices: NormalizedInvoice[];
  excludedInvoices: NormalizedInvoice[];
  b2bInvoices: NormalizedInvoice[];
  b2clInvoices: NormalizedInvoice[];
  b2csSummary: {
    type: "OE";
    placeOfSupply: string;
    rate: number;
    taxableValue: number;
    cess: number;
  }[];
  hsnB2bRows: {
    hsn: string;
    description: string;
    uqc: string;
    totalQty: number;
    totalValue: number;
    rate: number;
    taxableValue: number;
    igst: number;
    cgst: number;
    sgst: number;
    cess: number;
  }[];
  hsnB2cRows: {
    hsn: string;
    description: string;
    uqc: string;
    totalQty: number;
    totalValue: number;
    rate: number;
    taxableValue: number;
    igst: number;
    cgst: number;
    sgst: number;
    cess: number;
  }[];
  docsRows: {
    nature: string;
    srFrom: string;
    srTo: string;
    totalNumber: number;
    cancelled: number;
  }[];
  missingGaps: {
    dateStr: string;
    series: string;
    missingInvoiceNo: string;
    reason: string;
  }[];
  missingDates: {
    dateStr: string;
    weekday: string;
    status: string;
  }[];
  warnings: Gstr1ValidationWarning[];
}

function getCreatedTs(inv: Invoice): number {
  const m = String(inv.id || "").match(/(\d{10,})$/);
  return m ? parseInt(m[1], 10) : 0;
}

function getTrailingSeq(invoiceNo: string): number {
  const m = invoiceNo.match(/(\d+)$/);
  return m ? parseInt(m[1], 10) : 0;
}

export function prepareGstr1Data(
  invoices: Invoice[],
  customers: Customer[],
  products: Product[],
  month: number,
  year: number
): PreparedGstr1 {
  const periodLabel = `${MONTHS_SHORT[month]} ${year}`;
  const customerMap = new Map<string, Customer>();
  customers.forEach((c) => {
    if (c.id) customerMap.set(c.id, c);
  });

  const productById = new Map<string, Product>();
  const productBySku = new Map<string, Product>();
  products.forEach((p) => {
    if (p.id) productById.set(p.id, p);
    if (p.sku) productBySku.set(p.sku.trim().toUpperCase(), p);
  });

  // General Rule: Each invoice number is counted once. Different invoice numbers are separate invoices.
  const dedupedMap = new Map<string, Invoice>();
  invoices.forEach((inv) => {
    if (isQuotationDoc(inv)) return;
    const key = (inv.invoiceNo || inv.id || "").trim().toUpperCase();
    if (!key) return;
    if (!dedupedMap.has(key)) {
      dedupedMap.set(key, inv);
    }
  });

  const warnings: Gstr1ValidationWarning[] = [];
  const inPeriodAll: NormalizedInvoice[] = [];
  const excludedInvoices: NormalizedInvoice[] = [];

  Array.from(dedupedMap.values()).forEach((inv) => {
    const ymd = parseInvoiceYMD(inv.date);
    const ymdKey = formatYmdKey(ymd.year, ymd.month, ymd.day);
    const dateStr = formatDdMmmYyyy(inv.date);
    const invoiceNo = (inv.invoiceNo || inv.id || "").trim();
    const cancelled = isCancelledInvoice(inv);

    const matchedCust = inv.customerId ? customerMap.get(inv.customerId) : undefined;
    const gstin = (inv.customerGstin || matchedCust?.gstin || "").trim().toUpperCase();
    const stateName = inv.stateOfSupply || matchedCust?.stateOfSupply || "Maharashtra";
    const placeOfSupply = formatGstr1PlaceOfSupply(stateName, gstin);
    const isInterState = !placeOfSupply.toLowerCase().includes("maharashtra");
    const isRegistered = gstin.length > 0;

    const invoiceValue = round2(inv.grandTotal || 0);
    const taxableValue = round2(invoiceValue / 1.18);
    const gstAmount = round2(invoiceValue - taxableValue);
    const igst = isInterState ? gstAmount : 0;
    const cgst = isInterState ? 0 : round2(gstAmount / 2);
    const sgst = isInterState ? 0 : round2(gstAmount - cgst);

    const norm: NormalizedInvoice = {
      raw: inv,
      invoiceNo,
      dateStr,
      ymdKey,
      ymd,
      customerName: inv.customerName || matchedCust?.name || "Customer",
      gstin,
      placeOfSupply,
      isInterState,
      isRegistered,
      isCancelled: cancelled,
      invoiceValue,
      taxableValue,
      gstAmount,
      cgst,
      sgst,
      igst,
      rate: 18
    };

    if (ymd.year === year && ymd.month === month) {
      inPeriodAll.push(norm);
    } else {
      excludedInvoices.push(norm);
    }
  });

  // Sort chronologically
  const sortFn = (a: NormalizedInvoice, b: NormalizedInvoice) => {
    if (a.ymdKey !== b.ymdKey) return a.ymdKey.localeCompare(b.ymdKey);
    const tsDiff = getCreatedTs(a.raw) - getCreatedTs(b.raw);
    if (tsDiff !== 0) return tsDiff;
    const seqDiff = getTrailingSeq(a.invoiceNo) - getTrailingSeq(b.invoiceNo);
    if (seqDiff !== 0) return seqDiff;
    return a.invoiceNo.localeCompare(b.invoiceNo);
  };

  inPeriodAll.sort(sortFn);
  excludedInvoices.sort(sortFn);

  const activeInvoices = inPeriodAll.filter((i) => !i.isCancelled);
  const cancelledInvoices = inPeriodAll.filter((i) => i.isCancelled);

  // Validations on active invoices in selected period
  const warnedInvalidGstins = new Set<string>();
  activeInvoices.forEach((norm) => {
    const inv = norm.raw;

    // 1. Customer GSTIN length !== 15
    if (norm.gstin.length > 0 && norm.gstin.length !== 15) {
      warnedInvalidGstins.add(norm.gstin);
      warnings.push({
        category: "Invalid GSTIN",
        reference: `${norm.invoiceNo} (${norm.customerName})`,
        message: `Customer GSTIN "${norm.gstin}" has ${norm.gstin.length} characters (must be 15).`
      });
    }

    // 2. Taxable + GST != Invoice Total
    const storedTaxable = typeof inv.taxableAmount === "number" ? inv.taxableAmount : null;
    const storedTax = typeof inv.totalTax === "number" ? inv.totalTax : null;
    if (storedTaxable !== null && storedTax !== null) {
      const storedSum = round2(storedTaxable + storedTax);
      if (Math.abs(storedSum - norm.invoiceValue) > 0.02) {
        warnings.push({
          category: "Tax Total Mismatch",
          reference: norm.invoiceNo,
          message: `Stored Taxable (₹${storedTaxable.toFixed(2)}) + GST (₹${storedTax.toFixed(2)}) = ₹${storedSum.toFixed(2)}, which differs from Invoice Total ₹${norm.invoiceValue.toFixed(2)}.`
        });
      }
    }
    const calcSum = round2(norm.taxableValue + norm.cgst + norm.sgst + norm.igst);
    if (Math.abs(calcSum - norm.invoiceValue) > 0.01) {
      warnings.push({
        category: "Tax Total Mismatch",
        reference: norm.invoiceNo,
        message: `Calculated Taxable + GST (₹${calcSum.toFixed(2)}) does not equal Invoice Total (₹${norm.invoiceValue.toFixed(2)}).`
      });
    }

    // 3 & 4. Item-level HSN/SAC type mismatch & Lithium battery HSN check
    (inv.products || []).forEach((item) => {
      const catalogProd =
        (item.productId ? productById.get(item.productId) : undefined) ||
        (item.sku ? productBySku.get(item.sku.trim().toUpperCase()) : undefined);

      const categoryText = (item.category || catalogProd?.category || "").toLowerCase();
      const nameText = (item.name || "").toLowerCase();
      const isServiceItem =
        catalogProd?.type === "service" ||
        categoryText.includes("service") ||
        categoryText.includes("repair");

      const rawCode = String(item.hsnSac || catalogProd?.hsnSac || "").replace(/[^0-9A-Za-z]/g, "");
      const hsn6 = normalizeHsn6(rawCode, isServiceItem, categoryText, nameText);

      if (rawCode) {
        if (!isServiceItem && hsn6.startsWith("99")) {
          warnings.push({
            category: "HSN/SAC Mismatch",
            reference: `${norm.invoiceNo} — ${item.name}`,
            message: `Goods item "${item.name}" is billed under service SAC code ${hsn6} (99xxxx).`
          });
        } else if (isServiceItem && !hsn6.startsWith("99")) {
          warnings.push({
            category: "HSN/SAC Mismatch",
            reference: `${norm.invoiceNo} — ${item.name}`,
            message: `Service item "${item.name}" is billed under goods HSN code ${hsn6} (expected 99xxxx).`
          });
        }
      }

      if (/lithium|li-?ion|lifepo4/i.test(`${nameText} ${categoryText}`) && hsn6 === "850720") {
        warnings.push({
          category: "Lithium Battery HSN",
          reference: `${norm.invoiceNo} — ${item.name}`,
          message: `Lithium battery "${item.name}" is billed under 850720 (should be 850760).`
        });
      }
    });
  });

  // Also check master customer list for any invalid GSTIN != 15 chars
  customers.forEach((c) => {
    const cg = (c.gstin || "").trim().toUpperCase();
    if (cg.length > 0 && cg.length !== 15 && !warnedInvalidGstins.has(cg)) {
      warnedInvalidGstins.add(cg);
      warnings.push({
        category: "Invalid GSTIN",
        reference: `Customer: ${c.name}`,
        message: `Customer GSTIN "${cg}" has ${cg.length} characters (must be 15).`
      });
    }
  });

  // Bucket Classification: b2b, b2cl, b2cs
  const b2bInvoices: NormalizedInvoice[] = [];
  const b2clInvoices: NormalizedInvoice[] = [];
  const b2csMap = new Map<string, { type: "OE"; placeOfSupply: string; rate: number; taxableValue: number; cess: number }>();

  activeInvoices.forEach((norm) => {
    if (norm.isRegistered) {
      b2bInvoices.push(norm);
    } else if (norm.isInterState && norm.invoiceValue > 100000) {
      b2clInvoices.push(norm);
    } else {
      const key = `${norm.placeOfSupply}|${norm.rate}`;
      const existing = b2csMap.get(key) || {
        type: "OE" as const,
        placeOfSupply: norm.placeOfSupply,
        rate: norm.rate,
        taxableValue: 0,
        cess: 0
      };
      existing.taxableValue = round2(existing.taxableValue + norm.taxableValue);
      b2csMap.set(key, existing);
    }
  });

  const b2csSummary = Array.from(b2csMap.values()).sort((a, b) =>
    a.placeOfSupply.localeCompare(b.placeOfSupply)
  );

  // HSN aggregation for b2b and b2c (b2cl + b2cs)
  type HsnRow = {
    hsn: string;
    description: string;
    uqc: string;
    totalQty: number;
    totalValue: number;
    rate: number;
    taxableValue: number;
    igst: number;
    cgst: number;
    sgst: number;
    cess: number;
  };

  const aggregateHsn = (list: NormalizedInvoice[]): HsnRow[] => {
    const map = new Map<string, HsnRow>();

    list.forEach((norm) => {
      const inv = norm.raw;
      const items = inv.products && inv.products.length > 0
        ? inv.products
        : [{
            productId: "fallback",
            sku: "",
            name: "Battery / Inverter Supply",
            category: "Batteries",
            hsnSac: "850720",
            quantity: 1,
            mrp: norm.invoiceValue,
            price: norm.invoiceValue,
            discount: 0,
            taxRate: 18,
            cgst: norm.cgst,
            sgst: norm.sgst,
            igst: norm.igst,
            total: norm.invoiceValue
          }];

      // Proportional split based on MRP amounts (mrp * quantity)
      const weights = items.map((it) => {
        const qty = it.quantity || 1;
        const unitMrp = it.mrp && it.mrp > 0 ? it.mrp : (it.price && it.price > 0 ? it.price : (it.total && it.total > 0 ? it.total / qty : 1));
        return unitMrp * qty;
      });
      const totalWeight = weights.reduce((s, w) => s + w, 0) || items.length;

      let assignedTaxable = 0;
      let assignedTotal = 0;

      items.forEach((it, idx) => {
        const isLast = idx === items.length - 1;
        const itemTaxable = isLast
          ? round2(norm.taxableValue - assignedTaxable)
          : round2(norm.taxableValue * (weights[idx] / totalWeight));
        const itemTotal = isLast
          ? round2(norm.invoiceValue - assignedTotal)
          : round2(norm.invoiceValue * (weights[idx] / totalWeight));

        assignedTaxable = round2(assignedTaxable + itemTaxable);
        assignedTotal = round2(assignedTotal + itemTotal);

        const itemGst = round2(itemTotal - itemTaxable);
        const itemIgst = norm.isInterState ? itemGst : 0;
        const itemCgst = norm.isInterState ? 0 : round2(itemGst / 2);
        const itemSgst = norm.isInterState ? 0 : round2(itemGst - itemCgst);

        const catalogProd =
          (it.productId ? productById.get(it.productId) : undefined) ||
          (it.sku ? productBySku.get(it.sku.trim().toUpperCase()) : undefined);

        const catText = it.category || catalogProd?.category || "";
        const isService =
          catalogProd?.type === "service" ||
          catText.toLowerCase().includes("service") ||
          catText.toLowerCase().includes("repair") ||
          String(it.hsnSac || catalogProd?.hsnSac || "").startsWith("99");

        const hsn6 = normalizeHsn6(it.hsnSac || catalogProd?.hsnSac, isService, catText, it.name);
        const uqc = hsn6.startsWith("99") || isService ? "NA" : "NOS-NUMBERS";
        const qty = uqc === "NA" ? 0 : (it.quantity || 0);
        const desc = getHsnDescription(hsn6, it.name, catText);

        const key = `${hsn6}|${norm.rate}|${uqc}`;
        const prev = map.get(key) || {
          hsn: hsn6,
          description: desc,
          uqc,
          totalQty: 0,
          totalValue: 0,
          rate: norm.rate,
          taxableValue: 0,
          igst: 0,
          cgst: 0,
          sgst: 0,
          cess: 0
        };

        prev.totalQty = round2(prev.totalQty + qty);
        prev.totalValue = round2(prev.totalValue + itemTotal);
        prev.taxableValue = round2(prev.taxableValue + itemTaxable);
        prev.igst = round2(prev.igst + itemIgst);
        prev.cgst = round2(prev.cgst + itemCgst);
        prev.sgst = round2(prev.sgst + itemSgst);

        map.set(key, prev);
      });
    });

    return Array.from(map.values()).sort((a, b) => a.hsn.localeCompare(b.hsn));
  };

  const hsnB2bRows = aggregateHsn(b2bInvoices);
  const hsnB2cRows = aggregateHsn(activeInvoices.filter((n) => !n.isRegistered));

  // docs sheet: group by series (Standard INVDDMMYYYYNN vs custom prefixes like INV000A46)
  const seriesGroups = new Map<string, NormalizedInvoice[]>();
  inPeriodAll.forEach((norm) => {
    const isStandardDaily = /^INV\d{8}\d{2,}$/i.test(norm.invoiceNo);
    const seriesKey = isStandardDaily
      ? "STD_INV_DAILY"
      : (norm.invoiceNo.replace(/\d+$/, "") || norm.invoiceNo).toUpperCase();
    if (!seriesGroups.has(seriesKey)) seriesGroups.set(seriesKey, []);
    seriesGroups.get(seriesKey)!.push(norm);
  });

  const docsRows = Array.from(seriesGroups.entries()).map(([, list]) => {
    const sorted = [...list].sort(sortFn);
    const cancelledCount = sorted.filter((x) => x.isCancelled).length;
    return {
      nature: "Invoices for outward supply",
      srFrom: sorted[0].invoiceNo,
      srTo: sorted[sorted.length - 1].invoiceNo,
      totalNumber: sorted.length,
      cancelled: cancelledCount
    };
  });

  // Missing Check:
  // 1) Gaps within each date/series
  const missingGaps: PreparedGstr1["missingGaps"] = [];
  const byDateSeries = new Map<string, { dateStr: string; seriesLabel: string; seqs: Set<number>; maxSeq: number; minSeq: number; prefix: string; isDaily: boolean }>();

  inPeriodAll.forEach((norm) => {
    const mDaily = norm.invoiceNo.match(/^(INV\d{8})(\d+)$/i);
    if (mDaily) {
      const prefix = mDaily[1].toUpperCase();
      const seq = parseInt(mDaily[2], 10);
      const key = `${norm.ymdKey}|${prefix}`;
      const entry = byDateSeries.get(key) || {
        dateStr: norm.dateStr,
        seriesLabel: prefix,
        seqs: new Set<number>(),
        maxSeq: 0,
        minSeq: seq,
        prefix,
        isDaily: true
      };
      entry.seqs.add(seq);
      if (seq > entry.maxSeq) entry.maxSeq = seq;
      if (seq < entry.minSeq) entry.minSeq = seq;
      byDateSeries.set(key, entry);
    } else {
      const mCustom = norm.invoiceNo.match(/^(.*?)(\d+)$/);
      if (mCustom) {
        const prefix = mCustom[1].toUpperCase();
        const seq = parseInt(mCustom[2], 10);
        const key = `CUSTOM|${prefix}`;
        const entry = byDateSeries.get(key) || {
          dateStr: norm.dateStr,
          seriesLabel: prefix || "Custom Series",
          seqs: new Set<number>(),
          maxSeq: 0,
          minSeq: seq,
          prefix,
          isDaily: false
        };
        entry.seqs.add(seq);
        if (seq > entry.maxSeq) entry.maxSeq = seq;
        if (seq < entry.minSeq) entry.minSeq = seq;
        byDateSeries.set(key, entry);
      }
    }
  });

  byDateSeries.forEach((entry) => {
    const startSeq = entry.isDaily ? 1 : entry.minSeq;
    for (let s = startSeq; s <= entry.maxSeq; s++) {
      if (!entry.seqs.has(s)) {
        const missingNo = entry.isDaily
          ? `${entry.prefix}${String(s).padStart(2, "0")}`
          : `${entry.prefix}${s}`;
        missingGaps.push({
          dateStr: entry.dateStr,
          series: entry.seriesLabel,
          missingInvoiceNo: missingNo,
          reason: entry.isDaily
            ? `Missing sequence #${String(s).padStart(2, "0")} within date ${entry.dateStr}`
            : `Missing sequence #${s} in series ${entry.seriesLabel}`
        });
      }
    }
  });

  // 2) Dates in selected month with no invoices
  const missingDates: PreparedGstr1["missingDates"] = [];
  const datesWithInvoices = new Set(inPeriodAll.map((n) => n.ymdKey));
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  for (let d = 1; d <= daysInMonth; d++) {
    const ymdKey = formatYmdKey(year, month, d);
    if (!datesWithInvoices.has(ymdKey)) {
      const dt = new Date(year, month, d);
      missingDates.push({
        dateStr: `${String(d).padStart(2, "0")}-${MONTHS_SHORT[month]}-${year}`,
        weekday: WEEKDAYS[dt.getDay()],
        status: "No Invoices Issued"
      });
    }
  }

  return {
    periodLabel,
    activeInvoices,
    cancelledInvoices,
    excludedInvoices,
    b2bInvoices,
    b2clInvoices,
    b2csSummary,
    hsnB2bRows,
    hsnB2cRows,
    docsRows,
    missingGaps,
    missingDates,
    warnings
  };
}

export function getGstr1PeriodSummary(
  invoices: Invoice[],
  customers: Customer[],
  products: Product[],
  month: number,
  year: number
): Gstr1PeriodSummary {
  const prep = prepareGstr1Data(invoices, customers, products, month, year);
  return {
    month,
    year,
    periodLabel: prep.periodLabel,
    invoiceCount: prep.activeInvoices.length,
    cancelledCount: prep.cancelledInvoices.length,
    excludedCount: prep.excludedInvoices.length,
    totalInvoiceValue: round2(prep.activeInvoices.reduce((s, i) => s + i.invoiceValue, 0)),
    totalTaxableValue: round2(prep.activeInvoices.reduce((s, i) => s + i.taxableValue, 0)),
    cgst: round2(prep.activeInvoices.reduce((s, i) => s + i.cgst, 0)),
    sgst: round2(prep.activeInvoices.reduce((s, i) => s + i.sgst, 0)),
    igst: round2(prep.activeInvoices.reduce((s, i) => s + i.igst, 0)),
    b2bCount: prep.b2bInvoices.length,
    b2clCount: prep.b2clInvoices.length,
    b2csCount: prep.b2csSummary.length,
    warnings: prep.warnings
  };
}

// Cell builders for SheetJS
const numCell = (v: number): XLSX.CellObject => ({ t: "n", v: round2(v), z: "0.00" });
const intCell = (v: number): XLSX.CellObject => ({ t: "n", v: Math.round(v), z: "0" });
const formulaNumCell = (f: string, fallbackV = 0): XLSX.CellObject => ({ t: "n", f, v: round2(fallbackV), z: "0.00" });
const formulaIntCell = (f: string, fallbackV = 0): XLSX.CellObject => ({ t: "n", f, v: Math.round(fallbackV), z: "0" });
const strCell = (v: string): XLSX.CellObject => ({ t: "s", v: String(v ?? "") });

function setColWidths(ws: XLSX.WorkSheet, widths: number[]) {
  ws["!cols"] = widths.map((wch) => ({ wch }));
}

function buildEmptyStandardSheet(headers: string[], widths: number[]): XLSX.WorkSheet {
  const ws = XLSX.utils.aoa_to_sheet([headers]);
  setColWidths(ws, widths);
  return ws;
}

export function exportGSTR1Workbook(
  invoices: Invoice[],
  customers: Customer[],
  products: Product[],
  month: number,
  year: number
): { filename: string; summary: Gstr1PeriodSummary } {
  const prep = prepareGstr1Data(invoices, customers, products, month, year);
  const wb = XLSX.utils.book_new();

  // Helper row references for cross-sheet Summary formulas
  const invRegRowCount = prep.activeInvoices.length;
  const invRegTotalRow = invRegRowCount > 0 ? invRegRowCount + 2 : 2;

  const b2bTotalRow = prep.b2bInvoices.length > 0 ? prep.b2bInvoices.length + 2 : 2;
  const b2clTotalRow = prep.b2clInvoices.length > 0 ? prep.b2clInvoices.length + 2 : 2;
  const b2csTotalRow = prep.b2csSummary.length > 0 ? prep.b2csSummary.length + 2 : 2;
  const hsnB2bTotalRow = prep.hsnB2bRows.length > 0 ? prep.hsnB2bRows.length + 2 : 2;
  const hsnB2cTotalRow = prep.hsnB2cRows.length > 0 ? prep.hsnB2cRows.length + 2 : 2;

  const totInvVal = round2(prep.activeInvoices.reduce((s, i) => s + i.invoiceValue, 0));
  const totTaxable = round2(prep.activeInvoices.reduce((s, i) => s + i.taxableValue, 0));
  const totCgst = round2(prep.activeInvoices.reduce((s, i) => s + i.cgst, 0));
  const totSgst = round2(prep.activeInvoices.reduce((s, i) => s + i.sgst, 0));
  const totIgst = round2(prep.activeInvoices.reduce((s, i) => s + i.igst, 0));

  // ---------------------------------------------------------------
  // 1. Summary
  // ---------------------------------------------------------------
  const summaryRows: any[][] = [
    ["GSTR-1 RETURN SUMMARY", ""],
    ["GSTIN", "27ASIPP2128C1ZY"],
    ["Trade Name", "Prakash Battery & Inverters"],
    ["State", "27-Maharashtra"],
    ["Return Period", `${MONTHS_FULL[month]} ${year}`],
    ["Number of Invoices", invRegRowCount > 0 ? formulaIntCell(`COUNTA('Invoice Register'!A2:A${invRegRowCount + 1})`, invRegRowCount) : intCell(0)],
    ["Total Invoice Value (₹)", formulaNumCell(`'Invoice Register'!D${invRegTotalRow}`, totInvVal)],
    ["Total Taxable Value (₹)", formulaNumCell(`'Invoice Register'!E${invRegTotalRow}`, totTaxable)],
    ["Total CGST (₹)", formulaNumCell(`'Invoice Register'!F${invRegTotalRow}`, totCgst)],
    ["Total SGST (₹)", formulaNumCell(`'Invoice Register'!G${invRegTotalRow}`, totSgst)],
    ["Total IGST (₹)", formulaNumCell(`'Invoice Register'!H${invRegTotalRow}`, totIgst)],
    ["", ""],
    ["RECONCILIATION CHECK", ""],
    ["HSN Taxable Total (B2B + B2C)", formulaNumCell(`'hsn(b2b)'!G${hsnB2bTotalRow}+'hsn(b2c)'!G${hsnB2cTotalRow}`, totTaxable)],
    ["B2B + B2CL + B2CS Taxable Total", formulaNumCell(`b2b!L${b2bTotalRow}+b2cl!G${b2clTotalRow}+b2cs!E${b2csTotalRow}`, totTaxable)],
    ["Check (HSN Taxable Total - B2B/B2CS Taxable Total) [Must be 0]", formulaNumCell(`B14-B15`, 0)]
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  setColWidths(wsSummary, [54, 32]);
  XLSX.utils.book_append_sheet(wb, wsSummary, "Summary");

  // ---------------------------------------------------------------
  // 2. Invoice Register
  // ---------------------------------------------------------------
  const invRegHeader = ["Invoice No", "Date", "Customer", "Invoice Value", "Taxable Value", "CGST", "SGST", "IGST"];
  const invRegData = prep.activeInvoices.map((n, idx) => {
    const r = idx + 2;
    return [
      strCell(n.invoiceNo),
      strCell(n.dateStr),
      strCell(n.customerName),
      numCell(n.invoiceValue),
      formulaNumCell(`ROUND(D${r}/1.18,2)`, n.taxableValue),
      n.isInterState ? numCell(0) : formulaNumCell(`ROUND((D${r}-E${r})/2,2)`, n.cgst),
      n.isInterState ? numCell(0) : formulaNumCell(`ROUND(D${r}-E${r}-F${r},2)`, n.sgst),
      n.isInterState ? formulaNumCell(`ROUND(D${r}-E${r},2)`, n.igst) : numCell(0)
    ];
  });
  const invRegTotRow = invRegRowCount > 0
    ? [
        strCell("TOTAL"),
        strCell(""),
        formulaIntCell(`COUNTA(A2:A${invRegRowCount + 1})`, invRegRowCount),
        formulaNumCell(`SUM(D2:D${invRegRowCount + 1})`, totInvVal),
        formulaNumCell(`SUM(E2:E${invRegRowCount + 1})`, totTaxable),
        formulaNumCell(`SUM(F2:F${invRegRowCount + 1})`, totCgst),
        formulaNumCell(`SUM(G2:G${invRegRowCount + 1})`, totSgst),
        formulaNumCell(`SUM(H2:H${invRegRowCount + 1})`, totIgst)
      ]
    : [strCell("TOTAL"), strCell(""), intCell(0), numCell(0), numCell(0), numCell(0), numCell(0), numCell(0)];
  const wsInvReg = XLSX.utils.aoa_to_sheet([invRegHeader, ...invRegData, invRegTotRow]);
  setColWidths(wsInvReg, [18, 14, 28, 16, 16, 14, 14, 14]);
  XLSX.utils.book_append_sheet(wb, wsInvReg, "Invoice Register");

  // ---------------------------------------------------------------
  // 3. b2b
  // ---------------------------------------------------------------
  const b2bHeaders = [
    "GSTIN/UIN of Recipient", "Receiver Name", "Invoice Number", "Invoice date",
    "Invoice Value", "Place Of Supply", "Reverse Charge", "Applicable % of Tax Rate",
    "Invoice Type", "E-Commerce GSTIN", "Rate", "Taxable Value", "Cess Amount"
  ];
  const b2bData = prep.b2bInvoices.map((n, idx) => {
    const r = idx + 2;
    return [
      strCell(n.gstin),
      strCell(n.customerName),
      strCell(n.invoiceNo),
      strCell(n.dateStr),
      numCell(n.invoiceValue),
      strCell(n.placeOfSupply),
      strCell("N"),
      strCell(""),
      strCell("Regular B2B"),
      strCell(""),
      intCell(n.rate),
      formulaNumCell(`ROUND(E${r}/(1+K${r}/100),2)`, n.taxableValue),
      numCell(0)
    ];
  });
  const b2bTotVal = round2(prep.b2bInvoices.reduce((s, i) => s + i.invoiceValue, 0));
  const b2bTotTax = round2(prep.b2bInvoices.reduce((s, i) => s + i.taxableValue, 0));
  const b2bTotRow = prep.b2bInvoices.length > 0
    ? [
        strCell("TOTAL"), strCell(""), formulaIntCell(`COUNTA(C2:C${prep.b2bInvoices.length + 1})`, prep.b2bInvoices.length), strCell(""),
        formulaNumCell(`SUM(E2:E${prep.b2bInvoices.length + 1})`, b2bTotVal),
        strCell(""), strCell(""), strCell(""), strCell(""), strCell(""), strCell(""),
        formulaNumCell(`SUM(L2:L${prep.b2bInvoices.length + 1})`, b2bTotTax),
        formulaNumCell(`SUM(M2:M${prep.b2bInvoices.length + 1})`, 0)
      ]
    : [strCell("TOTAL"), strCell(""), intCell(0), strCell(""), numCell(0), strCell(""), strCell(""), strCell(""), strCell(""), strCell(""), strCell(""), numCell(0), numCell(0)];
  const wsB2b = XLSX.utils.aoa_to_sheet([b2bHeaders, ...b2bData, b2bTotRow]);
  setColWidths(wsB2b, [22, 26, 18, 14, 15, 20, 14, 22, 15, 18, 8, 15, 13]);
  XLSX.utils.book_append_sheet(wb, wsB2b, "b2b");

  // ---------------------------------------------------------------
  // 4. b2cl
  // ---------------------------------------------------------------
  const b2clHeaders = [
    "Invoice Number", "Invoice date", "Invoice Value", "Place Of Supply",
    "Applicable % of Tax Rate", "Rate", "Taxable Value", "Cess Amount", "E-Commerce GSTIN"
  ];
  const b2clData = prep.b2clInvoices.map((n, idx) => {
    const r = idx + 2;
    return [
      strCell(n.invoiceNo),
      strCell(n.dateStr),
      numCell(n.invoiceValue),
      strCell(n.placeOfSupply),
      strCell(""),
      intCell(n.rate),
      formulaNumCell(`ROUND(C${r}/(1+F${r}/100),2)`, n.taxableValue),
      numCell(0),
      strCell("")
    ];
  });
  const b2clTotVal = round2(prep.b2clInvoices.reduce((s, i) => s + i.invoiceValue, 0));
  const b2clTotTax = round2(prep.b2clInvoices.reduce((s, i) => s + i.taxableValue, 0));
  const b2clTotRow = prep.b2clInvoices.length > 0
    ? [
        strCell("TOTAL"), strCell(""),
        formulaNumCell(`SUM(C2:C${prep.b2clInvoices.length + 1})`, b2clTotVal),
        strCell(""), strCell(""), strCell(""),
        formulaNumCell(`SUM(G2:G${prep.b2clInvoices.length + 1})`, b2clTotTax),
        formulaNumCell(`SUM(H2:H${prep.b2clInvoices.length + 1})`, 0),
        strCell("")
      ]
    : [strCell("TOTAL"), strCell(""), numCell(0), strCell(""), strCell(""), strCell(""), numCell(0), numCell(0), strCell("")];
  const wsB2cl = XLSX.utils.aoa_to_sheet([b2clHeaders, ...b2clData, b2clTotRow]);
  setColWidths(wsB2cl, [18, 14, 15, 20, 22, 8, 15, 13, 18]);
  XLSX.utils.book_append_sheet(wb, wsB2cl, "b2cl");

  // ---------------------------------------------------------------
  // 5. b2cs
  // ---------------------------------------------------------------
  const b2csHeaders = [
    "Type", "Place Of Supply", "Applicable % of Tax Rate", "Rate",
    "Taxable Value", "Cess Amount", "E-Commerce GSTIN"
  ];
  const b2csData = prep.b2csSummary.map((row) => [
    strCell(row.type),
    strCell(row.placeOfSupply),
    strCell(""),
    intCell(row.rate),
    numCell(row.taxableValue),
    numCell(row.cess),
    strCell("")
  ]);
  const b2csTotTax = round2(prep.b2csSummary.reduce((s, i) => s + i.taxableValue, 0));
  const b2csTotRow = prep.b2csSummary.length > 0
    ? [
        strCell("TOTAL"), strCell(""), strCell(""), strCell(""),
        formulaNumCell(`SUM(E2:E${prep.b2csSummary.length + 1})`, b2csTotTax),
        formulaNumCell(`SUM(F2:F${prep.b2csSummary.length + 1})`, 0),
        strCell("")
      ]
    : [strCell("TOTAL"), strCell(""), strCell(""), strCell(""), numCell(0), numCell(0), strCell("")];
  const wsB2cs = XLSX.utils.aoa_to_sheet([b2csHeaders, ...b2csData, b2csTotRow]);
  setColWidths(wsB2cs, [10, 22, 22, 8, 16, 14, 18]);
  XLSX.utils.book_append_sheet(wb, wsB2cs, "b2cs");

  // ---------------------------------------------------------------
  // 6. Empty GSTR-1 Offline-Tool Sheets: cdnr, cdnur, exp, at, atadj, exemp
  // ---------------------------------------------------------------
  XLSX.utils.book_append_sheet(
    wb,
    buildEmptyStandardSheet(
      ["GSTIN/UIN of Recipient", "Receiver Name", "Note Number", "Note Date", "Note Type", "Place Of Supply", "Reverse Charge", "Note Supply Type", "Note Value", "Applicable % of Tax Rate", "Rate", "Taxable Value", "Cess Amount"],
      [22, 24, 16, 14, 12, 20, 14, 16, 14, 22, 8, 15, 13]
    ),
    "cdnr"
  );
  XLSX.utils.book_append_sheet(
    wb,
    buildEmptyStandardSheet(
      ["UR Type", "Note Number", "Note Date", "Note Type", "Place Of Supply", "Note Value", "Applicable % of Tax Rate", "Rate", "Taxable Value", "Cess Amount"],
      [14, 16, 14, 12, 20, 14, 22, 8, 15, 13]
    ),
    "cdnur"
  );
  XLSX.utils.book_append_sheet(
    wb,
    buildEmptyStandardSheet(
      ["Export Type", "Invoice Number", "Invoice date", "Invoice Value", "Port Code", "Shipping Bill Number", "Shipping Bill Date", "Rate", "Taxable Value", "Cess Amount"],
      [16, 18, 14, 15, 12, 20, 18, 8, 15, 13]
    ),
    "exp"
  );
  XLSX.utils.book_append_sheet(
    wb,
    buildEmptyStandardSheet(
      ["Place Of Supply", "Applicable % of Tax Rate", "Rate", "Gross Advance Received", "Cess Amount"],
      [22, 22, 8, 22, 13]
    ),
    "at"
  );
  XLSX.utils.book_append_sheet(
    wb,
    buildEmptyStandardSheet(
      ["Place Of Supply", "Applicable % of Tax Rate", "Rate", "Gross Advance Adjusted", "Cess Amount"],
      [22, 22, 8, 22, 13]
    ),
    "atadj"
  );
  const exempSheet = XLSX.utils.aoa_to_sheet([
    ["Description", "Nil Rated Supplies", "Exempted (other than nil rated/non GST supply)", "Non-GST supplies"],
    ["Intra-State supplies to registered persons", numCell(0), numCell(0), numCell(0)],
    ["Intra-State supplies to unregistered persons", numCell(0), numCell(0), numCell(0)],
    ["Inter-State supplies to registered persons", numCell(0), numCell(0), numCell(0)],
    ["Inter-State supplies to unregistered persons", numCell(0), numCell(0), numCell(0)],
    ["TOTAL", formulaNumCell("SUM(B2:B5)", 0), formulaNumCell("SUM(C2:C5)", 0), formulaNumCell("SUM(D2:D5)", 0)]
  ]);
  setColWidths(exempSheet, [44, 18, 42, 18]);
  XLSX.utils.book_append_sheet(wb, exempSheet, "exemp");

  // ---------------------------------------------------------------
  // 7. hsn(b2b) and hsn(b2c)
  // ---------------------------------------------------------------
  const buildHsnSheet = (rows: typeof prep.hsnB2bRows): XLSX.WorkSheet => {
    const hsnHeaders = [
      "HSN", "Description", "UQC", "Total Quantity", "Total Value",
      "Rate", "Taxable Value", "Integrated Tax Amount", "Central Tax Amount",
      "State/UT Tax Amount", "Cess Amount"
    ];
    const data = rows.map((r) => [
      strCell(r.hsn),
      strCell(r.description),
      strCell(r.uqc),
      intCell(r.totalQty),
      numCell(r.totalValue),
      intCell(r.rate),
      numCell(r.taxableValue),
      numCell(r.igst),
      numCell(r.cgst),
      numCell(r.sgst),
      numCell(r.cess)
    ]);
    const n = rows.length;
    const totQty = rows.reduce((s, r) => s + r.totalQty, 0);
    const totVal = round2(rows.reduce((s, r) => s + r.totalValue, 0));
    const totTax = round2(rows.reduce((s, r) => s + r.taxableValue, 0));
    const totIgstR = round2(rows.reduce((s, r) => s + r.igst, 0));
    const totCgstR = round2(rows.reduce((s, r) => s + r.cgst, 0));
    const totSgstR = round2(rows.reduce((s, r) => s + r.sgst, 0));
    const totRow = n > 0
      ? [
          strCell("TOTAL"), strCell(""), strCell(""),
          formulaIntCell(`SUM(D2:D${n + 1})`, totQty),
          formulaNumCell(`SUM(E2:E${n + 1})`, totVal),
          strCell(""),
          formulaNumCell(`SUM(G2:G${n + 1})`, totTax),
          formulaNumCell(`SUM(H2:H${n + 1})`, totIgstR),
          formulaNumCell(`SUM(I2:I${n + 1})`, totCgstR),
          formulaNumCell(`SUM(J2:J${n + 1})`, totSgstR),
          formulaNumCell(`SUM(K2:K${n + 1})`, 0)
        ]
      : [strCell("TOTAL"), strCell(""), strCell(""), intCell(0), numCell(0), strCell(""), numCell(0), numCell(0), numCell(0), numCell(0), numCell(0)];

    const ws = XLSX.utils.aoa_to_sheet([hsnHeaders, ...data, totRow]);
    setColWidths(ws, [12, 36, 15, 14, 15, 8, 15, 20, 18, 18, 13]);
    return ws;
  };

  XLSX.utils.book_append_sheet(wb, buildHsnSheet(prep.hsnB2bRows), "hsn(b2b)");
  XLSX.utils.book_append_sheet(wb, buildHsnSheet(prep.hsnB2cRows), "hsn(b2c)");

  // ---------------------------------------------------------------
  // 8. docs
  // ---------------------------------------------------------------
  const docsHeaders = ["Nature of Document", "Sr. No. From", "Sr. No. To", "Total Number", "Cancelled"];
  const docsData = prep.docsRows.map((d) => [
    strCell(d.nature),
    strCell(d.srFrom),
    strCell(d.srTo),
    intCell(d.totalNumber),
    intCell(d.cancelled)
  ]);
  const docsN = prep.docsRows.length;
  const totDocsNum = prep.docsRows.reduce((s, d) => s + d.totalNumber, 0);
  const totDocsCan = prep.docsRows.reduce((s, d) => s + d.cancelled, 0);
  const docsTotRow = docsN > 0
    ? [
        strCell("TOTAL"), strCell(""), strCell(""),
        formulaIntCell(`SUM(D2:D${docsN + 1})`, totDocsNum),
        formulaIntCell(`SUM(E2:E${docsN + 1})`, totDocsCan)
      ]
    : [strCell("TOTAL"), strCell(""), strCell(""), intCell(0), intCell(0)];

  const docsSheetRows: any[][] = [docsHeaders, ...docsData, docsTotRow];
  if (prep.cancelledInvoices.length > 0) {
    docsSheetRows.push([], ["CANCELLED INVOICES DETAIL"], ["Invoice No", "Date", "Customer", "Invoice Value", "Notes"]);
    prep.cancelledInvoices.forEach((c) => {
      docsSheetRows.push([strCell(c.invoiceNo), strCell(c.dateStr), strCell(c.customerName), numCell(c.invoiceValue), strCell(c.raw.notes || "Cancelled")]);
    });
  }
  const wsDocs = XLSX.utils.aoa_to_sheet(docsSheetRows);
  setColWidths(wsDocs, [30, 18, 18, 15, 13]);
  XLSX.utils.book_append_sheet(wb, wsDocs, "docs");

  // ---------------------------------------------------------------
  // 9. Missing Check
  // ---------------------------------------------------------------
  const missingSheetRows: any[][] = [
    ["INVOICE NUMBER GAPS WITHIN A DATE / SERIES", "", "", ""],
    ["Date", "Series", "Missing Invoice No", "Details"]
  ];
  if (prep.missingGaps.length === 0) {
    missingSheetRows.push(["-", "-", "None", "No missing invoice number gaps found in selected period."]);
  } else {
    prep.missingGaps.forEach((g) => {
      missingSheetRows.push([strCell(g.dateStr), strCell(g.series), strCell(g.missingInvoiceNo), strCell(g.reason)]);
    });
  }

  missingSheetRows.push(
    [],
    ["DATES IN MONTH WITH NO INVOICES", "", "", ""],
    ["Date", "Day", "Status", ""]
  );
  if (prep.missingDates.length === 0) {
    missingSheetRows.push(["-", "-", "All dates in this month have at least one invoice.", ""]);
  } else {
    prep.missingDates.forEach((md) => {
      missingSheetRows.push([strCell(md.dateStr), strCell(md.weekday), strCell(md.status), ""]);
    });
  }
  const wsMissing = XLSX.utils.aoa_to_sheet(missingSheetRows);
  setColWidths(wsMissing, [16, 18, 22, 48]);
  XLSX.utils.book_append_sheet(wb, wsMissing, "Missing Check");

  // ---------------------------------------------------------------
  // 10. Excluded
  // ---------------------------------------------------------------
  const exclHeaders = ["Invoice No", "Date", "Invoice Value", "Customer", "Reason"];
  const exclData = prep.excludedInvoices.map((e) => [
    strCell(e.invoiceNo),
    strCell(e.dateStr),
    numCell(e.invoiceValue),
    strCell(e.customerName),
    strCell(`Outside selected return period (${prep.periodLabel})`)
  ]);
  const exclN = prep.excludedInvoices.length;
  const exclTotVal = round2(prep.excludedInvoices.reduce((s, e) => s + e.invoiceValue, 0));
  const exclTotRow = exclN > 0
    ? [
        strCell("TOTAL"),
        formulaIntCell(`COUNTA(A2:A${exclN + 1})`, exclN),
        formulaNumCell(`SUM(C2:C${exclN + 1})`, exclTotVal),
        strCell(""),
        strCell("")
      ]
    : [strCell("TOTAL"), intCell(0), numCell(0), strCell(""), strCell("")];
  const wsExcluded = XLSX.utils.aoa_to_sheet([exclHeaders, ...exclData, exclTotRow]);
  setColWidths(wsExcluded, [18, 14, 15, 28, 36]);
  XLSX.utils.book_append_sheet(wb, wsExcluded, "Excluded");

  const filename = `GSTR1_${MONTHS_SHORT[month]}_${year}.xlsx`;
  XLSX.writeFile(wb, filename);

  return {
    filename,
    summary: getGstr1PeriodSummary(invoices, customers, products, month, year)
  };
}
