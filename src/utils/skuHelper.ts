import { Product } from "../types";

/**
 * Generate standardized SKU:
 * [3 letters Category Prefix][3 letters Brand/Manufacturer Prefix][2-digit sequence: 01, 02, ...]
 *
 * Example:
 * Category "Batteries" + Manufacturer "Exide" -> BATEXI01, BATEXI02, etc.
 * Category "Inverters" + Manufacturer "Luminous" -> INVLUM01, INVLUM02, etc.
 */
export function generateAutoSku(
  category: string,
  brand: string,
  existingProducts: (Product | Partial<Product>)[] = [],
  currentProductId?: string
): string {
  // 1. Clean Category and extract 3 alphabets
  const cleanCat = (category || "")
    .replace(/\(.*?\)/g, "") // strip anything in parentheses like (HSN: 85072000)
    .replace(/[^A-Za-z]/g, "")
    .toUpperCase();
  const catPrefix = (cleanCat.slice(0, 3) || "GEN").padEnd(3, "X");

  // 2. Clean Brand / Manufacturer and extract 3 alphabets
  let cleanBrand = (brand || "")
    .replace(/\(.*?\)/g, "")
    .replace(/[^A-Za-z]/g, "")
    .toUpperCase();

  // If brand is default placeholder like "-- Choose Brand --" or empty, use "GEN"
  if (!cleanBrand || cleanBrand.startsWith("CHOOSE") || cleanBrand === "GENERIC") {
    cleanBrand = "GEN";
  }
  const brandPrefix = (cleanBrand.slice(0, 3) || "GEN").padEnd(3, "X");

  const basePrefix = `${catPrefix}${brandPrefix}`; // e.g. "BATEXI"

  // 3. Scan existing products for sequence number
  let maxSeq = 0;
  const regex = new RegExp(`^${basePrefix}[-_]?(\\d+)`, "i");

  existingProducts.forEach((p) => {
    if (currentProductId && p.id === currentProductId) return;
    if (!p.sku) return;
    const match = p.sku.trim().toUpperCase().match(regex);
    if (match && match[1]) {
      const num = parseInt(match[1], 10);
      if (!isNaN(num) && num > maxSeq) {
        maxSeq = num;
      }
    }
  });

  const nextSeq = maxSeq + 1;
  const seqStr = String(nextSeq).padStart(2, "0"); // 01, 02, 03...

  return `${basePrefix}${seqStr}`;
}

