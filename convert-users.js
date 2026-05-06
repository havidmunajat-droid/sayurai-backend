const fs = require('fs');

const sqlFile = process.argv[2];
if (!sqlFile) { console.log('Cara pakai: node convert-users.js "path\\ke\\file.sql"'); process.exit(1); }
if (!fs.existsSync(sqlFile)) { console.log('❌ File tidak ditemukan:', sqlFile); process.exit(1); }

console.log('📂 Membaca file:', sqlFile);
const content = fs.readFileSync(sqlFile, 'utf8');
console.log('✅ File berhasil dibaca, ukuran:', Math.round(content.length/1024), 'KB');

const lines = content.split('\n');
const users = [];
let inInsert = false, isUserTable = false, currentValues = '';

for (let i = 0; i < lines.length; i++) {
  const line = lines[i].trim();

  if (line === 'INSERT INTO') {
    const nextLine = (lines[i+1]||'').trim();
    if (nextLine.includes('`users`')) {
      inInsert = true; isUserTable = true; currentValues = '';
    }
    continue;
  }

  if (line.includes('INSERT INTO') && line.includes('`users`')) {
    inInsert = true; isUserTable = true; currentValues = ''; continue;
  }

  if (inInsert && isUserTable) {
    currentValues += ' ' + line;
    if (line.endsWith(');')) {
      const valMatch = currentValues.match(/VALUES\s*\((.+)\);/s);
      if (valMatch) {
        try {
          const parts = smartSplit(valMatch[1].trim());
          if (parts.length >= 7) {
            const id   = parseInt(parts[0]);
            const nama = parts[1].replace(/^'|'$/g,'').replace(/\\'/g,"'");
            const email= parts[2].replace(/^'|'$/g,'');
            // skip password (parts[3])
            const phone= parts[4].replace(/^'|'$/g,'');
            const status = parseInt(parts[6]) || 0;
            const id_role = parseInt(parts[10]) || 1;

            // Hanya import user aktif (status=1) dengan role user biasa (id_role=1)
            if (!isNaN(id) && nama && phone && status === 1) {
              // Bersihkan nomor telepon → format 08xx
              let no_wa = phone.toString().replace(/\D/g,'');
              if (no_wa.startsWith('62')) no_wa = '0' + no_wa.slice(2);
              if (no_wa.length >= 9 && no_wa.length <= 15) {
                users.push({ id, nama, email, no_wa, id_role });
              }
            }
          }
        } catch(e) {}
      }
      inInsert = false; isUserTable = false;
    }
  } else if (inInsert && !isUserTable) {
    if (line.endsWith(');')) inInsert = false;
  }
}

console.log(`👥 Total user ditemukan: ${users.length}`);

if (users.length === 0) {
  console.log('❌ Tidak ada user yang bisa dikonversi');
  process.exit(1);
}

// Generate SQL
let sql = `-- =============================================\n`;
sql += `-- IMPORT USER SAYUR.AI dari MamangSayur\n`;
sql += `-- Total: ${users.length} user\n`;
sql += `-- =============================================\n\n`;

sql += `INSERT INTO users (nama, no_wa, email, alamat, tipe, preferensi_masakan, poin_loyalitas) VALUES\n`;

const rows = users.map(u => {
  const nama  = u.nama.replace(/'/g,"''");
  const no_wa = u.no_wa.replace(/'/g,"''");
  const email = u.email ? u.email.replace(/'/g,"''") : '';
  const tipe  = u.id_role === 2 ? 'pesantren' : 'konsumen';
  return `('${nama}', '${no_wa}', ${email ? `'${email}'` : 'NULL'}, NULL, '${tipe}', '[]', 0)`;
});

sql += rows.join(',\n') + ';\n\n';
sql += `-- Cek hasil\nSELECT tipe, COUNT(*) as jumlah FROM users GROUP BY tipe;\n`;

fs.writeFileSync('users_import.sql', sql);
console.log(`\n🎉 Selesai! File tersimpan: users_import.sql`);
console.log(`📋 Copy isi file tersebut ke Supabase SQL Editor`);

function smartSplit(str) {
  const parts=[]; let cur='',inQ=false,depth=0;
  for(let i=0;i<str.length;i++){
    const c=str[i];
    if(c==="'"&&str[i-1]!=='\\') inQ=!inQ;
    else if(c==='('&&!inQ) depth++;
    else if(c===')'&&!inQ) depth--;
    else if(c===','&&!inQ&&depth===0){parts.push(cur.trim());cur='';continue;}
    cur+=c;
  }
  if(cur.trim()) parts.push(cur.trim());
  return parts;
}
