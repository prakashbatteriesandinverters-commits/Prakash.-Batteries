const fs = require('fs');

function processFile(filePath) {
  let content = fs.readFileSync(filePath, 'utf8');
  
  // 1. Cost Price -> Dealer Price
  content = content.replace(/Cost Price \(₹\) \*/g, 'Dealer Price (₹) *');
  
  // 2. Model Name -> Product Name
  content = content.replace(/Model Name \*/g, 'Product Name *');
  
  // 3. Remove type === 'product' from SKU generation
  content = content.replace(/if \(type === "product" && !sku && !editingProduct\)/g, 'if (!sku && !editingProduct)');
  
  // 4. Hide Brand Manufacturer if service
  const brandStart = '                  {/* Brand Manufacturer Selector */}\n                  <div className="space-y-1">';
  const newBrandStart = '                  {/* Brand Manufacturer Selector */}\n                  {type !== "service" && (\n                  <div className="space-y-1">';
  content = content.replace(brandStart, newBrandStart);
  
  const brandEndReplaced = '                      </select>\n                    )}\n                  </div>\n\n                  {/* Product Name */}';
  const newBrandEnd = '                      </select>\n                    )}\n                  </div>\n                  )}\n\n                  {/* Product Name */}';
  content = content.replace(brandEndReplaced, newBrandEnd);
  
  // 5. Make Product Name full width if service
  const modelStart = '                  {/* Product Name */}\n                  <div className="space-y-1">';
  const newModelStart = '                  {/* Product Name */}\n                  <div className={`space-y-1 ${type === "service" ? "sm:col-span-2" : ""}`}>';
  content = content.replace(modelStart, newModelStart);
  
  fs.writeFileSync(filePath, content);
  console.log('Processed ' + filePath);
}

processFile('src/components/ProductFormModal.tsx');
processFile('src/components/InventoryManager.tsx');
