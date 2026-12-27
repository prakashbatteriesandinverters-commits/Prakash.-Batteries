import React from "react";
import { X, Sparkles, Upload, Trash2, Check, Package } from "lucide-react";
import { Product, ProductType, BatchDetail } from "../types";
import CurrencyInput from "./CurrencyInput";
import { generateAutoSku } from "../utils/skuHelper";


interface ProductFormModalProps {
  products: Product[];
  editingProduct?: Product | null;
  onClose: () => void;
  onSave: (product: Product) => void;
}

export default function ProductFormModal({
  products,
  editingProduct,
  onClose,
  onSave
}: ProductFormModalProps) {
  // Create Master SKU Modal State
  const [showAddProductModal, setShowAddProductModal] = React.useState(false);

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

  // Automatic Standardized SKU Generation: [3 letters CAT][3 letters BRAND][01, 02...]
  React.useEffect(() => {
    if (!editingProduct) {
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
    if (!name.trim()) {
      alert("Validation Error: Product Name is required and cannot be empty.");
      return;
    }
    if (mrp <= 0) {
      alert("Validation Error: MRP must be greater than 0.");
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
      onSave(savedProduct);
    } else {
      onSave(savedProduct);
    }

    // Reset Form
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
    onClose();
  };



  React.useEffect(() => {
    if (editingProduct) {
      setName(editingProduct.name);
      setSku(editingProduct.sku);
      setPseudoName(editingProduct.pseudoName || "");
      setType(editingProduct.type);
      setCategory(editingProduct.category);
      setBrand(editingProduct.brand || "");
      setUnit(editingProduct.unit || "Piece");
      setHsnSac(editingProduct.hsnSac || "");
      setMrp(editingProduct.mrp);
      setSellingPrice(editingProduct.sellingPrice);
      setPurchasePrice(editingProduct.purchasePrice);
      setTaxRate(editingProduct.taxRate);
      setReorderPoint(editingProduct.reorderPoint);
      setMinOrderQty(editingProduct.minOrderQty);
      setDescription(editingProduct.description || "");
      setInitialStock(editingProduct.stockLevel);
      setImageUrl(editingProduct.imageUrl || "");
      setWholesalePrice(editingProduct.priceLists?.wholesale || 0);
      setPreferredPrice(editingProduct.priceLists?.preferred || 0);

      const cFields = editingProduct.customFields || {};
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

      if (editingProduct.category.toLowerCase().includes("inverter")) {
        setProrataWarranty("");
      }

      setBatchEnabled(editingProduct.batchEnabled || false);
      setTempBatches(editingProduct.batches || []);
    } else {
      setName("");
      setSku("");
      setPseudoName("");
      setType("product");
      setCategory("Batteries");
      setUnit("Piece");
      setHsnSac("85072000");
    }
  }, [editingProduct]);

  return (
    <>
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
              onClick={() => onClose()}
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
                          className={`w-full text-center text-xs border rounded-xl px-2.5 py-2.5 outline-none font-medium transition-all ${category.toLowerCase().includes("inverter")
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
                    className={`w-full text-center text-xs font-bold rounded-xl px-3 py-2.5 border transition-all duration-150 cursor-pointer h-[38px] flex items-center justify-center ${taxRate > 0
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
                  className={`border-2 border-dashed rounded-3xl p-6 text-center transition-all duration-200 cursor-pointer relative group flex flex-col items-center justify-center min-h-[160px] shadow-sm ${imageUrl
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
                onClick={() => onClose()}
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
    </>
  );
}
