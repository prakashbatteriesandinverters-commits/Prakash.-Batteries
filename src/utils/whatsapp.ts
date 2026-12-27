import { Invoice, BusinessProfile } from "../types";
import { authFetch } from "./auth";

export interface WhatsAppStatusResponse {
  online: boolean;
  isConnected: boolean;
  isQrReady: boolean;
  status: string;
  phone?: string | null;
  pushName?: string | null;
  error?: string;
  message?: string;
}

export interface WhatsAppSendResult {
  success: boolean;
  messageId?: string;
  error?: string;
  needsQr?: boolean;
}

export const DEFAULT_WHATSAPP_TEMPLATE =
  `*{businessName}*\n` +
  `Tax Invoice: #{invoiceNo}\n` +
  `Date: {date}\n\n` +
  `Bill To: *{customerName}*\n` +
  `Grand Total: *₹{grandTotal}*\n` +
  `Amount Due: *₹{amountDue}*\n` +
  `Payment Status: *{paymentStatus}*\n\n` +
  `Hii! 👋😊\n\n` +
  `Your purchase made our day, and we hope it made yours too! 💛\n\n` +
  `We believe a happy customer is the best part of any business. If we managed to make your experience a good one, we'd love to hear your thoughts. Your little stars can make a big difference to someone discovering us for the first time! ⭐✨\n\n` +
  `📍 https://maps.app.goo.gl/thEVFvbvokxbUsk38\n\n` +
  `And because we'd love to see you again, here's a little something for your next visit! 🎁\n\n` +
  `Enjoy up to 10% OFF on your next purchase! 🛍️\n\n` +
  `Thank you for being a part of our journey. See you again soon! 🥰\n` +
  `For queries or warranty, call {phone}.`;

/**
 * Format custom template for an invoice
 */
export function formatInvoiceWhatsAppMessage(invoice: Invoice, businessProfile: BusinessProfile): string {
  let msg = businessProfile.whatsappMessageTemplate || DEFAULT_WHATSAPP_TEMPLATE;

  const dateStr = invoice.date ? new Date(invoice.date).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  }) : new Date().toLocaleDateString("en-IN");

  return msg
    .replace(/{businessName}/g, businessProfile.name || "Prakash Battery & Inverters")
    .replace(/{invoiceNo}/g, invoice.invoiceNo)
    .replace(/{date}/g, dateStr)
    .replace(/{customerName}/g, invoice.customerName || "Valued Customer")
    .replace(/{amountDue}/g, (invoice.dueAmount || 0).toLocaleString("en-IN"))
    .replace(/{grandTotal}/g, (invoice.grandTotal || 0).toLocaleString("en-IN"))
    .replace(/{paymentStatus}/g, invoice.paymentStatus || "Paid")
    .replace(/{phone}/g, businessProfile.phone || "+91 79726 84197 / +91 99223 27731");
}

/**
 * Check live status of OpenWA WhatsApp Gateway
 */
export async function getWhatsAppStatus(): Promise<WhatsAppStatusResponse> {
  try {
    const res = await authFetch("/api/whatsapp/status");
    if (!res.ok) {
      return { online: false, isConnected: false, isQrReady: false, status: "offline", error: res.statusText };
    }
    return await res.json();
  } catch (err: any) {
    return { online: false, isConnected: false, isQrReady: false, status: "offline", error: err.message };
  }
}

/**
 * Fetch QR code for linking WhatsApp Web session
 */
export async function getWhatsAppQrCode(): Promise<{ qrCode: string | null; status: string; error?: string }> {
  try {
    const res = await authFetch("/api/whatsapp/qr");
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      return { qrCode: null, status: "error", error: err.error || "Failed to fetch QR" };
    }
    return await res.json();
  } catch (err: any) {
    return { qrCode: null, status: "offline", error: err.message };
  }
}

/**
 * Start or wake WhatsApp session
 */
export async function startWhatsAppSession(): Promise<{ success: boolean; session?: any; error?: string }> {
  try {
    const res = await authFetch("/api/whatsapp/session/start", { method: "POST" });
    const data = await res.json();
    return { success: res.ok, session: data.session, error: data.error };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

/**
 * Logout / Unlink WhatsApp session
 */
export async function logoutWhatsAppSession(): Promise<{ success: boolean; error?: string }> {
  try {
    const res = await authFetch("/api/whatsapp/session/logout", { method: "POST" });
    const data = await res.json();
    return { success: res.ok, error: data.error };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

/**
 * Send text message to a WhatsApp number
 */
export async function sendTextMessageViaWhatsApp(phone: string, message: string): Promise<WhatsAppSendResult> {
  try {
    const res = await authFetch("/api/whatsapp/send-text", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone, message })
    });

    const data = await res.json();
    if (!res.ok) {
      return {
        success: false,
        error: data.error || "Failed to send WhatsApp message",
        needsQr: data.needsQr || false
      };
    }

    return { success: true, messageId: data.result?.id || data.result?.messageId };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

/**
 * Send PDF invoice document via WhatsApp
 */
export async function sendInvoiceViaWhatsApp(
  phone: string, 
  base64Pdf: string, 
  filename: string, 
  caption: string,
  invoiceNo?: string
): Promise<boolean> {
  try {
    const res = await authFetch("/api/whatsapp/send-invoice", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        phone,
        base64Pdf,
        filename,
        caption,
        invoiceNo
      })
    });

    const data = await res.json();
    if (!res.ok) {
      console.error("OpenWA Send Invoice Failed:", data.error || data);
      return false;
    }

    return true;
  } catch (error) {
    console.error("Failed to send WhatsApp invoice via OpenWA:", error);
    return false;
  }
}
