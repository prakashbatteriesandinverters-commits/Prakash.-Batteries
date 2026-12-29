import React, { useState, useEffect, useRef } from 'react';
import { 
  Users, Search, Filter, Phone, Mail, FileText, AlertCircle, 
  CheckCircle2, Plus, Pencil, Trash2, MessageSquareCode,
  Landmark, ShieldCheck, MessageCircle, Upload, Download, FileSpreadsheet
} from 'lucide-react';
import { Customer, Invoice } from '../types';
import { sendTextMessageViaWhatsApp } from '../utils/whatsapp';
import { 
  parseCustomersCSV, 
  exportCustomersToCSV, 
  generateCustomerSampleCSV, 
  downloadCSV 
} from '../utils/csvHelper';

interface CustomersViewProps {
  customers: Customer[];
  setCustomers: React.Dispatch<React.SetStateAction<Customer[]>>;
  invoices: Invoice[];
  setInvoices: React.Dispatch<React.SetStateAction<Invoice[]>>;
}

export default function CustomersView({
  customers,
  setCustomers,
  invoices,
  setInvoices
}: CustomersViewProps) {
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterRating, setFilterRating] = useState<'all' | 'High Capacity' | 'Standard Duty' | 'Eco Rating'>('all');
  const [nudgeModalCustomer, setNudgeModalCustomer] = useState<Customer | null>(null);
  const [ledgerModalCustomer, setLedgerModalCustomer] = useState<Customer | null>(null);
  const [settleAmount, setSettleAmount] = useState<string>('');
  const [whatsappMessage, setWhatsappMessage] = useState<string>('');
  
  // Bulk WhatsApp State
  const [isBulkWhatsappOpen, setIsBulkWhatsappOpen] = useState(false);
  const [bulkWhatsappMessage, setBulkWhatsappMessage] = useState<string>('');
  const [bulkWhatsappGroups, setBulkWhatsappGroups] = useState<string[]>(['all']);
  const [isSendingBulk, setIsSendingBulk] = useState(false);
  const [bulkSendProgress, setBulkSendProgress] = useState<string | null>(null);
  const [isSendingNudge, setIsSendingNudge] = useState(false);

  // Edit / Add Customer forms state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    salutation: 'Mr.',
    customerType: 'Individual',
    phone: '',
    email: '',
    address: '',
    landmark: '',
    city: '',
    pincode: '',
    gstTreatment: 'Consumer',
    gstin: '',
    vehicleNumber: '',
    profileRating: 'Standard Duty' as 'High Capacity' | 'Standard Duty' | 'Eco Rating',
    remarks: ''
  });

  // Filter customers based on search query and category
  const filteredCustomers = customers.filter(c => {
    const matchesSearch = c.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          c.phone.includes(searchQuery) ||
                          (c.email && c.email.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesRating = filterRating === 'all' || c.profileRating === filterRating;
    return matchesSearch && matchesRating;
  });

  // Keep active modal customer data in sync
  useEffect(() => {
    if (nudgeModalCustomer) {
      const updated = customers.find(c => c.id === nudgeModalCustomer.id);
      if (updated) {
        setNudgeModalCustomer(updated);
      }
    }
    if (ledgerModalCustomer) {
      const updated = customers.find(c => c.id === ledgerModalCustomer.id);
      if (updated) {
        setLedgerModalCustomer(updated);
      }
    }
  }, [customers]);

  // Sync WhatsApp draft templates when customer changes
  useEffect(() => {
    if (nudgeModalCustomer) {
      const pendingDue = nudgeModalCustomer.pendingDue || 0;
      const template = `Hello ${nudgeModalCustomer.name},\n\nThis is a friendly reminder from PBI PRAKASH BATTRY AND INVERTER regarding your outstanding balance of ₹${pendingDue.toLocaleString()}. Please settle the payment at your earliest convenience.\n\nThank you!`;
      setWhatsappMessage(template);
      setSettleAmount(pendingDue.toString());
    }
  }, [nudgeModalCustomer]);

  const handleCloseNudgeModal = () => {
    setNudgeModalCustomer(null);
    setSelectedCustomerId(null);
  };

  const handleCloseLedgerModal = () => {
    setLedgerModalCustomer(null);
    setSelectedCustomerId(null);
  };

  const handleSendNudgeDirect = async () => {
    if (!nudgeModalCustomer?.phone) return;
    setIsSendingNudge(true);
    const res = await sendTextMessageViaWhatsApp(nudgeModalCustomer.phone, whatsappMessage.trim());
    setIsSendingNudge(false);
    if (res.success) {
      alert(`✅ WhatsApp reminder delivered to ${nudgeModalCustomer.name} (+91 ${nudgeModalCustomer.phone})!`);
      handleCloseNudgeModal();
    } else {
      alert(`⚠️ Could not send via background gateway: ${res.error || "Please verify your WhatsApp device link."}\n\nYou can also click 'Open in WhatsApp Web' below.`);
    }
  };

  const handleSettlePortion = () => {
    if (!nudgeModalCustomer) return;
    const amt = parseFloat(settleAmount);
    const pendingDue = nudgeModalCustomer.pendingDue || 0;
    if (isNaN(amt) || amt <= 0 || amt > pendingDue) {
      alert("Please enter a valid amount within the current outstanding balance.");
      return;
    }

    // Process partial/full payment settlement
    setCustomers(prev => prev.map(c => {
      if (c.id === nudgeModalCustomer.id) {
        return {
          ...c,
          pendingDue: Math.max(0, (c.pendingDue || 0) - amt)
        };
      }
      return c;
    }));

    // Record dynamic cash settlement invoice/credit ledger record
    const newInvId = `INV-SETTLE-${Date.now().toString().slice(-4)}`;
    const paymentInvoice: Invoice = {
      id: newInvId,
      invoiceNo: newInvId,
      date: new Date().toISOString(),
      customerId: nudgeModalCustomer.id,
      customerName: nudgeModalCustomer.name,
      customerPhone: nudgeModalCustomer.phone,
      products: [{
        productId: 'settlement',
        sku: 'SETTLE',
        name: 'Cash/Online Settlement Payment',
        quantity: 1,
        mrp: amt,
        price: amt,
        discount: 0,
        taxRate: 0,
        cgst: 0,
        sgst: 0,
        igst: 0,
        total: amt
      }],
      subtotal: amt,
      billDiscount: 0,
      totalTax: 0,
      grandTotal: amt,
      paymentMode: "Cash",
      paymentStatus: amt < nudgeModalCustomer.pendingDue ? "Partial" : "Paid",
      paidAmount: amt,
      dueAmount: 0,
      stateOfSupply: nudgeModalCustomer.stateOfSupply || "Maharashtra",
      isGstCompliant: false,
      isSynced: false,
      offlineCreated: true
    };

    setInvoices(prev => [paymentInvoice, ...prev]);
    alert(`Successfully settled ₹${amt.toLocaleString()} for ${nudgeModalCustomer.name}!`);
    setSettleAmount('');
  };

  const handleDeleteCustomer = (id: string): boolean => {
    const cust = customers.find(c => c.id === id);
    if (!cust) return false;
    if (confirm(`Are you sure you want to delete customer "${cust.name}"? This action cannot be undone.`)) {
      setCustomers(prev => prev.filter(c => c.id !== id));
      if (selectedCustomerId === id) setSelectedCustomerId(null);
      if (nudgeModalCustomer?.id === id) setNudgeModalCustomer(null);
      if (ledgerModalCustomer?.id === id) setLedgerModalCustomer(null);
      return true;
    }
    return false;
  };

  const handleStartEdit = (customer: Customer) => {
    setEditingCustomer(customer);
    setFormData({
      name: customer.name,
      salutation: customer.salutation || 'Mr.',
      customerType: customer.customerType || 'Individual',
      phone: customer.phone,
      email: customer.email || '',
      address: customer.address || '',
      landmark: customer.landmark || '',
      city: customer.city || '',
      pincode: customer.pincode || '',
      gstTreatment: customer.gstTreatment || (customer.customerType === 'Company' ? 'Registered Business' : 'Consumer'),
      gstin: customer.gstin || '',
      vehicleNumber: customer.vehicleNumber || '',
      profileRating: (customer.profileRating as any) || 'Standard Duty',
      remarks: customer.remarks || ''
    });
    setIsFormOpen(true);
  };

  const handleSaveCustomer = (e: React.FormEvent) => {
    e.preventDefault();

    // 1. Name: only alphabets and spaces, minimum 2 characters
    const cleanName = formData.name.trim();
    if (!cleanName) {
      alert("Validation Error: Full Name is required and cannot be empty.");
      return;
    }
    if (cleanName.length < 2) {
      alert("Validation Error: Full Name must be at least 2 characters.");
      return;
    }
    if (!/^[a-zA-Z\s]+$/.test(cleanName)) {
      alert("Validation Error: Full Name must contain only alphabets (no numbers or special characters).");
      return;
    }

    // 2. Mobile: exactly 10 digits, no alphabets
    const cleanPhone = formData.phone.replace(/\D/g, '');
    if (!cleanPhone) {
      alert("Validation Error: Mobile number is required and cannot be empty.");
      return;
    }
    if (cleanPhone.length !== 10) {
      alert("Validation Error: Mobile number must be exactly 10 digits (digits only, no alphabets).");
      return;
    }

    // 3. Email: proper email validation
    if (formData.email && formData.email.trim()) {
      const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
      if (!emailRegex.test(formData.email.trim())) {
        alert("Validation Error: Please enter a valid email address (e.g. name@domain.com).");
        return;
      }
    }

    // 4. Vehicle number: if provided, validate length
    if (formData.vehicleNumber && formData.vehicleNumber.trim()) {
      const vTrim = formData.vehicleNumber.trim().toUpperCase();
      if (vTrim.length < 4) {
        alert("Validation Error: Vehicle number must be at least 4 characters (e.g. MH12AB1234).");
        return;
      }
    }

    if (formData.pincode && formData.pincode.trim()) {
      const pinRegex = /^\d{6}$/;
      if (!pinRegex.test(formData.pincode.trim())) {
        alert("Validation Error: Please enter a valid 6-digit postal pincode.");
        return;
      }
    }

    if (editingCustomer) {
      setCustomers(prev => prev.map(c => c.id === editingCustomer.id ? {
        ...c,
        ...formData
      } : c));
    } else {
      const newCustomer: Customer = {
        id: `CUST-${Date.now().toString().slice(-4)}`,
        ...formData,
        outstandingBalance: 0,
        creditLimit: 0,
        loyaltyPoints: 0,
        group: "retail",
        totalPurchased: 0,
        pendingDue: 0,
        lastPurchaseDate: 'No Transactions'
      };
      setCustomers(prev => [newCustomer, ...prev]);
    }
    setIsFormOpen(false);
    setEditingCustomer(null);
  };

  const toggleWhatsappGroup = (group: string) => {
    if (group === 'all') {
      setBulkWhatsappGroups(['all']);
      return;
    }
    setBulkWhatsappGroups(prev => {
      let next = prev.filter(g => g !== 'all');
      if (next.includes(group)) {
        next = next.filter(g => g !== group);
      } else {
        if (next.length >= 2) return prev;
        next.push(group);
      }
      return next.length === 0 ? ['all'] : next;
    });
  };

  const handleSendBulkWhatsapp = async () => {
    if (!bulkWhatsappMessage.trim()) {
      alert("Please enter a message");
      return;
    }
    
    const targets = customers.filter(c => {
      if (bulkWhatsappGroups.includes('all')) return true;
      return bulkWhatsappGroups.includes(c.profileRating as string);
    }).filter(c => c.phone && c.phone.trim().length >= 10);
    
    if (targets.length === 0) {
      alert("No valid customers found with a phone number in this group.");
      return;
    }
    
    setIsSendingBulk(true);
    let successCount = 0;
    let failCount = 0;
    
    for (let i = 0; i < targets.length; i++) {
      const target = targets[i];
      setBulkSendProgress(`Sending message (${i + 1}/${targets.length}) to ${target.name}...`);
      const res = await sendTextMessageViaWhatsApp(target.phone, bulkWhatsappMessage.trim());
      if (res.success) {
        successCount++;
      } else {
        failCount++;
      }
      // Brief pause between requests to prevent rate limiting
      await new Promise(r => setTimeout(r, 600));
    }
    
    setIsSendingBulk(false);
    setBulkSendProgress(null);
    setIsBulkWhatsappOpen(false);
    setBulkWhatsappMessage('');
    alert(`Bulk WhatsApp dispatch finished!\n\n✅ Successfully delivered: ${successCount}\n${failCount > 0 ? `⚠️ Failed: ${failCount} (Check if gateway is connected)` : ""}`);
  };

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleDownloadSample = () => {
    const sample = generateCustomerSampleCSV();
    downloadCSV(sample, "customers_sample_template.csv");
  };

  const handleImportCSV = (e: React.ChangeEvent<HTMLInputElement>) => {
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
              // Update existing customer fields with imported data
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
              // Add as a brand new customer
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

  // Metrics Summary
  const totalOutstanding = customers.reduce((acc, curr) => acc + (curr.pendingDue || 0), 0);
  const highValueAccounts = customers.filter(c => (c.totalPurchased || 0) > 40000).length;

  return (
    <div className="space-y-6">
      {/* Top Metric Cards Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Total Monitored */}
        <div className="bg-white border border-slate-200 shadow-sm rounded-2xl p-5 flex items-center gap-5">
          <div className="h-12 w-12 bg-blue-50 text-blue-500 rounded-full flex items-center justify-center shrink-0">
            <Users size={24} strokeWidth={2} />
          </div>
          <div>
            <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block mb-0.5">Total Monitored Customers</span>
            <span className="text-2xl font-black text-slate-800">{customers.length} Accounts</span>
          </div>
        </div>

        {/* Outstanding Balance */}
        <div className="bg-white border border-slate-200 shadow-sm rounded-2xl p-5 flex items-center gap-5">
          <div className="h-12 w-12 bg-indigo-50 text-indigo-500 rounded-full flex items-center justify-center shrink-0">
            <Landmark size={24} strokeWidth={2} />
          </div>
          <div>
            <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block mb-0.5">Outstanding Balance</span>
            <span className="text-2xl font-black text-rose-600 font-mono">₹{totalOutstanding.toLocaleString()}</span>
          </div>
        </div>

        {/* High-Value Accounts */}
        <div className="bg-white border border-slate-200 shadow-sm rounded-2xl p-5 flex items-center gap-5">
          <div className="h-12 w-12 bg-emerald-50 text-emerald-500 rounded-full flex items-center justify-center shrink-0">
            <ShieldCheck size={24} strokeWidth={2} />
          </div>
          <div>
            <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block mb-0.5">High-Value Accounts ({'>'}₹40k)</span>
            <span className="text-2xl font-black text-emerald-600">{highValueAccounts} Enterprise</span>
          </div>
        </div>
      </div>

      {/* Filters Area */}
      <div className="flex flex-col sm:flex-row justify-between items-center gap-4">
        <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 p-1 rounded-2xl shadow-sm">
          <button 
            onClick={() => setFilterRating('all')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${filterRating === 'all' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
          >
            All Classes
          </button>
          <button 
            onClick={() => setFilterRating('High Capacity')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${filterRating === 'High Capacity' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
          >
            <div className="w-2 h-2 rounded-full bg-emerald-500"></div>
            High Capacity (HC)
          </button>
          <button 
            onClick={() => setFilterRating('Standard Duty')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${filterRating === 'Standard Duty' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
          >
            <div className="w-2 h-2 rounded-full bg-amber-500"></div>
            Standard Duty (SD)
          </button>
          <button 
            onClick={() => setFilterRating('Eco Rating')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${filterRating === 'Eco Rating' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
          >
            <div className="w-2 h-2 rounded-full bg-rose-500"></div>
            Eco Rating (ER)
          </button>
        </div>
        
        <div className="flex items-center gap-2.5 flex-wrap justify-end">
          <div className="relative w-56">
            <Search className="absolute left-3.5 top-2.5 text-slate-400" size={16} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-white border border-slate-200 rounded-full pl-10 pr-4 py-2 text-xs focus:outline-none focus:border-blue-500 shadow-sm"
              placeholder="Search customers, phone, cities.."
            />
          </div>

          {/* Hidden File Input for CSV Import */}
          <input
            type="file"
            ref={fileInputRef}
            accept=".csv"
            className="hidden"
            onChange={handleImportCSV}
          />

          {/* Download Sample CSV */}
          <button
            type="button"
            onClick={handleDownloadSample}
            title="Download Sample Customers CSV Template"
            className="bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold px-3 py-2 rounded-full transition-all shadow-sm flex items-center gap-1.5 shrink-0"
          >
            <FileSpreadsheet size={15} className="text-emerald-600" />
            <span>Sample CSV</span>
          </button>

          {/* Import CSV */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Import customer records from CSV file"
            className="bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 text-xs font-bold px-3.5 py-2 rounded-full transition-all shadow-sm flex items-center gap-1.5 shrink-0"
          >
            <Upload size={15} />
            <span>Import CSV</span>
          </button>

          {/* Export CSV */}
          <button
            type="button"
            onClick={() => exportCustomersToCSV(customers)}
            title="Export all customers to CSV file"
            className="bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold px-3.5 py-2 rounded-full transition-all shadow-sm flex items-center gap-1.5 shrink-0"
          >
            <Download size={15} />
            <span>Export CSV</span>
          </button>

          {/* WhatsApp Alert */}
          <button
            type="button"
            onClick={() => setIsBulkWhatsappOpen(true)}
            className="bg-emerald-50 hover:bg-emerald-100 text-emerald-600 border border-emerald-200 text-xs font-bold px-3.5 py-2 rounded-full transition-all shadow-sm flex items-center gap-1.5 shrink-0"
          >
            <MessageCircle size={15} />
            <span>WhatsApp Alert</span>
          </button>

          {/* Add Customer */}
          <button
            type="button"
            onClick={() => {
              setEditingCustomer(null);
              setFormData({
                name: '',
                salutation: 'Mr.',
                customerType: 'Individual',
                phone: '',
                email: '',
                address: '',
                landmark: '',
                city: '',
                pincode: '',
                gstTreatment: 'Consumer',
                gstin: '',
                vehicleNumber: '',
                profileRating: 'Standard Duty',
                remarks: ''
              });
              setIsFormOpen(true);
            }}
            className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-4 py-2 rounded-full transition-all shadow-md flex items-center gap-1.5 shrink-0"
          >
            <Plus size={15} />
            <span>Add Customer</span>
          </button>
        </div>
      </div>

      {/* Customer Directory Table Layout */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-3">
        <div className="flex justify-between items-center pb-3 border-b border-slate-100 select-none">
          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Customer Accounts List ({filteredCustomers.length})</span>
        </div>

        {/* Grid Headers */}
        <div className="grid grid-cols-12 px-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider select-none pb-2 pt-2 border-b border-slate-100">
          <div className="col-span-4 md:col-span-3">Customer Detail</div>
          <div className="hidden md:block md:col-span-2 text-center">Last Purchased On</div>
          <div className="hidden md:block md:col-span-2 text-center">Billing Amount</div>
          <div className="col-span-4 md:col-span-2 text-center">Payment Received</div>
          <div className="col-span-4 md:col-span-3 text-center">Actions Required</div>
        </div>

        <div className="divide-y divide-slate-100">
          {filteredCustomers.map(c => {
            const customerInvoices = invoices.filter(inv => inv.customerId === c.id && !inv.id.startsWith('INV-SETTLE'));
            const latestInvoice = customerInvoices.length > 0
              ? [...customerInvoices].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0]
              : null;
            
            const lastPurchasedDate = latestInvoice ? new Date(latestInvoice.date).toISOString().split('T')[0] : (c.lastPurchaseDate || 'No Transactions');
            const billingAmount = c.totalPurchased || 0;
            const pendingDue = c.pendingDue || 0;
            const paymentReceived = billingAmount - pendingDue;
            const isNotEqual = billingAmount !== paymentReceived;

            return (
              <div
                key={c.id}
                onClick={() => {
                  setSelectedCustomerId(c.id);
                  setLedgerModalCustomer(c);
                }}
                className={`grid grid-cols-12 items-center py-4 px-2 -mx-2 rounded-xl transition-all cursor-pointer ${
                  selectedCustomerId === c.id
                    ? 'bg-blue-50/50 shadow-sm'
                    : 'hover:bg-slate-50'
                }`}
              >
                {/* Column 1: Customer Details */}
                <div className="col-span-4 md:col-span-3 flex items-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-slate-100 flex items-center justify-center text-xs font-bold text-slate-600 shrink-0 border border-slate-200">
                    {c.name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-sm text-slate-800 leading-tight">{c.name}</span>
                      {c.profileRating === 'High Capacity' && <span className="text-[9px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-100 px-1.5 py-0.5 rounded uppercase tracking-wider">HC</span>}
                      {c.profileRating === 'Standard Duty' && <span className="text-[9px] font-bold text-amber-700 bg-amber-50 border border-amber-100 px-1.5 py-0.5 rounded uppercase tracking-wider">SD</span>}
                      {c.profileRating === 'Eco Rating' && <span className="text-[9px] font-bold text-rose-700 bg-rose-50 border border-rose-100 px-1.5 py-0.5 rounded uppercase tracking-wider">ER</span>}
                    </div>
                    <div className="flex flex-col gap-0.5 mt-0.5">
                      <span className="text-[11px] text-slate-500 font-medium">+91 {c.phone.replace('+91', '').trim()}</span>
                    </div>
                  </div>
                </div>

                {/* Column 2: Last Purchased On */}
                <div className="hidden md:block md:col-span-2 text-center">
                  <span className="text-xs font-bold text-slate-700 block leading-tight">{lastPurchasedDate}</span>
                </div>

                {/* Column 3: Billing Amount */}
                <div className="hidden md:block md:col-span-2 text-center">
                  <span className="text-xs font-bold text-slate-800 block font-mono leading-tight">₹{billingAmount.toLocaleString()}</span>
                  <span className="text-[9px] text-slate-400 block leading-tight mt-1">Total Billed</span>
                </div>

                {/* Column 4: Payment Received */}
                <div className="col-span-4 md:col-span-2 text-center">
                  <span className="text-xs font-extrabold text-slate-800 block font-mono">₹{paymentReceived.toLocaleString()}</span>
                  {!isNotEqual ? (
                    <span className="text-[9px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-100 inline-block mt-1 leading-none">
                      Fully Settled
                    </span>
                  ) : (
                    <span className="text-[9px] font-bold text-rose-600 bg-rose-50 px-2 py-0.5 rounded border border-rose-100 inline-block mt-1 leading-none">
                      Due: ₹{pendingDue.toLocaleString()}
                    </span>
                  )}
                </div>

                {/* Column 5: Actions Buttons Grid */}
                <div className="col-span-4 md:col-span-3 flex justify-center items-center" onClick={(e) => e.stopPropagation()}>
                  <div className="grid grid-cols-2 gap-3 w-full max-w-[220px]">
                    {isNotEqual ? (
                      <>
                        {/* Nudge */}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedCustomerId(c.id);
                            setNudgeModalCustomer(c);
                          }}
                          className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FFF9EB] hover:bg-[#FFF4D4] border border-[#FFE0A3] text-[#B25E00] text-xs font-bold transition-all shadow-sm w-full"
                        >
                          <MessageSquareCode size={14} className="text-[#B25E00] shrink-0" />
                          <span className="truncate">Nudge</span>
                        </button>

                        {/* Settle */}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedCustomerId(c.id);
                            setNudgeModalCustomer(c);
                          }}
                          className="flex items-center justify-center px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-all shadow-sm w-full"
                        >
                          <span className="truncate">Settle Amount</span>
                        </button>
                      </>
                    ) : (
                      <>
                        {/* Edit */}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleStartEdit(c);
                          }}
                          className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold transition-all shadow-sm w-full"
                        >
                          <Pencil size={13} className="shrink-0" />
                          <span className="truncate">Edit</span>
                        </button>
                        {/* Delete */}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteCustomer(c.id);
                          }}
                          className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold transition-all shadow-sm w-full"
                        >
                          <Trash2 size={13} className="shrink-0" />
                          <span className="truncate">Delete</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>

              </div>
            );
          })}
        </div>
      </div>

      {/* Nudge & Settle Modal */}
      {nudgeModalCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-lg w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="px-6 py-5 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-800">Nudge & Settle: {nudgeModalCustomer.name}</h3>
              <button onClick={handleCloseNudgeModal} className="text-slate-400 hover:text-slate-600">
                <Plus className="rotate-45" size={20} />
              </button>
            </div>

            {/* Content */}
            <div className="px-6 pb-6 space-y-5">
              {nudgeModalCustomer && (nudgeModalCustomer.pendingDue || 0) > 0 ? (
                <>
                  {/* Current Balance Banner */}
                  <div className="bg-rose-50/50 border border-rose-100 rounded-2xl p-4 flex justify-between items-center">
                    <div>
                      <span className="text-[10px] text-rose-500 font-bold uppercase tracking-wider block mb-1">Total Outstanding Balance</span>
                      <span className="text-3xl font-black text-rose-600 font-mono">₹{(nudgeModalCustomer.pendingDue || 0).toLocaleString()}</span>
                    </div>
                    <div className="h-8 w-8 bg-white border border-rose-200 text-rose-500 rounded-full flex items-center justify-center shrink-0 shadow-sm">
                      <AlertCircle size={16} />
                    </div>
                  </div>

                  {/* WhatsApp Draft Box */}
                  <div className="border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
                    <div className="flex justify-between items-center p-4 pb-2 bg-white">
                      <label className="text-xs font-bold text-slate-700">WhatsApp Nudge Draft Message</label>
                      <span className="text-[11px] text-slate-400 font-semibold">+91 {nudgeModalCustomer.phone.replace('+91', '').trim()}</span>
                    </div>
                    <textarea
                      value={whatsappMessage}
                      onChange={(e) => setWhatsappMessage(e.target.value)}
                      rows={4}
                      className="w-full px-4 py-2 text-[13px] bg-white focus:outline-none resize-none text-slate-600 leading-relaxed"
                    />
                    <div className="p-4 pt-2 bg-white space-y-2">
                      <button
                        onClick={handleSendNudgeDirect}
                        disabled={isSendingNudge}
                        className="w-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold py-3 rounded-xl flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <MessageSquareCode size={18} />
                        {isSendingNudge ? "Dispatching via WhatsApp Gateway..." : "Send Instant WhatsApp (Background Gateway)"}
                      </button>
                      <a
                        href={`https://wa.me/${nudgeModalCustomer.phone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(whatsappMessage)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold py-2 rounded-xl flex items-center justify-center gap-2 transition-colors"
                      >
                        <span>Open in WhatsApp Web (Manual fallback)</span>
                      </a>
                    </div>
                  </div>

                  {/* Settle Outstanding Portion */}
                  <div className="space-y-2 pt-2">
                    <label className="text-xs font-bold text-slate-700">Settle Outstanding (Full or Portion Payment)</label>
                    <div className="flex gap-3">
                      <div className="relative flex-1">
                        <span className="absolute left-4 top-2.5 text-slate-400 text-sm font-bold font-mono">₹</span>
                        <input
                          type="number"
                          value={settleAmount}
                          onChange={(e) => setSettleAmount(e.target.value)}
                          className="w-full pl-8 pr-4 py-2.5 text-sm font-bold bg-white border border-slate-200 rounded-xl font-mono text-slate-800 focus:outline-none focus:border-blue-500 shadow-sm"
                          max={nudgeModalCustomer.pendingDue || 0}
                        />
                      </div>
                      <button onClick={handleSettlePortion} className="bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold px-6 py-2.5 rounded-xl shrink-0 shadow-sm transition-colors">
                        Settle Portion
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="text-center py-10 space-y-3">
                  <div className="mx-auto h-16 w-16 rounded-full bg-emerald-50 text-emerald-500 flex items-center justify-center">
                    <CheckCircle2 size={32} />
                  </div>
                  <h4 className="text-base font-bold text-slate-900">All Settled!</h4>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Customer Profile & Purchase Ledgers Modal (Opens on Customer Click) */}
      {ledgerModalCustomer && (() => {
        const modalCustomerInvoices = invoices.filter(inv => inv.customerId === ledgerModalCustomer.id);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
            <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
              {/* Header */}
              <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <h3 className="text-sm font-bold text-slate-900 truncate">Customer Detail: {ledgerModalCustomer.name}</h3>
                <div className="flex items-center gap-1.5 ml-2">
                  <button onClick={() => { handleStartEdit(ledgerModalCustomer); handleCloseLedgerModal(); }} className="p-2 border border-blue-200 bg-blue-50 text-blue-700 rounded-lg hover:bg-blue-100 transition-colors">
                    <Pencil size={14} />
                  </button>
                  <button onClick={() => handleDeleteCustomer(ledgerModalCustomer.id)} className="p-2 border border-rose-200 bg-rose-50 text-rose-700 rounded-lg hover:bg-rose-100 transition-colors">
                    <Trash2 size={14} />
                  </button>
                  <button onClick={handleCloseLedgerModal} className="text-slate-400 hover:text-slate-600 p-2 rounded-lg">
                    <Plus className="rotate-45" size={20} />
                  </button>
                </div>
              </div>

              {/* Scrollable Content */}
              <div className="p-6 overflow-y-auto space-y-6">
                {/* Profile Information Block */}
                <div className="bg-slate-50 border border-slate-200/60 rounded-2xl p-5 space-y-4">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block border-b border-slate-200 pb-2">Profile Information</span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-4 text-sm">
                    <div>
                      <span className="text-[10px] text-slate-400 font-bold block mb-1 uppercase">Primary Phone</span>
                      <span className="font-semibold text-slate-800 flex items-center gap-1.5">
                        <Phone size={14} className="text-slate-400" />
                        {ledgerModalCustomer.phone}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 font-bold block mb-1 uppercase">Email Address</span>
                      <span className="font-semibold text-slate-800 flex items-center gap-1.5 truncate">
                        <Mail size={14} className="text-slate-400" />
                        {ledgerModalCustomer.email || 'n/a'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Ledger Invoice Records */}
                <div className="space-y-3">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Purchase Ledgers ({modalCustomerInvoices.length})</span>
                  {modalCustomerInvoices.length === 0 ? (
                    <div className="text-center py-8 text-slate-400 text-sm">No invoices generated yet</div>
                  ) : (
                    <div className="space-y-3 max-h-[220px] overflow-y-auto pr-2">
                      {modalCustomerInvoices.map(inv => (
                        <div key={inv.id} className="bg-white border border-slate-200 shadow-sm rounded-xl p-4 flex items-center justify-between text-sm">
                          <div className="flex items-center gap-3">
                            <div className="p-2 bg-slate-50 rounded-lg">
                              <FileText className="text-slate-400" size={18} />
                            </div>
                            <div>
                              <div className="font-bold text-slate-800">{inv.id}</div>
                              <div className="text-xs font-semibold text-slate-400">{new Date(inv.date).toLocaleDateString()}</div>
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="font-bold text-slate-800 font-mono text-base">₹{inv.grandTotal.toLocaleString()}</div>
                            <span className={`text-[10px] font-bold uppercase tracking-wider ${inv.paymentStatus === 'Paid' ? 'text-emerald-600' : 'text-amber-600'}`}>{inv.paymentStatus}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* [ADD / EDIT CUSTOMER DIALOG MODAL] */}
      {isFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <div className="bg-white rounded-3xl shadow-2xl max-w-[550px] w-full max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="px-7 py-5 flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-600 flex items-center gap-2 uppercase tracking-wider">
                <div className="w-2.5 h-2.5 rounded-full bg-blue-500 shadow-sm"></div>
                {editingCustomer ? 'Edit Customer Profile Form' : 'Customer Profile Form'}
              </h3>
              <button onClick={() => setIsFormOpen(false)} className="text-slate-400 hover:text-slate-600 transition-colors">
                <Plus className="rotate-45" size={22} />
              </button>
            </div>

            {/* Scrollable Form Fields */}
            <form onSubmit={handleSaveCustomer} className="px-7 pb-7 overflow-y-auto space-y-6">
              {/* Customer Type Toggle */}
              <div>
                <label className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider mb-2">Customer Type</label>
                <div className="flex gap-3">
                  <button 
                    type="button"
                    onClick={() => setFormData(prev => ({ ...prev, customerType: 'Individual', salutation: 'Mr.', gstTreatment: 'Consumer' }))}
                    className={`flex-1 py-2.5 text-sm font-bold rounded-xl border-2 transition-all ${formData.customerType === 'Individual' ? 'border-blue-500 bg-blue-50 text-blue-700 shadow-sm' : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300'}`}
                  >
                    Individual
                  </button>
                  <button 
                    type="button"
                    onClick={() => setFormData(prev => ({ ...prev, customerType: 'Company', salutation: 'None', gstTreatment: 'Registered Business' }))}
                    className={`flex-1 py-2.5 text-sm font-bold rounded-xl border-2 transition-all ${formData.customerType === 'Company' ? 'border-blue-500 bg-blue-50 text-blue-700 shadow-sm' : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300'}`}
                  >
                    Company
                  </button>
                </div>
              </div>

              {/* Name Row */}
              <div className="flex gap-4">
                <div className="w-1/4">
                  <label className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider mb-2">Salutation</label>
                  <select 
                    value={formData.salutation}
                    onChange={(e) => setFormData(prev => ({ ...prev, salutation: e.target.value }))}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm font-bold text-slate-700 focus:outline-none focus:border-blue-500 focus:bg-white transition-colors"
                  >
                    <option value="None">None</option>
                    <option value="Mr.">Mr.</option>
                    <option value="Ms.">Ms.</option>
                    <option value="Mrs.">Mrs.</option>
                    <option value="Miss.">Miss.</option>
                    <option value="Dr.">Dr.</option>
                  </select>
                </div>
                <div className="flex-1">
                  <label className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider mb-2">
                    {formData.customerType === 'Company' ? 'Company Name' : 'Full Name (Alphabets Only)'} <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => {
                      const lettersOnly = e.target.value.replace(/[^a-zA-Z\s]/g, '');
                      setFormData(prev => ({ ...prev, name: lettersOnly }));
                    }}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm font-bold text-slate-700 focus:outline-none focus:border-blue-500 focus:bg-white transition-colors"
                    placeholder={formData.customerType === 'Company' ? 'e.g. Acme Solar Solutions' : 'e.g. Anand Kumar'}
                  />
                </div>
              </div>

              {/* Contact Row */}
              <div className="flex gap-4">
                <div className="flex-1">
                  <label className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider mb-2">
                    WhatsApp Mobile (10 Digits Only) <span className="text-rose-500">*</span>
                  </label>
                  <div className="flex">
                    <span className="inline-flex items-center px-4 rounded-l-xl border border-r-0 border-slate-200 bg-slate-100 text-slate-500 text-sm font-bold">
                      +91
                    </span>
                    <input
                      type="tel"
                      inputMode="numeric"
                      pattern="[0-9]{10}"
                      maxLength={10}
                      required
                      value={formData.phone}
                      onChange={(e) => {
                        const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 10);
                        setFormData(prev => ({ ...prev, phone: digitsOnly }));
                      }}
                      className="w-full bg-slate-50 border border-slate-200 rounded-r-xl p-3 text-sm font-bold font-mono text-slate-700 focus:outline-none focus:border-blue-500 focus:bg-white transition-colors"
                      placeholder="9876543210"
                    />
                  </div>
                </div>
                <div className="flex-1">
                  <label className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider mb-2">Contact Email</label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => {
                      const cleanEmail = e.target.value.replace(/\s/g, '');
                      setFormData(prev => ({ ...prev, email: cleanEmail }));
                    }}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm font-bold text-slate-700 focus:outline-none focus:border-blue-500 focus:bg-white transition-colors"
                    placeholder="e.g. anand@kumarcorp.com"
                  />
                </div>
              </div>

              {/* Address & GST Status */}
              <div className="bg-slate-50 border border-slate-100 rounded-2xl p-5 space-y-5">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                  {formData.customerType === 'Company' ? 'Company Address & GST Status' : 'Home Address & GST Status'}
                </span>
                
                <div>
                  <label className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider mb-2">
                    {formData.customerType === 'Company' ? 'Office Address' : 'Home Address'}
                  </label>
                  <input
                    type="text"
                    value={formData.address}
                    onChange={(e) => setFormData(prev => ({ ...prev, address: e.target.value }))}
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
                      value={formData.pincode}
                      onChange={(e) => {
                        const cleanPin = e.target.value.replace(/\D/g, '').slice(0, 6);
                        setFormData(prev => ({ ...prev, pincode: cleanPin }));
                      }}
                      className="w-full bg-white border border-slate-200 rounded-xl p-3 text-sm font-mono font-bold text-slate-700 focus:outline-none focus:border-blue-500 transition-colors shadow-sm"
                      placeholder="e.g. 411001"
                    />
                  </div>
                  <div className="flex-1">
                    <label className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider mb-2">Landmark</label>
                    <input
                      type="text"
                      value={formData.landmark}
                      onChange={(e) => setFormData(prev => ({ ...prev, landmark: e.target.value }))}
                      className="w-full bg-white border border-slate-200 rounded-xl p-3 text-sm font-bold text-slate-700 focus:outline-none focus:border-blue-500 transition-colors shadow-sm"
                      placeholder="e.g. Near Apollo Hospital"
                    />
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-4">
                  <div className="flex-1">
                    <label className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider mb-2">GST Treatment</label>
                    <select
                      value={formData.gstTreatment}
                      onChange={(e) => setFormData(prev => ({ ...prev, gstTreatment: e.target.value }))}
                      className="w-full bg-white border border-slate-200 rounded-xl p-3 text-sm font-bold text-slate-700 focus:outline-none focus:border-blue-500 transition-colors shadow-sm"
                    >
                      {formData.customerType === 'Company' ? (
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
                  <div className="flex-1">
                    <label className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider mb-2">
                      GSTIN Number
                    </label>
                    <input
                      type="text"
                      value={formData.gstin}
                      onChange={(e) => {
                        setFormData(prev => ({ ...prev, gstin: e.target.value.toUpperCase() }));
                      }}
                      className="w-full bg-white border border-slate-200 rounded-xl p-3 text-sm font-mono font-bold text-slate-700 uppercase focus:outline-none focus:border-blue-500 transition-colors shadow-sm disabled:bg-slate-100 disabled:text-slate-400"
                      placeholder="e.g. 27ASIPP2128C1ZY"
                      disabled={formData.gstTreatment === 'Unregistered Business'}
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider mb-2">
                    Vehicle Number
                  </label>
                  <input
                    type="text"
                    maxLength={15}
                    value={formData.vehicleNumber}
                    onChange={(e) => {
                      const upperVal = e.target.value.toUpperCase().replace(/[^A-Z0-9\s-]/g, '').slice(0, 15);
                      setFormData(prev => ({ ...prev, vehicleNumber: upperVal }));
                    }}
                    className="w-full bg-white border border-slate-200 rounded-xl p-3 text-sm font-mono font-bold text-slate-700 uppercase focus:outline-none focus:border-blue-500 transition-colors shadow-sm"
                    placeholder="e.g. MH 12 AB 1234"
                  />
                </div>
              </div>

              {/* Customer Class */}
              <div>
                <label className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider mb-2">Customer Class</label>
                <div className="flex gap-3">
                  <button 
                    type="button"
                    onClick={() => setFormData(prev => ({ ...prev, profileRating: 'High Capacity' }))}
                    className={`flex-1 py-3 text-sm font-bold rounded-xl border-2 transition-all ${formData.profileRating === 'High Capacity' ? 'border-emerald-500 bg-white text-emerald-700 shadow-sm' : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300'}`}
                  >
                    High Capacity
                  </button>
                  <button 
                    type="button"
                    onClick={() => setFormData(prev => ({ ...prev, profileRating: 'Standard Duty' }))}
                    className={`flex-1 py-3 text-sm font-bold rounded-xl border-2 transition-all ${formData.profileRating === 'Standard Duty' ? 'border-amber-500 bg-white text-amber-700 shadow-sm' : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300'}`}
                  >
                    Standard Duty
                  </button>
                  <button 
                    type="button"
                    onClick={() => setFormData(prev => ({ ...prev, profileRating: 'Eco Rating' }))}
                    className={`flex-1 py-3 text-sm font-bold rounded-xl border-2 transition-all ${formData.profileRating === 'Eco Rating' ? 'border-rose-500 bg-white text-rose-700 shadow-sm' : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300'}`}
                  >
                    Eco Rating
                  </button>
                </div>
              </div>

              {/* Remarks */}
              <div>
                <label className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider mb-2">Remarks</label>
                <textarea
                  value={formData.remarks}
                  onChange={(e) => setFormData(prev => ({ ...prev, remarks: e.target.value }))}
                  rows={2}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-4 text-sm font-semibold focus:outline-none focus:border-blue-500 resize-none placeholder-slate-400 text-slate-700 transition-colors focus:bg-white"
                  placeholder="Enter custom remarks regarding this profile..."
                />
              </div>

              {/* Form Actions */}
              <div className="flex gap-4 pt-4 w-full">
                <button type="button" onClick={() => setIsFormOpen(false)} className="px-8 py-3 bg-slate-50 hover:bg-slate-100 rounded-3xl text-sm font-bold text-slate-600 transition-colors">
                  Cancel
                </button>
                <button type="submit" className="flex-1 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-3xl text-sm font-bold transition-colors flex items-center justify-center gap-2 shadow-md">
                  <CheckCircle2 size={18} />
                  Save Customer Details
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk WhatsApp Modal */}
      {isBulkWhatsappOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden border border-slate-200">
            <div className="bg-emerald-50 px-6 py-4 border-b border-emerald-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-emerald-800 flex items-center gap-2">
                <MessageCircle size={18} className="text-emerald-600" /> Bulk WhatsApp Alert
              </h3>
              <button 
                onClick={() => setIsBulkWhatsappOpen(false)}
                className="text-emerald-400 hover:text-emerald-600 transition-colors font-bold"
              >
                ✕
              </button>
            </div>
            
            <div className="p-6 space-y-6">
              <div>
                <label className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider mb-2">Target Customer Group</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => toggleWhatsappGroup('all')}
                    className={`py-2.5 text-xs font-bold rounded-xl border transition-all ${bulkWhatsappGroups.includes('all') ? 'bg-blue-50 border-blue-500 text-blue-700 shadow-sm' : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100'}`}
                  >
                    All Customers
                  </button>
                  <button
                    onClick={() => toggleWhatsappGroup('High Capacity')}
                    className={`py-2.5 text-xs font-bold rounded-xl border transition-all ${bulkWhatsappGroups.includes('High Capacity') ? 'bg-emerald-50 border-emerald-500 text-emerald-700 shadow-sm' : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100'}`}
                  >
                    High Capacity (HC)
                  </button>
                  <button
                    onClick={() => toggleWhatsappGroup('Standard Duty')}
                    className={`py-2.5 text-xs font-bold rounded-xl border transition-all ${bulkWhatsappGroups.includes('Standard Duty') ? 'bg-amber-50 border-amber-500 text-amber-700 shadow-sm' : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100'}`}
                  >
                    Standard Duty (SD)
                  </button>
                  <button
                    onClick={() => toggleWhatsappGroup('Eco Rating')}
                    className={`py-2.5 text-xs font-bold rounded-xl border transition-all ${bulkWhatsappGroups.includes('Eco Rating') ? 'bg-rose-50 border-rose-500 text-rose-700 shadow-sm' : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100'}`}
                  >
                    Eco Rating (ER)
                  </button>
                </div>
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-500 block uppercase tracking-wider mb-2">Message</label>
                <textarea
                  value={bulkWhatsappMessage}
                  onChange={(e) => setBulkWhatsappMessage(e.target.value)}
                  rows={4}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-4 text-sm font-semibold focus:outline-none focus:border-emerald-500 resize-none placeholder-slate-400 text-slate-700 transition-colors focus:bg-white"
                  placeholder="Type your promotional offer or alert message here..."
                />
              </div>
              
              <div className="bg-blue-50 p-4 rounded-xl border border-blue-200 flex gap-3">
                <AlertCircle className="text-blue-500 shrink-0" size={18} />
                <p className="text-[11px] font-medium text-blue-800 leading-relaxed">
                  <strong>Note:</strong> Messages will be dispatched automatically via the background API. You do not need to manually click send for each customer.
                </p>
              </div>

              <div className="flex gap-4 pt-2">
                <button 
                  onClick={() => setIsBulkWhatsappOpen(false)} 
                  className="px-6 py-3 bg-slate-50 hover:bg-slate-100 rounded-2xl text-sm font-bold text-slate-600 transition-colors"
                >
                  Cancel
                </button>
                <button 
                  onClick={handleSendBulkWhatsapp}
                  disabled={isSendingBulk}
                  className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl text-sm font-bold transition-colors flex items-center justify-center gap-2 shadow-md disabled:opacity-70"
                >
                  {isSendingBulk ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>{bulkSendProgress || "Sending via WhatsApp..."}</span>
                    </>
                  ) : (
                    <>
                      <MessageCircle size={18} />
                      Send to {bulkWhatsappGroups.includes('all') ? 'All' : bulkWhatsappGroups.join(' & ')}
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
