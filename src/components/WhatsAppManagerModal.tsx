import React, { useState, useEffect } from "react";
import { 
  X, 
  MessageCircle, 
  QrCode, 
  CheckCircle2, 
  AlertCircle, 
  RefreshCw, 
  Send, 
  Smartphone, 
  Settings2, 
  ShieldCheck, 
  LogOut,
  Sparkles,
  Copy
} from "lucide-react";
import { BusinessProfile } from "../types";
import { 
  getWhatsAppStatus, 
  getWhatsAppQrCode, 
  startWhatsAppSession, 
  logoutWhatsAppSession, 
  sendTextMessageViaWhatsApp,
  WhatsAppStatusResponse,
  DEFAULT_WHATSAPP_TEMPLATE 
} from "../utils/whatsapp";

interface WhatsAppManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  businessProfile: BusinessProfile;
  onUpdateBusinessProfile: (updated: Partial<BusinessProfile>) => void;
}

export default function WhatsAppManagerModal({
  isOpen,
  onClose,
  businessProfile,
  onUpdateBusinessProfile,
}: WhatsAppManagerModalProps) {
  const [statusData, setStatusData] = useState<WhatsAppStatusResponse | null>(null);
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [qrLoading, setQrLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<"connection" | "test" | "template">("connection");

  // Test message state
  const [testPhone, setTestPhone] = useState("");
  const [testMessage, setTestMessage] = useState("Hello from Prakash Battery & Inverters! This is a test WhatsApp message.");
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);

  // Template settings state
  const [autoSend, setAutoSend] = useState(businessProfile.autoSendWhatsApp || false);
  const [template, setTemplate] = useState(() => {
    if (businessProfile.whatsappMessageTemplate && businessProfile.whatsappMessageTemplate.includes("https://maps.app.goo.gl/thEVFvbvokxbUsk38")) {
      return businessProfile.whatsappMessageTemplate;
    }
    return DEFAULT_WHATSAPP_TEMPLATE;
  });
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Sync state when profile updates
  useEffect(() => {
    setAutoSend(businessProfile.autoSendWhatsApp || false);
    if (businessProfile.whatsappMessageTemplate) {
      if (businessProfile.whatsappMessageTemplate.includes("https://maps.app.goo.gl/thEVFvbvokxbUsk38")) {
        setTemplate(businessProfile.whatsappMessageTemplate);
      } else {
        setTemplate(DEFAULT_WHATSAPP_TEMPLATE);
      }
    } else {
      setTemplate(DEFAULT_WHATSAPP_TEMPLATE);
    }
  }, [businessProfile]);

  // Status check and QR code polling
  const refreshStatus = async (showLoader = false) => {
    if (showLoader) setLoading(true);
    try {
      const status = await getWhatsAppStatus();
      setStatusData(status);

      // If QR is ready or session not connected, fetch latest QR code
      if (status.online && !status.isConnected) {
        const qrRes = await getWhatsAppQrCode();
        if (qrRes.qrCode) {
          setQrCode(qrRes.qrCode);
        }
      } else if (status.isConnected) {
        setQrCode(null);
      }
    } catch (err) {
      console.error("Error refreshing WhatsApp status:", err);
    } finally {
      if (showLoader) setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;

    refreshStatus(true);

    // Poll status every 3 seconds while modal is open
    const interval = setInterval(() => {
      refreshStatus(false);
    }, 3000);

    return () => clearInterval(interval);
  }, [isOpen]);

  const handleStartSession = async () => {
    setQrLoading(true);
    try {
      await startWhatsAppSession();
      await refreshStatus(false);
    } catch (err) {
      console.error(err);
    } finally {
      setQrLoading(false);
    }
  };

  const handleLogout = async () => {
    if (!window.confirm("Are you sure you want to unlink WhatsApp from this device?")) return;
    setLoading(true);
    try {
      await logoutWhatsAppSession();
      await refreshStatus(true);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleSendTest = async () => {
    if (!testPhone.trim() || testPhone.trim().length < 10) {
      setTestResult({ success: false, message: "Please enter a valid 10-digit mobile number." });
      return;
    }
    if (!testMessage.trim()) {
      setTestResult({ success: false, message: "Please type a message to send." });
      return;
    }

    setIsSendingTest(true);
    setTestResult(null);

    const res = await sendTextMessageViaWhatsApp(testPhone.trim(), testMessage.trim());
    setIsSendingTest(false);

    if (res.success) {
      setTestResult({ success: true, message: `Message delivered successfully to +91 ${testPhone}!` });
    } else {
      setTestResult({ 
        success: false, 
        message: res.error || "Failed to deliver. Please check your WhatsApp connection." 
      });
    }
  };

  const handleSaveSettings = () => {
    onUpdateBusinessProfile({
      autoSendWhatsApp: autoSend,
      whatsappMessageTemplate: template.trim(),
    });
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2500);
  };

  const insertVariable = (variable: string) => {
    setTemplate((prev) => prev + variable);
  };

  if (!isOpen) return null;

  const isConnected = statusData?.isConnected || false;
  const isOnline = statusData?.online || false;
  const isFailed = statusData?.status === "failed" || statusData?.status === "error";
  const isInitializing = statusData?.status === "initializing" || statusData?.status === "starting";

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl sm:rounded-3xl shadow-2xl max-w-2xl w-full border border-slate-100 overflow-hidden flex flex-col max-h-[92dvh]">
        
        {/* Header */}
        <div className="bg-gradient-to-r from-emerald-600 to-teal-700 p-4 sm:p-6 text-white flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center space-x-2.5 sm:space-x-3 min-w-0">
            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-white/10 backdrop-blur-md flex items-center justify-center text-white border border-white/20 shadow-inner shrink-0">
              <MessageCircle size={22} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-lg font-black tracking-tight truncate">OpenWA WhatsApp Gateway</h3>
                <span className="hidden sm:inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/20 uppercase tracking-wider text-white shrink-0">
                  v0.13 Production
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-emerald-100 font-medium truncate">
                Instant Automated Invoicing & Customer Messaging
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              onClick={() => refreshStatus(true)}
              disabled={loading}
              title="Refresh connection status"
              className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-all cursor-pointer disabled:opacity-50"
            >
              <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
            </button>
            <button
              onClick={onClose}
              className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-all cursor-pointer"
              aria-label="Close WhatsApp modal"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Tab navigation */}
        <div className="flex border-b border-slate-100 px-2 sm:px-6 bg-slate-50/70 text-xs font-bold text-slate-500 shrink-0 overflow-x-auto whitespace-nowrap">
          <button
            onClick={() => setActiveTab("connection")}
            className={`py-3 px-3 sm:py-3.5 sm:px-4 flex items-center gap-1.5 sm:gap-2 border-b-2 font-semibold transition-all cursor-pointer shrink-0 ${
              activeTab === "connection"
                ? "border-emerald-600 text-emerald-700 bg-white"
                : "border-transparent hover:text-slate-800"
            }`}
          >
            <Smartphone size={15} />
            Device Connection
            {isConnected ? (
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            ) : (
              <span className="w-2 h-2 rounded-full bg-amber-500" />
            )}
          </button>

          <button
            onClick={() => setActiveTab("test")}
            className={`py-3 px-3 sm:py-3.5 sm:px-4 flex items-center gap-1.5 sm:gap-2 border-b-2 font-semibold transition-all cursor-pointer shrink-0 ${
              activeTab === "test"
                ? "border-emerald-600 text-emerald-700 bg-white"
                : "border-transparent hover:text-slate-800"
            }`}
          >
            <Send size={15} />
            Test Message
          </button>

          <button
            onClick={() => setActiveTab("template")}
            className={`py-3 px-3 sm:py-3.5 sm:px-4 flex items-center gap-1.5 sm:gap-2 border-b-2 font-semibold transition-all cursor-pointer shrink-0 ${
              activeTab === "template"
                ? "border-emerald-600 text-emerald-700 bg-white"
                : "border-transparent hover:text-slate-800"
            }`}
          >
            <Settings2 size={15} />
            Invoice Template & Auto-Send
          </button>
        </div>

        {/* Content Area */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-5 sm:space-y-6 flex-1">
          
          {/* TAB 1: DEVICE CONNECTION */}
          {activeTab === "connection" && (
            <div className="space-y-6">
              
              {/* Live Status Banner */}
              <div
                className={`p-4 rounded-2xl border flex items-center justify-between ${
                  isConnected
                    ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                    : isFailed
                    ? "bg-rose-50 border-rose-200 text-rose-900"
                    : isOnline
                    ? "bg-amber-50 border-amber-200 text-amber-900"
                    : "bg-rose-50 border-rose-200 text-rose-900"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-3.5 h-3.5 rounded-full ${
                      isConnected
                        ? "bg-emerald-500 shadow-lg shadow-emerald-500/50 animate-pulse"
                        : isFailed
                        ? "bg-rose-500"
                        : isOnline
                        ? "bg-amber-500 animate-ping"
                        : "bg-rose-500"
                    }`}
                  />
                  <div>
                    <h4 className="font-extrabold text-sm">
                      {isConnected
                        ? "WhatsApp Connected & Ready"
                        : isFailed
                        ? "WhatsApp Session Disconnected / Failed"
                        : isInitializing
                        ? "WhatsApp Session Starting..."
                        : isOnline
                        ? "WhatsApp Waiting for Scan"
                        : "WhatsApp Gateway Initializing"}
                    </h4>
                    <p className="text-xs opacity-80 font-medium">
                      {isConnected
                        ? `Linked as: +${statusData?.phone || "Authenticated User"} ${statusData?.pushName ? `(${statusData.pushName})` : ""}`
                        : isFailed
                        ? statusData?.error || statusData?.message || "The previous session stopped. Reconnecting automatically — or click Reconnect below."
                        : isInitializing
                        ? statusData?.message || "Restoring your WhatsApp session. Please wait a few seconds..."
                        : isOnline
                        ? "Scan the QR code below from your WhatsApp app on your phone"
                        : statusData?.error || statusData?.message || "The background OpenWA engine is booting up on port 2785..."}
                    </p>
                  </div>
                </div>

                {isConnected && (
                  <button
                    onClick={handleLogout}
                    disabled={loading}
                    className="px-3 py-1.5 rounded-xl bg-white text-rose-600 border border-rose-200 hover:bg-rose-50 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-sm"
                  >
                    <LogOut size={13} />
                    Unlink
                  </button>
                )}
              </div>

              {/* QR Code Section or Connected State */}
              {isConnected ? (
                <div className="p-5 sm:p-8 text-center bg-slate-50 border border-slate-200 rounded-2xl space-y-4">
                  <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-md">
                    <ShieldCheck size={32} />
                  </div>
                  <div>
                    <h4 className="text-base font-bold text-slate-800">
                      Your Store WhatsApp is Fully Activated
                    </h4>
                    <p className="text-xs text-slate-500 max-w-md mx-auto mt-1">
                      Whenever you generate an invoice in POS Billing, it can automatically dispatch an official PDF invoice directly to the customer's phone!
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 sm:gap-3 pt-2">
                    <button
                      onClick={() => setActiveTab("test")}
                      className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-md flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Send size={14} />
                      Send Test WhatsApp Message
                    </button>
                    <button
                      onClick={() => setActiveTab("template")}
                      className="px-5 py-2.5 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-xl text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Settings2 size={14} />
                      Configure Invoice Message
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 items-center">
                  
                  {/* QR Box */}
                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 sm:p-6 flex flex-col items-center justify-center text-center min-h-[240px] sm:min-h-[300px]">
                    {qrCode ? (
                      <div className="space-y-3">
                        <div className="p-2 bg-white rounded-2xl border border-slate-200 shadow-lg inline-block">
                          <img
                            src={qrCode}
                            alt="WhatsApp Scan QR"
                            className="w-48 h-48 sm:w-56 sm:h-56 rounded-xl object-contain"
                          />
                        </div>
                        <p className="text-[11px] font-bold text-slate-500 flex items-center justify-center gap-1.5">
                          <RefreshCw size={12} className="animate-spin text-emerald-600" />
                          Auto-refreshing until connected...
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-3 py-6">
                        <div className="w-16 h-16 rounded-full bg-slate-200/80 flex items-center justify-center mx-auto text-slate-500">
                          <QrCode size={30} className={qrLoading ? "animate-pulse" : ""} />
                        </div>
                        <p className="text-xs font-bold text-slate-600">
                          {qrLoading
                            ? "Generating new QR code..."
                            : isFailed
                            ? "Session failed — click to reconnect"
                            : isInitializing
                            ? "Initializing WhatsApp Web..."
                            : "Ready to connect"}
                        </p>
                        <button
                          onClick={handleStartSession}
                          disabled={qrLoading}
                          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-md disabled:opacity-50"
                        >
                          {isFailed ? "Reconnect WhatsApp Session" : "Generate WhatsApp QR Code"}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Step by Step Instructions */}
                  <div className="space-y-4">
                    <h4 className="text-sm font-extrabold text-slate-800 flex items-center gap-2">
                      <Smartphone className="text-emerald-600" size={18} />
                      How to link WhatsApp:
                    </h4>
                    
                    <ol className="space-y-3 text-xs text-slate-600 font-medium">
                      <li className="flex items-start gap-2.5">
                        <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 font-bold flex items-center justify-center text-[10px] shrink-0 mt-0.5">
                          1
                        </span>
                        <span>Open <strong>WhatsApp</strong> on your mobile phone.</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 font-bold flex items-center justify-center text-[10px] shrink-0 mt-0.5">
                          2
                        </span>
                        <span>Tap <strong>Menu ⋮</strong> (Android) or <strong>Settings ⚙️</strong> (iPhone).</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 font-bold flex items-center justify-center text-[10px] shrink-0 mt-0.5">
                          3
                        </span>
                        <span>Select <strong>Linked Devices</strong> &gt; <strong>Link a Device</strong>.</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 font-bold flex items-center justify-center text-[10px] shrink-0 mt-0.5">
                          4
                        </span>
                        <span>Point your phone camera at the QR code on this screen.</span>
                      </li>
                    </ol>

                    <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-[11px] text-blue-800 flex items-start gap-2">
                      <AlertCircle size={16} className="shrink-0 mt-0.5 text-blue-600" />
                      <span>
                        Once scanned, the session is saved securely in your local OpenWA store and will auto-reconnect on restarts.
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: TEST MESSAGE */}
          {activeTab === "test" && (
            <div className="space-y-4">
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-4">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Customer Mobile Number (10 Digits)
                  </label>
                  <div className="flex rounded-xl border border-slate-200 overflow-hidden bg-white focus-within:border-emerald-500 shadow-sm">
                    <span className="px-3.5 py-2.5 bg-slate-100 text-slate-500 font-bold text-xs flex items-center border-r border-slate-200">
                      +91 (India)
                    </span>
                    <input
                      type="text"
                      value={testPhone}
                      onChange={(e) => setTestPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                      placeholder="e.g. 9812345678"
                      className="w-full px-3 py-2.5 text-xs font-bold text-slate-800 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Test Message Content
                  </label>
                  <textarea
                    rows={4}
                    value={testMessage}
                    onChange={(e) => setTestMessage(e.target.value)}
                    className="w-full px-3 py-2.5 text-xs font-medium bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500 resize-none shadow-sm"
                    placeholder="Type a test message..."
                  />
                </div>

                {testResult && (
                  <div
                    className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
                      testResult.success
                        ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                        : "bg-rose-50 border-rose-200 text-rose-800"
                    }`}
                  >
                    {testResult.success ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
                    <span>{testResult.message}</span>
                  </div>
                )}

                <button
                  onClick={handleSendTest}
                  disabled={isSendingTest || !isConnected}
                  className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isSendingTest ? (
                    <>
                      <RefreshCw size={15} className="animate-spin" />
                      Transmitting via OpenWA Gateway...
                    </>
                  ) : (
                    <>
                      <Send size={15} />
                      Send WhatsApp Message Now
                    </>
                  )}
                </button>

                {!isConnected && (
                  <p className="text-[11px] text-amber-600 font-semibold text-center">
                    ⚠️ Please link your WhatsApp in the Device Connection tab before sending.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: INVOICE TEMPLATE & AUTOMATION */}
          {activeTab === "template" && (
            <div className="space-y-5">
              
              {/* Auto-send switch */}
              <div className="flex items-center justify-between p-4 bg-slate-50 border border-slate-200 rounded-2xl">
                <div>
                  <h4 className="text-xs font-extrabold text-slate-800">
                    Auto-Send Invoice via WhatsApp on Checkout
                  </h4>
                  <p className="text-[11px] text-slate-500 font-medium">
                    When you finalize a bill in POS, OpenWA will silently render and deliver the PDF to the customer.
                  </p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoSend}
                    onChange={(e) => setAutoSend(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
                </label>
              </div>

              {/* Dynamic tag chips */}
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-2">
                  Insert Invoice Variable Tags (Click to insert):
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    "{businessName}",
                    "{customerName}",
                    "{invoiceNo}",
                    "{date}",
                    "{grandTotal}",
                    "{amountDue}",
                    "{paymentStatus}",
                    "{phone}",
                  ].map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => insertVariable(tag)}
                      className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200 text-[11px] font-mono font-bold transition-all cursor-pointer"
                    >
                      + {tag}
                    </button>
                  ))}
                </div>
              </div>

              {/* Template Editor */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-700 block">
                    WhatsApp Message Caption Template
                  </label>
                  <button
                    type="button"
                    onClick={() => setTemplate(DEFAULT_WHATSAPP_TEMPLATE)}
                    className="text-[11px] font-bold text-emerald-700 hover:text-emerald-800 hover:underline cursor-pointer"
                  >
                    ↺ Reset to Review & 10% Offer Message
                  </button>
                </div>
                <textarea
                  rows={10}
                  value={template}
                  onChange={(e) => setTemplate(e.target.value)}
                  className="w-full px-3 py-2.5 text-xs font-mono font-medium bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500 shadow-sm"
                />
              </div>

              {/* Live Preview Card */}
              <div className="p-4 bg-emerald-950/5 border border-emerald-900/10 rounded-2xl space-y-2">
                <span className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider block font-mono">
                  Live Customer WhatsApp Preview
                </span>
                <div className="bg-[#DCF8C6] p-3 rounded-xl border border-emerald-200 text-slate-800 text-xs font-sans whitespace-pre-wrap shadow-sm">
                  {template
                    .replace(/{businessName}/g, businessProfile.name || "Prakash Battery & Inverters")
                    .replace(/{invoiceNo}/g, "PBI-2026-1042")
                    .replace(/{date}/g, new Date().toISOString().split("T")[0])
                    .replace(/{customerName}/g, "Mr. Ramesh Sharma")
                    .replace(/{amountDue}/g, "0")
                    .replace(/{grandTotal}/g, "8,500")
                    .replace(/{paymentStatus}/g, "Paid")
                    .replace(/{phone}/g, businessProfile.phone || "+91 79726 84197 / +91 99223 27731")}
                  <div className="mt-2 pt-2 border-t border-emerald-300 flex items-center gap-2 text-[11px] text-slate-600 font-bold">
                    <span className="p-1 rounded bg-white text-rose-500 font-black text-[9px]">PDF</span>
                    <span>Invoice_PBI-2026-1042.pdf (Attached)</span>
                  </div>
                </div>
              </div>

              {/* Save Button */}
              <div className="flex items-center justify-between pt-2">
                {saveSuccess ? (
                  <span className="text-xs font-bold text-emerald-600 flex items-center gap-1.5">
                    <CheckCircle2 size={16} />
                    Settings Saved to Database!
                  </span>
                ) : (
                  <span />
                )}

                <button
                  onClick={handleSaveSettings}
                  className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-md cursor-pointer"
                >
                  Save WhatsApp Preferences
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

