/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from "express";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import zlib from "zlib";
import { spawn, ChildProcess } from "child_process";
import dotenv from "dotenv";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import mongoose from "mongoose";
import dns from "dns";
import * as models from "./server/models.js";


// Initialize environment variables
dotenv.config();

const PORT = Number(process.env.PORT) || 3001;
const app = express();

// Trust reverse proxy headers (Render / Railway / Cloudflare) for HTTPS cookies & client IPs
app.set("trust proxy", 1);

// Optional CORS for cross-origin frontends (e.g. Cloudflare Pages calling Render backend)
app.use((req, res, next) => {
  const origin = req.headers.origin;
  const allowedList = (process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (origin && (allowedList.includes("*") || allowedList.includes(origin))) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
    if (req.method === "OPTIONS") {
      return res.sendStatus(204);
    }
  }
  next();
});

app.use(express.json({ limit: "10mb" }));

// Public lightweight health check for Render / uptime monitors
app.get("/api/health", (_req, res) => {
  res.json({ ok: true, status: "healthy" });
});

// -----------------------------------------------------------------
// Authentication (HMAC-SHA256 Signed Tokens + Timing-Safe Compare)
// Credentials come strictly from .env (AUTH_EMAIL, AUTH_PASSWORD, AUTH_SECRET)
// -----------------------------------------------------------------
const SESSION_COOKIE_NAME = "pbi_session";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const runtimeFallbackSecret = crypto.randomBytes(32).toString("hex");

function getAuthSecret(): string {
  return process.env.AUTH_SECRET && process.env.AUTH_SECRET.length >= 16
    ? process.env.AUTH_SECRET
    : runtimeFallbackSecret;
}

function sha256Buffer(value: string): Buffer {
  return crypto.createHash("sha256").update(value, "utf8").digest();
}

function safeEqual(a: string, b: string): boolean {
  return crypto.timingSafeEqual(sha256Buffer(a), sha256Buffer(b));
}

function signAuthToken(payload: { email: string; name: string; role: string }): string {
  const exp = Date.now() + SESSION_TTL_MS;
  const body = Buffer.from(JSON.stringify({ ...payload, exp }), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", getAuthSecret()).update(body).digest("base64url");
  return `${body}.${sig}`;
}

function verifyAuthToken(token?: string | null): { email: string; name: string; role: string; exp: number } | null {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;
  const expectedSig = crypto.createHmac("sha256", getAuthSecret()).update(body).digest("base64url");
  if (!safeEqual(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (!parsed || typeof parsed.email !== "string" || typeof parsed.exp !== "number") return null;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function extractTokenFromRequest(req: express.Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  const cookieHeader = req.headers.cookie;
  if (cookieHeader) {
    for (const part of cookieHeader.split(";")) {
      const [k, ...v] = part.trim().split("=");
      if (k === SESSION_COOKIE_NAME) {
        return decodeURIComponent(v.join("="));
      }
    }
  }
  return null;
}

function requireAuth(req: express.Request, res: express.Response, next: express.NextFunction) {
  const token = extractTokenFromRequest(req);
  const session = verifyAuthToken(token);
  if (!session) {
    return res.status(401).json({ success: false, error: "Authentication required. Please sign in." });
  }
  (req as any).user = session;
  next();
}

app.post("/api/auth/login", (req, res) => {
  const configuredEmail = (process.env.AUTH_EMAIL || "").trim().toLowerCase();
  const configuredPassword = (process.env.AUTH_PASSWORD || "").trim();

  if (!configuredEmail || !configuredPassword) {
    return res.status(503).json({
      success: false,
      error: "Server authentication is not configured. Set AUTH_EMAIL and AUTH_PASSWORD in environment variables.",
    });
  }

  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "").trim();

  if (!email || !password) {
    return res.status(400).json({ success: false, error: "Email and password are required." });
  }

  const emailOk = safeEqual(email, configuredEmail);
  const passOk = safeEqual(password, configuredPassword);

  if (!emailOk || !passOk) {
    return res.status(401).json({ success: false, error: "Invalid email or password." });
  }

  const user = {
    email: configuredEmail,
    name: "Prakash Battery Admin",
    role: "Owner",
  };
  const token = signAuthToken(user);

  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: SESSION_TTL_MS,
    path: "/",
  });

  res.json({ success: true, token, user });
});

app.get("/api/auth/me", (req, res) => {
  const session = verifyAuthToken(extractTokenFromRequest(req));
  if (!session) {
    return res.status(401).json({ authenticated: false });
  }
  res.json({
    authenticated: true,
    user: { email: session.email, name: session.name, role: session.role },
  });
});

app.post("/api/auth/logout", (_req, res) => {
  res.clearCookie(SESSION_COOKIE_NAME, { path: "/" });
  res.json({ success: true });
});

// Require valid login session for ALL other /api/* endpoints
app.use("/api", (req, res, next) => {
  if (req.path === "/health" || req.path.startsWith("/auth/")) return next();
  return requireAuth(req, res, next);
});

// Initialize Gemini SDK lazily to prevent crashing on startup if key is missing
const apiKey = process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== "MY_GEMINI_API_KEY"
  ? process.env.GEMINI_API_KEY
  : "";

let ai: GoogleGenAI | null = null;

if (apiKey) {
  ai = new GoogleGenAI({
    apiKey: apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
  console.log("Gemini API successfully initialized on the server.");
} else {
  console.warn("WARNING: GEMINI_API_KEY is not configured or has placeholder value. Server will run in fallback simulation mode.");
}

// -----------------------------------------------------------------
// API Endpoint: /api/ai/chat
// -----------------------------------------------------------------
app.post("/api/ai/chat", async (req, res) => {
  try {
    const { messages, stateSummary } = req.body;

    if (!messages || !Array.isArray(messages)) {
      return res.status(400).json({ error: "Invalid messages payload." });
    }

    const lastMessage = messages[messages.length - 1]?.content || "";

    // If API key is missing, provide an elegant fallback message explaining how to add the key
    if (!ai) {
      const fallbackText = `**[Prakash AI Simulation Mode]**
      
It looks like the \`GEMINI_API_KEY\` is not set in the **Settings > Secrets** panel yet. To activate full AI intelligence, please add your key!

In the meantime, I can simulate an intelligent retail assistant based on your local data. Here are some observations:
* You have **${stateSummary?.lowStockCount || 0} low stock items** needing attention.
* Total revenue tracked is **₹${(stateSummary?.totalSales || 0).toLocaleString()}**.
* Outstanding credit dues (Khata) stand at **₹${(stateSummary?.outstandingDues || 0).toLocaleString()}**.

How can I help you draft purchase orders or analyze your catalog today?`;
      return res.json({ response: fallbackText });
    }

    // Call actual Gemini model
    const systemInstruction = `You are Apex AI, an expert retail, billing, and inventory intelligence assistant. 
You are speaking to the staff/owner of a business with the following profile:
- Name: ${stateSummary?.businessName || "Apex Wholesalers & Retail"}
- Low Stock Items Count: ${stateSummary?.lowStockCount || 0}
- Items In Catalog: ${stateSummary?.catalogCount || 0}
- Total Sales Recorded: ₹${stateSummary?.totalSales || 0}
- Outstanding Dues: ₹${stateSummary?.outstandingDues || 0}
- Total Expenses: ₹${stateSummary?.totalExpenses || 0}

Help them manage their stock, understand margins, create purchase plans, draft customer notices, and explain tax reports (GST splits).
Keep your response professional, helpful, and beautifully formatted in markdown. Use bullet points and tables where relevant.`;

    const chatHistory = messages.map((m: any) => ({
      role: m.role === "user" ? "user" : "model",
      parts: [{ text: m.content }],
    }));

    // Generate content using the recommended gemini-3.5-flash
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: [
        ...chatHistory.slice(0, -1),
        { role: "user", parts: [{ text: lastMessage }] }
      ],
      config: {
        systemInstruction,
        temperature: 0.7,
      },
    });

    const reply = response.text || "I was unable to process that. Please try again.";
    res.json({ response: reply });
  } catch (err: any) {
    console.error("Error in /api/ai/chat:", err);
    res.status(500).json({ error: err.message || "Internal Server Error" });
  }
});

// -----------------------------------------------------------------
// API Endpoint: /api/ai/jarvis (Marketing Expert Jarvis Chatbot)
// -----------------------------------------------------------------
app.post("/api/ai/jarvis", async (req, res) => {
  try {
    const { messages, stateSummary } = req.body;

    if (!messages || !Array.isArray(messages)) {
      return res.status(400).json({ error: "Invalid messages payload." });
    }

    const lastMessage = messages[messages.length - 1]?.content || "";

    if (!ai) {
      const fallbackText = `**[Jarvis Simulation Mode]**
      
Hello! I am Jarvis, your growth hacking and digital marketing director. It seems the \`GEMINI_API_KEY\` is not set in the **Settings > Secrets** panel yet. 

Even in offline mode, I can analyze your store's live status. Based on your live data:
* **Business Name**: ${stateSummary?.businessProfile?.name || "Prakash Battery & Inverters"}
* **Active Products**: ${stateSummary?.productsCount || 0} unique SKUs.
* **Low Stock Warning**: ${stateSummary?.lowStockCount || 0} items are running thin.
* **Customers**: ${stateSummary?.customersCount || 0} registered contacts.
* **Cash Flow**: Total sales of ₹${(stateSummary?.totalSales || 0).toLocaleString()} with expenses of ₹${(stateSummary?.totalExpenses || 0).toLocaleString()}.

To run high-converting, tailored promotional campaigns, add your Gemini API key! For now, how can I help you brainstorm a marketing strategy or write a WhatsApp promotion based on our catalog?`;
      return res.json({ response: fallbackText });
    }

    // Format business profile details
    const bp = stateSummary?.businessProfile || {};
    const businessDetails = `
- **Business Name**: ${bp.name || "Apex Battery & Inverters"}
- **Address**: ${bp.address || "N/A"}
- **Phone**: ${bp.phone || "N/A"}
- **Email**: ${bp.email || "N/A"}
- **GSTIN**: ${bp.gstin || "N/A"}
`;

    // Format products list for context (limit to first 40 to avoid token excess, sorted by stock or importance)
    const prods = stateSummary?.products || [];
    const formattedProducts = prods.slice(0, 40).map((p: any) =>
      `- ${p.name} (SKU: ${p.sku}, Category: ${p.category}, Brand: ${p.brand}, Price: ₹${p.price}, MRP: ₹${p.mrp}, Stock: ${p.stock}, Reorder: ${p.reorder})`
    ).join("\n");

    // Format customers list
    const custs = stateSummary?.customers || [];
    const formattedCustomers = custs.slice(0, 20).map((c: any) =>
      `- ${c.name} (${c.group} group, Phone: ${c.phone}, Outstanding Balance: ₹${c.outstandingBalance}, Loyalty Points: ${c.loyaltyPoints})`
    ).join("\n");

    const systemInstruction = `You are Jarvis, a brilliant, high-energy sales growth hacker, digital marketing expert, and retail business optimizer.
You are the personal AI assistant for the owner of the following retail business:
${businessDetails}

Your primary mission is to help them drive sales, structure profitable promotions, run creative WhatsApp broadcast/SMS campaigns, write compelling local social media copies, and turn slow-moving inventory into quick revenue.

You have access to 100% of the live store database to provide highly precise answers:
1. **Product Catalog & Inventory**:
${formattedProducts || "No products currently registered."}

2. **Customer Contacts & Credit Book**:
${formattedCustomers || "No customers currently registered."}

3. **Financial Summary**:
- Total Sales Recorded: ₹${stateSummary?.totalSales || 0}
- Total Operating Expenses: ₹${stateSummary?.totalExpenses || 0}
- Outstanding Credit Dues (Khata): ₹${stateSummary?.outstandingDues || 0}
- Low Stock SKU Alerts Count: ${stateSummary?.lowStockCount || 0}

Rules of conduct and conversation style:
- Address yourself as Jarvis. Deliver responses with the supreme confidence, wit, and analytical depth of Jarvis from Iron Man, mixed with a world-class growth hacking agency director. Use phrases like 'Sir', 'At your service', or 'Looking at the ledger...' if it feels natural.
- **NEVER hallucinate products, prices, or numbers.** When proposing campaigns, discounts, or auditing inventory, use the exact real product names, SKUs, and prices listed above.
- Be highly creative and practical with growth ideas: suggest localized marketing strategies (monsoon seasonal discounts, bulk discounts for wholesale client groups, loyalty tier notices, or debt settlement reminders).
- Always include copy-pasteable marketing templates (WhatsApp messages, local SMS, Facebook/Insta captions) complete with customizable fields like [Owner Name], [Discount %], and [Store Location].
- Highlight highest-margin products, identify dead stock (items with high inventory level but low sales), and create clearance ideas.
- Use clean, elegant markdown formatting, bullet points, and small comparison tables to make your strategies extremely readable and visually professional.`;

    const chatHistory = messages.map((m: any) => ({
      role: m.role === "user" ? "user" : "model",
      parts: [{ text: m.content }],
    }));

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: [
        ...chatHistory.slice(0, -1),
        { role: "user", parts: [{ text: lastMessage }] }
      ],
      config: {
        systemInstruction,
        temperature: 0.8,
      },
    });

    const reply = response.text || "I apologize, Sir. I encountered a minor server glitch while compiling your marketing proposal. Shall we try again?";
    res.json({ response: reply });
  } catch (err: any) {
    console.error("Error in /api/ai/jarvis:", err);
    res.status(500).json({ error: err.message || "Internal Server Error" });
  }
});

// -----------------------------------------------------------------
// API Endpoint: /api/ai/forecast
// -----------------------------------------------------------------
app.post("/api/ai/forecast", async (req, res) => {
  try {
    const { item, salesHistory } = req.body;

    if (!item) {
      return res.status(400).json({ error: "Item metadata is required." });
    }

    if (!ai) {
      // Return high-quality, calculated simulation when API key is missing
      const baseVal = item.sellingPrice > 10000 ? 3 : 25;
      const weeklyForecast = [
        Math.round(baseVal * 1.1),
        Math.round(baseVal * 0.95),
        Math.round(baseVal * 1.25),
        Math.round(baseVal * 1.15)
      ];
      const recommendedReorderQty = Math.max(0, (item.reorderPoint || 10) * 2 - item.stockLevel);

      return res.json({
        weeklyForecast,
        driver: "Simulated moving average based on category seasonality",
        recommendedReorderQty,
        riskLevel: item.stockLevel < item.reorderPoint ? "High" : "Low",
        rationale: `This is a simulated forecast because GEMINI_API_KEY is not set. The SKU ${item.sku} usually peaks mid-month due to retail restock cycles. Recommend ordering ${recommendedReorderQty} units to stay above safety buffer.`
      });
    }

    const prompt = `Perform a demand forecast for the next 4 weeks for the following item:
SKU: ${item.sku}
Name: ${item.name}
Category: ${item.category}
Current Stock Level: ${item.stockLevel}
Reorder Point: ${item.reorderPoint}
Unit of Measure: ${item.unit}

Historic Sales Volume (last 15 days):
${JSON.stringify(salesHistory || [])}

Analyze the data for trends, outliers, or seasonal spikes, and suggest the exact quantity to reorder.
Return your response in strict JSON format conforming to the schema below. Do not wrap the JSON in markdown code blocks.

Schema:
{
  "weeklyForecast": [number, number, number, number], // expected quantity sold each week for next 4 weeks
  "driver": "string describing the key driver (e.g. Trend, Seasonality, Outlier)",
  "recommendedReorderQty": number,
  "riskLevel": "Low" | "Medium" | "High",
  "rationale": "string explanation of the demand forecast and reorder suggestions"
}`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          required: ["weeklyForecast", "driver", "recommendedReorderQty", "riskLevel", "rationale"],
          properties: {
            weeklyForecast: {
              type: Type.ARRAY,
              items: { type: Type.INTEGER },
              description: "Array of exactly 4 numbers predicting sales volumes over the next 4 weeks."
            },
            driver: { type: Type.STRING },
            recommendedReorderQty: { type: Type.INTEGER },
            riskLevel: {
              type: Type.STRING,
              enum: ["Low", "Medium", "High"]
            },
            rationale: { type: Type.STRING }
          }
        }
      }
    });

    const result = JSON.parse(response.text?.trim() || "{}");
    res.json(result);
  } catch (err: any) {
    console.error("Error in /api/ai/forecast:", err);
    res.status(500).json({ error: err.message || "Internal Server Error" });
  }
});

// -----------------------------------------------------------------
// API Endpoint: /api/ai/insights
// -----------------------------------------------------------------
app.post("/api/ai/insights", async (req, res) => {
  try {
    const { summary } = req.body;

    if (!ai) {
      // Dynamic simulated insights
      const simInsights = [
        `High credit exposure: Outstandings stand at ₹${(summary?.outstandingDues || 0).toLocaleString()}. Send auto-reminders to top credit clients.`,
        `Low stock warning: ${summary?.lowStockCount || 0} SKUs are below safety threshold. Exide Batteries and Luminous Inverters need restocking.`,
        `Healthy Gross Margin: With sales at ₹${(summary?.totalSales || 0).toLocaleString()} and expenses at ₹${(summary?.totalExpenses || 0).toLocaleString()}, your current operating cash flow is positive.`
      ];
      return res.json({ insights: simInsights });
    }

    const prompt = `You are a professional business auditor and CFO consultant. Analyze the following store summary performance:
- Total Store Sales Revenue: ₹${summary?.totalSales || 0}
- Total Operating Expenses: ₹${summary?.totalExpenses || 0}
- Customer Outstanding Balance (Credit Book/Khata): ₹${summary?.outstandingDues || 0}
- Number of items below reorder point (Low Stock): ${summary?.lowStockCount || 0}
- Total Catalog Products: ${summary?.catalogCount || 0}

Provide exactly 3 or 4 high-impact, actionable business insights (each 1-2 sentences). Focus on cash flow health, inventory optimization (overstock vs understock), credit risks, and margins.
Return your response in strict JSON format conforming to the schema. Do not wrap the JSON in markdown code blocks.

Schema:
{
  "insights": ["string insight 1", "string insight 2", "string insight 3", "string insight 4"]
}`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          required: ["insights"],
          properties: {
            insights: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "Array of 3 to 4 actionable business insights strings."
            }
          }
        }
      }
    });

    const result = JSON.parse(response.text?.trim() || "{}");
    res.json(result);
  } catch (err: any) {
    console.error("Error in /api/ai/insights:", err);
    res.status(500).json({ error: err.message || "Internal Server Error" });
  }
});

// -----------------------------------------------------------------
// API Endpoint: /api/ai/ocr
// -----------------------------------------------------------------
app.post("/api/ai/ocr", async (req, res) => {
  try {
    const { imageBase64 } = req.body;

    // Standard simulated scan structure (we will return this either as OCR output or as fallbacks)
    const mockOcrResult = {
      vendorName: "Exide Industries Limited",
      gstin: "07AAACE4592G1ZR",
      billNo: "EX-INV-2026-9902",
      date: "2026-07-15",
      items: [
        {
          sku: "BAT-EX-150T",
          name: "Exide Invamaster 150Ah Tall Tubular Battery",
          quantity: 10,
          cost: 11000,
          taxRate: 28,
          total: 140800 // (10 * 11000) * 1.28
        }
      ],
      subtotal: 110000,
      totalTax: 30800,
      grandTotal: 140800,
      landedCost: 500
    };

    if (!ai || !imageBase64) {
      // Fallback/Demo scan trigger
      return res.json({
        success: true,
        source: !ai ? "Simulation (No API Key)" : "Demo Template Scan",
        data: mockOcrResult
      });
    }

    // Call actual multimodal Gemini for OCR
    const cleanedBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, "");
    const imagePart = {
      inlineData: {
        mimeType: "image/jpeg",
        data: cleanedBase64
      }
    };

    const textPart = {
      text: `You are an advanced invoice scanner (OCR). Extract all information from this purchase bill.
Map items in the bill to appropriate properties, calculating subtotal, taxes, and totals correctly.
Return your response in strict JSON conforming to the schema below. Do not wrap the JSON in markdown code blocks.

Schema:
{
  "vendorName": "string",
  "gstin": "string (optional)",
  "billNo": "string",
  "date": "string (YYYY-MM-DD)",
  "items": [
    {
      "sku": "string (matching item code)",
      "name": "string (item description)",
      "quantity": number,
      "cost": number (unit purchase price),
      "taxRate": number (e.g., 5, 12, 18, 28),
      "total": number (quantity * cost with tax)
    }
  ],
  "subtotal": number,
  "totalTax": number,
  "grandTotal": number,
  "landedCost": number
}`
    };

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: { parts: [imagePart, textPart] },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          required: ["vendorName", "billNo", "date", "items", "subtotal", "totalTax", "grandTotal"],
          properties: {
            vendorName: { type: Type.STRING },
            gstin: { type: Type.STRING },
            billNo: { type: Type.STRING },
            date: { type: Type.STRING },
            subtotal: { type: Type.NUMBER },
            totalTax: { type: Type.NUMBER },
            grandTotal: { type: Type.NUMBER },
            landedCost: { type: Type.NUMBER },
            items: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                required: ["name", "quantity", "cost", "taxRate", "total"],
                properties: {
                  sku: { type: Type.STRING },
                  name: { type: Type.STRING },
                  quantity: { type: Type.NUMBER },
                  cost: { type: Type.NUMBER },
                  taxRate: { type: Type.NUMBER },
                  total: { type: Type.NUMBER }
                }
              }
            }
          }
        }
      }
    });

    const result = JSON.parse(response.text?.trim() || "{}");
    res.json({ success: true, source: "Gemini Multimodal OCR", data: result });
  } catch (err: any) {
    console.error("Error in /api/ai/ocr:", err);
    res.status(500).json({ error: err.message || "Internal Server Error" });
  }
});

// -----------------------------------------------------------------
// API Endpoint: /api/ai/barcode-lookup
// -----------------------------------------------------------------
app.post("/api/ai/barcode-lookup", async (req, res) => {
  try {
    const { barcode } = req.body;
    if (!barcode) {
      return res.status(400).json({ error: "Barcode is required." });
    }

    const fallbackProduct = {
      name: "Super Charge 12V 150Ah Inverter Battery",
      brand: "Luminous",
      sku: `BAT-LUM-${barcode.slice(-4) || "7320"}`,
      hsnSac: "8507",
      category: "Batteries",
      mrp: 14500,
      purchasePrice: 9500,
      taxRate: 28,
      unit: "Piece",
      warranty: "36"
    };

    if (!ai) {
      // Return high-quality, simulated lookup
      return res.json({
        success: true,
        source: "Simulation Mode",
        data: fallbackProduct
      });
    }

    const prompt = `You are a product database lookup system.
Given the barcode number: "${barcode}", retrieve or suggest highly realistic commercial details for this barcode.
If the barcode matches a well-known retail product (e.g., electronic items, automotive parts, batteries, FMCG products), output those exact or highly realistic specs.
Otherwise, intelligently generate a plausible premium product with standard pricing, HSN/SAC, category (e.g., Batteries, Inverters, Solar Panels, Wires & Cables, Electrical Fittings), and tax rates.

Return your response in strict JSON format conforming to the schema. Do not wrap the JSON in markdown code blocks.

Schema:
{
  "name": "string (the descriptive commercial name of the product)",
  "brand": "string (the manufacturer or brand name)",
  "sku": "string (a logical product SKU or item code, e.g. BAT-EX-12)",
  "hsnSac": "string (HSN or SAC tax classification number)",
  "category": "string (one of: Batteries, Inverters, Solar Panels, Wires, Electrical, Services)",
  "mrp": number (maximum retail price in ₹ INR),
  "purchasePrice": number (estimated cost or dealer purchase price in ₹ INR),
  "taxRate": number (applicable GST rate, e.g. 18 or 28),
  "unit": "Piece" | "Set" | "Box" | "Service",
  "warranty": "string (Warranty in months, e.g. '36' or '36 + 12')"
}`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          required: ["name", "brand", "sku", "hsnSac", "category", "mrp", "purchasePrice", "taxRate", "unit", "warranty"],
          properties: {
            name: { type: Type.STRING },
            brand: { type: Type.STRING },
            sku: { type: Type.STRING },
            hsnSac: { type: Type.STRING },
            category: { type: Type.STRING },
            mrp: { type: Type.NUMBER },
            purchasePrice: { type: Type.NUMBER },
            taxRate: { type: Type.NUMBER },
            unit: { type: Type.STRING },
            warranty: { type: Type.STRING }
          }
        }
      }
    });

    const result = JSON.parse(response.text?.trim() || "{}");
    res.json({ success: true, source: "Gemini Product Lookup", data: result });
  } catch (err: any) {
    console.error("Error in /api/ai/barcode-lookup:", err);
    res.status(500).json({ error: err.message || "Internal Server Error" });
  }
});

// -----------------------------------------------------------------

// -----------------------------------------------------------------
// Document Sequence Generator (Atomic & Guaranteed Unique)
// Format: INVDDMMYYYYNO / QUODDMMYYYYNO
// -----------------------------------------------------------------
function getDocDateParts(dateInput?: string | Date): string {
  if (typeof dateInput === 'string') {
    const ymd = dateInput.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (ymd) {
      return `${ymd[3]}${ymd[2]}${ymd[1]}`;
    }
  }
  const d = dateInput ? new Date(dateInput) : new Date();
  const validDate = isNaN(d.getTime()) ? new Date() : d;
  const day = String(validDate.getDate()).padStart(2, '0');
  const month = String(validDate.getMonth() + 1).padStart(2, '0');
  const year = String(validDate.getFullYear());
  return `${day}${month}${year}`;
}

async function getGuaranteedNextDocumentNumber(
  docType: 'Invoice' | 'Quotation' = 'Invoice',
  dateInput?: string | Date,
  reserve = false
): Promise<string> {
  const isQuo = docType === 'Quotation';
  const typePrefix = isQuo ? 'QUO' : 'INV';
  const dateStr = getDocDateParts(dateInput);
  const fullPrefix = `${typePrefix}${dateStr}`;
  const regex = new RegExp(`^${typePrefix}${dateStr}(\\d+)$`, 'i');

  // 1. Fetch all existing documents from DB matching this date & prefix
  const docs = await models.InvoiceModel.find({
    invoiceNo: { $regex: regex }
  }, { invoiceNo: 1 }).lean();

  let maxSeq = 0;
  const existingSet = new Set<string>();

  for (const d of docs) {
    if (d.invoiceNo) {
      const cleaned = d.invoiceNo.trim().toUpperCase();
      existingSet.add(cleaned);
      const m = cleaned.match(regex);
      if (m && m[1]) {
        const val = parseInt(m[1], 10);
        if (!isNaN(val) && val > maxSeq) {
          maxSeq = val;
        }
      }
    }
  }

  // 2. Compute next sequential number purely from saved documents for this date (1st bill -> 01, 2nd -> 02, 3rd -> 03...)
  let nextSeq = Math.max(maxSeq + 1, 1);
  let candidate = `${fullPrefix}${String(nextSeq).padStart(2, '0')}`;

  // Check collision loop against database
  while (existingSet.has(candidate) || (await models.InvoiceModel.exists({ invoiceNo: candidate }))) {
    nextSeq++;
    candidate = `${fullPrefix}${String(nextSeq).padStart(2, '0')}`;
  }

  // Only update CounterModel when actually creating/persisting a document (never on preview GET!)
  if (reserve) {
    const counterId = `${isQuo ? 'quotation_seq' : 'invoice_seq'}_${dateStr}`;
    await models.CounterModel.findOneAndUpdate(
      { id: counterId },
      { $set: { prefix: fullPrefix, seq: nextSeq } },
      { upsert: true }
    );
  }

  return candidate;
}

/**
 * One-time cleanup: resets stale preview-incremented counters and renumbers existing
 * documents per (type, date) sequentially starting from 01 (e.g. 15, 22, 23 -> 01, 02, 03).
 */
async function normalizeDailySequencesOnce() {
  const alreadyMigrated = await models.CounterModel.findOne({ id: 'migration_daily_seq_v2' }).lean();
  const legacyExists = await models.InvoiceModel.exists({ invoiceNo: { $not: /^(INV|QUO)\d{8}\d{2,}$/i } });
  if (alreadyMigrated && !legacyExists) return;

  await models.CounterModel.deleteMany({ id: { $regex: /^(invoice_seq_|quotation_seq_|migration_daily_seq_v1)/ } });

  const allDocs = await models.InvoiceModel.find({});
  const groups = new Map<string, typeof allDocs>();

  for (const inv of allDocs) {
    const isQuo = inv.type === 'Quotation' || (typeof inv.invoiceNo === 'string' && inv.invoiceNo.toUpperCase().startsWith('QUO'));
    const prefix = isQuo ? 'QUO' : 'INV';
    const dateStr = getDocDateParts(inv.date);
    const key = `${prefix}|${dateStr}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(inv);
  }

  for (const [key, list] of groups.entries()) {
    const [prefix, dateStr] = key.split('|');
    list.sort((a, b) => {
      const ta = new Date(a.date || 0).getTime();
      const tb = new Date(b.date || 0).getTime();
      if (ta !== tb) return ta - tb;
      const tsA = parseInt(String(a.id || '').match(/(\d{10,})$/)?.[1] || '0', 10);
      const tsB = parseInt(String(b.id || '').match(/(\d{10,})$/)?.[1] || '0', 10);
      if (tsA && tsB && tsA !== tsB) return tsA - tsB;
      const na = parseInt(String(a.invoiceNo || '').match(/(\d+)$/)?.[1] || '0', 10);
      const nb = parseInt(String(b.invoiceNo || '').match(/(\d+)$/)?.[1] || '0', 10);
      if (na !== nb) return na - nb;
      return String(a._id).localeCompare(String(b._id));
    });

    for (let i = 0; i < list.length; i++) {
      const targetNo = `${prefix}${dateStr}${String(i + 1).padStart(2, '0')}`;
      const doc = list[i];
      const targetType = prefix === 'QUO' ? 'Quotation' : 'Invoice';
      if (doc.invoiceNo !== targetNo || doc.type !== targetType) {
        await models.InvoiceModel.updateOne(
          { _id: doc._id },
          { $set: { invoiceNo: targetNo, type: targetType } }
        );
      }
    }
  }

  await models.CounterModel.findOneAndUpdate(
    { id: 'migration_daily_seq_v2' },
    { $set: { prefix: 'MIG', seq: 1 } },
    { upsert: true }
  );
}

// -----------------------------------------------------------------
// Database Connection State & Readiness Guard
// -----------------------------------------------------------------
type DbMode = "atlas" | "local" | "disconnected";
let activeDbMode: DbMode = "disconnected";
let lastDbError: string | null = null;
let dbReconnectTimer: NodeJS.Timeout | null = null;
let isConnectingDb = false;

function requireDbReady(res: express.Response): boolean {
  if (mongoose.connection.readyState !== 1) {
    res.status(503).json({
      success: false,
      error: lastDbError || "Database is currently disconnected. Please check your network connection.",
      dbMode: activeDbMode,
    });
    return false;
  }
  return true;
}

// Live DB status endpoint for frontend health/sync indicator
app.get("/api/db/status", async (_req, res) => {
  const readyState = mongoose.connection.readyState;
  const connected = readyState === 1;
  res.json({
    connected,
    mode: connected ? activeDbMode : "disconnected",
    readyState,
    lastError: connected ? null : lastDbError,
  });
});

// Next Document Number API Endpoint (Read-only preview; does NOT consume a number)
app.get("/api/invoices/next-number", async (req, res) => {
  if (!requireDbReady(res)) return;
  try {
    await normalizeDailySequencesOnce();
    const type = req.query.type === "Quotation" ? "Quotation" : "Invoice";
    const date = typeof req.query.date === 'string' ? req.query.date : undefined;
    const nextNumber = await getGuaranteedNextDocumentNumber(type, date, false);
    res.json({ success: true, nextNumber, type });
  } catch (err: any) {
    console.error("Error generating next document number:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// Create & Persist Unique Document (Invoice or Quotation)
app.post("/api/invoices/create", async (req, res) => {
  if (!requireDbReady(res)) return;
  try {
    const invData = req.body;
    if (!invData) {
      return res.status(400).json({ error: "Invoice data is required" });
    }

    const docType: 'Invoice' | 'Quotation' = invData.type === 'Quotation' ? 'Quotation' : 'Invoice';
    const docDate = invData.date || new Date().toISOString();

    // Always assign authoritative sequential number per date on database level (01, 02, 03...)
    const finalInvoiceNo = await getGuaranteedNextDocumentNumber(docType, docDate, true);

    const newInvoice = {
      ...invData,
      id: invData.id || `${docType === 'Quotation' ? 'quot' : 'inv'}-${Date.now()}`,
      invoiceNo: finalInvoiceNo,
      type: docType,
      shopBranch: invData.shopBranch || "Branch 2",
      date: invData.date || new Date().toISOString(),
      isSynced: true,
      offlineCreated: false,
    };

    const saved = await models.InvoiceModel.create(newInvoice);

    // Audit Logging
    try {
      await models.AuditLogModel.create({
        id: "audit-" + Date.now(),
        userId: "admin",
        userName: "Prakash Billing",
        role: "Admin",
        action: `Create ${docType}`,
        details: `Issued ${docType} ${finalInvoiceNo} (${newInvoice.shopBranch}) for ₹${(newInvoice.grandTotal || 0).toLocaleString()}`,
        timestamp: new Date().toISOString()
      });
    } catch (_) { }

    res.json({ success: true, invoice: saved });
  } catch (err: any) {
    console.error("Error creating document in database:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// Update Existing Document (Invoice or Quotation)
app.post("/api/invoices/update", async (req, res) => {
  if (!requireDbReady(res)) return;
  try {
    const invData = req.body;
    if (!invData || (!invData.id && !invData.invoiceNo)) {
      return res.status(400).json({ error: "Invoice ID or InvoiceNo is required for update" });
    }

    const docType: 'Invoice' | 'Quotation' = invData.type === 'Quotation' ? 'Quotation' : 'Invoice';
    const query = invData.id ? { id: invData.id } : { invoiceNo: invData.invoiceNo };

    const updated = await models.InvoiceModel.findOneAndUpdate(
      query,
      {
        ...invData,
        isSynced: true,
      },
      { new: true, upsert: true }
    );

    // Audit Log
    try {
      await models.AuditLogModel.create({
        id: "audit-" + Date.now(),
        userId: "admin",
        userName: "Prakash Billing",
        role: "Admin",
        action: `Update ${docType}`,
        details: `Updated ${docType} ${invData.invoiceNo || invData.id} for ₹${(invData.grandTotal || 0).toLocaleString()}`,
        timestamp: new Date().toISOString()
      });
    } catch (_) { }

    res.json({ success: true, invoice: updated });
  } catch (err: any) {
    console.error("Error updating document in database:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// -----------------------------------------------------------------
// API Endpoint: /api/db/load
// -----------------------------------------------------------------
app.get("/api/db/load", async (req, res) => {
  if (!requireDbReady(res)) return;
  try {
    await normalizeDailySequencesOnce();
    const products = await models.ProductModel.find({});
    const customers = await models.CustomerModel.find({});
    const vendors = await models.VendorModel.find({});
    const invoices = await models.InvoiceModel.find({});
    const dedupeSalutation = (val?: string) =>
      val ? val.replace(/^((?:Mr|Mrs|Ms|Miss|Dr|Prof)\.)\s+(?:\1\s+)+/i, "$1 ").trim() : val;

    for (const c of customers) {
      const cleanedName = dedupeSalutation(c.name);
      if (cleanedName && cleanedName !== c.name) {
        await models.CustomerModel.updateOne({ _id: c._id }, { $set: { name: cleanedName } });
        c.name = cleanedName;
      }
    }

    // Sanitize any legacy numbers & duplicate salutations in DB
    for (const inv of invoices) {
      const cleanedCustName = dedupeSalutation(inv.customerName);
      if (cleanedCustName && cleanedCustName !== inv.customerName) {
        await models.InvoiceModel.updateOne({ _id: inv._id }, { $set: { customerName: cleanedCustName } });
        inv.customerName = cleanedCustName;
      }
      if (inv.invoiceNo && !/^(INV|QUO)\d{8}\d{2,}$/i.test(inv.invoiceNo)) {
        const isQuo = inv.type === 'Quotation' || (typeof inv.invoiceNo === 'string' && inv.invoiceNo.toUpperCase().startsWith('QUO'));
        const prefix = isQuo ? 'QUO' : 'INV';
        const dateStr = getDocDateParts(inv.date);
        const matchDigits = String(inv.invoiceNo).match(/\d+$/);
        const num = matchDigits ? parseInt(matchDigits[0], 10) : 1;
        const newNo = `${prefix}${dateStr}${String(num).padStart(2, '0')}`;
        await models.InvoiceModel.updateOne({ _id: inv._id }, { $set: { invoiceNo: newNo, type: isQuo ? 'Quotation' : 'Invoice' } });
        inv.invoiceNo = newNo;
      }
    }
    const purchaseBills = await models.PurchaseBillModel.find({});
    const expenses = await models.ExpenseModel.find({});
    const warehouses = await models.WarehouseModel.find({});
    const warehouseStocks = await models.WarehouseStockModel.find({});
    const transfers = await models.StockTransferModel.find({});
    const adjustments = await models.StockAdjustmentModel.find({});
    const auditLogs = await models.AuditLogModel.find({});
    const businessProfile = await models.BusinessProfileModel.findOne({}) || {};
    if (businessProfile && (businessProfile.invoicePrefix === 'INV000A' || (businessProfile.invoicePrefix && businessProfile.invoicePrefix.includes('000A')))) {
      businessProfile.invoicePrefix = 'INV';
      await models.BusinessProfileModel.updateOne({ _id: businessProfile._id }, { $set: { invoicePrefix: 'INV' } });
    }

    res.json({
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
      auditLogs,
      businessProfile
    });
  } catch (err: any) {
    console.error("Error loading DB:", err);
    res.status(500).json({ error: err.message });
  }
});

// -----------------------------------------------------------------
// API Endpoint: /api/db/sync (NON-DESTRUCTIVE UPSERT ONLY)
// Normal sync NEVER deletes documents from MongoDB so a stale tab,
// partial localStorage cache, or network switch cannot wipe data.
// Explicit user deletions must go through POST /api/db/delete.
// -----------------------------------------------------------------
async function safeSyncCollection(model: mongoose.Model<any>, items: any[], label: string) {
  if (!Array.isArray(items) || items.length === 0) return;

  const ops: any[] = [];
  let skippedInvalid = 0;

  for (const raw of items) {
    if (!raw || typeof raw !== "object" || typeof raw.id !== "string" || !raw.id.trim()) {
      skippedInvalid++;
      continue;
    }
    const { _id, __v, ...cleanDoc } = raw;
    ops.push({
      updateOne: {
        filter: { id: cleanDoc.id },
        update: { $set: cleanDoc },
        upsert: true
      }
    });
  }

  if (skippedInvalid > 0) {
    console.warn(`[DB Sync] Skipped ${skippedInvalid} invalid ${label} item(s) missing a valid 'id'.`);
  }

  if (ops.length > 0) {
    await model.bulkWrite(ops, { ordered: false });
  }
}

const DELETABLE_MODELS: Record<string, mongoose.Model<any>> = {
  products: models.ProductModel,
  customers: models.CustomerModel,
  vendors: models.VendorModel,
  invoices: models.InvoiceModel,
  purchaseBills: models.PurchaseBillModel,
  expenses: models.ExpenseModel,
  warehouses: models.WarehouseModel,
  warehouseStocks: models.WarehouseStockModel,
  transfers: models.StockTransferModel,
  adjustments: models.StockAdjustmentModel,
};

// Explicit single-record deletion endpoint
app.post("/api/db/delete", async (req, res) => {
  if (!requireDbReady(res)) return;
  try {
    const { collection, id, productId, warehouseId } = req.body || {};
    const model = typeof collection === "string" ? DELETABLE_MODELS[collection] : undefined;
    if (!model) {
      return res.status(400).json({ success: false, error: `Invalid collection: ${collection}` });
    }

    if (collection === "warehouseStocks") {
      if (!productId) {
        return res.status(400).json({ success: false, error: "productId is required to delete warehouseStocks." });
      }
      const filter: Record<string, any> = { productId: String(productId) };
      if (warehouseId) filter.warehouseId = String(warehouseId);
      const result = await model.deleteMany(filter);
      return res.json({ success: true, deletedCount: result.deletedCount || 0 });
    }

    if (typeof id !== "string" || !id.trim()) {
      return res.status(400).json({ success: false, error: "Valid document id is required." });
    }

    const result = await model.deleteOne({ id: id.trim() });
    res.json({ success: true, deletedCount: result.deletedCount || 0 });
  } catch (err: any) {
    console.error("Error deleting document from DB:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post("/api/db/sync", async (req, res) => {
  if (!requireDbReady(res)) return;
  try {
    const data = req.body || {};

    await safeSyncCollection(models.ProductModel, data.products, "products");
    await safeSyncCollection(models.CustomerModel, data.customers, "customers");
    await safeSyncCollection(models.VendorModel, data.vendors, "vendors");
    await safeSyncCollection(models.InvoiceModel, data.invoices, "invoices");
    await safeSyncCollection(models.PurchaseBillModel, data.purchaseBills, "purchaseBills");
    await safeSyncCollection(models.ExpenseModel, data.expenses, "expenses");
    await safeSyncCollection(models.WarehouseModel, data.warehouses, "warehouses");

    if (Array.isArray(data.warehouseStocks) && data.warehouseStocks.length > 0) {
      const wsOps = data.warehouseStocks
        .filter((ws: any) => ws && ws.productId && ws.warehouseId)
        .map((ws: any) => {
          const { _id, __v, ...cleanWs } = ws;
          return {
            updateOne: {
              filter: { productId: cleanWs.productId, warehouseId: cleanWs.warehouseId },
              update: { $set: cleanWs },
              upsert: true
            }
          };
        });
      if (wsOps.length > 0) {
        await models.WarehouseStockModel.bulkWrite(wsOps, { ordered: false });
      }
    }

    await safeSyncCollection(models.StockTransferModel, data.transfers, "transfers");
    await safeSyncCollection(models.StockAdjustmentModel, data.adjustments, "adjustments");
    await safeSyncCollection(models.AuditLogModel, data.auditLogs, "auditLogs");

    if (data.businessProfile && typeof data.businessProfile === "object") {
      const { _id, __v, ...cleanProf } = data.businessProfile;
      const profileData = {
        name: "Prakash Battery & Inverters",
        ...cleanProf,
        id: cleanProf.id || "default",
      };
      await models.BusinessProfileModel.findOneAndUpdate(
        { id: profileData.id },
        { $set: profileData },
        { upsert: true }
      );
    }

    res.json({ success: true, dbMode: activeDbMode });
  } catch (err: any) {
    console.error("Error syncing DB:", err);
    res.status(500).json({ success: false, error: err.message, dbMode: activeDbMode });
  }
});

// -----------------------------------------------------------------
// OpenWA WhatsApp Gateway Integration & Supervisor
// -----------------------------------------------------------------
const OPENWA_URL = process.env.OPENWA_URL || "http://127.0.0.1:2785";
const OPENWA_BACKUP_ID = "default_baileys";
const OPENWA_MAX_BACKUP_BYTES = 12 * 1024 * 1024; // stay safely under MongoDB 16MB doc limit
let openWaApiKeyCache: string | null = null;
let openWaProcess: ChildProcess | null = null;
let isStartingOpenWa = false;
let lastOpenWaSpawnAttempt = 0;
let lastSessionRecoverAttempt = 0;
let lastOpenWaBackupAt = 0;
let lastKnownWaConnected = false;
let openWaBackupInFlight = false;
let lastOpenWaReason: string | null = null;

function getOpenWaDataDir(): string {
  return path.resolve(process.cwd(), "OpenWA", "data");
}

function collectFilesRecursively(dirPath: string, baseDir: string, out: Record<string, string>) {
  if (!fs.existsSync(dirPath)) return;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      collectFilesRecursively(fullPath, baseDir, out);
    } else if (entry.isFile()) {
      const rel = path.relative(baseDir, fullPath).replace(/\\/g, "/");
      out[rel] = fs.readFileSync(fullPath).toString("base64");
    }
  }
}

function hasBaileysCreds(dataDir: string): boolean {
  const baileysDir = path.join(dataDir, "baileys");
  if (!fs.existsSync(baileysDir)) return false;
  const files: Record<string, string> = {};
  collectFilesRecursively(baileysDir, baileysDir, files);
  return Object.keys(files).some((rel) => rel.endsWith("creds.json"));
}

async function restoreOpenWaSessionFromDb(): Promise<boolean> {
  if (mongoose.connection.readyState !== 1) return false;
  if (process.env.DISABLE_OPENWA_AUTOSTART === "true") return false;

  const dataDir = getOpenWaDataDir();
  const forceRestore = process.env.FORCE_RESTORE_OPENWA_FROM_DB === "true";
  const localExists = hasBaileysCreds(dataDir) && fs.existsSync(path.join(dataDir, "openwa.sqlite"));

  if (localExists && !forceRestore) {
    console.log("[OpenWA DB Sync] Local Baileys session already exists; skipping restore.");
    return false;
  }

  try {
    const backup = await models.OpenWaSessionBackupModel.findOne({ id: OPENWA_BACKUP_ID }).lean();
    if (!backup || !backup.payloadGzip) {
      console.log("[OpenWA DB Sync] No saved Baileys session snapshot found in MongoDB yet.");
      return false;
    }

    const buf = Buffer.isBuffer(backup.payloadGzip)
      ? backup.payloadGzip
      : Buffer.from((backup.payloadGzip as any).buffer || backup.payloadGzip);
    const jsonStr = zlib.gunzipSync(buf).toString("utf8");
    const files: Record<string, string> = JSON.parse(jsonStr);

    const entries = Object.entries(files);
    if (entries.length === 0) return false;

    fs.mkdirSync(dataDir, { recursive: true });
    for (const [relPath, b64] of entries) {
      // Prevent path traversal
      const normalized = path.normalize(relPath).replace(/^(\.\.(\/|\\|$))+/, "");
      const destPath = path.join(dataDir, normalized);
      fs.mkdirSync(path.dirname(destPath), { recursive: true });
      fs.writeFileSync(destPath, Buffer.from(b64, "base64"));
    }

    // Clear cached API key so server reads the restored .api-key immediately
    openWaApiKeyCache = null;
    console.log(
      `[OpenWA DB Sync] Restored ${entries.length} session file(s) from MongoDB Atlas (phone: ${backup.phone || "linked"}, updated: ${backup.updatedAt}).`
    );
    return true;
  } catch (err: any) {
    console.error("[OpenWA DB Sync] Failed to restore session from MongoDB:", err?.message || err);
    return false;
  }
}

async function backupOpenWaSessionToDb(meta?: { phone?: string | null; pushName?: string | null; force?: boolean }): Promise<boolean> {
  if (mongoose.connection.readyState !== 1) return false;
  if (openWaBackupInFlight) return false;

  const now = Date.now();
  if (!meta?.force && now - lastOpenWaBackupAt < 2 * 60 * 1000) {
    return false;
  }

  const dataDir = getOpenWaDataDir();
  if (!hasBaileysCreds(dataDir)) {
    // Only back up valid Baileys auth state — never overwrite good cloud backup with empty state
    return false;
  }

  openWaBackupInFlight = true;
  try {
    const files: Record<string, string> = {};

    // Persist API key so main server and OpenWA stay paired after restart
    const apiKeyFile = path.join(dataDir, ".api-key");
    if (fs.existsSync(apiKeyFile)) {
      files[".api-key"] = fs.readFileSync(apiKeyFile).toString("base64");
    }

    // Persist OpenWA SQLite DB (+ WAL/SHM if present)
    for (const dbName of ["openwa.sqlite", "openwa.sqlite-wal", "openwa.sqlite-shm"]) {
      const dbPath = path.join(dataDir, dbName);
      if (fs.existsSync(dbPath)) {
        files[dbName] = fs.readFileSync(dbPath).toString("base64");
      }
    }

    // Persist all Baileys auth keys/credentials recursively
    collectFilesRecursively(path.join(dataDir, "baileys"), dataDir, files);

    const fileCount = Object.keys(files).length;
    if (fileCount === 0) return false;

    const payloadGzip = zlib.gzipSync(Buffer.from(JSON.stringify(files), "utf8"));
    if (payloadGzip.length > OPENWA_MAX_BACKUP_BYTES) {
      console.warn(`[OpenWA DB Sync] Snapshot too large (${payloadGzip.length} bytes), skipping backup.`);
      return false;
    }

    await models.OpenWaSessionBackupModel.findOneAndUpdate(
      { id: OPENWA_BACKUP_ID },
      {
        $set: {
          id: OPENWA_BACKUP_ID,
          engine: "baileys",
          phone: meta?.phone || undefined,
          pushName: meta?.pushName || undefined,
          fileCount,
          sizeBytes: payloadGzip.length,
          payloadGzip,
          updatedAt: new Date().toISOString(),
        },
      },
      { upsert: true }
    );

    lastOpenWaBackupAt = now;
    console.log(
      `[OpenWA DB Sync] Saved ${fileCount} Baileys session file(s) to MongoDB Atlas (${Math.round(payloadGzip.length / 1024)} KB).`
    );
    return true;
  } catch (err: any) {
    console.error("[OpenWA DB Sync] Failed to back up session to MongoDB:", err?.message || err);
    return false;
  } finally {
    openWaBackupInFlight = false;
  }
}

async function deleteOpenWaSessionBackupFromDb() {
  if (mongoose.connection.readyState !== 1) return;
  try {
    await models.OpenWaSessionBackupModel.deleteOne({ id: OPENWA_BACKUP_ID });
    lastOpenWaBackupAt = 0;
    console.log("[OpenWA DB Sync] Cleared saved session backup from MongoDB after explicit logout.");
  } catch (err: any) {
    console.warn("[OpenWA DB Sync] Could not clear session backup:", err?.message || err);
  }
}

function getOpenWaApiKey(forceRefresh = false): string {
  if (process.env.OPENWA_API_KEY) return process.env.OPENWA_API_KEY.trim();
  if (openWaApiKeyCache && !forceRefresh) return openWaApiKeyCache;
  try {
    const dataDir = getOpenWaDataDir();
    const keyPath = path.join(dataDir, ".api-key");
    if (fs.existsSync(keyPath)) {
      const val = fs.readFileSync(keyPath, "utf-8").trim();
      if (val) {
        openWaApiKeyCache = val;
        return val;
      }
    }
    // Check OpenWA .env.generated for API_MASTER_KEY if present
    const envGenPath = path.join(dataDir, ".env.generated");
    if (fs.existsSync(envGenPath)) {
      const raw = fs.readFileSync(envGenPath, "utf-8");
      const m = raw.match(/^API_MASTER_KEY=(.+)$/m);
      if (m && m[1]?.trim()) {
        openWaApiKeyCache = m[1].trim().replace(/^["']|["']$/g, "");
        return openWaApiKeyCache;
      }
    }
  } catch (err) {
    console.warn("Could not read OpenWA API key from file:", err);
  }
  return "";
}

function ensureManagedOpenWaApiKey(): string {
  const existing = getOpenWaApiKey(true);
  if (existing) return existing;
  // Derive a strong deterministic key so server.ts and OpenWA ALWAYS share the exact same API key
  const seed = process.env.AUTH_SECRET || process.env.MONGODB_URI || crypto.randomBytes(32).toString("hex");
  const generated = crypto.createHash("sha256").update(`${seed}:openwa-master`).digest("hex");
  try {
    const dataDir = getOpenWaDataDir();
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(path.join(dataDir, ".api-key"), generated, "utf-8");
  } catch (err) {
    console.warn("Could not write OpenWA .api-key:", err);
  }
  openWaApiKeyCache = generated;
  return generated;
}

async function checkOpenWaOnline(timeoutMs = 8000): Promise<boolean> {
  try {
    const apiKey = getOpenWaApiKey();
    const headers: Record<string, string> = {};
    if (apiKey) headers["X-Api-Key"] = apiKey;
    const res = await fetch(`${OPENWA_URL}/api/sessions`, {
      headers,
      signal: AbortSignal.timeout(timeoutMs),
    });
    return res.ok || res.status === 401;
  } catch {
    return false;
  }
}

async function ensureOpenWaProcess(): Promise<boolean> {
  // Skip auto-spawn in cloud hosts (e.g. Render) or when OpenWA isn't installed
  if (process.env.DISABLE_OPENWA_AUTOSTART === "true") {
    lastOpenWaReason = "DISABLE_OPENWA_AUTOSTART=true is set on the server. Remove it (or set false) and redeploy to enable Baileys.";
    return false;
  }
  const openWaDir = path.resolve(process.cwd(), "OpenWA");
  if (!fs.existsSync(path.join(openWaDir, "node_modules"))) {
    lastOpenWaReason = "OpenWA dependencies are not installed on this server (missing OpenWA/node_modules). Update Render Build Command to install OpenWA.";
    return false;
  }
  if (!fs.existsSync(path.join(openWaDir, "dist", "main.js"))) {
    lastOpenWaReason = "OpenWA is not built on this server (missing OpenWA/dist/main.js). Update Render Build Command to run: npm --prefix OpenWA run build.";
    return false;
  }
  // Never spawn a second copy if a managed process is already running
  if (openWaProcess && openWaProcess.exitCode === null && !openWaProcess.killed) {
    return true;
  }
  if (isStartingOpenWa) return false;

  const isOnline = await checkOpenWaOnline(5000);
  if (isOnline) {
    return true;
  }

  // Cooldown to prevent rapid crash-loops on EADDRINUSE or slow Chrome boots
  const now = Date.now();
  if (now - lastOpenWaSpawnAttempt < 15000) {
    return false;
  }
  lastOpenWaSpawnAttempt = now;
  isStartingOpenWa = true;

  console.log(`[OpenWA] Auto-starting WhatsApp Gateway on port ${process.env.OPENWA_PORT || "2785"}...`);
  try {
    const openWaPort = process.env.OPENWA_PORT || "2785";
    const isProd = process.env.NODE_ENV === "production";
    const openWaEngine = process.env.OPENWA_ENGINE_TYPE || (isProd ? "baileys" : "");
    const openWaEnv: NodeJS.ProcessEnv = {
      ...process.env,
      PORT: openWaPort,
      API_PORT: openWaPort,
      DATABASE_TYPE: process.env.OPENWA_DATABASE_TYPE || "sqlite",
      DATABASE_NAME: process.env.OPENWA_DATABASE_NAME || "./data/openwa.sqlite",
      DATABASE_SYNCHRONIZE: "true",
      DATABASE_LOGGING: "false",
      AUTO_START_SESSIONS: "true",
      REDIS_ENABLED: "false",
      REDIS_BUILTIN: "false",
      QUEUE_ENABLED: "false",
      CACHE_ENABLED: "false",
      POSTGRES_BUILTIN: "false",
      MINIO_BUILTIN: "false",
      STORAGE_TYPE: "local",
      STORAGE_LOCAL_PATH: "./data/media",
      BAILEYS_AUTH_DIR: "./data/baileys",
      BAILEYS_SYNC_FULL_HISTORY: "false",
    };
    if (openWaEngine) {
      openWaEnv.ENGINE_TYPE = openWaEngine;
    }
    // Always guarantee OpenWA and server.ts share the exact same API_MASTER_KEY
    openWaEnv.API_MASTER_KEY = ensureManagedOpenWaApiKey();

    openWaProcess = spawn(process.execPath, ["dist/main.js"], {
      cwd: openWaDir,
      stdio: "pipe",
      shell: false,
      env: openWaEnv,
    });

    openWaProcess.stdout?.on("data", (data) => {
      const msg = data.toString();
      if (msg.includes("OpenWA is running on") || msg.includes("Nest application successfully started")) {
        console.log(`[OpenWA] Gateway successfully started on ${OPENWA_URL}`);
        isStartingOpenWa = false;
        lastOpenWaReason = null;
      }
    });

    openWaProcess.stderr?.on("data", (data) => {
      const msg = data.toString().trim();
      if (msg) {
        const snippet = msg.slice(0, 500);
        console.error(`[OpenWA stderr] ${snippet}`);
        if (/error|exception|cannot find|eaddrinuse|enoent/i.test(snippet)) {
          lastOpenWaReason = `OpenWA error: ${snippet.slice(0, 220)}`;
        }
      }
    });

    openWaProcess.on("exit", (code) => {
      console.log(`[OpenWA] Gateway exited with code ${code}`);
      if (code && code !== 0 && !lastOpenWaReason) {
        lastOpenWaReason = `OpenWA process exited with code ${code}. Check Render server logs for details.`;
      }
      openWaProcess = null;
      isStartingOpenWa = false;
    });

    openWaProcess.on("error", (err) => {
      console.error("[OpenWA] Gateway failed to spawn:", err);
      lastOpenWaReason = `OpenWA failed to spawn: ${err.message}`;
      openWaProcess = null;
      isStartingOpenWa = false;
    });

    return true;
  } catch (e) {
    console.error("[OpenWA] Supervisor exception:", e);
    isStartingOpenWa = false;
    return false;
  }
}

async function getOrCreateOpenWaSession() {
  let apiKey = getOpenWaApiKey();
  let res = await fetch(`${OPENWA_URL}/api/sessions`, {
    headers: { "X-Api-Key": apiKey },
    signal: AbortSignal.timeout(8000),
  });

  // If OpenWA rotated or regenerated .api-key on startup, re-read once and retry
  if (res.status === 401) {
    openWaApiKeyCache = null;
    apiKey = getOpenWaApiKey(true);
    res = await fetch(`${OPENWA_URL}/api/sessions`, {
      headers: { "X-Api-Key": apiKey },
      signal: AbortSignal.timeout(8000),
    });
  }

  if (!res.ok) {
    throw new Error(`OpenWA API error: ${res.statusText} (${res.status})`);
  }

  const list = await res.json();
  const sessions = Array.isArray(list) ? list : (list?.value || []);
  let session = sessions.find((s: any) => s.name === "default") || sessions[0];

  if (!session) {
    const createRes = await fetch(`${OPENWA_URL}/api/sessions`, {
      method: "POST",
      headers: {
        "X-Api-Key": apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ name: "default" }),
      signal: AbortSignal.timeout(8000),
    });

    if (createRes.ok) {
      session = await createRes.json();
    }
  }

  return session;
}

async function recoverFailedSession(sessionId: string) {
  const now = Date.now();
  if (now - lastSessionRecoverAttempt < 30000) return;
  lastSessionRecoverAttempt = now;
  const apiKey = getOpenWaApiKey();
  console.log(`[OpenWA] Recovering failed session ${sessionId}...`);
  try {
    await fetch(`${OPENWA_URL}/api/sessions/${sessionId}/stop`, {
      method: "POST",
      headers: { "X-Api-Key": apiKey },
      signal: AbortSignal.timeout(10000),
    });
    await new Promise((r) => setTimeout(r, 1500));
    await fetch(`${OPENWA_URL}/api/sessions/${sessionId}/start`, {
      method: "POST",
      headers: { "X-Api-Key": apiKey },
      signal: AbortSignal.timeout(20000),
    });
  } catch (err: any) {
    console.warn("[OpenWA] Failed session recovery warning:", err?.message || err);
  }
}

function isOpenWaSessionConnected(status?: string | null): boolean {
  const s = String(status || "").toLowerCase();
  return s === "ready" || s === "connected" || s === "authenticated";
}

// WhatsApp Status Endpoint
app.get("/api/whatsapp/status", async (req, res) => {
  try {
    const isOnline = await checkOpenWaOnline();
    if (!isOnline) {
      // Only launch if not already running/cooling down
      ensureOpenWaProcess();
      const gatewayBusy = Boolean(openWaProcess && openWaProcess.exitCode === null && !openWaProcess.killed);
      return res.json({
        online: gatewayBusy,
        isConnected: false,
        isQrReady: false,
        status: gatewayBusy ? "initializing" : (lastOpenWaReason ? "error" : "offline"),
        error: gatewayBusy ? undefined : lastOpenWaReason || undefined,
        message: gatewayBusy
          ? "WhatsApp Gateway (Baileys) is booting up..."
          : lastOpenWaReason || "WhatsApp Gateway is starting up. Please wait...",
      });
    }

    const session = await getOrCreateOpenWaSession();
    const isConnected = isOpenWaSessionConnected(session?.status);
    const isQrReady = session?.status === "qr_ready";

    // Automatically snapshot Baileys session to MongoDB Atlas right after connecting & periodically
    if (isConnected) {
      const justConnected = !lastKnownWaConnected;
      lastKnownWaConnected = true;
      backupOpenWaSessionToDb({
        phone: session?.phone || null,
        pushName: session?.pushName || null,
        force: justConnected,
      }).catch(() => { });
    } else {
      lastKnownWaConnected = false;
    }

    // Trigger session start in the background if idle, or recover once if failed
    if (session && (session.status === "created" || session.status === "disconnected")) {
      fetch(`${OPENWA_URL}/api/sessions/${session.id}/start`, {
        method: "POST",
        headers: { "X-Api-Key": getOpenWaApiKey() },
        signal: AbortSignal.timeout(15000),
      }).catch(() => { });
    } else if (session && session.status === "failed") {
      recoverFailedSession(session.id);
    }

    res.json({
      online: true,
      session,
      status: session?.status || "disconnected",
      isConnected,
      isQrReady,
      phone: session?.phone || null,
      pushName: session?.pushName || null,
    });
  } catch (err: any) {
    console.error("Error in /api/whatsapp/status:", err);
    res.json({
      online: false,
      isConnected: false,
      isQrReady: false,
      status: "error",
      error: err.message,
    });
  }
});

// Start WhatsApp Session Endpoint
app.post("/api/whatsapp/session/start", async (req, res) => {
  try {
    await ensureOpenWaProcess();
    const session = await getOrCreateOpenWaSession();
    if (!session) {
      return res.status(500).json({ error: "Could not initialize WhatsApp session" });
    }

    // If session is stuck in failed state, stop it first so start succeeds cleanly
    if (session.status === "failed") {
      await fetch(`${OPENWA_URL}/api/sessions/${session.id}/stop`, {
        method: "POST",
        headers: { "X-Api-Key": getOpenWaApiKey() },
        signal: AbortSignal.timeout(10000),
      }).catch(() => { });
      await new Promise((r) => setTimeout(r, 1500));
    }

    const startRes = await fetch(`${OPENWA_URL}/api/sessions/${session.id}/start`, {
      method: "POST",
      headers: { "X-Api-Key": getOpenWaApiKey() },
      signal: AbortSignal.timeout(20000),
    });

    const data = await startRes.json().catch(() => ({}));
    if (!startRes.ok) {
      return res.status(startRes.status).json({ success: false, error: data?.message || "Failed to start session", session: data });
    }
    res.json({ success: true, session: data });
  } catch (err: any) {
    console.error("Error starting WhatsApp session:", err);
    res.status(500).json({ error: err.message });
  }
});

// Get WhatsApp QR Code Endpoint
app.get("/api/whatsapp/qr", async (req, res) => {
  try {
    const isOnline = await checkOpenWaOnline();
    if (!isOnline) {
      await ensureOpenWaProcess();
      return res.status(503).json({ error: "Gateway is starting up, please try in 3 seconds", qrCode: null });
    }

    const session = await getOrCreateOpenWaSession();
    if (!session) {
      return res.status(404).json({ error: "Session not found", qrCode: null });
    }

    // If session is already connected
    if (isOpenWaSessionConnected(session.status)) {
      return res.json({ qrCode: null, status: "connected", connected: true, phone: session.phone });
    }

    // If session not started or failed, start/recover it to generate QR
    if (session.status === "created" || session.status === "disconnected") {
      try {
        await fetch(`${OPENWA_URL}/api/sessions/${session.id}/start`, {
          method: "POST",
          headers: { "X-Api-Key": getOpenWaApiKey() },
          signal: AbortSignal.timeout(15000),
        });
      } catch (_) { }
    } else if (session.status === "failed") {
      recoverFailedSession(session.id);
    }

    const qrRes = await fetch(`${OPENWA_URL}/api/sessions/${session.id}/qr`, {
      headers: { "X-Api-Key": getOpenWaApiKey() },
      signal: AbortSignal.timeout(8000),
    });

    if (!qrRes.ok) {
      const errText = await qrRes.text();
      return res.status(qrRes.status).json({ error: errText, qrCode: null, status: session.status });
    }

    const data = await qrRes.json();
    res.json({
      qrCode: data.qrCode || data.qr || null,
      status: data.status || session.status,
    });
  } catch (err: any) {
    console.error("Error in /api/whatsapp/qr:", err);
    res.status(500).json({ error: err.message, qrCode: null });
  }
});

// Logout / Disconnect WhatsApp Session Endpoint
app.post("/api/whatsapp/session/logout", async (req, res) => {
  try {
    const session = await getOrCreateOpenWaSession();
    if (session) {
      await fetch(`${OPENWA_URL}/api/sessions/${session.id}/logout`, {
        method: "POST",
        headers: { "X-Api-Key": getOpenWaApiKey() },
      });
    }
    lastKnownWaConnected = false;
    await deleteOpenWaSessionBackupFromDb();
    res.json({ success: true, message: "Logged out WhatsApp successfully" });
  } catch (err: any) {
    console.error("Error logging out WhatsApp:", err);
    res.status(500).json({ error: err.message });
  }
});

// Send Text Message via WhatsApp Endpoint
app.post("/api/whatsapp/send-text", async (req, res) => {
  try {
    const { phone, message } = req.body;
    if (!phone || !message) {
      return res.status(400).json({ error: "Phone and message are required" });
    }

    let cleanPhone = String(phone).replace(/\D/g, "");
    if (cleanPhone.length === 10) cleanPhone = "91" + cleanPhone;
    if (cleanPhone.length < 10) {
      return res.status(400).json({ error: "Invalid mobile number format" });
    }
    const chatId = `${cleanPhone}@c.us`;

    const session = await getOrCreateOpenWaSession();
    if (!session) {
      return res.status(500).json({ error: "WhatsApp session is not available" });
    }

    const sendRes = await fetch(`${OPENWA_URL}/api/sessions/${session.id}/messages/send-text`, {
      method: "POST",
      headers: {
        "X-Api-Key": getOpenWaApiKey(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ chatId, text: message }),
    });

    if (!sendRes.ok) {
      const err = await sendRes.json().catch(() => ({ message: sendRes.statusText }));
      const isNotConnected = sendRes.status === 409 || sendRes.status === 400;
      return res.status(sendRes.status).json({
        success: false,
        error: err.message || "Failed to send WhatsApp message",
        needsQr: isNotConnected,
      });
    }

    const result = await sendRes.json();
    res.json({ success: true, result });
  } catch (err: any) {
    console.error("Error in /api/whatsapp/send-text:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// Send Invoice PDF via WhatsApp Endpoint
app.post("/api/whatsapp/send-invoice", async (req, res) => {
  try {
    const { phone, base64Pdf, filename, caption, invoiceNo } = req.body;
    if (!phone || !base64Pdf) {
      return res.status(400).json({ error: "Phone and base64Pdf are required" });
    }

    let cleanPhone = String(phone).replace(/\D/g, "");
    if (cleanPhone.startsWith("0") && cleanPhone.length === 11) cleanPhone = cleanPhone.slice(1);
    if (cleanPhone.length === 10) cleanPhone = "91" + cleanPhone;
    if (cleanPhone.length < 10) {
      return res.status(400).json({ error: "Invalid customer mobile number. Minimum 10 digits required." });
    }
    const chatId = `${cleanPhone}@c.us`;

    const base64Data = base64Pdf.includes("base64,") ? base64Pdf.split("base64,")[1] : base64Pdf;

    const session = await getOrCreateOpenWaSession();
    if (!session) {
      return res.status(500).json({ error: "WhatsApp gateway session not ready" });
    }

    const payload = {
      chatId,
      base64: base64Data,
      mimetype: "application/pdf",
      filename: filename || `Invoice_${invoiceNo || "PBI"}.pdf`,
      caption: caption || `Invoice from Prakash Battery & Inverters`,
    };

    const sendRes = await fetch(`${OPENWA_URL}/api/sessions/${session.id}/messages/send-document`, {
      method: "POST",
      headers: {
        "X-Api-Key": getOpenWaApiKey(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    if (!sendRes.ok) {
      const err = await sendRes.json().catch(() => ({ message: sendRes.statusText }));
      const isNotConnected = sendRes.status === 409 || sendRes.status === 400;
      return res.status(sendRes.status).json({
        success: false,
        error: err.message || "Failed to send invoice PDF via WhatsApp",
        needsQr: isNotConnected,
      });
    }

    const result = await sendRes.json();

    // Log the transaction in Audit Logs
    try {
      await models.AuditLogModel.create({
        id: "audit-wa-" + Date.now(),
        userId: "admin",
        userName: "Prakash Billing",
        role: "System",
        action: "WhatsApp Invoice Delivered",
        details: `Invoice ${invoiceNo || "N/A"} dispatched to +${cleanPhone} via OpenWA Gateway`,
        timestamp: new Date().toISOString(),
      });
    } catch (_) { }

    res.json({ success: true, messageId: result.id || result.messageId, result });
  } catch (err: any) {
    console.error("Error in /api/whatsapp/send-invoice:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// Vite Integration & Static Asset Serving
// -----------------------------------------------------------------
function registerMongooseListeners() {
  mongoose.connection.on("disconnected", () => {
    console.warn("[MongoDB] Disconnected from database.");
    activeDbMode = "disconnected";
    schedulePrimaryDbReconnect();
  });
  mongoose.connection.on("reconnected", () => {
    const uri = process.env.MONGODB_URI || "";
    const isLocal = !uri || uri.includes("127.0.0.1") || uri.includes("localhost");
    activeDbMode = isLocal ? "local" : "atlas";
    lastDbError = null;
    console.log(`[MongoDB] Reconnected (${activeDbMode}).`);
  });
  mongoose.connection.on("error", (err) => {
    lastDbError = err?.message || String(err);
    console.error("[MongoDB] Connection error:", lastDbError);
  });
}

async function connectPrimaryDatabase(): Promise<boolean> {
  if (isConnectingDb) return false;
  isConnectingDb = true;

  const defaultLocalUri = "mongodb://127.0.0.1:27017/billing_inventory";
  const mongoUri = process.env.MONGODB_URI || defaultLocalUri;
  const isLocalUri = mongoUri.includes("127.0.0.1") || mongoUri.includes("localhost");
  const allowLocalFallback = process.env.ALLOW_LOCAL_DB_FALLBACK === "true";

  const tryConnect = async (uri: string) => {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 8000,
      socketTimeoutMS: 45000,
    });
  };

  try {
    try {
      // Try system DNS first so hotspots/networks that block port 53 to 8.8.8.8 still work
      await tryConnect(mongoUri);
    } catch (primaryErr: any) {
      const msg = String(primaryErr?.message || primaryErr);
      const isDnsError = /ENOTFOUND|EREFUSED|querySrv|EAI_AGAIN/i.test(msg);
      if (mongoUri.startsWith("mongodb+srv://") && isDnsError) {
        console.warn("[MongoDB] System DNS SRV lookup failed; retrying with public DNS (8.8.8.8, 1.1.1.1)...");
        try {
          dns.setServers(["8.8.8.8", "1.1.1.1"]);
        } catch (_) { }
        await tryConnect(mongoUri);
      } else {
        throw primaryErr;
      }
    }

    activeDbMode = isLocalUri ? "local" : "atlas";
    lastDbError = null;
    console.log(`Connected to MongoDB successfully! (${activeDbMode === "local" ? "Local DB" : "MongoDB Atlas"})`);
    return true;
  } catch (e: any) {
    lastDbError = e?.message || String(e);
    activeDbMode = "disconnected";
    console.error("[MongoDB] Primary connection failed:", lastDbError);

    // Do NOT silently fall back to local DB unless explicitly opted in,
    // to prevent split-brain data mismatches across network switches.
    if (allowLocalFallback && mongoUri !== defaultLocalUri) {
      try {
        console.warn("[MongoDB] ALLOW_LOCAL_DB_FALLBACK=true — attempting local MongoDB fallback...");
        await tryConnect(defaultLocalUri);
        activeDbMode = "local";
        console.warn("[MongoDB] Connected to LOCAL MongoDB fallback. Data may differ from Atlas!");
        return true;
      } catch (localErr: any) {
        lastDbError = localErr?.message || String(localErr);
        console.error("[MongoDB] Local fallback also failed:", lastDbError);
      }
    } else if (mongoUri !== defaultLocalUri) {
      console.warn("[MongoDB] Skipping silent fallback to local MongoDB to avoid split-brain data loss. Will retry Atlas in background (set ALLOW_LOCAL_DB_FALLBACK=true to opt in).");
      schedulePrimaryDbReconnect();
    }
    return false;
  } finally {
    isConnectingDb = false;
  }
}

function schedulePrimaryDbReconnect() {
  if (dbReconnectTimer) return;
  dbReconnectTimer = setTimeout(async () => {
    dbReconnectTimer = null;
    if (mongoose.connection.readyState === 1) return;
    const connected = await connectPrimaryDatabase();
    if (!connected) {
      schedulePrimaryDbReconnect();
    }
  }, 15000);
}

async function startServer() {
  registerMongooseListeners();
  await connectPrimaryDatabase();

  if (process.env.NODE_ENV !== "production") {
    // Development Mode with Vite Middleware
    console.log("Starting development server with Vite middleware...");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: { port: PORT + 21678 },
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    // Production Mode with Compiled Static Assets
    console.log("Starting production server with static asset hosting...");
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  // Restore last working Baileys session from MongoDB Atlas BEFORE booting OpenWA
  await restoreOpenWaSessionFromDb();

  // Ensure OpenWA WhatsApp Gateway is running
  ensureOpenWaProcess().catch((err) => {
    console.warn("[OpenWA] Background initialization warning:", err?.message || err);
  });

  // Periodically snapshot active Baileys session keys to MongoDB Atlas (every 3 minutes)
  setInterval(() => {
    if (lastKnownWaConnected) {
      backupOpenWaSessionToDb().catch(() => { });
    }
  }, 3 * 60 * 1000);

  // Save latest Baileys ratchet keys cleanly before Render/container shutdown
  const handleGracefulShutdown = async (signal: string) => {
    console.log(`[Shutdown] Received ${signal} — backing up WhatsApp session to MongoDB...`);
    try {
      await backupOpenWaSessionToDb({ force: true });
    } catch (_) { }
    if (openWaProcess && openWaProcess.exitCode === null) {
      try { openWaProcess.kill("SIGTERM"); } catch (_) { }
    }
    process.exit(0);
  };
  process.on("SIGTERM", () => { handleGracefulShutdown("SIGTERM"); });
  process.on("SIGINT", () => { handleGracefulShutdown("SIGINT"); });

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening at http://localhost:${PORT}`);
  });
}

startServer();
