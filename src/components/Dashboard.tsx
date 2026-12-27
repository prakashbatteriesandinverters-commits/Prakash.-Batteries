import React, { useState, useMemo, useEffect, useRef } from "react";
import { 
  Users, 
  Box, 
  Receipt, 
  TrendingUp, 
  FileText, 
  ArrowRight, 
  AlertTriangle, 
  PackageOpen,
  Calendar,
  ChevronDown,
  Edit2,
  Trash2
} from "lucide-react";
import { Invoice, Product, Customer, Expense, StockAdjustment } from "../types";
import ProductFormModal from "./ProductFormModal";

interface DashboardProps {
  invoices: Invoice[];
  products: Product[];
  customers: Customer[];
  expenses: Expense[];
  adjustments: StockAdjustment[];
  warrantyClaims?: any[];
  setActiveTab: (tab: string) => void;
  onQuickBill: () => void;
  onEditProduct: (p: Product) => void;
  onDeleteProduct: (id: string) => void;
}

// ------------------------------------------------------------------
// NATIVE SVG LINE CHART COMPONENT
// ------------------------------------------------------------------
const TrendChart = ({ data }: { data: { label: string; rev: number; profit: number; fullDate: string }[] }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  
  const width = 520;
  const height = 180;
  const paddingX = 40;
  const paddingY = 20;
  const drawWidth = width - paddingX * 2;
  const drawHeight = height - paddingY * 2;
  
  const maxVal = Math.max(...data.map(d => Math.max(d.rev, d.profit)), 1);
  const minVal = 0;
  
  const getX = (idx: number) => paddingX + (idx / Math.max(data.length - 1, 1)) * drawWidth;
  const getY = (val: number) => height - paddingY - ((val - minVal) / maxVal) * drawHeight;

  // Build SVG Paths
  const revPath = data.map((d, i) => `${i === 0 ? 'M' : 'L'} ${getX(i)} ${getY(d.rev)}`).join(" ");
  const profitPath = data.map((d, i) => `${i === 0 ? 'M' : 'L'} ${getX(i)} ${getY(d.profit)}`).join(" ");

  // Gradient Areas
  const revArea = `${revPath} L ${getX(data.length - 1)} ${height - paddingY} L ${getX(0)} ${height - paddingY} Z`;
  const profitArea = `${profitPath} L ${getX(data.length - 1)} ${height - paddingY} L ${getX(0)} ${height - paddingY} Z`;

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (data.length <= 1) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const ratio = (x - paddingX) / drawWidth;
    let idx = Math.round(ratio * (data.length - 1));
    idx = Math.max(0, Math.min(idx, data.length - 1));
    setHoverIdx(idx);
  };

  const handleMouseLeave = () => setHoverIdx(null);

  const formatY = (v: number) => `₹${(v / 1000).toFixed(1)}k`;

  if (data.length === 0) {
    return <div className="w-full h-full flex items-center justify-center text-slate-400 text-sm">No trend data available for this period.</div>;
  }

  return (
    <div className="relative w-full h-full min-h-[220px]">
      <svg 
        viewBox={`0 0 ${width} ${height}`} 
        preserveAspectRatio="none" 
        className="w-full h-full overflow-visible"
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={{ cursor: data.length > 1 ? 'crosshair' : 'default' }}
      >
        <defs>
          <linearGradient id="gradRev" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2563eb" stopOpacity="0.2"/>
            <stop offset="100%" stopColor="#2563eb" stopOpacity="0"/>
          </linearGradient>
          <linearGradient id="gradProf" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#059669" stopOpacity="0.2"/>
            <stop offset="100%" stopColor="#059669" stopOpacity="0"/>
          </linearGradient>
        </defs>

        {/* Grid Lines */}
        {[0, 0.5, 1].map(ratio => {
          const y = height - paddingY - ratio * drawHeight;
          return (
            <g key={ratio}>
              <line x1={paddingX} y1={y} x2={width - paddingX} y2={y} stroke="#e2e8f0" strokeDasharray="4 4" strokeWidth="1" />
              <text x={paddingX - 10} y={y + 4} textAnchor="end" className="text-[10px] fill-slate-400 font-medium font-mono">
                {formatY(maxVal * ratio)}
              </text>
            </g>
          );
        })}

        {data.length > 1 ? (
          <>
            <path d={revArea} fill="url(#gradRev)" />
            <path d={profitArea} fill="url(#gradProf)" />
            <path d={revPath} fill="none" stroke="#2563eb" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            <path d={profitPath} fill="none" stroke="#059669" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </>
        ) : (
          <>
            <circle cx={getX(0)} cy={getY(data[0].rev)} r="5" fill="#2563eb" />
            <circle cx={getX(0)} cy={getY(data[0].profit)} r="5" fill="#059669" />
          </>
        )}

        {/* Interactive Hover Elements */}
        {hoverIdx !== null && data.length > 1 && (
          <g>
            <line 
              x1={getX(hoverIdx)} y1={paddingY} 
              x2={getX(hoverIdx)} y2={height - paddingY} 
              stroke="#cbd5e1" strokeWidth="1" strokeDasharray="3 3" 
            />
            <circle cx={getX(hoverIdx)} cy={getY(data[hoverIdx].rev)} r="4" fill="#2563eb" stroke="#fff" strokeWidth="2" />
            <circle cx={getX(hoverIdx)} cy={getY(data[hoverIdx].profit)} r="4" fill="#059669" stroke="#fff" strokeWidth="2" />
            
            <text x={getX(hoverIdx)} y={height - 2} textAnchor="middle" className="text-[10px] fill-slate-600 font-bold">
              {data[hoverIdx].label}
            </text>
          </g>
        )}
      </svg>
      
      {/* HTML Tooltip (Glassmorphism) */}
      {hoverIdx !== null && data.length > 1 && (
        <div 
          className="absolute z-10 pointer-events-none p-3 rounded-xl shadow-lg border border-white/50 backdrop-blur-md bg-white/90 transform -translate-y-1/2 -translate-x-1/2"
          style={{ 
            left: `${(getX(hoverIdx) / width) * 100}%`, 
            top: '20%'
          }}
        >
          <div className="text-[11px] font-bold text-slate-500 mb-2 uppercase tracking-wider">{data[hoverIdx].fullDate}</div>
          <div className="flex items-center gap-4">
            <div>
              <div className="text-[10px] text-slate-500 mb-0.5">Revenue</div>
              <div className="text-sm font-black text-blue-600 font-mono">₹{data[hoverIdx].rev.toLocaleString()}</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500 mb-0.5">Profit</div>
              <div className="text-sm font-black text-emerald-600 font-mono">₹{data[hoverIdx].profit.toLocaleString()}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ------------------------------------------------------------------
// NATIVE SVG DOUGHNUT CHART COMPONENT
// ------------------------------------------------------------------
const DoughnutChart = ({ splits, total }: { splits: {label: string; val: number; color: string}[]; total: number }) => {
  const size = 180;
  const cx = size / 2;
  const cy = size / 2;
  const strokeWidth = 28;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  
  let currentOffset = 0;

  return (
    <div className="flex flex-col items-center">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="transform -rotate-90">
          <circle cx={cx} cy={cy} r={radius} fill="none" stroke="#f1f5f9" strokeWidth={strokeWidth} />
          
          {splits.map((s, i) => {
            const percent = total > 0 ? (s.val / total) : 0;
            const strokeDasharray = `${percent * circumference} ${circumference}`;
            const strokeDashoffset = -currentOffset * circumference;
            currentOffset += percent;
            
            return (
              <circle
                key={i}
                cx={cx} cy={cy} r={radius}
                fill="none"
                stroke={s.color}
                strokeWidth={strokeWidth}
                strokeDasharray={strokeDasharray}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap={percent > 0.99 ? "butt" : "round"}
                className="transition-all duration-1000 ease-out"
              />
            );
          })}
        </svg>
        
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span className="text-3xl font-black text-slate-800 tracking-tighter leading-none">{total}</span>
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-widest mt-1">Units</span>
        </div>
      </div>

      <div className="mt-8 w-full max-w-[240px]">
        {splits.map((s, i) => {
          const pct = total > 0 ? Math.round((s.val / total) * 100) : 0;
          return (
            <div key={i} className="flex items-center justify-between py-1.5 border-b border-slate-100 last:border-0">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: s.color }}></span>
                <span className="text-xs font-semibold text-slate-600">{s.label}</span>
              </div>
              <div className="flex items-center gap-3 text-xs font-mono">
                <span className="text-slate-400 font-medium">{s.val}</span>
                <span className="text-slate-800 font-bold w-8 text-right">{pct}%</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

type TimelineFilter = "daily" | "weekly" | "monthly" | "yearly" | "custom";

export default function Dashboard({
  invoices,
  products,
  customers,
  expenses,
  adjustments,
  setActiveTab,
  onQuickBill,
  onEditProduct,
  onDeleteProduct
}: DashboardProps) {
  
  // -- Local UI States --
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [showProductModal, setShowProductModal] = useState(false);
  
  // -- Timeline Filter State --
  const [timeline, setTimeline] = useState<TimelineFilter>("weekly");
  const [showDropdown, setShowDropdown] = useState(false);
  const [customRange, setCustomRange] = useState({ 
    from: new Date(Date.now() - 7*24*60*60*1000).toISOString().split('T')[0], 
    to: new Date().toISOString().split('T')[0] 
  });
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const dateRange = useMemo(() => {
    const today = new Date();
    const end = today.toISOString().split('T')[0];
    let start = end;
    let label = "Today";

    if (timeline === "weekly") {
      const d = new Date(); d.setDate(d.getDate() - 6);
      start = d.toISOString().split('T')[0];
      label = "Last 7 Days";
    } else if (timeline === "monthly") {
      const d = new Date(); d.setDate(d.getDate() - 29);
      start = d.toISOString().split('T')[0];
      label = "Last 30 Days";
    } else if (timeline === "yearly") {
      const d = new Date(); d.setDate(d.getDate() - 364);
      start = d.toISOString().split('T')[0];
      label = "Last 365 Days";
    } else if (timeline === "custom") {
      start = customRange.from;
      label = `${customRange.from} to ${customRange.to}`;
    }

    return { start, end: timeline === "custom" ? customRange.to : end, label };
  }, [timeline, customRange]);

  // -- Derivations (Filtered) --
  const filteredInvoices = useMemo(() => {
    return invoices.filter(inv => inv.date >= dateRange.start && inv.date <= dateRange.end);
  }, [invoices, dateRange]);

  const unitsSold = useMemo(() => filteredInvoices.reduce((sum, inv) => sum + (inv.products?.reduce((s, p) => s + p.quantity, 0) || 0), 0), [filteredInvoices]);
  const grossRevenue = useMemo(() => filteredInvoices.reduce((sum, inv) => sum + inv.grandTotal, 0), [filteredInvoices]);
  const gstPayable = useMemo(() => filteredInvoices.reduce((sum, inv) => sum + inv.totalTax, 0), [filteredInvoices]);

  const netProfit = useMemo(() => {
    let profit = 0;
    filteredInvoices.forEach(inv => {
      inv.products?.forEach(item => {
        const p = products.find(prod => prod.id === item.productId);
        const cost = p?.purchasePrice || (item.price * 0.7);
        profit += (item.price - cost) * item.quantity;
      });
    });
    return profit;
  }, [filteredInvoices, products]);

  // Customers active within this period (based on invoices)
  const activeCustomersPeriod = useMemo(() => {
    const ids = new Set(filteredInvoices.map(inv => inv.customerId));
    return ids.size;
  }, [filteredInvoices]);

  // -- Trend Data for Line Chart --
  const trendData = useMemo(() => {
    const data = [];
    let start = new Date(dateRange.start);
    let end = new Date(dateRange.end);
    
    const diffDays = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1);
    
    // Group into logical steps if too many days
    let step = 1;
    if (diffDays > 60) step = Math.ceil(diffDays / 30);
    
    let current = new Date(start);
    while (current <= end) {
      let bucketEnd = new Date(current);
      bucketEnd.setDate(bucketEnd.getDate() + step - 1);
      if (bucketEnd > end) bucketEnd = new Date(end);

      const bucketStartStr = current.toISOString().split('T')[0];
      const bucketEndStr = bucketEnd.toISOString().split('T')[0];

      const bucketInvs = filteredInvoices.filter(inv => inv.date >= bucketStartStr && inv.date <= bucketEndStr);
      let rev = 0;
      let prof = 0;
      bucketInvs.forEach(inv => {
        rev += inv.grandTotal;
        inv.products?.forEach(item => {
          const p = products.find(prod => prod.id === item.productId);
          const cost = p?.purchasePrice || (item.price * 0.7);
          prof += (item.price - cost) * item.quantity;
        });
      });

      const label = step === 1 
        ? `${current.getDate()} ${current.toLocaleString('default', { month: 'short' })}`
        : `${current.getDate()} ${current.toLocaleString('default', { month: 'short' })}`;

      const fullDate = step === 1
        ? bucketStartStr
        : `${bucketStartStr} to ${bucketEndStr}`;

      data.push({ label, fullDate, rev, profit: prof });
      
      current.setDate(current.getDate() + step);
    }
    
    return data;
  }, [dateRange, filteredInvoices, products]);

  // -- Category Split (Filtered) --
  const categorySplits = useMemo(() => {
    let batteries = 0;
    let inverters = 0;
    let services = 0;

    const totalSalesVol = filteredInvoices.reduce((s, inv) => s + (inv.products?.length || 0), 0);
    
    if (totalSalesVol > 0) {
      filteredInvoices.forEach(inv => {
        inv.products?.forEach(item => {
          const cat = (item.category || "").toLowerCase();
          if (cat.includes("batter")) batteries += item.quantity;
          else if (cat.includes("inverter")) inverters += item.quantity;
          else services += item.quantity;
        });
      });
    } else {
      // Fallback to warehouse stock if no sales
      products.forEach(p => {
        const cat = (p.category || "").toLowerCase();
        if (cat.includes("batter")) batteries += p.stockLevel;
        else if (cat.includes("inverter")) inverters += p.stockLevel;
        else services += p.stockLevel;
      });
    }

    return [
      { label: "Batteries", val: batteries, color: "#2563eb" },
      { label: "Inverters", val: inverters, color: "#059669" },
      { label: "Services", val: services, color: "#8b5cf6" },
    ];
  }, [filteredInvoices, products]);
  
  const totalSplitUnits = categorySplits.reduce((s, split) => s + split.val, 0);

  // -- Derivations (Overall / Unfiltered for Bottom Row) --
  const topProducts = useMemo(() => {
    const salesMap: Record<string, { product: Product, qty: number }> = {};
    invoices.forEach(inv => {
      inv.products?.forEach(item => {
        if (!salesMap[item.productId]) {
          const p = products.find(prod => prod.id === item.productId);
          if (p) salesMap[item.productId] = { product: p, qty: 0 };
        }
        if (salesMap[item.productId]) {
          salesMap[item.productId].qty += item.quantity;
        }
      });
    });
    return Object.values(salesMap)
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 5);
  }, [invoices, products]);

  // Mini Ledger: Pending Payments (Customers with pending dues)
  const miniLedger = useMemo(() => {
    const customersWithDues = customers.filter(c => (c.pendingDue || 0) > 0);
    
    return customersWithDues
      .map(cust => {
        const unpaidInvoices = invoices.filter(inv => inv.customerId === cust.id && inv.paymentStatus !== "Paid" && inv.type !== "Quotation" && (inv.dueAmount || 0) > 0);
        const oldestInvoice = unpaidInvoices.length > 0 
          ? unpaidInvoices.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())[0]
          : null;
          
        const dateStr = oldestInvoice ? oldestInvoice.date : (cust.lastPurchaseDate || new Date().toISOString());
        const invoiceDate = new Date(dateStr);
        const today = new Date();
        let overdueDays = 0;
        
        const isRental = oldestInvoice?.isRental || false;
        const rentalMonths = oldestInvoice?.rentalMonths || 0;
        const rentalDeposit = oldestInvoice?.rentalDeposit || 0;
        
        if (isRental && rentalMonths) {
          const dueDate = new Date(invoiceDate);
          dueDate.setMonth(dueDate.getMonth() + rentalMonths);
          overdueDays = Math.floor((today.getTime() - dueDate.getTime()) / (1000 * 3600 * 24));
        } else {
          overdueDays = Math.floor((today.getTime() - invoiceDate.getTime()) / (1000 * 3600 * 24));
        }
        
        const grandTotal = oldestInvoice ? oldestInvoice.grandTotal : (cust.totalPurchased || cust.pendingDue || 0);
        const dueAmount = oldestInvoice ? oldestInvoice.dueAmount : (cust.pendingDue || 0);
        
        return {
          customer: cust,
          date: dateStr,
          isRental,
          rentalDeposit,
          grandTotal,
          dueAmount,
          overdueDays
        };
      })
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
      .slice(0, 4); // Show top 4
  }, [invoices, customers]);

  // Critical Stock (Sorted by most recently sold, stock <= 2)
  const lowStockItemsFull = useMemo(() => {
    const recentProductMap: Record<string, string> = {}; 
    invoices.forEach(inv => {
      inv.products?.forEach(item => {
        if (!recentProductMap[item.productId] || inv.date > recentProductMap[item.productId]) {
          recentProductMap[item.productId] = inv.date;
        }
      });
    });
    
    // Also consider all manual stock adjustments (additions and reductions)
    adjustments.forEach(adj => {
      if (!recentProductMap[adj.productId] || adj.createdAt > recentProductMap[adj.productId]) {
        recentProductMap[adj.productId] = adj.createdAt;
      }
    });

    return products
      .filter(p => p.stockLevel <= 2 && p.type !== 'service')
      .sort((a, b) => {
        const dateA = recentProductMap[a.id] || "0";
        const dateB = recentProductMap[b.id] || "0";
        
        // First sort by most recent activity
        if (dateA !== dateB) {
          return dateB.localeCompare(dateA); // newest first
        }
        
        // If dates are identical (e.g. both 0), sort by stock level (0 is more critical than 1 or 2)
        return a.stockLevel - b.stockLevel;
      });
  }, [products, invoices, adjustments]);
  
  const lowStockItems = lowStockItemsFull.slice(0, 3);


  return (
    <div className="h-full flex flex-col space-y-6 overflow-y-auto pb-10 pr-2 custom-scrollbar">
      
      {/* Header */}
      <div className="flex justify-between items-center bg-white p-3 rounded-2xl border border-slate-200/80 shadow-sm">
        <button 
          onClick={onQuickBill}
          className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-6 py-2.5 rounded-xl font-bold text-sm transition-all shadow-sm"
        >
          <Receipt size={18} />
          Quick Bill
        </button>

        {/* Timeline Filter Dropdown */}
        <div className="relative" ref={dropdownRef}>
          <button 
            onClick={() => setShowDropdown(!showDropdown)}
            className="flex items-center gap-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 px-4 py-2.5 rounded-xl font-bold text-sm transition-all"
          >
            <Calendar size={16} className="text-blue-600" />
            {dateRange.label}
            <ChevronDown size={16} className="ml-2 text-slate-400" />
          </button>
          
          {showDropdown && (
            <div className="absolute right-0 mt-2 w-72 bg-white border border-slate-200 rounded-2xl shadow-xl z-50 p-2">
              <div className="px-3 py-2 text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Filter Timeline</div>
              
              <div className="space-y-1">
                {[
                  { id: "daily", label: "Daily (24 Hours)" },
                  { id: "weekly", label: "Weekly (7 Days)" },
                  { id: "monthly", label: "Monthly (30 Days)" },
                  { id: "yearly", label: "Yearly (365 Days)" }
                ].map(opt => (
                  <button
                    key={opt.id}
                    onClick={() => { setTimeline(opt.id as TimelineFilter); setShowDropdown(false); }}
                    className={`w-full text-left px-4 py-3 rounded-xl text-sm font-bold transition-all flex items-center justify-between ${
                      timeline === opt.id ? "bg-blue-50 text-blue-700" : "hover:bg-slate-50 text-slate-700"
                    }`}
                  >
                    {opt.label}
                    {timeline === opt.id && <span className="w-2 h-2 rounded-full bg-blue-600"></span>}
                  </button>
                ))}
              </div>

              <div className="mt-4 px-3 py-2 border-t border-slate-100">
                <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">Custom Dates</div>
                <div className="flex items-center gap-2 mb-3">
                  <div className="flex-1">
                    <label className="text-[9px] font-bold text-slate-400 uppercase mb-1 block">From</label>
                    <input 
                      type="date" 
                      value={customRange.from}
                      onChange={(e) => setCustomRange(p => ({ ...p, from: e.target.value }))}
                      className="w-full text-xs p-2 rounded-lg border border-slate-200 bg-slate-50 font-mono"
                    />
                  </div>
                  <div className="flex-1">
                    <label className="text-[9px] font-bold text-slate-400 uppercase mb-1 block">To</label>
                    <input 
                      type="date" 
                      value={customRange.to}
                      onChange={(e) => setCustomRange(p => ({ ...p, to: e.target.value }))}
                      className="w-full text-xs p-2 rounded-lg border border-slate-200 bg-slate-50 font-mono"
                    />
                  </div>
                </div>
                <button
                  onClick={() => { setTimeline("custom"); setShowDropdown(false); }}
                  className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold text-xs transition-all shadow-sm"
                >
                  Apply Custom Range
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ROW 1: KPI Grid (Filtered) */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        {[
          { label: "Customers Active", val: activeCustomersPeriod, icon: Users, accent: "text-blue-600", bg: "bg-blue-50", border: "border-blue-100" },
          { label: "Units Sold", val: unitsSold, icon: Box, accent: "text-emerald-600", bg: "bg-emerald-50", border: "border-emerald-100" },
          { label: "Gross Revenue", val: `₹${grossRevenue.toLocaleString()}`, icon: Receipt, accent: "text-cyan-600", bg: "bg-cyan-50", border: "border-cyan-100" },
          { label: "Net Margin", val: `₹${netProfit.toLocaleString()}`, icon: TrendingUp, accent: "text-indigo-600", bg: "bg-indigo-50", border: "border-indigo-100" },
          { label: "GST Payable", val: `₹${gstPayable.toLocaleString()}`, icon: FileText, accent: "text-amber-600", bg: "bg-amber-50", border: "border-amber-100", mobileSpan: true },
        ].map((kpi, idx) => (
          <div key={idx} className={`bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm flex flex-col justify-between ${kpi.mobileSpan ? 'col-span-2 md:col-span-1' : ''}`}>
            <div className="flex items-center justify-between mb-4">
              <div className={`p-2.5 rounded-xl ${kpi.bg} ${kpi.border} border`}>
                <kpi.icon size={20} className={kpi.accent} />
              </div>
            </div>
            <div>
              <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">{kpi.label}</h3>
              <div className="text-xl font-black text-slate-800 font-mono tracking-tight">{kpi.val}</div>
            </div>
          </div>
        ))}
      </div>

      {/* ROW 2: Analytics Grid (Filtered) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left Panel: Line Chart */}
        <div className="lg:col-span-2 bg-white border border-slate-200/80 rounded-2xl p-6 shadow-sm flex flex-col min-h-[320px]">
          <div className="flex justify-between items-center mb-6">
            <div>
              <h2 className="text-base font-black text-slate-800 tracking-tight">Revenue & Profit Trend</h2>
              <p className="text-xs font-medium text-slate-500 mt-1">For {dateRange.label.toLowerCase()}</p>
            </div>
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-600 shadow-[0_0_8px_rgba(37,99,235,0.4)]"></span>
                <span className="text-xs font-bold text-slate-600">Revenue</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 shadow-[0_0_8px_rgba(5,150,105,0.4)]"></span>
                <span className="text-xs font-bold text-slate-600">Profit</span>
              </div>
            </div>
          </div>
          <div className="flex-1 w-full">
            <TrendChart data={trendData} />
          </div>
        </div>

        {/* Right Panel: Doughnut Chart */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-sm flex flex-col items-center justify-center min-h-[320px]">
          <div className="w-full text-left mb-4">
            <h2 className="text-base font-black text-slate-800 tracking-tight">Category Split</h2>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">Distribution by volume</p>
          </div>
          <div className="flex-1 flex flex-col items-center justify-center w-full mt-2">
            <DoughnutChart splits={categorySplits} total={totalSplitUnits} />
          </div>
        </div>
      </div>

      {/* ROW 3: Operations & Bento Cards (Overall Data) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        
        {/* Left Panel: Top Products Table */}
        <div className="bg-white border border-slate-200/80 rounded-2xl shadow-sm overflow-hidden flex flex-col">
          <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
            <div>
              <h2 className="text-base font-black text-slate-800 tracking-tight">Top Performing Products</h2>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">Highest sales overall</p>
            </div>
          </div>
          
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-white">
                  <th className="py-4 px-6 text-[10px] font-black text-slate-400 uppercase tracking-widest border-b border-slate-100">Product Info</th>
                  <th className="py-4 px-6 text-[10px] font-black text-slate-400 uppercase tracking-widest border-b border-slate-100">Category</th>
                  <th className="py-4 px-6 text-[10px] font-black text-slate-400 uppercase tracking-widest border-b border-slate-100">Total Units Sold</th>
                  <th className="py-4 px-6 text-[10px] font-black text-slate-400 uppercase tracking-widest border-b border-slate-100">Stock Status</th>
                </tr>
              </thead>
              <tbody>
                {topProducts.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-sm font-medium text-slate-400">
                      No sales data available yet.
                    </td>
                  </tr>
                ) : (
                  topProducts.map((row, idx) => {
                    const p = row.product;
                    let statusColor = "bg-emerald-50 text-emerald-700 border-emerald-200";
                    let statusText = "Good";
                    if (p.stockLevel <= p.reorderPoint && p.stockLevel > 2) {
                      statusColor = "bg-amber-50 text-amber-700 border-amber-200";
                      statusText = "Medium";
                    } else if (p.stockLevel <= 2) {
                      statusColor = "bg-rose-50 text-rose-700 border-rose-200";
                      statusText = "Low";
                    }

                    return (
                      <tr key={idx} className="hover:bg-slate-50/50 transition-colors border-b border-slate-50 last:border-0">
                        <td className="py-4 px-6">
                          <div className="text-sm font-bold text-slate-800">{p.name}</div>
                          <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mt-1">{p.brand} <span className="text-slate-300 mx-1">•</span> <span className="font-mono">{p.sku}</span></div>
                        </td>
                        <td className="py-4 px-6">
                          <span className="px-2.5 py-1 bg-slate-100 text-slate-600 rounded-md text-[10px] font-bold uppercase tracking-wider">
                            {p.category}
                          </span>
                        </td>
                        <td className="py-4 px-6 text-sm font-black font-mono text-slate-700">
                          {row.qty}
                        </td>
                        <td className="py-4 px-6">
                          <span className={`px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider border ${statusColor}`}>
                            {p.stockLevel} {statusText}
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

        {/* Right Panel: Bento Alert Cards */}
        <div className="flex flex-col gap-6">
          
          {/* Card 1: Pending Payments (Mini Ledger) */}
          <div className="bg-white border border-slate-200/80 rounded-2xl shadow-sm flex flex-col flex-1 overflow-hidden">
            <div className="p-5 border-b border-slate-100 bg-rose-50/30 flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-rose-100 border border-rose-200 flex items-center justify-center">
                <AlertTriangle size={14} className="text-rose-600" />
              </div>
              <div>
                <h2 className="text-sm font-black text-slate-800 tracking-tight">Pending Payments</h2>
                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">Oldest Unpaid Balances</p>
              </div>
            </div>
            
            <div className="p-2 pb-4">
              {miniLedger.length === 0 ? (
                <div className="flex items-center justify-center text-xs font-medium text-slate-400 p-4">
                  No pending payments found.
                </div>
              ) : (
              <div className="pb-2">
                <div className="space-y-3 px-2">
                  {miniLedger.map((item, idx) => (
                    <div key={idx} className="grid grid-cols-[2fr_1fr_1fr_auto] items-center p-4 bg-white rounded-xl border border-slate-200 shadow-sm gap-4 hover:border-blue-200 transition-colors">
                      {/* Row 1: Customer Details */}
                      <div className="flex items-center gap-3 pr-2 min-w-0">
                        <div className="h-10 w-10 rounded-full bg-slate-100 flex items-center justify-center text-xs font-bold text-slate-600 shrink-0 border border-slate-200">
                          {(item.customer.name || 'UK').split(' ').map((n: string) => n[0]).join('').substring(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-sm text-slate-800 leading-tight truncate">{item.customer.name}</span>
                            {item.customer.profileRating === 'High Capacity' && <span className="text-[9px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-100 px-1.5 py-0.5 rounded uppercase tracking-wider shrink-0">HC</span>}
                            {(item.customer.profileRating === 'Standard Duty' || !item.customer.profileRating) && <span className="text-[9px] font-bold text-amber-700 bg-amber-50 border border-amber-100 px-1.5 py-0.5 rounded uppercase tracking-wider shrink-0">SD</span>}
                            {item.customer.profileRating === 'Eco Rating' && <span className="text-[9px] font-bold text-rose-700 bg-rose-50 border border-rose-100 px-1.5 py-0.5 rounded uppercase tracking-wider shrink-0">ER</span>}
                          </div>
                          <div className="text-[11px] text-slate-500 font-medium mt-0.5 truncate">
                            {item.isRental ? 'Rental' : 'Partial'} • +91 {item.customer.phone?.replace('+91', '').trim() || 'N/A'}
                          </div>
                        </div>
                      </div>
                      
                      {/* Row 2: Last Purchased On */}
                      <div className="flex flex-col min-w-0">
                         <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Purchased On</div>
                         <div className="text-xs font-bold text-slate-700 mt-0.5">{item.date.split('T')[0]}</div>
                         <div className="mt-1">
                           <span className="text-[10px] font-bold text-rose-600 bg-rose-50 px-2 py-0.5 rounded border border-rose-100 whitespace-nowrap">
                             Overdue by {item.overdueDays} days
                           </span>
                         </div>
                      </div>

                      {/* Row 3: Payment Received */}
                      <div className="flex flex-col min-w-0">
                        <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Paid Amount</div>
                        <div className="text-xs font-bold text-slate-700 mt-0.5">₹{Math.max(0, item.grandTotal - item.dueAmount).toLocaleString()}</div>
                        <div className="flex flex-wrap items-center gap-1 mt-1">
                          <span className="text-sm font-black text-rose-600 font-mono tracking-tight">Due: ₹{item.dueAmount.toLocaleString()}</span>
                          {item.isRental && item.rentalDeposit > 0 && (
                             <span className="text-[10px] font-bold text-slate-500 whitespace-nowrap">• Dep: ₹{item.rentalDeposit.toLocaleString()}</span>
                          )}
                        </div>
                      </div>

                      {/* Row 4: Actions Required */}
                      <div className="flex justify-end gap-2 shrink-0">
                         <button onClick={() => setActiveTab('invoices')} className="w-8 h-8 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center text-blue-600 hover:bg-blue-100 hover:border-blue-300 transition-colors shadow-sm shrink-0">
                           <Edit2 size={14} />
                         </button>
                         <button onClick={() => setActiveTab('invoices')} className="w-8 h-8 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center text-rose-600 hover:bg-rose-100 hover:border-rose-300 transition-colors shadow-sm shrink-0">
                           <Trash2 size={14} />
                         </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              )}
            </div>
          </div>

          {/* Card 2: Warehouse Stock */}
          <div className="bg-white border border-slate-200/80 rounded-2xl shadow-sm flex flex-col flex-1 overflow-hidden">
            <div className="p-5 border-b border-slate-100 bg-slate-50/50 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-slate-200/50 border border-slate-200 flex items-center justify-center">
                  <PackageOpen size={14} className="text-slate-600" />
                </div>
                <div>
                  <h2 className="text-sm font-black text-slate-800 tracking-tight">Critical Stock</h2>
                  <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mt-0.5">Items needing attention</p>
                </div>
              </div>
              {lowStockItemsFull.length > 0 && (
                <div className="bg-amber-100 text-amber-700 text-[10px] font-black px-2 py-1 rounded-md">
                  {lowStockItemsFull.length} TOTAL
                </div>
              )}
            </div>

            <div className="p-2 pb-4">
              {lowStockItemsFull.length === 0 ? (
                <div className="flex items-center justify-center text-xs font-medium text-slate-400 p-4">
                  Warehouse stock looks healthy.
                </div>
              ) : (
                <div className="space-y-3 px-2">
                  {lowStockItems.map((p, idx) => (
                    <div key={idx} className="grid grid-cols-[2fr_1fr_1fr_auto] items-center p-4 bg-white rounded-xl border border-slate-200 shadow-sm gap-4 hover:border-amber-200 transition-colors border-l-4 border-l-amber-400">
                      {/* Row 1: Product Name */}
                      <div className="flex flex-col min-w-0 pr-2">
                        <div className="text-sm font-bold text-slate-800 truncate" title={p.name}>{p.name}</div>
                        <div className="text-[10px] font-bold text-slate-500 mt-1 truncate">{p.category || 'Uncategorized'}</div>
                      </div>
                      
                      {/* Row 2: SKU & MRP */}
                      <div className="flex flex-col min-w-0">
                        <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">SKU / MRP</div>
                        <div className="text-xs font-bold text-slate-700 mt-0.5 truncate">{p.sku}</div>
                        <div className="text-[10px] font-bold text-slate-500 mt-1">₹{p.mrp}</div>
                      </div>

                      {/* Row 3: Stock left */}
                      <div className="flex flex-col min-w-0">
                        <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Status</div>
                        <div className="mt-1">
                          <span className="font-black font-mono text-amber-700 bg-amber-50 px-2.5 py-1 rounded-md border border-amber-100 text-xs whitespace-nowrap">{p.stockLevel} left</span>
                        </div>
                      </div>

                      {/* Row 4: Actions */}
                      <div className="flex justify-end gap-2 shrink-0">
                         <button onClick={() => { setEditingProduct(p); setShowProductModal(true); }} className="w-8 h-8 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center text-blue-600 hover:bg-blue-100 hover:border-blue-300 transition-colors shadow-sm shrink-0">
                           <Edit2 size={14} />
                         </button>
                         <button onClick={() => { if(confirm("Delete this product?")) onDeleteProduct(p.id); }} className="w-8 h-8 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center text-rose-600 hover:bg-rose-100 hover:border-rose-300 transition-colors shadow-sm shrink-0">
                           <Trash2 size={14} />
                         </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

        </div>
      </div>
      
      {/* Modals */}
      {showProductModal && (
        <ProductFormModal
          products={products}
          editingProduct={editingProduct}
          onClose={() => {
            setShowProductModal(false);
            setEditingProduct(null);
          }}
          onSave={(updatedProduct) => {
            onEditProduct(updatedProduct);
            setShowProductModal(false);
            setEditingProduct(null);
          }}
        />
      )}
      
    </div>
  );
}
