const fs = require('fs');

const sqlFile = process.argv[2];
if (!sqlFile) { console.log('Cara pakai: node convert-products.js "path\\ke\\file.sql"'); process.exit(1); }
if (!fs.existsSync(sqlFile)) { console.log('❌ File tidak ditemukan:', sqlFile); process.exit(1); }

console.log('📂 Membaca file:', sqlFile);
const content = fs.readFileSync(sqlFile, 'utf8');
console.log('✅ File berhasil dibaca, ukuran:', Math.round(content.length/1024), 'KB');

const KATEGORI_MAP = {1:'Sayur Mayur',2:'Sayur Buah',3:'Bumbu Dapur',4:'Lauk Daging & Ayam',5:'Lauk Ikan Segar',6:'Lauk Non Daging',7:'Kebutuhan Dapur',8:'Buah Segar',9:'Bahan Kering',10:'Bahan Kue',11:'Mart',12:'Paket Siap Masak'};

const lines = content.split('\n');
const products = [];
let inInsert = false, isProductTable = false, currentValues = '';

for (let i = 0; i < lines.length; i++) {
  const line = lines[i].trim();
  
  // Deteksi "INSERT INTO" di satu baris
  if (line === 'INSERT INTO') {
    // Cek baris berikutnya apakah products
    const nextLine = (lines[i+1]||'').trim();
    if (nextLine.includes('`products`')) {
      inInsert = true;
      isProductTable = true;
      currentValues = '';
    }
    continue;
  }
  
  // Juga deteksi format satu baris: INSERT INTO `products`
  if (line.includes('INSERT INTO') && line.includes('`products`')) {
    inInsert = true;
    isProductTable = true;
    currentValues = '';
    continue;
  }
  
  if (inInsert && isProductTable) {
    currentValues += ' ' + line;
    if (line.endsWith(');')) {
      const valMatch = currentValues.match(/VALUES\s*\((.+)\);/s);
      if (valMatch) {
        try {
          const parts = smartSplit(valMatch[1].trim());
          if (parts.length >= 11) {
            const id = parseInt(parts[0]);
            const name = parts[1].replace(/^'|'$/g,'').replace(/\\'/g,"'");
            const price = parseInt(parts[3]);
            const qty = parseFloat(parts[4])||0;
            const id_category = parseInt(parts[6]);
            const type_qty = parts[7].replace(/^'|'$/g,'').toUpperCase();
            const type_weight = parts[8].replace(/^'|'$/g,'').toUpperCase();
            const status = parseInt(parts[10]);
            if (!isNaN(id) && name && !isNaN(price)) products.push({id,name,price,qty,id_category,type_qty,type_weight,status});
          }
        } catch(e) {}
      }
      inInsert = false;
      isProductTable = false;
    }
  } else if (inInsert && !isProductTable) {
    // Bukan tabel products, skip
    if (line.endsWith(');')) inInsert = false;
  }
}

console.log(`📦 Total produk: ${products.length}`);
const aktif = products.filter(p=>p.status===1);
console.log(`✅ Aktif: ${aktif.length}`);
const relevan = aktif.filter(p=>p.id_category>=1&&p.id_category<=12);
console.log(`🥬 Relevan: ${relevan.length}`);

if (relevan.length===0) { console.log('❌ Tidak ada produk'); process.exit(1); }

const rows = relevan.map(p=>{
  const nama = p.name.replace(/'/g,"''");
  const kat = KATEGORI_MAP[p.id_category]||'Lainnya';
  let sat = 'pcs';
  if (p.type_weight==='KG'||p.type_weight==='GRAM') sat='kg';
  else if (p.type_qty==='IKAT') sat='ikat';
  else if (p.type_qty==='PACK'||p.type_qty==='BUNGKUS') sat='pack';
  const min = sat==='kg'?0.1:1;
  return `('${nama}','${kat}','${sat}',${p.price},${min},${p.qty},true,NULL)`;
});

let sql = `-- Import Produk Sayur.AI\n-- Total: ${relevan.length} produk\n\nINSERT INTO products (nama,kategori,satuan_dasar,harga_per_satuan,min_pembelian,stok,tersedia,deskripsi) VALUES\n`;
sql += rows.join(',\n') + ';\n\nSELECT kategori, COUNT(*) as jumlah FROM products GROUP BY kategori ORDER BY jumlah DESC;\n';
fs.writeFileSync('products_import.sql', sql);
console.log(`\n🎉 Selesai! File: products_import.sql`);

function smartSplit(str) {
  const parts=[]; let cur='',inQ=false;
  for(let i=0;i<str.length;i++){
    const c=str[i];
    if(c==="'"&&str[i-1]!=='\\') inQ=!inQ;
    else if(c===','&&!inQ){parts.push(cur.trim());cur='';continue;}
    cur+=c;
  }
  if(cur.trim()) parts.push(cur.trim());
  return parts;
}
