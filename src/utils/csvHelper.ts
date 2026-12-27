import { Customer, Invoice, Product } from "../types";
import { generateAutoSku } from "./skuHelper";
import { formatGstr1PlaceOfSupply } from "./gstStates";

/**
 * Robust CSV parser that correctly handles escaped quotes and commas within quotes
 */
export function parseCSV(text: string): string[][] {
  const p: string[][] = [];
  let row: string[] = [''];
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    const next = text[i + 1];

    if (c === '"') {
      if (inQuotes && next === '"') {
        row[row.length - 1] += '"';
        i++; // skip escaped quote
      } else {
        inQuotes = !inQuotes;
      }
    } else if (c === ',' && !inQuotes) {
      row.push('');
    } else if ((c === '\r' || c === '\n') && !inQuotes) {
      if (c === '\r' && next === '\n') {
        i++;
      }
      p.push(row);
      row = [''];
    } else {
      row[row.length - 1] += c;
    }
  }

  if (row.length > 1 || row[0] !== '') {
    p.push(row);
  }

  return p.filter(r => r.some(cell => cell.trim().length > 0));
}

/**
 * Parse Customers from CSV text
 */
export function parseCustomersCSV(csvText: string): { customers: Partial<Customer>[]; errors: string[] } {
  const rows = parseCSV(csvText);
  if (rows.length < 2) {
    return { customers: [], errors: ["CSV file must contain a header row and at least one customer row."] };
  }

  const header = rows[0].map(h => h.trim().toLowerCase().replace(/[^a-z0-9]/g, ''));
  const getCol = (possibleNames: string[]) => {
    return header.findIndex(h => possibleNames.some(p => h === p || h.includes(p)));
  };

  const nameCol = getCol(["name", "fullname", "customername", "client"]);
  const phoneCol = getCol(["phone", "mobile", "whatsapp", "contact", "cell"]);
  const emailCol = getCol(["email", "mail"]);
  const addrCol = getCol(["address", "homeaddress", "street", "location"]);
  const vehicleCol = getCol(["vehicle", "vehiclenumber", "car", "carnumber", "vehicleno", "bike"]);
  const cityCol = getCol(["city", "town", "district"]);
  const pinCol = getCol(["pincode", "pin", "zip", "postalcode"]);
  const landmarkCol = getCol(["landmark", "near"]);
  const gstinCol = getCol(["gstin", "gst", "gstnumber"]);
  const salutationCol = getCol(["salutation", "title"]);
  const typeCol = getCol(["customertype", "type"]);
  const ratingCol = getCol(["class", "rating", "profilerating"]);

  if (nameCol === -1 && phoneCol === -1) {
    return {
      customers: [],
      errors: ["Could not find a 'Name' or 'Phone' column in the CSV. Please ensure your header includes 'Name' and 'Phone'."]
    };
  }

  const results: Partial<Customer>[] = [];
  const errors: string[] = [];

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const rawName = nameCol !== -1 ? (row[nameCol] || '').trim() : '';
    const rawPhone = phoneCol !== -1 ? (row[phoneCol] || '').replace(/\D/g, '').slice(-10) : '';

    if (!rawName && !rawPhone) {
      continue; // skip empty line
    }

    const email = emailCol !== -1 ? (row[emailCol] || '').trim() : '';
    const address = addrCol !== -1 ? (row[addrCol] || '').trim() : '';
    const vehicleNumber = vehicleCol !== -1 ? (row[vehicleCol] || '').trim().toUpperCase() : '';
    const city = cityCol !== -1 ? (row[cityCol] || '').trim() : '';
    const pincode = pinCol !== -1 ? (row[pinCol] || '').replace(/\D/g, '').slice(0, 6) : '';
    const landmark = landmarkCol !== -1 ? (row[landmarkCol] || '').trim() : '';
    const gstin = gstinCol !== -1 ? (row[gstinCol] || '').trim().toUpperCase() : '';
    const salutation = salutationCol !== -1 ? (row[salutationCol] || 'Mr.').trim() : 'Mr.';
    const customerType = typeCol !== -1 ? (row[typeCol] || 'Individual').trim() : (gstin ? 'Company' : 'Individual');
    const profileRating = ratingCol !== -1 ? (row[ratingCol] || 'Standard Duty').trim() : 'Standard Duty';

    results.push({
      id: `cust-csv-${Date.now()}-${i}`,
      name: rawName || 'Customer',
      phone: rawPhone || '9999999999',
      email,
      address,
      vehicleNumber,
      city,
      pincode,
      landmark,
      gstin,
      salutation,
      customerType,
      gstTreatment: gstin ? 'Registered Business' : 'Consumer',
      profileRating,
      outstandingBalance: 0,
      creditLimit: 0,
      loyaltyPoints: 0,
      group: 'retail',
      totalPurchased: 0,
      pendingDue: 0,
      lastPurchaseDate: new Date().toISOString().split('T')[0]
    });
  }

  return { customers: results, errors };
}

/**
 * Generate a sample CSV template for Customers
 */
export function generateCustomerSampleCSV(): string {
  const headers = [
    "Full Name",
    "Mobile Number",
    "Vehicle Number",
    "Address",
    "City",
    "Pincode",
    "Landmark",
    "Email",
    "GSTIN",
    "Customer Type",
    "Salutation",
    "Customer Class"
  ];

  const rows = [
    [
      "Anand Kumar",
      "9876543210",
      "MH 12 AB 1234",
      "Flat 402, Royal Palms, Kharadi",
      "Pune",
      "411014",
      "Near Rakshak Nagar Police Station",
      "anand@example.com",
      "",
      "Individual",
      "Mr.",
      "Standard Duty"
    ],
    [
      "Pooja Sharma",
      "9988776655",
      "MH 14 CD 5678",
      "Shop 12, Main Market, Viman Nagar",
      "Pune",
      "411014",
      "Opp. Phoenix Mall",
      "pooja@example.com",
      "27AAPPU1234F1Z5",
      "Company",
      "Mrs.",
      "High Capacity"
    ]
  ];

  return [
    headers.join(","),
    ...rows.map(r => r.map(c => `"${c.replace(/"/g, '""')}"`).join(","))
  ].join("\n");
}

/**
 * Helper to trigger browser download of a CSV file with UTF-8 BOM for Microsoft Excel compatibility
 */
export function downloadCSV(content: string, filename: string) {
  // Prepend UTF-8 Byte Order Mark (\uFEFF) so Excel on Windows properly displays characters like ₹ (Rupee symbol)
  const blob = new Blob(["\uFEFF" + content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Export existing customers to CSV
 */
export function exportCustomersToCSV(customers: Customer[], filename = `customers_${new Date().toISOString().slice(0, 10)}.csv`) {
  const headers = [
    "Full Name",
    "Mobile Number",
    "Vehicle Number",
    "Address",
    "City",
    "Pincode",
    "Landmark",
    "Email",
    "GSTIN",
    "Customer Type",
    "Salutation",
    "Customer Class",
    "Total Purchases",
    "Pending Due"
  ];

  const rows = customers.map(c => [
    c.name,
    c.phone,
    c.vehicleNumber || '',
    c.address || '',
    c.city || '',
    c.pincode || '',
    c.landmark || '',
    c.email || '',
    c.gstin || '',
    c.customerType || 'Individual',
    c.salutation || 'Mr.',
    c.profileRating || 'Standard Duty',
    c.totalPurchased || 0,
    c.pendingDue || 0
  ]);

  const csvContent = [
    headers.join(","),
    ...rows.map(r => r.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(","))
  ].join("\n");

  downloadCSV(csvContent, filename);
}

/**
 * Export existing products to CSV in the required 12-column structure
 */
export function exportProductsToCSV(products: Product[], filename = `products_${new Date().toISOString().slice(0, 10)}.csv`) {
  const headers = [
    "Product Category",
    "Product Brand",
    "Product Name",
    "Pseudo Name",
    "Product SKU Code",
    "Free Warranty (in Months)",
    "Pro-Rata Warranty (in Months)",
    "Taxable Status",
    "Dealer Price (₹)",
    "MRP (₹)",
    "Warehouse Stock",
    "Product Photo"
  ];

  const rows = products.map(p => {
    // 1. Category with HSN / SAC in brackets matching the app: e.g. "Batteries (HSN: 85072000)"
    const cat = p.category || 'Batteries';
    const catLower = cat.toLowerCase();
    let defaultHsn = '85072000';
    let isSac = false;
    if (catLower.includes('inverter') || catLower.includes('ups')) {
      defaultHsn = '85044010';
    } else if (catLower.includes('service') || catLower.includes('repair') || catLower.includes('water')) {
      defaultHsn = '998719';
      isSac = true;
    } else if (catLower.includes('solar')) {
      defaultHsn = '85072000';
    } else if (catLower.includes('cable') || catLower.includes('wire')) {
      defaultHsn = '8544';
    }
    let code = p.hsnSac || defaultHsn;
    if (code === '8507') code = '85072000';
    if (code === '8504') code = '85044010';
    if (code === '9987') code = '998719';

    const codeType = isSac || code.startsWith('99') ? 'SAC' : 'HSN';
    let cleanCatName = cat.replace(/\s*\((?:HSN|SAC|SCN)?[:\s]*[0-9A-Z]+\)$/i, '').trim();
    if (cleanCatName.toLowerCase().includes('solar')) {
      cleanCatName = 'Batteries';
    }
    const categoryFormatted = `${cleanCatName} (${codeType}: ${code})`;

    const isService = p.type === 'service' || catLower.includes('service') || catLower.includes('repair') || catLower.includes('water');
    const isInverter = catLower.includes('inverter') || catLower.includes('ups');

    // 2. Brand (Services output "-")
    const brand = isService ? '-' : (p.brand || 'Generic');

    // 3. Product Name
    const name = p.name || '';

    // 4. Pseudo Name
    const pseudoName = p.pseudoName || '-';

    // 5. SKU Code
    const sku = p.sku || '';

    // 6 & 7. Warranty Free & Pro-Rata (Inverters and services output "-" for pro-rata)
    let freeWarr: string | number = 0;
    let proRataWarr: string | number = 0;
    if (p.warranty) {
      const plusM = p.warranty.match(/(\d+)\s*\+\s*(\d+)/);
      if (plusM && !isInverter && !isService) {
        freeWarr = parseInt(plusM[1], 10) || 0;
        proRataWarr = parseInt(plusM[2], 10) || 0;
      } else {
        const singleM = p.warranty.match(/(\d+)/);
        if (singleM) {
          freeWarr = parseInt(singleM[1], 10) || 0;
          proRataWarr = (isInverter || isService) ? '-' : 0;
        }
      }
    }
    if (isInverter || isService) {
      proRataWarr = '-';
    }

    // 8. Taxable Status: Services / 0 tax rate output as "Exempted (0% GST)"
    const taxRate = typeof p.taxRate === 'number' ? p.taxRate : 18;
    const taxableStatus = (isService || taxRate === 0) ? 'Exempted (0% GST)' : `Taxable (${taxRate}% GST)`;

    // 9. Dealer Price
    const dealerPrice = p.purchasePrice || 0;

    // 10. MRP
    const mrp = p.mrp || 0;

    // 11. Warehouse Stock: Services output as "-"
    const warehouseStock = isService ? '-' : (p.stockLevel || 0);

    // 12. Photo
    const photo = p.imageUrl || '';

    return [
      categoryFormatted,
      brand,
      name,
      pseudoName,
      sku,
      freeWarr,
      proRataWarr,
      taxableStatus,
      dealerPrice,
      mrp,
      warehouseStock,
      photo
    ];
  });

  const csvContent = [
    headers.join(","),
    ...rows.map(r => r.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(","))
  ].join("\n");

  downloadCSV(csvContent, filename);
}

/**
 * Parse Products from CSV text in the 12-column structure
 */
export function parseProductsCSV(csvText: string): { products: Partial<Product>[]; errors: string[] } {
  const rows = parseCSV(csvText);
  if (rows.length < 2) {
    return { products: [], errors: ["CSV file must contain a header row and at least one product row."] };
  }

  const header = rows[0].map(h => h.trim().toLowerCase().replace(/[^a-z0-9]/g, ''));
  const getCol = (possibleNames: string[]) => {
    return header.findIndex(h => possibleNames.some(p => h === p || h.includes(p)));
  };

  const catCol = getCol(["productcategory", "category", "itemcategory"]);
  const brandCol = getCol(["productbrand", "brandmanufacturer", "brand", "manufacturer", "make", "company"]);
  const nameCol = getCol(["productname", "name", "title", "itemname", "item"]);
  const pseudoNameCol = getCol(["pseudoname", "pseudo", "alias", "nickname", "shortname", "localname"]);
  const skuCol = getCol(["productskucode", "sku", "productsku", "skucode", "code", "model", "barcode"]);
  const freeWarrCol = getCol(["freewarrantyinmonths", "freewarranty", "freewarrantymonths", "free", "freemonths"]);
  const proRataWarrCol = getCol(["proratawarrantyinmonths", "proratawarranty", "proratawarrantymonths", "prorata", "proratamonths", "prodata"]);
  const legacyWarrCol = getCol(["warranty", "guarantee"]);
  const taxCol = getCol(["taxablestatus", "taxable", "tax", "taxrate", "gst", "gstrate"]);
  const dealerCol = getCol(["dealerprice", "dealer", "purchaseprice", "cost", "buyprice"]);
  const mrpCol = getCol(["mrp", "maximumretailprice", "retailprice", "listprice"]);
  const stockCol = getCol(["warehousestock", "stock", "stocklevel", "stockqty", "qty", "quantity"]);
  const photoCol = getCol(["productphoto", "productimage", "photo", "image", "imageurl", "picture"]);

  if (nameCol === -1 && skuCol === -1) {
    return {
      products: [],
      errors: ["Could not find 'Product Name' or 'SKU' column in the CSV. Please use the standard template."]
    };
  }

  const results: Partial<Product>[] = [];

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const name = nameCol !== -1 ? (row[nameCol] || '').trim() : '';

    // 1. Parse Category & HSN/SAC
    let category = "Batteries";
    let hsnSac = "85072000";
    if (catCol !== -1 && row[catCol]) {
      const rawCat = row[catCol].trim();
      const m = rawCat.match(/^(.*?)\s*\((?:HSN|SAC|SCN)?[:\s]*([0-9A-Z]+)\)$/i);
      if (m) {
        category = m[1].trim();
        hsnSac = m[2].trim();
      } else {
        category = rawCat;
        const cLower = category.toLowerCase();
        if (cLower.includes('inverter') || cLower.includes('ups')) hsnSac = '85044010';
        else if (cLower.includes('service') || cLower.includes('repair')) hsnSac = '998719';
      }
      if (hsnSac === '8507') hsnSac = '85072000';
      if (hsnSac === '8504') hsnSac = '85044010';
      if (hsnSac === '9987') hsnSac = '998719';
      if (category.toLowerCase().includes('solar')) {
        category = 'Batteries';
      }
    }

    // 2. Photo
    const imageUrl = photoCol !== -1 ? (row[photoCol] || '').trim() : '';

    // 3. Brand (Services or '-' treated as empty brand / Generic)
    let brand = brandCol !== -1 ? (row[brandCol] || '').trim() : '';
    if (brand === '-' || brand === '—' || !brand) {
      brand = category.toLowerCase().includes('service') ? '' : 'Generic';
    }

    const sku = skuCol !== -1 && row[skuCol] ? row[skuCol].trim().toUpperCase() : generateAutoSku(category, brand, results);
    if (!name && !sku) continue;

    // 4. Warranty (combine Free + Pro-rata, inverters only have flat warranty)
    const isInverter = category.toLowerCase().includes('inverter') || category.toLowerCase().includes('ups');
    let warranty = "24 Months";
    const freeMonths = freeWarrCol !== -1 ? parseInt(row[freeWarrCol], 10) || 0 : 0;
    const proRataMonths = (!isInverter && proRataWarrCol !== -1) ? parseInt(row[proRataWarrCol], 10) || 0 : 0;
    if (freeMonths > 0 && proRataMonths > 0) {
      warranty = `${freeMonths}+${proRataMonths} Months`;
    } else if (freeMonths > 0) {
      warranty = `${freeMonths} Months`;
    } else if (legacyWarrCol !== -1 && row[legacyWarrCol]) {
      warranty = row[legacyWarrCol].trim();
    }

    // 5. Taxable Status
    let taxRate = 18;
    if (taxCol !== -1 && row[taxCol]) {
      const rawTax = row[taxCol].trim().toLowerCase();
      if (rawTax.includes("exempt") || rawTax.includes("0%")) {
        taxRate = 0;
      } else {
        const tMatch = rawTax.match(/(\d+)/);
        if (tMatch) taxRate = parseInt(tMatch[1], 10);
      }
    }

    // 6. Prices & Stock (services output stock as "-")
    const purchasePrice = dealerCol !== -1 ? (parseFloat(row[dealerCol]) || 0) : 0;
    const mrp = mrpCol !== -1 ? (parseFloat(row[mrpCol]) || 0) : 0;
    const sellingPrice = mrp || purchasePrice;
    let stockLevel = 0;
    if (stockCol !== -1 && row[stockCol]) {
      const rawStock = row[stockCol].trim();
      if (rawStock !== '-' && rawStock !== '—' && rawStock !== '∞' && rawStock.toLowerCase() !== 'n/a') {
        stockLevel = parseInt(rawStock, 10) || 0;
      }
    }
    let pseudoName = pseudoNameCol !== -1 ? (row[pseudoNameCol] || '').trim() : '';
    if (pseudoName === '-' || pseudoName === '—' || pseudoName.toUpperCase() === 'N/A') {
      pseudoName = '';
    }

    results.push({
      id: `prod-csv-${Date.now()}-${i}`,
      name: name || sku,
      sku,
      brand,
      category,
      hsnSac,
      type: category.toLowerCase().includes('service') ? 'service' : 'product',
      unit: 'Piece',
      imageUrl,
      mrp: mrp || purchasePrice,
      sellingPrice,
      purchasePrice,
      taxRate,
      stockLevel,
      warranty,
      pseudoName,
      barcode: '',
      reorderPoint: 5
    });
  }

  return { products: results, errors: [] };
}

/**
 * Generate sample CSV template for Products (12 columns matching app modal layout)
 */
export function generateProductSampleCSV(): string {
  const headers = [
    "Product Category",
    "Product Brand",
    "Product Name",
    "Pseudo Name",
    "Product SKU Code",
    "Free Warranty (in Months)",
    "Pro-Rata Warranty (in Months)",
    "Taxable Status",
    "Dealer Price (₹)",
    "MRP (₹)",
    "Warehouse Stock",
    "Product Photo"
  ];

  const rows = [
    [
      "Batteries (HSN: 85072000)",
      "Exide",
      "Exide Invamaster 150Ah Tall Tubular Battery",
      "Invamaster 150Ah TT",
      "BATEXI01",
      "36",
      "24",
      "Taxable (18% GST)",
      "11200",
      "16500",
      "25",
      "/pbi-logo.png"
    ],
    [
      "Inverters (HSN: 85044010)",
      "Luminous",
      "Luminous Zelio+ 1100 Sine Wave Inverter",
      "Zelio 1100",
      "INVLUM01",
      "24",
      "-",
      "Taxable (18% GST)",
      "5800",
      "8500",
      "15",
      "/pbi-logo.png"
    ],
    [
      "Batteries (HSN: 85072000)",
      "Amaron",
      "Amaron Current 150Ah Short Tubular Battery",
      "Current 150Ah ST",
      "BATAMA01",
      "36",
      "12",
      "Taxable (18% GST)",
      "10800",
      "15800",
      "18",
      "/pbi-logo.png"
    ],
    [
      "Services (SAC: 998719)",
      "-",
      "Battery Acid Check & Top-Up Maintenance",
      "-",
      "SERPBI01",
      "3",
      "-",
      "Exempted (0% GST)",
      "150",
      "350",
      "-",
      ""
    ]
  ];

  return [
    headers.join(","),
    ...rows.map(r => r.map(c => `"${c.replace(/"/g, '""')}"`).join(","))
  ].join("\n");
}

/**
 * Export GSTR-1 Outward Supplies CSV report (B2B + B2C) with Place/State of Supply
 */
export function exportGSTR1ToCSV(
  invoices: Invoice[],
  filename = `GSTR1_Report_${new Date().toISOString().slice(0, 10)}.csv`,
  month?: number,
  year?: number
) {
  const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const deduped = new Map<string, Invoice>();
  invoices.forEach((inv) => {
    if (inv.type === "Quotation" || (inv.invoiceNo || "").toUpperCase().startsWith("QUO")) return;
    if (typeof month === "number" && typeof year === "number") {
      const ymd = String(inv.date || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
      let invYear: number;
      let invMonth: number;
      if (ymd) {
        invYear = parseInt(ymd[1], 10);
        invMonth = parseInt(ymd[2], 10) - 1;
      } else {
        const dt = new Date(inv.date);
        invYear = dt.getFullYear();
        invMonth = dt.getMonth();
      }
      if (invYear !== year || invMonth !== month) return;
    }
    const key = (inv.invoiceNo || inv.id || "").trim().toUpperCase();
    if (key && !deduped.has(key)) deduped.set(key, inv);
  });
  const taxInvoices = Array.from(deduped.values());

  const headers = [
    "Supply Type",
    "GSTIN/UIN of Recipient",
    "Receiver Name",
    "Invoice Number",
    "Invoice Date",
    "Invoice Value (₹)",
    "Place Of Supply",
    "Reverse Charge",
    "Invoice Type",
    "HSN/SAC Code",
    "Item Description",
    "Quantity",
    "Taxable Value (₹)",
    "Rate (%)",
    "CGST (₹)",
    "SGST (₹)",
    "IGST (₹)",
    "Total Tax (₹)"
  ];

  const rows: (string | number)[][] = [];

  taxInvoices.forEach((inv) => {
    const gstin = (inv.customerGstin || "").trim().toUpperCase();
    const isB2B = Boolean(gstin);
    const supplyType = isB2B ? "B2B" : "B2C";
    const invoiceType = isB2B ? "Regular B2B" : "B2CS";
    const placeOfSupply = formatGstr1PlaceOfSupply(inv.stateOfSupply, gstin);
    const ymd = String(inv.date || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    let formattedDate = "";
    if (ymd) {
      const mIdx = parseInt(ymd[2], 10) - 1;
      formattedDate = `${ymd[3]}-${MONTHS_SHORT[mIdx] || "Jan"}-${ymd[1]}`;
    } else {
      const d = inv.date ? new Date(inv.date) : new Date();
      formattedDate = isNaN(d.getTime())
        ? ""
        : `${String(d.getDate()).padStart(2, "0")}-${MONTHS_SHORT[d.getMonth()]}-${d.getFullYear()}`;
    }

    const invTotal = Number((inv.grandTotal || 0).toFixed(2));
    const invTaxable = Number((invTotal / 1.18).toFixed(2));
    const invGst = Number((invTotal - invTaxable).toFixed(2));
    const isInter = !placeOfSupply.toLowerCase().includes("maharashtra");
    const invIgst = isInter ? invGst : 0;
    const invCgst = isInter ? 0 : Number((invGst / 2).toFixed(2));
    const invSgst = isInter ? 0 : Number((invGst - invCgst).toFixed(2));

    const items = inv.products && inv.products.length > 0 ? inv.products : [];
    if (items.length === 0) {
      rows.push([
        supplyType,
        gstin || "-",
        inv.customerName || "",
        inv.invoiceNo || "",
        formattedDate,
        invTotal.toFixed(2),
        placeOfSupply,
        "N",
        invoiceType,
        "850720",
        "-",
        0,
        invTaxable.toFixed(2),
        18,
        invCgst.toFixed(2),
        invSgst.toFixed(2),
        invIgst.toFixed(2),
        invGst.toFixed(2)
      ]);
      return;
    }

    const weights = items.map((it) => {
      const qty = it.quantity || 1;
      const unitMrp = it.mrp && it.mrp > 0 ? it.mrp : (it.price && it.price > 0 ? it.price : 1);
      return unitMrp * qty;
    });
    const totalWeight = weights.reduce((s, w) => s + w, 0) || items.length;
    let sumTaxable = 0;
    let sumTotal = 0;

    items.forEach((item, idx) => {
      const isLast = idx === items.length - 1;
      const itemTaxable = isLast
        ? Number((invTaxable - sumTaxable).toFixed(2))
        : Number((invTaxable * (weights[idx] / totalWeight)).toFixed(2));
      const itemTotal = isLast
        ? Number((invTotal - sumTotal).toFixed(2))
        : Number((invTotal * (weights[idx] / totalWeight)).toFixed(2));
      sumTaxable += itemTaxable;
      sumTotal += itemTotal;
      const itemGst = Number((itemTotal - itemTaxable).toFixed(2));
      const itemIgst = isInter ? itemGst : 0;
      const itemCgst = isInter ? 0 : Number((itemGst / 2).toFixed(2));
      const itemSgst = isInter ? 0 : Number((itemGst - itemCgst).toFixed(2));
      const rawHsn = String(item.hsnSac || "").replace(/[^0-9A-Za-z]/g, "");
      const hsn6 = rawHsn ? (rawHsn.length >= 6 ? rawHsn.slice(0, 6) : rawHsn.padEnd(6, "0")) : "850720";

      rows.push([
        supplyType,
        gstin || "-",
        inv.customerName || "",
        inv.invoiceNo || "",
        formattedDate,
        invTotal.toFixed(2),
        placeOfSupply,
        "N",
        invoiceType,
        hsn6,
        item.name || "",
        item.quantity || 1,
        itemTaxable.toFixed(2),
        18,
        itemCgst.toFixed(2),
        itemSgst.toFixed(2),
        itemIgst.toFixed(2),
        itemGst.toFixed(2)
      ]);
    });
  });

  const csvContent = [
    headers.join(","),
    ...rows.map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
  ].join("\n");

  downloadCSV(csvContent, filename);
}
