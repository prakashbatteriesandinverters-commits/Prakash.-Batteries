/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import {
  Settings,
  Save,
  CheckCircle2,
  ShieldCheck,
  Database,
  Trash2,
  Info,
  QrCode,
  MessageCircle,
  Building2,
  MapPin,
  Phone,
  Mail,
  Sparkles,
  Upload,
  X
} from "lucide-react";
import { BusinessProfile } from "../types";
import { DEFAULT_WHATSAPP_TEMPLATE } from "../utils/whatsapp";

interface StoreSettingsProps {
  businessProfile: BusinessProfile;
  onUpdateProfile: (profile: BusinessProfile) => void;
  onResetDatabase: () => void;
  onLogAudit: (action: string, details: string) => void;
  onOpenWhatsAppManager?: () => void;
}

export default function StoreSettings({
  businessProfile,
  onUpdateProfile,
  onResetDatabase,
  onLogAudit,
  onOpenWhatsAppManager
}: StoreSettingsProps) {
  // Form state
  const [name, setName] = React.useState(businessProfile.name);
  const [logoUrl, setLogoUrl] = React.useState(
    businessProfile.logoUrl || localStorage.getItem("pbi_invoice_logo") || "/pbi-logo.png"
  );
  const [address, setAddress] = React.useState(businessProfile.address);
  const [phone, setPhone] = React.useState(businessProfile.phone);
  const [email, setEmail] = React.useState(() => {
    if (
      businessProfile.email &&
      businessProfile.email !== "contact@prakashbattery.in" &&
      businessProfile.email !== "contact@prakash.in" &&
      businessProfile.email !== "hello.abconsultancy@gmail.com"
    ) {
      return businessProfile.email;
    }
    return "bestbatterywala@gmail.com";
  });
  const [gstin, setGstin] = React.useState(businessProfile.gstin || "");
  const [pan, setPan] = React.useState(businessProfile.pan || "");

  React.useEffect(() => {
    if (businessProfile.logoUrl) {
      setLogoUrl(businessProfile.logoUrl);
    }
  }, [businessProfile.logoUrl]);

  React.useEffect(() => {
    if (businessProfile.address) {
      if (
        businessProfile.address.includes("Rakshak Nagar, Kharadi, Pune") ||
        businessProfile.address.includes("City Plaza") ||
        businessProfile.address.includes("opp.") ||
        businessProfile.address.includes("OOP")
      ) {
        setAddress(
          "Shop No 1, Pawar Properties, Grant Rd,\nOpp. to Police Station, Rakshak Nagar,\nKharadi, Pune, Maharashtra - 411014"
        );
      } else {
        setAddress(businessProfile.address);
      }
    }
  }, [businessProfile.address]);

  React.useEffect(() => {
    if (businessProfile.email) {
      if (
        businessProfile.email === "contact@prakashbattery.in" ||
        businessProfile.email === "contact@prakash.in" ||
        businessProfile.email === "hello.abconsultancy@gmail.com"
      ) {
        setEmail("bestbatterywala@gmail.com");
      } else {
        setEmail(businessProfile.email);
      }
    }
  }, [businessProfile.email]);

  // Custom Templates
  const [whatsappMessageTemplate, setWhatsappMessageTemplate] = React.useState(() => {
    if (
      businessProfile.whatsappMessageTemplate &&
      businessProfile.whatsappMessageTemplate.includes("https://maps.app.goo.gl/thEVFvbvokxbUsk38")
    ) {
      return businessProfile.whatsappMessageTemplate;
    }
    return DEFAULT_WHATSAPP_TEMPLATE;
  });
  const [autoSendWhatsApp, setAutoSendWhatsApp] = React.useState(
    businessProfile.autoSendWhatsApp || false
  );

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      alert("Business Name is a mandatory field.");
      return;
    }

    if (email.trim()) {
      const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
      if (!emailRegex.test(email.trim())) {
        alert("Please enter a valid business contact email address (e.g. bestbatterywala@gmail.com).");
        return;
      }
    }

    const updated: BusinessProfile = {
      ...businessProfile,
      name: name.trim(),
      logoUrl: logoUrl.trim() || undefined,
      address: address.trim(),
      phone: phone.trim(),
      email: email.trim(),
      gstin: gstin.trim() || undefined,
      pan: pan.trim() || undefined,
      invoicePrefix: "INVDDMMYYYYNO",
      bankName: businessProfile.bankName,
      bankAccountNo: businessProfile.bankAccountNo,
      bankIfsc: businessProfile.bankIfsc,
      whatsappMessageTemplate: whatsappMessageTemplate.trim(),
      autoSendWhatsApp
    };

    if (logoUrl.trim()) {
      try {
        localStorage.setItem("pbi_invoice_logo", logoUrl.trim());
      } catch {}
    } else {
      try {
        localStorage.removeItem("pbi_invoice_logo");
      } catch {}
    }

    onUpdateProfile(updated);
    onLogAudit("Update Business Profile", `Business metadata customized. Brand set to "${name.trim()}".`);
    alert("Business Profile Settings updated globally!");
  };

  const handleResetData = () => {
    if (
      confirm(
        "Are you sure you want to reset all local transaction ledgers and inventory levels back to clean seed data? This cannot be undone."
      )
    ) {
      onResetDatabase();
      onLogAudit("Reset Local Database", "Reverted all storefront states back to initial mock seed records.");
      alert("Database reset successfully!");
      window.location.reload();
    }
  };

  const insertVariable = (varName: string) => {
    setWhatsappMessageTemplate((prev) => `${prev} ${varName}`);
  };

  const availableVariables = [
    { key: "{businessName}", label: "Business" },
    { key: "{invoiceNo}", label: "Invoice #" },
    { key: "{date}", label: "Date" },
    { key: "{customerName}", label: "Customer" },
    { key: "{grandTotal}", label: "Total ₹" },
    { key: "{amountDue}", label: "Due ₹" },
    { key: "{paymentStatus}", label: "Status" },
    { key: "{phone}", label: "Phone" }
  ];

  return (
    <div className="max-w-7xl mx-auto space-y-5 pb-12">
      <form id="store-settings-form" onSubmit={handleSaveProfile} className="space-y-5">

        {/* 🍱 Bento Compartment 0: Header Banner & Quick Action */}
        <div className="bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-blue-50 to-indigo-100 border border-blue-200/80 flex items-center justify-center text-blue-600 shadow-2xs shrink-0">
              <Settings size={22} className="text-blue-600" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h3 className="font-black text-base sm:text-lg tracking-tight text-slate-900">
                  Store Settings & Metadata
                </h3>
                <span className="text-[10px] font-bold font-mono px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Active Profile
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Manage commercial brand identity, tax compliance, storefront location, and WhatsApp automation.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="submit"
              className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-5 py-2.5 rounded-xl transition-all flex items-center justify-center gap-2 shadow-sm shadow-emerald-600/10 cursor-pointer active:scale-98"
            >
              <Save size={15} />
              <span>Save Changes</span>
            </button>
          </div>
        </div>

        {/* 🍱 Bento Grid Layout (Row 1: 3 Equal-Sized Compact Cards) */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-5">

          {/* 🍱 Bento Box 1: Brand & Logo (Compact, lg:col-span-4) */}
          <div className="lg:col-span-4 bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs flex flex-col justify-between space-y-3.5">
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                  <Building2 size={15} />
                </div>
                <div>
                  <h4 className="font-extrabold text-xs uppercase tracking-wider text-slate-800">
                    Commercial Brand & Logo
                  </h4>
                  <p className="text-[10px] text-slate-400 font-medium">Store name & official store logo</p>
                </div>
              </div>
            </div>

            <div className="space-y-3.5">
              {/* Store Logo Section */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                    Store Logo
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setLogoUrl("/pbi-logo.png");
                        try {
                          localStorage.setItem("pbi_invoice_logo", "/pbi-logo.png");
                        } catch {}
                      }}
                      className="text-[9px] font-bold text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 px-2 py-0.5 rounded border border-emerald-200 transition-colors cursor-pointer"
                    >
                      Official Logo
                    </button>
                    {logoUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setLogoUrl("");
                          try {
                            localStorage.removeItem("pbi_invoice_logo");
                          } catch {}
                        }}
                        className="text-[9px] font-bold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 px-1.5 py-0.5 rounded border border-rose-200 transition-colors cursor-pointer flex items-center gap-0.5"
                      >
                        <X size={10} /> Clear
                      </button>
                    )}
                  </div>
                </div>

                {/* Logo Preview & Upload */}
                <div className="flex items-center gap-3 p-3 bg-slate-50/80 border border-slate-200/80 rounded-xl">
                  {logoUrl ? (
                    <div className="h-14 w-28 bg-white border border-slate-200 rounded-lg p-1.5 flex items-center justify-center shadow-2xs shrink-0">
                      <img src={logoUrl} alt="Store Logo Preview" className="max-h-full max-w-full object-contain" />
                    </div>
                  ) : (
                    <div className="h-14 w-28 bg-white border border-dashed border-slate-300 rounded-lg flex items-center justify-center text-[10px] text-slate-400 font-medium text-center p-1 shrink-0">
                      No Logo
                    </div>
                  )}

                  <label className="cursor-pointer bg-white border border-slate-200 hover:border-blue-400 hover:bg-blue-50/50 text-slate-700 text-xs font-bold px-3 py-2.5 rounded-xl transition-all flex items-center justify-center gap-2 shadow-2xs select-none flex-1">
                    <Upload size={14} className="text-slate-500" />
                    <span>Upload Logo</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          const reader = new FileReader();
                          reader.onload = (ev) => {
                            const res = ev.target?.result as string;
                            setLogoUrl(res);
                            try {
                              localStorage.setItem("pbi_invoice_logo", res);
                            } catch {}
                          };
                          reader.readAsDataURL(file);
                        }
                      }}
                    />
                  </label>
                </div>
              </div>

              {/* Business / Company Name */}
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                  Business / Company Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Prakash Battery & Inverters"
                  className="w-full text-xs font-bold bg-slate-50/70 border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-blue-500 focus:bg-white text-slate-800 shadow-2xs transition-colors"
                />
              </div>
            </div>
          </div>

          {/* 🍱 Bento Box 2: Tax & Legal Compliance (lg:col-span-4) */}
          <div className="lg:col-span-4 bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs flex flex-col justify-between space-y-3.5">
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center font-bold">
                  <ShieldCheck size={15} />
                </div>
                <div>
                  <h4 className="font-extrabold text-xs uppercase tracking-wider text-slate-800">
                    Tax & Legal Compliance
                  </h4>
                  <p className="text-[10px] text-slate-400 font-medium">Statutory GST & PAN registration</p>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                  GSTIN Number (15 Digits)
                </label>
                <input
                  type="text"
                  maxLength={15}
                  value={gstin}
                  onChange={(e) =>
                    setGstin(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 15))
                  }
                  placeholder="27ASIPP2128C1ZY"
                  className="w-full text-xs font-mono font-bold uppercase bg-slate-50/70 border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-amber-500 focus:bg-white text-slate-800 shadow-2xs tracking-wider transition-colors"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                  PAN Number (10 Digits)
                </label>
                <input
                  type="text"
                  maxLength={10}
                  value={pan}
                  onChange={(e) =>
                    setPan(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10))
                  }
                  placeholder="ASIPP2128C"
                  className="w-full text-xs font-mono font-bold uppercase bg-slate-50/70 border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-amber-500 focus:bg-white text-slate-800 shadow-2xs tracking-wider transition-colors"
                />
              </div>

              <div className="p-2.5 bg-amber-50/60 border border-amber-200/60 rounded-xl text-[10px] text-amber-900 leading-relaxed flex items-start gap-1.5">
                <Sparkles size={13} className="text-amber-600 mt-0.5 shrink-0" />
                <span>GSTIN & PAN appear automatically on all generated GST tax invoices and quotations.</span>
              </div>
            </div>
          </div>

          {/* 🍱 Bento Box 3: Database & System Maintenance (lg:col-span-4) */}
          <div className="lg:col-span-4 bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs flex flex-col justify-between space-y-3.5">
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center font-bold">
                  <Database size={15} />
                </div>
                <div>
                  <h4 className="font-extrabold text-xs uppercase tracking-wider text-rose-700">
                    Database Administration
                  </h4>
                  <p className="text-[10px] text-slate-400 font-medium">Maintenance & seed factory reset</p>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <p className="text-xs text-slate-500 leading-normal">
                Restore the storefront's ledger variables, products, and inventory back to factory simulated defaults.
              </p>

              <div className="p-2.5 bg-rose-50/80 text-rose-900 rounded-xl text-[10px] leading-relaxed border border-rose-200/70 flex items-start gap-1.5">
                <Info size={13} className="mt-0.5 shrink-0 text-rose-600" />
                <span>
                  Synchronous operation. Clears local ledgers and reloads verified initial seed profiles.
                </span>
              </div>

              <button
                type="button"
                onClick={handleResetData}
                className="w-full bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold py-2 rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors active:scale-98"
              >
                <Trash2 size={13} />
                <span>Reset Local Database</span>
              </button>
            </div>
          </div>

          {/* 🍱 Bento Box 4: Physical Address & Contact (Row 2, lg:col-span-5) */}
          <div className="lg:col-span-5 bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs flex flex-col justify-between space-y-3.5">
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center font-bold">
                  <MapPin size={15} />
                </div>
                <div>
                  <h4 className="font-extrabold text-xs uppercase tracking-wider text-slate-800">
                    Storefront Address & Contact
                  </h4>
                  <p className="text-[10px] text-slate-400 font-medium">Customer-facing physical outlet and contacts</p>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                  Business Physical Address
                </label>
                <textarea
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Shop No 1, Pawar Properties, Grant Rd, Kharadi, Pune"
                  className="w-full text-xs font-medium bg-slate-50/70 border border-slate-200 rounded-xl p-2.5 outline-none focus:border-sky-500 focus:bg-white text-slate-800 shadow-2xs leading-relaxed resize-none transition-colors"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block flex items-center gap-1">
                    <Phone size={10} className="text-slate-400" /> Contact Phone
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 79726 84197 / +91 99223 27731"
                    className="w-full text-xs font-mono font-bold bg-slate-50/70 border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-sky-500 focus:bg-white text-slate-800 shadow-2xs transition-colors"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block flex items-center gap-1">
                    <Mail size={10} className="text-slate-400" /> Contact Email
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="bestbatterywala@gmail.com"
                    className="w-full text-xs font-medium bg-slate-50/70 border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-sky-500 focus:bg-white text-slate-800 shadow-2xs transition-colors"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* 🍱 Bento Box 5: WhatsApp Customer Communication (Row 2, lg:col-span-7) */}
          <div className="lg:col-span-7 bg-white border border-slate-200/90 rounded-2xl p-5 shadow-xs flex flex-col justify-between space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2.5 border-b border-slate-100 gap-2.5">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
                  <MessageCircle size={15} />
                </div>
                <div>
                  <h4 className="font-extrabold text-xs uppercase tracking-wider text-slate-800">
                    WhatsApp Automation & Templates
                  </h4>
                  <p className="text-[10px] text-slate-400 font-medium">Automatic delivery of PDF bills to customers</p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {onOpenWhatsAppManager && (
                  <button
                    type="button"
                    onClick={onOpenWhatsAppManager}
                    className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-lg text-xs font-bold transition-all flex items-center gap-1 cursor-pointer shadow-2xs"
                  >
                    <QrCode size={12} />
                    <span>Scan QR</span>
                  </button>
                )}
                <label className="flex items-center gap-1.5 cursor-pointer bg-slate-50 border border-slate-200 px-2.5 py-1 rounded-lg hover:bg-slate-100 transition-colors">
                  <input
                    type="checkbox"
                    checked={autoSendWhatsApp}
                    onChange={(e) => setAutoSendWhatsApp(e.target.checked)}
                    className="w-3.5 h-3.5 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500 cursor-pointer"
                  />
                  <span className="text-xs font-bold text-slate-700 select-none">Auto-send</span>
                </label>
              </div>
            </div>

            <div className="space-y-2.5">
              <textarea
                rows={4}
                value={whatsappMessageTemplate}
                onChange={(e) => setWhatsappMessageTemplate(e.target.value)}
                placeholder="Write your custom WhatsApp message here..."
                className="w-full text-xs font-mono bg-slate-50/70 border border-slate-200 rounded-xl p-2.5 outline-none focus:border-emerald-500 focus:bg-white text-slate-800 shadow-2xs leading-relaxed resize-y transition-colors"
              />

              {/* Variable Chips */}
              <div className="space-y-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  Click variable to insert:
                </span>
                <div className="flex flex-wrap gap-1">
                  {availableVariables.map((v) => (
                    <button
                      key={v.key}
                      type="button"
                      onClick={() => insertVariable(v.key)}
                      className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 transition-all cursor-pointer shadow-2xs"
                      title={`Insert ${v.key}`}
                    >
                      {v.key}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* 🍱 Bento Box 6: Full-Width Bottom Save Bar (lg:col-span-12) */}
          <div className="lg:col-span-12 bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-4.5 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-xs text-slate-600">
              <CheckCircle2 size={16} className="text-emerald-500 shrink-0" />
              <span>
                All updates take effect immediately across all active billing terminals, print templates, and WhatsApp dispatches.
              </span>
            </div>
            <button
              type="submit"
              className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-6 py-2.5 rounded-xl transition-all flex items-center justify-center gap-2 shadow-sm shadow-emerald-600/10 cursor-pointer active:scale-98"
            >
              <Save size={15} />
              <span>Save Profile Config</span>
            </button>
          </div>

        </div>

      </form>
    </div>
  );
}
