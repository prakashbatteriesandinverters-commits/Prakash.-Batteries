/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from "react";
import Layout from "./components/Layout";
import Dashboard from "./components/Dashboard";
import BillingManager from "./components/BillingManager";
import InventoryManager from "./components/InventoryManager";
import PurchasesManager from "./components/PurchasesManager";
import CustomersView from "./components/CustomersView";
import AccountingManager from "./components/AccountingManager";
import StoreSettings from "./components/StoreSettings";
import JarvisChat from "./components/JarvisChat";
import AutoWhatsAppSender from './components/AutoWhatsAppSender';
import WhatsAppManagerModal from './components/WhatsAppManagerModal';
import LoginScreen from "./components/LoginScreen";
import { getWhatsAppStatus, WhatsAppStatusResponse } from "./utils/whatsapp";
import {
  AuthUser,
  authFetch,
  clearAuthSession,
  getAuthToken,
  getStoredUser,
  onUnauthorized
} from "./utils/auth";

import {
  Product,
  Customer,
  Vendor,
  Invoice,
  PurchaseBill,
  Expense,
  Warehouse,
  WarehouseStock,
  StockTransfer,
  StockAdjustment,
  BusinessProfile,
  AuditLog,
  UserRole
} from "./types";

import {
  initialProducts,
  initialCustomers,
  initialVendors,
  initialInvoices,
  initialPurchaseBills,
  initialExpenses,
  initialWarehouses,
  initialWarehouseStocks,
  initialTransfers,
  initialAdjustments,
  initialBusinessProfile
} from "./data/mockData";

export default function App() {
  // ---------------------------------------------------------
  // Authentication State (Gates entire dashboard & API calls)
  // Restores immediately from localStorage/sessionStorage so you
  // don't have to sign in on every reload, while still validating
  // the signed token in the background against /api/auth/me.
  // ---------------------------------------------------------
  const [authUser, setAuthUser] = React.useState<AuthUser | null>(() => {
    const token = getAuthToken();
    const stored = getStoredUser();
    return token && stored ? stored : null;
  });
  const [authChecking, setAuthChecking] = React.useState(() => {
    const token = getAuthToken();
    const stored = getStoredUser();
    return Boolean(token && !stored);
  });

  React.useEffect(() => {
    const unsubscribe = onUnauthorized(() => {
      setAuthUser(null);
      setDbLoading(true);
      dbLoadSucceededRef.current = false;
    });
    return unsubscribe;
  }, []);

  React.useEffect(() => {
    let active = true;
    const token = getAuthToken();
    if (!token) {
      setAuthChecking(false);
      return;
    }

    authFetch("/api/auth/me")
      .then(async (res) => {
        if (res.status === 401) {
          // Invalid/expired token — authFetch already clears storage & notifies
          return;
        }
        if (!res.ok) return;
        const data = await res.json().catch(() => ({}));
        if (active && data?.authenticated && data?.user) {
          setAuthUser(data.user);
        }
      })
      .catch(() => {
        // Keep cached local session when offline or switching networks
      })
      .finally(() => {
        if (active) setAuthChecking(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
    } catch (_) {}
    clearAuthSession();
    setAuthUser(null);
    setWhatsappStatus(null);
    setIsWhatsAppModalOpen(false);
    setDbLoading(true);
    dbLoadSucceededRef.current = false;
  };

  // ---------------------------------------------------------
  // Local-First State Initializers (localStorage Persistence)
  // ---------------------------------------------------------
  const [activeTab, setActiveTab] = React.useState<string>("dashboard");
  const activeRole = UserRole.OWNER;
  const [offlineMode, setOfflineMode] = React.useState(true);
  const [autoSendQueue, setAutoSendQueue] = useState<Invoice[]>([]);
  const [isWhatsAppModalOpen, setIsWhatsAppModalOpen] = useState(false);
  const [whatsappStatus, setWhatsappStatus] = useState<WhatsAppStatusResponse | null>(null);

  // Monitor WhatsApp Gateway connection state (only when signed in)
  React.useEffect(() => {
    if (!authUser) return;
    let isMounted = true;
    const checkStatus = async () => {
      try {
        const s = await getWhatsAppStatus();
        if (isMounted) setWhatsappStatus(s);
      } catch (_) {}
    };

    checkStatus();
    const interval = setInterval(checkStatus, 5000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [authUser]);


  // Core Data Lists
  const [dbLoading, setDbLoading] = React.useState(true);
  const dbLoadSucceededRef = React.useRef(false);
  const lastSyncedPayloadRef = React.useRef<string | null>(null);
  const skipNextSyncRef = React.useRef(true);
  const pendingPayloadRef = React.useRef<any | null>(null);
  const syncInFlightRef = React.useRef(false);
  const [dbStatus, setDbStatus] = React.useState<{
    connected: boolean;
    mode: "atlas" | "local" | "disconnected" | "unknown";
    lastError?: string | null;
  }>({ connected: false, mode: "unknown", lastError: null });
  const [syncState, setSyncState] = React.useState<"idle" | "syncing" | "synced" | "pending" | "error">("idle");
  const [syncError, setSyncError] = React.useState<string | null>(null);
  const [dbWarning, setDbWarning] = React.useState<string | null>(null);
  const [products, setProducts] = React.useState<Product[]>([]);
  const [customers, setCustomers] = React.useState<Customer[]>([]);
  const [vendors, setVendors] = React.useState<Vendor[]>([]);
  const [invoices, setInvoices] = React.useState<Invoice[]>([]);
  const [purchaseBills, setPurchaseBills] = React.useState<PurchaseBill[]>([]);
  const [expenses, setExpenses] = React.useState<Expense[]>([]);
  const [warehouses, setWarehouses] = React.useState<Warehouse[]>([]);
  const [warehouseStocks, setWarehouseStocks] = React.useState<WarehouseStock[]>([]);
  const [transfers, setTransfers] = React.useState<StockTransfer[]>([]);
  const [adjustments, setAdjustments] = React.useState<StockAdjustment[]>([]);
  const [businessProfile, setBusinessProfile] = React.useState<BusinessProfile>(initialBusinessProfile);
  const [auditLogs, setAuditLogs] = React.useState<AuditLog[]>([]);

  // ---------------------------------------------------------
  // Fetch from MongoDB on Load (only when authenticated)
  // ---------------------------------------------------------
  React.useEffect(() => {
    if (!authUser) return;
    const loadLocal = (key: string, initial: any) => {
      const val = localStorage.getItem(key);
      return val ? JSON.parse(val) : initial;
    };

    const migrateCategories = (prods: any[]) => prods.map(p => {
      let cat = p.category;
      if (cat === "Inverters & UPS") cat = "Inverters";
      if (cat === "Accessories") cat = "Services";
      if (cat === "Electronics") cat = "Services";
      if (cat === "Solar Batteries" || cat === "Solar") cat = "Batteries";
      return { ...p, category: cat };
    });

    const migrateOldDocNumbers = (invList: any[]): Invoice[] => {
      if (!Array.isArray(invList)) return [];

      const getDateStr = (dateVal: any): string => {
        if (dateVal) {
          const ymd = String(dateVal).match(/^(\d{4})-(\d{2})-(\d{2})/);
          if (ymd) return `${ymd[3]}${ymd[2]}${ymd[1]}`;
          const d = new Date(dateVal);
          if (!isNaN(d.getTime())) {
            return `${String(d.getDate()).padStart(2, '0')}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getFullYear())}`;
          }
        }
        return "13112026";
      };

      const hasLegacyOrNeedNorm =
        localStorage.getItem('pbi_seq_normalized_v2') !== 'done' ||
        invList.some(inv => inv.invoiceNo && !/^(INV|QUO)\d{8}\d{2,}$/i.test(inv.invoiceNo));

      const normalizedList = invList.map(inv => {
        const cleanedCustomerName = typeof inv.customerName === 'string'
          ? inv.customerName.replace(/^((?:Mr|Mrs|Ms|Miss|Dr|Prof)\.)\s+(?:\1\s+)+/i, '$1 ').trim()
          : inv.customerName;
        if (inv.invoiceNo && !/^(INV|QUO)\d{8}\d{2,}$/i.test(inv.invoiceNo)) {
          const isQuo = inv.type === 'Quotation' || (typeof inv.invoiceNo === 'string' && inv.invoiceNo.toUpperCase().startsWith('QUO'));
          const prefix = isQuo ? 'QUO' : 'INV';
          const dateStr = getDateStr(inv.date);
          const numMatch = String(inv.invoiceNo).match(/\d+$/);
          const seq = numMatch ? String(parseInt(numMatch[0], 10)).padStart(2, '0') : "01";
          return {
            ...inv,
            customerName: cleanedCustomerName,
            type: isQuo ? 'Quotation' : 'Invoice',
            invoiceNo: `${prefix}${dateStr}${seq}`
          };
        }
        return cleanedCustomerName !== inv.customerName
          ? { ...inv, customerName: cleanedCustomerName }
          : inv;
      });

      if (!hasLegacyOrNeedNorm) {
        return normalizedList;
      }

      // One-time chronological per-(type, date) renumbering (01, 02, 03...)
      const groups = new Map<string, number[]>();
      normalizedList.forEach((inv, idx) => {
        const isQuo = inv.type === 'Quotation' || (typeof inv.invoiceNo === 'string' && inv.invoiceNo.toUpperCase().startsWith('QUO'));
        const prefix = isQuo ? 'QUO' : 'INV';
        const dateStr = getDateStr(inv.date);
        const key = `${prefix}|${dateStr}`;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key)!.push(idx);
      });

      const result = [...normalizedList];
      groups.forEach((indices, key) => {
        const [prefix, dateStr] = key.split('|');
        indices.sort((ia, ib) => {
          const a = result[ia];
          const b = result[ib];
          const ta = new Date(a.date || 0).getTime();
          const tb = new Date(b.date || 0).getTime();
          if (ta !== tb) return ta - tb;
          const tsA = parseInt(String(a.id || '').match(/(\d{10,})$/)?.[1] || '0', 10);
          const tsB = parseInt(String(b.id || '').match(/(\d{10,})$/)?.[1] || '0', 10);
          if (tsA && tsB && tsA !== tsB) return tsA - tsB;
          const na = parseInt(String(a.invoiceNo || '').match(/(\d+)$/)?.[1] || '0', 10);
          const nb = parseInt(String(b.invoiceNo || '').match(/(\d+)$/)?.[1] || '0', 10);
          if (na !== nb) return na - nb;
          return ia - ib;
        });

        indices.forEach((origIdx, seqIdx) => {
          const targetNo = `${prefix}${dateStr}${String(seqIdx + 1).padStart(2, '0')}`;
          const targetType = prefix === 'QUO' ? 'Quotation' : 'Invoice';
          result[origIdx] = {
            ...result[origIdx],
            type: targetType,
            invoiceNo: targetNo
          };
        });
      });

      localStorage.setItem('pbi_seq_normalized_v2', 'done');
      return result;
    };

    const safeLocalArray = (key: string): any[] => {
      try {
        const val = localStorage.getItem(key);
        const parsed = val ? JSON.parse(val) : [];
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    };

    const resolveCollectionWithBackup = (key: string, serverData: any): { data: any[]; backedUp: boolean } => {
      const localExisting = safeLocalArray(key);
      if (Array.isArray(serverData)) {
        if (serverData.length === 0 && localExisting.length > 0) {
          // Never silently wipe non-empty localStorage when DB returns empty
          try {
            localStorage.setItem(`${key}_local_backup`, JSON.stringify(localExisting));
          } catch (_) {}
          return { data: serverData, backedUp: true };
        }
        try {
          localStorage.setItem(key, JSON.stringify(serverData));
        } catch (_) {}
        return { data: serverData, backedUp: false };
      }
      return { data: localExisting, backedUp: false };
    };

    const flushPendingDeletes = async () => {
      try {
        const raw = localStorage.getItem("pbi_pending_deletes");
        if (!raw) return;
        const queue = JSON.parse(raw);
        if (!Array.isArray(queue) || queue.length === 0) return;
        const remaining: any[] = [];
        for (const reqBody of queue) {
          try {
            const r = await authFetch("/api/db/delete", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(reqBody),
            });
            if (!r.ok) remaining.push(reqBody);
          } catch {
            remaining.push(reqBody);
          }
        }
        if (remaining.length > 0) {
          localStorage.setItem("pbi_pending_deletes", JSON.stringify(remaining));
        } else {
          localStorage.removeItem("pbi_pending_deletes");
        }
      } catch (_) {}
    };

    const hydrateFromServer = () => {
      // Fetch live DB status first/alongside load
      authFetch('/api/db/status')
        .then(r => r.json())
        .then(status => setDbStatus(status))
        .catch(() => setDbStatus({ connected: false, mode: "disconnected", lastError: "Backend unreachable" }));

      const hasLocalUnsynced = localStorage.getItem("pbi_has_unsynced_changes") === "true";

      authFetch('/api/db/load')
        .then(async res => {
          const body = await res.json().catch(() => ({}));
          if (!res.ok) {
            throw new Error(body?.error || `DB load failed (HTTP ${res.status})`);
          }
          return body;
        })
        .then(data => {
          const warnings: string[] = [];

          // If localStorage has unsynced edits from before reload, keep local snapshot and warn instead of overwriting
          if (hasLocalUnsynced) {
            const nextProducts = migrateCategories(safeLocalArray('products'));
            const nextCustomers = safeLocalArray('customers');
            const nextVendors = safeLocalArray('vendors');
            const nextInvoices = migrateOldDocNumbers(safeLocalArray('invoices'));
            const nextPurchaseBills = safeLocalArray('purchaseBills');
            const nextExpenses = safeLocalArray('expenses');
            const nextWarehouses = safeLocalArray('warehouses').length > 0 ? safeLocalArray('warehouses') : initialWarehouses;
            const nextWarehouseStocks = safeLocalArray('warehouseStocks');
            const nextTransfers = safeLocalArray('transfers');
            const nextAdjustments = safeLocalArray('adjustments');
            const nextAuditLogs = safeLocalArray('auditLogs');
            const nextProfile = loadLocal('businessProfile', initialBusinessProfile);

            skipNextSyncRef.current = true;
            setProducts(nextProducts);
            setCustomers(nextCustomers);
            setVendors(nextVendors);
            setInvoices(nextInvoices);
            setPurchaseBills(nextPurchaseBills);
            setExpenses(nextExpenses);
            setWarehouses(nextWarehouses);
            setWarehouseStocks(nextWarehouseStocks);
            setTransfers(nextTransfers);
            setAdjustments(nextAdjustments);
            setAuditLogs(nextAuditLogs);
            setBusinessProfile(nextProfile);

            pendingPayloadRef.current = {
              products: nextProducts,
              customers: nextCustomers,
              vendors: nextVendors,
              invoices: nextInvoices,
              purchaseBills: nextPurchaseBills,
              expenses: nextExpenses,
              warehouses: nextWarehouses,
              warehouseStocks: nextWarehouseStocks,
              transfers: nextTransfers,
              adjustments: nextAdjustments,
              businessProfile: nextProfile,
              auditLogs: nextAuditLogs
            };
            lastSyncedPayloadRef.current = null; // allow retry flush
            dbLoadSucceededRef.current = true;
            setSyncState("pending");
            setDbWarning("Found unsynced local changes from your previous session — syncing safely (upsert-only)...");
            setDbLoading(false);
            flushPendingDeletes();
            return;
          }

          const prodRes = resolveCollectionWithBackup('products', data.products);
          const nextProducts = migrateCategories(prodRes.data);
          if (prodRes.backedUp) warnings.push('products');

          const custRes = resolveCollectionWithBackup('customers', data.customers);
          const nextCustomers = custRes.data;
          if (custRes.backedUp) warnings.push('customers');

          const vendRes = resolveCollectionWithBackup('vendors', data.vendors);
          const nextVendors = vendRes.data;
          if (vendRes.backedUp) warnings.push('vendors');

          const invRes = resolveCollectionWithBackup('invoices', data.invoices);
          const nextInvoices = migrateOldDocNumbers(invRes.data);
          if (!invRes.backedUp && Array.isArray(data.invoices)) {
            localStorage.setItem('invoices', JSON.stringify(nextInvoices));
          }
          if (invRes.backedUp) warnings.push('invoices');

          const pbRes = resolveCollectionWithBackup('purchaseBills', data.purchaseBills);
          const nextPurchaseBills = pbRes.data;
          if (pbRes.backedUp) warnings.push('purchaseBills');

          const expRes = resolveCollectionWithBackup('expenses', data.expenses);
          const nextExpenses = expRes.data;
          if (expRes.backedUp) warnings.push('expenses');

          let nextWarehouses: Warehouse[];
          if (Array.isArray(data.warehouses) && data.warehouses.length > 0) {
            nextWarehouses = data.warehouses;
            localStorage.setItem('warehouses', JSON.stringify(data.warehouses));
          } else {
            const localWh = safeLocalArray('warehouses');
            nextWarehouses = localWh.length > 0 ? localWh : initialWarehouses;
            localStorage.setItem('warehouses', JSON.stringify(nextWarehouses));
          }

          const wsRes = resolveCollectionWithBackup('warehouseStocks', data.warehouseStocks);
          const nextWarehouseStocks = wsRes.data;

          const trRes = resolveCollectionWithBackup('transfers', data.transfers);
          const nextTransfers = trRes.data;

          const adjRes = resolveCollectionWithBackup('adjustments', data.adjustments);
          const nextAdjustments = adjRes.data;

          const logRes = resolveCollectionWithBackup('auditLogs', data.auditLogs);
          const nextAuditLogs = logRes.data;

          let nextProfile: BusinessProfile;
          if (data.businessProfile && data.businessProfile.name) {
            const prof = { ...data.businessProfile };
            if (!prof.address || prof.address.includes('Rakshak Nagar, Kharadi, Pune') || prof.address.includes('City Plaza') || prof.address.includes('opp.') || prof.address.includes('OOP') || !prof.address.includes('Maharashtra - 411014')) {
              prof.address = initialBusinessProfile.address;
            }
            if (prof.gstin === '09AAPPP8472P1ZN' || !prof.gstin) {
              prof.gstin = initialBusinessProfile.gstin;
              prof.pan = initialBusinessProfile.pan;
            }
            if (!prof.phone || prof.phone.includes('98123') || prof.phone === '9812345678' || prof.phone === '+91 98765 43210') {
              prof.phone = initialBusinessProfile.phone;
            }
            if (!prof.email || prof.email === 'contact@prakashbattery.in' || prof.email === 'contact@prakash.in' || prof.email === 'hello.abconsultancy@gmail.com') {
              prof.email = initialBusinessProfile.email;
            }
            if (!prof.whatsappMessageTemplate || !prof.whatsappMessageTemplate.includes('https://maps.app.goo.gl/thEVFvbvokxbUsk38')) {
              prof.whatsappMessageTemplate = initialBusinessProfile.whatsappMessageTemplate;
            }
            if (!prof.invoicePrefix || prof.invoicePrefix === 'INV000A' || prof.invoicePrefix.includes('000A')) {
              prof.invoicePrefix = initialBusinessProfile.invoicePrefix;
            }
            nextProfile = prof;
            localStorage.setItem('businessProfile', JSON.stringify(prof));
          } else {
            const localProfile = loadLocal('businessProfile', initialBusinessProfile);
            if (!localProfile.address || localProfile.address.includes('Rakshak Nagar, Kharadi, Pune') || localProfile.address.includes('City Plaza') || localProfile.address.includes('opp.') || localProfile.address.includes('OOP') || !localProfile.address.includes('Maharashtra - 411014')) {
              localProfile.address = initialBusinessProfile.address;
            }
            if (localProfile.gstin === '09AAPPP8472P1ZN' || !localProfile.gstin) {
              localProfile.gstin = initialBusinessProfile.gstin;
              localProfile.pan = initialBusinessProfile.pan;
            }
            if (!localProfile.phone || localProfile.phone.includes('98123') || localProfile.phone === '9812345678' || localProfile.phone === '+91 98765 43210') {
              localProfile.phone = initialBusinessProfile.phone;
            }
            if (!localProfile.email || localProfile.email === 'contact@prakashbattery.in' || localProfile.email === 'contact@prakash.in' || localProfile.email === 'hello.abconsultancy@gmail.com') {
              localProfile.email = initialBusinessProfile.email;
            }
            if (!localProfile.whatsappMessageTemplate || !localProfile.whatsappMessageTemplate.includes('https://maps.app.goo.gl/thEVFvbvokxbUsk38')) {
              localProfile.whatsappMessageTemplate = initialBusinessProfile.whatsappMessageTemplate;
            }
            if (!localProfile.invoicePrefix || localProfile.invoicePrefix === 'INV000A' || localProfile.invoicePrefix.includes('000A')) {
              localProfile.invoicePrefix = initialBusinessProfile.invoicePrefix;
            }
            localStorage.setItem('businessProfile', JSON.stringify(localProfile));
            nextProfile = localProfile;
          }

          if (warnings.length > 0) {
            setDbWarning(`Database returned 0 records for: ${warnings.join(', ')}. Your previous local cache was preserved under *_local_backup keys.`);
          } else {
            setDbWarning(null);
          }

          // Snapshot baseline so hydration NEVER triggers a blind POST /api/db/sync
          const baselinePayload = {
            products: nextProducts,
            customers: nextCustomers,
            vendors: nextVendors,
            invoices: nextInvoices,
            purchaseBills: nextPurchaseBills,
            expenses: nextExpenses,
            warehouses: nextWarehouses,
            warehouseStocks: nextWarehouseStocks,
            transfers: nextTransfers,
            adjustments: nextAdjustments,
            businessProfile: nextProfile,
            auditLogs: nextAuditLogs
          };
          lastSyncedPayloadRef.current = JSON.stringify(baselinePayload);
          skipNextSyncRef.current = true;

          setProducts(nextProducts);
          setCustomers(nextCustomers);
          setVendors(nextVendors);
          setInvoices(nextInvoices);
          setPurchaseBills(nextPurchaseBills);
          setExpenses(nextExpenses);
          setWarehouses(nextWarehouses);
          setWarehouseStocks(nextWarehouseStocks);
          setTransfers(nextTransfers);
          setAdjustments(nextAdjustments);
          setAuditLogs(nextAuditLogs);
          setBusinessProfile(nextProfile);

          dbLoadSucceededRef.current = true;
          setSyncState("synced");
          setSyncError(null);
          setDbLoading(false);
          flushPendingDeletes();
        })
        .catch(err => {
          console.error("Failed to load from DB, using localStorage", err);
          skipNextSyncRef.current = true;
          setProducts(migrateCategories(safeLocalArray('products')));
          setCustomers(safeLocalArray('customers'));
          setVendors(safeLocalArray('vendors'));
          setInvoices(migrateOldDocNumbers(safeLocalArray('invoices')));
          setPurchaseBills(safeLocalArray('purchaseBills'));
          setExpenses(safeLocalArray('expenses'));
          const localWh = safeLocalArray('warehouses');
          setWarehouses(localWh.length > 0 ? localWh : initialWarehouses);
          setWarehouseStocks(safeLocalArray('warehouseStocks'));
          setTransfers(safeLocalArray('transfers'));
          setAdjustments(safeLocalArray('adjustments'));
          setAuditLogs(safeLocalArray('auditLogs'));
          
          const localProfile = loadLocal('businessProfile', initialBusinessProfile);
          if (!localProfile.address || localProfile.address.includes('Rakshak Nagar, Kharadi, Pune') || localProfile.address.includes('City Plaza') || localProfile.address.includes('opp.') || localProfile.address.includes('OOP') || !localProfile.address.includes('Maharashtra - 411014')) {
            localProfile.address = initialBusinessProfile.address;
          }
          if (localProfile.gstin === '09AAPPP8472P1ZN' || !localProfile.gstin) {
            localProfile.gstin = initialBusinessProfile.gstin;
            localProfile.pan = initialBusinessProfile.pan;
          }
          if (!localProfile.email || localProfile.email === 'contact@prakashbattery.in' || localProfile.email === 'contact@prakash.in' || localProfile.email === 'hello.abconsultancy@gmail.com') {
            localProfile.email = initialBusinessProfile.email;
          }
          if (!localProfile.invoicePrefix || localProfile.invoicePrefix === 'INV000A' || localProfile.invoicePrefix.includes('000A')) {
            localProfile.invoicePrefix = initialBusinessProfile.invoicePrefix;
          }
          localStorage.setItem('businessProfile', JSON.stringify(localProfile));
          setBusinessProfile(localProfile);

          setDbStatus(prev => ({ ...prev, connected: false, mode: "disconnected", lastError: err?.message || "DB unreachable" }));
          setSyncState("error");
          setSyncError(err?.message || "Database unreachable. Showing cached local data.");
          setDbLoading(false);
        });
    };

    hydrateFromServer();
  }, [authUser]);

  // Helper to push pending payload to MongoDB (upsert-only, with explicit error checking)
  const pushSyncToDb = React.useCallback(async (payload: any, serialized: string) => {
    if (syncInFlightRef.current) return;
    syncInFlightRef.current = true;
    setSyncState("syncing");
    try {
      const res = await authFetch('/api/db/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: serialized
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || body?.success === false) {
        throw new Error(body?.error || `Sync failed (HTTP ${res.status})`);
      }
      lastSyncedPayloadRef.current = serialized;
      pendingPayloadRef.current = null;
      localStorage.removeItem("pbi_has_unsynced_changes");
      setSyncState("synced");
      setSyncError(null);
      if (body?.dbMode) {
        setDbStatus(prev => ({ ...prev, connected: true, mode: body.dbMode, lastError: null }));
      }
    } catch (err: any) {
      const msg = err?.message || "Failed to sync to DB";
      console.error("Failed to sync to DB:", msg);
      pendingPayloadRef.current = payload;
      localStorage.setItem("pbi_has_unsynced_changes", "true");
      setSyncState("error");
      setSyncError(msg);
    } finally {
      syncInFlightRef.current = false;
    }
  }, []);

  // Poll /api/db/status and auto-retry pending syncs or reconnect after network switches
  React.useEffect(() => {
    if (!authUser) return;
    let mounted = true;
    const checkDbAndRetry = async () => {
      try {
        const res = await authFetch('/api/db/status');
        const status = await res.json();
        if (!mounted) return;
        setDbStatus(status);

        if (status.connected) {
          // Replay any queued explicit deletes
          const rawDel = localStorage.getItem("pbi_pending_deletes");
          if (rawDel) {
            try {
              const queue = JSON.parse(rawDel);
              if (Array.isArray(queue) && queue.length > 0) {
                const remaining: any[] = [];
                for (const reqBody of queue) {
                  try {
                    const r = await authFetch("/api/db/delete", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify(reqBody),
                    });
                    if (!r.ok) remaining.push(reqBody);
                  } catch {
                    remaining.push(reqBody);
                  }
                }
                if (remaining.length > 0) {
                  localStorage.setItem("pbi_pending_deletes", JSON.stringify(remaining));
                } else {
                  localStorage.removeItem("pbi_pending_deletes");
                }
              }
            } catch (_) {}
          }

          // Flush pending unsynced state edits safely (upsert-only)
          if (pendingPayloadRef.current && !syncInFlightRef.current) {
            const serialized = JSON.stringify(pendingPayloadRef.current);
            await pushSyncToDb(pendingPayloadRef.current, serialized);
          } else if (!dbLoadSucceededRef.current && !dbLoading) {
            // Re-run load if initial DB load failed while offline
            const loadRes = await authFetch('/api/db/load');
            if (loadRes.ok) {
              const hasUnsynced = localStorage.getItem("pbi_has_unsynced_changes") === "true";
              if (!hasUnsynced) {
                window.location.reload();
              }
            }
          }
        }
      } catch {
        if (mounted) {
          setDbStatus({ connected: false, mode: "disconnected", lastError: "Server unreachable" });
        }
      }
    };

    const interval = setInterval(checkDbAndRetry, 10000);
    window.addEventListener("online", checkDbAndRetry);
    return () => {
      mounted = false;
      clearInterval(interval);
      window.removeEventListener("online", checkDbAndRetry);
    };
  }, [authUser, dbLoading, pushSyncToDb]);

  // ---------------------------------------------------------
  // Sync States on Change Effect (MongoDB - Upsert Only, Only When Changed)
  // ---------------------------------------------------------
  React.useEffect(() => {
    if (dbLoading) return;

    if (skipNextSyncRef.current) {
      skipNextSyncRef.current = false;
      return;
    }

    const payload = {
      products,
      customers,
      vendors,
      invoices,
      purchaseBills,
      expenses,
      warehouses,
      warehouseStocks,
      transfers,
      adjustments,
      businessProfile,
      auditLogs
    };

    const serialized = JSON.stringify(payload);
    // Skip redundant syncs when state matches what was already loaded/synced from MongoDB
    if (lastSyncedPayloadRef.current && serialized === lastSyncedPayloadRef.current) {
      return;
    }

    pendingPayloadRef.current = payload;
    localStorage.setItem("pbi_has_unsynced_changes", "true");
    setSyncState("pending");

    // Debounce the sync to avoid hammering the DB
    const timeoutId = setTimeout(() => {
      // Always save to localStorage as a robust fallback
      try {
        localStorage.setItem('products', JSON.stringify(products));
        localStorage.setItem('customers', JSON.stringify(customers));
        localStorage.setItem('vendors', JSON.stringify(vendors));
        localStorage.setItem('invoices', JSON.stringify(invoices));
        localStorage.setItem('purchaseBills', JSON.stringify(purchaseBills));
        localStorage.setItem('expenses', JSON.stringify(expenses));
        localStorage.setItem('warehouses', JSON.stringify(warehouses));
        localStorage.setItem('warehouseStocks', JSON.stringify(warehouseStocks));
        localStorage.setItem('transfers', JSON.stringify(transfers));
        localStorage.setItem('adjustments', JSON.stringify(adjustments));
        localStorage.setItem('auditLogs', JSON.stringify(auditLogs));
        localStorage.setItem('businessProfile', JSON.stringify(businessProfile));
      } catch (err) {
        console.warn("localStorage save warning:", err);
      }

      if (!dbLoadSucceededRef.current) {
        setSyncState("error");
        setSyncError("Waiting for database connection — changes saved locally.");
        return;
      }

      pushSyncToDb(payload, serialized);
    }, 500);

    return () => clearTimeout(timeoutId);
  }, [
    dbLoading, pushSyncToDb,
    products, customers, vendors, invoices, purchaseBills, expenses, 
    warehouses, warehouseStocks, transfers, adjustments, businessProfile, auditLogs
  ]);
  // Network offline mode simulation status helper
  React.useEffect(() => {
    const handleOnline = () => setOfflineMode(false);
    const handleOffline = () => setOfflineMode(true);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    // Initial check
    setOfflineMode(!navigator.onLine);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  // ---------------------------------------------------------
  // Event Mutators & Core Workflows
  // ---------------------------------------------------------
  const handleLogAudit = (action: string, details: string) => {
    const newLog: AuditLog = {
      id: `audit-${Date.now()}`,
      userId: `user-${activeRole.toLowerCase()}`,
      userName: `${activeRole} Admin`,
      role: activeRole,
      action,
      details,
      timestamp: new Date().toISOString()
    };
    setAuditLogs((prev) => [...prev, newLog]);
  };

  const handleAddProduct = (newProduct: Product) => {
    setProducts((prev) => [...prev, newProduct]);
    // Create zero warehouse stock assignments across all active godowns
    const freshStocks: WarehouseStock[] = warehouses.map((w) => ({
      warehouseId: w.id,
      productId: newProduct.id,
      stock: newProduct.stockLevel // initial stock
    }));
    setWarehouseStocks((prev) => [...prev, ...freshStocks]);
  };

  const handleDeleteProduct = (productId: string) => {
    setProducts((prev) => prev.filter((i) => i.id !== productId));
    setWarehouseStocks((prev) => prev.filter((ws) => ws.productId !== productId));

    // Explicit deletion against MongoDB (since /api/db/sync is now upsert-only)
    const deleteRequests = [
      { collection: "products", id: productId },
      { collection: "warehouseStocks", productId }
    ];
    deleteRequests.forEach(async (reqBody) => {
      try {
        const res = await authFetch("/api/db/delete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(reqBody)
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
      } catch {
        try {
          const existing = JSON.parse(localStorage.getItem("pbi_pending_deletes") || "[]");
          existing.push(reqBody);
          localStorage.setItem("pbi_pending_deletes", JSON.stringify(existing));
        } catch (_) {}
      }
    });
  };

  const handleEditProduct = (updatedProduct: Product) => {
    setProducts((prev) => prev.map((p) => p.id === updatedProduct.id ? updatedProduct : p));
  };

  const handleAddInvoice = async (newInv: Invoice) => {
    const isStrictFormat = (no?: string) => Boolean(no && /^(INV|QUO)\d{8}\d{2,}$/i.test(no.trim()));
    let finalInv = { ...newInv };

    // Optimistically add with the clean sequential number right away so UI never flashes stale server numbers
    setInvoices((prev) => {
      const filtered = prev.filter(i => i.id !== finalInv.id && i.invoiceNo !== finalInv.invoiceNo);
      return [...filtered, finalInv];
    });

    try {
      const res = await authFetch("/api/invoices/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newInv)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || `HTTP ${res.status}`);
      }
      if (data.success && data.invoice) {
        const serverNo = String(data.invoice.invoiceNo || "").trim();
        const clientNo = String(newInv.invoiceNo || "").trim();
        const serverHasValidFormat = isStrictFormat(serverNo);
        const clientHasValidFormat = isStrictFormat(clientNo);

        // Protect against an un-restarted backend returning legacy formats (e.g. INV000A51) or jumped counters
        if (!serverHasValidFormat && clientHasValidFormat) {
          finalInv = { ...data.invoice, invoiceNo: clientNo };
          authFetch("/api/invoices/update", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(finalInv)
          }).catch(() => {});
        } else if (serverHasValidFormat && clientHasValidFormat && serverNo !== clientNo) {
          const sSeq = parseInt(serverNo.match(/(\d+)$/)?.[1] || "0", 10);
          const cSeq = parseInt(clientNo.match(/(\d+)$/)?.[1] || "0", 10);
          if (cSeq > 0 && sSeq > cSeq && !invoices.some(i => i.invoiceNo === clientNo)) {
            finalInv = { ...data.invoice, invoiceNo: clientNo };
            authFetch("/api/invoices/update", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(finalInv)
            }).catch(() => {});
          } else {
            finalInv = data.invoice;
          }
        } else {
          finalInv = serverHasValidFormat ? data.invoice : { ...data.invoice, invoiceNo: clientNo };
        }
      }
    } catch (e) {
      console.warn("Could not save invoice directly via API, relying on local sync:", e);
    }

    setInvoices((prev) => {
      const filtered = prev.filter(i => i.id !== finalInv.id && i.invoiceNo !== finalInv.invoiceNo);
      return [...filtered, finalInv];
    });

    if (businessProfile.autoSendWhatsApp) {
      setAutoSendQueue(prev => [...prev, finalInv]);
    }

    // Increment profile next invoice sequence
    const nextNo = businessProfile.invoiceNextNumber + 1;
    setBusinessProfile((prev) => ({ ...prev, invoiceNextNumber: nextNo }));

    // Allocate loyalty points and update balances
    const earnedPoints = Math.floor(finalInv.grandTotal / 100);
    const amountPaid = finalInv.splitPayments 
      ? ((finalInv.splitPayments.cash || 0) + (finalInv.splitPayments.upi || 0) + (finalInv.splitPayments.card || 0))
      : (finalInv.paymentStatus === 'Paid' ? finalInv.grandTotal : (finalInv.paidAmount || 0));
    const pendingDue = finalInv.grandTotal - amountPaid;

    setCustomers((prev) =>
      prev.map((c) =>
        c.id === finalInv.customerId
          ? { 
              ...c, 
              loyaltyPoints: c.loyaltyPoints + earnedPoints,
              totalPurchased: (c.totalPurchased || 0) + finalInv.grandTotal,
              pendingDue: (c.pendingDue || 0) + pendingDue,
              lastPurchaseDate: new Date().toISOString().split('T')[0]
            }
          : c
      )
    );
  };

  const handleUpdateInvoice = async (updatedInv: Invoice) => {
    let finalInv = { ...updatedInv };
    try {
      const res = await authFetch("/api/invoices/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updatedInv)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || `HTTP ${res.status}`);
      }
      if (data.success && data.invoice) {
        finalInv = data.invoice;
      }
    } catch (e) {
      console.warn("Could not update invoice directly via API, relying on local sync:", e);
    }

    setInvoices((prev) =>
      prev.map((i) =>
        i.id === finalInv.id || i.invoiceNo === finalInv.invoiceNo ? finalInv : i
      )
    );

    // Update customer pending due if applicable
    const amountPaid = finalInv.splitPayments 
      ? ((finalInv.splitPayments.cash || 0) + (finalInv.splitPayments.upi || 0) + (finalInv.splitPayments.card || 0))
      : (finalInv.paymentStatus === 'Paid' ? finalInv.grandTotal : (finalInv.paidAmount || 0));
    const pendingDue = finalInv.grandTotal - amountPaid;

    setCustomers((prev) =>
      prev.map((c) =>
        c.id === finalInv.customerId
          ? { 
              ...c, 
              pendingDue: Math.max(0, pendingDue),
            }
          : c
      )
    );
  };

  const handleUpdateCustomerBalance = (customerId: string, amount: number) => {
    setCustomers((prev) =>
      prev.map((c) =>
        c.id === customerId
          ? { ...c, outstandingBalance: c.outstandingBalance + amount }
          : c
      )
    );
  };

  const handleClearCustomerOutstanding = (customerId: string, amount: number) => {
    setCustomers((prev) =>
      prev.map((c) =>
        c.id === customerId
          ? { ...c, outstandingBalance: Math.max(0, c.outstandingBalance - amount) }
          : c
      )
    );
  };

  const handleClearVendorOutstanding = (vendorId: string, amount: number) => {
    setVendors((prev) =>
      prev.map((v) =>
        v.id === vendorId
          ? { ...v, outstandingBalance: Math.max(0, v.outstandingBalance - amount) }
          : v
      )
    );
  };

  const handleAdjustStockLevels = (productsToAdjust: { productId: string; qty: number }[]) => {
    setWarehouseStocks((prev) =>
      prev.map((ws) => {
        const adjust = productsToAdjust.find((a) => a.productId === ws.productId);
        // Default: subtract from storefront outlet (w-1)
        if (adjust && ws.warehouseId === "w-1") {
          return { ...ws, stock: Math.max(0, ws.stock - adjust.qty) };
        }
        return ws;
      })
    );

    setProducts((prev) =>
      prev.map((it) => {
        const adjust = productsToAdjust.find((a) => a.productId === it.id);
        if (adjust) {
          return { ...it, stockLevel: Math.max(0, it.stockLevel - adjust.qty) };
        }
        return it;
      })
    );
  };

  const handleUpdateStocksAfterTransfer = (
    sourceId: string,
    targetId: string,
    productsToMove: { productId: string; qty: number }[]
  ) => {
    setWarehouseStocks((prev) =>
      prev.map((ws) => {
        const move = productsToMove.find((i) => i.productId === ws.productId);
        if (move) {
          if (ws.warehouseId === sourceId) {
            return { ...ws, stock: Math.max(0, ws.stock - move.qty) };
          }
          if (ws.warehouseId === targetId) {
            return { ...ws, stock: ws.stock + move.qty };
          }
        }
        return ws;
      })
    );
  };

  const handleAddTransfer = (newTransfer: StockTransfer) => {
    setTransfers((prev) => [...prev, newTransfer]);
  };

  const handleApproveTransfer = (transferId: string, approvedBy: string) => {
    setTransfers((prev) =>
      prev.map((t) =>
        t.id === transferId
          ? { ...t, status: "Approved", approvedBy, approvedAt: new Date().toISOString() }
          : t
      )
    );
  };

  const handleAddAdjustment = (newAdjust: StockAdjustment) => {
    setAdjustments((prev) => [...prev, newAdjust]);

    // Apply adjustments directly to stocks
    setWarehouseStocks((prev) =>
      prev.map((ws) => {
        if (ws.productId === newAdjust.productId && ws.warehouseId === newAdjust.warehouseId) {
          const delta = newAdjust.type === "addition" ? newAdjust.quantity : -newAdjust.quantity;
          return { ...ws, stock: Math.max(0, ws.stock + delta) };
        }
        return ws;
      })
    );

    setProducts((prev) =>
      prev.map((it) => {
        if (it.id === newAdjust.productId) {
          const delta = newAdjust.type === "addition" ? newAdjust.quantity : -newAdjust.quantity;
          return { ...it, stockLevel: Math.max(0, it.stockLevel + delta) };
        }
        return it;
      })
    );
  };

  const handleAddExpense = (newExp: Expense) => {
    setExpenses((prev) => [...prev, newExp]);
  };

  const handleAddPurchaseBill = (newBill: PurchaseBill) => {
    setPurchaseBills((prev) => [...prev, newBill]);
    
    // Add procurement dues to vendor outstanding balance
    setVendors((prev) =>
      prev.map((v) =>
        v.id === newBill.vendorId
          ? { ...v, outstandingBalance: v.outstandingBalance + newBill.grandTotal }
          : v
      )
    );
  };

  const handleReceivePurchaseStock = (billId: string, targetWarehouseId: string) => {
    const bill = purchaseBills.find((b) => b.id === billId);
    if (!bill) return;

    // Increment Stocks in targeted warehouse
    setWarehouseStocks((prev) =>
      prev.map((ws) => {
        if (ws.warehouseId === targetWarehouseId) {
          const line = bill.products.find((bi) => bi.productId === ws.productId);
          if (line) {
            return { ...ws, stock: ws.stock + line.quantity };
          }
        }
        return ws;
      })
    );

    // Increment overall catalog product total stock level
    setProducts((prev) =>
      prev.map((it) => {
        const line = bill.products.find((bi) => bi.productId === it.id);
        if (line) {
          return { ...it, stockLevel: it.stockLevel + line.quantity };
        }
        return it;
      })
    );

    // Update PO Bill Status to Received
    setPurchaseBills((prev) =>
      prev.map((b) => (b.id === billId ? { ...b, status: "Received" } : b))
    );
  };

  const handleUpdateProfile = (newProfile: BusinessProfile) => {
    setBusinessProfile(newProfile);
  };

  const handleResetDatabase = () => {
    localStorage.clear();
  };

  // ---------------------------------------------------------
  // ---------------------------------------------------------
  // Auth Gate: never render dashboard or data before sign-in
  // ---------------------------------------------------------
  if (authChecking) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center text-slate-300 text-sm font-medium">
        Checking session...
      </div>
    );
  }

  if (!authUser) {
    return (
      <LoginScreen
        onLoginSuccess={(user) => {
          setDbLoading(true);
          setAuthUser(user);
        }}
      />
    );
  }

  // Render Tab router
  // ---------------------------------------------------------
  return (
    <Layout
      activeTab={activeTab}
      setActiveTab={setActiveTab}
      offlineMode={offlineMode}
      businessName={businessProfile.name}
      onOpenWhatsAppManager={() => setIsWhatsAppModalOpen(true)}
      whatsappStatus={whatsappStatus}
      dbStatus={dbStatus}
      syncState={syncState}
      syncError={syncError}
      dbWarning={dbWarning}
      onDismissWarning={() => setDbWarning(null)}
      userEmail={authUser.email}
      onLogout={handleLogout}
    >
      {activeTab === "dashboard" && (
        <Dashboard
          invoices={invoices}
          products={products}
          customers={customers}
          expenses={expenses}
          adjustments={adjustments}
          setActiveTab={setActiveTab}
          onQuickBill={() => setActiveTab("billing")}
          onEditProduct={handleEditProduct}
          onDeleteProduct={handleDeleteProduct}
        />
      )}

      {activeTab === "billing" && (
        <BillingManager
          products={products}
          customers={customers}
          setCustomers={setCustomers}
          invoices={invoices}
          businessProfile={businessProfile}
          onAddInvoice={handleAddInvoice}
          onUpdateInvoice={handleUpdateInvoice}
          onUpdateCustomerBalance={handleUpdateCustomerBalance}
          onAdjustStockLevels={handleAdjustStockLevels}
          onLogAudit={handleLogAudit}
          onAddProduct={handleAddProduct}
        />
      )}

      {activeTab === "inventory" && (
        <InventoryManager
          products={products}
          warehouses={warehouses}
          warehouseStocks={warehouseStocks}
          transfers={transfers}
          adjustments={adjustments}
          onAddProduct={handleAddProduct}
          onDeleteProduct={handleDeleteProduct}
          onEditProduct={handleEditProduct}
          onAddTransfer={handleAddTransfer}
          onApproveTransfer={handleApproveTransfer}
          onAddAdjustment={handleAddAdjustment}
          onUpdateStocksAfterTransfer={handleUpdateStocksAfterTransfer}
          onLogAudit={handleLogAudit}
        />
      )}

      {activeTab === "customers" && (
        <CustomersView
          customers={customers}
          setCustomers={setCustomers}
          invoices={invoices}
          setInvoices={setInvoices}
        />
      )}

      {activeTab === "accounting" && (
        <AccountingManager
          invoices={invoices}
          expenses={expenses}
          customers={customers}
          vendors={vendors}
          purchaseBills={purchaseBills}
          products={products}
          warehouses={warehouses}
          onAddExpense={handleAddExpense}
          onClearCustomerOutstanding={handleClearCustomerOutstanding}
          onClearVendorOutstanding={handleClearVendorOutstanding}
          onAddPurchaseBill={handleAddPurchaseBill}
          onReceivePurchaseStock={handleReceivePurchaseStock}
          onLogAudit={handleLogAudit}
        />
      )}

      {activeTab === "settings" && (
        <StoreSettings
          businessProfile={businessProfile}
          onUpdateProfile={handleUpdateProfile}
          onResetDatabase={handleResetDatabase}
          onLogAudit={handleLogAudit}
          onOpenWhatsAppManager={() => setIsWhatsAppModalOpen(true)}
        />
      )}
      <JarvisChat
        products={products}
        invoices={invoices}
        customers={customers}
        expenses={expenses}
        businessProfile={businessProfile}
      />
      <WhatsAppManagerModal
        isOpen={isWhatsAppModalOpen}
        onClose={() => setIsWhatsAppModalOpen(false)}
        businessProfile={businessProfile}
        onUpdateBusinessProfile={(updated) => handleUpdateProfile({ ...businessProfile, ...updated })}
      />
      {autoSendQueue.length > 0 && (
        <AutoWhatsAppSender 
          invoice={autoSendQueue[0]} 
          businessProfile={businessProfile}
          onComplete={() => setAutoSendQueue(prev => prev.slice(1))}
        />
      )}
    </Layout>
  );
}
