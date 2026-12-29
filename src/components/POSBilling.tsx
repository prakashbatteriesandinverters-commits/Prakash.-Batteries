import React, { useState, useMemo, useEffect, useRef } from "react";
import { User, CheckCircle, Search, CreditCard, Plus, Box, Building2, Upload } from "lucide-react";
import { Product, Customer, Invoice, InvoiceProduct, BusinessProfile } from "../types";
import ProductFormModal from "./ProductFormModal";
import { parseCustomersCSV } from "../utils/csvHelper";
import { INDIAN_GST_STATES, getStateFromGstin } from "../utils/gstStates";

const SALUTATION_PREFIXES = ['Mr.', 'Mrs.', 'Ms.', 'Miss.', 'Dr.', 'Prof.'];

function splitSalutation(rawName: string, fallbackSalutation = 'Mr.') {
  let cleanName = (rawName || '').trim();
  let foundSalutation = fallbackSalutation || 'Mr.';
  let matched = true;
  while (matched) {
    matched = false;
    for (const prefix of SALUTATION_PREFIXES) {
      if (cleanName.toLowerCase().startsWith(prefix.toLowerCase() + ' ')) {
        foundSalutation = prefix;
        cleanName = cleanName.slice(prefix.length + 1).trim();
        matched = true;
        break;
      }
    }
  }
  return { cleanName, salutation: foundSalutation };
}

interface POSBillingProps {
  products: Product[];
  customers: Customer[];
  setCustomers: React.Dispatch<React.SetStateAction<Customer[]>>;
  businessProfile: BusinessProfile;
  invoices?: Invoice[];
  initialInvoice?: Invoice | null;
  onAddInvoice: (invoice: Invoice) => void;
  onUpdateInvoice?: (invoice: Invoice) => void;
  onUpdateCustomerBalance: (customerId: string, amount: number) => void;
  onAdjustStockLevels: (productsToAdjust: { productId: string, qty: number }[]) => void;
  onLogAudit: (action: string, details: string) => void;
  onAddProduct: (product: Product) => void;
  onBack?: () => void;
  documentType?: "Invoice" | "Quotation";
}

export default function POSBilling({
  products,
  customers,
  setCustomers,
  businessProfile,
  invoices = [],
  initialInvoice = null,
  onAddInvoice,
  onUpdateInvoice,
  onUpdateCustomerBalance,
  onAdjustStockLevels,
  onAddProduct,
  onLogAudit,
  onBack,
  documentType = "Invoice"
}: POSBillingProps) {
  const isEditing = Boolean(initialInvoice);
  const [step, setStep] = useState<"customer" | "billing">(() => isEditing ? "billing" : "customer");

  // CSV Import Ref
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  const handleImportCustomersCSV = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        if (!text) {
          alert("The selected CSV file is empty.");
          return;
        }

        const { customers: parsedList, errors } = parseCustomersCSV(text);
        if (errors.length > 0 && parsedList.length === 0) {
          alert(`CSV Import Error:\n${errors.join('\n')}`);
          return;
        }

        if (parsedList.length === 0) {
          alert("No valid customer records could be read from this CSV file.");
          return;
        }

        let updatedCount = 0;
        let addedCount = 0;

        setCustomers(prev => {
          const updatedExisting = [...prev];
          const newlyAdded: Customer[] = [];

          parsedList.forEach((parsed, idx) => {
            const cleanP = (parsed.phone || '').replace(/\D/g, '').slice(-10);
            const existingIndex = cleanP 
              ? updatedExisting.findIndex(c => (c.phone || '').replace(/\D/g, '').slice(-10) === cleanP) 
              : -1;

            if (existingIndex !== -1) {
              updatedExisting[existingIndex] = {
                ...updatedExisting[existingIndex],
                name: parsed.name || updatedExisting[existingIndex].name,
                email: parsed.email || updatedExisting[existingIndex].email,
                address: parsed.address || updatedExisting[existingIndex].address,
                city: parsed.city || updatedExisting[existingIndex].city,
                pincode: parsed.pincode || updatedExisting[existingIndex].pincode,
                landmark: parsed.landmark || updatedExisting[existingIndex].landmark,
                vehicleNumber: parsed.vehicleNumber || updatedExisting[existingIndex].vehicleNumber,
                gstin: parsed.gstin || updatedExisting[existingIndex].gstin,
                gstTreatment: parsed.gstTreatment || updatedExisting[existingIndex].gstTreatment,
                salutation: parsed.salutation || updatedExisting[existingIndex].salutation,
                customerType: parsed.customerType || updatedExisting[existingIndex].customerType,
                profileRating: (parsed.profileRating as any) || updatedExisting[existingIndex].profileRating,
              };
              updatedCount++;
            } else {
              const newCust: Customer = {
                id: `CUST-CSV-${Date.now().toString().slice(-4)}${idx}`,
                name: parsed.name || 'New Customer',
                phone: parsed.phone || '9999999999',
                salutation: parsed.salutation || 'Mr.',
                customerType: parsed.customerType || 'Individual',
                email: parsed.email || '',
                address: parsed.address || '',
                city: parsed.city || '',
                pincode: parsed.pincode || '',
                landmark: parsed.landmark || '',
                vehicleNumber: parsed.vehicleNumber || '',
                gstTreatment: parsed.gstTreatment || 'Consumer',
                gstin: parsed.gstin || '',
                profileRating: (parsed.profileRating as any) || 'Standard Duty',
                outstandingBalance: 0,
                creditLimit: 0,
                loyaltyPoints: 0,
                group: 'retail',
                totalPurchased: 0,
                pendingDue: 0,
                lastPurchaseDate: new Date().toISOString().split('T')[0],
                remarks: 'Imported via CSV'
              };
              newlyAdded.push(newCust);
              addedCount++;
            }
          });

          return [...newlyAdded, ...updatedExisting];
        });

        alert(`✅ CSV Import Successful!\n\n• New Customers Added: ${addedCount}\n• Existing Customers Updated: ${updatedCount}\n• Total Processed: ${parsedList.length}`);
      } catch (err: any) {
        console.error("CSV import failed", err);
        alert(`Failed to import CSV: ${err.message || 'Unknown error'}`);
      } finally {
        if (e.target) e.target.value = '';
      }
    };
    reader.readAsText(file);
  };

  // Step 1: Customer States & Errors
  const [autofilledCustomer, setAutofilledCustomer] = useState<Customer | null>(null);
  const [nameSuggestions, setNameSuggestions] = useState<Customer[]>([]);
  const [showNameDropdown, setShowNameDropdown] = useState(false);
  const [phoneSuggestions, setPhoneSuggestions] = useState<Customer[]>([]);
  const [showPhoneDropdown, setShowPhoneDropdown] = useState(false);

  const [customerFormData, setCustomerFormData] = useState(() => {
    if (initialInvoice) {
      const parsed = splitSalutation(
        initialInvoice.customerName || '',
        initialInvoice.customerGstin ? 'None' : 'Mr.'
      );
      return {
        name: parsed.cleanName,
        phone: initialInvoice.customerPhone || '',
        email: initialInvoice.customerEmail || '',
        customerType: (initialInvoice.customerGstin ? 'Company' : 'Individual') as 'Individual' | 'Company',
        salutation: parsed.salutation,
        address: initialInvoice.customerAddress || '',
        landmark: '',
        city: '',
        pincode: '',
        gstTreatment: initialInvoice.customerGstin ? 'Registered Business' : 'Consumer',
        gstin: initialInvoice.customerGstin || '',
        vehicleNumber: initialInvoice.customerVehicle || '',
        profileRating: initialInvoice.customerProfileRating || 'Standard Duty',
        remarks: ''
      };
    }
    return {
      name: '', phone: '', email: '', customerType: 'Individual' as 'Individual' | 'Company', salutation: 'Mr.',
      address: '', landmark: '', city: '', pincode: '', gstTreatment: 'Consumer',
      gstin: '', vehicleNumber: '', profileRating: 'Standard Duty', remarks: ''
    };
  });
  const [customerErrors, setCustomerErrors] = useState<Record<string, string>>({});
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(() => initialInvoice?.customerId || "");

  // Step 2: {initialInvoice ? "Edit Products & Pricing" : "Product & Payment"} States
  const [showAddProduct, setShowAddProduct] = useState(false);
  const [searchBrand, setSearchBrand] = useState("");
  const [searchModel, setSearchModel] = useState("");
  const [showDropdown, setShowDropdown] = useState(false);
  
  interface CartItem {
    product: Product;
    quantity: number;
    unitPrice: number;
  }
  const [cart, setCart] = useState<CartItem[]>(() => {
    if (initialInvoice && initialInvoice.products && initialInvoice.products.length > 0) {
      return initialInvoice.products.map(p => {
        const match = products.find(prod => prod.id === p.productId || prod.sku === p.sku);
        const prodObj: Product = match || {
          id: p.productId,
          sku: p.sku || '',
          name: p.name,
          type: 'product',
          category: p.category || 'Batteries',
          brand: p.brand || 'Generic',
          unit: 'Piece',
          mrp: p.mrp || p.price,
          sellingPrice: p.price,
          purchasePrice: 0,
          taxRate: p.taxRate || 18,
          stockLevel: 100,
          warranty: p.warranty,
          barcode: "",
          reorderPoint: 5
        };
        return {
          product: prodObj,
          quantity: p.quantity,
          unitPrice: p.price
        };
      });
    }
    return [];
  });

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [currentQty, setCurrentQty] = useState<number>(1);
  const [currentUnitPrice, setCurrentUnitPrice] = useState<string>("");
  const [sellingPriceError, setSellingPriceError] = useState<string>("");
  
  // Date and Document Date Helper (DDMMYYYY)
  const [invoiceDate, setInvoiceDate] = useState<string>(() => initialInvoice?.date ? new Date(initialInvoice.date).toISOString().split('T')[0] : new Date().toISOString().split('T')[0]);

  // Helper to extract DDMMYYYY from date string or Date object
  const getDocDateParts = (dateInput?: string | Date): string => {
    if (typeof dateInput === 'string') {
      const ymd = dateInput.match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (ymd) {
        return `${ymd[3]}${ymd[2]}${ymd[1]}`;
      }
    }
    const d = dateInput ? new Date(dateInput) : new Date();
    const validDate = isNaN(d.getTime()) ? new Date() : d;
    const day = String(validDate.getDate()).padStart(2, '0');
    const month = String(validDate.getMonth() + 1).padStart(2, '0');
    const year = String(validDate.getFullYear());
    return `${day}${month}${year}`;
  };

  // Helper to validate [PREFIX][DD][MM][YYYY][NO] format
  const isNewDocFormat = (docNo?: string, type?: "Invoice" | "Quotation", date?: string): boolean => {
    if (!docNo) return false;
    const isQuo = type === "Quotation";
    const prefix = isQuo ? "QUO" : "INV";
    const dStr = getDocDateParts(date || invoiceDate);
    return new RegExp(`^${prefix}${dStr}\\d{2,}$`, 'i').test(docNo.trim());
  };

  // Compute next sequence helper (Format: [PREFIX][DD][MM][YYYY][NO], e.g. INV1311202601 or QUO1311202601)
  const computeNextDocNumber = (type: "Invoice" | "Quotation" = "Invoice", list: Invoice[] = [], targetDate?: string): string => {
    const isQuo = type === "Quotation";
    const prefix = isQuo ? "QUO" : "INV";
    const dateStr = getDocDateParts(targetDate || invoiceDate);
    const fullPrefix = `${prefix}${dateStr}`;
    const regex = new RegExp(`^${prefix}${dateStr}(\\d+)$`, 'i');
    let maxSeq = 0;
    const existing = new Set<string>();
    for (const inv of list) {
      if (inv.invoiceNo) {
        const cleaned = inv.invoiceNo.trim().toUpperCase();
        existing.add(cleaned);
        const m = cleaned.match(regex);
        if (m && m[1]) {
          const n = parseInt(m[1], 10);
          if (!isNaN(n) && n > maxSeq) maxSeq = n;
        }
      }
    }
    let nextSeq = maxSeq + 1;
    let candidate = `${fullPrefix}${String(nextSeq).padStart(2, '0')}`;
    while (existing.has(candidate)) {
      nextSeq++;
      candidate = `${fullPrefix}${String(nextSeq).padStart(2, '0')}`;
    }
    return candidate;
  };

  // Document Sequence & Branch
  const [assignedDocNo, setAssignedDocNo] = useState<string>(() => {
    if (initialInvoice?.invoiceNo && isNewDocFormat(initialInvoice.invoiceNo, documentType, initialInvoice.date)) {
      return initialInvoice.invoiceNo;
    }
    return computeNextDocNumber(documentType, invoices, initialInvoice?.date);
  });
  const [shopBranch, setShopBranch] = useState<"Branch 1" | "Branch 2">(() => (initialInvoice?.shopBranch as any) || "Branch 2");

  const [paymentType, setPaymentType] = useState<"Full" | "Partial" | "Rental">(() => {
    if (initialInvoice?.isRental) return "Rental";
    if (initialInvoice?.paymentStatus === "Partial") return "Partial";
    return "Full";
  });
  const [partialAmount, setPartialAmount] = useState<string>(() => initialInvoice?.paidAmount ? String(initialInvoice.paidAmount) : "");
  const [rentalMonths, setRentalMonths] = useState<string>(() => initialInvoice?.rentalMonths ? String(initialInvoice.rentalMonths) : "1");
  const [rentalDeposit, setRentalDeposit] = useState<string>(() => initialInvoice?.rentalDeposit ? String(initialInvoice.rentalDeposit) : "");
  const [paymentMode, setPaymentMode] = useState<Invoice["paymentMode"]>(() => initialInvoice?.paymentMode || "Cash");
  
  const [stateOfSupply, setStateOfSupply] = useState(() => initialInvoice?.stateOfSupply || "Maharashtra");
  const [isGstEnabled, setIsGstEnabled] = useState(true);

  // Keep document number strictly synced with saved documents for (type, date): 01, 02, 03...
  useEffect(() => {
    if (initialInvoice?.invoiceNo && isNewDocFormat(initialInvoice.invoiceNo, documentType, invoiceDate)) {
      setAssignedDocNo(initialInvoice.invoiceNo);
      return;
    }
    setAssignedDocNo(computeNextDocNumber(documentType, invoices, invoiceDate));
  }, [documentType, invoices, initialInvoice, invoiceDate]);

  // Reusable customer autofill logic for Name or Phone match
  const autofillCustomer = (match: Customer) => {
    setSelectedCustomerId(match.id);
    setAutofilledCustomer(match);

    const parsed = splitSalutation(match.name || '', match.salutation || 'Mr.');
    const cleanMatchName = parsed.cleanName;
    const foundSalutation = parsed.salutation;

    const cleanPhone = (match.phone || '').replace(/\D/g, '').slice(-10);

    setCustomerFormData({
      name: cleanMatchName,
      phone: cleanPhone,
      email: match.email || '',
      customerType: (match.customerType as any) || (match.gstin ? 'Company' : 'Individual'),
      salutation: foundSalutation,
      address: match.address || '',
      landmark: match.landmark || '',
      city: match.city || '',
      pincode: match.pincode || '',
      gstTreatment: (match.gstTreatment as any) || (match.gstin ? 'Registered Business' : 'Consumer'),
      gstin: match.gstin || '',
      vehicleNumber: match.vehicleNumber || '',
      profileRating: (match.profileRating as any) || 'Standard Duty',
      remarks: match.remarks || ''
    });
    setStateOfSupply(match.stateOfSupply || getStateFromGstin(match.gstin) || "Maharashtra");

    setCustomerErrors({});
    setNameSuggestions([]);
    setShowNameDropdown(false);
    setPhoneSuggestions([]);
    setShowPhoneDropdown(false);
  };

  const handleClearCustomerForm = () => {
    setAutofilledCustomer(null);
    setSelectedCustomerId(`cust-${Date.now()}`);
    setCustomerFormData({
      name: '', phone: '', email: '', customerType: 'Individual', salutation: 'Mr.',
      address: '', landmark: '', city: '', pincode: '', gstTreatment: 'Consumer',
      gstin: '', vehicleNumber: '', profileRating: 'Standard Duty', remarks: ''
    });
    setStateOfSupply("Maharashtra");
    setCustomerErrors({});
    setNameSuggestions([]);
    setShowNameDropdown(false);
    setPhoneSuggestions([]);
    setShowPhoneDropdown(false);
  };

  // Case-insensitive Name Change & Auto-fill
  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.replace(/[^a-zA-Z\s]/g, '');
    setCustomerFormData(prev => ({ ...prev, name: val }));
    if (customerErrors.name) {
      setCustomerErrors(prev => { const n = { ...prev }; delete n.name; return n; });
    }

    const trimmed = val.trim().toLowerCase();
    if (trimmed.length >= 2) {
      const matches = customers.filter(c => {
        const cClean = c.name.toLowerCase().replace(/^(mr\.|mrs\.|ms\.|miss\.|dr\.|prof\.)\s+/, '').trim();
        return cClean.includes(trimmed) || c.name.toLowerCase().includes(trimmed);
      });
      setNameSuggestions(matches.slice(0, 5));
      setShowNameDropdown(matches.length > 0);

      // Automatic case-insensitive exact match
      const exact = customers.find(c => {
        const cClean = c.name.toLowerCase().replace(/^(mr\.|mrs\.|ms\.|miss\.|dr\.|prof\.)\s+/, '').trim();
        return cClean === trimmed || c.name.toLowerCase().trim() === trimmed;
      });
      if (exact) {
        autofillCustomer(exact);
      }
    } else {
      setNameSuggestions([]);
      setShowNameDropdown(false);
      if (autofilledCustomer) setAutofilledCustomer(null);
    }
  };

  // Phone Number Change & Auto-fill
  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 10);
    setCustomerFormData(prev => ({ ...prev, phone: digitsOnly }));
    if (customerErrors.phone) {
      setCustomerErrors(prev => {
        const next = { ...prev };
        delete next.phone;
        return next;
      });
    }

    if (digitsOnly.length >= 3) {
      const matches = customers.filter(c => {
        const cleanP = c.phone.replace(/\D/g, '');
        return cleanP.includes(digitsOnly);
      });
      setPhoneSuggestions(matches.slice(0, 5));
      setShowPhoneDropdown(matches.length > 0);

      if (digitsOnly.length === 10) {
        const exact = customers.find(c => c.phone.replace(/\D/g, '').endsWith(digitsOnly));
        if (exact) {
          autofillCustomer(exact);
        }
      }
    } else {
      setPhoneSuggestions([]);
      setShowPhoneDropdown(false);
      if (autofilledCustomer) setAutofilledCustomer(null);
    }
  };

  const handleCustomerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const newErrors: Record<string, string> = {};

    // 1. Customer Name: only alphabets and spaces, minimum 2 characters
    const cleanName = customerFormData.name.trim();
    if (!cleanName) {
      newErrors.name = "Customer name is required and cannot be empty.";
    } else if (cleanName.length < 2) {
      newErrors.name = "Customer name must be at least 2 characters.";
    } else if (!/^[a-zA-Z\s]+$/.test(cleanName)) {
      newErrors.name = "Customer name must contain only alphabets (no numbers or special characters).";
    }

    // 2. Mobile Number: exactly 10 digits, no alphabets
    const cleanPhone = customerFormData.phone.replace(/\D/g, '');
    if (!cleanPhone) {
      newErrors.phone = "Mobile number is required and cannot be empty.";
    } else if (cleanPhone.length !== 10) {
      newErrors.phone = "Mobile number must be exactly 10 digits (digits only, no alphabets).";
    }

    // 3. Email: proper email validation
    if (customerFormData.email && customerFormData.email.trim()) {
      const emailTrimmed = customerFormData.email.trim();
      const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
      if (!emailRegex.test(emailTrimmed)) {
        newErrors.email = "Please enter a valid email address (e.g. name@domain.com).";
      }
    }

    // 4. Vehicle Number: if provided, auto-capitalized & valid length
    if (customerFormData.vehicleNumber && customerFormData.vehicleNumber.trim()) {
      const vTrim = customerFormData.vehicleNumber.trim().toUpperCase();
      if (vTrim.length < 4) {
        newErrors.vehicleNumber = "Vehicle number must be at least 4 characters (e.g. MH12AB1234).";
      }
    }

    // Pincode validation
    if (customerFormData.pincode && customerFormData.pincode.trim()) {
      const pinRegex = /^\d{6}$/;
      if (!pinRegex.test(customerFormData.pincode.trim())) {
        newErrors.pincode = "Please enter a valid 6-digit postal pincode.";
      }
    }

    setCustomerErrors(newErrors);

    if (Object.keys(newErrors).length > 0) {
      const firstError = Object.values(newErrors)[0];
      alert(`Validation Warning:\n${firstError}`);
      return;
    }
    
    // We will just create an ID if it's new, otherwise use existing
    let match = customers.find(c => c.phone.replace(/\D/g, '') === cleanPhone);
    if (match) {
      setSelectedCustomerId(match.id);
    } else {
      setSelectedCustomerId(`cust-${Date.now()}`);
    }
    setStep("billing");
  };

  // Fuzzy Search Logic
  const filteredProducts = useMemo(() => {
    if (!searchModel.trim() && !searchBrand.trim()) return [];
    
    return products.filter(p => {
      if (searchBrand && p.brand.toLowerCase() !== searchBrand.toLowerCase()) return false;
      if (!searchModel.trim()) return true;

      const searchTerms = searchModel.toLowerCase().split(/\s+/).filter(Boolean);
      const targetText = `${p.sku || ""} ${p.brand || ""} ${p.name || ""} ${p.pseudoName || ""}`.toLowerCase();
      
      // All search terms must be present somewhere in the target text
      return searchTerms.every(term => targetText.includes(term));
    });
  }, [searchModel, searchBrand, products]);

  const handleProductSelect = (p: Product) => {
    setSelectedProduct(p);
    setSearchBrand(p.type === 'service' ? "" : p.brand);
    
    // Strip the brand name from the start of the product name to avoid visual duplication
    // e.g. If brand is "Luminous" and name is "Luminous 1050 Neo", it becomes "1050 Neo"
    const cleanName = p.name.toLowerCase().startsWith(p.brand.toLowerCase())
      ? p.name.substring(p.brand.length).trim()
      : p.name;
      
    setSearchModel(cleanName);
    // Requirement 3: Keep Selling Price empty by default.
    // Do not automatically populate or calculate selling price. Admin decides manually.
    setCurrentUnitPrice("");
    setSellingPriceError("");
    setCurrentQty(1);
    setShowDropdown(false);
  };

  const handleAddToCart = () => {
    if (!selectedProduct) return;
    const price = parseFloat(currentUnitPrice);
    if (!currentUnitPrice.trim() || isNaN(price) || price <= 0) {
      setSellingPriceError("Selling price is required and must be greater than ₹0.");
      alert("Please enter a valid Selling Price greater than ₹0.");
      return;
    }
    setSellingPriceError("");

    if (currentQty <= 0 || isNaN(currentQty)) {
      alert("Please enter a valid quantity (minimum 1).");
      return;
    }
    
    setCart(prev => [...prev, {
      product: selectedProduct,
      quantity: currentQty,
      unitPrice: price
    }]);

    // Reset selection
    setSelectedProduct(null);
    setSearchBrand("");
    setSearchModel("");
    setCurrentUnitPrice("");
    setSellingPriceError("");
    setCurrentQty(1);
  };

  const handleRemoveFromCart = (index: number) => {
    setCart(prev => prev.filter((_, i) => i !== index));
  };

  const handleSubmitCheckout = () => {
    if (cart.length === 0) {
      alert("Please add at least one product to the bill.");
      return;
    }

    let cartSubtotal = 0; // Total Inventory MRP
    let cartTaxableAmount = 0;
    let cartTotalTax = 0;
    let cartGrandTotal = 0; // Total Billing Selling Price (GST Inclusive)
    const invoiceProducts: InvoiceProduct[] = [];
    const stockAdjustments: { productId: string, qty: number }[] = [];

    const isInterState = stateOfSupply.trim().toLowerCase() !== "maharashtra"; // Default business state
    
    cart.forEach(item => {
      const p = item.product;
      const qty = item.quantity;
      const mrp = p.mrp && p.mrp > 0 ? p.mrp : item.unitPrice;
      const itemMrpTotal = mrp * qty;
      const lineSellingPrice = item.unitPrice * qty; // GST-inclusive Selling Price
      
      const actualTaxRate = p.type === 'service' ? 0 : (isGstEnabled ? 18 : 0);
      const taxFactor = actualTaxRate / 100;
      
      // Selling price is inclusive of GST (18%)
      const lineTaxable = actualTaxRate > 0 ? (lineSellingPrice / (1 + taxFactor)) : lineSellingPrice;
      const lineTax = lineSellingPrice - lineTaxable;
      const lineDiscount = itemMrpTotal - lineTaxable;

      let cgst = 0;
      let sgst = 0;
      let igst = 0;

      if (isGstEnabled && actualTaxRate > 0) {
        if (isInterState) {
          igst = lineTax;
        } else {
          cgst = lineTax / 2;
          sgst = lineTax / 2;
        }
      }

      cartSubtotal += itemMrpTotal;
      cartTaxableAmount += lineTaxable;
      cartTotalTax += lineTax;
      cartGrandTotal += lineSellingPrice;

      invoiceProducts.push({
        productId: p.id,
        sku: p.sku,
        name: p.name,
        brand: p.brand,
        category: p.category,
        hsnSac: p.hsnSac,
        warranty: p.warranty || '24+24 Months',
        quantity: qty,
        mrp: mrp,
        price: item.unitPrice, // Unit Selling Price entered during billing
        discount: Math.round(lineDiscount * 100) / 100,
        taxRate: actualTaxRate,
        cgst: Math.round(cgst * 100) / 100,
        sgst: Math.round(sgst * 100) / 100,
        igst: Math.round(igst * 100) / 100,
        total: lineSellingPrice
      });

      stockAdjustments.push({ productId: p.id, qty });
    });

    const cartDiscountAmount = cartSubtotal - cartTaxableAmount;
    const cartDiscountPercentage = cartSubtotal > 0 ? (cartDiscountAmount / cartSubtotal) * 100 : 0;

    let paidAmt = cartGrandTotal;
    let dueAmt = 0;
    let payStatus: Invoice["paymentStatus"] = "Paid";

    if (documentType === "Quotation") {
      payStatus = "Pending";
      paidAmt = 0;
      dueAmt = cartGrandTotal;
    } else if (paymentType === "Partial") {
      const pAmt = parseFloat(partialAmount);
      if (isNaN(pAmt) || pAmt <= 0) {
        alert("Please enter a valid Partial payment amount greater than ₹0.");
        return;
      }
      if (pAmt > cartGrandTotal) {
        alert(`Partial payment amount (₹${pAmt.toLocaleString()}) cannot exceed Grand Total (₹${cartGrandTotal.toLocaleString()}).`);
        return;
      }
      paidAmt = pAmt;
      dueAmt = cartGrandTotal - paidAmt;
      payStatus = dueAmt > 0 ? "Partial" : "Paid";
      if (paidAmt === 0) payStatus = "Unpaid";
    } else if (paymentType === "Rental") {
      const months = parseInt(rentalMonths);
      if (isNaN(months) || months < 1) {
        alert("Please enter a valid rental duration (minimum 1 month).");
        return;
      }
      paidAmt = parseFloat(rentalDeposit) || 0;
      dueAmt = cartGrandTotal - paidAmt;
      payStatus = dueAmt > 0 ? "Partial" : "Paid";
    }

    const generatedNo = computeNextDocNumber(documentType, invoices, invoiceDate);
    const finalDocNo = (initialInvoice?.invoiceNo && isNewDocFormat(initialInvoice.invoiceNo, documentType, invoiceDate))
      ? initialInvoice.invoiceNo
      : (isNewDocFormat(assignedDocNo, documentType, invoiceDate) ? assignedDocNo : generatedNo);
    const parsedCustomerName = splitSalutation(customerFormData.name || '', customerFormData.salutation);
    const baseCustomerName = parsedCustomerName.cleanName;
    const formattedCustomerName = baseCustomerName
      ? (customerFormData.salutation && customerFormData.salutation !== 'None'
          ? `${customerFormData.salutation} ${baseCustomerName}`
          : baseCustomerName)
      : "Walk-In Customer";

    const finalizedInvoice: Invoice = {
      id: initialInvoice ? initialInvoice.id : `${documentType === 'Quotation' ? 'quot' : 'inv'}-${Date.now()}`,
      type: documentType,
      invoiceNo: finalDocNo,
      shopBranch: shopBranch,
      date: new Date(invoiceDate).toISOString(),
      customerId: selectedCustomerId,
      customerName: formattedCustomerName,
      customerPhone: customerFormData.phone || "99999 99999",
      customerAddress: customerFormData.address,
      customerEmail: customerFormData.email,
      customerGstin: customerFormData.gstin,
      customerVehicle: customerFormData.vehicleNumber,
      customerProfileRating: customerFormData.profileRating,
      products: invoiceProducts,
      subtotal: Math.round(cartSubtotal * 100) / 100,
      billDiscount: Math.round(cartDiscountAmount * 100) / 100,
      totalTax: Math.round(cartTotalTax * 100) / 100,
      grandTotal: Math.round(cartGrandTotal * 100) / 100,
      taxableAmount: Math.round(cartTaxableAmount * 100) / 100,
      discountPercentage: Math.round(cartDiscountPercentage * 100) / 100,
      paymentMode,
      paymentStatus: payStatus,
      paidAmount: paidAmt,
      dueAmount: dueAmt,
      stateOfSupply,
      isGstCompliant: isGstEnabled,
      isSynced: false,
      offlineCreated: initialInvoice ? initialInvoice.offlineCreated : true,
      notes: initialInvoice?.notes || "",
      isRental: paymentType === "Rental",
      rentalMonths: paymentType === "Rental" ? Number(rentalMonths) : undefined,
      rentalDeposit: paymentType === "Rental" ? Number(rentalDeposit) : undefined
    };

    // Save or update the customer record so address/email/gstin appear on the bill
    const customerExists = customers.find(c => c.id === selectedCustomerId);
    if (!customerExists) {
      setCustomers(prev => [...prev, {
        id: selectedCustomerId,
        name: baseCustomerName || "Walk-In Customer",
        phone: customerFormData.phone || "99999 99999",
        email: customerFormData.email,
        address: customerFormData.address,
        gstin: customerFormData.gstin,
        customerType: customerFormData.customerType,
        salutation: customerFormData.salutation,
        landmark: customerFormData.landmark,
        city: customerFormData.city,
        pincode: customerFormData.pincode,
        gstTreatment: customerFormData.gstTreatment,
        stateOfSupply: stateOfSupply,
        vehicleNumber: customerFormData.vehicleNumber,
        profileRating: customerFormData.profileRating,
        remarks: customerFormData.remarks,
        outstandingBalance: 0,
        creditLimit: 0,
        loyaltyPoints: 0,
        group: 'Retail',
        totalPurchased: 0,
        pendingDue: 0,
        lastPurchaseDate: new Date(invoiceDate).toISOString().split('T')[0]
      }]);
    } else {
      // Update existing customer with any newly entered details
      setCustomers(prev => prev.map(c => c.id === selectedCustomerId ? {
        ...c,
        address: customerFormData.address || c.address,
        email: customerFormData.email || c.email,
        gstin: customerFormData.gstin || c.gstin,
        stateOfSupply: stateOfSupply || c.stateOfSupply,
        vehicleNumber: customerFormData.vehicleNumber || c.vehicleNumber,
        city: customerFormData.city || c.city,
        pincode: customerFormData.pincode || c.pincode
      } : c));
    }
    
    if (initialInvoice && onUpdateInvoice) {
      onLogAudit(`Edit ${documentType}`, `Updated ${documentType.toLowerCase()} ${finalDocNo} for ₹${cartGrandTotal.toLocaleString()}`);
      onUpdateInvoice(finalizedInvoice);
    } else {
      if (documentType !== "Quotation") {
        onAdjustStockLevels(stockAdjustments);
      }

      if (documentType !== "Quotation" && dueAmt > 0) {
        onUpdateCustomerBalance(selectedCustomerId, dueAmt);
      }
      
      onLogAudit(`Create ${documentType}`, `Issued ${documentType.toLowerCase()} ${finalDocNo} for ₹${cartGrandTotal.toLocaleString()}`);

      // Apply Side-Effects - Call this LAST because it might trigger unmounting of POSBilling
      onAddInvoice(finalizedInvoice);
    }
  };

  // Get unique brands
  const uniqueBrands = Array.from(
    new Map(products.filter(p => p.brand && p.type !== 'service').map(p => [p.brand.trim().toUpperCase(), p.brand.trim()])).values()
  ).sort();

  return (
    <div className="grid grid-cols-1 gap-4 sm:gap-6 max-w-4xl mx-auto min-h-[calc(100dvh-7rem)] md:h-[calc(100vh-10rem)]">
      
      {/* --------------------- STEP 1: CUSTOMER FORM --------------------- */}
      {step === "customer" && (
        <div className="h-full flex flex-col bg-white rounded-2xl sm:rounded-3xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="px-4 sm:px-7 py-4 sm:py-5 flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/50">
            <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2 uppercase tracking-wider">
              <div className="w-2.5 h-2.5 rounded-full bg-blue-500 shadow-sm"></div>
              Step 1: {initialInvoice ? "Edit Customer Details" : "Customer Details"}
            </h3>
            <div className="flex items-center gap-2">
              <input
                type="file"
                ref={csvInputRef}
                accept=".csv"
                className="hidden"
                onChange={handleImportCustomersCSV}
              />
              <button 
                type="button"
                onClick={() => csvInputRef.current?.click()}
                className="text-xs font-semibold text-sky-700 bg-sky-50 hover:bg-sky-100 border border-sky-200 px-3 py-1.5 rounded-lg shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
                title="Bulk import customers from CSV"
              >
                <Upload size={14} />
                <span>Import Customers CSV</span>
              </button>
              {onBack && (
                <button 
                  type="button"
                  onClick={onBack}
                  className="text-xs font-bold text-slate-500 hover:text-slate-800 transition-colors bg-white border border-slate-200 px-3 py-1.5 rounded-lg shadow-sm"
                >
                  ← Back to {documentType === 'Quotation' ? 'Quotations' : 'Invoices'}
                </button>
              )}
            </div>
          </div>
          
          <div className="flex-1 overflow-y-auto p-4 sm:p-8">
            <form onSubmit={handleCustomerSubmit} className="space-y-6 max-w-2xl mx-auto">
              
              {/* Customer Type */}
              <div>
                <label className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider mb-2">Customer Type</label>
                <div className="flex gap-2">
                  <button 
                    type="button"
                    onClick={() => setCustomerFormData(prev => ({ ...prev, customerType: 'Individual', salutation: 'Mr.', gstTreatment: 'Consumer' }))}
                    className={`flex-1 py-3 text-sm font-bold rounded-xl border-2 transition-all ${customerFormData.customerType === 'Individual' ? 'border-blue-500 bg-blue-50 text-blue-700 shadow-sm' : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300'}`}
                  >
                    Individual
                  </button>
                  <button 
                    type="button"
                    onClick={() => setCustomerFormData(prev => ({ ...prev, customerType: 'Company', salutation: 'None', gstTreatment: 'Registered Business' }))}
                    className={`flex-1 py-3 text-sm font-bold rounded-xl border-2 transition-all ${customerFormData.customerType === 'Company' ? 'border-blue-500 bg-blue-50 text-blue-700 shadow-sm' : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300'}`}
                  >
                    Company
                  </button>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-4">
                <div className="w-full sm:w-1/3">
                  <label className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider mb-2">Salutation</label>
                  <select
                    value={customerFormData.salutation}
                    onChange={(e) => setCustomerFormData(prev => ({ ...prev, salutation: e.target.value }))}
                    className="w-full bg-white border border-slate-200 rounded-xl p-3 text-sm font-bold text-slate-700 focus:outline-none focus:border-blue-500 transition-colors shadow-sm"
                  >
                    <option value="None">None</option>
                    <option value="Mr.">Mr.</option>
                    <option value="Mrs.">Mrs.</option>
                    <option value="Ms.">Ms.</option>
                    <option value="Miss.">Miss.</option>
                    <option value="Dr.">Dr.</option>
                  </select>
                </div>
                <div className="flex-1 relative">
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      Full Name (Alphabets Only) <span className="text-rose-500">*</span>
                    </label>
                    {autofilledCustomer && (
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full flex items-center gap-1">
                          ✓ Autofilled
                        </span>
                        <button
                          type="button"
                          onClick={handleClearCustomerForm}
                          className="text-[10px] font-bold text-slate-400 hover:text-rose-600 transition-colors underline"
                          title="Clear form to enter a new customer"
                        >
                          Clear
                        </button>
                      </div>
                    )}
                  </div>
                  <input
                    type="text"
                    required
                    value={customerFormData.name}
                    onChange={handleNameChange}
                    onFocus={() => {
                      if (nameSuggestions.length > 0) setShowNameDropdown(true);
                    }}
                    className={`w-full bg-white border ${customerErrors.name ? 'border-rose-500 bg-rose-50/20' : 'border-slate-200'} rounded-xl p-3 text-sm font-bold text-slate-700 focus:outline-none focus:border-blue-500 transition-colors shadow-sm`}
                    placeholder="e.g. Anand Kumar"
                    autoComplete="off"
                  />
                  {showNameDropdown && nameSuggestions.length > 0 && (
                    <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-slate-200 rounded-2xl shadow-xl z-50 overflow-hidden divide-y divide-slate-100 max-h-60 overflow-y-auto">
                      <div className="px-3 py-1.5 bg-slate-50 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        Existing Customers ({nameSuggestions.length}) — Click to autofill
                      </div>
                      {nameSuggestions.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            autofillCustomer(c);
                          }}
                          className="w-full text-left p-3 hover:bg-blue-50/70 transition-colors flex items-center justify-between gap-3 group cursor-pointer"
                        >
                          <div>
                            <div className="text-xs font-bold text-slate-800 group-hover:text-blue-700">
                              {(() => {
                                const parsed = splitSalutation(c.name || '', c.salutation || '');
                                const sal = c.salutation && c.salutation !== 'None' ? `${c.salutation} ` : '';
                                return `${sal}${parsed.cleanName}`;
                              })()}
                            </div>
                            <div className="text-[11px] text-slate-500 flex items-center gap-2 flex-wrap mt-0.5">
                              <span>📞 {c.phone}</span>
                              {c.vehicleNumber && <span>🚗 {c.vehicleNumber}</span>}
                              {c.address && <span className="truncate max-w-[200px]">📍 {c.address}</span>}
                            </div>
                          </div>
                          <span className="text-[10px] font-extrabold text-blue-600 bg-blue-100/60 px-2 py-1 rounded-md shrink-0">
                            Autofill
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                  {customerErrors.name && (
                    <p className="text-[11px] font-semibold text-rose-600 mt-1">{customerErrors.name}</p>
                  )}
                </div>
              </div>

              <div className="flex gap-4">
                <div className="flex-1 relative">
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      WhatsApp Mobile (10 Digits Only) <span className="text-rose-500">*</span>
                    </label>
                  </div>
                  <div className="flex">
                    <span className="bg-slate-50 border border-slate-200 border-r-0 rounded-l-xl p-3 text-sm font-bold text-slate-600 flex items-center justify-center">+91</span>
                    <input
                      type="tel"
                      inputMode="numeric"
                      pattern="[0-9]{10}"
                      maxLength={10}
                      required
                      value={customerFormData.phone}
                      onChange={handlePhoneChange}
                      onFocus={() => {
                        if (phoneSuggestions.length > 0) setShowPhoneDropdown(true);
                      }}
                      className={`w-full bg-slate-50 border ${customerErrors.phone ? 'border-rose-500 bg-rose-50/20' : 'border-slate-200'} rounded-r-xl p-3 text-sm font-bold text-slate-700 focus:outline-none focus:border-blue-500 focus:bg-white transition-colors font-mono`}
                      placeholder="9876543210"
                      autoComplete="off"
                    />
                  </div>
                  {showPhoneDropdown && phoneSuggestions.length > 0 && (
                    <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-slate-200 rounded-2xl shadow-xl z-50 overflow-hidden divide-y divide-slate-100 max-h-60 overflow-y-auto">
                      <div className="px-3 py-1.5 bg-slate-50 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        Existing Customers ({phoneSuggestions.length}) — Click to autofill
                      </div>
                      {phoneSuggestions.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            autofillCustomer(c);
                          }}
                          className="w-full text-left p-3 hover:bg-blue-50/70 transition-colors flex items-center justify-between gap-3 group cursor-pointer"
                        >
                          <div>
                            <div className="text-xs font-bold text-slate-800 group-hover:text-blue-700">
                              {(() => {
                                const parsed = splitSalutation(c.name || '', c.salutation || '');
                                const sal = c.salutation && c.salutation !== 'None' ? `${c.salutation} ` : '';
                                return `${sal}${parsed.cleanName}`;
                              })()}
                            </div>
                            <div className="text-[11px] text-slate-500 flex items-center gap-2 flex-wrap mt-0.5">
                              <span>📞 {c.phone}</span>
                              {c.vehicleNumber && <span>🚗 {c.vehicleNumber}</span>}
                              {c.address && <span className="truncate max-w-[200px]">📍 {c.address}</span>}
                            </div>
                          </div>
                          <span className="text-[10px] font-extrabold text-blue-600 bg-blue-100/60 px-2 py-1 rounded-md shrink-0">
                            Autofill
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                  {customerErrors.phone && (
                    <p className="text-[11px] font-semibold text-rose-600 mt-1">{customerErrors.phone}</p>
                  )}
                </div>
                <div className="flex-1">
                  <label className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider mb-2">Contact Email</label>
                  <input
                    type="email"
                    value={customerFormData.email}
                    onChange={(e) => {
                      const cleanEmail = e.target.value.replace(/\s/g, '');
                      setCustomerFormData(prev => ({ ...prev, email: cleanEmail }));
                      if (customerErrors.email) setCustomerErrors(prev => { const n = { ...prev }; delete n.email; return n; });
                    }}
                    className={`w-full bg-slate-50 border ${customerErrors.email ? 'border-rose-500 bg-rose-50/20' : 'border-slate-200'} rounded-xl p-3 text-sm font-bold text-slate-700 focus:outline-none focus:border-blue-500 focus:bg-white transition-colors`}
                    placeholder="e.g. anand@kumarcorp.com"
                  />
                  {customerErrors.email && (
                    <p className="text-[11px] font-semibold text-rose-600 mt-1">{customerErrors.email}</p>
                  )}
                </div>
              </div>

              {/* Address & GST Status */}
              <div className="bg-slate-50 border border-slate-100 rounded-2xl p-5 space-y-5">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                  {customerFormData.customerType === 'Company' ? 'Company Address & GST Status' : 'Home Address & GST Status'}
                </span>
                
                <div>
                  <label className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider mb-2">
                    {customerFormData.customerType === 'Company' ? 'Office Address' : 'Home Address'}
                  </label>
                  <input
                    type="text"
                    value={customerFormData.address}
                    onChange={(e) => setCustomerFormData(prev => ({ ...prev, address: e.target.value }))}
                    className="w-full bg-white border border-slate-200 rounded-xl p-3 text-sm font-bold text-slate-700 focus:outline-none focus:border-blue-500 transition-colors shadow-sm"
                    placeholder="Flat/Shop No., Building, Street Name"
                  />
                </div>

                <div className="flex gap-4">
                  <div className="flex-1">
                    <label className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider mb-2">Pincode</label>
                    <input
                      type="text"
                      maxLength={6}
                      inputMode="numeric"
                      value={customerFormData.pincode}
                      onChange={(e) => {
                        const cleanPin = e.target.value.replace(/\D/g, '').slice(0, 6);
                        setCustomerFormData(prev => ({ ...prev, pincode: cleanPin }));
                        if (customerErrors.pincode) setCustomerErrors(prev => { const n = { ...prev }; delete n.pincode; return n; });
                      }}
                      className={`w-full bg-white border ${customerErrors.pincode ? 'border-rose-500 bg-rose-50/20' : 'border-slate-200'} rounded-xl p-3 text-sm font-mono font-bold text-slate-700 focus:outline-none focus:border-blue-500 transition-colors shadow-sm`}
                      placeholder="e.g. 411001"
                    />
                    {customerErrors.pincode && (
                      <p className="text-[11px] font-semibold text-rose-600 mt-1">{customerErrors.pincode}</p>
                    )}
                  </div>
                  <div className="flex-1">
                    <label className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider mb-2">Landmark</label>
                    <input
                      type="text"
                      value={customerFormData.landmark}
                      onChange={(e) => setCustomerFormData(prev => ({ ...prev, landmark: e.target.value }))}
                      className="w-full bg-white border border-slate-200 rounded-xl p-3 text-sm font-bold text-slate-700 focus:outline-none focus:border-blue-500 transition-colors shadow-sm"
                      placeholder="e.g. Near Apollo Hospital"
                    />
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-4">
                  <div className="flex-1">
                    <label className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider mb-2">GST Treatment</label>
                    <select
                      value={customerFormData.gstTreatment}
                      onChange={(e) => setCustomerFormData(prev => ({ ...prev, gstTreatment: e.target.value }))}
                      className="w-full bg-white border border-slate-200 rounded-xl p-3 text-sm font-bold text-slate-700 focus:outline-none focus:border-blue-500 transition-colors shadow-sm"
                    >
                      {customerFormData.customerType === 'Company' ? (
                        <>
                          <option value="Registered Business">Registered Business</option>
                          <option value="Unregistered Business">Unregistered Business</option>
                        </>
                      ) : (
                        <>
                          <option value="Consumer">Consumer</option>
                          <option value="Registered Business">Registered Business</option>
                          <option value="Unregistered Business">Unregistered Business</option>
                        </>
                      )}
                    </select>
                  </div>

                  {customerFormData.gstTreatment === 'Registered Business' ? (
                    <div className="flex-1">
                      <label className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider mb-2">
                        State of Supply <span className="text-rose-500">*</span>
                      </label>
                      <select
                        value={stateOfSupply}
                        onChange={(e) => setStateOfSupply(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded-xl p-3 text-sm font-bold text-slate-700 focus:outline-none focus:border-blue-500 transition-colors shadow-sm"
                      >
                        {INDIAN_GST_STATES.map((st) => (
                          <option key={st.code} value={st.name}>
                            {st.code} - {st.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div className="flex-1">
                      <label className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider mb-2">
                        Vehicle Number
                      </label>
                      <input
                        type="text"
                        maxLength={15}
                        value={customerFormData.vehicleNumber}
                        onChange={(e) => {
                          const val = e.target.value.toUpperCase().replace(/[^A-Z0-9\s-]/g, '').slice(0, 15);
                          setCustomerFormData(prev => ({ ...prev, vehicleNumber: val }));
                          if (customerErrors.vehicleNumber) setCustomerErrors(prev => { const n = { ...prev }; delete n.vehicleNumber; return n; });
                        }}
                        className={`w-full bg-white border ${customerErrors.vehicleNumber ? 'border-rose-500 bg-rose-50/20' : 'border-slate-200'} rounded-xl p-3 text-sm font-mono font-bold text-slate-700 uppercase focus:outline-none focus:border-blue-500 transition-colors shadow-sm`}
                        placeholder="e.g. MH 12 AB 1234"
                      />
                      {customerErrors.vehicleNumber && (
                        <p className="text-[11px] font-semibold text-rose-600 mt-1">{customerErrors.vehicleNumber}</p>
                      )}
                    </div>
                  )}
                </div>

                {customerFormData.gstTreatment === 'Registered Business' && (
                  <div className="flex flex-col sm:flex-row gap-4">
                    <div className="flex-1">
                      <label className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider mb-2">
                        Vehicle Number
                      </label>
                      <input
                        type="text"
                        maxLength={15}
                        value={customerFormData.vehicleNumber}
                        onChange={(e) => {
                          const val = e.target.value.toUpperCase().replace(/[^A-Z0-9\s-]/g, '').slice(0, 15);
                          setCustomerFormData(prev => ({ ...prev, vehicleNumber: val }));
                          if (customerErrors.vehicleNumber) setCustomerErrors(prev => { const n = { ...prev }; delete n.vehicleNumber; return n; });
                        }}
                        className={`w-full bg-white border ${customerErrors.vehicleNumber ? 'border-rose-500 bg-rose-50/20' : 'border-slate-200'} rounded-xl p-3 text-sm font-mono font-bold text-slate-700 uppercase focus:outline-none focus:border-blue-500 transition-colors shadow-sm`}
                        placeholder="e.g. MH 12 AB 1234"
                      />
                      {customerErrors.vehicleNumber && (
                        <p className="text-[11px] font-semibold text-rose-600 mt-1">{customerErrors.vehicleNumber}</p>
                      )}
                    </div>

                    <div className="flex-1">
                      <label className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider mb-2">
                        GSTIN Number
                      </label>
                      <input
                        type="text"
                        value={customerFormData.gstin}
                        onChange={(e) => {
                          const val = e.target.value.toUpperCase();
                          setCustomerFormData(prev => ({ ...prev, gstin: val }));
                          const detectedState = getStateFromGstin(val.trim());
                          if (detectedState) {
                            setStateOfSupply(detectedState);
                          }
                          if (customerErrors.gstin) setCustomerErrors(prev => { const n = { ...prev }; delete n.gstin; return n; });
                        }}
                        className="w-full bg-white border border-slate-200 rounded-xl p-3 text-sm font-mono font-bold text-slate-700 uppercase focus:outline-none focus:border-blue-500 transition-colors shadow-sm"
                        placeholder="e.g. 27ASIPP2128C1ZY"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Customer Class */}
              <div>
                <label className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider mb-2">Customer Class</label>
                <div className="flex gap-3">
                  <button 
                    type="button"
                    onClick={() => setCustomerFormData(prev => ({ ...prev, profileRating: 'High Capacity' }))}
                    className={`flex-1 py-3 text-sm font-bold rounded-xl border-2 transition-all ${customerFormData.profileRating === 'High Capacity' ? 'border-emerald-500 bg-white text-emerald-700 shadow-sm' : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300'}`}
                  >
                    High Capacity
                  </button>
                  <button 
                    type="button"
                    onClick={() => setCustomerFormData(prev => ({ ...prev, profileRating: 'Standard Duty' }))}
                    className={`flex-1 py-3 text-sm font-bold rounded-xl border-2 transition-all ${customerFormData.profileRating === 'Standard Duty' ? 'border-amber-500 bg-white text-amber-700 shadow-sm' : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300'}`}
                  >
                    Standard Duty
                  </button>
                  <button 
                    type="button"
                    onClick={() => setCustomerFormData(prev => ({ ...prev, profileRating: 'Eco Rating' }))}
                    className={`flex-1 py-3 text-sm font-bold rounded-xl border-2 transition-all ${customerFormData.profileRating === 'Eco Rating' ? 'border-rose-500 bg-white text-rose-700 shadow-sm' : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300'}`}
                  >
                    Eco Rating
                  </button>
                </div>
              </div>

              {/* Remarks */}
              <div>
                <label className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider mb-2">Remarks</label>
                <input
                  type="text"
                  value={customerFormData.remarks}
                  onChange={(e) => setCustomerFormData(prev => ({ ...prev, remarks: e.target.value }))}
                  className="w-full bg-white border border-slate-200 rounded-xl p-3 text-sm font-bold text-slate-700 focus:outline-none focus:border-blue-500 transition-colors shadow-sm"
                  placeholder="Any additional notes..."
                />
              </div>

              <button type="submit" className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-3xl text-sm font-bold transition-colors flex items-center justify-center gap-2 shadow-md">
                <CheckCircle size={18} /> Proceed to Product Selection
              </button>
            </form>
          </div>
        </div>
      )}

      {/* --------------------- STEP 2: PRODUCT SELECTION & PAYMENT --------------------- */}
      {step === "billing" && (
        <div className="h-full flex flex-col bg-white rounded-3xl shadow-sm border border-slate-200 overflow-hidden">
          
          <div className="px-7 py-5 flex items-center justify-between border-b border-slate-100 bg-slate-50/50 shrink-0">
            <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2 uppercase tracking-wider">
              <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-sm"></div>
              Step 2: Product & Payment
            </h3>
            <button 
              onClick={() => setStep("customer")}
              className="text-xs font-bold text-slate-500 hover:text-slate-800 transition-colors bg-white border border-slate-200 px-3 py-1.5 rounded-lg shadow-sm"
            >
              ← Back
            </button>
          </div>
          
          <div className="flex-1 overflow-y-auto p-4 sm:p-8">
            <div className="max-w-2xl mx-auto space-y-8">
              
              {/* Document Details & Shop Branch */}
              <div className="bg-slate-50 border border-slate-200/90 rounded-2xl p-4.5 grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider mb-1.5">
                    {documentType === 'Quotation' ? 'Quotation Number' : 'Invoice Number'}
                  </label>
                  <div className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm font-extrabold font-mono text-blue-600 shadow-2xs">
                    {isNewDocFormat(assignedDocNo, documentType, invoiceDate)
                      ? assignedDocNo
                      : computeNextDocNumber(documentType, invoices, invoiceDate)}
                  </div>
                </div>

                <div>
                  <label className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider mb-1.5">Date</label>
                  <input
                    type="date"
                    required
                    value={invoiceDate}
                    onChange={(e) => setInvoiceDate(e.target.value)}
                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm font-bold text-slate-700 focus:outline-none focus:border-blue-500 shadow-2xs"
                  />
                </div>

                <div>
                  <label className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider mb-1.5">
                    Shop Branch <span className="text-rose-500">*</span>
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setShopBranch("Branch 1")}
                      className={`flex-1 py-2 text-xs font-bold rounded-xl border transition-all ${
                        shopBranch === "Branch 1"
                          ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                          : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      Branch 1
                    </button>
                    <button
                      type="button"
                      onClick={() => setShopBranch("Branch 2")}
                      className={`flex-1 py-2 text-xs font-bold rounded-xl border transition-all ${
                        shopBranch === "Branch 2"
                          ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                          : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      Branch 2
                    </button>
                  </div>
                </div>
              </div>

              {/* Product Selection Section */}
              <div className="space-y-5">
                <div className="flex items-center justify-between border-b pb-2">
                  <h4 className="font-bold text-sm tracking-tight text-slate-900 flex items-center gap-1.5">
                    <Box size={16} className="text-emerald-600" /> Select Product
                  </h4>
                  <button 
                    onClick={() => setShowAddProduct(true)}
                    className="text-[11px] font-bold bg-blue-50 text-blue-600 hover:bg-blue-100 transition-colors px-3 py-1.5 rounded-lg flex items-center gap-1 shadow-sm border border-blue-100 uppercase tracking-wider"
                  >
                    <Plus size={14} /> Add New Product
                  </button>
                </div>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider mb-2">Brand</label>
                    <select
                      value={searchBrand}
                      onChange={(e) => setSearchBrand(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm font-bold text-slate-700 focus:outline-none focus:border-blue-500"
                    >
                      <option value="">-- Choose Brand --</option>
                      {uniqueBrands.map(b => (
                        <option key={b} value={b}>{b}</option>
                      ))}
                    </select>
                  </div>
                  
                  <div className="relative">
                    <label className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider mb-2">Product Name</label>
                    <div className="relative">
                      <input
                        type="text"
                        value={searchModel}
                        onChange={(e) => {
                          setSearchModel(e.target.value);
                          setShowDropdown(true);
                        }}
                        onFocus={() => setShowDropdown(true)}
                        placeholder="Search product..."
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 pl-10 text-sm font-bold text-slate-700 focus:outline-none focus:border-blue-500"
                      />
                      <Search className="absolute left-3 top-3 text-slate-400" size={16} />
                    </div>

                    {showDropdown && searchModel && filteredProducts.length > 0 && (
                      <div className="absolute left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-xl z-50 py-1.5 max-h-48 overflow-y-auto">
                        {filteredProducts.map(p => (
                          <div 
                            key={p.id}
                            onClick={() => handleProductSelect(p)}
                            className="px-4 py-2 hover:bg-slate-50 cursor-pointer flex justify-between items-center"
                          >
                            <div>
                              <div className="font-bold text-sm">
                                {p.name}
                                {p.pseudoName && (
                                  <span className="ml-1.5 text-xs font-medium text-blue-600">({p.pseudoName})</span>
                                )}
                              </div>
                              <div className="text-[10px] text-slate-400 font-mono">{p.type === 'service' ? p.sku : `${p.brand} • ${p.sku}`}</div>
                            </div>
                            <div className="font-mono text-xs font-bold text-emerald-600">
                              ₹{p.mrp || p.sellingPrice}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Auto-filled Read-only details */}
                <div className="bg-slate-50 rounded-2xl border border-slate-100 p-4 grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div>
                    <span className="block text-[9px] font-bold text-slate-400 uppercase">Category (HSN)</span>
                    <span className="font-semibold text-sm text-slate-700">
                      {selectedProduct ? `${selectedProduct.category} (${(selectedProduct.hsnSac || (selectedProduct.category?.toLowerCase() === 'services' ? '998719' : '8507')).padEnd(selectedProduct.category?.toLowerCase() === 'services' ? 6 : 8, '0')})` : '—'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[9px] font-bold text-slate-400 uppercase">SKU</span>
                    <span className="font-semibold text-sm text-slate-700 font-mono">
                      {selectedProduct?.sku || '—'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[9px] font-bold text-slate-400 uppercase">Warranty</span>
                    <span className="font-semibold text-sm text-slate-700">
                      {selectedProduct?.warranty || '—'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[9px] font-bold text-slate-400 uppercase">MRP</span>
                    <span className="font-semibold text-sm text-slate-700 font-mono">
                      {selectedProduct ? `₹${selectedProduct.mrp || selectedProduct.sellingPrice}` : '—'}
                    </span>
                  </div>
                </div>

                {/* Add to Cart Inputs (Always rendered to prevent layout shift, disabled if no product) */}
                <div className={`flex items-end gap-4 transition-all duration-300 ${!selectedProduct ? 'opacity-50 pointer-events-none grayscale' : 'animate-in fade-in slide-in-from-top-2'}`}>
                  <div className="flex-1">
                    <label className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider mb-2">
                      Selling Price (Manual Entry) <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <span className="absolute left-4 top-3 text-slate-500 font-bold font-mono">₹</span>
                      <input
                        type="number"
                        disabled={!selectedProduct}
                        value={currentUnitPrice}
                        onChange={(e) => {
                          setCurrentUnitPrice(e.target.value);
                          if (sellingPriceError) setSellingPriceError("");
                        }}
                        className={`w-full bg-white border ${sellingPriceError ? 'border-rose-500 bg-rose-50/20' : 'border-slate-200'} rounded-xl p-3 pl-8 text-sm font-bold text-slate-800 font-mono focus:outline-none focus:border-blue-500 shadow-sm disabled:bg-slate-50 disabled:text-slate-400`}
                        placeholder="Enter Selling Price"
                      />
                    </div>
                    {sellingPriceError && (
                      <p className="text-[11px] font-semibold text-rose-600 mt-1">{sellingPriceError}</p>
                    )}
                  </div>
                  <div className="w-24">
                    <label className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider mb-2">Qty</label>
                    <input
                      type="number"
                      min="1"
                      disabled={!selectedProduct}
                      value={currentQty}
                      onChange={(e) => setCurrentQty(parseInt(e.target.value) || 1)}
                      className="w-full bg-white border border-slate-200 rounded-xl p-3 text-sm font-bold text-center text-slate-800 font-mono focus:outline-none focus:border-blue-500 shadow-sm disabled:bg-slate-50 disabled:text-slate-400"
                    />
                  </div>
                  <button
                    disabled={!selectedProduct}
                    onClick={handleAddToCart}
                    className="h-[46px] px-6 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white font-bold rounded-xl shadow-md transition-colors whitespace-nowrap"
                  >
                    Add to {documentType === 'Quotation' ? 'Quotation' : 'Invoice'}
                  </button>
                </div>
              </div>

              {/* Cart List */}
              {cart.length > 0 && (
                <div className="bg-slate-50 border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="px-4 py-2 border-b border-slate-200 bg-slate-100/50 flex justify-between items-center">
                    <h5 className="font-bold text-xs text-slate-600 uppercase tracking-wider">Added Products</h5>
                    <span className="text-xs font-bold text-slate-500">{cart.length} item(s)</span>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {cart.map((item, index) => (
                      <div key={index} className="p-4 flex items-center justify-between bg-white hover:bg-slate-50 transition-colors">
                        <div>
                          <div className="font-bold text-sm text-slate-800">{item.product.name}</div>
                          <div className="text-[10px] text-slate-500 uppercase tracking-wide">
                            {item.product.brand} {item.product.mrp ? `• MRP: ₹${item.product.mrp.toLocaleString('en-IN')}` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-8">
                          <div className="text-right">
                            <div className="text-[10px] text-slate-400 font-bold uppercase mb-0.5">Price x Qty</div>
                            <div className="text-sm font-bold text-slate-600 font-mono">₹{item.unitPrice} × {item.quantity}</div>
                          </div>
                          <div className="text-right w-24">
                            <div className="text-[10px] text-slate-400 font-bold uppercase mb-0.5">Total</div>
                            <div className="text-sm font-bold text-emerald-600 font-mono">₹{item.unitPrice * item.quantity}</div>
                          </div>
                          <button
                            onClick={() => handleRemoveFromCart(index)}
                            className="p-2 text-rose-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                          >
                            ×
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Automatic Discount & Tax Breakdown Bar */}
                  {(() => {
                    const totalSelling = cart.reduce((s, it) => s + it.unitPrice * it.quantity, 0);
                    const totalMrp = cart.reduce((s, it) => s + ((it.product.mrp || it.unitPrice) * it.quantity), 0);
                    const taxable = totalSelling / 1.18;
                    const gst = totalSelling - taxable;
                    const discount = totalMrp - taxable;
                    const discountPct = totalMrp > 0 ? (discount / totalMrp) * 100 : 0;
                    return (
                      <div className="bg-slate-50/90 border-t border-slate-200 p-3 px-4 text-xs flex flex-wrap items-center justify-between gap-2 text-slate-600">
                        <div className="flex items-center gap-3 flex-wrap">
                          <span>Subtotal (MRP): <strong className="text-slate-800 font-mono">₹{totalMrp.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></span>
                          <span className="text-slate-300">|</span>
                          <span>Discount ({discountPct.toFixed(2)}%): <strong className="text-emerald-700 font-mono">-₹{discount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></span>
                          <span className="text-slate-300">|</span>
                          <span>Taxable: <strong className="text-slate-800 font-mono">₹{taxable.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></span>
                          <span className="text-slate-300">|</span>
                          <span>GST (18%): <strong className="text-slate-800 font-mono">₹{gst.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></span>
                        </div>
                        <div>
                          <span className="font-bold text-slate-700">Grand Total: </span>
                          <strong className="text-sm font-black text-emerald-600 font-mono">₹{totalSelling.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* Payment Section (Invoices Only) */}
              {documentType !== "Quotation" && (
                <div className="space-y-5">
                  <div className="flex items-center justify-between border-b pb-2">
                    <h4 className="font-bold text-sm tracking-tight text-slate-900 flex items-center gap-1.5">
                      <CreditCard size={16} className="text-emerald-600" /> Payment Details
                    </h4>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Bill Total:</span>
                      <span className="text-base font-black text-slate-900 font-mono">
                        ₹{cart.reduce((sum, item) => sum + (item.unitPrice * item.quantity), 0).toLocaleString()}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
                    {/* Payment Type */}
                    <div>
                      <label className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider mb-2">Payment Type</label>
                      <div className="flex gap-2">
                        <button 
                          type="button"
                          onClick={() => setPaymentType("Full")}
                          className={`flex-1 h-12 text-xs font-bold rounded-xl border transition-all ${paymentType === "Full" ? 'bg-emerald-50 border-emerald-200 text-emerald-700 shadow-2xs' : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100'}`}
                        >
                          Full Payment
                        </button>
                        <button 
                          type="button"
                          onClick={() => setPaymentType("Partial")}
                          className={`flex-1 h-12 text-xs font-bold rounded-xl border transition-all ${paymentType === "Partial" ? 'bg-amber-50 border-amber-200 text-amber-700 shadow-2xs' : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100'}`}
                        >
                          Partial Payment
                        </button>
                        <button 
                          type="button"
                          onClick={() => setPaymentType("Rental")}
                          className={`flex-1 h-12 text-xs font-bold rounded-xl border transition-all ${paymentType === "Rental" ? 'bg-purple-50 border-purple-200 text-purple-700 shadow-2xs' : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100'}`}
                        >
                          Rental
                        </button>
                      </div>
                    </div>

                    {/* Payment Method */}
                    <div>
                      <label className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider mb-2">Payment Method</label>
                      <div className="flex gap-2">
                        {(["Cash", "UPI", "Card"] as const).map(mode => (
                          <button 
                            key={mode}
                            type="button"
                            onClick={() => setPaymentMode(mode)}
                            className={`flex-1 flex items-center justify-center gap-2 h-12 px-2 rounded-xl border cursor-pointer transition-all ${paymentMode === mode ? 'border-blue-500 bg-blue-50/50 shadow-sm' : 'border-slate-200 hover:bg-slate-50'}`}
                          >
                            <div className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${paymentMode === mode ? 'border-blue-500 bg-blue-500' : 'border-slate-300'}`}>
                              {paymentMode === mode && <div className="w-1.5 h-1.5 bg-white rounded-full"></div>}
                            </div>
                            <span className={`text-xs font-bold ${paymentMode === mode ? 'text-blue-700' : 'text-slate-600'}`}>{mode}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Paid Amount (Conditional for Partial) */}
                    {paymentType === "Partial" && (
                      <div className="col-span-1">
                        <label className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider mb-2">Paid Amount</label>
                        <div className="relative">
                          <span className="absolute left-4 top-0 bottom-0 flex items-center text-slate-500 font-bold font-mono">₹</span>
                          <input
                            type="number"
                            value={partialAmount}
                            onChange={(e) => setPartialAmount(e.target.value)}
                            className="w-full bg-amber-50/30 border border-amber-200 rounded-xl h-12 pl-8 pr-4 text-sm font-bold text-amber-800 font-mono focus:outline-none focus:border-amber-500 shadow-sm"
                            placeholder="0"
                          />
                        </div>
                      </div>
                    )}

                    {/* Rental Details (Conditional for Rental) */}
                    {paymentType === "Rental" && (
                      <>
                        <div className="col-span-1">
                          <label className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider mb-2">Deposit Amount</label>
                          <div className="relative">
                            <span className="absolute left-4 top-0 bottom-0 flex items-center text-slate-500 font-bold font-mono">₹</span>
                            <input
                              type="number"
                              value={rentalDeposit}
                              onChange={(e) => setRentalDeposit(e.target.value)}
                              className="w-full bg-purple-50/30 border border-purple-200 rounded-xl h-12 pl-8 pr-4 text-sm font-bold text-purple-800 font-mono focus:outline-none focus:border-purple-500 shadow-sm"
                              placeholder="0"
                            />
                          </div>
                        </div>
                        <div className="col-span-1">
                          <label className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider mb-2">Duration (Months)</label>
                          <div className="relative">
                            <input
                              type="number"
                              value={rentalMonths}
                              onChange={(e) => setRentalMonths(e.target.value)}
                              className="w-full bg-purple-50/30 border border-purple-200 rounded-xl h-12 px-4 text-sm font-bold text-purple-800 focus:outline-none focus:border-purple-500 shadow-sm"
                              min="1"
                            />
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* Submit */}
              <div className="pt-6 border-t border-slate-100">
                <button 
                  onClick={handleSubmitCheckout}
                  disabled={cart.length === 0}
                  className="w-full py-4 bg-slate-900 hover:bg-black text-white rounded-2xl text-sm font-black tracking-wide transition-all shadow-md disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {initialInvoice ? "SAVE CHANGES TO BILL" : `GENERATE ${documentType.toUpperCase()}`}
                </button>
              </div>

            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      {showAddProduct && (
        <ProductFormModal 
          products={products}
          onClose={() => setShowAddProduct(false)} 
          onSave={(p) => {
            onAddProduct(p);
            handleProductSelect(p);
            setShowAddProduct(false);
          }} 
        />
      )}
    </div>
  );
}
