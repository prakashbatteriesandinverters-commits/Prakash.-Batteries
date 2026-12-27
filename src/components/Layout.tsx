/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { motion } from "motion/react";
import {
  LayoutDashboard,
  Calculator,
  Package,
  Boxes,
  ShoppingBag,
  Receipt,
  Sparkles,
  Settings,
  Wifi,
  WifiOff,
  Bell,
  Users,
  MessageCircle,
  AlertTriangle,
  Database,
  LogOut,
  Menu,
  X
} from "lucide-react";

interface LayoutProps {
  children: React.ReactNode;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  offlineMode: boolean;
  businessName: string;
  onOpenWhatsAppManager?: () => void;
  whatsappStatus?: any;
  dbStatus?: {
    connected: boolean;
    mode: "atlas" | "local" | "disconnected" | "unknown";
    lastError?: string | null;
  };
  syncState?: "idle" | "syncing" | "synced" | "pending" | "error";
  syncError?: string | null;
  dbWarning?: string | null;
  onDismissWarning?: () => void;
  userEmail?: string;
  onLogout?: () => void;
}

export default function Layout({
  children,
  activeTab,
  setActiveTab,
  offlineMode,
  businessName,
  onOpenWhatsAppManager,
  whatsappStatus,
  dbStatus,
  syncState = "idle",
  syncError,
  dbWarning,
  onDismissWarning,
  userEmail,
  onLogout
}: LayoutProps) {
  const [notifications, setNotifications] = React.useState<string[]>([
    "Dolo-650 batch DL2604A expires in less than 18 months",
    "Low stock warning: MacBook Air M3 stock is 5 units left",
    "Stock transfer request from Central Godown approved"
  ]);
  const [showNotifications, setShowNotifications] = React.useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);

  const menuItems = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "inventory", label: "Inventory & Catalog", icon: Boxes },
    { id: "billing", label: "Billing & Invoice", icon: Calculator },
    { id: "customers", label: "Customer List", icon: Users },
    { id: "accounting", label: "Accounting & Tax", icon: Receipt }
  ];

  const handleNavSelect = (id: string) => {
    setActiveTab(id);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen md:h-screen bg-[#f8fafc] text-slate-800 flex flex-col md:flex-row antialiased font-sans overflow-x-hidden md:overflow-hidden print:overflow-visible print:h-auto print:block">

      {/* Mobile Drawer Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-xs md:hidden print:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}
      
      {/* Sidebar navigation - Slide-out drawer on mobile, locked on desktop */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] md:static md:w-64 md:max-w-none bg-slate-900 text-slate-100 flex flex-col border-r border-slate-800 shrink-0 h-full md:h-screen md:sticky md:top-0 transform transition-transform duration-200 ease-out print:hidden ${
          mobileMenuOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
        }`}
      >
        
        {/* Brand Header */}
        <div className="h-16 md:h-20 px-5 border-b border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-3">
            {/* Custom SVG Logo matching the uploaded image */}
            <svg viewBox="0 0 140 100" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-[3rem] md:w-[3.25rem] h-auto mr-1 text-white shrink-0">
              <mask id="pbi-mask">
                <rect x="0" y="0" width="140" height="100" fill="white" />
                <path d="M 42 54 L 53 54 C 57 54, 58 56, 58 61 C 58 66, 57 68, 53 68 L 48 68 L 48 82 L 42 82 Z" fill="black" />
                <path d="M 48 59 L 51 59 C 52 59, 52 60, 52 61 C 52 62, 52 63, 51 63 L 48 63 Z" fill="white" />
                <path d="M 66 54 L 78 54 C 82 54, 84 56, 84 60 C 84 63, 82 65, 78 66 C 83 67, 85 69, 85 74 C 85 79, 82 82, 76 82 L 66 82 Z" fill="black" />
                <path d="M 76 56 L 69 69 L 74 69 L 71 80 L 80 66 L 75 66 Z" fill="white" />
                <rect x="92" y="54" width="6" height="28" fill="black" />
              </mask>
              
              {/* Terminal - */}
              <rect x="35" y="16" width="12" height="4" fill="currentColor" />
              {/* Terminal + */}
              <rect x="93" y="16" width="12" height="4" fill="currentColor" />
              <rect x="97" y="12" width="4" height="12" fill="currentColor" />
              
              {/* Top cover */}
              <rect x="15" y="28" width="110" height="8" fill="currentColor" />
              
              {/* Main body outer border */}
              <rect x="20" y="40" width="100" height="55" fill="none" stroke="currentColor" strokeWidth="4" />
              
              {/* Inner body with PBI cutout */}
              <rect x="26" y="48" width="88" height="40" fill="currentColor" mask="url(#pbi-mask)" />
            </svg>
            <div>
              <h1 className="font-extrabold text-sm leading-tight tracking-tight text-white font-sans">
                PRAKASH
              </h1>
              <span className="text-[9px] font-bold text-blue-400 block tracking-wider uppercase">
                BATTERY & INVERTER
              </span>
            </div>
          </div>
          <button
            onClick={() => setMobileMenuOpen(false)}
            className="md:hidden w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-200 cursor-pointer"
            aria-label="Close navigation menu"
          >
            <X size={18} />
          </button>
        </div>
 
        {/* Navigation links */}
        <nav className="flex-1 px-3 space-y-1 py-3 overflow-y-auto">
          {menuItems.map((item) => {
            const isActive = activeTab === item.id;
            const Icon = item.icon;
 
            return (
              <button
                key={item.id}
                onClick={() => handleNavSelect(item.id)}
                className={`w-full flex items-center space-x-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 relative cursor-pointer ${
                  isActive
                    ? "bg-blue-600 text-white shadow-lg shadow-blue-600/15"
                    : "text-slate-300 hover:bg-slate-800 hover:text-white"
                }`}
              >
                <Icon size={18} className={isActive ? "text-white" : "text-slate-400"} />
                <span>{item.label}</span>
                {item.id === "ai" && (
                  <span className="absolute right-3 bg-gradient-to-r from-blue-400 to-indigo-400 text-slate-900 font-mono text-[9px] font-bold px-1.5 py-0.5 rounded-full uppercase animate-bounce">
                    AI
                  </span>
                )}
              </button>
            );
          })}
        </nav>
 
        {/* Footer info */}
        <div className="p-4 border-t border-slate-800 text-xs text-slate-500 space-y-2.5">
          {userEmail && (
            <div className="text-[10px] text-slate-400 truncate font-mono" title={userEmail}>
              {userEmail}
            </div>
          )}
          <div className="flex items-center justify-between font-mono text-[10px]">
            <span>Platform Status:</span>
            <span className="text-blue-400">Stable</span>
          </div>
          {onLogout && (
            <button
              onClick={onLogout}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-slate-800 hover:bg-rose-600/90 text-slate-200 hover:text-white text-xs font-semibold transition-all cursor-pointer border border-slate-700 hover:border-rose-500"
            >
              <LogOut size={14} />
              <span>Sign Out</span>
            </button>
          )}
        </div>
      </aside>
 
      {/* Main content viewport */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden md:h-screen print:overflow-visible print:h-auto print:block">
        
        {/* Top Navbar */}
        <header className="h-16 md:h-20 bg-white border-b border-slate-200 flex items-center justify-between gap-2 px-3 sm:px-4 md:px-6 shrink-0 shadow-sm z-10 print:hidden">
          
          {/* Page breadcrumb / Active state */}
          <div className="flex items-center space-x-2 sm:space-x-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 flex items-center justify-center text-slate-700 shrink-0 cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu size={18} />
            </button>
            <h2 className="text-sm sm:text-base md:text-lg font-bold text-slate-800 tracking-tight capitalize truncate">
              {menuItems.find((item) => item.id === activeTab)?.label || (activeTab === "settings" ? "Store Settings" : "Platform")}
            </h2>
            <div className="hidden lg:block h-4 w-[1px] bg-slate-200" />
            <div className="hidden lg:flex bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-full text-[11px] font-semibold text-blue-800 items-center space-x-1.5 shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
              <span>System Administrator</span>
            </div>
          </div>
 
          {/* Status tools */}
          <div className="flex items-center space-x-1.5 sm:space-x-2.5 md:space-x-3 shrink-0">
            
            {/* WhatsApp Gateway Quick Status */}
            <button
              onClick={onOpenWhatsAppManager}
              className={`flex items-center space-x-1.5 sm:space-x-2 px-2.5 sm:px-3.5 py-1.5 rounded-full text-xs font-bold transition-all shadow-sm cursor-pointer border ${
                whatsappStatus?.isConnected
                  ? "bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100"
                  : whatsappStatus?.online
                  ? "bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100 animate-pulse"
                  : "bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200"
              }`}
              title="Click to manage WhatsApp device connection & invoices"
            >
              <MessageCircle size={15} className={whatsappStatus?.isConnected ? "text-emerald-600" : "text-emerald-700"} />
              <span className="hidden md:inline">
                {whatsappStatus?.isConnected
                  ? `WhatsApp Linked${whatsappStatus.phone ? ` (+${whatsappStatus.phone})` : ""}`
                  : whatsappStatus?.online
                  ? "WhatsApp: Scan QR"
                  : "WhatsApp Gateway"}
              </span>
              <span className="hidden sm:inline md:hidden">WA</span>
              <span
                className={`w-2 h-2 rounded-full ${
                  whatsappStatus?.isConnected
                    ? "bg-emerald-500 shadow-sm shadow-emerald-500"
                    : whatsappStatus?.online
                    ? "bg-amber-500 animate-ping"
                    : "bg-slate-400"
                }`}
              />
            </button>

            {/* Real Database & Sync Status Indicator */}
            {(() => {
              const isDisconnected = offlineMode || dbStatus?.mode === "disconnected" || syncState === "error";
              const isLocalDb = !isDisconnected && dbStatus?.mode === "local";
              const isPending = !isDisconnected && (syncState === "syncing" || syncState === "pending");

              const badgeClass = isDisconnected
                ? "bg-rose-50 text-rose-700 border border-rose-200"
                : isLocalDb || isPending
                ? "bg-amber-50 text-amber-700 border border-amber-200"
                : "bg-blue-50 text-blue-700 border border-blue-200/50";

              const label = isDisconnected
                ? syncState === "error"
                  ? "DB Sync Error (Retrying)"
                  : "DB Disconnected (Saved Locally)"
                : isPending
                ? syncState === "syncing"
                  ? "Syncing to DB..."
                  : "Changes Pending Sync..."
                : isLocalDb
                ? "Local DB Mode"
                : dbStatus?.mode === "atlas"
                ? "Atlas DB Synced"
                : "Checking DB...";

              const title = isDisconnected
                ? syncError || dbStatus?.lastError || "Database disconnected. Edits are safely queued locally."
                : isLocalDb
                ? "Connected to Local MongoDB fallback (data may differ from Atlas)."
                : "Connected to MongoDB Atlas (non-destructive upsert sync).";

              return (
                <div
                  className={`flex items-center space-x-1.5 px-2 sm:px-3 py-1.5 rounded-full text-xs font-medium font-mono ${badgeClass}`}
                  title={title}
                >
                  {isDisconnected ? (
                    <WifiOff size={14} className="text-rose-500" />
                  ) : isLocalDb ? (
                    <Database size={14} className="text-amber-600" />
                  ) : (
                    <Wifi size={14} className={isPending ? "text-amber-500 animate-pulse" : "text-blue-500"} />
                  )}
                  <span className="hidden lg:inline">{label}</span>
                </div>
              );
            })()}
 
            {/* In-app alerts bell */}
            <div className="relative">
              <button
                onClick={() => setShowNotifications(!showNotifications)}
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full hover:bg-slate-100 flex items-center justify-center border border-slate-200 text-slate-600 relative transition-all cursor-pointer"
              >
                <Bell size={17} />
                {notifications.length > 0 && (
                  <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-rose-500 rounded-full border-2 border-white" />
                )}
              </button>
 
              {/* Notification dropdown card */}
              {showNotifications && (
                <div className="fixed sm:absolute right-3 sm:right-0 top-16 sm:top-auto sm:mt-2 w-[calc(100vw-1.5rem)] sm:w-80 max-w-sm bg-white border border-slate-200 rounded-2xl shadow-xl py-3 px-2 z-50 animate-in fade-in slide-in-from-top-3 duration-200">
                  <div className="flex items-center justify-between px-3 pb-2 border-b border-slate-100 mb-2">
                    <span className="font-bold text-xs text-slate-800">Operational Alerts</span>
                    <button
                      onClick={() => setNotifications([])}
                      className="text-[10px] text-blue-600 font-medium hover:underline cursor-pointer"
                    >
                      Clear all
                    </button>
                  </div>
                  {notifications.length === 0 ? (
                    <div className="text-center py-6 text-xs text-slate-400 italic">
                      No pending warnings.
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-60 overflow-y-auto">
                      {notifications.map((note, idx) => (
                        <div
                          key={idx}
                          className="p-2.5 hover:bg-slate-50 rounded-xl text-xs text-slate-700 leading-normal flex items-start space-x-2 border-l-2 border-amber-500 bg-amber-50/30"
                        >
                          <span className="text-amber-600 mt-0.5">•</span>
                          <span>{note}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
            
            {/* Store Settings Button */}
            <button
              onClick={() => setActiveTab(activeTab === "settings" ? "dashboard" : "settings")}
              className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center border transition-all cursor-pointer ${
                activeTab === "settings"
                  ? "bg-blue-600 text-white border-blue-600 shadow-md shadow-blue-500/20"
                  : "bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 hover:text-slate-800"
              }`}
              title="Store Settings"
              aria-label="Store Settings"
            >
              <Settings size={17} />
            </button>
 
          </div>
        </header>

        {/* DB / Sync Warning Banner */}
        {(dbWarning || dbStatus?.mode === "disconnected" || dbStatus?.mode === "local" || syncState === "error") && (
          <div className="print:hidden px-3 sm:px-4 md:px-6 pt-3 shrink-0">
            <div
              className={`flex items-start justify-between gap-3 px-4 py-2.5 rounded-xl text-xs border ${
                dbStatus?.mode === "disconnected" || syncState === "error"
                  ? "bg-rose-50 border-rose-200 text-rose-800"
                  : "bg-amber-50 border-amber-200 text-amber-800"
              }`}
            >
              <div className="flex items-start gap-2">
                <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                <span>
                  {dbWarning ||
                    (dbStatus?.mode === "local"
                      ? "Connected to Local MongoDB fallback instead of Atlas. Data may differ across devices."
                      : syncError || dbStatus?.lastError || "Database disconnected. Your changes are kept safely in browser storage and will retry automatically.")}
                </span>
              </div>
              {dbWarning && onDismissWarning && (
                <button
                  onClick={onDismissWarning}
                  className="font-semibold underline shrink-0 cursor-pointer"
                >
                  Dismiss
                </button>
              )}
            </div>
          </div>
        )}

        {/* Active Tab View Frame */}
        <main className="flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-4 md:p-6 relative print:p-0 print:overflow-visible print:block">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15 }}
            className="h-full"
          >
            {children}
          </motion.div>
        </main>
      </div>
    </div>
  );
}
