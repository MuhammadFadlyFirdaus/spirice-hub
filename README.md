# Spirice Hub

**Integrated Digital Food Commerce & Management Platform** — *Smart Nutrition. Sustainable Distribution.*

## Fitur Utama

1. **Customer Website (B2C)**
   - Katalog produk dengan filter kategori, pencarian, dan status stok real-time dari batch FEFO.
   - Modal detail gizi tervalidasi (komposisi, tabel nilai gizi lengkap, cara penyajian, petunjuk penyimpanan).
   - Keranjang belanja & checkout dengan alokasi stok otomatis **FEFO** (*First-Expired, First-Out*).
   - Pelacakan pesanan publik lengkap dengan jejak batch alokasi FEFO.
   - Halaman Tentang Kami (termasuk implementasi Business Model Canvas) & Kontak/FAQ.

2. **B2B & Wholesale System**
   - Formulir pengajuan pesanan grosir multi-produk untuk organisasi mahasiswa, acara, komunitas, dan koperasi.
   - Pelacakan status pengajuan & penawaran harga resmi via kode B2B.

3. **Admin Dashboard & Demand-Based Production Planning**
   - Autentikasi admin berbasis token sesi (`admin@spirice.id` / `spirice2026`).
   - Overview KPI, grafik permintaan produk, dan ekspor laporan CSV.
   - Manajemen produk (CRUD), manajemen pesanan B2C, manajemen pengajuan/penawaran B2B.
   - **FEFO Inventory Management**: pelacakan batch per tanggal kedaluwarsa terdekat, catat stok masuk, dan *write-off* stok kedaluwarsa.
   - **Demand-Based Production Planning**: perhitungan transparan anti perhitungan ganda:
     `Produksi = max(0, Pesanan Belum Dipenuhi + Target Buffer - Stok Efektif Layak Jual)`.

## Cara Menjalankan Secara Lokal

```bash
cd /home/fadori/Projects/Web/spirice-hub
.venv/bin/python run.py
```

Buka browser:
- **Customer Storefront & B2B**: http://127.0.0.1:8000/
- **Admin Dashboard**: http://127.0.0.1:8000/admin
- **API Docs (Swagger)**: http://127.0.0.1:8000/docs

## Menjalankan Pengujian

```bash
cd /home/fadori/Projects/Web/spirice-hub
.venv/bin/pytest -v
```
