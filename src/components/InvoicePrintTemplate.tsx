import React, { useMemo, useState, useEffect } from "react";
import { Invoice, InvoiceProduct, BusinessProfile, Customer } from "../types";
import pbiLogo from "../assets/pbi-logo.png";
import authorizedSignature from "../assets/authorized-signature.png";

type Item = {
  id: string;
  name: string;
  meta1: string;
  meta2: string;
  qty: number;
  price: number; // Inventory MRP
  sellingPrice?: number; // Billing Selling Price
};

const ones = [
  "Zero","One","Two","Three","Four","Five","Six","Seven","Eight","Nine",
  "Ten","Eleven","Twelve","Thirteen","Fourteen","Fifteen","Sixteen","Seventeen","Eighteen","Nineteen",
];
const tens = ["","","Twenty","Thirty","Forty","Fifty","Sixty","Seventy","Eighty","Ninety"];

function twoDigits(n: number): string {
  if (n < 20) return ones[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return tens[t] + (o ? " " + ones[o] : "");
}

function threeDigits(n: number): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  let s = "";
  if (h) s += ones[h] + " Hundred";
  if (r) s += (s ? " " : "") + twoDigits(r);
  return s;
}

function numberToWords(num: number): string {
  const n = Math.floor(num);
  if (n === 0) return "Zero Rupees Only";
  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const rest = n % 1000;
  let s = "";
  if (crore) s += threeDigits(crore) + " Crore ";
  if (lakh) s += threeDigits(lakh) + " Lakh ";
  if (thousand) s += threeDigits(thousand) + " Thousand ";
  if (rest) s += threeDigits(rest);
  return s.trim() + " Rupees Only";
}

const EditModeContext = React.createContext<boolean>(false);

function Editable({
  value,
  onChange,
  className = "",
  as: As = "span",
  ...rest
}: {
  value: string;
  onChange: (v: string) => void;
  className?: string;
  as?: any;
  key?: React.Key;
  title?: string;
  [key: string]: any;
}) {
  const isEditing = React.useContext(EditModeContext);

  if (!isEditing) {
    return (
      <As className={className} {...rest}>
        {value}
      </As>
    );
  }

  return (
    <As
      contentEditable
      suppressContentEditableWarning
      spellCheck={false}
      onBlur={(e: React.FocusEvent<HTMLElement>) => onChange(e.currentTarget.innerText)}
      className={`outline-none rounded-md bg-amber-50/70 border border-dashed border-amber-300 hover:bg-amber-100/70 focus:bg-white focus:border-solid focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 px-1 py-0.5 transition-all ${className}`}
      {...rest}
    >
      {value}
    </As>
  );
}

function fmt(n: number) {
  return n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

interface Props {
  invoice: Invoice;
  customer?: Customer;
  onClose?: () => void;
  contentRef?: React.Ref<HTMLElement>;
  onShareWhatsApp?: () => void;
  isSharing?: boolean;
  businessProfile?: BusinessProfile;
  onSaveInvoice?: (updatedInvoice: Invoice) => void;
  onEditInForm?: () => void;
  startInEditMode?: boolean;
}

export default function InvoicePrintTemplate({ invoice, customer, onClose, contentRef, onShareWhatsApp, isSharing, businessProfile, onSaveInvoice, onEditInForm }: Props) {
  const [isEditing, setIsEditing] = useState(false);
  const [logo, setLogo] = useState<string>(() => {
    const saved = localStorage.getItem('pbi_invoice_logo');
    if (saved && saved !== '/pbi-logo.png' && saved !== '') {
      return saved;
    }
    return (businessProfile?.logoUrl && businessProfile.logoUrl !== '/pbi-logo.png') ? businessProfile.logoUrl : pbiLogo;
  });

  const [brandFirst, setBrandFirst] = useState(() => {
    if (businessProfile?.name) {
      const parts = businessProfile.name.split(' ');
      return parts[0] || "Prakash";
    }
    return "Prakash";
  });

  const [brandSecond, setBrandSecond] = useState(() => {
    if (businessProfile?.name) {
      const parts = businessProfile.name.split(' ');
      return parts.slice(1).join(' ') || "Battery & Inverters";
    }
    return "Battery & Inverters";
  });

  const company = `${brandFirst} ${brandSecond}`.trim();
  const handleCompanyChange = (val: string) => {
    const parts = val.trim().split(' ');
    setBrandFirst(parts[0] || "");
    setBrandSecond(parts.slice(1).join(' ') || "");
  };

  const [addr1, setAddr1] = useState("Shop No 1, Pawar Properties, Grant Rd,");
  const [addr2, setAddr2] = useState("Opp. to Police Station, Rakshak Nagar,");
  const [addr3, setAddr3] = useState("Kharadi, Pune, Maharashtra - 411014");
  const [gstin, setGstin] = useState((businessProfile?.gstin && businessProfile.gstin !== "09AAPPP8472P1ZN") ? businessProfile.gstin : "27ASIPP2128C1ZY");
  const [phone, setPhone] = useState(() => {
    if (businessProfile?.phone && !businessProfile.phone.includes("98123") && businessProfile.phone !== "9812345678") {
      return businessProfile.phone;
    }
    return "+91 79726 84197 / +91 99223 27731";
  });
  const [email, setEmail] = useState(() => {
    if (businessProfile?.email && businessProfile.email !== "contact@prakashbattery.in" && businessProfile.email !== "contact@prakash.in" && businessProfile.email !== "hello.abconsultancy@gmail.com") {
      return businessProfile.email;
    }
    return "bestbatterywala@gmail.com";
  });

  const [term1, setTerm1] = useState("Warranty is subject to the manufacturer's terms, conditions, and approval.");
  const [term2, setTerm2] = useState("Original invoice and warranty card (if applicable) are mandatory for warranty claims.");
  const [term3, setTerm3] = useState("Returns, exchanges, and battery replacement are subject to the applicable product and exchange policy.");
  const [thankYouNote, setThankYouNote] = useState("Thank you for your business!");

  const getInitialRating = (): string => {
    const invRating = invoice.customerProfileRating || (invoice as any).profileRating;
    if (invRating) {
      const lower = invRating.toLowerCase();
      if (lower.includes("high") || lower === "hc" || lower === "hs") return "HC";
      if (lower.includes("eco") || lower === "er") return "ER";
      return "SD";
    }
    if (customer?.profileRating) {
      const lower = customer.profileRating.toLowerCase();
      if (lower.includes("high") || lower === "hc" || lower === "hs") return "HC";
      if (lower.includes("eco") || lower === "er") return "ER";
      return "SD";
    }
    try {
      const raw = localStorage.getItem('customers');
      if (raw) {
        const list: Customer[] = JSON.parse(raw);
        const found = list.find(c => 
          (invoice.customerId && c.id === invoice.customerId) ||
          (invoice.customerPhone && c.phone && c.phone.replace(/\D/g, '') === invoice.customerPhone.replace(/\D/g, '')) ||
          (invoice.customerName && c.name.trim().toLowerCase() === invoice.customerName.trim().toLowerCase())
        );
        if (found?.profileRating) {
          const lower = found.profileRating.toLowerCase();
          if (lower.includes("high") || lower === "hc" || lower === "hs") return "HC";
          if (lower.includes("eco") || lower === "er") return "ER";
          return "SD";
        }
      }
    } catch {}
    return "HC";
  };

  const [status, setStatus] = useState(() => invoice.paymentStatus?.toUpperCase() || "PAID");
  const [rating, setRating] = useState<string>(getInitialRating);

  const statusConfig = useMemo(() => {
    const s = (status || "").trim().toUpperCase();
    if (s.includes("UNPAID")) {
      return {
        border: "border-rose-600",
        text: "text-rose-600",
        hover: "hover:bg-rose-50/30"
      };
    }
    if (s.includes("PARTIAL") || s.includes("PENDING")) {
      return {
        border: "border-amber-500",
        text: "text-amber-600",
        hover: "hover:bg-amber-50/30"
      };
    }
    return {
      border: "border-[color:var(--invoice-green)]",
      text: "text-[color:var(--invoice-green)]",
      hover: "hover:bg-[color:var(--invoice-green-soft)]/20"
    };
  }, [status]);

  const ratingConfig = useMemo(() => {
    const norm = (rating || "").trim().toUpperCase();
    if (norm === "HC" || norm === "HS" || norm.includes("HIGH") || norm.includes("CAPACITY")) {
      return {
        code: "HC",
        label: "High Capacity",
        borderColor: "border-emerald-600",
        textColor: "text-emerald-700",
        bgHover: "hover:bg-emerald-50/40",
      };
    }
    if (norm === "ER" || norm.includes("ECO")) {
      return {
        code: "ER",
        label: "Eco Rating",
        borderColor: "border-rose-600",
        textColor: "text-rose-600",
        bgHover: "hover:bg-rose-50/40",
      };
    }
    // Default to Standard Duty (SD) - Orange
    return {
      code: "SD",
      label: "Standard Duty",
      borderColor: "border-orange-500",
      textColor: "text-orange-600",
      bgHover: "hover:bg-orange-50/40",
    };
  }, [rating]);

  const formatTerms = (inv: Invoice): string => {
    let mode: string = inv.paymentMode || "Cash";
    mode = mode.replace(/Fully Paid/gi, '').replace(/[()]/g, '').trim();
    if (mode.toLowerCase() === "upi") return "UPI";
    if (mode.toLowerCase() === "card") return "Card";
    if (mode.toLowerCase() === "credit") return "Credit";
    return "Cash";
  };

  const isQuotation = invoice.type === 'Quotation' || (invoice.invoiceNo && invoice.invoiceNo.startsWith('QUO'));
  const [invNo, setInvNo] = useState(invoice.invoiceNo || invoice.id);
  const [shopBranch, setShopBranch] = useState(invoice.shopBranch || "Branch 1");
  const [invDate, setInvDate] = useState(new Date(invoice.date).toISOString().split('T')[0]);
  const [terms, setTerms] = useState(() => formatTerms(invoice));

  const currentPaymentMode = useMemo(() => {
    const t = terms.toLowerCase();
    if (t.includes('upi')) return 'UPI';
    if (t.includes('card')) return 'Card';
    if (t.includes('credit')) return 'Credit';
    return 'Cash';
  }, [terms]);

  const termsColor = useMemo(() => {
    const t = terms.toLowerCase();
    if (t.includes("credit") || t.includes("unpaid")) {
      return "text-rose-600 font-bold";
    }
    return "text-[color:var(--invoice-green)] font-bold";
  }, [terms]);

  const formatVehicleLabel = (veh?: string): string => {
    const raw = (veh || "").trim();
    if (!raw) return "";
    const cleaned = raw.replace(/^Vehicle(?:\s*No\.?)?:\s*/i, "").trim();
    return cleaned ? `Vehicle No.: ${cleaned}` : "";
  };

  const formatPhoneWithPrefix = (phone?: string): string => {
    const raw = (phone || "").trim();
    if (!raw) return "";
    if (raw.startsWith("+91")) return raw;
    const digits = raw.replace(/\D/g, "");
    if (digits.length === 12 && digits.startsWith("91")) {
      return `+91 ${digits.slice(2)}`;
    }
    return `+91 ${raw}`;
  };

  const [billName, setBillName] = useState(invoice.customerName || "Customer");
  const [billAddr, setBillAddr] = useState(invoice.customerAddress || "No Address Provided");
  const [billVehicle, setBillVehicle] = useState(() => formatVehicleLabel(invoice.customerVehicle));
  const [billPhone, setBillPhone] = useState(() => formatPhoneWithPrefix(invoice.customerPhone));
  const [billEmail, setBillEmail] = useState(() => {
    if (invoice.customerEmail === "hello.abconsultancy@gmail.com") return "bestbatterywala@gmail.com";
    return invoice.customerEmail || "";
  });

  const [items, setItems] = useState<Item[]>(() =>
    invoice.products.map(p => {
      const isService = p.category?.toLowerCase() === 'services';
      const defaultHsn = isService ? '998719' : '8507';
      const hsnDisplay = (p.hsnSac || defaultHsn).padEnd(8, '0');
      const unitSellingPrice = p.total && p.quantity ? (p.total / p.quantity) : (p.price || p.mrp || 0);
      const itemMrp = p.mrp && p.mrp > 0 ? p.mrp : unitSellingPrice;
      return {
        id: p.productId + Math.random(),
        name: `${p.brand ? p.brand + ' ' : ''}${p.name}`,
        meta1: `SKU: ${p.sku || '—'}   |   Warranty: ${p.warranty || '—'}`,
        meta2: `Category: ${p.category || '—'} (HSN: ${hsnDisplay})`,
        qty: p.quantity,
        price: itemMrp, // Inventory MRP
        sellingPrice: unitSellingPrice
      };
    })
  );

  const [billingSellingPrice, setBillingSellingPrice] = useState<number>(() => invoice.grandTotal || 0);

  useEffect(() => {
    if (businessProfile?.name) {
      const parts = businessProfile.name.split(' ');
      setBrandFirst(parts[0] || "Prakash");
      setBrandSecond(parts.slice(1).join(' ') || "Battery & Inverters");
    }
    if (businessProfile?.logoUrl) {
      setLogo(businessProfile.logoUrl);
    }
    if (businessProfile?.gstin) {
      setGstin(businessProfile.gstin === "09AAPPP8472P1ZN" ? "27ASIPP2128C1ZY" : businessProfile.gstin);
    }
    if (businessProfile?.phone) {
      if (businessProfile.phone.includes("98123") || businessProfile.phone === "9812345678") {
        setPhone("+91 79726 84197 / +91 99223 27731");
      } else {
        setPhone(businessProfile.phone);
      }
    }
    if (businessProfile?.email) {
      if (businessProfile.email === "contact@prakashbattery.in" || businessProfile.email === "contact@prakash.in" || businessProfile.email === "hello.abconsultancy@gmail.com") {
        setEmail("bestbatterywala@gmail.com");
      } else {
        setEmail(businessProfile.email);
      }
    }
    if (businessProfile?.address) {
      const cleaned = businessProfile.address
        .replace(/OOP/g, "Opp.")
        .replace(/opp\./g, "Opp.")
        .replace(/Maharashtra\s*411014/g, "Maharashtra - 411014");
      const lines = cleaned.split("\n").map(l => l.trim()).filter(Boolean);
      if (lines.some(l => l.includes("Rakshak Nagar, Kharadi, Pune"))) {
        setAddr1("Shop No 1, Pawar Properties, Grant Rd,");
        setAddr2("Opp. to Police Station, Rakshak Nagar,");
        setAddr3("Kharadi, Pune, Maharashtra - 411014");
      } else {
        if (lines[0]) setAddr1(lines[0]);
        if (lines[1]) setAddr2(lines[1]);
        if (lines[2]) setAddr3(lines[2]);
        else setAddr3("");
      }
    }
  }, [businessProfile]);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const res = ev.target?.result as string;
        setLogo(res);
        try {
          localStorage.setItem('pbi_invoice_logo', res);
        } catch (err) {
          console.warn('Could not cache logo in localStorage', err);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleResetLogo = () => {
    setLogo(pbiLogo);
    try {
      localStorage.removeItem('pbi_invoice_logo');
    } catch {}
  };

  const handleCancelEdit = () => {
    setInvNo(invoice.invoiceNo || invoice.id);
    setShopBranch(invoice.shopBranch || "Branch 1");
    setInvDate(new Date(invoice.date).toISOString().split('T')[0]);
    setBillName(invoice.customerName || "Customer");
    setBillPhone(formatPhoneWithPrefix(invoice.customerPhone));
    setBillAddr(invoice.customerAddress || "No Address Provided");
    setBillVehicle(formatVehicleLabel(invoice.customerVehicle));
    setBillEmail(invoice.customerEmail === "hello.abconsultancy@gmail.com" ? "bestbatterywala@gmail.com" : (invoice.customerEmail || ""));
    setTerms(formatTerms(invoice));
    setBillingSellingPrice(invoice.grandTotal || 0);
    setStatus(invoice.paymentStatus?.toUpperCase() || "PAID");
    setRating(getInitialRating());
    setItems(
      invoice.products.map(p => {
        const isService = p.category?.toLowerCase() === 'services';
        const defaultHsn = isService ? '998719' : '8507';
        const hsnDisplay = (p.hsnSac || defaultHsn).padEnd(8, '0');
        const unitSellingPrice = p.total && p.quantity ? (p.total / p.quantity) : (p.price || p.mrp || 0);
        const itemMrp = p.mrp && p.mrp > 0 ? p.mrp : unitSellingPrice;
        return {
          id: p.productId + Math.random(),
          name: `${p.brand ? p.brand + ' ' : ''}${p.name}`,
          meta1: `SKU: ${p.sku || '—'}   |   Warranty: ${p.warranty || '—'}`,
          meta2: `Category: ${p.category || '—'} (HSN: ${hsnDisplay})`,
          qty: p.quantity,
          price: itemMrp,
          sellingPrice: unitSellingPrice
        };
      })
    );
    setIsEditing(false);
  };

  // Sync state if invoice or customer prop changes
  useEffect(() => {
    setIsEditing(false);
    setInvNo(invoice.invoiceNo || invoice.id);
    setShopBranch(invoice.shopBranch || "Branch 1");
    setInvDate(new Date(invoice.date).toISOString().split('T')[0]);
    setBillName(invoice.customerName || "Customer");
    setBillPhone(formatPhoneWithPrefix(invoice.customerPhone));
    setBillAddr(invoice.customerAddress || "No Address Provided");
    setBillVehicle(formatVehicleLabel(invoice.customerVehicle));
    setBillEmail(invoice.customerEmail === "hello.abconsultancy@gmail.com" ? "bestbatterywala@gmail.com" : (invoice.customerEmail || ""));
    setTerms(formatTerms(invoice));
    setBillingSellingPrice(invoice.grandTotal || 0);
    setStatus(invoice.paymentStatus?.toUpperCase() || "PAID");
    setRating(getInitialRating());
    
    setItems(
      invoice.products.map(p => {
        const isService = p.category?.toLowerCase() === 'services';
        const defaultHsn = isService ? '998719' : '8507';
        const hsnDisplay = (p.hsnSac || defaultHsn).padEnd(8, '0');
        const unitSellingPrice = p.total && p.quantity ? (p.total / p.quantity) : (p.price || p.mrp || 0);
        const itemMrp = p.mrp && p.mrp > 0 ? p.mrp : unitSellingPrice;
        return {
          id: p.productId + Math.random(),
          name: `${p.brand ? p.brand + ' ' : ''}${p.name}`,
          meta1: `SKU: ${p.sku || '—'}   |   Warranty: ${p.warranty || '—'}`,
          meta2: `Category: ${p.category || '—'} (HSN: ${hsnDisplay})`,
          qty: p.quantity,
          price: itemMrp, // Inventory MRP
          sellingPrice: unitSellingPrice
        };
      })
    );
  }, [invoice, customer]);

  // 1. Subtotal (MRP)
  // Fetch MRP directly from the product record (displayed as Subtotal)
  const subtotal = useMemo(() => {
    return items.reduce((s, i) => s + (i.qty * (i.price || 0)), 0);
  }, [items]);

  // 6. Grand Total (Selling Price entered during billing)
  const grandTotal = billingSellingPrice > 0 
    ? billingSellingPrice 
    : items.reduce((s, i) => s + (i.qty * (i.sellingPrice ?? i.price)), 0);

  // 2. Taxable Amount (Selling Price is inclusive of GST 18%)
  const gstRate = 18; // 18% standard GST rate
  const taxableAmount = grandTotal / (1 + gstRate / 100);

  // 3. GST Amount
  const gstAmount = grandTotal - taxableAmount;

  // 4. Discount Amount
  const discountAmount = subtotal - taxableAmount;

  // 5. Discount Percentage
  const discountPercentage = subtotal > 0 ? (discountAmount / subtotal) * 100 : 0;

  const updateItem = (id: string, patch: Partial<Item>) =>
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)));

  const addItem = () =>
    setItems((p) => [
      ...p,
      { id: crypto.randomUUID(), name: "New Item", meta1: "SKU: —", meta2: "Category: —", qty: 1, price: 0 },
    ]);
  const removeItem = (id: string) => setItems((p) => p.filter((i) => i.id !== id));

  const [isSaving, setIsSaving] = useState(false);

  const handleSaveBill = async () => {
    if (!onSaveInvoice) return;
    setIsSaving(true);
    try {
      const updatedProducts = items.map((it, idx) => {
        const orig: Partial<InvoiceProduct> = (invoice.products && invoice.products[idx]) ? invoice.products[idx] : {};
        const qty = it.qty || 1;
        const lineSelling = it.price * qty;
        const taxRate = orig.taxRate !== undefined ? orig.taxRate : 18;
        const lineTaxable = taxRate > 0 ? (lineSelling / (1 + taxRate / 100)) : lineSelling;
        const lineTax = lineSelling - lineTaxable;
        return {
          ...orig,
          productId: orig.productId || `item-${idx}`,
          sku: orig.sku || it.meta1.replace('SKU: ', ''),
          name: it.name,
          quantity: qty,
          price: it.price,
          mrp: orig.mrp || it.price,
          total: lineSelling,
          taxRate,
          cgst: orig.cgst !== undefined ? orig.cgst : (lineTax / 2),
          sgst: orig.sgst !== undefined ? orig.sgst : (lineTax / 2),
          igst: orig.igst || 0,
          discount: orig.discount || 0
        };
      });

      let savedPaymentMode: "Cash" | "UPI" | "Card" | "Credit" = "Cash";
      const t = terms.toLowerCase();
      if (t.includes('upi')) savedPaymentMode = "UPI";
      else if (t.includes('card')) savedPaymentMode = "Card";
      else if (t.includes('credit')) savedPaymentMode = "Credit";
      else savedPaymentMode = "Cash";

      const updatedInvoice: Invoice = {
        ...invoice,
        invoiceNo: invNo,
        shopBranch: shopBranch,
        date: new Date(invDate).toISOString(),
        customerName: billName,
        customerAddress: billAddr,
        customerVehicle: billVehicle ? billVehicle.replace(/^Vehicle(?:\s*No\.?)?:\s*/i, '').trim() : undefined,
        customerPhone: billPhone.replace(/^\+91\s*/, '').trim(),
        customerEmail: billEmail,
        customerProfileRating: rating,
        paymentStatus: status.toLowerCase().includes('paid') && !status.toLowerCase().includes('un') ? (status.toLowerCase().includes('part') ? 'Partial' : 'Paid') : 'Unpaid',
        paymentMode: savedPaymentMode,
        products: updatedProducts,
        subtotal: subtotal,
        taxableAmount: taxableAmount,
        totalTax: gstAmount,
        grandTotal: grandTotal,
        billDiscount: discountAmount,
        discountPercentage: discountPercentage
      };

      await onSaveInvoice(updatedInvoice);
      setIsEditing(false);
      alert(`✅ ${isQuotation ? 'Quotation' : 'Invoice'} ${invNo} saved successfully!`);
    } catch (e: any) {
      console.error("Failed to save bill:", e);
      alert(`Failed to save bill: ${e?.message || e}`);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <EditModeContext.Provider value={isEditing}>
    <div className="min-h-screen bg-neutral-100 py-8 px-4 print:bg-white print:p-0">
      <div className="mx-auto max-w-4xl print:hidden mb-4 flex items-center justify-between text-sm text-neutral-600 gap-3 flex-wrap">
        <div className="flex gap-2 items-center">
          {onClose && (
            <button
              onClick={onClose}
              className="rounded-xl border border-neutral-300 bg-white px-3.5 py-1.5 hover:bg-neutral-50 font-bold text-xs shadow-xs transition-colors"
            >
              &larr; Back
            </button>
          )}
          <span className="text-xs font-semibold text-slate-500">
            {isQuotation ? "Quotation Preview" : "Invoice Preview"}
          </span>
        </div>
        <div className="flex gap-2 items-center flex-wrap">
          {onEditInForm && (
            <button
              type="button"
              onClick={onEditInForm}
              className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-4 py-1.5 font-bold shadow-sm flex items-center gap-1.5 text-xs transition-colors cursor-pointer"
              title="Open bill editor to modify products, customer, branch or payments"
            >
              ✏️ Edit Bill
            </button>
          )}
          {onShareWhatsApp && (
            <button
              onClick={onShareWhatsApp}
              disabled={isSharing}
              className="rounded-md bg-green-50 text-green-700 px-3.5 py-1.5 hover:bg-green-100 font-bold border border-green-200 disabled:opacity-50 flex items-center gap-1.5 text-xs"
            >
              {isSharing ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-green-600/30 border-t-green-600 rounded-full animate-spin" />
                  Sending...
                </>
              ) : (
                <>Send {isQuotation ? 'Quotation' : 'Invoice'} via WhatsApp</>
              )}
            </button>
          )}
          <button
            onClick={() => window.print()}
            className="rounded-md bg-[color:var(--invoice-green)] text-white px-4 py-1.5 hover:opacity-90 font-bold text-xs"
          >
            Print A4 / PDF
          </button>
        </div>
      </div>

      <article ref={contentRef} className="mx-auto min-w-[794px] max-w-4xl bg-white shadow-sm print:shadow-none px-10 pt-5 pb-8 print:px-4 print:pt-2 print:pb-3 print:max-w-none font-sans text-[14px] text-foreground min-h-[960px] print:min-h-0 print:h-auto print:block flex flex-col justify-between">
        <div>
          {/* Header Clearance Space (Reduced by 5mm to 5mm) */}
          <div 
            className="w-full print:block"
            style={{ height: '5mm', minHeight: '5mm' }}
          />

          {/* Header */}
          <header className="pb-6 border-b-2 border-[color:var(--invoice-rule)]">
            <div className="flex items-start justify-between gap-6">
              {/* Left: Battery Logo + 2-line Brand Name */}
              <div className="flex items-center gap-4.5">
                <div className="relative group/logo flex items-center shrink-0">
                  <img
                    src={logo}
                    alt="Prakash Battery & Inverters Logo"
                    crossOrigin="anonymous"
                    className="w-auto object-contain select-none cursor-pointer"
                    style={{ height: '76px', maxHeight: '76px' }}
                  />
                  <div 
                    data-html2canvas-ignore="true"
                    className="print:hidden absolute -bottom-7 left-0 opacity-0 group-hover/logo:opacity-100 transition-opacity flex items-center gap-1.5 z-20"
                  >
                    <label className="text-[10px] font-semibold text-neutral-600 hover:text-emerald-700 bg-white px-2 py-0.5 rounded border border-neutral-300 cursor-pointer shadow-xs whitespace-nowrap">
                      Change Logo
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={handleLogoUpload}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={handleResetLogo}
                      className="px-2 py-0.5 text-[10px] font-semibold text-slate-500 hover:text-emerald-700 bg-white rounded border border-neutral-300 cursor-pointer shadow-xs whitespace-nowrap"
                      title="Reset to official PBI battery logo"
                    >
                      Reset
                    </button>
                  </div>
                </div>

                <div className="flex flex-col justify-center">
                  <Editable
                    as="h1"
                    value={brandFirst}
                    onChange={setBrandFirst}
                    className="text-[36px] sm:text-[40px] font-extrabold tracking-tight text-[color:var(--invoice-green)] leading-[1.05]"
                  />
                  <Editable
                    as="div"
                    value={brandSecond}
                    onChange={setBrandSecond}
                    className="text-[25px] sm:text-[28px] font-extrabold tracking-tight text-[#0a1128] leading-[1.1] mt-0.5"
                  />
                </div>
              </div>

              {/* Right: Status Badge (PAID) & Classification Rating Box (HC / SD / ER) */}
              <div className="flex flex-col items-end gap-2.5 shrink-0">
                {/* Status Badge */}
                <div className="relative group/status flex justify-end">
                  <Editable
                    key={`status-${status}`}
                    value={status}
                    onChange={setStatus}
                    className={`inline-flex items-center justify-center w-[120px] h-[38px] shrink-0 text-center rounded-lg border-2 ${statusConfig.border} bg-white px-2 py-0 text-sm font-extrabold tracking-widest ${statusConfig.text} uppercase shadow-2xs ${statusConfig.hover} transition-colors`}
                  />
                  {/* Status quick-selector for preview mode */}
                  {isEditing && (
                  <div
                    data-html2canvas-ignore="true"
                    className="print:hidden absolute -top-7 right-0 opacity-0 group-hover/status:opacity-100 group-focus-within/status:opacity-100 transition-opacity flex items-center gap-1 z-20 bg-white p-1 rounded-lg border border-slate-200 shadow-md text-[10px] font-bold whitespace-nowrap"
                  >
                    <button
                      type="button"
                      onClick={() => setStatus("PAID")}
                      className={`px-2 py-0.5 rounded transition-colors ${status === 'PAID' ? 'bg-emerald-100 text-emerald-800 font-extrabold ring-1 ring-emerald-500' : 'text-slate-600 hover:bg-slate-100'}`}
                    >
                      PAID
                    </button>
                    <button
                      type="button"
                      onClick={() => setStatus("PARTIAL")}
                      className={`px-2 py-0.5 rounded transition-colors ${status === 'PARTIAL' ? 'bg-amber-100 text-amber-800 font-extrabold ring-1 ring-amber-500' : 'text-slate-600 hover:bg-slate-100'}`}
                    >
                      PARTIAL
                    </button>
                    <button
                      type="button"
                      onClick={() => setStatus("UNPAID")}
                      className={`px-2 py-0.5 rounded transition-colors ${status === 'UNPAID' ? 'bg-rose-100 text-rose-800 font-extrabold ring-1 ring-rose-500' : 'text-slate-600 hover:bg-slate-100'}`}
                    >
                      UNPAID
                    </button>
                  </div>
                  )}
                </div>

                {/* Rating Badge: High Capacity (HC), Standard Duty (SD), Eco Rating (ER) */}
                <div className="relative group/rating flex justify-end">
                  <Editable
                    key={`rating-${rating}`}
                    value={rating}
                    onChange={(val) => setRating(val.trim().toUpperCase())}
                    className={`inline-flex items-center justify-center w-[120px] h-[38px] shrink-0 text-center rounded-lg border-2 ${ratingConfig.borderColor} bg-white px-2 py-0 text-sm font-extrabold tracking-widest ${ratingConfig.textColor} uppercase shadow-2xs ${ratingConfig.bgHover} transition-colors cursor-text`}
                    title={`Classification: ${ratingConfig.label} (${ratingConfig.code})`}
                  />
                  {/* Rating quick-selector for preview mode */}
                  {isEditing && (
                  <div 
                    data-html2canvas-ignore="true"
                    className="print:hidden absolute -bottom-7 right-0 opacity-0 group-hover/rating:opacity-100 group-focus-within/rating:opacity-100 transition-opacity flex items-center gap-1 z-20 bg-white p-1 rounded-lg border border-slate-200 shadow-md text-[10px] font-bold whitespace-nowrap"
                  >
                    <button
                      type="button"
                      onClick={() => setRating("HC")}
                      className={`px-2 py-0.5 rounded transition-colors flex items-center gap-1 ${ratingConfig.code === 'HC' ? 'bg-emerald-100 text-emerald-800 font-extrabold ring-1 ring-emerald-500' : 'text-slate-600 hover:bg-slate-100'}`}
                      title="High Capacity (HC) - Green"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                      HC
                    </button>
                    <button
                      type="button"
                      onClick={() => setRating("SD")}
                      className={`px-2 py-0.5 rounded transition-colors flex items-center gap-1 ${ratingConfig.code === 'SD' ? 'bg-orange-100 text-orange-800 font-extrabold ring-1 ring-orange-500' : 'text-slate-600 hover:bg-slate-100'}`}
                      title="Standard Duty (SD) - Orange"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-orange-500"></span>
                      SD
                    </button>
                    <button
                      type="button"
                      onClick={() => setRating("ER")}
                      className={`px-2 py-0.5 rounded transition-colors flex items-center gap-1 ${ratingConfig.code === 'ER' ? 'bg-rose-100 text-rose-800 font-extrabold ring-1 ring-rose-500' : 'text-slate-600 hover:bg-slate-100'}`}
                      title="Eco Rating (ER) - Red"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                      ER
                    </button>
                  </div>
                  )}
                </div>
              </div>
            </div>

            {/* Address & Contact Information */}
            <div className="mt-4 space-y-1 text-neutral-600 text-[15px]">
              <Editable as="div" value={addr1} onChange={setAddr1} />
              <Editable as="div" value={addr2} onChange={setAddr2} />
              {addr3 ? <Editable as="div" value={addr3} onChange={setAddr3} /> : null}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] text-neutral-600">
              <div>
                <span className="font-semibold text-neutral-700">GSTIN: </span>
                <Editable value={gstin} onChange={(val: string) => setGstin(val.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 15))} className="font-bold text-neutral-900 tracking-wide uppercase font-mono" />
              </div>
              <span className="text-neutral-300">|</span>
              <div className="font-medium">
                <Editable value={phone} onChange={setPhone} />
              </div>
              {email && (
                <>
                  <span className="text-neutral-300">|</span>
                  <div>
                    <Editable value={email} onChange={setEmail} className="text-neutral-600" />
                  </div>
                </>
              )}
            </div>
          </header>

          {/* Details */}
          <section className="mt-6 grid grid-cols-2 gap-12">
            <div>
              <div className="text-[color:var(--invoice-green)] font-bold tracking-widest text-xs uppercase">
                {isQuotation ? "QUOTATION DETAILS" : "INVOICE DETAILS"}
              </div>
              <div className="mt-3 space-y-2 text-[15px]">
                <div>
                  <span className="inline-block w-32 font-bold text-foreground">{isQuotation ? "Quotation No:" : "Invoice No:"}</span>
                  <Editable value={invNo} onChange={setInvNo} className="text-neutral-700 font-medium" />
                </div>
                <div>
                  <span className="inline-block w-32 font-bold text-foreground">{isQuotation ? "Quotation Date:" : "Invoice Date:"}</span>
                  <Editable value={invDate} onChange={setInvDate} className="text-neutral-700 font-medium" />
                </div>
                <div>
                  <span className="inline-block w-32 font-bold text-foreground">Shop Branch:</span>
                  <Editable value={shopBranch} onChange={setShopBranch} className="text-neutral-700 font-medium" />
                </div>
                <div className="relative group/terms flex items-center flex-wrap gap-2">
                  <span className="inline-block w-32 font-bold text-foreground shrink-0">Payment Mode:</span>
                  <Editable
                    key={`terms-${terms}`}
                    value={terms}
                    onChange={setTerms}
                    className={`${termsColor} outline-none cursor-text whitespace-pre-wrap`}
                  />
                  {/* Connected payment mode quick-switch pills for Cash, UPI, Card */}
                  {isEditing && (
                  <div
                    data-html2canvas-ignore="true"
                    className="print:hidden ml-2 flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200 shadow-2xs text-[11px] font-bold"
                  >
                    {(["Cash", "UPI", "Card"] as const).map((mode) => {
                      const isActive = currentPaymentMode === mode;
                      return (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setTerms(mode)}
                          className={`px-2 py-0.5 rounded-md transition-all cursor-pointer ${
                            isActive
                              ? "bg-emerald-600 text-white shadow-xs font-black"
                              : "text-slate-600 hover:bg-white hover:text-slate-900"
                          }`}
                        >
                          {mode}
                        </button>
                      );
                    })}
                  </div>
                  )}
                </div>
              </div>
            </div>
            <div>
              <div className="text-[color:var(--invoice-green)] font-bold tracking-widest text-xs uppercase">
                BILL TO
              </div>
              <div className="mt-3 space-y-1 text-[15px] text-neutral-600">
                <Editable as="div" value={billName} onChange={setBillName} className="font-bold text-lg text-foreground pb-0.5" />
                <Editable as="div" value={billAddr} onChange={setBillAddr} />
                {billVehicle && <Editable as="div" value={billVehicle} onChange={setBillVehicle} />}
                <div className="pt-1 flex items-center gap-3 text-[14px]">
                  <Editable value={billPhone} onChange={setBillPhone} className="font-medium text-neutral-800" />
                  {billEmail && (
                    <>
                      <span className="text-neutral-300">|</span>
                      <Editable value={billEmail} onChange={setBillEmail} />
                    </>
                  )}
                </div>
              </div>
            </div>
          </section>

          <hr className="mt-6 border-neutral-200" />

          {/* Items Table */}
          <section className="mt-6">
            <div className="grid grid-cols-12 gap-4 rounded-md bg-[color:var(--invoice-green-soft)]/70 px-6 py-3 text-[color:var(--invoice-green)] text-xs font-bold tracking-widest uppercase">
              <div className="col-span-6">PRODUCT DESCRIPTION</div>
              <div className="col-span-2 text-center">QTY</div>
              <div className="col-span-2 text-right">MRP (UNIT PRICE)</div>
              <div className="col-span-2 text-right">AMOUNT</div>
            </div>

            <div className="divide-y divide-neutral-200 border-b border-neutral-200 min-h-[120px]">
              {items.map((it) => (
                <div key={it.id} className="group grid grid-cols-12 gap-4 px-6 py-4 items-center">
                  <div className="col-span-6 pr-4">
                    <Editable
                      as="div"
                      value={it.name}
                      onChange={(v) => updateItem(it.id, { name: v })}
                      className="font-bold text-[16px] text-foreground"
                    />
                    <Editable
                      as="div"
                      value={it.meta1}
                      onChange={(v) => updateItem(it.id, { meta1: v })}
                      className="text-neutral-500 text-xs mt-1 block"
                    />
                    <Editable
                      as="div"
                      value={it.meta2}
                      onChange={(v) => updateItem(it.id, { meta2: v })}
                      className="text-neutral-500 text-xs mt-0.5 block"
                    />
                  </div>
                  <div className="col-span-2 text-center">
                    {isEditing ? (
                      <span className="print:hidden inline-block">
                        <input
                          type="number"
                          value={it.qty}
                          onChange={(e) => updateItem(it.id, { qty: Number(e.target.value) || 0 })}
                          className="w-16 bg-white text-center font-medium outline-none border border-amber-300 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 rounded py-0.5 shadow-2xs"
                        />
                      </span>
                    ) : (
                      <span className="font-medium text-neutral-800 py-1">{it.qty}</span>
                    )}
                    {isEditing && (
                      <span className="hidden print:inline-block font-medium text-neutral-800 py-1">{it.qty}</span>
                    )}
                  </div>
                  <div className="col-span-2 text-right font-medium text-neutral-800">
                    {isEditing ? (
                      <span className="print:hidden flex items-center justify-end">
                        <span className="text-neutral-500 mr-1">₹</span>
                        <input
                          type="number"
                          value={it.price}
                          onChange={(e) => updateItem(it.id, { price: Number(e.target.value) || 0 })}
                          className="w-20 bg-white text-right outline-none border border-amber-300 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 rounded px-1 py-0.5 shadow-2xs font-mono"
                        />
                      </span>
                    ) : (
                      <span className="py-1">₹{fmt(it.price)}</span>
                    )}
                    {isEditing && (
                      <span className="hidden print:inline-block py-1">₹{fmt(it.price)}</span>
                    )}
                  </div>
                  <div className="col-span-2 text-right font-bold text-foreground py-1">
                    ₹{fmt(it.qty * it.price)}
                  </div>
                  {isEditing && items.length > 1 && (
                    <button
                      onClick={() => removeItem(it.id)}
                      className="col-span-12 -mt-1 text-right text-xs text-red-500 opacity-0 group-hover:opacity-100 transition-opacity print:hidden"
                    >
                      Remove item
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* Totals and Payment Details Block */}
          <section className="mt-6 grid grid-cols-12 gap-8 items-start">
            <div className="col-span-6 pr-4">
              <div className="text-[color:var(--invoice-green)] font-bold tracking-widest text-xs uppercase">
                TOTAL AMOUNT (IN WORDS)
              </div>
              <div className="mt-2 font-bold text-[16px] text-foreground leading-snug">
                {numberToWords(grandTotal)}
              </div>
            </div>

            <div className="col-span-6 text-[14px] space-y-1.5 bg-neutral-50 print:bg-transparent p-4 print:p-0 rounded-xl border border-neutral-100 print:border-none break-inside-avoid">
              <div className="flex justify-between items-center py-0.5 text-neutral-600">
                <span>Subtotal (MRP)</span>
                <span className="font-semibold text-foreground">₹{fmt(subtotal)}</span>
              </div>
              <div className="flex justify-between items-center py-0.5 text-[color:var(--invoice-green)] font-medium">
                <span>Discount ({discountPercentage.toFixed(2)}%)</span>
                <span className="font-semibold text-emerald-700">
                  -₹{fmt(discountAmount)}
                </span>
              </div>
              <hr className="border-neutral-200 my-1" />
              <div className="flex justify-between items-center py-0.5 text-neutral-600">
                <span>Taxable Amount</span>
                <span className="font-semibold text-foreground">₹{fmt(taxableAmount)}</span>
              </div>
              <div className="flex justify-between items-center py-0.5 text-neutral-600">
                <span>Total GST (18%)</span>
                <span className="font-semibold text-foreground">₹{fmt(gstAmount)}</span>
              </div>
              <hr className="border-neutral-200 my-1" />
              <div className="flex justify-between items-center pt-1">
                <span className="font-bold text-lg text-foreground">Grand Total</span>
                <div className="flex items-center">
                  {isEditing ? (
                    <>
                      <span className="font-extrabold text-2xl text-[color:var(--invoice-green)] print:inline hidden">
                        ₹{fmt(grandTotal)}
                      </span>
                      <div className="print:hidden flex items-center">
                        <span className="font-extrabold text-2xl text-[color:var(--invoice-green)] mr-1">₹</span>
                        <input
                          type="number"
                          value={billingSellingPrice || ""}
                          onChange={(e) => setBillingSellingPrice(parseFloat(e.target.value) || 0)}
                          className="w-32 bg-white border border-amber-300 rounded-lg text-right px-2 py-0.5 text-xl font-extrabold text-[color:var(--invoice-green)] focus:outline-none focus:ring-2 focus:ring-[color:var(--invoice-green)] shadow-xs"
                          title="Selling Price (Grand Total) - editing this automatically recalculates discount, taxable amount, and GST"
                          placeholder="0.00"
                        />
                      </div>
                    </>
                  ) : (
                    <span className="font-extrabold text-2xl text-[color:var(--invoice-green)]">
                      ₹{fmt(grandTotal)}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Footer */}
        <footer className="mt-8 pt-4 print:mt-4 print:pt-2 border-t-2 border-[color:var(--invoice-rule)] grid grid-cols-12 gap-6 items-end break-inside-avoid">
          <div className="col-span-7">
            <div className="text-[color:var(--invoice-green)] font-bold tracking-widest text-xs uppercase">
              TERMS &amp; CONDITIONS
            </div>
            <ul className="mt-1.5 text-neutral-600 text-[12.5px] leading-snug space-y-1 list-none p-0">
              <li className="flex items-start gap-1">
                <span className="shrink-0 font-medium">1.</span>
                <Editable value={term1} onChange={setTerm1} />
              </li>
              <li className="flex items-start gap-1">
                <span className="shrink-0 font-medium">2.</span>
                <Editable value={term2} onChange={setTerm2} />
              </li>
              <li className="flex items-start gap-1">
                <span className="shrink-0 font-medium">3.</span>
                <Editable value={term3} onChange={setTerm3} />
              </li>
            </ul>
            <p className="mt-1.5 text-[12px] font-semibold text-neutral-600">
              <Editable value={thankYouNote} onChange={setThankYouNote} />
            </p>
          </div>
          <div className="col-span-5 flex flex-col items-end justify-end text-right h-full">
            <div className="text-xs font-semibold text-neutral-700 mb-1.5">
              For <Editable value={company} onChange={handleCompanyChange} />
            </div>
            <div className="w-56 flex items-center justify-center py-1">
              <img
                src={authorizedSignature}
                alt="Authorized Signature"
                className="h-10 w-auto max-w-full object-contain select-none pointer-events-none"
              />
            </div>
            <div className="w-56 border-t border-neutral-400 mb-2" />
            <div className="text-[color:var(--invoice-green)] font-bold tracking-widest text-xs uppercase">
              AUTHORIZED SIGNATORY
            </div>
          </div>
        </footer>
      </article>
    </div>
    </EditModeContext.Provider>
  );
}
