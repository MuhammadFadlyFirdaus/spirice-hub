/* Spirice Hub Admin Dashboard & Production Planning JS */

const adminState = {
  token: localStorage.getItem("spirice_admin_token") || "",
  user: null,
  activeTab: "overview",
  overview: null,
  production: null,
  batches: [],
  movements: [],
  orders: [],
  b2b: [],
  products: [],
  messages: [],
};

const TAB_TITLES = {
  overview: "Overview & Sales Reports",
  production: "Demand-Based Production Planning",
  inventory: "Inventory & FEFO Management",
  orders: "B2C Order Management",
  b2b: "B2B Wholesale Requests",
  products: "Product Catalog Management",
  messages: "Customer Messages & Inquiries",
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
  setTimeout(() => el.remove(), 3500);
}

async function apiFetch(url, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (adminState.token) {
    headers["Authorization"] = `Bearer ${adminState.token}`;
  }
  if (options.body && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }
  const res = await fetch(url, { ...options, headers });
  if (res.status === 401) {
    handleUnauthorized();
    throw new Error("Sesi berakhir, silakan login ulang.");
  }
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.detail || "Terjadi kesalahan pada server.");
  }
  return data;
}

function handleUnauthorized() {
  adminState.token = "";
  localStorage.removeItem("spirice_admin_token");
  document.getElementById("adminAppView").style.display = "none";
  document.getElementById("adminLoginView").style.display = "grid";
}

function openModal(title, html) {
  document.getElementById("adminModalTitle").textContent = title;
  document.getElementById("adminModalBody").innerHTML = html;
  document.getElementById("adminModalBackdrop").classList.add("open");
}

function closeModal() {
  document.getElementById("adminModalBackdrop").classList.remove("open");
}

async function loadAllAdminData() {
  const [overview, production, inv, orders, b2b, products, messages] = await Promise.all([
    apiFetch("/api/admin/overview"),
    apiFetch("/api/admin/production-plan"),
    apiFetch("/api/admin/inventory/batches"),
    apiFetch("/api/admin/orders"),
    apiFetch("/api/admin/b2b"),
    apiFetch("/api/admin/products"),
    apiFetch("/api/admin/messages"),
  ]);

  adminState.overview = overview;
  adminState.production = production;
  adminState.batches = inv.batches || [];
  adminState.movements = inv.movements || [];
  adminState.orders = orders.items || [];
  adminState.b2b = b2b.items || [];
  adminState.products = products.items || [];
  adminState.messages = messages.items || [];

  renderAllTabs();
}

function renderAllTabs() {
  renderOverviewTab();
  renderProductionTab();
  renderInventoryTab();
  renderOrdersTab();
  renderB2BTab();
  renderProductsTab();
  renderMessagesTab();
}

function renderOverviewTab() {
  const el = document.getElementById("tab-overview");
  const k = adminState.overview?.kpis;
  if (!k) return;

  const report = adminState.overview.product_demand_report || [];
  const maxDemand = Math.max(1, ...report.map((r) => r.b2c_units + r.b2b_units));

  el.innerHTML = `
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">Total Omzet (B2C + B2B)</div>
        <div class="kpi-value">${formatRupiah(k.combined_revenue)}</div>
        <div style="font-size:0.78rem; color:var(--text-muted); margin-top:0.2rem;">B2C: ${formatRupiah(k.total_b2c_revenue)} &bull; B2B: ${formatRupiah(k.approved_b2b_revenue)}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Pesanan Aktif</div>
        <div class="kpi-value">${k.active_b2c_orders} B2C / ${k.pending_b2b_requests} B2B</div>
        <div style="font-size:0.78rem; color:var(--text-muted); margin-top:0.2rem;">Menunggu pemrosesan &amp; penawaran</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Stok Layak Jual (FEFO)</div>
        <div class="kpi-value">${k.total_sellable_stock} pcs</div>
        <div style="font-size:0.78rem; color:${k.expiring_soon_batches > 0 ? "var(--warn)" : "var(--text-muted)"}; margin-top:0.2rem;">
          ${k.expiring_soon_batches} batch &le; 14 hari &bull; ${k.expired_unwritten_units} pcs kedaluwarsa
        </div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Rekomendasi Produksi</div>
        <div class="kpi-value">${k.recommended_production_units} pcs</div>
        <div style="font-size:0.78rem; color:var(--text-muted); margin-top:0.2rem;">Berdasarkan pesanan aktif &amp; target buffer</div>
      </div>
    </div>

    <div class="cards-2">
      <div class="card">
        <h3 style="color:var(--primary); margin-bottom:1rem;">Permintaan Produk (B2C + B2B Disetujui)</h3>
        ${report
          .map((r) => {
            const total = r.b2c_units + r.b2b_units;
            const pct = Math.round((total / maxDemand) * 100);
            return `
              <div class="bar-row">
                <div style="font-size:0.82rem; font-weight:700; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${escapeHtml(r.name)}">${escapeHtml(r.name)}</div>
                <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
                <div style="font-size:0.82rem; font-weight:700; text-align:right;">${total} pcs</div>
              </div>
            `;
          })
          .join("")}
      </div>

      <div class="card">
        <h3 style="color:var(--primary); margin-bottom:0.85rem;">Ringkasan Operasional &amp; Waste</h3>
        <div style="display:grid; gap:0.65rem; font-size:0.9rem;">
          <div style="display:flex; justify-content:space-between; padding-bottom:0.4rem; border-bottom:1px solid var(--border);">
            <span>Pendapatan B2C Selesai/Dikirim</span><strong>${formatRupiah(k.completed_b2c_revenue)}</strong>
          </div>
          <div style="display:flex; justify-content:space-between; padding-bottom:0.4rem; border-bottom:1px solid var(--border);">
            <span>Stok Kedaluwarsa Belum Write-off</span><strong style="color:${k.expired_unwritten_units > 0 ? "var(--danger)" : "inherit"};">${k.expired_unwritten_units} pcs</strong>
          </div>
          <div style="display:flex; justify-content:space-between; padding-bottom:0.4rem; border-bottom:1px solid var(--border);">
            <span>Total Write-off Tercatat</span><strong>${k.write_off_units} pcs</strong>
          </div>
          <div style="display:flex; justify-content:space-between;">
            <span>Pesan Masuk Pelanggan</span><strong>${k.unread_messages} pesan</strong>
          </div>
        </div>
        <div style="margin-top:1.1rem;">
          <button class="btn btn-primary btn-sm" type="button" onclick="switchTab('production')">Buka Perencanaan Produksi &rarr;</button>
        </div>
      </div>
    </div>
  `;
}

function renderProductionTab() {
  const el = document.getElementById("tab-production");
  const plan = adminState.production;
  if (!plan) return;

  const s = plan.summary;
  el.innerHTML = `
    <div class="card" style="margin-bottom:1.25rem; background:var(--primary-soft); border-color:var(--primary);">
      <strong style="color:var(--primary);">Logika Perhitungan Demand-Based Production Planning (Anti Perhitungan Ganda)</strong>
      <p style="font-size:0.88rem; color:var(--text); margin-top:0.35rem;">
        <code>Produksi = max(0, Pesanan Belum Dipenuhi [B2C Aktif + B2B Disetujui] + Target Buffer - Stok Efektif Layak Jual)</code><br />
        Stok efektif hanya menghitung batch non-kedaluwarsa dan menyisihkan stok kritis tak teralokasi (&le; 3 hari) agar tidak menyesatkan buffer.
      </p>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">Total Rekomendasi Produksi</div>
        <div class="kpi-value">${s.total_recommended_units} pcs</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Pesanan Belum Dipenuhi</div>
        <div class="kpi-value">${s.total_unfulfilled_units} pcs</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">SKU Perlu Produksi</div>
        <div class="kpi-value">${s.skus_needing_production} SKU</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Stok Segera Kedaluwarsa (&le;14h)</div>
        <div class="kpi-value">${s.total_expiring_14d_units} pcs</div>
      </div>
    </div>

    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Produk</th>
            <th>Terjual</th>
            <th>Pesanan Belum Dipenuhi</th>
            <th>Pipeline B2B</th>
            <th>Stok Layak Jual</th>
            <th>Buffer</th>
            <th>Rekomendasi Produksi</th>
            <th>Prioritas &amp; Aksi</th>
          </tr>
        </thead>
        <tbody>
          ${plan.items
            .map((i) => {
              const pClass =
                i.priority === "Urgent" ? "danger" : i.priority === "Perlu Produksi" ? "warn" : "";
              return `
                <tr>
                  <td>
                    <strong>${escapeHtml(i.product_name)}</strong><br />
                    <span style="font-size:0.78rem; color:var(--text-muted);">${escapeHtml(i.sku)} &bull; Kapasitas ${i.daily_production_capacity}/hari</span>
                  </td>
                  <td>${i.sold_qty} pcs</td>
                  <td>
                    <strong>${i.unfulfilled_total} pcs</strong><br />
                    <span style="font-size:0.76rem; color:var(--text-muted);">B2C: ${i.unfulfilled_b2c_qty} | B2B: ${i.unfulfilled_b2b_qty}</span>
                  </td>
                  <td>${i.pending_b2b_pipeline_qty} pcs</td>
                  <td>
                    <strong>${i.effective_usable_stock} pcs</strong><br />
                    <span style="font-size:0.76rem; color:var(--text-muted);">Fisik: ${i.physical_sellable_stock} | Alokasi: ${i.allocated_stock}</span>
                  </td>
                  <td>${i.target_buffer_stock} pcs</td>
                  <td>
                    <strong style="font-size:1.05rem; color:var(--primary);">${i.recommended_production} pcs</strong><br />
                    <span style="font-size:0.74rem; color:var(--text-muted);">${escapeHtml(i.formula_breakdown)}</span><br />
                    <span style="font-size:0.74rem; color:var(--text-muted);">Est. ${i.estimated_production_days} hari kerja</span>
                  </td>
                  <td>
                    <span class="status-pill ${pClass}">${escapeHtml(i.priority)}</span>
                    ${
                      i.recommended_production > 0
                        ? `<div style="margin-top:0.45rem;">
                            <button class="btn btn-primary btn-sm" type="button" onclick="openStockInModal(${i.product_id}, ${i.recommended_production})">Catat Produksi</button>
                           </div>`
                        : ""
                    }
                  </td>
                </tr>
              `;
            })
            .join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderInventoryTab() {
  const el = document.getElementById("tab-inventory");
  el.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.75rem; margin-bottom:1rem;">
      <p style="font-size:0.9rem; color:var(--text-muted);">
        Diurutkan berdasarkan <strong>tanggal kedaluwarsa terdekat (FEFO)</strong>. Batch teratas diprioritaskan keluar terlebih dahulu.
      </p>
      <button class="btn btn-primary btn-sm" type="button" onclick="openStockInModal()">+ Catat Stok Masuk (Batch Baru)</button>
    </div>

    <div class="table-wrap" style="margin-bottom:1.5rem;">
      <table>
        <thead>
          <tr>
            <th>Kode Batch</th>
            <th>Produk</th>
            <th>Tgl Produksi</th>
            <th>Tgl Kedaluwarsa</th>
            <th>Sisa Fisik</th>
            <th>Dialokasikan</th>
            <th>Tersedia Bebas</th>
            <th>Status FEFO</th>
            <th>Aksi</th>
          </tr>
        </thead>
        <tbody>
          ${adminState.batches
            .map((b) => {
              const sClass =
                b.fefo_status === "Kedaluwarsa"
                  ? "danger"
                  : b.fefo_status === "Prioritas FEFO"
                  ? "warn"
                  : "";
              return `
                <tr>
                  <td><strong>${escapeHtml(b.batch_code)}</strong></td>
                  <td>${escapeHtml(b.product_name)}<br /><span style="font-size:0.76rem; color:var(--text-muted);">${escapeHtml(b.sku)}</span></td>
                  <td>${escapeHtml(b.produced_date)}</td>
                  <td>
                    <strong>${escapeHtml(b.expiry_date)}</strong><br />
                    <span style="font-size:0.76rem; color:var(--text-muted);">${b.days_to_expiry} hari</span>
                  </td>
                  <td>${b.qty_remaining} / ${b.qty_initial}</td>
                  <td>${b.qty_allocated}</td>
                  <td><strong>${b.available_to_sell}</strong></td>
                  <td><span class="status-pill ${sClass}">${escapeHtml(b.fefo_status)}</span></td>
                  <td>
                    ${
                      b.available_to_sell > 0
                        ? `<button class="btn btn-outline btn-sm" type="button" onclick="openWriteOffModal(${b.id}, '${escapeHtml(b.batch_code)}', ${b.available_to_sell}, '${escapeHtml(b.fefo_status)}')">Stok Keluar / Write-off</button>`
                        : `<span style="font-size:0.78rem; color:var(--text-muted);">-</span>`
                    }
                  </td>
                </tr>
              `;
            })
            .join("")}
        </tbody>
      </table>
    </div>

    <h3 style="color:var(--primary); margin-bottom:0.75rem;">Log Pergerakan Stok Terbaru</h3>
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Waktu</th>
            <th>Tipe</th>
            <th>Produk</th>
            <th>Batch</th>
            <th>Jumlah</th>
            <th>Keterangan</th>
          </tr>
        </thead>
        <tbody>
          ${adminState.movements
            .map(
              (m) => `
              <tr>
                <td style="font-size:0.8rem;">${escapeHtml(m.created_at.replace("T", " ").slice(0, 16))}</td>
                <td><span class="status-pill ${m.movement_type === "WRITE_OFF" ? "danger" : m.movement_type === "OUT" ? "warn" : ""}">${escapeHtml(m.movement_type)}</span></td>
                <td>${escapeHtml(m.product_name)}</td>
                <td>${escapeHtml(m.batch_code || "-")}</td>
                <td><strong>${m.qty} pcs</strong></td>
                <td>${escapeHtml(m.reason)} (${escapeHtml(m.reference_code)})</td>
              </tr>
            `
            )
            .join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderOrdersTab() {
  const el = document.getElementById("tab-orders");
  const statuses = ["Menunggu Konfirmasi", "Diproses", "Dikirim", "Selesai", "Dibatalkan"];

  el.innerHTML = `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Kode &amp; Tanggal</th>
            <th>Pelanggan</th>
            <th>Item &amp; Alokasi FEFO</th>
            <th>Total</th>
            <th>Status Pesanan</th>
          </tr>
        </thead>
        <tbody>
          ${adminState.orders
            .map((o) => {
              const opts = statuses
                .map((s) => `<option value="${s}" ${o.status === s ? "selected" : ""}>${s}</option>`)
                .join("");
              return `
                <tr>
                  <td>
                    <strong>${escapeHtml(o.order_code)}</strong><br />
                    <span style="font-size:0.76rem; color:var(--text-muted);">${escapeHtml(o.created_at.slice(0, 10))}</span>
                  </td>
                  <td>
                    <strong>${escapeHtml(o.customer_name)}</strong><br />
                    <span style="font-size:0.78rem; color:var(--text-muted);">${escapeHtml(o.customer_phone)} &bull; ${escapeHtml(o.shipping_method)}</span>
                  </td>
                  <td>
                    ${o.items.map((i) => `<div>&bull; ${escapeHtml(i.product_name)} &times; ${i.qty}</div>`).join("")}
                    <div style="font-size:0.75rem; color:var(--primary); margin-top:0.25rem;">
                      FEFO: ${o.batch_allocations.map((a) => `${escapeHtml(a.batch_code)} (${a.qty}, ${escapeHtml(a.allocation_status)})`).join(", ") || "-"}
                    </div>
                  </td>
                  <td><strong>${formatRupiah(o.total_amount)}</strong><br /><span style="font-size:0.76rem;">${escapeHtml(o.payment_method)} (${escapeHtml(o.payment_status)})</span></td>
                  <td>
                    <div style="display:flex; gap:0.4rem; align-items:center;">
                      <select class="select" style="min-width:165px;" onchange="updateOrderStatus(${o.id}, this.value)">
                        ${opts}
                      </select>
                    </div>
                  </td>
                </tr>
              `;
            })
            .join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderB2BTab() {
  const el = document.getElementById("tab-b2b");
  el.innerHTML = `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Kode &amp; Institusi</th>
            <th>PIC &amp; Kebutuhan</th>
            <th>Daftar Produk</th>
            <th>Penawaran</th>
            <th>Status</th>
            <th>Aksi</th>
          </tr>
        </thead>
        <tbody>
          ${adminState.b2b
            .map((r) => {
              const sClass =
                r.status === "Ditolak"
                  ? "danger"
                  : r.status === "Disetujui" || r.status === "Dipenuhi"
                  ? ""
                  : "warn";
              return `
                <tr>
                  <td>
                    <strong>${escapeHtml(r.request_code)}</strong><br />
                    <span>${escapeHtml(r.organization_name)}</span><br />
                    <span style="font-size:0.76rem; color:var(--text-muted);">${escapeHtml(r.organization_type)}</span>
                  </td>
                  <td>
                    <strong>${escapeHtml(r.pic_name)}</strong> (${escapeHtml(r.pic_phone)})<br />
                    <span style="font-size:0.78rem; color:var(--text-muted);">Butuh tgl: <strong>${escapeHtml(r.needed_date)}</strong></span><br />
                    <span style="font-size:0.76rem; color:var(--text-muted);">${escapeHtml(r.delivery_location)}</span>
                  </td>
                  <td>
                    ${r.items.map((i) => `<div>&bull; ${escapeHtml(i.product_name)}: <strong>${i.qty} pcs</strong></div>`).join("")}
                  </td>
                  <td>
                    ${r.quoted_total != null ? `<strong>${formatRupiah(r.quoted_total)}</strong>` : `<span style="color:var(--text-muted);">Est. ${formatRupiah(r.estimated_list_total)}</span>`}
                    ${r.admin_notes ? `<div style="font-size:0.76rem; color:var(--text-muted); margin-top:0.2rem;">${escapeHtml(r.admin_notes)}</div>` : ""}
                  </td>
                  <td><span class="status-pill ${sClass}">${escapeHtml(r.status)}</span></td>
                  <td>
                    <button class="btn btn-primary btn-sm" type="button" onclick="openB2BReviewModal(${r.id})">Tinjau / Update</button>
                  </td>
                </tr>
              `;
            })
            .join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderProductsTab() {
  const el = document.getElementById("tab-products");
  el.innerHTML = `
    <div style="display:flex; justify-content:flex-end; margin-bottom:1rem;">
      <button class="btn btn-primary btn-sm" type="button" onclick="openProductFormModal()">+ Tambah Produk Baru</button>
    </div>
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>SKU</th>
            <th>Nama Produk</th>
            <th>Kategori</th>
            <th>Harga</th>
            <th>Stok Tersedia</th>
            <th>Target Buffer</th>
            <th>Kapasitas/Hari</th>
            <th>Status</th>
            <th>Aksi</th>
          </tr>
        </thead>
        <tbody>
          ${adminState.products
            .map(
              (p) => `
              <tr>
                <td><strong>${escapeHtml(p.sku)}</strong></td>
                <td>${escapeHtml(p.name)}</td>
                <td>${escapeHtml(p.category)}</td>
                <td>${formatRupiah(p.price)}</td>
                <td>${p.available_to_sell} pcs</td>
                <td>${p.target_buffer_stock} pcs</td>
                <td>${p.daily_production_capacity} pcs</td>
                <td><span class="status-pill ${p.is_active ? "" : "danger"}">${p.is_active ? "Aktif" : "Arsip"}</span></td>
                <td style="display:flex; gap:0.4rem;">
                  <button class="btn btn-outline btn-sm" type="button" onclick="openProductFormModal(${p.id})">Edit</button>
                  ${p.is_active ? `<button class="btn btn-ghost btn-sm" type="button" onclick="archiveProduct(${p.id})">Arsip/Hapus</button>` : ""}
                </td>
              </tr>
            `
            )
            .join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderMessagesTab() {
  const el = document.getElementById("tab-messages");
  if (!adminState.messages.length) {
    el.innerHTML = `<div class="card">Belum ada pesan masuk dari pelanggan.</div>`;
    return;
  }
  el.innerHTML = `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Tanggal</th>
            <th>Pengirim</th>
            <th>Subjek</th>
            <th>Pesan</th>
          </tr>
        </thead>
        <tbody>
          ${adminState.messages
            .map(
              (m) => `
              <tr>
                <td style="font-size:0.8rem;">${escapeHtml(m.created_at.slice(0, 10))}</td>
                <td><strong>${escapeHtml(m.name)}</strong><br /><span style="font-size:0.78rem; color:var(--text-muted);">${escapeHtml(m.email)}</span></td>
                <td><strong>${escapeHtml(m.subject)}</strong></td>
                <td>${escapeHtml(m.message)}</td>
              </tr>
            `
            )
            .join("")}
        </tbody>
      </table>
    </div>
  `;
}

/* Interactive Admin Actions */
window.switchTab = function (tabName) {
  adminState.activeTab = tabName;
  document.querySelectorAll(".admin-nav-btn[data-tab]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tabName);
  });
  document.querySelectorAll(".admin-tab").forEach((sec) => {
    sec.style.display = sec.id === `tab-${tabName}` ? "block" : "none";
  });
  document.getElementById("adminPageTitle").textContent = TAB_TITLES[tabName] || "Admin Hub";
};

window.updateOrderStatus = async function (orderId, newStatus) {
  try {
    await apiFetch(`/api/admin/orders/${orderId}`, {
      method: "PATCH",
      body: JSON.stringify({ status: newStatus }),
    });
    showToast(`Status pesanan diperbarui ke "${newStatus}".`);
    await loadAllAdminData();
  } catch (err) {
    showToast(err.message, true);
    await loadAllAdminData();
  }
};

window.openStockInModal = function (defaultProductId = null, defaultQty = 50) {
  const today = new Date().toISOString().split("T")[0];
  const expDefault = new Date(Date.now() + 60 * 86400000).toISOString().split("T")[0];
  const prodOptions = adminState.products
    .filter((p) => p.is_active)
    .map(
      (p) =>
        `<option value="${p.id}" ${p.id === defaultProductId ? "selected" : ""}>${escapeHtml(p.name)} (${escapeHtml(p.sku)})</option>`
    )
    .join("");

  const codeSuggest = `B-SPR-${today.replace(/-/g, "").slice(2)}-${Math.floor(10 + Math.random() * 89)}`;

  openModal(
    "Catat Stok Masuk / Hasil Produksi",
    `
    <form id="stockInForm">
      <div class="form-group">
        <label>Produk</label>
        <select class="select" id="siProduct" required>${prodOptions}</select>
      </div>
      <div class="form-grid">
        <div class="form-group">
          <label>Kode Batch</label>
          <input class="input" id="siCode" required value="${codeSuggest}" />
        </div>
        <div class="form-group">
          <label>Jumlah (pcs)</label>
          <input class="input" type="number" min="1" id="siQty" required value="${defaultQty}" />
        </div>
        <div class="form-group">
          <label>Tanggal Produksi</label>
          <input class="input" type="date" id="siProdDate" required value="${today}" />
        </div>
        <div class="form-group">
          <label>Tanggal Kedaluwarsa</label>
          <input class="input" type="date" id="siExpDate" required value="${expDefault}" />
        </div>
      </div>
      <div class="form-group">
        <label>Catatan Batch</label>
        <input class="input" id="siNotes" value="Produksi terjadwal berbasis permintaan" />
      </div>
      <button class="btn btn-primary" type="submit" style="width:100%;">Simpan Batch Stok</button>
    </form>
  `
  );

  document.getElementById("stockInForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await apiFetch("/api/admin/inventory/in", {
        method: "POST",
        body: JSON.stringify({
          product_id: Number(document.getElementById("siProduct").value),
          batch_code: document.getElementById("siCode").value,
          qty: Number(document.getElementById("siQty").value),
          produced_date: document.getElementById("siProdDate").value,
          expiry_date: document.getElementById("siExpDate").value,
          notes: document.getElementById("siNotes").value,
        }),
      });
      closeModal();
      showToast("Batch stok baru berhasil dicatat!");
      await loadAllAdminData();
    } catch (err) {
      showToast(err.message, true);
    }
  });
};

window.openWriteOffModal = function (batchId, batchCode, maxQty, fefoStatus) {
  const defaultReason =
    fefoStatus === "Kedaluwarsa"
      ? "Write-off batch kedaluwarsa (FEFO control)"
      : "Sampling / penyesuaian stok keluar";
  openModal(
    `Stok Keluar / Write-off (${batchCode})`,
    `
    <form id="stockOutForm">
      <div class="form-grid">
        <div class="form-group">
          <label>Jenis Pergerakan</label>
          <select class="select" id="soType">
            <option value="WRITE_OFF" ${fefoStatus === "Kedaluwarsa" ? "selected" : ""}>WRITE_OFF (Kedaluwarsa / Rusak)</option>
            <option value="OUT" ${fefoStatus !== "Kedaluwarsa" ? "selected" : ""}>OUT (Sampling / Distribusi Manual)</option>
          </select>
        </div>
        <div class="form-group">
          <label>Jumlah (maks. ${maxQty})</label>
          <input class="input" type="number" min="1" max="${maxQty}" id="soQty" required value="${maxQty}" />
        </div>
      </div>
      <div class="form-group">
        <label>Alasan</label>
        <input class="input" id="soReason" required value="${escapeHtml(defaultReason)}" />
      </div>
      <button class="btn btn-danger" type="submit" style="width:100%;">Konfirmasi Pengurangan Stok</button>
    </form>
  `
  );

  document.getElementById("stockOutForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await apiFetch("/api/admin/inventory/out", {
        method: "POST",
        body: JSON.stringify({
          batch_id: batchId,
          qty: Number(document.getElementById("soQty").value),
          movement_type: document.getElementById("soType").value,
          reason: document.getElementById("soReason").value,
        }),
      });
      closeModal();
      showToast("Pergerakan stok keluar dicatat.");
      await loadAllAdminData();
    } catch (err) {
      showToast(err.message, true);
    }
  });
};

window.openB2BReviewModal = function (reqId) {
  const r = adminState.b2b.find((x) => x.id === reqId);
  if (!r) return;
  const statuses = ["Diajukan", "Ditinjau", "Penawaran Dikirim", "Disetujui", "Dipenuhi", "Ditolak"];
  const suggestedTotal = r.quoted_total ?? Math.round(r.estimated_list_total * 0.88);

  openModal(
    `Tinjau Pengajuan ${r.request_code}`,
    `
    <form id="b2bUpdateForm">
      <p style="font-size:0.88rem; color:var(--text-muted); margin-bottom:0.85rem;">
        <strong>${escapeHtml(r.organization_name)}</strong> &bull; Estimasi harga normal: ${formatRupiah(r.estimated_list_total)}
      </p>
      <div class="form-grid">
        <div class="form-group">
          <label>Status Pengajuan</label>
          <select class="select" id="b2bAdminStatus">
            ${statuses.map((s) => `<option value="${s}" ${r.status === s ? "selected" : ""}>${s}</option>`).join("")}
          </select>
        </div>
        <div class="form-group">
          <label>Total Harga Penawaran (Rp)</label>
          <input class="input" type="number" min="0" id="b2bAdminTotal" value="${suggestedTotal}" />
        </div>
      </div>
      <div class="form-group">
        <label>Catatan Penawaran / Operasional Admin</label>
        <textarea class="textarea" id="b2bAdminNotes" rows="3">${escapeHtml(r.admin_notes || "")}</textarea>
      </div>
      <button class="btn btn-primary" type="submit" style="width:100%;">Simpan Perubahan B2B</button>
    </form>
  `
  );

  document.getElementById("b2bUpdateForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await apiFetch(`/api/admin/b2b/${reqId}`, {
        method: "PATCH",
        body: JSON.stringify({
          status: document.getElementById("b2bAdminStatus").value,
          quoted_total: Number(document.getElementById("b2bAdminTotal").value),
          admin_notes: document.getElementById("b2bAdminNotes").value,
        }),
      });
      closeModal();
      showToast("Pengajuan B2B berhasil diperbarui.");
      await loadAllAdminData();
    } catch (err) {
      showToast(err.message, true);
    }
  });
};

window.openProductFormModal = function (productId = null) {
  const existing = productId ? adminState.products.find((p) => p.id === productId) : null;
  const n = existing?.nutrition || {
    serving_size: "180 g (1 porsi saji)",
    energy_kcal: 280,
    protein_g: 9.5,
    carbs_g: 50,
    fat_g: 3.5,
    fiber_g: 4.5,
    spirulina_mg: 1100,
    iron_mg: 3.5,
  };

  openModal(
    existing ? `Edit Produk (${existing.sku})` : "Tambah Produk Spirice Baru",
    `
    <form id="productCrudForm">
      <div class="form-grid">
        <div class="form-group">
          <label>SKU</label>
          <input class="input" id="pfSku" required ${existing ? "disabled" : ""} value="${escapeHtml(existing?.sku || "")}" placeholder="SPR-NEW-180" />
        </div>
        <div class="form-group">
          <label>Kategori</label>
          <select class="select" id="pfCat">
            ${["Single Pack", "Bundling", "Pantry Pack"]
              .map((c) => `<option value="${c}" ${existing?.category === c ? "selected" : ""}>${c}</option>`)
              .join("")}
          </select>
        </div>
        <div class="form-group full">
          <label>Nama Produk</label>
          <input class="input" id="pfName" required value="${escapeHtml(existing?.name || "")}" />
        </div>
        <div class="form-group full">
          <label>Tagline Singkat</label>
          <input class="input" id="pfTagline" required value="${escapeHtml(existing?.tagline || "")}" />
        </div>
        <div class="form-group">
          <label>Harga (Rp)</label>
          <input class="input" type="number" min="1000" id="pfPrice" required value="${existing?.price || 20000}" />
        </div>
        <div class="form-group">
          <label>Berat Bersih (g)</label>
          <input class="input" type="number" min="10" id="pfWeight" required value="${existing?.weight_grams || 180}" />
        </div>
        <div class="form-group">
          <label>Target Buffer Stok (pcs)</label>
          <input class="input" type="number" min="0" id="pfBuffer" required value="${existing?.target_buffer_stock ?? 20}" />
        </div>
        <div class="form-group">
          <label>Kapasitas Produksi / Hari</label>
          <input class="input" type="number" min="1" id="pfCap" required value="${existing?.daily_production_capacity ?? 150}" />
        </div>
        <div class="form-group full">
          <label>Deskripsi</label>
          <textarea class="textarea" id="pfDesc" rows="2" required>${escapeHtml(existing?.description || "")}</textarea>
        </div>
        <div class="form-group full">
          <label>Komposisi</label>
          <textarea class="textarea" id="pfComp" rows="2" required>${escapeHtml(existing?.composition || "")}</textarea>
        </div>
        <div class="form-group">
          <label>Energi (kkal)</label>
          <input class="input" type="number" step="0.1" id="pfKcal" required value="${n.energy_kcal}" />
        </div>
        <div class="form-group">
          <label>Protein (g)</label>
          <input class="input" type="number" step="0.1" id="pfProt" required value="${n.protein_g}" />
        </div>
        <div class="form-group full">
          <label>Cara Penyajian</label>
          <textarea class="textarea" id="pfServ" rows="2" required>${escapeHtml(existing?.serving_instructions || "Seduh dengan 200 ml air panas selama 3-4 menit.")}</textarea>
        </div>
        <div class="form-group full">
          <label>Petunjuk Penyimpanan</label>
          <input class="input" id="pfStor" required value="${escapeHtml(existing?.storage_instructions || "Simpan di tempat sejuk dan kering.")}" />
        </div>
      </div>
      <button class="btn btn-primary" type="submit" style="width:100%;">Simpan Produk</button>
    </form>
  `
  );

  document.getElementById("productCrudForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const nutrition = {
      ...n,
      energy_kcal: Number(document.getElementById("pfKcal").value),
      protein_g: Number(document.getElementById("pfProt").value),
    };
    const payload = {
      name: document.getElementById("pfName").value,
      category: document.getElementById("pfCat").value,
      tagline: document.getElementById("pfTagline").value,
      description: document.getElementById("pfDesc").value,
      price: Number(document.getElementById("pfPrice").value),
      weight_grams: Number(document.getElementById("pfWeight").value),
      composition: document.getElementById("pfComp").value,
      nutrition,
      serving_instructions: document.getElementById("pfServ").value,
      storage_instructions: document.getElementById("pfStor").value,
      target_buffer_stock: Number(document.getElementById("pfBuffer").value),
      daily_production_capacity: Number(document.getElementById("pfCap").value),
    };

    try {
      if (existing) {
        await apiFetch(`/api/admin/products/${existing.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch("/api/admin/products", {
          method: "POST",
          body: JSON.stringify({ ...payload, sku: document.getElementById("pfSku").value }),
        });
      }
      closeModal();
      showToast("Data produk berhasil disimpan.");
      await loadAllAdminData();
    } catch (err) {
      showToast(err.message, true);
    }
  });
};

window.archiveProduct = async function (productId) {
  try {
    const res = await apiFetch(`/api/admin/products/${productId}`, { method: "DELETE" });
    showToast(res.message || "Produk diperbarui.");
    await loadAllAdminData();
  } catch (err) {
    showToast(err.message, true);
  }
};

/* Init & Auth Lifecycle */
async function enterDashboard() {
  try {
    const me = await apiFetch("/api/admin/me");
    adminState.user = me.user;
    document.getElementById("adminUserLabel").textContent = `${me.user.name} (${me.user.role})`;
    document.getElementById("adminLoginView").style.display = "none";
    document.getElementById("adminAppView").style.display = "grid";
    await loadAllAdminData();
  } catch {
    handleUnauthorized();
  }
}

document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("closeAdminModal").addEventListener("click", closeModal);
  document.getElementById("adminModalBackdrop").addEventListener("click", (e) => {
    if (e.target.id === "adminModalBackdrop") closeModal();
  });

  document.querySelectorAll(".admin-nav-btn[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  document.getElementById("refreshAdminBtn").addEventListener("click", async () => {
    await loadAllAdminData();
    showToast("Data dashboard diperbarui.");
  });

  document.getElementById("exportCsvBtn").addEventListener("click", async () => {
    try {
      const res = await fetch("/api/admin/reports/csv", {
        headers: { Authorization: `Bearer ${adminState.token}` },
      });
      if (!res.ok) throw new Error("Gagal mengekspor CSV.");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "spirice-demand-production-report.csv";
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      showToast(err.message, true);
    }
  });

  document.getElementById("adminLoginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: document.getElementById("loginEmail").value,
          password: document.getElementById("loginPassword").value,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Login gagal.");
      adminState.token = data.token;
      localStorage.setItem("spirice_admin_token", data.token);
      await enterDashboard();
      showToast("Selamat datang di Spirice Admin Hub!");
    } catch (err) {
      showToast(err.message, true);
    }
  });

  document.getElementById("adminLogoutBtn").addEventListener("click", async () => {
    try {
      await fetch("/api/admin/logout", {
        method: "POST",
        headers: { Authorization: `Bearer ${adminState.token}` },
      });
    } finally {
      handleUnauthorized();
    }
  });

  if (adminState.token) {
    enterDashboard();
  }
});
