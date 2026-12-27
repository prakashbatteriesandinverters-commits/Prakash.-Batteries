const fs = require('fs');

function processFile(filePath) {
  let content = fs.readFileSync(filePath, 'utf8');

  // 1. SKU -> order-1
  content = content.replace(
    /\{\/\* SKU \*\/\}\s*<div className="space-y-1">/g,
    '{/* SKU */}\n                  <div className="space-y-1 order-1">'
  );
  
  // 2. Split Warranty -> Wrap with type !== 'service', add order-2
  content = content.replace(
    /\{\/\* Split Warranty \*\/\}\s*<div className="space-y-1">/g,
    '{/* Split Warranty */}\n                  {type !== "service" && (\n                  <div className="space-y-1 order-2">'
  );
  content = content.replace(
    /<\/div>\n                    <\/div>\n                  <\/div>\n\n                  \{\/\* Restored Taxable Status Box \*\/\}/g,
    '</div>\n                    </div>\n                  </div>\n                  )}\n\n                  {/* Restored Taxable Status Box */}'
  );
  
  // 3. Taxable Status -> order-3
  content = content.replace(
    /\{\/\* Restored Taxable Status Box \*\/\}\s*<div className="space-y-1">/g,
    '{/* Restored Taxable Status Box */}\n                  <div className="space-y-1 order-3">'
  );
  
  // 4. Dealer Price -> Wrap with type !== 'service', add order-4
  content = content.replace(
    /\{\/\* Cost Price \*\/\}\s*<div className="space-y-1">/g,
    '{/* Cost Price */}\n                  {type !== "service" && (\n                  <div className="space-y-1 order-4">'
  );
  content = content.replace(
    /className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-500 font-medium"\n                    \/>\n                  <\/div>\n\n                  \{\/\* MRP \*\/\}/g,
    'className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 outline-none focus:border-blue-500 font-medium"\n                    />\n                  </div>\n                  )}\n\n                  {/* MRP */}'
  );
  
  // 5. MRP -> order-2 if service, else order-5
  content = content.replace(
    /\{\/\* MRP \*\/\}\s*<div className="space-y-1">/g,
    '{/* MRP */}\n                  <div className={`space-y-1 ${type === "service" ? "order-2" : "order-5"}`}>'
  );
  
  // 6. Warehouse Stock -> order-6
  content = content.replace(
    /\{\/\* Warehouse Stock \*\/\}\s*\{\!\(type === "service"/g,
    '{/* Warehouse Stock */}\n                  {!(type === "service"'
  );
  // Actually, Warehouse stock is conditionally rendered but we can just add order-6 to its wrapper if we want,
  // but let's see how it's written: it has `div className="space-y-1"` inside the `{!(...)}` block.
  content = content.replace(
    /\{\!\(type === "service" \|\| localCategories\.find\(c => c\.name === category\)\?\.isSac\) && \(\s*<div className="space-y-1">/g,
    '{!(type === "service" || localCategories.find(c => c.name === category)?.isSac) && (\n                    <div className="space-y-1 order-6">'
  );
  
  fs.writeFileSync(filePath, content);
  console.log('Processed ' + filePath);
}

processFile('src/components/ProductFormModal.tsx');
processFile('src/components/InventoryManager.tsx');
