/* Spirice Hub Static Demo Backend (localStorage-backed /api/* router for GitHub Pages) */
(function () {
  const STORAGE_KEY = "spirice_hub_demo_db_v1";
  const SHIPPING_FEES = { "Ambil di Hub Kampus": 0, Reguler: 8000, Instant: 18000 };

  function dateOffset(days) {
    const d = new Date(Date.now() + days * 86400000);
    return d.toISOString().split("T")[0];
  }

  function nowIso(days = 0) {
    return new Date(Date.now() + days * 86400000).toISOString().slice(0, 19) + "Z";
  }

  function daysUntil(dateStr) {
    const today = new Date(dateOffset(0) + "T00:00:00Z");
    const target = new Date(dateStr + "T00:00:00Z");
    return Math.round((target - today) / 86400000);
  }

  function createSeedDb() {
    const products = [
      {
        id: 1, sku: "SPR-ORI-180", slug: "spirice-original-rice-bowl",
        name: "Spirice Original Instant Rice Bowl", category: "Single Pack",
        tagline: "Nasi instan fortifikasi spirulina siap seduh 3 menit",
        description: "Nasi instan bernutrisi tinggi yang diperkaya mikroalga spirulina organik dan beras pilihan lokal. Dirancang khusus untuk mahasiswa, penghuni kos, dan pekerja muda.",
        price: 18000, weight_grams: 180,
        composition: "Beras putih & beras merah kukus kering (78%), ekstrak Spirulina platensis (4%), kaldu jamur alami, bawang putih panggang, daun bawang kering, minyak wijen.",
        nutrition: { serving_size: "180 g (1 porsi saji)", energy_kcal: 290, protein_g: 9.5, carbs_g: 54, fat_g: 3.8, fiber_g: 4.2, spirulina_mg: 1200, iron_mg: 3.6 },
        serving_instructions: "1. Tuang bumbu ke dalam cup.\n2. Tambahkan 200 ml air mendidih.\n3. Tutup rapat 3-4 menit.\n4. Aduk merata dan sajikan.",
        storage_instructions: "Simpan di tempat sejuk dan kering (20-28°C), jauhkan dari sinar matahari langsung.",
        target_buffer_stock: 20, daily_production_capacity: 180, badge_color: "#1B4332", is_featured: true, is_active: true,
      },
      {
        id: 2, sku: "SPR-RND-200", slug: "spirice-spicy-rendang-bowl",
        name: "Spirice Spicy Rendang Nutrition Rice", category: "Single Pack",
        tagline: "Cita rasa rendang autentik dengan protein nabati & spirulina",
        description: "Perpaduan nasi fortifikasi spirulina dengan bumbu rendang rempah Nusantara dan potongan protein kedelai bertekstur.",
        price: 22000, weight_grams: 200,
        composition: "Beras kukus instan fortifikasi spirulina (72%), bumbu rendang rempah alami, textured soy protein (10%), garam laut.",
        nutrition: { serving_size: "200 g (1 porsi saji)", energy_kcal: 340, protein_g: 12.8, carbs_g: 56, fat_g: 7.2, fiber_g: 5.1, spirulina_mg: 1200, iron_mg: 4.1 },
        serving_instructions: "1. Masukkan beras & bumbu ke mangkuk.\n2. Tuang 220 ml air mendidih.\n3. Tutup 4 menit.\n4. Aduk dan sajikan hangat.",
        storage_instructions: "Simpan di wadah tertutup di area kering dengan kelembaban rendah.",
        target_buffer_stock: 25, daily_production_capacity: 140, badge_color: "#9B2226", is_featured: true, is_active: true,
      },
      {
        id: 3, sku: "SPR-OAT-160", slug: "spirice-matcha-oat-porridge",
        name: "Spirice Green Oat & Spirulina Porridge", category: "Single Pack",
        tagline: "Bubur sarapan tinggi serat dengan oat utuh, matcha & spirulina",
        description: "Pilihan sarapan praktis rendah gula untuk pagi yang padat dengan rolled oat utuh, tepung beras cokelat, matcha, dan spirulina.",
        price: 19500, weight_grams: 160,
        composition: "Rolled oat utuh (52%), tepung beras cokelat instan (26%), bubuk matcha (3%), Spirulina platensis (3.5%), gula kelapa organik, biji chia.",
        nutrition: { serving_size: "160 g (1 porsi saji)", energy_kcal: 260, protein_g: 10.2, carbs_g: 44, fat_g: 4.5, fiber_g: 6.8, spirulina_mg: 1000, iron_mg: 3.2 },
        serving_instructions: "1. Tuang isi kemasan ke gelas/mangkuk.\n2. Seduh 180 ml air panas.\n3. Aduk hingga mengental 2 menit.",
        storage_instructions: "Simpan di suhu ruang sejuk dan kering.",
        target_buffer_stock: 15, daily_production_capacity: 160, badge_color: "#2D6A4F", is_featured: true, is_active: true,
      },
      {
        id: 4, sku: "SPR-VEG-185", slug: "spirice-savory-veggie-mix",
        name: "Spirice Savory Veggie Rice Mix", category: "Single Pack",
        tagline: "Nasi sayur gurih dengan wortel, jagung manis, dan jamur shiitake",
        description: "Varian ramah vegetarian dengan sayuran kering freeze-dried dan kaldu jamur shiitake.",
        price: 20000, weight_grams: 185,
        composition: "Beras instan fortifikasi spirulina (75%), sayuran kering (12%), jamur shiitake kering (5%), kaldu nabati alami.",
        nutrition: { serving_size: "185 g (1 porsi saji)", energy_kcal: 275, protein_g: 8.9, carbs_g: 52, fat_g: 3.1, fiber_g: 5.5, spirulina_mg: 1100, iron_mg: 3.4 },
        serving_instructions: "1. Campur beras, sayuran, dan bumbu.\n2. Tuang 210 ml air mendidih.\n3. Tutup 4 menit, aduk & nikmati.",
        storage_instructions: "Simpan di rak kering jauh dari sumber panas.",
        target_buffer_stock: 15, daily_production_capacity: 150, badge_color: "#40916C", is_featured: false, is_active: true,
      },
      {
        id: 5, sku: "SPR-BND-5P", slug: "spirice-campus-weekly-bundle",
        name: "Spirice Campus Weekly Bundle (Isi 5)", category: "Bundling",
        tagline: "Paket hemat 5 varian terlaris untuk stok kos 1 minggu",
        description: "Bundling ekonomis berisi 2x Original, 1x Spicy Rendang, 1x Green Oat Porridge, dan 1x Savory Veggie Mix.",
        price: 86000, weight_grams: 905,
        composition: "Paket kombo 5 kemasan satuan Spirice.",
        nutrition: { serving_size: "5 x 180g (5 porsi saji)", energy_kcal: 292, protein_g: 10.2, carbs_g: 52, fat_g: 4.5, fiber_g: 5.1, spirulina_mg: 1140, iron_mg: 3.6 },
        serving_instructions: "Ikuti petunjuk penyajian pada masing-masing kemasan satuan.",
        storage_instructions: "Simpan di tempat kering bersuhu ruang. Prioritaskan kemasan dengan kedaluwarsa terdekat.",
        target_buffer_stock: 12, daily_production_capacity: 80, badge_color: "#B07D3C", is_featured: true, is_active: true,
      },
      {
        id: 6, sku: "SPR-PNT-1KG", slug: "spirice-pantry-pouch-1kg",
        name: "Spirice Community Pantry Pouch (1 kg)", category: "Pantry Pack",
        tagline: "Kemasan besar hemat untuk koperasi, event, dan dapur bersama",
        description: "Kemasan ekonomis 1 kg (setara ~6 porsi besar) untuk kebutuhan organisasi kampus, asrama, dan koperasi.",
        price: 92000, weight_grams: 1000,
        composition: "Beras kukus instan fortifikasi spirulina (84%), bumbu dasar terpisah dalam sachet takar (16%).",
        nutrition: { serving_size: "165 g per takaran saji (6 porsi)", energy_kcal: 285, protein_g: 9.4, carbs_g: 53.5, fat_g: 3.5, fiber_g: 4.3, spirulina_mg: 1150, iron_mg: 3.5 },
        serving_instructions: "Takar 150 g beras + 1 sachet bumbu per porsi, seduh 200 ml air mendidih 3-4 menit.",
        storage_instructions: "Tutup rapat zipper pouch setelah dibuka.",
        target_buffer_stock: 10, daily_production_capacity: 70, badge_color: "#52796F", is_featured: false, is_active: true,
      },
    ];

    const batches = [
      { id: 1, product_id: 1, batch_code: "B-ORI-2611A", qty_initial: 30, qty_remaining: 15, qty_allocated: 2, produced_date: dateOffset(-45), expiry_date: dateOffset(6), notes: "Batch prioritas FEFO" },
      { id: 2, product_id: 1, batch_code: "B-ORI-2611B", qty_initial: 30, qty_remaining: 30, qty_allocated: 0, produced_date: dateOffset(-10), expiry_date: dateOffset(55), notes: "Batch reguler" },
      { id: 3, product_id: 2, batch_code: "B-RND-2611A", qty_initial: 40, qty_remaining: 30, qty_allocated: 10, produced_date: dateOffset(-14), expiry_date: dateOffset(42), notes: "Batch aktif gudang" },
      { id: 4, product_id: 2, batch_code: "B-RND-2610X", qty_initial: 5, qty_remaining: 5, qty_allocated: 0, produced_date: dateOffset(-90), expiry_date: dateOffset(-2), notes: "Kedaluwarsa - perlu write-off" },
      { id: 5, product_id: 3, batch_code: "B-OAT-2611A", qty_initial: 20, qty_remaining: 10, qty_allocated: 0, produced_date: dateOffset(-35), expiry_date: dateOffset(9), notes: "Prioritas distribusi minggu ini" },
      { id: 6, product_id: 3, batch_code: "B-OAT-2611B", qty_initial: 28, qty_remaining: 28, qty_allocated: 0, produced_date: dateOffset(-8), expiry_date: dateOffset(65), notes: "Produksi terbaru" },
      { id: 7, product_id: 4, batch_code: "B-VEG-2611A", qty_initial: 42, qty_remaining: 42, qty_allocated: 0, produced_date: dateOffset(-12), expiry_date: dateOffset(50), notes: "Batch reguler" },
      { id: 8, product_id: 5, batch_code: "B-BND-2611A", qty_initial: 22, qty_remaining: 22, qty_allocated: 0, produced_date: dateOffset(-7), expiry_date: dateOffset(45), notes: "Paket rakitan terbaru" },
      { id: 9, product_id: 6, batch_code: "B-PNT-2611A", qty_initial: 18, qty_remaining: 18, qty_allocated: 0, produced_date: dateOffset(-9), expiry_date: dateOffset(75), notes: "Stok B2B & koperasi" },
    ];

    const orders = [
      {
        id: 1, order_code: "SPR-20261128-1001", customer_name: "Rania Kusuma", customer_phone: "081234567890",
        customer_email: "rania.k@student.ac.id", shipping_address: "Asrama Putri Blok C No. 12, Depok",
        shipping_method: "Reguler", shipping_cost: 8000, payment_method: "QRIS", payment_status: "Lunas",
        status: "Selesai", subtotal: 140000, total_amount: 148000, notes: "Titip di pos satpam asrama",
        created_at: nowIso(-4), updated_at: nowIso(-2),
        items: [
          { product_id: 1, product_name: "Spirice Original Instant Rice Bowl", unit_price: 18000, qty: 3, line_total: 54000 },
          { product_id: 5, product_name: "Spirice Campus Weekly Bundle (Isi 5)", unit_price: 86000, qty: 1, line_total: 86000 },
        ],
        batch_allocations: [
          { batch_id: 1, batch_code: "B-ORI-2611A", product_id: 1, product_name: "Spirice Original Instant Rice Bowl", qty: 3, expiry_date: dateOffset(6), allocation_status: "DEDUCTED" },
          { batch_id: 8, batch_code: "B-BND-2611A", product_id: 5, product_name: "Spirice Campus Weekly Bundle (Isi 5)", qty: 1, expiry_date: dateOffset(45), allocation_status: "DEDUCTED" },
        ],
      },
      {
        id: 2, order_code: "SPR-20261202-1002", customer_name: "Bagas Pratama", customer_phone: "081398765432",
        customer_email: "bagas@kosmail.id", shipping_address: "Jl. Margonda Raya Gg. Kapuk No. 45",
        shipping_method: "Ambil di Hub Kampus", shipping_cost: 0, payment_method: "QRIS", payment_status: "Lunas",
        status: "Diproses", subtotal: 256000, total_amount: 256000, notes: "Ambil jam 16.00 WIB",
        created_at: nowIso(-1), updated_at: nowIso(0),
        items: [
          { product_id: 2, product_name: "Spirice Spicy Rendang Nutrition Rice", unit_price: 22000, qty: 10, line_total: 220000 },
          { product_id: 1, product_name: "Spirice Original Instant Rice Bowl", unit_price: 18000, qty: 2, line_total: 36000 },
        ],
        batch_allocations: [
          { batch_id: 3, batch_code: "B-RND-2611A", product_id: 2, product_name: "Spirice Spicy Rendang Nutrition Rice", qty: 10, expiry_date: dateOffset(42), allocation_status: "RESERVED" },
          { batch_id: 1, batch_code: "B-ORI-2611A", product_id: 1, product_name: "Spirice Original Instant Rice Bowl", qty: 2, expiry_date: dateOffset(6), allocation_status: "RESERVED" },
        ],
      },
    ];

    const b2b = [
      {
        id: 1, request_code: "B2B-20261201-201", organization_name: "BEM Fakultas Teknologi Pangan",
        organization_type: "Organisasi Mahasiswa", pic_name: "Nadia Putri", pic_phone: "085611223344",
        pic_email: "danus@bem-ftp.org", delivery_location: "Gedung Student Center Lt. 2", needed_date: dateOffset(5),
        notes: "Untuk konsumsi panitia Seminar Nasional Pangan Berkelanjutan.", status: "Disetujui",
        quoted_total: 2580000, admin_notes: "Diskon institusi 12% disetujui. Jadwalkan produksi batch tambahan.",
        created_at: nowIso(-2), updated_at: nowIso(-1),
        items: [
          { id: 1, product_id: 2, product_name: "Spirice Spicy Rendang Nutrition Rice", qty: 90, unit_list_price: 22000, quoted_unit_price: 19000 },
          { id: 2, product_id: 1, product_name: "Spirice Original Instant Rice Bowl", qty: 60, unit_list_price: 18000, quoted_unit_price: 14500 },
        ],
      },
      {
        id: 2, request_code: "B2B-20261202-202", organization_name: "Koperasi Sejahtera Mahasiswa",
        organization_type: "Koperasi", pic_name: "Damar Wijaya", pic_phone: "087755443322",
        pic_email: "pengadaan@kopma-sejahtera.id", delivery_location: "Kios Kopma Blok Timur", needed_date: dateOffset(10),
        notes: "Permintaan stok ulang bulanan gerai koperasi kampus.", status: "Diajukan",
        quoted_total: null, admin_notes: "", created_at: nowIso(0), updated_at: nowIso(0),
        items: [
          { id: 3, product_id: 3, product_name: "Spirice Green Oat & Spirulina Porridge", qty: 45, unit_list_price: 19500, quoted_unit_price: null },
          { id: 4, product_id: 6, product_name: "Spirice Community Pantry Pouch (1 kg)", qty: 15, unit_list_price: 92000, quoted_unit_price: null },
        ],
      },
    ];

    const movements = [
      { id: 1, product_id: 1, product_name: "Spirice Original Instant Rice Bowl", sku: "SPR-ORI-180", batch_id: 1, batch_code: "B-ORI-2611A", movement_type: "OUT", qty: 3, reason: "Penjualan B2C selesai (FEFO)", reference_code: "SPR-20261128-1001", created_at: nowIso(-3) },
      { id: 2, product_id: 5, product_name: "Spirice Campus Weekly Bundle (Isi 5)", sku: "SPR-BND-5P", batch_id: 8, batch_code: "B-BND-2611A", movement_type: "OUT", qty: 1, reason: "Penjualan B2C selesai (FEFO)", reference_code: "SPR-20261128-1001", created_at: nowIso(-3) },
    ];

    const messages = [
      { id: 1, name: "Sinta Maharani", email: "sinta@komunitas-lari.id", subject: "Kerja sama booth event lari kampus", message: "Halo tim Spirice, kami ingin menanyakan paket sampling 150 porsi untuk acara fun run bulan depan.", status: "Baru", created_at: nowIso(-1) },
    ];

    return { products, batches, orders, b2b, movements, messages, nextId: { product: 7, batch: 10, order: 3, b2b: 3, movement: 3, message: 2 } };
  }

  function loadDb() {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedDb();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    return JSON.parse(raw);
  }

  function saveDb(db) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  }

  function enrichProduct(db, p) {
    const today = dateOffset(0);
    const pBatches = db.batches.filter((b) => b.product_id === p.id);
    let physical = 0, available = 0, allocated = 0, expired = 0, earliest = null;
    for (const b of pBatches) {
      if (b.expiry_date > today) {
        physical += b.qty_remaining;
        allocated += b.qty_allocated;
        const free = Math.max(0, b.qty_remaining - b.qty_allocated);
        available += free;
        if (free > 0 && (!earliest || b.expiry_date < earliest)) earliest = b.expiry_date;
      } else {
        expired += b.qty_remaining;
      }
    }
    return { ...p, physical_sellable: physical, available_to_sell: available, allocated_stock: allocated, expired_stock: expired, earliest_expiry: earliest };
  }

  function batchFefoStatus(b) {
    const d = daysUntil(b.expiry_date);
    if (b.qty_remaining <= 0) return ["Habis", d];
    if (d <= 0) return ["Kedaluwarsa", d];
    if (d <= 14) return ["Prioritas FEFO", d];
    return ["Aman", d];
  }

  function computeProductionPlan(db) {
    const today = dateOffset(0);
    const crit = dateOffset(3);
    const soon = dateOffset(14);
    let totalRec = 0, totalUnf = 0, totalExp14 = 0;

    const items = db.products.filter((p) => p.is_active).map((p) => {
      const soldB2c = db.orders.filter((o) => o.status === "Dikirim" || o.status === "Selesai").reduce((s, o) => s + o.items.filter((i) => i.product_id === p.id).reduce((a, b) => a + b.qty, 0), 0);
      const soldB2b = db.b2b.filter((r) => r.status === "Dipenuhi").reduce((s, r) => s + r.items.filter((i) => i.product_id === p.id).reduce((a, b) => a + b.qty, 0), 0);
      const unfB2c = db.orders.filter((o) => o.status === "Menunggu Konfirmasi" || o.status === "Diproses").reduce((s, o) => s + o.items.filter((i) => i.product_id === p.id).reduce((a, b) => a + b.qty, 0), 0);
      const unfB2b = db.b2b.filter((r) => r.status === "Disetujui").reduce((s, r) => s + r.items.filter((i) => i.product_id === p.id).reduce((a, b) => a + b.qty, 0), 0);
      const pipeB2b = db.b2b.filter((r) => ["Diajukan", "Ditinjau", "Penawaran Dikirim"].includes(r.status)).reduce((s, r) => s + r.items.filter((i) => i.product_id === p.id).reduce((a, b) => a + b.qty, 0), 0);

      let phys = 0, alloc = 0, unallocCrit = 0, exp14 = 0;
      for (const b of db.batches.filter((x) => x.product_id === p.id)) {
        if (b.expiry_date > today) {
          phys += b.qty_remaining;
          alloc += b.qty_allocated;
          if (b.expiry_date <= crit) unallocCrit += Math.max(0, b.qty_remaining - b.qty_allocated);
          if (b.expiry_date <= soon) exp14 += b.qty_remaining;
        }
      }
      const eff = Math.max(0, phys - unallocCrit);
      const unfTotal = unfB2c + unfB2b;
      const rec = Math.max(0, unfTotal + p.target_buffer_stock - eff);
      const estDays = rec > 0 ? Number((rec / p.daily_production_capacity).toFixed(2)) : 0;
      const priority = rec > p.daily_production_capacity ? "Urgent" : rec > 0 ? "Perlu Produksi" : "Aman";

      totalRec += rec; totalUnf += unfTotal; totalExp14 += exp14;
      return {
        product_id: p.id, sku: p.sku, product_name: p.name, category: p.category,
        sold_qty: soldB2c + soldB2b, unfulfilled_b2c_qty: unfB2c, unfulfilled_b2b_qty: unfB2b,
        unfulfilled_total: unfTotal, pending_b2b_pipeline_qty: pipeB2b,
        physical_sellable_stock: phys, allocated_stock: alloc, free_sellable_stock: Math.max(0, phys - alloc),
        unallocated_expiring_critical: unallocCrit, expiring_14d_stock: exp14, effective_usable_stock: eff,
        target_buffer_stock: p.target_buffer_stock, daily_production_capacity: p.daily_production_capacity,
        recommended_production: rec, estimated_production_days: estDays, priority,
        total_demand_score: soldB2c + soldB2b + unfTotal,
        formula_breakdown: `max(0, ${unfTotal} pesanan + ${p.target_buffer_stock} buffer - ${eff} stok efektif) = ${rec}`,
      };
    });

    items.sort((a, b) => (b.recommended_production - a.recommended_production) || (b.total_demand_score - a.total_demand_score));
    return {
      generated_at: nowIso(),
      summary: {
        total_recommended_units: totalRec, total_unfulfilled_units: totalUnf,
        total_expiring_14d_units: totalExp14, skus_needing_production: items.filter((i) => i.recommended_production > 0).length,
      },
      items,
    };
  }

  function jsonResp(data, status = 200) {
    return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
  }

  const origFetch = window.fetch.bind(window);
  window.fetch = async function (input, init = {}) {
    const urlStr = typeof input === "string" ? input : input.url;
    if (!urlStr.startsWith("/api/")) return origFetch(input, init);

    const method = (init.method || "GET").toUpperCase();
    const body = init.body ? JSON.parse(init.body) : null;
    const db = loadDb();
    const path = urlStr.split("?")[0];

    try {
      if (path === "/api/products" && method === "GET") {
        return jsonResp({ items: db.products.filter((p) => p.is_active).map((p) => enrichProduct(db, p)) });
      }
      if (path === "/api/orders" && method === "POST") {
        const today = dateOffset(0);
        let subtotal = 0;
        const items = [];
        const allocs = [];
        for (const it of body.items) {
          const prod = db.products.find((p) => p.id === it.product_id && p.is_active);
          if (!prod) return jsonResp({ detail: "Produk tidak ditemukan." }, 404);
          const availBatches = db.batches.filter((b) => b.product_id === prod.id && b.expiry_date > today && b.qty_remaining - b.qty_allocated > 0).sort((a, b) => a.expiry_date.localeCompare(b.expiry_date));
          const freeSum = availBatches.reduce((s, b) => s + (b.qty_remaining - b.qty_allocated), 0);
          if (freeSum < it.qty) return jsonResp({ detail: `${prod.name}: Stok tersedia tidak mencukupi (${freeSum} pcs).` }, 409);

          let rem = it.qty;
          for (const b of availBatches) {
            if (rem <= 0) break;
            const take = Math.min(rem, b.qty_remaining - b.qty_allocated);
            b.qty_allocated += take;
            rem -= take;
            allocs.push({ batch_id: b.id, batch_code: b.batch_code, product_id: prod.id, product_name: prod.name, qty: take, expiry_date: b.expiry_date, allocation_status: "RESERVED" });
          }
          subtotal += prod.price * it.qty;
          items.push({ product_id: prod.id, product_name: prod.name, unit_price: prod.price, qty: it.qty, line_total: prod.price * it.qty });
        }
        const shipCost = SHIPPING_FEES[body.shipping_method] ?? 0;
        const orderCode = `SPR-${dateOffset(0).replace(/-/g, "")}-${Math.floor(1000 + Math.random() * 8999)}`;
        const order = {
          id: db.nextId.order++, order_code: orderCode, ...body, shipping_cost: shipCost,
          payment_status: "Menunggu Pembayaran", status: "Menunggu Konfirmasi",
          subtotal, total_amount: subtotal + shipCost, created_at: nowIso(), updated_at: nowIso(),
          items, batch_allocations: allocs,
        };
        db.orders.unshift(order);
        saveDb(db);
        return jsonResp(order, 201);
      }
      if (path.startsWith("/api/orders/track/") && method === "GET") {
        const code = decodeURIComponent(path.replace("/api/orders/track/", "")).toUpperCase();
        const order = db.orders.find((o) => o.order_code.toUpperCase() === code);
        return order ? jsonResp(order) : jsonResp({ detail: "Kode pesanan tidak ditemukan." }, 404);
      }
      if (path === "/api/b2b" && method === "POST") {
        const reqCode = `B2B-${dateOffset(0).replace(/-/g, "")}-${Math.floor(100 + Math.random() * 899)}`;
        const items = body.items.map((it, idx) => {
          const prod = db.products.find((p) => p.id === it.product_id);
          return { id: idx + 1, product_id: prod.id, product_name: prod.name, qty: it.qty, unit_list_price: prod.price, quoted_unit_price: null };
        });
        const req = {
          id: db.nextId.b2b++, request_code: reqCode, ...body, status: "Diajukan",
          quoted_total: null, admin_notes: "", created_at: nowIso(), updated_at: nowIso(), items,
        };
        db.b2b.unshift(req);
        saveDb(db);
        return jsonResp(req, 201);
      }
      if (path.startsWith("/api/b2b/track/") && method === "GET") {
        const code = decodeURIComponent(path.replace("/api/b2b/track/", "")).toUpperCase();
        const r = db.b2b.find((x) => x.request_code.toUpperCase() === code);
        if (!r) return jsonResp({ detail: "Kode pengajuan B2B tidak ditemukan." }, 404);
        const est = r.items.reduce((s, i) => s + i.qty * i.unit_list_price, 0);
        return jsonResp({ ...r, estimated_list_total: est });
      }
      if (path === "/api/contact" && method === "POST") {
        const msg = { id: db.nextId.message++, ...body, status: "Baru", created_at: nowIso() };
        db.messages.unshift(msg);
        saveDb(db);
        return jsonResp(msg, 201);
      }
      if (path === "/api/admin/login" && method === "POST") {
        if (body.email === "admin@spirice.id" && body.password === "spirice2026") {
          return jsonResp({ token: "demo-static-admin-token", user: { id: 1, email: "admin@spirice.id", name: "Navin Pratama", role: "Operations & Supply Lead" } });
        }
        return jsonResp({ detail: "Email atau kata sandi admin salah." }, 401);
      }
      if (path === "/api/admin/logout") return jsonResp({ message: "Logout berhasil." });
      if (path === "/api/admin/me") return jsonResp({ user: { id: 1, email: "admin@spirice.id", name: "Navin Pratama", role: "Operations & Supply Lead" } });
      if (path === "/api/admin/production-plan") return jsonResp(computeProductionPlan(db));
      if (path === "/api/admin/overview") {
        const today = dateOffset(0);
        const soon = dateOffset(14);
        const plan = computeProductionPlan(db);
        const b2cRev = db.orders.filter((o) => o.status !== "Dibatalkan").reduce((s, o) => s + o.total_amount, 0);
        const b2cDoneRev = db.orders.filter((o) => o.status === "Dikirim" || o.status === "Selesai").reduce((s, o) => s + o.total_amount, 0);
        const b2bRev = db.b2b.filter((r) => r.status === "Disetujui" || r.status === "Dipenuhi").reduce((s, r) => s + (r.quoted_total || 0), 0);
        return jsonResp({
          kpis: {
            total_b2c_revenue: b2cRev, completed_b2c_revenue: b2cDoneRev, approved_b2b_revenue: b2bRev, combined_revenue: b2cRev + b2bRev,
            active_b2c_orders: db.orders.filter((o) => ["Menunggu Konfirmasi", "Diproses", "Dikirim"].includes(o.status)).length,
            pending_b2b_requests: db.b2b.filter((r) => ["Diajukan", "Ditinjau", "Penawaran Dikirim"].includes(r.status)).length,
            total_sellable_stock: db.batches.filter((b) => b.expiry_date > today).reduce((s, b) => s + b.qty_remaining, 0),
            expiring_soon_batches: db.batches.filter((b) => b.expiry_date > today && b.expiry_date <= soon && b.qty_remaining > 0).length,
            expired_unwritten_units: db.batches.filter((b) => b.expiry_date <= today && b.qty_remaining > 0).reduce((s, b) => s + b.qty_remaining, 0),
            write_off_units: db.movements.filter((m) => m.movement_type === "WRITE_OFF").reduce((s, m) => s + m.qty, 0),
            recommended_production_units: plan.summary.total_recommended_units,
            unread_messages: db.messages.length,
          },
          product_demand_report: db.products.filter((p) => p.is_active).map((p) => ({
            id: p.id, sku: p.sku, name: p.name, price: p.price,
            b2c_units: db.orders.filter((o) => o.status !== "Dibatalkan").reduce((s, o) => s + o.items.filter((i) => i.product_id === p.id).reduce((a, b) => a + b.qty, 0), 0),
            b2b_units: db.b2b.filter((r) => r.status === "Disetujui" || r.status === "Dipenuhi").reduce((s, r) => s + r.items.filter((i) => i.product_id === p.id).reduce((a, b) => a + b.qty, 0), 0),
          })),
          production_summary: plan.summary,
        });
      }
      if (path === "/api/admin/inventory/batches") {
        const batches = [...db.batches].sort((a, b) => a.expiry_date.localeCompare(b.expiry_date)).map((b) => {
          const p = db.products.find((x) => x.id === b.product_id);
          const [statusLabel, d] = batchFefoStatus(b);
          return { ...b, sku: p?.sku || "", product_name: p?.name || "", available_to_sell: Math.max(0, b.qty_remaining - b.qty_allocated), fefo_status: statusLabel, days_to_expiry: d };
        });
        return jsonResp({ batches, movements: db.movements });
      }
      if (path === "/api/admin/inventory/in" && method === "POST") {
        const p = db.products.find((x) => x.id === body.product_id);
        const b = { id: db.nextId.batch++, product_id: body.product_id, batch_code: body.batch_code.toUpperCase(), qty_initial: body.qty, qty_remaining: body.qty, qty_allocated: 0, produced_date: body.produced_date, expiry_date: body.expiry_date, notes: body.notes || "" };
        db.batches.push(b);
        db.movements.unshift({ id: db.nextId.movement++, product_id: body.product_id, product_name: p.name, sku: p.sku, batch_id: b.id, batch_code: b.batch_code, movement_type: "IN", qty: body.qty, reason: body.notes || "Stok masuk", reference_code: b.batch_code, created_at: nowIso() });
        saveDb(db);
        return jsonResp(b, 201);
      }
      if (path === "/api/admin/inventory/out" && method === "POST") {
        const b = db.batches.find((x) => x.id === body.batch_id);
        const p = db.products.find((x) => x.id === b.product_id);
        b.qty_remaining = Math.max(0, b.qty_remaining - body.qty);
        db.movements.unshift({ id: db.nextId.movement++, product_id: b.product_id, product_name: p.name, sku: p.sku, batch_id: b.id, batch_code: b.batch_code, movement_type: body.movement_type, qty: body.qty, reason: body.reason, reference_code: b.batch_code, created_at: nowIso() });
        saveDb(db);
        return jsonResp(b);
      }
      if (path === "/api/admin/orders" && method === "GET") return jsonResp({ items: db.orders });
      if (path.startsWith("/api/admin/orders/") && method === "PATCH") {
        const oid = Number(path.split("/").pop());
        const o = db.orders.find((x) => x.id === oid);
        o.status = body.status;
        if (body.status === "Dikirim" || body.status === "Selesai") {
          for (const a of o.batch_allocations) {
            if (a.allocation_status === "RESERVED") {
              const b = db.batches.find((x) => x.id === a.batch_id);
              if (b) { b.qty_remaining = Math.max(0, b.qty_remaining - a.qty); b.qty_allocated = Math.max(0, b.qty_allocated - a.qty); }
              a.allocation_status = "DEDUCTED";
            }
          }
          if (body.status === "Selesai") o.payment_status = "Lunas";
        } else if (body.status === "Dibatalkan") {
          for (const a of o.batch_allocations) {
            const b = db.batches.find((x) => x.id === a.batch_id);
            if (b && a.allocation_status === "RESERVED") b.qty_allocated = Math.max(0, b.qty_allocated - a.qty);
            a.allocation_status = "RELEASED";
          }
        }
        saveDb(db);
        return jsonResp(o);
      }
      if (path === "/api/admin/b2b" && method === "GET") {
        return jsonResp({ items: db.b2b.map((r) => ({ ...r, estimated_list_total: r.items.reduce((s, i) => s + i.qty * i.unit_list_price, 0) })) });
      }
      if (path.startsWith("/api/admin/b2b/") && method === "PATCH") {
        const rid = Number(path.split("/").pop());
        const r = db.b2b.find((x) => x.id === rid);
        r.status = body.status;
        if (body.quoted_total != null) r.quoted_total = body.quoted_total;
        r.admin_notes = body.admin_notes || "";
        saveDb(db);
        return jsonResp(r);
      }
      if (path === "/api/admin/products" && method === "GET") return jsonResp({ items: db.products.map((p) => enrichProduct(db, p)) });
      if (path === "/api/admin/products" && method === "POST") {
        const np = { id: db.nextId.product++, ...body, slug: body.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"), badge_color: "#1B4332", is_featured: false, is_active: true };
        db.products.push(np);
        saveDb(db);
        return jsonResp(enrichProduct(db, np), 201);
      }
      if (path.startsWith("/api/admin/products/") && method === "PATCH") {
        const pid = Number(path.split("/").pop());
        const p = db.products.find((x) => x.id === pid);
        Object.assign(p, body);
        saveDb(db);
        return jsonResp(enrichProduct(db, p));
      }
      if (path.startsWith("/api/admin/products/") && method === "DELETE") {
        const pid = Number(path.split("/").pop());
        const p = db.products.find((x) => x.id === pid);
        p.is_active = false;
        saveDb(db);
        return jsonResp({ message: "Produk diarsipkan." });
      }
      if (path === "/api/admin/messages") return jsonResp({ items: db.messages });
      if (path === "/api/admin/reports/csv") {
        const plan = computeProductionPlan(db);
        const rows = [["SKU", "Produk", "Terjual", "Pesanan Belum Dipenuhi", "Stok Layak Jual", "Buffer", "Rekomendasi Produksi", "Prioritas"]];
        for (const i of plan.items) rows.push([i.sku, `"${i.product_name}"`, i.sold_qty, i.unfulfilled_total, i.physical_sellable_stock, i.target_buffer_stock, i.recommended_production, i.priority]);
        return new Response(rows.map((r) => r.join(",")).join("\n"), { status: 200, headers: { "Content-Type": "text/csv; charset=utf-8" } });
      }
      return jsonResp({ detail: "Endpoint tidak ditemukan." }, 404);
    } catch (err) {
      return jsonResp({ detail: err.message || "Kesalahan internal." }, 500);
    }
  };
})();
