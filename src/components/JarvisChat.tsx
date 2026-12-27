/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { authFetch } from "../utils/auth";
import { motion, AnimatePresence } from "motion/react";
import {
  MessageSquare,
  X,
  Send,
  Trash2,
  Sparkles,
  RefreshCw
} from "lucide-react";
import { Product, Invoice, Customer, Expense, BusinessProfile } from "../types";

interface JarvisChatProps {
  products: Product[];
  invoices: Invoice[];
  customers: Customer[];
  expenses: Expense[];
  businessProfile: BusinessProfile;
}

export default function JarvisChat({
  products,
  invoices,
  customers,
  expenses,
  businessProfile
}: JarvisChatProps) {
  const [isOpen, setIsOpen] = React.useState(false);
  const [messages, setMessages] = React.useState<Array<{ role: "user" | "assistant"; content: string }>>([
    {
      role: "assistant",
      content: `Greetings, Sir! I am **Jarvis**, your sales optimization and growth marketing director. 

I have synchronized with your store ledgers, master inventory, and credit books. We have **${products.length} registered SKUs**, **${customers.length} business clients**, and tracked **₹${invoices.reduce((sum, i) => sum + i.grandTotal, 0).toLocaleString()}** in sales.

How shall we expand your market presence today? I can:
* 📢 **Draft ready-to-use WhatsApp/SMS campaigns** tailored to your active products.
* ⚡ **Identify high-margin SKUs** and engineer profitable bundling offers.
* 🎯 **Create customer retention plans** utilizing customer loyalty tiers and khata ledgers.`
    }
  ]);
  const [input, setInput] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const messagesEndRef = React.useRef<HTMLDivElement | null>(null);

  // Auto scroll to bottom of messages
  React.useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, loading]);

  const handleSend = async (customText?: string) => {
    const textToSend = customText || input;
    if (!textToSend.trim()) return;

    const userMessage = { role: "user" as const, content: textToSend };
    setMessages((prev) => [...prev, userMessage]);
    if (!customText) setInput("");
    setLoading(true);

    // Build the extremely rich, compacted live state summary to feed Jarvis
    const stateSummary = {
      businessProfile,
      totalSales: invoices.reduce((sum, i) => sum + i.grandTotal, 0),
      totalExpenses: expenses.reduce((sum, e) => sum + e.amount, 0),
      outstandingDues: customers.reduce((sum, c) => sum + c.outstandingBalance, 0),
      lowStockCount: products.filter((i) => i.stockLevel <= i.reorderPoint && i.type !== "service").length,
      productsCount: products.length,
      customersCount: customers.length,
      products: products.map((p) => ({
        name: p.name,
        sku: p.sku,
        category: p.category,
        brand: p.brand,
        price: p.sellingPrice,
        mrp: p.mrp,
        stock: p.stockLevel,
        reorder: p.reorderPoint
      })),
      customers: customers.map((c) => ({
        name: c.name,
        phone: c.phone,
        group: c.group,
        outstandingBalance: c.outstandingBalance,
        loyaltyPoints: c.loyaltyPoints
      }))
    };

    try {
      const response = await authFetch("/api/ai/jarvis", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          messages: [...messages, userMessage],
          stateSummary
        })
      });

      if (!response.ok) {
        throw new Error("Jarvis API request failed.");
      }

      const data = await response.json();
      setMessages((prev) => [...prev, { role: "assistant", content: data.response }]);
    } catch (error) {
      console.error("Jarvis connection error:", error);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: `**[System Error]** I was unable to compile a response, Sir. It seems the connection to the core servers was interrupted. Please ensure your \`GEMINI_API_KEY\` is configured correctly.`
        }
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleClear = () => {
    if (window.confirm("Sir, are you sure you want to clear our strategy briefing and reset Jarvis?")) {
      setMessages([
        {
          role: "assistant",
          content: "System briefing cleared. Ready for fresh operations, Sir. How can I help you grow your brand today?"
        }
      ]);
    }
  };

  return (
    <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end pointer-events-none print:hidden">
      
      {/* Expanded Chat Dialog */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 30, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 30, scale: 0.95 }}
            transition={{ type: "spring", duration: 0.3 }}
            className="w-[92vw] sm:w-[420px] h-[600px] max-h-[85vh] bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl flex flex-col overflow-hidden pointer-events-auto mb-4"
            id="jarvis-chat-panel"
          >
            {/* Header */}
            <div className="p-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center space-x-2.5">
                <div className="w-9 h-9 bg-gradient-to-tr from-blue-600 to-indigo-500 rounded-xl flex items-center justify-center text-white relative">
                  <Sparkles size={16} className="text-cyan-200 animate-pulse" />
                  <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-blue-500 rounded-full border-2 border-slate-950" />
                </div>
                <div>
                  <div className="flex items-center space-x-1.5">
                    <h3 className="font-bold text-sm text-slate-100 font-sans tracking-tight">Jarvis</h3>
                    <span className="bg-blue-900/40 text-blue-400 text-[9px] font-mono font-bold px-1.5 py-0.5 rounded-full uppercase tracking-wider">
                      Marketing Expert
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-400 flex items-center gap-1 font-mono">
                    <span className="inline-block w-1.5 h-1.5 rounded-full bg-blue-500" /> Connected to Live Ledger Data
                  </span>
                </div>
              </div>

              <div className="flex items-center space-x-2">
                <button
                  onClick={handleClear}
                  className="p-1.5 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-rose-400 transition-colors cursor-pointer"
                  title="Clear briefings"
                >
                  <Trash2 size={14} />
                </button>
                <button
                  onClick={() => setIsOpen(false)}
                  className="p-1.5 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-slate-100 transition-colors cursor-pointer"
                  title="Minimize"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Main scrollable body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-900/90 scrollbar-thin scrollbar-thumb-slate-800 scrollbar-track-transparent">
              {messages.map((m, idx) => (
                <div
                  key={idx}
                  className={`flex ${m.role === "user" ? "justify-end" : "justify-start"} items-start space-x-2`}
                >
                  {m.role !== "user" && (
                    <div className="w-7 h-7 bg-indigo-900/50 border border-indigo-700/50 rounded-lg flex items-center justify-center font-bold text-indigo-300 text-[10px] shrink-0">
                      JV
                    </div>
                  )}
                  <div
                    className={`p-3 rounded-2xl text-xs max-w-[82%] leading-relaxed whitespace-pre-wrap font-sans ${
                      m.role === "user"
                        ? "bg-blue-600 text-white rounded-tr-none font-medium shadow-md shadow-blue-600/10"
                        : "bg-slate-950/80 border border-slate-800 text-slate-200 rounded-tl-none font-normal"
                    }`}
                  >
                    {m.content}
                  </div>
                </div>
              ))}
              
              {loading && (
                <div className="flex justify-start items-center space-x-2 text-xs text-slate-400 font-mono pl-9 animate-pulse">
                  <RefreshCw size={12} className="animate-spin text-blue-400" />
                  <span>Jarvis is modeling promotional campaigns...</span>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Smart Prompt shortcuts deck */}
            <div className="px-4 py-2 bg-slate-950 border-t border-slate-800/80 flex flex-nowrap gap-2 overflow-x-auto scrollbar-none shrink-0 py-2.5">
              {[
                { label: "📢 Battery Monsoon Ad", prompt: "Sir, can you draft a high-converting WhatsApp promotion for our Batteries category targeting localized residential power cuts?" },
                { label: "🔥 Promote high margins", prompt: "Jarvis, audit our catalog and suggest a sales discount bundle focusing on our highest-margin batteries and inverters." },
                { label: "💳 Dues reminder copy", prompt: "Write a polite yet persuasive WhatsApp message to remind customers with outstanding credit dues to settle their accounts, offering a 2% discount if paid today." },
                { label: "🎁 Loyalty campaign", prompt: "Create a special customer loyalty reward broadcast offering extra points for invoices over ₹10,000 this weekend." }
              ].map((shortcut) => (
                <button
                  key={shortcut.label}
                  onClick={() => handleSend(shortcut.prompt)}
                  className="bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-blue-500 text-[10px] font-medium text-slate-300 hover:text-white px-2.5 py-1.5 rounded-full transition-all cursor-pointer shrink-0 whitespace-nowrap"
                >
                  {shortcut.label}
                </button>
              ))}
            </div>

            {/* Footer Input form */}
            <div className="p-3 bg-slate-950 border-t border-slate-800 flex items-center space-x-2 shrink-0">
              <input
                type="text"
                placeholder="Ask Jarvis to draft local campaigns, ads, or audit stock..."
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSend()}
                className="flex-1 text-xs bg-slate-900 text-slate-100 rounded-xl px-4 py-2.5 outline-none border border-slate-800 focus:border-blue-500 transition-colors placeholder:text-slate-500"
              />
              <button
                onClick={() => handleSend()}
                className="bg-blue-600 hover:bg-blue-500 text-white w-10 h-10 rounded-xl flex items-center justify-center transition-all shadow-md shadow-blue-500/10 cursor-pointer shrink-0"
              >
                <Send size={14} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating circular toggle button */}
      <motion.button
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        onClick={() => setIsOpen(!isOpen)}
        className="pointer-events-auto bg-slate-900 border border-slate-800 text-white p-4 rounded-full shadow-2xl flex items-center space-x-2 cursor-pointer z-50 hover:bg-slate-950 group"
        id="jarvis-toggle-button"
        title="Chat with Jarvis"
      >
        <div className="relative">
          <MessageSquare className="text-blue-400 group-hover:text-blue-300 transition-colors" size={22} />
          <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-blue-500 rounded-full border-2 border-slate-900" />
        </div>
        <span className="font-semibold text-xs pr-1 font-sans tracking-tight text-slate-100">
          Ask Jarvis
        </span>
      </motion.button>

    </div>
  );
}
