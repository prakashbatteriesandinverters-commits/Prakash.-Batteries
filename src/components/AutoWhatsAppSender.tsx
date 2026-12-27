import React, { useEffect, useRef, useState } from 'react';
import { Invoice, BusinessProfile } from '../types';
import { sendInvoiceViaWhatsApp, formatInvoiceWhatsAppMessage } from '../utils/whatsapp';
import InvoicePrintTemplate from './InvoicePrintTemplate';
import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import { MessageCircle, CheckCircle2, AlertCircle, RefreshCw } from 'lucide-react';

interface AutoWhatsAppSenderProps {
  invoice: Invoice;
  businessProfile: BusinessProfile;
  onComplete: () => void;
}

export default function AutoWhatsAppSender({ invoice, businessProfile, onComplete }: AutoWhatsAppSenderProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const attemptedRef = useRef(false);
  const [toastStatus, setToastStatus] = useState<'sending' | 'success' | 'failed' | null>('sending');

  useEffect(() => {
    const processAndSend = async () => {
      if (attemptedRef.current) return;
      attemptedRef.current = true;

      try {
        if (!invoice.customerPhone || invoice.customerPhone === "99999 99999") {
          console.log("No valid phone number for auto-send.");
          onComplete();
          return;
        }

        // Wait a tiny bit for fonts to load and render
        await new Promise(r => setTimeout(r, 600));

        const element = containerRef.current?.querySelector('article');
        if (!element) throw new Error("Template not found");

        const canvas = await html2canvas(element as HTMLElement, {
          scale: 2,
          useCORS: true,
          logging: false,
          width: 794,
          windowWidth: 794
        });

        const imgData = canvas.toDataURL('image/jpeg', 0.8);
        const pdf = new jsPDF('p', 'mm', 'a4');
        const pdfWidth = pdf.internal.pageSize.getWidth();
        const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
        
        pdf.addImage(imgData, 'JPEG', 0, 0, pdfWidth, pdfHeight);
        
        const base64Pdf = pdf.output('datauristring');
        const fileName = `Invoice_${invoice.invoiceNo}.pdf`;
        const msg = formatInvoiceWhatsAppMessage(invoice, businessProfile);

        const success = await sendInvoiceViaWhatsApp(
          invoice.customerPhone, 
          base64Pdf, 
          fileName, 
          msg, 
          invoice.invoiceNo
        );
        
        if (success) {
          console.log(`Auto-sent invoice ${invoice.invoiceNo} via OpenWA WhatsApp`);
          setToastStatus('success');
          await new Promise(r => setTimeout(r, 3000));
        } else {
          console.warn(`Failed to auto-send invoice ${invoice.invoiceNo} via OpenWA WhatsApp`);
          setToastStatus('failed');
          await new Promise(r => setTimeout(r, 4000));
        }
      } catch (err) {
        console.error("AutoWhatsAppSender Error:", err);
        setToastStatus('failed');
        await new Promise(r => setTimeout(r, 3000));
      } finally {
        onComplete();
      }
    };

    processAndSend();
  }, [invoice, businessProfile, onComplete]);

  return (
    <>
      {/* Floating Status Toast */}
      {toastStatus && (
        <div className="fixed bottom-6 right-6 z-50 animate-in slide-in-from-bottom-5 duration-300">
          <div className={`px-4 py-3 rounded-2xl shadow-2xl border flex items-center space-x-3 text-xs font-bold ${
            toastStatus === 'sending' 
              ? 'bg-slate-900 text-white border-slate-700' 
              : toastStatus === 'success'
              ? 'bg-emerald-600 text-white border-emerald-500 shadow-emerald-600/30'
              : 'bg-amber-600 text-white border-amber-500 shadow-amber-600/30'
          }`}>
            {toastStatus === 'sending' && (
              <>
                <RefreshCw size={16} className="animate-spin text-emerald-400" />
                <span>Dispatching Invoice {invoice.invoiceNo} to +91 {invoice.customerPhone} via WhatsApp...</span>
              </>
            )}
            {toastStatus === 'success' && (
              <>
                <CheckCircle2 size={16} className="text-white" />
                <span>Invoice {invoice.invoiceNo} successfully delivered to WhatsApp!</span>
              </>
            )}
            {toastStatus === 'failed' && (
              <>
                <AlertCircle size={16} className="text-white" />
                <span>WhatsApp auto-send pending (check device link in settings)</span>
              </>
            )}
          </div>
        </div>
      )}

      {/* Hidden container for PDF rendering */}
      <div 
        ref={containerRef}
        style={{
          position: 'fixed',
          top: '-9999px',
          left: '-9999px',
          width: '794px', // Force A4 width for perfect capture
          visibility: 'hidden',
          pointerEvents: 'none'
        }}
      >
        <InvoicePrintTemplate invoice={invoice} businessProfile={businessProfile} />
      </div>
    </>
  );
}
