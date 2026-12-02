"""Realistic initial seed data for Spirice Hub."""

from __future__ import annotations

import json
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from .database import db_transaction, hash_password, init_db


def _now_iso(days_offset: int = 0) -> str:
    return (
        datetime.now(timezone.utc) + timedelta(days=days_offset)
    ).strftime("%Y-%m-%dT%H:%M:%SZ")


def _date_str(days_offset: int = 0) -> str:
    return (date.today() + timedelta(days=days_offset)).isoformat()


def seed_database(db_path: Path | None = None, force: bool = False) -> bool:
    """Populate initial Spirice products, FEFO batches, orders, and admin user.

    Returns True if seed ran, False if data already existed (unless force=True).
    """
    init_db(db_path)

    with db_transaction(db_path) as conn:
        existing = conn.execute("SELECT COUNT(*) FROM products").fetchone()[0]
        if existing > 0 and not force:
            return False

        if force:
            for table in (
                "batch_allocations",
                "stock_movements",
                "b2c_order_items",
                "b2c_orders",
                "b2b_request_items",
                "b2b_requests",
                "inventory_batches",
                "products",
                "contact_messages",
                "admin_sessions",
                "admin_users",
            ):
                conn.execute(f"DELETE FROM {table};")

        # 1. Admin User
        pw_hash, salt = hash_password("spirice2026")
        conn.execute(
            """
            INSERT INTO admin_users (email, name, role, password_hash, salt, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (
                "admin@spirice.id",
                "Navin Pratama",
                "Operations & Supply Lead",
                pw_hash,
                salt,
                _now_iso(-15),
            ),
        )

        # 2. Spirice Products
        products = [
            {
                "sku": "SPR-ORI-180",
                "slug": "spirice-original-rice-bowl",
                "name": "Spirice Original Instant Rice Bowl",
                "category": "Single Pack",
                "tagline": "Nasi instan fortifikasi spirulina siap seduh 3 menit",
                "description": (
                    "Nasi instan bernutrisi tinggi yang diperkaya mikroalga spirulina organik "
                    "dan beras pilihan lokal. Dirancang khusus untuk mahasiswa, penghuni kos, "
                    "dan pekerja muda yang membutuhkan asupan energi seimbang secara praktis."
                ),
                "price": 18000,
                "weight_grams": 180,
                "composition": (
                    "Beras putih & beras merah kukus kering (78%), ekstrak Spirulina platensis (4%), "
                    "bumbu gurih kaldu jamur alami, bawang putih panggang, daun bawang kering, minyak wijen."
                ),
                "nutrition_json": json.dumps(
                    {
                        "serving_size": "180 g (1 porsi saji)",
                        "energy_kcal": 290,
                        "protein_g": 9.5,
                        "carbs_g": 54.0,
                        "fat_g": 3.8,
                        "fiber_g": 4.2,
                        "spirulina_mg": 1200,
                        "iron_mg": 3.6,
                    }
                ),
                "serving_instructions": (
                    "1. Buka penutup dan tuang bumbu ke dalam cup.\n"
                    "2. Tambahkan 200 ml air panas mendidih hingga batas garis.\n"
                    "3. Tutup rapat dan diamkan 3-4 menit.\n"
                    "4. Aduk merata, Spirice siap dinikmati selagi hangat."
                ),
                "storage_instructions": (
                    "Simpan di tempat sejuk dan kering (suhu ruang 20-28°C), jauhkan dari paparan "
                    "sinar matahari langsung. Konsumsi segera setelah kemasan dibuka."
                ),
                "target_buffer_stock": 20,
                "daily_production_capacity": 180,
                "badge_color": "#1B4332",
                "is_featured": 1,
            },
            {
                "sku": "SPR-RND-200",
                "slug": "spirice-spicy-rendang-bowl",
                "name": "Spirice Spicy Rendang Nutrition Rice",
                "category": "Single Pack",
                "tagline": "Cita rasa rendang autentik dengan protein nabati & spirulina",
                "description": (
                    "Perpaduan nasi fortifikasi spirulina dengan bumbu rendang rempah Nusantara dan "
                    "potongan protein kedelai bertekstur. Mengenyangkan lebih lama tanpa pengawet sintetis."
                ),
                "price": 22000,
                "weight_grams": 200,
                "composition": (
                    "Beras kukus instan fortifikasi spirulina (72%), bumbu rendang rempah alami "
                    "(lengkuas, serai, cabai merah, santan bubuk), textured soy protein (10%), garam laut."
                ),
                "nutrition_json": json.dumps(
                    {
                        "serving_size": "200 g (1 porsi saji)",
                        "energy_kcal": 340,
                        "protein_g": 12.8,
                        "carbs_g": 56.0,
                        "fat_g": 7.2,
                        "fiber_g": 5.1,
                        "spirulina_mg": 1200,
                        "iron_mg": 4.1,
                    }
                ),
                "serving_instructions": (
                    "1. Masukkan beras instan dan bumbu rendang ke dalam mangkuk.\n"
                    "2. Tuang 220 ml air mendidih, aduk perlahan.\n"
                    "3. Tutup selama 4 menit agar rempah meresap sempurna.\n"
                    "4. Aduk kembali dan sajikan hangat."
                ),
                "storage_instructions": (
                    "Simpan dalam wadah tertutup di area kering dengan kelembaban rendah. "
                    "Hindari tempat lembab untuk menjaga kerenyahan bumbu kering."
                ),
                "target_buffer_stock": 25,
                "daily_production_capacity": 140,
                "badge_color": "#9B2226",
                "is_featured": 1,
            },
            {
                "sku": "SPR-OAT-160",
                "slug": "spirice-matcha-oat-porridge",
                "name": "Spirice Green Oat & Spirulina Porridge",
                "category": "Single Pack",
                "tagline": "Bubur sarapan tinggi serat dengan oat utuh, matcha & spirulina",
                "description": (
                    "Pilihan sarapan praktis rendah gula untuk pagi yang padat. Menggabungkan "
                    "rolled oat utuh, tepung beras cokelat, matcha, dan spirulina untuk fokus kuliah maupun kerja."
                ),
                "price": 19500,
                "weight_grams": 160,
                "composition": (
                    "Rolled oat utuh (52%), tepung beras cokelat instan (26%), bubuk matcha (3%), "
                    "Spirulina platensis (3.5%), gula kelapa organik, biji chia, susu oat bubuk."
                ),
                "nutrition_json": json.dumps(
                    {
                        "serving_size": "160 g (1 porsi saji)",
                        "energy_kcal": 260,
                        "protein_g": 10.2,
                        "carbs_g": 44.0,
                        "fat_g": 4.5,
                        "fiber_g": 6.8,
                        "spirulina_mg": 1000,
                        "iron_mg": 3.2,
                    }
                ),
                "serving_instructions": (
                    "1. Tuang seluruh isi kemasan ke gelas atau mangkuk.\n"
                    "2. Seduh dengan 180 ml air panas (85-95°C).\n"
                    "3. Aduk hingga mengental lembut selama 2 menit.\n"
                    "4. Siap dikonsumsi sebagai sarapan cepat."
                ),
                "storage_instructions": (
                    "Simpan di suhu ruang sejuk dan kering. Tutup rapat klip kemasan apabila belum langsung diseduh."
                ),
                "target_buffer_stock": 15,
                "daily_production_capacity": 160,
                "badge_color": "#2D6A4F",
                "is_featured": 1,
            },
            {
                "sku": "SPR-VEG-185",
                "slug": "spirice-savory-veggie-mix",
                "name": "Spirice Savory Veggie Rice Mix",
                "category": "Single Pack",
                "tagline": "Nasi sayur gurih dengan wortel, jagung manis, dan jamur shiitake",
                "description": (
                    "Varian ramah vegetarian dengan potongan sayuran kering freeze-dried dan "
                    "kaldu jamur shiitake yang ringan di perut namun kaya mikronutrien."
                ),
                "price": 20000,
                "weight_grams": 185,
                "composition": (
                    "Beras instan fortifikasi spirulina (75%), sayuran kering (wortel, jagung, buncis 12%), "
                    "jamur shiitake kering (5%), kaldu nabati alami, lada putih."
                ),
                "nutrition_json": json.dumps(
                    {
                        "serving_size": "185 g (1 porsi saji)",
                        "energy_kcal": 275,
                        "protein_g": 8.9,
                        "carbs_g": 52.0,
                        "fat_g": 3.1,
                        "fiber_g": 5.5,
                        "spirulina_mg": 1100,
                        "iron_mg": 3.4,
                    }
                ),
                "serving_instructions": (
                    "1. Campurkan beras, sayuran kering, dan bumbu ke dalam cup.\n"
                    "2. Tuang 210 ml air mendidih.\n"
                    "3. Tutup dan tunggu 4 menit hingga sayuran mengembang.\n"
                    "4. Aduk dan nikmati."
                ),
                "storage_instructions": (
                    "Simpan di rak kering jauh dari sumber panas dan kelembaban tinggi."
                ),
                "target_buffer_stock": 15,
                "daily_production_capacity": 150,
                "badge_color": "#40916C",
                "is_featured": 0,
            },
            {
                "sku": "SPR-BND-5P",
                "slug": "spirice-campus-weekly-bundle",
                "name": "Spirice Campus Weekly Bundle (Isi 5)",
                "category": "Bundling",
                "tagline": "Paket hemat 5 varian terlaris untuk stok kos 1 minggu",
                "description": (
                    "Bundling ekonomis berisi 2x Original Rice Bowl, 1x Spicy Rendang, "
                    "1x Green Oat Porridge, dan 1x Savory Veggie Mix. Lebih hemat 12% untuk anak kos."
                ),
                "price": 86000,
                "weight_grams": 905,
                "composition": (
                    "Paket kombo 5 kemasan satuan Spirice (Original x2, Spicy Rendang x1, "
                    "Green Oat Porridge x1, Savory Veggie Mix x1)."
                ),
                "nutrition_json": json.dumps(
                    {
                        "serving_size": "5 x 180g (5 porsi saji)",
                        "energy_kcal": 292,
                        "protein_g": 10.2,
                        "carbs_g": 52.0,
                        "fat_g": 4.5,
                        "fiber_g": 5.1,
                        "spirulina_mg": 1140,
                        "iron_mg": 3.6,
                    }
                ),
                "serving_instructions": (
                    "Ikuti petunjuk penyajian pada masing-masing kemasan satuan di dalam kotak bundle."
                ),
                "storage_instructions": (
                    "Simpan kotak kemasan di tempat kering bersuhu ruang. Prioritaskan konsumsi kemasan dengan tanggal kedaluwarsa terdekat."
                ),
                "target_buffer_stock": 12,
                "daily_production_capacity": 80,
                "badge_color": "#B07D3C",
                "is_featured": 1,
            },
            {
                "sku": "SPR-PNT-1KG",
                "slug": "spirice-pantry-pouch-1kg",
                "name": "Spirice Community Pantry Pouch (1 kg)",
                "category": "Pantry Pack",
                "tagline": "Kemasan besar hemat untuk koperasi, event, dan dapur bersama",
                "description": (
                    "Kemasan ekonomis 1 kg (setara ~6 porsi besar) yang ideal untuk kebutuhan "
                    "kegiatan organisasi kampus, asrama, koperasi, maupun stok dapur keluarga."
                ),
                "price": 92000,
                "weight_grams": 1000,
                "composition": (
                    "Beras kukus instan fortifikasi spirulina (84%), bumbu dasar gurih rempah terpisah "
                    "dalam sachet takar (16%)."
                ),
                "nutrition_json": json.dumps(
                    {
                        "serving_size": "165 g per takaran saji (6 porsi)",
                        "energy_kcal": 285,
                        "protein_g": 9.4,
                        "carbs_g": 53.5,
                        "fat_g": 3.5,
                        "fiber_g": 4.3,
                        "spirulina_mg": 1150,
                        "iron_mg": 3.5,
                    }
                ),
                "serving_instructions": (
                    "Takar 150 g beras + 1 sachet bumbu per porsi, seduh dengan 200 ml air mendidih "
                    "atau kukus selama 3-4 menit untuk penyajian massal."
                ),
                "storage_instructions": (
                    "Tutup rapat zipper pouch setelah dibuka dan habiskan dalam 14 hari."
                ),
                "target_buffer_stock": 10,
                "daily_production_capacity": 70,
                "badge_color": "#52796F",
                "is_featured": 0,
            },
        ]

        product_ids: dict[str, int] = {}
        for p in products:
            cur = conn.execute(
                """
                INSERT INTO products (
                    sku, slug, name, category, tagline, description, price, weight_grams,
                    composition, nutrition_json, serving_instructions, storage_instructions,
                    target_buffer_stock, daily_production_capacity, badge_color, is_featured,
                    is_active, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
                """,
                (
                    p["sku"],
                    p["slug"],
                    p["name"],
                    p["category"],
                    p["tagline"],
                    p["description"],
                    p["price"],
                    p["weight_grams"],
                    p["composition"],
                    p["nutrition_json"],
                    p["serving_instructions"],
                    p["storage_instructions"],
                    p["target_buffer_stock"],
                    p["daily_production_capacity"],
                    p["badge_color"],
                    p["is_featured"],
                    _now_iso(-20),
                ),
            )
            product_ids[p["sku"]] = cur.lastrowid

        # 3. FEFO Inventory Batches (mix of near-expiry, healthy, and 1 expired sample)
        batches = [
            # Original Rice Bowl: total sellable physical = 45 (15 expiring soon + 30 healthy)
            ("SPR-ORI-180", "B-ORI-2611A", 30, 15, 0, -45, 6, "Batch prioritas FEFO"),
            ("SPR-ORI-180", "B-ORI-2611B", 30, 30, 0, -10, 55, "Batch reguler"),
            # Spicy Rendang: total sellable physical = 30 (matches PRD example nicely with open demand!)
            ("SPR-RND-200", "B-RND-2611A", 40, 30, 0, -14, 42, "Batch aktif gudang"),
            ("SPR-RND-200", "B-RND-2610X", 5, 5, 0, -90, -2, "Kedaluwarsa - perlu write-off"),
            # Matcha Oat Porridge: 38 sellable (10 near expiry)
            ("SPR-OAT-160", "B-OAT-2611A", 20, 10, 0, -35, 9, "Prioritas distribusi minggu ini"),
            ("SPR-OAT-160", "B-OAT-2611B", 28, 28, 0, -8, 65, "Produksi terbaru"),
            # Savory Veggie: 42 sellable
            ("SPR-VEG-185", "B-VEG-2611A", 42, 42, 0, -12, 50, "Batch reguler"),
            # Campus Bundle: 22 sellable
            ("SPR-BND-5P", "B-BND-2611A", 22, 22, 0, -7, 45, "Paket rakitan terbaru"),
            # Pantry 1kg: 18 sellable
            ("SPR-PNT-1KG", "B-PNT-2611A", 18, 18, 0, -9, 75, "Stok B2B & koperasi"),
        ]

        batch_ids: dict[str, int] = {}
        for sku, code, qty_init, qty_rem, qty_alloc, prod_off, exp_off, notes in batches:
            pid = product_ids[sku]
            cur = conn.execute(
                """
                INSERT INTO inventory_batches (
                    product_id, batch_code, qty_initial, qty_remaining, qty_allocated,
                    produced_date, expiry_date, notes, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    pid,
                    code,
                    qty_init,
                    qty_rem,
                    qty_alloc,
                    _date_str(prod_off),
                    _date_str(exp_off),
                    notes,
                    _now_iso(prod_off),
                ),
            )
            batch_ids[code] = cur.lastrowid
            conn.execute(
                """
                INSERT INTO stock_movements (
                    product_id, batch_id, movement_type, qty, reason, reference_code, created_at
                ) VALUES (?, ?, 'IN', ?, 'Produksi awal masuk gudang', ?, ?)
                """,
                (pid, cur.lastrowid, qty_init, code, _now_iso(prod_off)),
            )

        # 4. Sample Completed B2C Order (shows historical sales + FEFO deduction audit)
        cur_done = conn.execute(
            """
            INSERT INTO b2c_orders (
                order_code, customer_name, customer_phone, customer_email,
                shipping_address, shipping_method, shipping_cost, payment_method,
                payment_status, status, subtotal, total_amount, notes, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                "SPR-20261128-1001",
                "Rania Kusuma",
                "081234567890",
                "rania.k@student.ac.id",
                "Asrama Putri Blok C No. 12, Depok",
                "Reguler",
                8000,
                "QRIS",
                "Lunas",
                "Selesai",
                122000,
                130000,
                "Titip di pos satpam asrama",
                _now_iso(-4),
                _now_iso(-2),
            ),
        )
        done_order_id = cur_done.lastrowid
        done_items = [
            ("SPR-ORI-180", "Spirice Original Instant Rice Bowl", 18000, 3),
            ("SPR-BND-5P", "Spirice Campus Weekly Bundle (Isi 5)", 86000, 1),
        ]
        #Wait 3*18000 + 86000 = 140000; fix subtotal/total to match cleanly!
        conn.execute(
            "UPDATE b2c_orders SET subtotal = 140000, total_amount = 148000 WHERE id = ?",
            (done_order_id,),
        )
        for sku, name, price, qty in done_items:
            conn.execute(
                """
                INSERT INTO b2c_order_items (
                    order_id, product_id, product_name, unit_price, qty, line_total
                ) VALUES (?, ?, ?, ?, ?, ?)
                """,
                (done_order_id, product_ids[sku], name, price, qty, price * qty),
            )
            conn.execute(
                """
                INSERT INTO stock_movements (
                    product_id, batch_id, movement_type, qty, reason, reference_code, created_at
                ) VALUES (?, ?, 'OUT', ?, 'Penjualan B2C selesai (FEFO)', 'SPR-20261128-1001', ?)
                """,
                (
                    product_ids[sku],
                    batch_ids["B-ORI-2611A" if sku == "SPR-ORI-180" else "B-BND-2611A"],
                    qty,
                    _now_iso(-3),
                ),
            )

        # 5. Sample Active B2C Order (Menunggu Konfirmasi, with FEFO allocation!)
        cur_open = conn.execute(
            """
            INSERT INTO b2c_orders (
                order_code, customer_name, customer_phone, customer_email,
                shipping_address, shipping_method, shipping_cost, payment_method,
                payment_status, status, subtotal, total_amount, notes, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                "SPR-20261202-1002",
                "Bagas Pratama",
                "081398765432",
                "bagas@kosmail.id",
                "Jl. Margonda Raya Gg. Kapuk No. 45",
                "Ambil di Hub Kampus",
                0,
                "QRIS",
                "Lunas",
                "Diproses",
                256000,
                256000,
                "Ambil jam 16.00 WIB",
                _now_iso(-1),
                _now_iso(0),
            ),
        )
        open_order_id = cur_open.lastrowid
        # 10 Spicy Rendang + 2 Original
        open_items = [
            ("SPR-RND-200", "Spirice Spicy Rendang Nutrition Rice", 22000, 10, "B-RND-2611A"),
            ("SPR-ORI-180", "Spirice Original Instant Rice Bowl", 18000, 2, "B-ORI-2611A"),
        ]
        for sku, name, price, qty, bcode in open_items:
            conn.execute(
                """
                INSERT INTO b2c_order_items (
                    order_id, product_id, product_name, unit_price, qty, line_total
                ) VALUES (?, ?, ?, ?, ?, ?)
                """,
                (open_order_id, product_ids[sku], name, price, qty, price * qty),
            )
            bid = batch_ids[bcode]
            conn.execute(
                "UPDATE inventory_batches SET qty_allocated = qty_allocated + ? WHERE id = ?",
                (qty, bid),
            )
            conn.execute(
                """
                INSERT INTO batch_allocations (
                    order_type, order_id, batch_id, product_id, qty, allocation_status, created_at
                ) VALUES ('B2C', ?, ?, ?, ?, 'RESERVED', ?)
                """,
                (open_order_id, bid, product_ids[sku], qty, _now_iso(-1)),
            )

        # 6. Sample B2B Requests (1 Approved -> feeds Production Planning! + 1 Pending Review)
        cur_b2b1 = conn.execute(
            """
            INSERT INTO b2b_requests (
                request_code, organization_name, organization_type, pic_name,
                pic_phone, pic_email, delivery_location, needed_date, notes,
                status, quoted_total, admin_notes, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                "B2B-20261201-201",
                "BEM Fakultas Teknologi Pangan",
                "Organisasi Mahasiswa",
                "Nadia Putri",
                "085611223344",
                "danus@bem-ftp.org",
                "Gedung Student Center Lt. 2, Kampus Terpadu",
                _date_str(5),
                "Untuk konsumsi panitia & peserta Seminar Nasional Pangan Berkelanjutan.",
                "Disetujui",
                2580000,
                "Diskon institusi 12% disetujui. Jadwalkan produksi batch tambahan.",
                _now_iso(-2),
                _now_iso(-1),
            ),
        )
        b2b1_id = cur_b2b1.lastrowid
        # 90 Spicy Rendang (together with 10 open B2C = 100 unfulfilled! With 30 stock + 25 buffer -> rec 95!)
        # + 60 Original
        conn.execute(
            """
            INSERT INTO b2b_request_items (
                request_id, product_id, product_name, qty, unit_list_price, quoted_unit_price
            ) VALUES (?, ?, ?, ?, ?, ?)
            """,
            (
                b2b1_id,
                product_ids["SPR-RND-200"],
                "Spirice Spicy Rendang Nutrition Rice",
                90,
                22000,
                19000,
            ),
        )
        conn.execute(
            """
            INSERT INTO b2b_request_items (
                request_id, product_id, product_name, qty, unit_list_price, quoted_unit_price
            ) VALUES (?, ?, ?, ?, ?, ?)
            """,
            (
                b2b1_id,
                product_ids["SPR-ORI-180"],
                "Spirice Original Instant Rice Bowl",
                60,
                18000,
                14500,
            ),
        )

        cur_b2b2 = conn.execute(
            """
            INSERT INTO b2b_requests (
                request_code, organization_name, organization_type, pic_name,
                pic_phone, pic_email, delivery_location, needed_date, notes,
                status, quoted_total, admin_notes, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                "B2B-20261202-202",
                "Koperasi Sejahtera Mahasiswa",
                "Koperasi",
                "Damar Wijaya",
                "087755443322",
                "pengadaan@kopma-sejahtera.id",
                "Kios Kopma Blok Timur",
                _date_str(10),
                "Permintaan stok ulang bulanan gerai koperasi kampus.",
                "Diajukan",
                None,
                "",
                _now_iso(0),
                _now_iso(0),
            ),
        )
        b2b2_id = cur_b2b2.lastrowid
        conn.execute(
            """
            INSERT INTO b2b_request_items (
                request_id, product_id, product_name, qty, unit_list_price, quoted_unit_price
            ) VALUES (?, ?, ?, ?, ?, NULL)
            """,
            (
                b2b2_id,
                product_ids["SPR-OAT-160"],
                "Spirice Green Oat & Spirulina Porridge",
                45,
                19500,
            ),
        )
        conn.execute(
            """
            INSERT INTO b2b_request_items (
                request_id, product_id, product_name, qty, unit_list_price, quoted_unit_price
            ) VALUES (?, ?, ?, ?, ?, NULL)
            """,
            (
                b2b2_id,
                product_ids["SPR-PNT-1KG"],
                "Spirice Community Pantry Pouch (1 kg)",
                15,
                92000,
            ),
        )

        # 7. Sample Contact Message
        conn.execute(
            """
            INSERT INTO contact_messages (name, email, subject, message, status, created_at)
            VALUES (?, ?, ?, ?, 'Baru', ?)
            """,
            (
                "Sinta Maharani",
                "sinta@komunitas-lari.id",
                "Kerja sama booth event lari kampus",
                "Halo tim Spirice, kami ingin menanyakan paket sampling 150 porsi untuk acara fun run bulan depan.",
                _now_iso(-1),
            ),
        )

    return True


if __name__ == "__main__":
    ran = seed_database()
    print("Database seeded." if ran else "Database already populated.")
