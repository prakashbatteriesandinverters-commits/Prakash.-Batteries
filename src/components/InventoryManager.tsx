/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import {
  Boxes,
  Plus,
  ArrowRightLeft,
  Settings,
  TrendingDown,
  ChevronRight,
  ShieldCheck,
  Percent,
  CheckCircle2,
  Trash,
  Sliders,
  DollarSign,
  Package,
  Download,
  Calendar,
  Tag,
  Edit2,
  Trash2,
  ListFilter,
  ArrowUpDown,
  SlidersHorizontal,
  Search,
  X,
  Camera,
  Scan,
  Upload,
  Check,
  Sparkles,
  Battery,
  Zap,
  Droplet,
  Plug,
  Minus,
  FileSpreadsheet
} from "lucide-react";
import {
  Product,
  Warehouse,
  WarehouseStock,
  StockTransfer,
  StockAdjustment,
  UserRole,
  ProductType,
  BatchDetail
} from "../types";
import CurrencyInput from "./CurrencyInput";
import { 
  parseProductsCSV, 
  generateProductSampleCSV, 
  exportProductsToCSV,
  downloadCSV 
} from "../utils/csvHelper";
import { generateAutoSku } from "../utils/skuHelper";

interface InventoryManagerProps {
  products: Product[];
  warehouses: Warehouse[];
  warehouseStocks: WarehouseStock[];
  transfers: StockTransfer[];
  adjustments: StockAdjustment[];
  onAddProduct: (product: Product) => void;
  onDeleteProduct: (productId: string) => void;
  onEditProduct: (product: Product) => void;
  onAddTransfer: (transfer: StockTransfer) => void;
  onApproveTransfer: (transferId: string, approvedBy: string) => void;
  onAddAdjustment: (adjustment: StockAdjustment) => void;
  onUpdateStocksAfterTransfer: (sourceId: string, targetId: string, productsToMove: { productId: string; qty: number }[]) => void;
  onLogAudit: (action: string, details: string) => void;
}

export default function InventoryManager({
  products,
  warehouses,
  warehouseStocks,
  transfers,
  adjustments,
  onAddProduct,
  onDeleteProduct,
  onEditProduct,
  onAddTransfer,
  onApproveTransfer,
  onAddAdjustment,
  onUpdateStocksAfterTransfer,
  onLogAudit
}: InventoryManagerProps) {
  // ---------------------------------------------------------
  // Product Catalog Specific States & Form Handlers
  // ---------------------------------------------------------
  const [filterType, setFilterType] = React.useState<string>("all");
  const [filterCategory, setFilterCategory] = React.useState<string>("all");
  const [filterBrand, setFilterBrand] = React.useState<string>("all");
  const [sortBy, setSortBy] = React.useState<string>("name");
  const [selectedProductId, setSelectedProductId] = React.useState<string | null>(products[0]?.id || null);
  const [searchSKU, setSearchSKU] = React.useState("");

  // Create Master SKU Modal State
  const [showAddProductModal, setShowAddProductModal] = React.useState(false);
  const [editingProduct, setEditingProduct] = React.useState<Product | null>(null);
  const [name, setName] = React.useState("");
  const [sku, setSku] = React.useState("");
  const [pseudoName, setPseudoName] = React.useState("");
  const [type, setType] = React.useState<ProductType>("product");
  const [category, setCategory] = React.useState("Batteries");
  const [brand, setBrand] = React.useState("");
  const [unit, setUnit] = React.useState("Piece");
  const [hsnSac, setHsnSac] = React.useState("");
  const [mrp, setMrp] = React.useState(0);
  const [sellingPrice, setSellingPrice] = React.useState(0);
  const [purchasePrice, setPurchasePrice] = React.useState(0);
  const [taxRate, setTaxRate] = React.useState(18);
  const [reorderPoint, setReorderPoint] = React.useState(5);
  const [minOrderQty, setMinOrderQty] = React.useState(1);
  const [description, setDescription] = React.useState("");

  // Expiry Batches configuration
  const [batchEnabled, setBatchEnabled] = React.useState(false);
  const [batchNo, setBatchNo] = React.useState("");
  const [expiryDate, setExpiryDate] = React.useState("");
  const [batchStock, setBatchStock] = React.useState(0);
  const [tempBatches, setTempBatches] = React.useState<BatchDetail[]>([]);

  // Price lists
  const [wholesalePrice, setWholesalePrice] = React.useState(0);
  const [preferredPrice, setPreferredPrice] = React.useState(0);

  // Custom Fields
  const [customKey, setCustomKey] = React.useState("");
  const [customValue, setCustomValue] = React.useState("");
  const [customFields, setCustomFields] = React.useState<Record<string, string>>({});

  // Unit conversion settings
  const [boxToPieceRatio, setBoxToPieceRatio] = React.useState<number>(1);

  // Seed dynamic categories from existing products list
  const initialCats = React.useMemo(() => {
    const defaultCats = [
      { name: "Batteries", hsn: "85072000", taxRate: 18, isSac: false },
      { name: "Inverters", hsn: "85044010", taxRate: 18, isSac: false },
      { name: "Services", hsn: "998719", taxRate: 18, isSac: true }
    ];
    return defaultCats;
  }, []);

  // Seed dynamic brands from existing products list
  const initialBrandsList = React.useMemo(() => {
    const defaultBrands = ["Exide", "Luminous", "Amaron", "Microtek", "Tata Green"];
    products.forEach((p) => {
      if (p.brand && !defaultBrands.some((b) => b.toLowerCase() === p.brand?.toLowerCase())) {
        defaultBrands.push(p.brand);
      }
    });
    return defaultBrands;
  }, [products]);

  const [localCategories, setLocalCategories] = React.useState(initialCats);
  const [localBrands, setLocalBrands] = React.useState(initialBrandsList);

  // New Brand Sub-state
  const [showAddBrandInput, setShowAddBrandInput] = React.useState(false);
  const [newBrand, setNewBrand] = React.useState("");

  // New Category Sub-state
  const [showAddCategoryPanel, setShowAddCategoryPanel] = React.useState(false);
  const [newCategoryName, setNewCategoryName] = React.useState("");
  const [newCategoryHsn, setNewCategoryHsn] = React.useState("");
  const [newCategoryIsSac, setNewCategoryIsSac] = React.useState(false);
  const [newCategoryTaxable, setNewCategoryTaxable] = React.useState(true);
  
  // Prevent accidental data corruption if editing a product with a legacy category
  React.useEffect(() => {
    if (category) {
      setLocalCategories(prev => {
        if (!prev.some(c => c.name === category)) {
          return [...prev, { name: category, hsn: hsnSac, taxRate, isSac: type === "service" }];
        }
        return prev;
      });
    }
  }, [category, hsnSac, taxRate, type]);

  // Initial stock & image URL
  const [initialStock, setInitialStock] = React.useState(0);
  const [imageUrl, setImageUrl] = React.useState("");
  const [flatWarranty, setFlatWarranty] = React.useState("");
  const [prorataWarranty, setProrataWarranty] = React.useState("");
  const [productToDelete, setProductToDelete] = React.useState<Product | null>(null);

  // Layer A: Automatic Standardized SKU Generation: [3 letters CAT][3 letters BRAND][01, 02...]
  React.useEffect(() => {
    if (!editingProduct) {
      // Auto-generate if sku is empty or currently follows the auto-generated pattern
      if (!sku || sku.startsWith("BAT") || sku.startsWith("INV") || sku.startsWith("SER") || sku.startsWith("P-")) {
        setSku(generateAutoSku(category, brand, products));
      }
    }
  }, [category, brand, products, editingProduct]);

  // Get distinct categories & brands
  const categoriesList = Array.from(new Set(products.map((i) => i.category)));
  const brandsList = Array.from(new Set(products.map((i) => i.brand || "Generic")));

  const addBatch = () => {
    if (!batchNo.trim() || !expiryDate) {
      alert("Please provide batch ID and expiry date.");
      return;
    }
    const nb: BatchDetail = {
      batchNo: batchNo.trim(),
      expiryDate,
      stock: batchStock
    };
    setTempBatches([...tempBatches, nb]);
    setBatchNo("");
    setExpiryDate("");
    setBatchStock(0);
  };

  const removeBatch = (index: number) => {
    setTempBatches(tempBatches.filter((_, i) => i !== index));
  };

  const addCustomField = () => {
    if (!customKey.trim() || !customValue.trim()) return;
    setCustomFields({ ...customFields, [customKey.trim()]: customValue.trim() });
    setCustomKey("");
    setCustomValue("");
  };

  const handleCreateProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const calculatedSku = sku.trim().toUpperCase() || generateAutoSku(category, brand, products, editingProduct?.id);
    if (!name) {
      alert("Name is a required field.");
      return;
    }

    const isInv = category.toLowerCase().includes("inverter");
    const activeProrata = isInv ? "" : prorataWarranty.trim();
    let combinedWarranty = flatWarranty.trim();
    if (activeProrata && parseInt(activeProrata, 10) > 0) {
      combinedWarranty = `${combinedWarranty} + ${activeProrata}`;
    }
    const updatedCustomFields = { ...customFields };
    if (combinedWarranty) {
      updatedCustomFields.Warranty = combinedWarranty;
    } else {
      delete updatedCustomFields.Warranty;
    }

    const savedProduct: Product = {
      id: editingProduct ? editingProduct.id : `item-${Date.now()}`,
      sku: calculatedSku.toUpperCase(),
      barcode: "",
      name: name.trim(),
      type,
      category,
      brand: type === "service" ? "" : (brand.trim() || "Generic"),
      unit,
      hsnSac: hsnSac.trim() || undefined,
      mrp,
      sellingPrice,
      purchasePrice,
      taxRate,
      pseudoName: pseudoName.trim() || undefined,
      warranty: combinedWarranty ? (combinedWarranty.includes("Month") ? combinedWarranty : `${combinedWarranty} Months`) : undefined,
      stockLevel: editingProduct ? editingProduct.stockLevel : (batchEnabled ? tempBatches.reduce((s, b) => s + b.stock, 0) : initialStock),
      reorderPoint,
      minOrderQty,
      batchEnabled,
      batches: batchEnabled ? tempBatches : undefined,
      priceLists: {
        retail: sellingPrice,
        wholesale: wholesalePrice || Math.round(sellingPrice * 0.9),
        preferred: preferredPrice || Math.round(sellingPrice * 0.95)
      },
      customFields: Object.keys(updatedCustomFields).length > 0 ? updatedCustomFields : undefined,
      description: description.trim() || undefined,
      imageUrl: imageUrl || undefined
    };

    if (editingProduct) {
      onEditProduct(savedProduct);
      onLogAudit("Edit Product", `Updated SKU product catalog profile: ${calculatedSku.toUpperCase()} (${name}).`);
    } else {
      onAddProduct(savedProduct);
      onLogAudit("Add Product", `Created new SKU product catalog profile: ${calculatedSku.toUpperCase()} (${name}).`);
    }

    // Reset Form
    setEditingProduct(null);
    setName("");
    setSku("");
    setPseudoName("");
    setMrp(0);
    setSellingPrice(0);
    setPurchasePrice(0);
    setWholesalePrice(0);
    setPreferredPrice(0);
    setTempBatches([]);
    setBatchEnabled(false);
    setCustomFields({});
    setFlatWarranty("");
    setProrataWarranty("");
    setDescription("");
    setInitialStock(0);
    setImageUrl("");
    setShowAddBrandInput(false);
    setNewBrand("");
    setShowAddCategoryPanel(false);
    setNewCategoryName("");
    setNewCategoryHsn("");
    setNewCategoryIsSac(false);
    setShowAddProductModal(false);
  };

  const getProductIcon = (category: string, name: string) => {
    const cat = category.toLowerCase();
    const n = name.toLowerCase();
    if (cat.includes("battery") || n.includes("battery")) {
      return <Battery className="text-emerald-500 w-5 h-5" />;
    }
    if (cat.includes("inverter") || n.includes("inverter")) {
      return <Zap className="text-blue-500 w-5 h-5" />;
    }
    if (cat.includes("service") || n.includes("service") || cat.includes("water") || n.includes("water")) {
      return <Droplet className="text-sky-500 w-5 h-5" />;
    }
    if (cat.includes("cable") || n.includes("cable") || cat.includes("wiring") || n.includes("wiring") || cat.includes("accessory") || n.includes("accessory")) {
      return <Plug className="text-amber-500 w-5 h-5" />;
    }
    return <Package className="text-indigo-500 w-5 h-5" />;
  };

  const handleModifyStock = (product: Product, delta: number) => {
    const newStock = Math.max(0, product.stockLevel + delta);
    const adjustType = delta > 0 ? "addition" : "reduction";
    const adjustQty = Math.abs(delta);
    
    // Create formal adjustment so it tracks the date properly across the system
    const newAdjust = {
      id: `adj-quick-${Date.now()}`,
      productId: product.id,
      warehouseId: warehouses[0]?.id || "w-1", // Default to main outlet
      type: adjustType as "addition" | "reduction",
      quantity: adjustQty,
      reason: "Quick Adjust",
      adjustedBy: "Owner",
      createdAt: new Date().toISOString()
    };
    
    onAddAdjustment(newAdjust);
    onLogAudit("Quick Stock Adjustment", `Adjusted ${product.name} stock level from ${product.stockLevel} to ${newStock}`);
  };

  const handleStartEdit = (prod: Product) => {
    setEditingProduct(prod);
    setName(prod.name);
    setSku(prod.sku);
    setPseudoName(prod.pseudoName || "");
    setType(prod.type);
    setCategory(prod.category);
    setBrand(prod.brand || "");
    setUnit(prod.unit || "Piece");
    setHsnSac(prod.hsnSac || "");
    setMrp(prod.mrp);
    setSellingPrice(prod.sellingPrice);
    setPurchasePrice(prod.purchasePrice);
    setTaxRate(prod.taxRate);
    setReorderPoint(prod.reorderPoint);
    setMinOrderQty(prod.minOrderQty);
    setDescription(prod.description || "");
    setInitialStock(prod.stockLevel);
    setImageUrl(prod.imageUrl || "");
    setWholesalePrice(prod.priceLists?.wholesale || 0);
    setPreferredPrice(prod.priceLists?.preferred || 0);
    
    const cFields = prod.customFields || {};
    setCustomFields(cFields);
    
    if (cFields.Warranty) {
      const parts = cFields.Warranty.split("+");
      if (parts.length > 1) {
        setFlatWarranty(parts[0].replace(/[^0-9]/g, "").trim());
        setProrataWarranty(parts[1].replace(/[^0-9]/g, "").trim());
      } else {
        setFlatWarranty(cFields.Warranty.replace(/[^0-9]/g, "").trim());
        setProrataWarranty("");
      }
    } else {
      setFlatWarranty("");
      setProrataWarranty("");
    }

    if (prod.category.toLowerCase().includes("inverter")) {
      setProrataWarranty("");
    }
    
    setBatchEnabled(prod.batchEnabled || false);
    setTempBatches(prod.batches || []);
    setShowAddProductModal(true);
  };

  const handleStartCreate = () => {
    setEditingProduct(null);
    setName("");
    setSku("");
    setPseudoName("");
    setType("product");
    setCategory("Batteries");
    setBrand("");
    setUnit("Piece");
    setHsnSac("85072000");
    setMrp(0);
    setSellingPrice(0);
    setPurchasePrice(0);
    setTaxRate(18); // Default GST is 18%
    setReorderPoint(5);
    setMinOrderQty(1);
    setWholesalePrice(0);
    setPreferredPrice(0);
    setTempBatches([]);
    setBatchEnabled(false);
    setCustomFields({});
    setFlatWarranty("");
    setProrataWarranty("");
    setDescription("");
    setInitialStock(0);
    setImageUrl("");
    setShowAddBrandInput(false);
    setNewBrand("");
    setShowAddCategoryPanel(false);
    setNewCategoryName("");
    setNewCategoryHsn("");
    setNewCategoryIsSac(false);
    setShowAddProductModal(true);
  };

  const handleBulkExport = () => {
    exportProductsToCSV(products, `product_catalog_${new Date().toISOString().slice(0, 10)}.csv`);
    onLogAudit("CSV Bulk Export", "Successfully exported inventory catalog products spreadsheet.");
  };

  const productCsvInputRef = React.useRef<HTMLInputElement | null>(null);

  const handleDownloadProductSample = () => {
    const sample = generateProductSampleCSV();
    downloadCSV(sample, "product_catalog_sample.csv");
  };

  const handleImportProductCSV = (e: React.ChangeEvent<HTMLInputElement>) => {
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

        const { products: parsedList, errors } = parseProductsCSV(text);
        if (errors.length > 0 && parsedList.length === 0) {
          alert(`CSV Import Error:\n${errors.join('\n')}`);
          return;
        }

        if (parsedList.length === 0) {
          alert("No valid product records found in this CSV file.");
          return;
        }

        let addedCount = 0;
        let updatedCount = 0;

        parsedList.forEach((parsed, idx) => {
          const existing = products.find(p => 
            (parsed.sku && p.sku && p.sku.toLowerCase() === parsed.sku.toLowerCase()) ||
            (parsed.name && p.name && p.name.toLowerCase() === parsed.name.toLowerCase())
          );

          if (existing) {
            onEditProduct({
              ...existing,
              mrp: parsed.mrp !== undefined ? parsed.mrp : existing.mrp,
              sellingPrice: parsed.sellingPrice !== undefined ? parsed.sellingPrice : existing.sellingPrice,
              purchasePrice: parsed.purchasePrice !== undefined ? parsed.purchasePrice : existing.purchasePrice,
              stockLevel: parsed.stockLevel !== undefined ? parsed.stockLevel : existing.stockLevel,
              taxRate: parsed.taxRate !== undefined ? parsed.taxRate : existing.taxRate,
              warranty: parsed.warranty || existing.warranty,
              brand: parsed.brand || existing.brand,
              category: parsed.category || existing.category,
              hsnSac: parsed.hsnSac || existing.hsnSac,
              imageUrl: parsed.imageUrl || existing.imageUrl,
              pseudoName: parsed.pseudoName || existing.pseudoName
            });
            updatedCount++;
          } else {
            const newProd: Product = {
              id: `prod-csv-${Date.now()}-${idx}`,
              name: parsed.name || 'Unnamed Product',
              sku: parsed.sku || `SKU-${Date.now().toString().slice(-4)}${idx}`,
              barcode: parsed.barcode || '',
              brand: parsed.brand || 'Generic',
              category: parsed.category || 'Batteries',
              type: parsed.type || 'product',
              unit: parsed.unit || 'Piece',
              hsnSac: parsed.hsnSac || '',
              imageUrl: parsed.imageUrl || '',
              pseudoName: parsed.pseudoName || '',
              mrp: parsed.mrp || 0,
              sellingPrice: parsed.sellingPrice || 0,
              purchasePrice: parsed.purchasePrice || 0,
              taxRate: parsed.taxRate || 18,
              stockLevel: parsed.stockLevel || 0,
              reorderPoint: parsed.reorderPoint || 5,
              warranty: parsed.warranty || '24 Months'
            };
            onAddProduct(newProd);
            addedCount++;
          }
        });

        onLogAudit("CSV Bulk Import", `Successfully imported ${addedCount} new and updated ${updatedCount} existing products.`);
        alert(`✅ Products CSV Import Successful!\n\n• New Products Added: ${addedCount}\n• Existing Products Updated: ${updatedCount}\n• Total Processed: ${parsedList.length}`);
      } catch (err: any) {
        console.error("Products CSV import error", err);
        alert(`Failed to import products CSV: ${err.message || 'Unknown error'}`);
      } finally {
        if (e.target) e.target.value = '';
      }
    };
    reader.readAsText(file);
  };

  const filteredProducts = products.filter((product) => {
    const matchesType = filterType === "all" || product.type === filterType;
    const matchesCategory = filterCategory === "all" || product.category === filterCategory;
    const matchesSKU =
      searchSKU.trim() === "" ||
      product.sku.toLowerCase().includes(searchSKU.toLowerCase()) ||
      product.name.toLowerCase().includes(searchSKU.toLowerCase()) ||
      (product.pseudoName || "").toLowerCase().includes(searchSKU.toLowerCase()) ||
      (product.brand || "").toLowerCase().includes(searchSKU.toLowerCase());

    return matchesType && matchesCategory && matchesSKU;
  });

  const sortedProducts = React.useMemo(() => {
    const arr = [...filteredProducts];
    if (sortBy === "name") {
      return arr.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortBy === "brand") {
      return arr.sort((a, b) => (a.brand || "").localeCompare(b.brand || ""));
    } else if (sortBy === "sku") {
      return arr.sort((a, b) => (a.sku || "").localeCompare(b.sku || ""));
    } else if (sortBy === "taxRate") {
      return arr.sort((a, b) => (a.taxRate || 0) - (b.taxRate || 0));
    } else if (sortBy === "mrp") {
      return arr.sort((a, b) => (a.mrp || 0) - (b.mrp || 0));
    } else if (sortBy === "priceLowToHigh") {
      return arr.sort((a, b) => (a.sellingPrice || a.mrp || 0) - (b.sellingPrice || b.mrp || 0));
    } else if (sortBy === "priceHighToLow") {
      return arr.sort((a, b) => (b.sellingPrice || b.mrp || 0) - (a.sellingPrice || a.mrp || 0));
    } else if (sortBy === "stock" || sortBy === "lowestStock") {
      return arr.sort((a, b) => (a.stockLevel || 0) - (b.stockLevel || 0));
    }
    return arr;
  }, [filteredProducts, sortBy]);

  const activeProduct = sortedProducts.find(p => p.id === selectedProductId) || sortedProducts[0] || null;

  // ---------------------------------------------------------
  // Warehouse Stocks & Relocation Specific States & Form Handlers
  // ---------------------------------------------------------
  const [showTransferModal, setShowTransferModal] = React.useState(false);
  const [sourceWH, setSourceWH] = React.useState(warehouses[1]?.id || ""); // central godown
  const [targetWH, setTargetWH] = React.useState(warehouses[0]?.id || ""); // main outlet
  const [transferProductId, setTransferProductId] = React.useState(products[0]?.id || "");
  const [transferQty, setTransferQty] = React.useState<number>(1);
  const [transferRemarks, setTransferRemarks] = React.useState("");

  const [showAdjustModal, setShowAdjustModal] = React.useState(false);
  const [adjustProductId, setAdjustProductId] = React.useState(products[0]?.id || "");
  const [adjustWH, setAdjustWH] = React.useState(warehouses[0]?.id || "");
  const [adjustType, setAdjustType] = React.useState<"addition" | "reduction">("reduction");
  const [adjustQty, setAdjustQty] = React.useState<number>(1);
  const [adjustReason, setAdjustReason] = React.useState("Damage");

  // Financial Asset Valuation Engine
  const totalWacValuation = products.reduce((sum, product) => {
    if (product.type === "service") return sum;
    const productStock = warehouseStocks
      .filter((ws) => ws.productId === product.id)
      .reduce((s, ws) => s + ws.stock, 0);
    return sum + productStock * product.purchasePrice;
  }, 0);

  const totalFifoValuation = products.reduce((sum, product) => {
    if (product.type === "service") return sum;
    const productStock = warehouseStocks
      .filter((ws) => ws.productId === product.id)
      .reduce((s, ws) => s + ws.stock, 0);
    return sum + productStock * (product.purchasePrice * 1.03);
  }, 0);

  const totalStockUnits = products.reduce((acc, p) => acc + (p.category?.toLowerCase() === 'services' ? 0 : (p.stockLevel || 0)), 0);

  const handleCreateTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    if (sourceWH === targetWH) {
      alert("Source and Target Warehouses cannot be identical.");
      return;
    }

    const productMatch = products.find((i) => i.id === transferProductId);
    if (!productMatch) return;

    const sourceStockRecord = warehouseStocks.find(
      (ws) => ws.productId === transferProductId && ws.warehouseId === sourceWH
    );
    const availableStock = sourceStockRecord?.stock || 0;

    if (availableStock < transferQty) {
      alert(`Insufficient stock! Warehouse has only ${availableStock} units of ${productMatch.name}`);
      return;
    }

    const newTransfer: StockTransfer = {
      id: `tr-${Date.now()}`,
      sourceWarehouseId: sourceWH,
      targetWarehouseId: targetWH,
      products: [
        {
          productId: transferProductId,
          sku: productMatch.sku,
          name: productMatch.name,
          quantity: transferQty
        }
      ],
      status: "Pending",
      requestedBy: UserRole.OWNER,
      requestedAt: new Date().toISOString(),
      remarks: transferRemarks
    };

    onAddTransfer(newTransfer);
    onLogAudit("Stock Transfer Requested", `Transfer of ${transferQty} ${productMatch.sku} from ${warehouses.find(w => w.id === sourceWH)?.name} requested.`);
    
    setTransferQty(1);
    setTransferRemarks("");
    setShowTransferModal(false);
  };

  const handleApproveTransfer = (trId: string) => {
    const tr = transfers.find((t) => t.id === trId);
    if (!tr) return;

    onUpdateStocksAfterTransfer(
      tr.sourceWarehouseId,
      tr.targetWarehouseId,
      tr.products.map((i) => ({ productId: i.productId, qty: i.quantity }))
    );

    onApproveTransfer(trId, UserRole.OWNER);
    onLogAudit("Stock Transfer Approved", `Approved and relocated stock transfer ${trId}.`);
    alert("Stock Transfer Approved! Quantities relocated synchronously.");
  };

  const handleCreateAdjustment = (e: React.FormEvent) => {
    e.preventDefault();
    const productMatch = products.find((i) => i.id === adjustProductId);
    if (!productMatch) return;

    const newAdjust: StockAdjustment = {
      id: `adj-${Date.now()}`,
      productId: adjustProductId,
      warehouseId: adjustWH,
      type: adjustType,
      quantity: adjustQty,
      reason: adjustReason,
      adjustedBy: UserRole.OWNER,
      createdAt: new Date().toISOString()
    };

    onAddAdjustment(newAdjust);
    onLogAudit("Manual Stock Adjustment", `Stock level adjusted manually for ${productMatch.sku} in ${warehouses.find(w => w.id === adjustWH)?.name}.`);
    alert("Inventory Adjustment recorded successfully!");
    
    setShowAdjustModal(false);
    setAdjustQty(1);
  };

  const handleDownloadCSV = () => {
    if (!sortedProducts || sortedProducts.length === 0) {
      alert("No products available to download.");
      return;
    }
    exportProductsToCSV(sortedProducts, `products_export_${new Date().toISOString().slice(0, 10)}.csv`);
    onLogAudit("CSV Bulk Export", "Successfully exported inventory catalog products spreadsheet.");
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      
      {/* Dynamic Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        
        {/* Inventory Valuation Panel */}
        <div className="bg-gradient-to-br from-slate-900 to-slate-800 text-white p-5 rounded-2xl shadow-md border border-slate-700/50 flex flex-col justify-between">
          <div>
            <h5 className="text-[10px] uppercase font-mono tracking-wider text-emerald-400">Inventory Valuation Summary</h5>
            <p className="text-xs text-slate-400 mt-0.5 leading-normal">
              Live valuation of asset stock mapped across all Godown storage structures.
            </p>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 font-mono">
            <div>
              <span className="text-[9px] text-slate-400 block uppercase">Weighted Avg (WAC)</span>
              <span className="text-base font-bold text-slate-100">₹{totalWacValuation.toLocaleString()}</span>
            </div>
            <div>
              <span className="text-[9px] text-slate-400 block uppercase">FIFO Valuation</span>
              <span className="text-base font-bold text-slate-100">₹{totalFifoValuation.toLocaleString()}</span>
            </div>
          </div>
        </div>

        {/* Total Stock Units counter */}
        <div className="bg-white border border-slate-200 p-5 rounded-2xl shadow-sm flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">Total Stock Units</span>
            <div className="text-2xl font-bold font-mono tracking-tight text-slate-900">
              {totalStockUnits} <span className="text-lg tracking-normal font-sans text-slate-500 font-medium">items</span>
            </div>
            <span className="text-[10px] text-blue-500 font-medium">Physical inventory on hand</span>
          </div>
          <div className="w-12 h-12 bg-blue-50 border border-blue-100 text-blue-600 rounded-xl flex shrink-0 items-center justify-center">
            <Package size={22} />
          </div>
        </div>

        {/* Suggested Reorder summary */}
        <div className="bg-white border border-slate-200 p-5 rounded-2xl shadow-sm flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">Low Stock Alerting</span>
            <div className="text-2xl font-bold font-mono tracking-tight text-slate-900">
              {products.filter(i => i.stockLevel <= i.reorderPoint && i.type !== "service").length} SKUs
            </div>
            <span className="text-[10px] text-rose-500 font-medium">Requires replenishment</span>
          </div>
          <div className="w-12 h-12 bg-rose-50 border border-rose-100 text-rose-600 rounded-xl flex items-center justify-center">
            <TrendingDown size={22} />
          </div>
        </div>

      </div>

      {/* Main Catalog View */}
      <div className="space-y-6">
        {/* Controls Bar - Responsive Split */}
        <div className="flex flex-col gap-5 mb-6">
          <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-5">
            {/* Left: Filter Tabs */}
            <div className="bg-slate-50 border border-slate-100 p-1.5 rounded-xl inline-flex flex-wrap gap-1 w-full lg:w-auto">
              {["All Categories", ...categoriesList].map((pill) => {
                const isSelected = filterCategory === "all" ? pill === "All Categories" : pill === filterCategory;
                return (
                   <button
                     key={pill}
                     onClick={() => setFilterCategory(pill === "All Categories" ? "all" : pill)}
                     className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                       isSelected
                         ? "bg-white text-blue-600 shadow-sm"
                         : "text-slate-600 hover:text-slate-900 bg-transparent"
                     }`}
                   >
                     {pill}
                   </button>
                );
              })}
            </div>

            {/* Right: Sort */}
            <div className="flex gap-3 items-center justify-end w-full lg:w-auto">
              <div className="relative w-full lg:w-[280px]">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                  <ArrowUpDown size={14} />
                </div>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="w-full text-xs bg-white border border-slate-200 rounded-xl pl-9 pr-3 py-2.5 outline-none focus:border-blue-500 cursor-pointer text-slate-700 font-medium"
                >
                  <option value="name">Sort by Product Name</option>
                  <option value="brand">Sort by Brand</option>
                  <option value="sku">Sort by SKU</option>
                  <option value="mrp">Sort by MRP</option>
                  <option value="priceLowToHigh">Price: Low to High</option>
                  <option value="priceHighToLow">Price: High to Low</option>
                  <option value="stock">Sort by Warehouse Stock</option>
                  <option value="taxRate">Sort by Taxable Status</option>
                </select>
              </div>
            </div>
          </div>

          <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-5">
            {/* Left: Search */}
            <div className="relative w-full lg:w-[320px]">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <Search size={14} />
              </div>
              <input
                type="text"
                placeholder="Search keyword / SKU"
                value={searchSKU}
                onChange={(e) => setSearchSKU(e.target.value)}
                className="w-full text-xs bg-white border border-slate-200 rounded-xl pl-9 pr-3 py-2.5 outline-none focus:border-blue-500 text-slate-800"
              />
            </div>
            
            {/* Right: Actions */}
            <div className="flex gap-2 items-center justify-end flex-wrap">
              <input
                type="file"
                ref={productCsvInputRef}
                accept=".csv"
                className="hidden"
                onChange={handleImportProductCSV}
              />
              <button
                type="button"
                onClick={handleDownloadProductSample}
                title="Download Sample Products CSV Template"
                className="bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 font-semibold text-xs py-2.5 px-3 rounded-xl transition-all flex justify-center items-center space-x-1 shadow-sm cursor-pointer whitespace-nowrap"
              >
                <FileSpreadsheet size={15} className="text-emerald-600" />
                <span>Sample CSV</span>
              </button>
              <button
                type="button"
                onClick={() => productCsvInputRef.current?.click()}
                title="Import products from CSV file"
                className="bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 font-bold text-xs py-2.5 px-3.5 rounded-xl transition-all flex justify-center items-center space-x-1 shadow-sm cursor-pointer whitespace-nowrap"
              >
                <Upload size={15} />
                <span>Import CSV</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadCSV}
                className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs py-2.5 px-3.5 rounded-xl transition-all flex justify-center items-center space-x-1 shadow-md shadow-emerald-600/10 cursor-pointer whitespace-nowrap"
              >
                <Download size={15} />
                <span>Export CSV</span>
              </button>
              <button
                type="button"
                onClick={handleStartCreate}
                className="bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs py-2.5 px-4 rounded-xl transition-all flex justify-center items-center space-x-1 shadow-md shadow-blue-600/10 cursor-pointer whitespace-nowrap"
              >
                <Plus size={15} />
                <span>Add Product</span>
              </button>
            </div>
          </div>
        </div>

        {/* Main Ledger Section - Full Width Elegant Product List Table */}
        <div className="bg-white border border-slate-200/80 rounded-2xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-100/70 text-xs md:text-sm font-extrabold text-slate-700 uppercase tracking-wider">
                  <th className="py-4 px-4 font-black">Product Info</th>
                  <th className="py-4 px-4 font-black">SKU Code</th>
                  <th className="py-4 px-4 font-black">MRP Price</th>
                  <th className="py-4 px-4 text-center font-black">Stock Control</th>
                  <th className="py-4 px-4 text-right font-black">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {sortedProducts.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center py-10 text-slate-400 italic font-mono text-[11px]">
                      No products match the selected filters.
                    </td>
                  </tr>
                ) : (
                  sortedProducts.map((product) => {
                    const isService = product.type === "service" || (product.category || "").toLowerCase().includes("service");
                    
                    return (
                      <tr key={product.id} className="hover:bg-slate-50/20 transition-all">
                        {/* 1. Custom rounded Icon & Name / Category */}
                        <td className="py-3.5 px-4 min-w-[260px]">
                          <div className="flex items-center space-x-3.5">
                            <div className="w-11 h-11 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-center shrink-0 shadow-sm">
                              {getProductIcon(product.category, product.name)}
                            </div>
                            <div>
                              <div className="font-bold text-slate-800 text-sm md:text-base tracking-tight">
                                {product.brand && !isService && product.name.toLowerCase().startsWith(product.brand.toLowerCase())
                                  ? product.name.slice(product.brand.length).trim()
                                  : product.name}
                              </div>
                              <div className="text-[11px] font-medium text-slate-400 mt-0.5">
                                {isService ? product.category : `${product.brand || "Generic"} • ${product.category}`}
                                {product.pseudoName && ` • ${product.pseudoName}`}
                                {!isService && product.customFields?.Warranty && ` • ${product.customFields.Warranty} Months`}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* 2. SKU Code */}
                        <td className="py-3.5 px-4">
                          <span className="font-mono text-[11px] font-bold text-slate-500 tracking-wider uppercase bg-slate-50 border border-slate-100 px-2.5 py-1 rounded-lg">
                            {product.sku}
                          </span>
                        </td>

                        {/* 3. Pricing formatted as requested */}
                        <td className="py-3.5 px-4">
                          <div className="flex flex-col">
                            <span className="font-mono text-sm md:text-base font-extrabold text-slate-900">
                              ₹{product.mrp.toLocaleString()}
                            </span>
                            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">
                              MRP Price
                            </span>
                          </div>
                        </td>

                        {/* 4. Stock Control Widget */}
                        <td className="py-3.5 px-4">
                          <div className="flex items-center justify-center space-x-2.5">
                            {!isService ? (
                              <button
                                onClick={() => handleModifyStock(product, -1)}
                                className="w-7 h-7 bg-slate-50 border border-slate-100 rounded-lg hover:bg-slate-100 active:scale-95 flex items-center justify-center font-bold text-slate-600 transition-all cursor-pointer shadow-sm"
                                title="Decrease Stock"
                              >
                                <Minus size={12} />
                              </button>
                            ) : (
                              <div className="w-7 h-7" /> /* Placeholder to keep alignment */
                            )}
                            
                            <div className="flex flex-col items-center min-w-[45px]">
                              <span className="font-extrabold font-mono text-slate-800 text-sm md:text-base leading-tight">
                                {isService ? "∞" : product.stockLevel}
                              </span>
                              <span className={`text-[9px] font-extrabold uppercase ${
                                isService
                                  ? "text-emerald-600"
                                  : product.stockLevel >= 15
                                  ? "text-emerald-600"
                                  : product.stockLevel >= 8
                                  ? "text-amber-500"
                                  : product.stockLevel >= 3
                                  ? "text-orange-500"
                                  : "text-rose-600"
                              }`}>
                                {isService
                                  ? "Service"
                                  : product.stockLevel >= 15
                                  ? "Good"
                                  : product.stockLevel >= 8
                                  ? "Medium"
                                  : product.stockLevel >= 3
                                  ? "Low"
                                  : "Alert"}
                              </span>
                            </div>

                            {!isService ? (
                              <button
                                onClick={() => handleModifyStock(product, 1)}
                                className="w-7 h-7 bg-slate-50 border border-slate-100 rounded-lg hover:bg-slate-100 active:scale-95 flex items-center justify-center font-bold text-slate-600 transition-all cursor-pointer shadow-sm"
                                title="Increase Stock"
                              >
                                <Plus size={12} />
                              </button>
                            ) : (
                              <div className="w-7 h-7" /> /* Placeholder to keep alignment */
                            )}
                          </div>
                        </td>

                        {/* 5. Actions Column (Edit / Delete) */}
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => handleStartEdit(product)}
                              className="text-slate-400 hover:text-blue-600 p-2 rounded-xl hover:bg-blue-50/50 transition-all cursor-pointer active:scale-95"
                              title="Edit Product"
                            >
                              <Edit2 size={14} />
                            </button>
                            <button
                              onClick={() => setProductToDelete(product)}
                              className="text-slate-400 hover:text-rose-600 p-2 rounded-xl hover:bg-rose-50/50 transition-all cursor-pointer active:scale-95"
                              title="Delete Product"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Secondary Operations: Transfers & Corrections */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 pt-6 border-t border-slate-200">
        {/* INTER-WAREHOUSE STOCK TRANSFERS */}
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-5 space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <div>
              <h3 className="font-bold text-sm tracking-tight text-slate-900 font-sans">Inter-Warehouse Transfers</h3>
              <p className="text-[11px] text-slate-500 mt-0.5 font-sans">
                Relocate stocks from Godowns to Storefront desks. Approval clears balances.
              </p>
            </div>
            <button
              onClick={() => setShowTransferModal(true)}
              className="bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs px-3.5 py-2 rounded-xl flex items-center space-x-1 cursor-pointer font-sans shadow-sm whitespace-nowrap"
            >
              <ArrowRightLeft size={13} />
              <span>Request Transfer</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-100/70 text-xs font-bold text-slate-700 uppercase tracking-wider">
                  <th className="py-3 px-3">Transfer Details</th>
                  <th className="py-3 px-3">Route</th>
                  <th className="py-3 px-3">Items</th>
                  <th className="py-3 px-3 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {transfers.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="text-center py-8 text-slate-400 italic text-[11px]">
                      No transfer requests logged in history.
                    </td>
                  </tr>
                ) : (
                  transfers.map((tr) => (
                    <tr key={tr.id} className="hover:bg-slate-50/20">
                      <td className="py-3 px-3">
                        <span className="font-mono font-bold text-slate-800">{tr.id}</span>
                        <span className="block text-[9px] text-slate-400 font-mono">
                          {new Date(tr.requestedAt).toLocaleDateString()}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-slate-600">
                        <div className="font-medium text-slate-700">
                          From: <span className="font-bold">{warehouses.find((w) => w.id === tr.sourceWarehouseId)?.name || "Godown"}</span>
                        </div>
                        <div className="font-medium text-slate-700 text-[10px]">
                          To: <span className="font-bold">{warehouses.find((w) => w.id === tr.targetWarehouseId)?.name || "Store"}</span>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        {tr.products.map((i, idx) => (
                          <div key={idx} className="text-[11px]">
                            <span className="font-semibold text-slate-800">{i.name}</span>
                            <span className="ml-1 text-blue-600 font-bold">({i.quantity})</span>
                          </div>
                        ))}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <div className="flex flex-col items-center gap-1.5">
                          <span className={`px-2 py-0.5 rounded text-[9px] font-bold border ${
                            tr.status === "Approved"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-100"
                              : "bg-amber-50 text-amber-700 border-amber-100 animate-pulse"
                          }`}>
                            {tr.status}
                          </span>
                          {tr.status === "Pending" ? (
                            <button
                              onClick={() => handleApproveTransfer(tr.id)}
                              className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[9px] px-2 py-1 rounded-md flex items-center space-x-1 cursor-pointer shadow-sm"
                            >
                              <ShieldCheck size={11} />
                              <span>Approve</span>
                            </button>
                          ) : (
                            <span className="text-[9px] font-mono text-slate-400 block max-w-[80px] truncate" title={`Approved by ${tr.approvedBy || "Admin"}`}>
                              {tr.approvedBy || "Admin"}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* AUDIT STOCK CORRECTION HISTORY */}
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-5 space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <div>
              <h3 className="font-bold text-sm tracking-tight text-slate-900 font-sans">Audit Stock Correction</h3>
              <p className="text-[11px] text-slate-500 mt-0.5 font-sans">
                Record corrective physical stocktakes, loss events, and theft logs.
              </p>
            </div>
            <button
              onClick={() => setShowAdjustModal(true)}
              className="bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs px-3.5 py-2 rounded-xl flex items-center space-x-1 cursor-pointer font-sans shadow-sm whitespace-nowrap"
            >
              <Sliders size={13} />
              <span>Record Correction</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-100/70 text-xs font-bold text-slate-700 uppercase tracking-wider">
                  <th className="py-3 px-3">Correction Details</th>
                  <th className="py-3 px-3">Warehouse & Item</th>
                  <th className="py-3 px-3 text-right">Adjustment</th>
                  <th className="py-3 px-3">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {adjustments.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="text-center py-8 text-slate-400 italic text-[11px]">
                      No stock adjustments logged. Perfect physical audits!
                    </td>
                  </tr>
                ) : (
                  adjustments.map((adj) => {
                    const match = products.find((i) => i.id === adj.productId);
                    return (
                      <tr key={adj.id} className="hover:bg-slate-50/20">
                        <td className="py-3 px-3">
                          <span className="font-mono font-bold text-slate-800">{adj.id}</span>
                          <span className="block text-[9px] text-slate-400 font-mono">
                            By: {adj.adjustedBy}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-slate-700">
                            {warehouses.find((w) => w.id === adj.warehouseId)?.name || "Store"}
                          </div>
                          <div className="text-[10px] text-slate-500 truncate max-w-[120px]" title={match?.name}>
                            {match?.name}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono">
                          <span className={`inline-block px-1.5 py-0.5 rounded text-[9px] font-bold font-mono uppercase mr-1.5 ${
                            adj.type === "addition" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
                          }`}>
                            {adj.type === "addition" ? "+" : "-"}{adj.quantity}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <span className="bg-slate-100 px-1.5 py-0.5 rounded text-[10px] font-mono text-slate-600 block max-w-[100px] truncate" title={adj.reason}>
                            {adj.reason}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* CREATE NEW MASTER SKU MODAL */}
      {showAddProductModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50 overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-4xl w-full shadow-2xl relative flex flex-col max-h-[92vh] border border-slate-100 animate-in fade-in zoom-in-95 duration-200">
            
            {/* Header */}
            <div className="flex items-center justify-between p-6 border-b border-slate-100 shrink-0">
              <div className="flex items-center space-x-3">
                <div className="p-2 bg-blue-50 rounded-xl text-blue-600">
                  <Package size={22} className="animate-pulse" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-lg">
                    {editingProduct ? "Edit old product in inventory" : "Add New Product in Inventory"}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {editingProduct ? "Modify existing SKU details, pricing configurations, or warranties with smart GST alignment." : "Register warehouse SKUs for batteries, inverters, and services with smart GST alignment."}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAddProductModal(false)}
                className="p-1.5 bg-slate-50 hover:bg-slate-100 text-slate-400 hover:text-slate-600 rounded-full transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>



            {/* Form */}
            <form onSubmit={handleCreateProduct} className="flex-1 overflow-y-auto p-6 grid grid-cols-1 md:grid-cols-12 gap-6 text-xs">
              
              {/* LEFT COLUMN: FORM INPUTS */}
              <div className="md:col-span-8 space-y-4">
                
                {/* Row 1: Product Category & Brand Manufacturer */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                  
                  {/* Category Selector */}
                  <div className={`space-y-1.5 ${type === "service" || showAddCategoryPanel ? "sm:col-span-2" : ""}`}>
                    <div className="flex justify-between items-center">
                      <label className="font-bold text-slate-600 uppercase tracking-wide text-[10px]">Product Category</label>
                      <button
                        type="button"
                        onClick={() => setShowAddCategoryPanel(!showAddCategoryPanel)}
                        className="text-blue-600 hover:text-blue-700 font-bold text-[10px] hover:underline flex items-center gap-0.5 cursor-pointer"
                      >
                        + Add Custom Category
                      </button>
                    </div>

                    {showAddCategoryPanel ? (
                      <div className="p-4 bg-emerald-50/50 border border-emerald-100 rounded-2xl space-y-3 animate-in fade-in slide-in-from-top-3 duration-150">
                        <div className="flex justify-between items-center">
                          <h4 className="font-bold text-emerald-800 text-[11px] flex items-center gap-1">
                            <Sparkles size={12} /> Register Custom Category
                          </h4>
                          <button
                            type="button"
                            onClick={() => setShowAddCategoryPanel(false)}
                            className="text-slate-400 hover:text-slate-600 font-bold"
                          >
                            ×
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="space-y-0.5">
                            <span className="text-[10px] text-slate-500 font-bold block uppercase tracking-wide">Category Name</span>
                            <input
                              type="text"
                              placeholder="e.g. Solar Cables"
                              value={newCategoryName}
                              onChange={(e) => setNewCategoryName(e.target.value)}
                              className="w-full p-2 text-xs bg-white border border-emerald-200 rounded-lg outline-none focus:border-emerald-500"
                            />
                          </div>
                          <div className="space-y-0.5">
                            <span className="text-[10px] text-slate-500 font-bold block uppercase tracking-wide">HSN / SAC Code</span>
                            <input
                              type="text"
                              placeholder="e.g. 8544"
                              value={newCategoryHsn}
                              onChange={(e) => setNewCategoryHsn(e.target.value)}
                              className="w-full p-2 text-xs bg-white border border-emerald-200 rounded-lg outline-none focus:border-emerald-500 font-mono"
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-4 text-[10px] text-slate-600 font-medium">
                          <label className="flex items-center space-x-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={newCategoryIsSac}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                setNewCategoryIsSac(checked);
                                if (checked) {
                                  setNewCategoryTaxable(false);
                                }
                              }}
                              className="rounded text-emerald-600 focus:ring-emerald-500 border-slate-300"
                            />
                            <span>Is SAC Code (for Services)</span>
                          </label>
                          <label className="flex items-center space-x-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={newCategoryTaxable}
                              onChange={(e) => setNewCategoryTaxable(e.target.checked)}
                              className="rounded text-emerald-600 focus:ring-emerald-500 border-slate-300"
                            />
                            <span>Taxable Category</span>
                          </label>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            if (newCategoryName.trim()) {
                              const cName = newCategoryName.trim();
                              const hsn = newCategoryHsn.trim() || "85072000";
                              const tax = 18; // GST is always 18%
                              const isSac = newCategoryIsSac;

                              // Add to local state list
                              const newCatObj = { name: cName, hsn, taxRate: isSac ? 0 : 18, isSac };
                              setLocalCategories([...localCategories, newCatObj]);
                              
                              // Select it
                              setCategory(cName);
                              setHsnSac(hsn);
                              setTaxRate(isSac ? 0 : 18);
                              setType(isSac ? "service" : "product");
                              
                              // Reset & Hide
                              setNewCategoryName("");
                              setNewCategoryHsn("");
                              setNewCategoryIsSac(false);
                              setShowAddCategoryPanel(false);
                            }
                          }}
                          className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold p-2.5 rounded-xl transition-colors cursor-pointer text-xs"
                        >
                          Save & Apply Category
                        </button>
                      </div>
                    ) : (
                      <select
                        value={category}
                        onChange={(e) => {
                          const val = e.target.value;
                          setCategory(val);
                          const isInv = val.toLowerCase().includes("inverter");
                          if (isInv) {
                            setProrataWarranty("");
                          }
                          // Auto-fill HSN and GST based on category selections
                          const matchedCat = localCategories.find(c => c.name === val);
                          if (matchedCat) {
                            setHsnSac(matchedCat.hsn);
                            setTaxRate(matchedCat.isSac ? 0 : 18);
                            setType(matchedCat.isSac ? "service" : "product");
                          }
                        }}
                        className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-500 cursor-pointer font-medium"
                      >
                        {localCategories.map((cat) => (
                          <option key={cat.name} value={cat.name}>
                            {cat.name} {cat.hsn ? `(${cat.isSac ? 'SAC' : 'HSN'}: ${cat.hsn})` : ""}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {/* Product Brand Selector */}
                  {type !== "service" && (
                  <div className="space-y-1.5">
                    <div className="flex justify-between items-center">
                      <label className="font-bold text-slate-600 uppercase tracking-wide text-[10px]">Product Brand</label>
                      <button
                        type="button"
                        onClick={() => setShowAddBrandInput(!showAddBrandInput)}
                        className="text-blue-600 hover:text-blue-700 font-bold text-[10px] hover:underline flex items-center gap-0.5 cursor-pointer"
                      >
                        + Add Custom Brand
                      </button>
                    </div>
                    
                    {showAddBrandInput ? (
                      <div className="flex gap-1.5 p-2 bg-blue-50 rounded-xl border border-blue-100 animate-in fade-in slide-in-from-top-2 duration-150">
                        <input
                          type="text"
                          placeholder="e.g. SF Sonic"
                          value={newBrand}
                          onChange={(e) => setNewBrand(e.target.value)}
                          className="flex-1 text-xs bg-white border border-blue-200 rounded-lg px-2.5 py-1 outline-none focus:border-blue-500"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (newBrand.trim()) {
                              const bName = newBrand.trim();
                              if (!localBrands.includes(bName)) {
                                setLocalBrands([...localBrands, bName]);
                              }
                              setBrand(bName);
                              setNewBrand("");
                              setShowAddBrandInput(false);
                            }
                          }}
                          className="bg-blue-600 hover:bg-blue-500 text-white font-bold px-3 py-1 rounded-lg text-[10px] transition-colors cursor-pointer"
                        >
                          Save Brand
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowAddBrandInput(false)}
                          className="text-slate-400 hover:text-slate-600 px-1 text-xs"
                        >
                          ×
                        </button>
                      </div>
                    ) : (
                      <select
                        value={brand}
                        onChange={(e) => setBrand(e.target.value)}
                        required
                        className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-500 cursor-pointer font-medium"
                      >
                        <option value="">-- Choose Brand --</option>
                        {localBrands.map((b) => (
                          <option key={b} value={b}>{b}</option>
                        ))}
                      </select>
                    )}
                  </div>
                  )}

                </div>

                {/* Row 2: Product Name & Pseudo Name */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                  {/* Product Name */}
                  <div className="space-y-1 sm:col-span-7">
                    <label className="font-bold text-slate-600 uppercase tracking-wide text-[10px]">Product Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Red Charge 18000"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-500 font-medium"
                    />
                  </div>

                  {/* Pseudo Name */}
                  <div className="space-y-1 sm:col-span-5">
                    <label className="font-bold text-slate-600 uppercase tracking-wide text-[10px]">Pseudo Name</label>
                    <input
                      type="text"
                      placeholder="e.g. RC 18000 / Alias"
                      value={pseudoName}
                      onChange={(e) => setPseudoName(e.target.value)}
                      className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-500 font-medium"
                    />
                  </div>
                </div>

                {/* Product Fields Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  
                  {/* SKU */}
                  <div className="space-y-1 order-1">
                    <div className="flex justify-between items-center">
                      <label className="font-bold text-slate-600 uppercase tracking-wide text-[10px]">Product SKU Code</label>
                      <button
                        type="button"
                        onClick={() => {
                          const auto = generateAutoSku(category, brand, products, editingProduct?.id);
                          setSku(auto);
                        }}
                        className="text-blue-600 hover:text-blue-700 font-bold text-[10px] hover:underline flex items-center gap-1 cursor-pointer"
                        title="Auto-generate SKU: [3 letters Category][3 letters Brand][Sequence 01, 02...]"
                      >
                        <Sparkles size={10} /> Auto
                      </button>
                    </div>
                    <input
                      type="text"
                      placeholder="e.g. BATEXI01"
                      value={sku}
                      onChange={(e) => setSku(e.target.value.toUpperCase())}
                      className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-500 font-medium font-mono uppercase tracking-wider"
                    />
                  </div>

                  {/* Split Warranty */}
                  {type !== "service" && (
                  <div className="space-y-1 order-2">
                    <label className="font-bold text-slate-600 uppercase tracking-wide text-[10px]">Warranty (In Months)</label>
                    <div className="flex items-center gap-1.5">
                      <div className="flex-1 min-w-0">
                        <input
                          type="text"
                          placeholder="Flat"
                          value={flatWarranty}
                          onChange={(e) => {
                            const val = e.target.value.replace(/[^0-9]/g, "");
                            setFlatWarranty(val);
                            let combined = val;
                            if (prorataWarranty) {
                              combined = `${val} + ${prorataWarranty}`;
                            }
                            setCustomFields(prev => ({ ...prev, Warranty: combined }));
                          }}
                          className="w-full text-center text-xs bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2.5 outline-none focus:border-blue-500 font-medium"
                          title="Flat Warranty in Months"
                        />
                      </div>
                      <span className="text-slate-400 font-bold font-sans text-sm px-0.5">+</span>
                      <div className="flex-1 min-w-0">
                        <input
                          type="text"
                          placeholder={category.toLowerCase().includes("inverter") ? "—" : "Pro-Rata"}
                          value={category.toLowerCase().includes("inverter") ? "" : prorataWarranty}
                          disabled={category.toLowerCase().includes("inverter")}
                          onChange={(e) => {
                            if (category.toLowerCase().includes("inverter")) return;
                            const val = e.target.value.replace(/[^0-9]/g, "");
                            setProrataWarranty(val);
                            let combined = flatWarranty || "0";
                            if (val) {
                              combined = `${combined} + ${val}`;
                            }
                            setCustomFields(prev => ({ ...prev, Warranty: combined }));
                          }}
                          className={`w-full text-center text-xs border rounded-xl px-2.5 py-2.5 outline-none font-medium transition-all ${
                            category.toLowerCase().includes("inverter")
                              ? "bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed select-none"
                              : "bg-slate-50 border-slate-200 focus:border-blue-500"
                          }`}
                          title={category.toLowerCase().includes("inverter") ? "Pro-Rata warranty not applicable for Inverters (Flat only)" : "Pro-Rata Warranty in Months"}
                        />
                      </div>
                    </div>
                  </div>
                  )}

                  {/* Restored Taxable Status Box */}
                  <div className="space-y-1 order-3">
                    <label className="font-bold text-slate-600 uppercase tracking-wide text-[10px]">Taxable Status</label>
                    <button
                      type="button"
                      onClick={() => {
                        if (taxRate > 0) {
                          setTaxRate(0);
                        } else {
                          setTaxRate(18); // GST is always 18% as requested earlier
                        }
                      }}
                      className={`w-full text-center text-xs font-bold rounded-xl px-3 py-2.5 border transition-all duration-150 cursor-pointer h-[38px] flex items-center justify-center ${
                        taxRate > 0
                          ? "bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100"
                          : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      {taxRate > 0 ? "18% GST" : "Exempt"}
                    </button>
                  </div>

                  {/* Cost Price */}
                  {type !== "service" && (
                  <div className="space-y-1 order-4">
                    <label className="font-bold text-slate-600 uppercase tracking-wide text-[10px]">Dealer Price (₹) *</label>
                    <CurrencyInput
                      required
                      placeholder="0"
                      value={purchasePrice || 0}
                      onValueChange={(val) => setPurchasePrice(Math.max(0, val))}
                      className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-500 font-medium"
                    />
                  </div>
                  )}

                  {/* MRP */}
                  <div className={`space-y-1 ${type === "service" ? "order-2" : "order-5"}`}>
                    <label className="font-bold text-slate-600 uppercase tracking-wide text-[10px]">MRP (₹) *</label>
                    <CurrencyInput
                      required
                      placeholder="0"
                      value={mrp || 0}
                      onValueChange={(val) => {
                        const finalVal = Math.max(0, val);
                        setMrp(finalVal);
                        setSellingPrice(finalVal);
                      }}
                      className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-500 font-medium"
                    />
                  </div>

                  {/* Warehouse Stock */}
                  {!(type === "service" || localCategories.find(c => c.name === category)?.isSac) && (
                    <div className="space-y-1 order-6">
                      <label className="font-bold text-slate-600 uppercase tracking-wide text-[10px]">Warehouse Stock *</label>
                      <input
                        type="number"
                        required
                        min="0"
                        placeholder="0"
                        value={initialStock || ""}
                        onChange={(e) => setInitialStock(Math.max(0, parseInt(e.target.value) || 0))}
                        className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-500 font-medium"
                      />
                    </div>
                  )}

                </div>

              </div>

              {/* RIGHT COLUMN: PRODUCT MEDIA & PREVIEW */}
              <div className="md:col-span-4 border-t md:border-t-0 md:border-l border-slate-100 md:pl-6 pt-6 md:pt-0 flex flex-col justify-between h-full space-y-4">
                <div className="space-y-3">
                  <label className="font-bold text-slate-700 uppercase tracking-wide text-[10px] block text-center md:text-left">Product Image</label>
                  
                  {/* Dash container */}
                  <div
                    onClick={() => {
                      const fileInput = document.getElementById("add_product_img_input");
                      fileInput?.click();
                    }}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const file = e.dataTransfer.files?.[0];
                      if (file) {
                        const reader = new FileReader();
                        reader.onload = (event) => {
                          if (event.target?.result) {
                            setImageUrl(event.target.result as string);
                          }
                        };
                        reader.readAsDataURL(file);
                      }
                    }}
                    className={`border-2 border-dashed rounded-3xl p-6 text-center transition-all duration-200 cursor-pointer relative group flex flex-col items-center justify-center min-h-[160px] shadow-sm ${
                      imageUrl
                        ? "border-emerald-200 bg-emerald-50/10 hover:border-emerald-400"
                        : "border-slate-200 bg-slate-50/50 hover:border-blue-500 hover:bg-slate-50"
                    }`}
                  >
                    <input
                      id="add_product_img_input"
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          const reader = new FileReader();
                          reader.onload = (event) => {
                            if (event.target?.result) {
                              setImageUrl(event.target.result as string);
                            }
                          };
                          reader.readAsDataURL(file);
                        }
                      }}
                    />

                    {imageUrl ? (
                      <div className="absolute inset-0 w-full h-full rounded-[22px] overflow-hidden flex items-center justify-center bg-white">
                        {imageUrl.startsWith("data:image/svg+xml") ? (
                          <div className="w-full h-full p-4 flex items-center justify-center bg-slate-50/50" dangerouslySetInnerHTML={{ __html: decodeURIComponent(imageUrl.split("utf8,")[1]) }} />
                        ) : (
                          <img
                            src={imageUrl}
                            alt="Preview"
                            className="w-full h-full object-contain transition-transform duration-200 group-hover:scale-105"
                          />
                        )}
                        <div className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-center justify-center rounded-[22px]">
                          <span className="text-white text-[11px] font-bold bg-slate-900/75 px-3 py-1.5 rounded-full flex items-center gap-1 shadow-md">
                            <Upload size={12} /> Change Photo
                          </span>
                        </div>
                        
                        {/* Absolute Top-Right Cute Delete Button / Emoji */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation(); // Avoid triggering parent onClick
                            setImageUrl("");
                          }}
                          className="absolute top-3 right-3 p-2 bg-white hover:bg-rose-50 text-slate-500 hover:text-rose-600 rounded-full shadow-md hover:scale-110 transition-all z-20 cursor-pointer border border-slate-100 flex items-center justify-center"
                          title="Remove Image"
                        >
                          <Trash2 size={14} className="text-slate-400 hover:text-rose-500 transition-colors" />
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2 py-2">
                        <div className="p-2 bg-white rounded-2xl shadow-xs inline-block text-slate-400 group-hover:text-blue-500 transition-colors">
                          <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" className="text-emerald-500 animate-pulse">
                            <rect x="2" y="7" width="16" height="12" rx="2" ry="2"></rect>
                            <line x1="22" y1="11" x2="22" y2="15"></line>
                          </svg>
                        </div>
                        <div>
                          <p className="text-[11px] font-bold text-slate-800">Choose Photo</p>
                          <p className="text-[10px] text-slate-400 mt-1">PNG, JPG or SVG formats</p>
                          <p className="text-[9px] text-slate-500 mt-2 px-4 leading-normal">
                            The product picture is not utilized for customer receipts, only warehouse records, and dynamic product catalogs
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

              </div>

              {/* Submit panel covering the whole bottom instead of totally to the right */}
              <div className="md:col-span-12 pt-5 border-t border-slate-200 flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowAddProductModal(false)}
                  className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-3 px-5 rounded-2xl transition-all cursor-pointer text-center text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 bg-blue-600 hover:bg-blue-500 text-white font-bold py-3 px-5 rounded-2xl shadow-md shadow-blue-200 hover:shadow-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 text-sm"
                >
                  <Check size={15} /> {editingProduct ? "Save Product Changes" : "Add Product in Inventory"}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}
    </div>
  );
}
