import { useMemo, useState } from "react";

type Item = {
  id: string;
  name: string;
  meta1: string;
  meta2: string;
  qty: number;
  price: number;
};

const ones = [
  "Zero","One","Two","Three","Four","Five","Six","Seven","Eight","Nine",
  "Ten","Eleven","Twelve","Thirteen","Fourteen","Fifteen","Sixteen","Seventeen","Eighteen","Nineteen",
];
const tens = ["","","Twenty","Thirty","Forty","Fifty","Sixty","Seventy","Eighty","Ninety"];

function twoDigits(n: number): string {
  if (n < 20) return ones[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return tens[t] + (o ? " " + ones[o] : "");
}
function threeDigits(n: number): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  let s = "";
  if (h) s += ones[h] + " Hundred";
  if (r) s += (s ? " " : "") + twoDigits(r);
  return s;
}
function numberToWords(num: number): string {
  const n = Math.floor(num);
  if (n === 0) return "Zero Rupees Only";
  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const rest = n % 1000;
  let s = "";
  if (crore) s += threeDigits(crore) + " Crore ";
  if (lakh) s += threeDigits(lakh) + " Lakh ";
  if (thousand) s += threeDigits(thousand) + " Thousand ";
  if (rest) s += threeDigits(rest);
  return s.trim() + " Rupees Only";
}

function Editable({
  value,
  onChange,
  className = "",
  as: As = "span",
}: {
  value: string;
  onChange: (v: string) => void;
  className?: string;
  as?: "span" | "div" | "h1" | "p";
}) {
  return (
    <As
      contentEditable
      suppressContentEditableWarning
      spellCheck={false}
      onBlur={(e) => onChange((e.target as HTMLElement).innerText)}
      className={`outline-none rounded-sm focus:bg-[color:var(--invoice-green-soft)]/40 focus:ring-1 focus:ring-[color:var(--invoice-green)]/40 px-0.5 -mx-0.5 ${className}`}
    >
      {value}
    </As>
  );
}

function fmt(n: number) {
  return n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export default function Invoice() {
  const [company, setCompany] = useState("Prakash Battery & Inverters");
  const [addr1, setAddr1] = useState("Shop No 1, Pawar Properties, Grant Rd,");
  const [addr2, setAddr2] = useState("opp. to Police Station, Rakshak Nagar,");
  const [addr3, setAddr3] = useState("Kharadi, Pune, Maharashtra 411014");
  const [gstin, setGstin] = useState("09AAPPP8472P1ZN");
  const [phone, setPhone] = useState("+91 98123 45678");
  const [email, setEmail] = useState("contact@prakashbattery.in");
  const [status, setStatus] = useState("PAID");

  const [invNo, setInvNo] = useState("PBI-2026-1042");
  const [invDate, setInvDate] = useState("2026-07-22");
  const [terms, setTerms] = useState("Fully Paid");

  const [billName, setBillName] = useState("Ms. Aditi Ranjan");
  const [billAddr, setBillAddr] = useState("Maharaja PG, Lane No. 1, Gulmohar City,");
  const [billVehicle, setBillVehicle] = useState("Vehicle: MH12 NH 4526");
  const [billPhone, setBillPhone] = useState("+91 8401337310");
  const [billEmail, setBillEmail] = useState("aditir1609@gmail.com");


  const [items, setItems] = useState<Item[]>([
    {
      id: "1",
      name: "Exide Exide ML40LBH",
      meta1: "SKU: EXI-113   |   Warranty: 24+24 Months",
      meta2: "Category: Batteries (HSN: 8507)",
      qty: 1,
      price: 4690,
    },
  ]);

  const [discountPct, setDiscountPct] = useState(19);
  const [gstPct, setGstPct] = useState(18);

  const subtotal = useMemo(() => items.reduce((s, i) => s + i.qty * i.price, 0), [items]);
  const discount = subtotal * (discountPct / 100);
  const taxable = subtotal - discount;
  const gst = taxable * (gstPct / 100);
  // The reference sample shows Grand Total = Subtotal - Discount (rounded).
  const grandTotal = Math.round(subtotal - discount);

  const updateItem = (id: string, patch: Partial<Item>) =>
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)));

  const addItem = () =>
    setItems((p) => [
      ...p,
      { id: crypto.randomUUID(), name: "New Item", meta1: "SKU: —", meta2: "Category: —", qty: 1, price: 0 },
    ]);
  const removeItem = (id: string) => setItems((p) => p.filter((i) => i.id !== id));

  return (
    <div className="min-h-screen bg-neutral-100 py-8 px-4 print:bg-white print:p-0">
      <div className="mx-auto max-w-4xl print:hidden mb-4 flex items-center justify-between text-sm text-neutral-600">
        <span>Click any field to edit.</span>
        <div className="flex gap-2">
          <button
            onClick={addItem}
            className="rounded-md border border-neutral-300 bg-white px-3 py-1.5 hover:bg-neutral-50"
          >
            + Add item
          </button>
          <button
            onClick={() => window.print()}
            className="rounded-md bg-[color:var(--invoice-green)] text-white px-3 py-1.5 hover:opacity-90"
          >
            Print / PDF
          </button>
        </div>
      </div>

      <article className="mx-auto max-w-4xl bg-white shadow-sm print:shadow-none px-14 py-12 print:px-4 print:py-4 print:max-w-none font-sans text-[15px] text-foreground min-h-[960px] print:min-h-[950px] flex flex-col justify-between">
        <div>
          {/* Header */}
          <header className="flex items-start justify-between gap-8 pb-6 border-b-2 border-[color:var(--invoice-rule)]">
            <div className="flex-1">
              <Editable
                as="h1"
                value={company}
                onChange={setCompany}
                className="text-4xl font-extrabold tracking-tight text-foreground"
              />
              <div className="mt-3 space-y-1 text-neutral-600 text-[15px]">
                <Editable as="div" value={addr1} onChange={setAddr1} />
                <Editable as="div" value={addr2} onChange={setAddr2} />
                <Editable as="div" value={addr3} onChange={setAddr3} />
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] text-neutral-600">
                <div>
                  <span className="font-semibold text-neutral-700">GSTIN: </span>
                  <Editable value={gstin} onChange={setGstin} className="font-bold text-neutral-900 tracking-wide" />
                </div>
                <span className="text-neutral-300">|</span>
                <div className="font-medium">
                  <Editable value={phone} onChange={setPhone} />
                </div>
                <span className="text-neutral-300">|</span>
                <div>
                  <Editable value={email} onChange={setEmail} className="text-neutral-600" />
                </div>
              </div>
            </div>
            <div>
              <Editable
                value={status}
                onChange={setStatus}
                className="inline-flex items-center justify-center rounded-md border border-[color:var(--invoice-green)] bg-[color:var(--invoice-green-soft)]/70 px-6 py-2 text-sm font-bold tracking-widest text-[color:var(--invoice-green)] uppercase shadow-2xs"
              />
            </div>
          </header>

          {/* Details */}
          <section className="mt-6 grid grid-cols-2 gap-12">
            <div>
              <div className="text-[color:var(--invoice-green)] font-bold tracking-widest text-xs uppercase">
                INVOICE DETAILS
              </div>
              <div className="mt-3 space-y-2 text-[15px]">
                <div>
                  <span className="inline-block w-32 font-bold text-foreground">Invoice No:</span>
                  <Editable value={invNo} onChange={setInvNo} className="text-neutral-700 font-medium" />
                </div>
                <div>
                  <span className="inline-block w-32 font-bold text-foreground">Invoice Date:</span>
                  <Editable value={invDate} onChange={setInvDate} className="text-neutral-700 font-medium" />
                </div>
                <div>
                  <span className="inline-block w-32 font-bold text-foreground">Terms:</span>
                  <Editable
                    value={terms}
                    onChange={setTerms}
                    className="text-[color:var(--invoice-green)] font-bold"
                  />
                </div>
              </div>
            </div>
            <div>
              <div className="text-[color:var(--invoice-green)] font-bold tracking-widest text-xs uppercase">
                BILL TO
              </div>
              <div className="mt-3 space-y-1 text-[15px] text-neutral-600">
                <Editable as="div" value={billName} onChange={setBillName} className="font-bold text-lg text-foreground pb-0.5" />
                <Editable as="div" value={billAddr} onChange={setBillAddr} />
                <Editable as="div" value={billVehicle} onChange={setBillVehicle} />
                <div className="pt-1 flex items-center gap-3 text-[14px]">
                  <Editable value={billPhone} onChange={setBillPhone} className="font-medium text-neutral-800" />
                  <span className="text-neutral-300">|</span>
                  <Editable value={billEmail} onChange={setBillEmail} />
                </div>
              </div>
            </div>
          </section>

          <hr className="mt-6 border-neutral-200" />

          {/* Items Table */}
          <section className="mt-6">
            <div className="grid grid-cols-12 gap-4 rounded-md bg-[color:var(--invoice-green-soft)]/70 px-6 py-3 text-[color:var(--invoice-green)] text-xs font-bold tracking-widest uppercase">
              <div className="col-span-6">PRODUCT DESCRIPTION</div>
              <div className="col-span-2 text-center">QTY</div>
              <div className="col-span-2 text-right">MRP (UNIT PRICE)</div>
              <div className="col-span-2 text-right">AMOUNT</div>
            </div>

            <div className="divide-y divide-neutral-200 border-b border-neutral-200 min-h-[120px]">
              {items.map((it) => (
                <div key={it.id} className="group grid grid-cols-12 gap-4 px-6 py-4 items-center">
                  <div className="col-span-6 pr-4">
                    <Editable
                      as="div"
                      value={it.name}
                      onChange={(v) => updateItem(it.id, { name: v })}
                      className="font-bold text-[16px] text-foreground"
                    />
                    <Editable
                      as="div"
                      value={it.meta1}
                      onChange={(v) => updateItem(it.id, { meta1: v })}
                      className="text-neutral-500 text-xs mt-1 block"
                    />
                    <Editable
                      as="div"
                      value={it.meta2}
                      onChange={(v) => updateItem(it.id, { meta2: v })}
                      className="text-neutral-500 text-xs mt-0.5 block"
                    />
                  </div>
                  <div className="col-span-2 text-center">
                    <span className="print:hidden inline-block">
                      <input
                        type="number"
                        value={it.qty}
                        onChange={(e) => updateItem(it.id, { qty: Number(e.target.value) || 0 })}
                        className="w-16 bg-transparent text-center font-medium outline-none border border-transparent hover:border-neutral-300 focus:border-[color:var(--invoice-green)] focus:bg-[color:var(--invoice-green-soft)]/20 rounded py-1"
                      />
                    </span>
                    <span className="hidden print:inline-block font-medium text-neutral-800 py-1">{it.qty}</span>
                  </div>
                  <div className="col-span-2 text-right font-medium text-neutral-800">
                    <span className="print:hidden flex items-center justify-end">
                      <span className="text-neutral-500 mr-1">₹</span>
                      <input
                        type="number"
                        value={it.price}
                        onChange={(e) => updateItem(it.id, { price: Number(e.target.value) || 0 })}
                        className="w-20 bg-transparent text-right outline-none border border-transparent hover:border-neutral-300 focus:border-[color:var(--invoice-green)] focus:bg-[color:var(--invoice-green-soft)]/20 rounded px-1 py-1"
                      />
                    </span>
                    <span className="hidden print:inline-block py-1">₹{fmt(it.price)}</span>
                  </div>
                  <div className="col-span-2 text-right font-bold text-foreground py-1">
                    ₹{fmt(it.qty * it.price)}
                  </div>
                  {items.length > 1 && (
                    <button
                      onClick={() => removeItem(it.id)}
                      className="col-span-12 -mt-1 text-right text-xs text-red-500 opacity-0 group-hover:opacity-100 transition-opacity print:hidden"
                    >
                      Remove item
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* Totals and Payment Details Block */}
          <section className="mt-6 grid grid-cols-12 gap-8 items-start">
            <div className="col-span-6 pr-4">
              <div className="text-[color:var(--invoice-green)] font-bold tracking-widest text-xs uppercase">
                TOTAL AMOUNT (IN WORDS)
              </div>
              <div className="mt-2 font-bold text-[16px] text-foreground leading-snug">
                {numberToWords(grandTotal)}
              </div>
            </div>

            <div className="col-span-6 text-[15px] space-y-2 bg-neutral-50 print:bg-transparent p-5 print:p-0 rounded-xl border border-neutral-100 print:border-none">
              <div className="flex justify-between items-center py-0.5 text-neutral-600">
                <span>Subtotal</span>
                <span className="font-semibold text-foreground">₹{fmt(subtotal)}</span>
              </div>
              <div className="flex justify-between items-center py-0.5 text-[color:var(--invoice-green)] font-medium">
                <span className="flex items-center">
                  <span>Discount</span>
                  <span className="print:hidden flex items-center ml-1">
                    (<input
                      type="number"
                      value={discountPct}
                      onChange={(e) => setDiscountPct(Number(e.target.value) || 0)}
                      className="w-10 bg-white border border-neutral-200 rounded text-center px-1 py-0.5 mx-1 focus:outline-none focus:border-[color:var(--invoice-green)] text-xs font-bold text-neutral-700"
                    />%)
                  </span>
                  <span className="hidden print:inline text-neutral-600 ml-1.5 font-normal">({discountPct}%)</span>
                </span>
                <span>-₹{fmt(discount)}</span>
              </div>
              <hr className="border-neutral-200 my-1" />
              <div className="flex justify-between items-center py-0.5 text-neutral-600">
                <span>Taxable Amount</span>
                <span className="font-semibold text-foreground">₹{fmt(taxable)}</span>
              </div>
              <div className="flex justify-between items-center py-0.5 text-neutral-600">
                <span className="flex items-center">
                  <span>Total GST</span>
                  <span className="print:hidden flex items-center ml-1">
                    (<input
                      type="number"
                      value={gstPct}
                      onChange={(e) => setGstPct(Number(e.target.value) || 0)}
                      className="w-10 bg-white border border-neutral-200 rounded text-center px-1 py-0.5 mx-1 focus:outline-none focus:border-[color:var(--invoice-green)] text-xs font-bold text-neutral-700"
                    />%)
                  </span>
                  <span className="hidden print:inline ml-1.5 font-normal">({gstPct}%)</span>
                </span>
                <span className="font-semibold text-foreground">₹{fmt(gst)}</span>
              </div>
              <hr className="border-neutral-200 my-1" />
              <div className="flex justify-between items-center pt-1">
                <span className="font-bold text-lg text-foreground">Grand Total</span>
                <span className="font-extrabold text-2xl text-[color:var(--invoice-green)]">₹{fmt(grandTotal)}</span>
              </div>
            </div>
          </section>
        </div>

        {/* Footer */}
        <footer className="mt-12 pt-6 border-t-2 border-[color:var(--invoice-rule)] grid grid-cols-12 gap-8 items-end">
          <div className="col-span-7">
            <div className="text-[color:var(--invoice-green)] font-bold tracking-widest text-xs uppercase">
              TERMS &amp; CONDITIONS
            </div>
            <ul className="mt-2 text-neutral-600 text-[13px] leading-relaxed space-y-1 list-none p-0">
              <li>1. Warranty will be provided strictly in accordance with company standards &amp; policy.</li>
              <li>2. Goods once sold will not be taken back or exchanged.</li>
              <li>3. All disputes are subject to Pune Jurisdiction only.</li>
            </ul>
            <p className="mt-2.5 text-xs font-medium text-neutral-500">
              Thank you for your business! For any queries, connect directly to our support number.
            </p>
          </div>
          <div className="col-span-5 flex flex-col items-end justify-end text-right h-full">
            <div className="text-xs font-semibold text-neutral-700 mb-12">
              For <Editable value={company} onChange={setCompany} />
            </div>
            <div className="w-56 border-t border-neutral-400 mb-2" />
            <div className="text-[color:var(--invoice-green)] font-bold tracking-widest text-xs uppercase">
              AUTHORIZED SIGNATORY
            </div>
          </div>
        </footer>
      </article>
    </div>
  );
}