import React, { useState, useRef, useEffect } from 'react';
import { Search, Plus, Printer, Download, Share2, Loader2, ArrowLeft } from 'lucide-react';
import InvoicePrintTemplate from './InvoicePrintTemplate';
import { Invoice, BusinessProfile, Customer } from '../types';
import { numberToWords } from '../utils/numberToWords';
import { toJpeg } from 'html-to-image';
import jsPDF from 'jspdf';
import { sendInvoiceViaWhatsApp, formatInvoiceWhatsAppMessage } from '../utils/whatsapp';

interface InvoiceListProps {
  invoices: Invoice[];
  customers: Customer[];
  businessProfile: BusinessProfile;
  onCreateInvoice: () => void;
  onCreateQuotation?: () => void;
  onUpdateInvoice?: (invoice: Invoice) => void;
  onEditInvoice?: (invoice: Invoice) => void;
}

export default function InvoiceList({ invoices, customers, businessProfile, onCreateInvoice, onCreateQuotation, onUpdateInvoice, onEditInvoice }: InvoiceListProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'All' | 'Invoice' | 'Quotation'>('All');
  const [filterBranch, setFilterBranch] = useState<'All' | 'Branch 1' | 'Branch 2'>('All');
  
  const getCreatedTimestamp = (inv: Invoice): number => {
    const idMatch = String(inv.id || '').match(/(\d{10,})$/);
    return idMatch ? parseInt(idMatch[1], 10) : 0;
  };

  const getTrailingSeq = (invoiceNo?: string): number => {
    const m = String(invoiceNo || '').match(/(\d+)$/);
    return m ? parseInt(m[1], 10) : 0;
  };

  // Sort invoices: most recent date & latest created bill on top, oldest at bottom
  const sortedInvoices = invoices
    .map((inv, idx) => ({ inv, idx }))
    .sort((a, b) => {
      const dateDiff = new Date(b.inv.date).getTime() - new Date(a.inv.date).getTime();
      if (dateDiff !== 0) return dateDiff;

      const tsDiff = getCreatedTimestamp(b.inv) - getCreatedTimestamp(a.inv);
      if (tsDiff !== 0) return tsDiff;

      const seqDiff = getTrailingSeq(b.inv.invoiceNo) - getTrailingSeq(a.inv.invoiceNo);
      if (seqDiff !== 0) return seqDiff;

      return b.idx - a.idx;
    })
    .map(({ inv }) => inv);
  
  const filteredInvoices = sortedInvoices.filter(inv => {
    const isQuotation = inv.type === 'Quotation' || (inv.invoiceNo && inv.invoiceNo.startsWith('QUO'));
    if (filterType === 'Invoice' && isQuotation) return false;
    if (filterType === 'Quotation' && !isQuotation) return false;

    if (filterBranch !== 'All') {
      const b = inv.shopBranch || 'Branch 1';
      if (b !== filterBranch) return false;
    }

    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const matchNo = inv.invoiceNo.toLowerCase().includes(q);
      const matchCust = inv.customerName.toLowerCase().includes(q);
      const matchBranch = (inv.shopBranch || 'Branch 1').toLowerCase().includes(q);
      return matchNo || matchCust || matchBranch;
    }
    return true;
  });

  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(filteredInvoices[0] || null);
  const receiptRef = useRef<HTMLDivElement>(null);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

  useEffect(() => {
    if (!selectedInvoice && filteredInvoices.length > 0) {
      setSelectedInvoice(filteredInvoices[0]);
    } else if (selectedInvoice) {
      const updated = invoices.find(i => i.id === selectedInvoice.id);
      if (updated && updated !== selectedInvoice) {
        setSelectedInvoice(updated);
      }
    }
  }, [invoices, filteredInvoices.length]);

  const selectedCustomer = selectedInvoice ? customers.find(c => c.id === selectedInvoice.customerId) : null;

  const getStatusColor = (status: Invoice["paymentStatus"]) => {
    switch (status) {
      case "Paid": return "bg-emerald-100 text-emerald-700 border-emerald-200";
      case "Partial": return "bg-amber-100 text-amber-700 border-amber-200";
      case "Unpaid": return "bg-rose-100 text-rose-700 border-rose-200";
      default: return "bg-slate-100 text-slate-700 border-slate-200";
    }
  };

  const handleWhatsAppShare = async () => {
    if (!selectedInvoice || !receiptRef.current) return;

    // Validate customer mobile number
    let rawPhone = (selectedInvoice.customerPhone || "").trim();
    let digits = rawPhone.replace(/\D/g, "");
    if (digits.startsWith("0") && digits.length === 11) digits = digits.slice(1);

    if (!digits || digits.length < 10 || digits === "9999999999") {
      const prompted = prompt(
        "Customer WhatsApp mobile number is missing or invalid.\nPlease enter a valid 10-digit mobile number:",
        digits.length >= 10 ? digits.slice(-10) : ""
      );
      if (!prompted) {
        alert("WhatsApp sharing cancelled: A valid 10-digit customer mobile number is required.");
        return;
      }
      digits = prompted.replace(/\D/g, "");
      if (digits.startsWith("0") && digits.length === 11) digits = digits.slice(1);
      if (digits.length < 10) {
        alert("Invalid mobile number. Minimum 10 digits required for WhatsApp.");
        return;
      }
    }

    // Ensure country code is present (e.g. 91)
    let cleanPhoneWithCode = digits;
    if (digits.length === 10) {
      cleanPhoneWithCode = "91" + digits;
    }
    
    setIsGeneratingPdf(true);
    try {
      // 1. Generate PDF
      const el = receiptRef.current;
      const width = Math.max(el.scrollWidth, 794); // Force minimum A4 width
      const height = el.scrollHeight;

      // Temporary fix for html-to-image clipping bug inside scrollable/hidden parents
      const originalStyles: { el: HTMLElement, overflow: string }[] = [];
      let currentParent = el.parentElement;
      while (currentParent && currentParent !== document.body) {
        const computed = window.getComputedStyle(currentParent);
        if (computed.overflow !== 'visible' || computed.overflowX !== 'visible' || computed.overflowY !== 'visible') {
          originalStyles.push({ el: currentParent, overflow: currentParent.style.overflow });
          currentParent.style.overflow = 'visible';
        }
        currentParent = currentParent.parentElement;
      }

      // Use toJpeg to massively reduce file size to ~200KB (instead of 15MB with PNG)
      // and natively support all modern CSS like oklch which html2canvas crashes on.
      const dataUrl = await toJpeg(el, { 
        cacheBust: true, 
        pixelRatio: 1.5,
        quality: 0.8,
        width: width,
        height: height,
        style: {
          transform: 'scale(1)',
          transformOrigin: 'top left',
          width: `${width}px`,
          height: `${height}px`,
          margin: '0',
          position: 'absolute',
          left: '0',
          top: '0'
        }
      });

      // Restore original parent overflow styles
      originalStyles.forEach(({ el, overflow }) => {
        el.style.overflow = overflow;
      });
      
      const pdf = new jsPDF('p', 'mm', 'a4');
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = (height * pdfWidth) / width;
      
      pdf.addImage(dataUrl, 'JPEG', 0, 0, pdfWidth, pdfHeight);
      const isQuo = selectedInvoice.type === 'Quotation' || (selectedInvoice.invoiceNo && selectedInvoice.invoiceNo.startsWith('QUO'));
      const fileName = `${isQuo ? 'Quotation' : 'Invoice'}_${selectedInvoice.invoiceNo}.pdf`;

      // Generate message from template or helper
      const msg = formatInvoiceWhatsAppMessage(selectedInvoice, businessProfile);

      // OPENWA DIRECT DISPATCH (Works even if customer contact is not saved in phone)
      try {
        const base64Pdf = pdf.output('datauristring');
        const success = await sendInvoiceViaWhatsApp(
          cleanPhoneWithCode, 
          base64Pdf, 
          fileName, 
          msg, 
          selectedInvoice.invoiceNo
        );
        if (success) {
          alert(`✅ ${isQuo ? 'Quotation' : 'Invoice'} ${selectedInvoice.invoiceNo} successfully generated and delivered directly to customer (+${cleanPhoneWithCode}) via WhatsApp!`);
          return;
        } else {
          console.warn('OpenWA direct send returned false, falling back to Web Share / wa.me link...');
        }
      } catch (err) {
        console.error('OpenWA integration error:', err);
      }

      // Try modern Web Share API first (Works on Mobile & Windows if WhatsApp Desktop is installed)
      const blob = pdf.output('blob');
      const file = new File([blob], fileName, { type: 'application/pdf' });

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({
            title: fileName,
            text: msg,
            files: [file]
          });
          return; // Successfully shared via native popup!
        } catch (shareError) {
          console.log('User cancelled or share failed, falling back to manual...', shareError);
        }
      }

      // FALLBACK for Desktop Browsers (Chrome/Edge using WhatsApp Web)
      // Browsers physically block websites from attaching files to external URLs like WhatsApp Web.
      pdf.save(fileName);

      alert(`⚠️ BROWSER SECURITY NOTICE\n\n1. The PDF has just been DOWNLOADED to your PC.\n2. Click OK to open WhatsApp Web directly with +${cleanPhoneWithCode} (no contact save needed).\n3. Drag-and-drop the downloaded PDF into the chat window.`);

      const encodedMsg = encodeURIComponent(msg);
      window.open(`https://wa.me/${cleanPhoneWithCode}?text=${encodedMsg}`, '_blank');
      
    } catch (error: any) {
      console.error('Error generating PDF:', error);
      alert('Failed to generate PDF for sharing. Error: ' + (error?.message || error));
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  return (
    <div className="h-full flex flex-col space-y-4 md:space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-col lg:flex-row lg:justify-between lg:items-center gap-3 print:hidden">
        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2.5 sm:gap-3 flex-1 min-w-0">
          <select 
            value={filterType}
            onChange={(e) => setFilterType(e.target.value as 'All' | 'Invoice' | 'Quotation')}
            className="w-full sm:w-auto px-3 sm:px-4 py-2.5 bg-white border border-slate-200 rounded-full text-xs sm:text-sm font-medium focus:outline-none focus:border-blue-500 shadow-sm"
          >
            <option value="All">All Documents</option>
            <option value="Invoice">Invoices</option>
            <option value="Quotation">Quotations</option>
          </select>

          <select 
            value={filterBranch}
            onChange={(e) => setFilterBranch(e.target.value as 'All' | 'Branch 1' | 'Branch 2')}
            className="w-full sm:w-auto px-3 sm:px-4 py-2.5 bg-white border border-slate-200 rounded-full text-xs sm:text-sm font-medium focus:outline-none focus:border-blue-500 shadow-sm"
          >
            <option value="All">All Branches</option>
            <option value="Branch 1">Branch 1</option>
            <option value="Branch 2">Branch 2</option>
          </select>

          <div className="relative col-span-2 sm:col-span-1 w-full sm:max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
            <input
              type="text"
              placeholder="Search by number, customer, branch..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2.5 bg-white border border-slate-200 rounded-full text-xs sm:text-sm font-medium focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all shadow-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-2.5 sm:gap-3 shrink-0">
          {onCreateQuotation && (
            <button
              onClick={onCreateQuotation}
              className="flex items-center justify-center gap-1.5 sm:gap-2 bg-slate-800 hover:bg-slate-900 text-white px-4 sm:px-6 py-2.5 rounded-full font-bold text-xs sm:text-sm whitespace-nowrap transition-all shadow-sm cursor-pointer"
            >
              <Plus size={16} />
              <span>Create Quotation</span>
            </button>
          )}
          <button
            onClick={onCreateInvoice}
            className="flex items-center justify-center gap-1.5 sm:gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 sm:px-6 py-2.5 rounded-full font-bold text-xs sm:text-sm whitespace-nowrap transition-all shadow-sm cursor-pointer"
          >
            <Plus size={16} />
            <span>Create Invoice</span>
          </button>
        </div>
      </div>

      <div className="flex flex-col md:flex-row flex-1 gap-4 md:gap-6 min-h-0 print:block print:w-full print:h-auto print:overflow-visible">
        {/* Left Column: Invoices List (full width on mobile when no invoice selected) */}
        <div className={`${selectedInvoice ? 'hidden md:flex' : 'flex'} w-full md:w-[320px] lg:w-[380px] flex-col bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden md:flex-shrink-0 print:hidden`}>
          <div className="p-4 md:p-5 border-b border-slate-100">
            <h3 className="text-[11px] font-extrabold text-slate-400 uppercase tracking-widest">Invoices List ({filteredInvoices.length})</h3>
          </div>
          
          <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-3">
            {filteredInvoices.map((inv) => {
              const isSelected = selectedInvoice?.id === inv.id;
              return (
                <div
                  key={inv.id}
                  onClick={() => setSelectedInvoice(inv)}
                  className={`cursor-pointer rounded-2xl p-4 border-2 transition-all ${
                    isSelected 
                      ? 'border-blue-500 bg-blue-50/30 shadow-md' 
                      : 'border-slate-100 bg-white hover:border-slate-200 hover:shadow-sm'
                  }`}
                >
                  <div className="flex justify-between items-start gap-2 mb-2">
                    <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                      <span className="font-bold text-slate-800 text-sm tracking-tight">{inv.invoiceNo}</span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-extrabold bg-blue-50 text-blue-700 border border-blue-200">
                        {inv.shopBranch || "Branch 1"}
                      </span>
                    </div>
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${getStatusColor(inv.paymentStatus)}`}>
                      {inv.paymentStatus}
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-slate-500 mb-3 truncate">
                    {inv.customerName}
                  </div>
                  <div className="flex justify-between items-end">
                    <span className="text-xs font-semibold text-slate-400">
                      {new Date(inv.date).toISOString().split('T')[0]}
                    </span>
                    <span className="text-base font-bold font-mono text-slate-800">
                      ₹{inv.grandTotal.toLocaleString()}
                    </span>
                  </div>
                </div>
              );
            })}
            
            {filteredInvoices.length === 0 && (
              <div className="text-center py-10 px-4 text-slate-400 text-sm font-medium">
                No invoices found.
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Document Preview (full width on mobile when selected, hidden on mobile when empty) */}
        <div className={`${selectedInvoice ? 'flex' : 'hidden md:flex'} flex-1 flex-col bg-slate-50 border border-slate-200 rounded-2xl shadow-sm overflow-hidden relative min-w-0 print:border-none print:shadow-none print:bg-white print:overflow-visible print:block print:w-full print:h-auto`}>
          {selectedInvoice ? (
            <div className="flex flex-col md:absolute md:inset-0 overflow-y-auto overflow-x-auto print:static print:overflow-visible print:block print:w-full print:h-auto">
              <div className="md:hidden px-3 py-2.5 bg-white border-b border-slate-200 flex items-center shrink-0 print:hidden">
                <button
                  onClick={() => setSelectedInvoice(null)}
                  className="flex items-center gap-1.5 text-xs font-bold text-slate-700 hover:text-blue-600 cursor-pointer"
                >
                  <ArrowLeft size={15} />
                  <span>Back to Invoices List</span>
                </button>
              </div>
              <InvoicePrintTemplate 
                invoice={selectedInvoice} 
                customer={selectedCustomer || undefined}
                contentRef={receiptRef as React.Ref<HTMLElement>} 
                onShareWhatsApp={handleWhatsAppShare}
                isSharing={isGeneratingPdf}
                businessProfile={businessProfile}
                onClose={() => setSelectedInvoice(null)}
                onSaveInvoice={async (updated) => {
                  setSelectedInvoice(updated);
                  if (onUpdateInvoice) {
                    await onUpdateInvoice(updated);
                  }
                }}
                onEditInForm={() => {
                  if (selectedInvoice && onEditInvoice) {
                    onEditInvoice(selectedInvoice);
                  }
                }}
              />
            </div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-slate-400 bg-white p-6 text-center">
              <p className="font-medium">Select an invoice to preview the receipt.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
