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

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Sayur.AI Backend jalan di port ${PORT}`);
}); 
