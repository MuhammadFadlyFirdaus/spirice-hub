/* Spirice Hub Customer Storefront & B2B JS */

const SHIPPING_FEES = {
  "Ambil di Hub Kampus": 0,
  Reguler: 8000,
  Instant: 18000,
};

const state = {
  products: [],
  category: "Semua",
  search: "",
  cart: JSON.parse(localStorage.getItem("spirice_cart") || "[]"),
};

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatRupiah(amount) {
  return "Rp " + Number(amount || 0).toLocaleString("id-ID");
}

function showToast(message, isError = false) {
  const container = document.getElementById("toastContainer");
  const el = document.createElement("div");
  el.className = "toast" + (isError ? " error" : "");
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

function renderProductIllustration(product) {
  const color = escapeHtml(product.badge_color || "#1B4332");
  const shortSku = escapeHtml(product.sku);
  const label = product.category === "Bundling"
    ? "BUNDLE 5X"
    : product.category === "Pantry Pack"
    ? "1 KG POUCH"
    : `${product.weight_grams}G BOWL`;

  return `
    <svg width="160" height="120" viewBox="0 0 160 120" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect x="24" y="16" width="112" height="88" rx="18" fill="${color}" fill-opacity="0.12" stroke="${color}" stroke-width="2"/>
      <rect x="44" y="26" width="72" height="68" rx="12" fill="#FFFFFF" stroke="${color}" stroke-width="2.2"/>
      <path d="M44 46 H116" stroke="${color}" stroke-width="2"/>
      <circle cx="80" cy="67" r="14" fill="${color}" fill-opacity="0.16"/>
      <path d="M74 68 C77 60, 84 58, 87 64 C84 71, 77 73, 74 68 Z" fill="${color}"/>
      <text x="80" y="39" text-anchor="middle" font-size="8.5" font-weight="800" fill="${color}" font-family="sans-serif">SPIRICE</text>
      <text x="80" y="88" text-anchor="middle" font-size="7.5" font-weight="700" fill="#58645E" font-family="sans-serif">${label} &bull; ${shortSku}</text>
    </svg>
  `;
}

async function fetchProducts() {
  try {
    const res = await fetch("/api/products");
    const data = await res.json();
    state.products = data.items || [];
    updateHeroMetrics();
    renderCatalog();
    populateB2BProductSelects();
  } catch {
    showToast("Gagal memuat katalog produk.", true);
  }
}

function updateHeroMetrics() {
  const totalSellable = state.products.reduce((acc, p) => acc + (p.available_to_sell || 0), 0);
  document.getElementById("heroProductCount").textContent = String(state.products.length);
  document.getElementById("heroStockCount").textContent = `${totalSellable} pcs`;
}

function getFilteredProducts() {
  return state.products.filter((p) => {
    const matchCat = state.category === "Semua" || p.category === state.category;
    const q = state.search.trim().toLowerCase();
    const matchSearch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.tagline.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q);
    return matchCat && matchSearch;
  });
}

function renderCatalog() {
  const grid = document.getElementById("productGrid");
  const items = getFilteredProducts();
  if (!items.length) {
    grid.innerHTML = `<div class="card">Tidak ada produk yang cocok dengan pencarian Anda.</div>`;
    return;
  }

  grid.innerHTML = items
    .map((p) => {
      const avail = p.available_to_sell;
      let stockClass = "stock-ok";
      let stockText = `Stok: ${avail} pcs`;
      if (avail <= 0) {
        stockClass = "stock-out";
        stockText = "Stok Habis";
      } else if (avail <= 15) {
        stockClass = "stock-low";
        stockText = `Sisa ${avail} pcs`;
      }

      return `
        <article class="product-card">
          <div class="product-art">
            <span class="stock-chip ${stockClass}">${stockText}</span>
            ${renderProductIllustration(p)}
          </div>
          <div class="product-body">
            <span class="product-cat">${escapeHtml(p.category)} &bull; ${p.weight_grams}g</span>
            <h3 class="product-title">${escapeHtml(p.name)}</h3>
            <p class="product-tagline">${escapeHtml(p.tagline)}</p>
            <div class="product-footer">
              <div>
                <div class="product-price">${formatRupiah(p.price)}</div>
                <div style="font-size:0.74rem; color:var(--text-muted);">
                  ${p.earliest_expiry ? `FEFO exp: ${escapeHtml(p.earliest_expiry)}` : "Menunggu batch baru"}
                </div>
              </div>
              <div class="product-actions">
                <button class="btn btn-outline btn-sm" type="button" onclick="openProductModal(${p.id})">Detail Gizi</button>
                <button class="btn btn-primary btn-sm" type="button" ${avail <= 0 ? "disabled" : ""} onclick="addToCart(${p.id}, 1)">+ Keranjang</button>
              </div>
            </div>
          </div>
        </article>
      `;
    })
    .join("");
}

window.openProductModal = function (productId) {
  const p = state.products.find((x) => x.id === productId);
  if (!p) return;

  const n = p.nutrition || {};
  document.getElementById("modalProductCategory").textContent = `${p.category} • ${p.weight_grams} g`;
  document.getElementById("modalProductTitle").textContent = p.name;
  document.getElementById("modalProductSku").textContent = `SKU: ${p.sku} • Stok tersedia: ${p.available_to_sell} pcs${p.earliest_expiry ? ` • Batch FEFO terdekat: ${p.earliest_expiry}` : ""}`;

  document.getElementById("productModalBody").innerHTML = `
    <div style="display:grid; gap:1rem;">
      <p style="color:var(--text-muted); font-size:0.94rem;">${escapeHtml(p.description)}</p>

      <div class="cards-2" style="gap:1rem;">
        <div class="nutrition-box">
          <strong style="display:block; font-size:0.95rem; border-bottom:2px solid var(--text); padding-bottom:0.35rem; margin-bottom:0.4rem;">
            Informasi Nilai Gizi (${escapeHtml(n.serving_size || "-")})
          </strong>
          <div class="nutrition-row"><span>Energi Total</span><strong>${n.energy_kcal ?? "-"} kkal</strong></div>
          <div class="nutrition-row"><span>Protein</span><strong>${n.protein_g ?? "-"} g</strong></div>
          <div class="nutrition-row"><span>Karbohidrat Total</span><strong>${n.carbs_g ?? "-"} g</strong></div>
          <div class="nutrition-row"><span>Lemak Total</span><strong>${n.fat_g ?? "-"} g</strong></div>
          <div class="nutrition-row"><span>Serat Pangan</span><strong>${n.fiber_g ?? "-"} g</strong></div>
          <div class="nutrition-row"><span>Ekstrak Spirulina</span><strong>${n.spirulina_mg ?? "-"} mg</strong></div>
          <div class="nutrition-row"><span>Zat Besi (Fe)</span><strong>${n.iron_mg ?? "-"} mg</strong></div>
        </div>

        <div style="display:flex; flex-direction:column; gap:0.8rem;">
          <div class="card" style="padding:0.9rem; background:var(--bg);">
            <strong style="font-size:0.85rem; color:var(--primary);">Komposisi Bahan</strong>
            <p style="font-size:0.84rem; color:var(--text-muted); margin-top:0.25rem;">${escapeHtml(p.composition)}</p>
          </div>
          <div class="card" style="padding:0.9rem; background:var(--bg);">
            <strong style="font-size:0.85rem; color:var(--primary);">Cara Penyajian</strong>
            <p style="font-size:0.84rem; color:var(--text-muted); white-space:pre-line; margin-top:0.25rem;">${escapeHtml(p.serving_instructions)}</p>
          </div>
          <div class="card" style="padding:0.9rem; background:var(--bg);">
            <strong style="font-size:0.85rem; color:var(--primary);">Petunjuk Penyimpanan</strong>
            <p style="font-size:0.84rem; color:var(--text-muted); margin-top:0.25rem;">${escapeHtml(p.storage_instructions)}</p>
          </div>
        </div>
      </div>

      <div style="display:flex; justify-content:space-between; align-items:center; padding-top:0.75rem; border-top:1px solid var(--border);">
        <div style="font-size:1.25rem; font-weight:800; color:var(--primary);">${formatRupiah(p.price)}</div>
        <button class="btn btn-primary" type="button" ${p.available_to_sell <= 0 ? "disabled" : ""} onclick="addToCart(${p.id}, 1); closeProductModal();">
          ${p.available_to_sell > 0 ? "+ Tambah ke Keranjang" : "Stok Habis"}
        </button>
      </div>
    </div>
  `;

  document.getElementById("productModalBackdrop").classList.add("open");
};

function closeProductModal() {
  document.getElementById("productModalBackdrop").classList.remove("open");
}

/* Cart Management */
function saveCart() {
  localStorage.setItem("spirice_cart", JSON.stringify(state.cart));
  renderCart();
}

window.addToCart = function (productId, qty) {
  const product = state.products.find((p) => p.id === productId);
  if (!product) return;
  if (product.available_to_sell <= 0) {
    showToast("Maaf, stok produk sedang habis.", true);
    return;
  }

  const existing = state.cart.find((c) => c.product_id === productId);
  const nextQty = (existing ? existing.qty : 0) + qty;
  if (nextQty > product.available_to_sell) {
    showToast(`Maksimal stok tersedia: ${product.available_to_sell} pcs.`, true);
    return;
  }

  if (existing) {
    existing.qty = nextQty;
  } else {
    state.cart.push({ product_id: productId, qty });
  }
  saveCart();
  showToast(`${product.name} ditambahkan ke keranjang.`);
};

window.updateCartQty = function (productId, delta) {
  const item = state.cart.find((c) => c.product_id === productId);
  const product = state.products.find((p) => p.id === productId);
  if (!item || !product) return;

  const next = item.qty + delta;
  if (next <= 0) {
    state.cart = state.cart.filter((c) => c.product_id !== productId);
  } else if (next > product.available_to_sell) {
    showToast(`Stok tersedia hanya ${product.available_to_sell} pcs.`, true);
    return;
  } else {
    item.qty = next;
  }
  saveCart();
};

function getCartDetails() {
  let subtotal = 0;
  let count = 0;
  const rows = [];
  for (const c of state.cart) {
    const p = state.products.find((x) => x.id === c.product_id);
    if (!p) continue;
    const lineTotal = p.price * c.qty;
    subtotal += lineTotal;
    count += c.qty;
    rows.push({ ...c, product: p, lineTotal });
  }
  return { rows, subtotal, count };
}

function renderCart() {
  const { rows, subtotal, count } = getCartDetails();
  document.getElementById("cartCountBadge").textContent = String(count);
  document.getElementById("cartSubtotal").textContent = formatRupiah(subtotal);

  const list = document.getElementById("cartItemsList");
  if (!rows.length) {
    list.innerHTML = `<div class="card" style="text-align:center; color:var(--text-muted);">Keranjang masih kosong. Silakan pilih produk dari katalog.</div>`;
    document.getElementById("openCheckoutBtn").disabled = true;
    return;
  }

  document.getElementById("openCheckoutBtn").disabled = false;
  list.innerHTML = rows
    .map(
      (r) => `
      <div class="cart-row">
        <div>
          <strong style="font-size:0.9rem;">${escapeHtml(r.product.name)}</strong>
          <div style="font-size:0.8rem; color:var(--text-muted);">${formatRupiah(r.product.price)} &times; ${r.qty} = <strong>${formatRupiah(r.lineTotal)}</strong></div>
        </div>
        <div class="qty-controls">
          <button class="qty-btn" type="button" onclick="updateCartQty(${r.product_id}, -1)">-</button>
          <span style="min-width:20px; text-align:center; font-weight:700;">${r.qty}</span>
          <button class="qty-btn" type="button" onclick="updateCartQty(${r.product_id}, 1)">+</button>
        </div>
      </div>
    `
    )
    .join("");
}

function updateCheckoutSummary() {
  const { rows, subtotal } = getCartDetails();
  const shipMethod = document.getElementById("coShipping").value;
  const shipCost = SHIPPING_FEES[shipMethod] ?? 0;
  const total = subtotal + shipCost;

  document.getElementById("checkoutSummaryBox").innerHTML = `
    <div style="font-size:0.88rem; display:grid; gap:0.35rem;">
      <div><strong>Ringkasan (${rows.length} jenis produk)</strong></div>
      ${rows.map((r) => `<div style="display:flex; justify-content:space-between;"><span>${escapeHtml(r.product.name)} &times; ${r.qty}</span><span>${formatRupiah(r.lineTotal)}</span></div>`).join("")}
      <div style="display:flex; justify-content:space-between; border-top:1px dashed var(--border); padding-top:0.35rem;">
        <span>Ongkos Kirim (${escapeHtml(shipMethod)})</span><span>${formatRupiah(shipCost)}</span>
      </div>
      <div style="display:flex; justify-content:space-between; font-size:1rem; font-weight:800; color:var(--primary);">
        <span>Total Pembayaran</span><span>${formatRupiah(total)}</span>
      </div>
    </div>
  `;
}

/* B2B Form Helpers */
function addB2BItemRow(defaultProductId = null) {
  const container = document.getElementById("b2bItemsContainer");
  const row = document.createElement("div");
  row.className = "b2b-item-row";

  const options = state.products
    .map(
      (p) =>
        `<option value="${p.id}" ${p.id === defaultProductId ? "selected" : ""}>${escapeHtml(p.name)} (${formatRupiah(p.price)})</option>`
    )
    .join("");

  row.innerHTML = `
    <select class="select b2b-prod-select" required>${options}</select>
    <input class="input b2b-qty-input" type="number" min="10" value="25" required placeholder="Qty" />
    <button type="button" class="btn btn-ghost btn-sm" onclick="this.parentElement.remove()">Hapus</button>
  `;
  container.appendChild(row);
}

function populateB2BProductSelects() {
  const container = document.getElementById("b2bItemsContainer");
  if (!container.children.length && state.products.length) {
    addB2BItemRow(state.products[0].id);
  }
}

/* Order & B2B Tracking Renderers */
async function trackOrder(code) {
  const target = document.getElementById("orderTrackResult");
  target.innerHTML = `<p style="color:var(--text-muted);">Mencari pesanan...</p>`;
  try {
    const res = await fetch(`/api/orders/track/${encodeURIComponent(code)}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "Pesanan tidak ditemukan.");

    const statusClass =
      data.status === "Dibatalkan" ? "danger" : data.status === "Selesai" ? "" : "warn";

    target.innerHTML = `
      <div class="card" style="background:var(--bg);">
        <div style="display:flex; flex-wrap:wrap; justify-content:space-between; gap:0.75rem; margin-bottom:0.85rem;">
          <div>
            <strong style="font-size:1.05rem; color:var(--primary);">${escapeHtml(data.order_code)}</strong>
            <div style="font-size:0.84rem; color:var(--text-muted);">Penerima: ${escapeHtml(data.customer_name)} &bull; ${escapeHtml(data.shipping_method)}</div>
          </div>
          <div style="display:flex; gap:0.5rem; align-items:center;">
            <span class="status-pill ${statusClass}">${escapeHtml(data.status)}</span>
            <span class="status-pill">${escapeHtml(data.payment_method)} (${escapeHtml(data.payment_status)})</span>
          </div>
        </div>
        <div style="font-size:0.88rem; display:grid; gap:0.35rem; margin-bottom:0.75rem;">
          ${data.items.map((i) => `<div style="display:flex; justify-content:space-between;"><span>${escapeHtml(i.product_name)} &times; ${i.qty}</span><strong>${formatRupiah(i.line_total)}</strong></div>`).join("")}
          <div style="display:flex; justify-content:space-between; border-top:1px solid var(--border); padding-top:0.35rem; font-weight:800;">
            <span>Total (termasuk ongkir ${formatRupiah(data.shipping_cost)})</span>
            <span>${formatRupiah(data.total_amount)}</span>
          </div>
        </div>
        ${
          data.batch_allocations && data.batch_allocations.length
            ? `<div style="font-size:0.8rem; color:var(--text-muted); border-top:1px dashed var(--border); padding-top:0.5rem;">
                <strong>Jejak Alokasi Batch FEFO:</strong>
                ${data.batch_allocations.map((b) => `${escapeHtml(b.batch_code)} (${b.qty} pcs, Exp ${escapeHtml(b.expiry_date)}, ${escapeHtml(b.allocation_status)})`).join(" &bull; ")}
               </div>`
            : ""
        }
      </div>
    `;
  } catch (err) {
    target.innerHTML = `<div class="card" style="color:var(--danger);">${escapeHtml(err.message)}</div>`;
  }
}

async function trackB2B(code) {
  const target = document.getElementById("b2bTrackResult");
  target.innerHTML = `<p style="color:var(--text-muted);">Memeriksa pengajuan B2B...</p>`;
  try {
    const res = await fetch(`/api/b2b/track/${encodeURIComponent(code)}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "Kode B2B tidak ditemukan.");

    const statusClass =
      data.status === "Ditolak"
        ? "danger"
        : data.status === "Disetujui" || data.status === "Dipenuhi"
        ? ""
        : "warn";

    target.innerHTML = `
      <div class="card" style="background:var(--bg);">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:0.5rem; margin-bottom:0.65rem;">
          <div>
            <strong style="color:var(--primary);">${escapeHtml(data.request_code)}</strong>
            <div style="font-size:0.84rem; color:var(--text-muted);">${escapeHtml(data.organization_name)} (${escapeHtml(data.organization_type)})</div>
            <div style="font-size:0.8rem; color:var(--text-muted);">Dibutuhkan: ${escapeHtml(data.needed_date)} &bull; PIC: ${escapeHtml(data.pic_name)}</div>
          </div>
          <span class="status-pill ${statusClass}">${escapeHtml(data.status)}</span>
        </div>
        <div style="font-size:0.86rem; display:grid; gap:0.25rem;">
          ${data.items.map((i) => `<div>&bull; ${escapeHtml(i.product_name)}: <strong>${i.qty} pcs</strong> ${i.quoted_unit_price ? `(Penawaran: ${formatRupiah(i.quoted_unit_price)}/pcs)` : ""}</div>`).join("")}
        </div>
        <div style="margin-top:0.6rem; font-size:0.86rem;">
          <strong>Total Penawaran:</strong> ${data.quoted_total != null ? formatRupiah(data.quoted_total) : `Estimasi harga normal ${formatRupiah(data.estimated_list_total)} (menunggu penawaran admin)`}
        </div>
        ${data.admin_notes ? `<div style="margin-top:0.4rem; font-size:0.82rem; color:var(--primary);">Catatan Admin: ${escapeHtml(data.admin_notes)}</div>` : ""}
      </div>
    `;
  } catch (err) {
    target.innerHTML = `<div class="card" style="color:var(--danger);">${escapeHtml(err.message)}</div>`;
  }
}

/* Event Bindings */
document.addEventListener("DOMContentLoaded", () => {
  // Set minimum B2B date to tomorrow
  const tomorrow = new Date(Date.now() + 86400000).toISOString().split("T")[0];
  document.getElementById("b2bNeededDate").min = tomorrow;
  document.getElementById("b2bNeededDate").value = new Date(Date.now() + 5 * 86400000)
    .toISOString()
    .split("T")[0];

  fetchProducts();
  renderCart();

  document.getElementById("mobileMenuBtn").addEventListener("click", () => {
    document.getElementById("navLinks").classList.toggle("open");
  });

  document.getElementById("categoryPills").addEventListener("click", (e) => {
    const btn = e.target.closest(".cat-pill");
    if (!btn) return;
    document.querySelectorAll(".cat-pill").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    state.category = btn.dataset.category;
    renderCatalog();
  });

  document.getElementById("searchInput").addEventListener("input", (e) => {
    state.search = e.target.value;
    renderCatalog();
  });

  document.getElementById("closeProductModal").addEventListener("click", closeProductModal);
  document.getElementById("productModalBackdrop").addEventListener("click", (e) => {
    if (e.target.id === "productModalBackdrop") closeProductModal();
  });

  const cartDrawer = document.getElementById("cartDrawerBackdrop");
  document.getElementById("openCartBtn").addEventListener("click", () => {
    renderCart();
    cartDrawer.classList.add("open");
  });
  document.getElementById("closeCartBtn").addEventListener("click", () => {
    cartDrawer.classList.remove("open");
  });
  cartDrawer.addEventListener("click", (e) => {
    if (e.target.id === "cartDrawerBackdrop") cartDrawer.classList.remove("open");
  });

  const checkoutModal = document.getElementById("checkoutModalBackdrop");
  document.getElementById("openCheckoutBtn").addEventListener("click", () => {
    cartDrawer.classList.remove("open");
    document.getElementById("checkoutForm").style.display = "block";
    document.getElementById("checkoutSuccessBox").style.display = "none";
    updateCheckoutSummary();
    checkoutModal.classList.add("open");
  });
  document.getElementById("closeCheckoutModal").addEventListener("click", () => {
    checkoutModal.classList.remove("open");
  });
  document.getElementById("coShipping").addEventListener("change", updateCheckoutSummary);

  document.getElementById("checkoutForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const { rows } = getCartDetails();
    if (!rows.length) return;

    const payload = {
      customer_name: document.getElementById("coName").value,
      customer_phone: document.getElementById("coPhone").value,
      customer_email: document.getElementById("coEmail").value,
      shipping_address: document.getElementById("coAddress").value,
      shipping_method: document.getElementById("coShipping").value,
      payment_method: document.getElementById("coPayment").value,
      notes: document.getElementById("coNotes").value,
      items: rows.map((r) => ({ product_id: r.product_id, qty: r.qty })),
    };

    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Checkout gagal.");

      state.cart = [];
      saveCart();
      await fetchProducts();

      document.getElementById("checkoutForm").style.display = "none";
      const box = document.getElementById("checkoutSuccessBox");
      box.style.display = "block";
      box.innerHTML = `
        <div class="card" style="background:var(--primary-soft); border-color:var(--primary);">
          <h3 style="color:var(--primary);">Pesanan Berhasil Dibuat!</h3>
          <p style="margin:0.5rem 0;">Kode Pesanan Anda: <strong style="font-size:1.1rem;">${escapeHtml(data.order_code)}</strong></p>
          <p style="font-size:0.88rem; color:var(--text-muted);">
            Total Tagihan: <strong>${formatRupiah(data.total_amount)}</strong> (${escapeHtml(data.payment_method)}).
            Stok telah otomatis dialokasikan menggunakan sistem FEFO.
          </p>
          <div style="margin-top:0.85rem; display:flex; gap:0.5rem; flex-wrap:wrap;">
            <button class="btn btn-primary btn-sm" type="button" onclick="document.getElementById('checkoutModalBackdrop').classList.remove('open'); document.getElementById('orderTrackCode').value='${escapeHtml(data.order_code)}'; trackOrder('${escapeHtml(data.order_code)}'); location.hash='#tracking';">
              Lacak Pesanan Ini
            </button>
          </div>
        </div>
      `;
      showToast("Pesanan berhasil dikonfirmasi!");
    } catch (err) {
      showToast(err.message, true);
    }
  });

  document.getElementById("addB2BItemBtn").addEventListener("click", () => addB2BItemRow());

  document.getElementById("b2bForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const rows = Array.from(document.querySelectorAll("#b2bItemsContainer .b2b-item-row"));
    if (!rows.length) {
      showToast("Tambahkan minimal satu produk B2B.", true);
      return;
    }

    const items = rows.map((r) => ({
      product_id: Number(r.querySelector(".b2b-prod-select").value),
      qty: Number(r.querySelector(".b2b-qty-input").value),
    }));

    const payload = {
      organization_name: document.getElementById("b2bOrgName").value,
      organization_type: document.getElementById("b2bOrgType").value,
      pic_name: document.getElementById("b2bPicName").value,
      pic_phone: document.getElementById("b2bPicPhone").value,
      pic_email: document.getElementById("b2bPicEmail").value,
      delivery_location: document.getElementById("b2bLocation").value,
      needed_date: document.getElementById("b2bNeededDate").value,
      notes: document.getElementById("b2bNotes").value,
      items,
    };

    try {
      const res = await fetch("/api/b2b", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Gagal mengirim pengajuan B2B.");

      document.getElementById("b2bSubmitResult").innerHTML = `
        <div class="card" style="background:var(--primary-soft); border-color:var(--primary);">
          <strong style="color:var(--primary);">Pengajuan B2B Terkirim!</strong>
          <p style="font-size:0.88rem; margin-top:0.3rem;">
            Kode Pengajuan: <strong>${escapeHtml(data.request_code)}</strong>. Simpan kode ini untuk memantau peninjauan &amp; penawaran harga.
          </p>
        </div>
      `;
      document.getElementById("b2bTrackCode").value = data.request_code;
      trackB2B(data.request_code);
      e.target.reset();
      showToast("Pengajuan grosir B2B berhasil dikirim.");
    } catch (err) {
      showToast(err.message, true);
    }
  });

  document.getElementById("b2bTrackForm").addEventListener("submit", (e) => {
    e.preventDefault();
    trackB2B(document.getElementById("b2bTrackCode").value);
  });
  document.querySelectorAll("[data-b2b-sample]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const code = btn.dataset.b2bSample;
      document.getElementById("b2bTrackCode").value = code;
      trackB2B(code);
    });
  });

  document.getElementById("orderTrackForm").addEventListener("submit", (e) => {
    e.preventDefault();
    trackOrder(document.getElementById("orderTrackCode").value);
  });
  document.querySelectorAll("[data-order-sample]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const code = btn.dataset.orderSample;
      document.getElementById("orderTrackCode").value = code;
      trackOrder(code);
    });
  });

  document.getElementById("contactForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      name: document.getElementById("contactName").value,
      email: document.getElementById("contactEmail").value,
      subject: document.getElementById("contactSubject").value,
      message: document.getElementById("contactMessage").value,
    };
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Gagal mengirim pesan.");
      e.target.reset();
      showToast("Terima kasih! Pesan Anda telah diterima tim Spirice.");
    } catch (err) {
      showToast(err.message, true);
    }
  });
});
