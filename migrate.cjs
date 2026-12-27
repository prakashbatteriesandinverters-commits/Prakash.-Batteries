const fs = require('fs');
let file = fs.readFileSync('src/data/mockData.ts', 'utf8');
file = file.replace(/Inverters & UPS/g, 'Inverters');
file = file.replace(/Accessories/g, 'Services');
file = file.replace(/Electronics/g, 'Services');
fs.writeFileSync('src/data/mockData.ts', file);
