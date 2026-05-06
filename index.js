require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { createClient } = require('@supabase/supabase-js');

const app = express();
app.use(cors());
app.use(express.json());

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_KEY
);

// Test koneksi
app.get('/', (req, res) => {
  res.json({ status: 'ok', message: 'Sayur.AI Backend berjalan!' });
});

// GET semua produk
app.get('/products', async (req, res) => {
  const { data, error } = await supabase
    .from('products')
    .select('*')
    .eq('tersedia', true);
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// GET semua resep
app.get('/resep', async (req, res) => {
  const { data, error } = await supabase
    .from('resep')
    .select('*, resep_bahan(*, products(*))');
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// POST order baru
app.post('/orders', async (req, res) => {
  const { user_id, items, catatan } = req.body;
  const subtotal = items.reduce((sum, i) => sum + i.subtotal, 0);
  const total = subtotal + 5000;
  const no_faktur = 'INV' + Date.now();

  const { data: order, error: orderError } = await supabase
    .from('orders')
    .insert({ user_id, no_faktur, subtotal, total, catatan, ongkir: 5000 })
    .select().single();

  if (orderError) return res.status(500).json({ error: orderError.message });

  const orderItems = items.map(i => ({ ...i, order_id: order.id }));
  const { error: itemsError } = await supabase
    .from('order_items').insert(orderItems);

  if (itemsError) return res.status(500).json({ error: itemsError.message });
  res.json({ success: true, order });
});

// GET orders
app.get('/orders', async (req, res) => {
  const { data, error } = await supabase
    .from('orders')
    .select('*, order_items(*, products(*))')
    .order('created_at', { ascending: false });
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

const bcrypt = require('bcryptjs');

// POST /auth/register
app.post('/auth/register', async (req, res) => {
  const { nama, no_wa, pin } = req.body;
  if (!nama || !no_wa || !pin) return res.status(400).json({ error: 'Nama, nomor WA, dan PIN wajib diisi' });
  if (pin.length !== 6) return res.status(400).json({ error: 'PIN harus 6 angka' });

  const { data: existing } = await supabase.from('users').select('id').eq('no_wa', no_wa).single();
  if (existing) return res.status(400).json({ error: 'Nomor WA sudah terdaftar' });

  const pin_hash = await bcrypt.hash(pin, 10);
  const { data, error } = await supabase.from('users')
    .insert({ nama, no_wa, pin_hash, tipe: 'konsumen', preferensi_masakan: [], poin_loyalitas: 0 })
    .select().single();

  if (error) return res.status(500).json({ error: error.message });
  const { pin_hash: _, ...user } = data;
  res.json({ success: true, user });
});

// POST /auth/login
app.post('/auth/login', async (req, res) => {
  const { no_wa, pin } = req.body;
  if (!no_wa || !pin) return res.status(400).json({ error: 'Nomor WA dan PIN wajib diisi' });

  const { data: user, error } = await supabase.from('users').select('*').eq('no_wa', no_wa).single();
  if (error || !user) return res.status(400).json({ error: 'Nomor WA tidak ditemukan' });
  if (!user.pin_hash) return res.status(400).json({ error: 'Akun belum punya PIN. Silakan daftar ulang.' });

  const valid = await bcrypt.compare(pin, user.pin_hash);
  if (!valid) return res.status(400).json({ error: 'PIN salah' });

  await supabase.from('users').update({ last_login: new Date() }).eq('id', user.id);
  const { pin_hash: _, ...safeUser } = user;
  res.json({ success: true, user: safeUser });
});

// GET /users
app.get('/users', async (req, res) => {
  const { data, error } = await supabase.from('users')
    .select('id, nama, no_wa, email, tipe, poin_loyalitas, created_at, last_login')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) return res.status(500).json({ error: error.message });

  // Hitung jumlah order per user
  const usersWithOrders = await Promise.all(data.map(async (user) => {
    const { count } = await supabase.from('orders')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', user.id);
    return { ...user, total_orders: count || 0 };
  }));

  res.json(usersWithOrders);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Sayur.AI Backend jalan di port ${PORT}`);
}); 
