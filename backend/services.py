"""Core business services for Spirice Hub (FEFO, B2C, B2B, Production Planning)."""

from __future__ import annotations

import json
import math
import re
import secrets
import sqlite3
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from .database import db_transaction, get_connection, verify_password
from .schemas import (
    B2BAdminUpdate,
    B2BCreateRequest,
    B2CCheckoutRequest,
    B2CStatusUpdate,
    ContactCreateRequest,
    ProductCreate,
    ProductUpdate,
    StockInRequest,
    StockOutRequest,
)

SHIPPING_FEES = {
    "Ambil di Hub Kampus": 0,
    "Reguler": 8000,
    "Instant": 18000,
}

OPEN_B2C_STATUSES = ("Menunggu Konfirmasi", "Diproses")
COMPLETED_B2C_STATUSES = ("Dikirim", "Selesai")
ACTIVE_B2B_DEMAND_STATUSES = ("Disetujui",)
PIPELINE_B2B_STATUSES = ("Diajukan", "Ditinjau", "Penawaran Dikirim")


class DomainError(Exception):
    """Business rule or validation error mapped to an HTTP status code."""

    def __init__(self, message: str, status_code: int = 400) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code


def _now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _today_iso() -> str:
    return date.today().isoformat()


def _days_until(date_iso: str) -> int:
    target = date.fromisoformat(date_iso)
    return (target - date.today()).days


def _slugify(value: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")
    return slug or f"spirice-{secrets.token_hex(3)}"


def _batch_fefo_status(qty_remaining: int, expiry_date: str) -> tuple[str, int]:
    days_left = _days_until(expiry_date)
    if qty_remaining <= 0:
        return "Habis", days_left
    if days_left <= 0:
        return "Kedaluwarsa", days_left
    if days_left <= 14:
        return "Prioritas FEFO", days_left
    return "Aman", days_left


def _row_to_product(conn: sqlite3.Connection, row: sqlite3.Row) -> dict[str, Any]:
    today = _today_iso()
    stock_row = conn.execute(
        """
        SELECT
            COALESCE(SUM(CASE WHEN expiry_date > ? THEN qty_remaining ELSE 0 END), 0) AS physical_sellable,
            COALESCE(SUM(CASE WHEN expiry_date > ? THEN MAX(qty_remaining - qty_allocated, 0) ELSE 0 END), 0) AS available_to_sell,
            COALESCE(SUM(CASE WHEN expiry_date > ? THEN qty_allocated ELSE 0 END), 0) AS allocated_stock,
            COALESCE(SUM(CASE WHEN expiry_date <= ? THEN qty_remaining ELSE 0 END), 0) AS expired_stock,
            MIN(CASE WHEN expiry_date > ? AND (qty_remaining - qty_allocated) > 0 THEN expiry_date END) AS earliest_expiry
        FROM inventory_batches
        WHERE product_id = ?
        """,
        (today, today, today, today, today, row["id"]),
    ).fetchone()

    return {
        "id": row["id"],
        "sku": row["sku"],
        "slug": row["slug"],
        "name": row["name"],
        "category": row["category"],
        "tagline": row["tagline"],
        "description": row["description"],
        "price": row["price"],
        "weight_grams": row["weight_grams"],
        "composition": row["composition"],
        "nutrition": json.loads(row["nutrition_json"]),
        "serving_instructions": row["serving_instructions"],
        "storage_instructions": row["storage_instructions"],
        "target_buffer_stock": row["target_buffer_stock"],
        "daily_production_capacity": row["daily_production_capacity"],
        "badge_color": row["badge_color"],
        "is_featured": bool(row["is_featured"]),
        "is_active": bool(row["is_active"]),
        "physical_sellable": int(stock_row["physical_sellable"]),
        "available_to_sell": int(stock_row["available_to_sell"]),
        "allocated_stock": int(stock_row["allocated_stock"]),
        "expired_stock": int(stock_row["expired_stock"]),
        "earliest_expiry": stock_row["earliest_expiry"],
        "created_at": row["created_at"],
    }


def list_products(
    db_path: Path | None = None,
    include_inactive: bool = False,
    category: str | None = None,
    search: str | None = None,
) -> list[dict[str, Any]]:
    conn = get_connection(db_path)
    try:
        clauses: list[str] = []
        params: list[Any] = []
        if not include_inactive:
            clauses.append("is_active = 1")
        if category and category != "Semua":
            clauses.append("category = ?")
            params.append(category)
        if search:
            clauses.append("(LOWER(name) LIKE ? OR LOWER(tagline) LIKE ? OR LOWER(sku) LIKE ?)")
            term = f"%{search.strip().lower()}%"
            params.extend([term, term, term])

        where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        rows = conn.execute(
            f"SELECT * FROM products {where_sql} ORDER BY is_featured DESC, id ASC",
            params,
        ).fetchall()
        return [_row_to_product(conn, r) for r in rows]
    finally:
        conn.close()


def get_product(product_id: int, db_path: Path | None = None) -> dict[str, Any]:
    conn = get_connection(db_path)
    try:
        row = conn.execute("SELECT * FROM products WHERE id = ?", (product_id,)).fetchone()
        if not row:
            raise DomainError("Produk tidak ditemukan.", 404)
        return _row_to_product(conn, row)
    finally:
        conn.close()


def create_product(payload: ProductCreate, db_path: Path | None = None) -> dict[str, Any]:
    with db_transaction(db_path) as conn:
        dup = conn.execute(
            "SELECT id FROM products WHERE sku = ?", (payload.sku.strip().upper(),)
        ).fetchone()
        if dup:
            raise DomainError("SKU produk sudah terdaftar.", 409)

        base_slug = _slugify(payload.name)
        slug = base_slug
        idx = 2
        while conn.execute("SELECT id FROM products WHERE slug = ?", (slug,)).fetchone():
            slug = f"{base_slug}-{idx}"
            idx += 1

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
                payload.sku.strip().upper(),
                slug,
                payload.name.strip(),
                payload.category,
                payload.tagline.strip(),
                payload.description.strip(),
                payload.price,
                payload.weight_grams,
                payload.composition.strip(),
                payload.nutrition.model_dump_json(),
                payload.serving_instructions.strip(),
                payload.storage_instructions.strip(),
                payload.target_buffer_stock,
                payload.daily_production_capacity,
                payload.badge_color,
                1 if payload.is_featured else 0,
                _now_iso(),
            ),
        )
        row = conn.execute("SELECT * FROM products WHERE id = ?", (cur.lastrowid,)).fetchone()
        return _row_to_product(conn, row)


def update_product(
    product_id: int, payload: ProductUpdate, db_path: Path | None = None
) -> dict[str, Any]:
    with db_transaction(db_path) as conn:
        existing = conn.execute("SELECT * FROM products WHERE id = ?", (product_id,)).fetchone()
        if not existing:
            raise DomainError("Produk tidak ditemukan.", 404)

        updates: list[str] = []
        params: list[Any] = []
        data = payload.model_dump(exclude_unset=True)
        for key, value in data.items():
            if key == "nutrition" and value is not None:
                updates.append("nutrition_json = ?")
                params.append(json.dumps(value))
            elif key in ("is_featured", "is_active") and value is not None:
                updates.append(f"{key} = ?")
                params.append(1 if value else 0)
            else:
                updates.append(f"{key} = ?")
                params.append(value.strip() if isinstance(value, str) else value)

        if updates:
            params.append(product_id)
            conn.execute(
                f"UPDATE products SET {', '.join(updates)} WHERE id = ?", params
            )

        row = conn.execute("SELECT * FROM products WHERE id = ?", (product_id,)).fetchone()
        return _row_to_product(conn, row)


def delete_product(product_id: int, db_path: Path | None = None) -> dict[str, str]:
    with db_transaction(db_path) as conn:
        existing = conn.execute("SELECT * FROM products WHERE id = ?", (product_id,)).fetchone()
        if not existing:
            raise DomainError("Produk tidak ditemukan.", 404)
        used = conn.execute(
            "SELECT COUNT(*) FROM b2c_order_items WHERE product_id = ?", (product_id,)
        ).fetchone()[0]
        used_b2b = conn.execute(
            "SELECT COUNT(*) FROM b2b_request_items WHERE product_id = ?", (product_id,)
        ).fetchone()[0]
        if used > 0 or used_b2b > 0:
            conn.execute("UPDATE products SET is_active = 0 WHERE id = ?", (product_id,))
            return {"message": "Produk diarsipkan karena sudah memiliki histori transaksi."}
        conn.execute("DELETE FROM products WHERE id = ?", (product_id,))
        return {"message": "Produk berhasil dihapus."}


def _allocate_fefo_batches(
    conn: sqlite3.Connection,
    order_type: str,
    order_id: int,
    product_id: int,
    qty_needed: int,
    allow_partial: bool = False,
) -> int:
    """Reserve non-expired stock in strict FEFO order (earliest expiry first)."""
    today = _today_iso()
    batches = conn.execute(
        """
        SELECT id, batch_code, qty_remaining, qty_allocated, expiry_date
        FROM inventory_batches
        WHERE product_id = ? AND expiry_date > ? AND (qty_remaining - qty_allocated) > 0
        ORDER BY expiry_date ASC, id ASC
        """,
        (product_id, today),
    ).fetchall()

    total_free = sum(b["qty_remaining"] - b["qty_allocated"] for b in batches)
    if not allow_partial and total_free < qty_needed:
        raise DomainError(
            f"Stok tersedia tidak mencukupi (tersedia {total_free}, diminta {qty_needed}).",
            409,
        )

    remaining_to_allocate = min(qty_needed, total_free) if allow_partial else qty_needed
    allocated_sum = 0
    now = _now_iso()

    for b in batches:
        if remaining_to_allocate <= 0:
            break
        free = b["qty_remaining"] - b["qty_allocated"]
        take = min(free, remaining_to_allocate)
        if take <= 0:
            continue
        conn.execute(
            "UPDATE inventory_batches SET qty_allocated = qty_allocated + ? WHERE id = ?",
            (take, b["id"]),
        )
        conn.execute(
            """
            INSERT INTO batch_allocations (
                order_type, order_id, batch_id, product_id, qty, allocation_status, created_at
            ) VALUES (?, ?, ?, ?, ?, 'RESERVED', ?)
            """,
            (order_type, order_id, b["id"], product_id, take, now),
        )
        remaining_to_allocate -= take
        allocated_sum += take

    return allocated_sum


def _deduct_reserved_allocations(
    conn: sqlite3.Connection,
    order_type: str,
    order_id: int,
    reference_code: str,
    reason: str,
) -> None:
    """Finalize physical stock deduction for RESERVED batch allocations."""
    allocs = conn.execute(
        """
        SELECT id, batch_id, product_id, qty
        FROM batch_allocations
        WHERE order_type = ? AND order_id = ? AND allocation_status = 'RESERVED'
        """,
        (order_type, order_id),
    ).fetchall()

    now = _now_iso()
    for a in allocs:
        conn.execute(
            """
            UPDATE inventory_batches
            SET qty_remaining = MAX(qty_remaining - ?, 0),
                qty_allocated = MAX(qty_allocated - ?, 0)
            WHERE id = ?
            """,
            (a["qty"], a["qty"], a["batch_id"]),
        )
        conn.execute(
            "UPDATE batch_allocations SET allocation_status = 'DEDUCTED' WHERE id = ?",
            (a["id"],),
        )
        conn.execute(
            """
            INSERT INTO stock_movements (
                product_id, batch_id, movement_type, qty, reason, reference_code, created_at
            ) VALUES (?, ?, 'OUT', ?, ?, ?, ?)
            """,
            (a["product_id"], a["batch_id"], a["qty"], reason, reference_code, now),
        )


def _release_reserved_allocations(
    conn: sqlite3.Connection,
    order_type: str,
    order_id: int,
    reference_code: str,
    restore_deducted: bool = False,
) -> None:
    """Release reserved stock (or restore deducted stock on cancellation)."""
    allocs = conn.execute(
        """
        SELECT id, batch_id, product_id, qty, allocation_status
        FROM batch_allocations
        WHERE order_type = ? AND order_id = ? AND allocation_status IN ('RESERVED', 'DEDUCTED')
        """,
        (order_type, order_id),
    ).fetchall()

    now = _now_iso()
    for a in allocs:
        if a["allocation_status"] == "RESERVED":
            conn.execute(
                "UPDATE inventory_batches SET qty_allocated = MAX(qty_allocated - ?, 0) WHERE id = ?",
                (a["qty"], a["batch_id"]),
            )
            conn.execute(
                "UPDATE batch_allocations SET allocation_status = 'RELEASED' WHERE id = ?",
                (a["id"],),
            )
        elif a["allocation_status"] == "DEDUCTED" and restore_deducted:
            conn.execute(
                "UPDATE inventory_batches SET qty_remaining = qty_remaining + ? WHERE id = ?",
                (a["qty"], a["batch_id"]),
            )
            conn.execute(
                "UPDATE batch_allocations SET allocation_status = 'RELEASED' WHERE id = ?",
                (a["id"],),
            )
            conn.execute(
                """
                INSERT INTO stock_movements (
                    product_id, batch_id, movement_type, qty, reason, reference_code, created_at
                ) VALUES (?, ?, 'RETURN', ?, 'Pembatalan pesanan setelah pengurangan stok', ?, ?)
                """,
                (a["product_id"], a["batch_id"], a["qty"], reference_code, now),
            )


def create_b2c_order(
    payload: B2CCheckoutRequest, db_path: Path | None = None
) -> dict[str, Any]:
    """Create a B2C order and atomically reserve stock using FEFO."""
    with db_transaction(db_path) as conn:
        merged_qty: dict[int, int] = {}
        for item in payload.items:
            merged_qty[item.product_id] = merged_qty.get(item.product_id, 0) + item.qty

        product_map: dict[int, sqlite3.Row] = {}
        subtotal = 0
        for pid, qty in merged_qty.items():
            prod = conn.execute(
                "SELECT * FROM products WHERE id = ? AND is_active = 1", (pid,)
            ).fetchone()
            if not prod:
                raise DomainError(f"Produk ID {pid} tidak tersedia.", 404)
            product_map[pid] = prod
            subtotal += prod["price"] * qty

        shipping_cost = SHIPPING_FEES[payload.shipping_method]
        total_amount = subtotal + shipping_cost
        now = _now_iso()
        order_code = (
            f"SPR-{datetime.now(timezone.utc).strftime('%Y%m%d')}-"
            f"{secrets.token_hex(2).upper()}"
        )
        payment_status = "Menunggu Pembayaran" if payload.payment_method != "COD" else "Menunggu Pembayaran"

        cur = conn.execute(
            """
            INSERT INTO b2c_orders (
                order_code, customer_name, customer_phone, customer_email,
                shipping_address, shipping_method, shipping_cost, payment_method,
                payment_status, status, subtotal, total_amount, notes, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Menunggu Konfirmasi', ?, ?, ?, ?, ?)
            """,
            (
                order_code,
                payload.customer_name.strip(),
                payload.customer_phone.strip(),
                payload.customer_email.strip(),
                payload.shipping_address.strip(),
                payload.shipping_method,
                shipping_cost,
                payload.payment_method,
                payment_status,
                subtotal,
                total_amount,
                payload.notes.strip(),
                now,
                now,
            ),
        )
        order_id = cur.lastrowid

        for pid, qty in merged_qty.items():
            prod = product_map[pid]
            conn.execute(
                """
                INSERT INTO b2c_order_items (
                    order_id, product_id, product_name, unit_price, qty, line_total
                ) VALUES (?, ?, ?, ?, ?, ?)
                """,
                (order_id, pid, prod["name"], prod["price"], qty, prod["price"] * qty),
            )
            try:
                _allocate_fefo_batches(conn, "B2C", order_id, pid, qty, allow_partial=False)
            except DomainError as exc:
                raise DomainError(f"{prod['name']}: {exc.message}", exc.status_code) from exc

        return _get_b2c_order_by_id(conn, order_id)


def _get_b2c_order_by_id(conn: sqlite3.Connection, order_id: int) -> dict[str, Any]:
    order = conn.execute("SELECT * FROM b2c_orders WHERE id = ?", (order_id,)).fetchone()
    if not order:
        raise DomainError("Pesanan tidak ditemukan.", 404)
    items = conn.execute(
        "SELECT * FROM b2c_order_items WHERE order_id = ? ORDER BY id ASC", (order_id,)
    ).fetchall()
    allocs = conn.execute(
        """
        SELECT ba.qty, ba.allocation_status, ib.batch_code, ib.expiry_date, p.name AS product_name
        FROM batch_allocations ba
        JOIN inventory_batches ib ON ib.id = ba.batch_id
        JOIN products p ON p.id = ba.product_id
        WHERE ba.order_type = 'B2C' AND ba.order_id = ?
        ORDER BY ib.expiry_date ASC
        """,
        (order_id,),
    ).fetchall()
    return {
        **dict(order),
        "items": [dict(i) for i in items],
        "batch_allocations": [dict(a) for a in allocs],
    }


def track_b2c_order(order_code: str, db_path: Path | None = None) -> dict[str, Any]:
    conn = get_connection(db_path)
    try:
        row = conn.execute(
            "SELECT id FROM b2c_orders WHERE UPPER(order_code) = ?",
            (order_code.strip().upper(),),
        ).fetchone()
        if not row:
            raise DomainError("Kode pesanan tidak ditemukan.", 404)
        return _get_b2c_order_by_id(conn, row["id"])
    finally:
        conn.close()


def list_b2c_orders(
    status: str | None = None, db_path: Path | None = None
) -> list[dict[str, Any]]:
    conn = get_connection(db_path)
    try:
        if status and status != "Semua":
            rows = conn.execute(
                "SELECT id FROM b2c_orders WHERE status = ? ORDER BY created_at DESC, id DESC",
                (status,),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT id FROM b2c_orders ORDER BY created_at DESC, id DESC"
            ).fetchall()
        return [_get_b2c_order_by_id(conn, r["id"]) for r in rows]
    finally:
        conn.close()


def update_b2c_order_status(
    order_id: int, payload: B2CStatusUpdate, db_path: Path | None = None
) -> dict[str, Any]:
    with db_transaction(db_path) as conn:
        order = conn.execute("SELECT * FROM b2c_orders WHERE id = ?", (order_id,)).fetchone()
        if not order:
            raise DomainError("Pesanan tidak ditemukan.", 404)

        old_status = order["status"]
        new_status = payload.status
        if old_status == "Dibatalkan" and new_status != "Dibatalkan":
            raise DomainError("Pesanan yang sudah dibatalkan tidak dapat diaktifkan ulang.", 409)

        if new_status in COMPLETED_B2C_STATUSES:
            _deduct_reserved_allocations(
                conn,
                "B2C",
                order_id,
                order["order_code"],
                f"Pengiriman pesanan B2C ({new_status})",
            )
            payment_status = payload.payment_status or (
                "Lunas" if new_status == "Selesai" else order["payment_status"]
            )
        elif new_status == "Dibatalkan":
            _release_reserved_allocations(
                conn,
                "B2C",
                order_id,
                order["order_code"],
                restore_deducted=True,
            )
            payment_status = payload.payment_status or "Dibatalkan"
        else:
            payment_status = payload.payment_status or order["payment_status"]

        conn.execute(
            """
            UPDATE b2c_orders
            SET status = ?, payment_status = ?, updated_at = ?
            WHERE id = ?
            """,
            (new_status, payment_status, _now_iso(), order_id),
        )
        return _get_b2c_order_by_id(conn, order_id)


def create_b2b_request(
    payload: B2BCreateRequest, db_path: Path | None = None
) -> dict[str, Any]:
    with db_transaction(db_path) as conn:
        if payload.needed_date < _today_iso():
            raise DomainError("Tanggal kebutuhan tidak boleh di masa lalu.", 400)

        merged_qty: dict[int, int] = {}
        for item in payload.items:
            merged_qty[item.product_id] = merged_qty.get(item.product_id, 0) + item.qty

        product_map: dict[int, sqlite3.Row] = {}
        for pid in merged_qty:
            prod = conn.execute(
                "SELECT * FROM products WHERE id = ? AND is_active = 1", (pid,)
            ).fetchone()
            if not prod:
                raise DomainError(f"Produk ID {pid} tidak tersedia.", 404)
            product_map[pid] = prod

        now = _now_iso()
        request_code = (
            f"B2B-{datetime.now(timezone.utc).strftime('%Y%m%d')}-"
            f"{secrets.token_hex(2).upper()}"
        )
        cur = conn.execute(
            """
            INSERT INTO b2b_requests (
                request_code, organization_name, organization_type, pic_name,
                pic_phone, pic_email, delivery_location, needed_date, notes,
                status, quoted_total, admin_notes, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Diajukan', NULL, '', ?, ?)
            """,
            (
                request_code,
                payload.organization_name.strip(),
                payload.organization_type,
                payload.pic_name.strip(),
                payload.pic_phone.strip(),
                payload.pic_email.strip(),
                payload.delivery_location.strip(),
                payload.needed_date,
                payload.notes.strip(),
                now,
                now,
            ),
        )
        req_id = cur.lastrowid

        for pid, qty in merged_qty.items():
            prod = product_map[pid]
            conn.execute(
                """
                INSERT INTO b2b_request_items (
                    request_id, product_id, product_name, qty, unit_list_price, quoted_unit_price
                ) VALUES (?, ?, ?, ?, ?, NULL)
                """,
                (req_id, pid, prod["name"], qty, prod["price"]),
            )

        return _get_b2b_by_id(conn, req_id)


def _get_b2b_by_id(conn: sqlite3.Connection, req_id: int) -> dict[str, Any]:
    req = conn.execute("SELECT * FROM b2b_requests WHERE id = ?", (req_id,)).fetchone()
    if not req:
        raise DomainError("Pengajuan B2B tidak ditemukan.", 404)
    items = conn.execute(
        "SELECT * FROM b2b_request_items WHERE request_id = ? ORDER BY id ASC", (req_id,)
    ).fetchall()
    total_qty = sum(i["qty"] for i in items)
    estimated_list_total = sum(i["qty"] * i["unit_list_price"] for i in items)
    return {
        **dict(req),
        "total_qty": total_qty,
        "estimated_list_total": estimated_list_total,
        "items": [dict(i) for i in items],
    }


def track_b2b_request(request_code: str, db_path: Path | None = None) -> dict[str, Any]:
    conn = get_connection(db_path)
    try:
        row = conn.execute(
            "SELECT id FROM b2b_requests WHERE UPPER(request_code) = ?",
            (request_code.strip().upper(),),
        ).fetchone()
        if not row:
            raise DomainError("Kode pengajuan B2B tidak ditemukan.", 404)
        return _get_b2b_by_id(conn, row["id"])
    finally:
        conn.close()


def list_b2b_requests(
    status: str | None = None, db_path: Path | None = None
) -> list[dict[str, Any]]:
    conn = get_connection(db_path)
    try:
        if status and status != "Semua":
            rows = conn.execute(
                "SELECT id FROM b2b_requests WHERE status = ? ORDER BY created_at DESC, id DESC",
                (status,),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT id FROM b2b_requests ORDER BY created_at DESC, id DESC"
            ).fetchall()
        return [_get_b2b_by_id(conn, r["id"]) for r in rows]
    finally:
        conn.close()


def update_b2b_request(
    req_id: int, payload: B2BAdminUpdate, db_path: Path | None = None
) -> dict[str, Any]:
    with db_transaction(db_path) as conn:
        req = conn.execute("SELECT * FROM b2b_requests WHERE id = ?", (req_id,)).fetchone()
        if not req:
            raise DomainError("Pengajuan B2B tidak ditemukan.", 404)

        if payload.item_quotes:
            for iq in payload.item_quotes:
                conn.execute(
                    """
                    UPDATE b2b_request_items
                    SET quoted_unit_price = ?
                    WHERE id = ? AND request_id = ?
                    """,
                    (iq.quoted_unit_price, iq.item_id, req_id),
                )

        items = conn.execute(
            "SELECT * FROM b2b_request_items WHERE request_id = ?", (req_id,)
        ).fetchall()

        quoted_total = payload.quoted_total
        if quoted_total is None and any(i["quoted_unit_price"] is not None for i in items):
            quoted_total = sum(
                i["qty"] * (i["quoted_unit_price"] or i["unit_list_price"]) for i in items
            )

        if payload.status == "Dipenuhi" and req["status"] != "Dipenuhi":
            # Fulfill from non-expired FEFO batches (free stock)
            for item in items:
                allocated = _allocate_fefo_batches(
                    conn,
                    "B2B",
                    req_id,
                    item["product_id"],
                    item["qty"],
                    allow_partial=False,
                )
                if allocated < item["qty"]:
                    raise DomainError("Stok belum cukup untuk memenuhi pengajuan B2B ini.", 409)
            _deduct_reserved_allocations(
                conn,
                "B2B",
                req_id,
                req["request_code"],
                f"Pemenuhan pesanan grosir B2B ({req['organization_name']})",
            )

        conn.execute(
            """
            UPDATE b2b_requests
            SET status = ?,
                quoted_total = COALESCE(?, quoted_total),
                admin_notes = ?,
                updated_at = ?
            WHERE id = ?
            """,
            (
                payload.status,
                quoted_total,
                payload.admin_notes.strip(),
                _now_iso(),
                req_id,
            ),
        )
        return _get_b2b_by_id(conn, req_id)


def list_inventory_batches(
    product_id: int | None = None, db_path: Path | None = None
) -> list[dict[str, Any]]:
    conn = get_connection(db_path)
    try:
        where = "WHERE ib.product_id = ?" if product_id else ""
        params = (product_id,) if product_id else ()
        rows = conn.execute(
            f"""
            SELECT ib.*, p.sku, p.name AS product_name
            FROM inventory_batches ib
            JOIN products p ON p.id = ib.product_id
            {where}
            ORDER BY ib.expiry_date ASC, ib.id ASC
            """,
            params,
        ).fetchall()

        result = []
        for r in rows:
            status_label, days_left = _batch_fefo_status(r["qty_remaining"], r["expiry_date"])
            result.append(
                {
                    **dict(r),
                    "available_to_sell": max(0, r["qty_remaining"] - r["qty_allocated"]),
                    "fefo_status": status_label,
                    "days_to_expiry": days_left,
                }
            )
        return result
    finally:
        conn.close()


def record_stock_in(payload: StockInRequest, db_path: Path | None = None) -> dict[str, Any]:
    if payload.expiry_date <= payload.produced_date:
        raise DomainError("Tanggal kedaluwarsa harus lebih besar dari tanggal produksi.", 400)

    with db_transaction(db_path) as conn:
        prod = conn.execute(
            "SELECT id, name FROM products WHERE id = ?", (payload.product_id,)
        ).fetchone()
        if not prod:
            raise DomainError("Produk tidak ditemukan.", 404)

        code = payload.batch_code.strip().upper()
        dup = conn.execute(
            "SELECT id FROM inventory_batches WHERE batch_code = ?", (code,)
        ).fetchone()
        if dup:
            raise DomainError("Kode batch sudah terdaftar.", 409)

        now = _now_iso()
        cur = conn.execute(
            """
            INSERT INTO inventory_batches (
                product_id, batch_code, qty_initial, qty_remaining, qty_allocated,
                produced_date, expiry_date, notes, created_at
            ) VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?)
            """,
            (
                payload.product_id,
                code,
                payload.qty,
                payload.qty,
                payload.produced_date,
                payload.expiry_date,
                payload.notes.strip(),
                now,
            ),
        )
        batch_id = cur.lastrowid
        conn.execute(
            """
            INSERT INTO stock_movements (
                product_id, batch_id, movement_type, qty, reason, reference_code, created_at
            ) VALUES (?, ?, 'IN', ?, ?, ?, ?)
            """,
            (
                payload.product_id,
                batch_id,
                payload.qty,
                payload.notes.strip() or "Stok masuk / hasil produksi",
                code,
                now,
            ),
        )
        row = conn.execute(
            """
            SELECT ib.*, p.sku, p.name AS product_name
            FROM inventory_batches ib
            JOIN products p ON p.id = ib.product_id
            WHERE ib.id = ?
            """,
            (batch_id,),
        ).fetchone()
        status_label, days_left = _batch_fefo_status(row["qty_remaining"], row["expiry_date"])
        return {
            **dict(row),
            "available_to_sell": row["qty_remaining"] - row["qty_allocated"],
            "fefo_status": status_label,
            "days_to_expiry": days_left,
        }


def record_stock_out(payload: StockOutRequest, db_path: Path | None = None) -> dict[str, Any]:
    with db_transaction(db_path) as conn:
        batch = conn.execute(
            "SELECT * FROM inventory_batches WHERE id = ?", (payload.batch_id,)
        ).fetchone()
        if not batch:
            raise DomainError("Batch inventaris tidak ditemukan.", 404)

        unallocated = batch["qty_remaining"] - batch["qty_allocated"]
        if payload.qty > unallocated:
            raise DomainError(
                f"Jumlah melebihi stok bebas di batch ini (tersedia bebas: {unallocated}).",
                409,
            )

        conn.execute(
            "UPDATE inventory_batches SET qty_remaining = qty_remaining - ? WHERE id = ?",
            (payload.qty, batch["id"]),
        )
        conn.execute(
            """
            INSERT INTO stock_movements (
                product_id, batch_id, movement_type, qty, reason, reference_code, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                batch["product_id"],
                batch["id"],
                payload.movement_type,
                payload.qty,
                payload.reason.strip(),
                batch["batch_code"],
                _now_iso(),
            ),
        )
        updated = conn.execute(
            """
            SELECT ib.*, p.sku, p.name AS product_name
            FROM inventory_batches ib
            JOIN products p ON p.id = ib.product_id
            WHERE ib.id = ?
            """,
            (batch["id"],),
        ).fetchone()
        status_label, days_left = _batch_fefo_status(
            updated["qty_remaining"], updated["expiry_date"]
        )
        return {
            **dict(updated),
            "available_to_sell": max(0, updated["qty_remaining"] - updated["qty_allocated"]),
            "fefo_status": status_label,
            "days_to_expiry": days_left,
        }


def list_stock_movements(
    limit: int = 40, db_path: Path | None = None
) -> list[dict[str, Any]]:
    conn = get_connection(db_path)
    try:
        rows = conn.execute(
            """
            SELECT sm.*, p.name AS product_name, p.sku, ib.batch_code
            FROM stock_movements sm
            JOIN products p ON p.id = sm.product_id
            LEFT JOIN inventory_batches ib ON ib.id = sm.batch_id
            ORDER BY sm.created_at DESC, sm.id DESC
            LIMIT ?
            """,
            (limit,),
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


def compute_production_planning(db_path: Path | None = None) -> dict[str, Any]:
    """Compute transparent demand-based production plan per active SKU.

    Formula (per PRD, preventing double-counting):
      recommended_production = max(0, unfulfilled_orders + target_buffer - effective_usable_stock)
    where:
      - unfulfilled_orders = open B2C orders (not yet shipped) + approved B2B requests (not yet fulfilled)
      - effective_usable_stock = physical non-expired stock minus unallocated stock expiring <= 3 days
    """
    conn = get_connection(db_path)
    try:
        today = _today_iso()
        critical_cutoff = (date.today() + timedelta(days=3)).isoformat()
        soon_cutoff = (date.today() + timedelta(days=14)).isoformat()

        products = conn.execute(
            "SELECT * FROM products WHERE is_active = 1 ORDER BY id ASC"
        ).fetchall()

        items: list[dict[str, Any]] = []
        total_recommended_units = 0
        total_unfulfilled_units = 0
        total_expiring_soon_units = 0

        for p in products:
            pid = p["id"]

            # Historical sold units (completed/shipped B2C + fulfilled B2B)
            sold_b2c = conn.execute(
                """
                SELECT COALESCE(SUM(oi.qty), 0)
                FROM b2c_order_items oi
                JOIN b2c_orders o ON o.id = oi.order_id
                WHERE oi.product_id = ? AND o.status IN ('Dikirim', 'Selesai')
                """,
                (pid,),
            ).fetchone()[0]

            sold_b2b = conn.execute(
                """
                SELECT COALESCE(SUM(bi.qty), 0)
                FROM b2b_request_items bi
                JOIN b2b_requests br ON br.id = bi.request_id
                WHERE bi.product_id = ? AND br.status = 'Dipenuhi'
                """,
                (pid,),
            ).fetchone()[0]

            # Unfulfilled open orders (B2C not yet physically deducted + Approved B2B not yet fulfilled)
            unfulfilled_b2c = conn.execute(
                """
                SELECT COALESCE(SUM(oi.qty), 0)
                FROM b2c_order_items oi
                JOIN b2c_orders o ON o.id = oi.order_id
                WHERE oi.product_id = ? AND o.status IN ('Menunggu Konfirmasi', 'Diproses')
                """,
                (pid,),
            ).fetchone()[0]

            unfulfilled_b2b = conn.execute(
                """
                SELECT COALESCE(SUM(bi.qty), 0)
                FROM b2b_request_items bi
                JOIN b2b_requests br ON br.id = bi.request_id
                WHERE bi.product_id = ? AND br.status = 'Disetujui'
                """,
                (pid,),
            ).fetchone()[0]

            pipeline_b2b = conn.execute(
                """
                SELECT COALESCE(SUM(bi.qty), 0)
                FROM b2b_request_items bi
                JOIN b2b_requests br ON br.id = bi.request_id
                WHERE bi.product_id = ? AND br.status IN ('Diajukan', 'Ditinjau', 'Penawaran Dikirim')
                """,
                (pid,),
            ).fetchone()[0]

            stock_stats = conn.execute(
                """
                SELECT
                    COALESCE(SUM(CASE WHEN expiry_date > ? THEN qty_remaining ELSE 0 END), 0) AS physical_sellable,
                    COALESCE(SUM(CASE WHEN expiry_date > ? THEN qty_allocated ELSE 0 END), 0) AS allocated_stock,
                    COALESCE(SUM(CASE WHEN expiry_date > ? AND expiry_date <= ? THEN MAX(qty_remaining - qty_allocated, 0) ELSE 0 END), 0) AS unallocated_critical,
                    COALESCE(SUM(CASE WHEN expiry_date > ? AND expiry_date <= ? THEN qty_remaining ELSE 0 END), 0) AS expiring_14d
                FROM inventory_batches
                WHERE product_id = ?
                """,
                (today, today, today, critical_cutoff, today, soon_cutoff, pid),
            ).fetchone()

            physical_sellable = int(stock_stats["physical_sellable"])
            allocated_stock = int(stock_stats["allocated_stock"])
            unallocated_critical = int(stock_stats["unallocated_critical"])
            expiring_14d = int(stock_stats["expiring_14d"])
            effective_usable_stock = max(0, physical_sellable - unallocated_critical)

            unfulfilled_total = int(unfulfilled_b2c) + int(unfulfilled_b2b)
            target_buffer = int(p["target_buffer_stock"])
            recommended = max(0, unfulfilled_total + target_buffer - effective_usable_stock)
            capacity = int(p["daily_production_capacity"])
            est_days = round(recommended / capacity, 2) if recommended > 0 else 0.0

            if recommended > capacity:
                priority = "Urgent"
            elif recommended > 0:
                priority = "Perlu Produksi"
            else:
                priority = "Aman"

            total_demand_score = int(sold_b2c) + int(sold_b2b) + unfulfilled_total
            total_recommended_units += recommended
            total_unfulfilled_units += unfulfilled_total
            total_expiring_soon_units += expiring_14d

            items.append(
                {
                    "product_id": pid,
                    "sku": p["sku"],
                    "product_name": p["name"],
                    "category": p["category"],
                    "sold_qty": int(sold_b2c) + int(sold_b2b),
                    "unfulfilled_b2c_qty": int(unfulfilled_b2c),
                    "unfulfilled_b2b_qty": int(unfulfilled_b2b),
                    "unfulfilled_total": unfulfilled_total,
                    "pending_b2b_pipeline_qty": int(pipeline_b2b),
                    "physical_sellable_stock": physical_sellable,
                    "allocated_stock": allocated_stock,
                    "free_sellable_stock": max(0, physical_sellable - allocated_stock),
                    "unallocated_expiring_critical": unallocated_critical,
                    "expiring_14d_stock": expiring_14d,
                    "effective_usable_stock": effective_usable_stock,
                    "target_buffer_stock": target_buffer,
                    "daily_production_capacity": capacity,
                    "recommended_production": recommended,
                    "estimated_production_days": est_days,
                    "priority": priority,
                    "total_demand_score": total_demand_score,
                    "formula_breakdown": (
                        f"max(0, {unfulfilled_total} pesanan + {target_buffer} buffer "
                        f"- {effective_usable_stock} stok efektif) = {recommended}"
                    ),
                }
            )

        items.sort(key=lambda x: (-x["recommended_production"], -x["total_demand_score"]))
        top_demand = sorted(items, key=lambda x: -x["total_demand_score"])[:3]

        return {
            "generated_at": _now_iso(),
            "summary": {
                "total_recommended_units": total_recommended_units,
                "total_unfulfilled_units": total_unfulfilled_units,
                "total_expiring_14d_units": total_expiring_soon_units,
                "skus_needing_production": sum(1 for i in items if i["recommended_production"] > 0),
                "top_demand_products": [
                    {
                        "product_name": t["product_name"],
                        "sku": t["sku"],
                        "total_demand": t["total_demand_score"],
                    }
                    for t in top_demand
                ],
            },
            "items": items,
        }
    finally:
        conn.close()


def get_admin_overview_and_reports(db_path: Path | None = None) -> dict[str, Any]:
    conn = get_connection(db_path)
    try:
        today = _today_iso()
        soon_cutoff = (date.today() + timedelta(days=14)).isoformat()

        b2c_rev = conn.execute(
            "SELECT COALESCE(SUM(total_amount), 0) FROM b2c_orders WHERE status != 'Dibatalkan'"
        ).fetchone()[0]
        b2c_completed_rev = conn.execute(
            "SELECT COALESCE(SUM(total_amount), 0) FROM b2c_orders WHERE status IN ('Dikirim', 'Selesai')"
        ).fetchone()[0]
        b2b_approved_rev = conn.execute(
            """
            SELECT COALESCE(SUM(COALESCE(quoted_total, 0)), 0)
            FROM b2b_requests
            WHERE status IN ('Disetujui', 'Dipenuhi')
            """
        ).fetchone()[0]

        active_b2c_count = conn.execute(
            "SELECT COUNT(*) FROM b2c_orders WHERE status IN ('Menunggu Konfirmasi', 'Diproses', 'Dikirim')"
        ).fetchone()[0]
        pending_b2b_count = conn.execute(
            "SELECT COUNT(*) FROM b2b_requests WHERE status IN ('Diajukan', 'Ditinjau', 'Penawaran Dikirim')"
        ).fetchone()[0]

        stock_totals = conn.execute(
            """
            SELECT
                COALESCE(SUM(CASE WHEN expiry_date > ? THEN qty_remaining ELSE 0 END), 0) AS sellable_units,
                COALESCE(SUM(CASE WHEN expiry_date > ? AND expiry_date <= ? AND qty_remaining > 0 THEN 1 ELSE 0 END), 0) AS expiring_batches,
                COALESCE(SUM(CASE WHEN expiry_date <= ? AND qty_remaining > 0 THEN qty_remaining ELSE 0 END), 0) AS expired_units
            FROM inventory_batches
            """,
            (today, today, soon_cutoff, today),
        ).fetchone()

        write_off_units = conn.execute(
            "SELECT COALESCE(SUM(qty), 0) FROM stock_movements WHERE movement_type = 'WRITE_OFF'"
        ).fetchone()[0]

        unread_messages = conn.execute(
            "SELECT COUNT(*) FROM contact_messages WHERE status = 'Baru'"
        ).fetchone()[0]

        # Product demand breakdown for chart & report
        product_sales = conn.execute(
            """
            SELECT
                p.id, p.sku, p.name, p.price,
                COALESCE((
                    SELECT SUM(oi.qty) FROM b2c_order_items oi
                    JOIN b2c_orders o ON o.id = oi.order_id
                    WHERE oi.product_id = p.id AND o.status != 'Dibatalkan'
                ), 0) AS b2c_units,
                COALESCE((
                    SELECT SUM(bi.qty) FROM b2b_request_items bi
                    JOIN b2b_requests br ON br.id = bi.request_id
                    WHERE bi.product_id = p.id AND br.status IN ('Disetujui', 'Dipenuhi')
                ), 0) AS b2b_units
            FROM products p
            WHERE p.is_active = 1
            ORDER BY (b2c_units + b2b_units) DESC, p.id ASC
            """
        ).fetchall()

        plan = compute_production_planning(db_path)

        return {
            "kpis": {
                "total_b2c_revenue": int(b2c_rev),
                "completed_b2c_revenue": int(b2c_completed_rev),
                "approved_b2b_revenue": int(b2b_approved_rev),
                "combined_revenue": int(b2c_rev) + int(b2b_approved_rev),
                "active_b2c_orders": int(active_b2c_count),
                "pending_b2b_requests": int(pending_b2b_count),
                "total_sellable_stock": int(stock_totals["sellable_units"]),
                "expiring_soon_batches": int(stock_totals["expiring_batches"]),
                "expired_unwritten_units": int(stock_totals["expired_units"]),
                "write_off_units": int(write_off_units),
                "recommended_production_units": plan["summary"]["total_recommended_units"],
                "unread_messages": int(unread_messages),
            },
            "product_demand_report": [dict(r) for r in product_sales],
            "production_summary": plan["summary"],
        }
    finally:
        conn.close()


def create_contact_message(
    payload: ContactCreateRequest, db_path: Path | None = None
) -> dict[str, Any]:
    with db_transaction(db_path) as conn:
        now = _now_iso()
        cur = conn.execute(
            """
            INSERT INTO contact_messages (name, email, subject, message, status, created_at)
            VALUES (?, ?, ?, ?, 'Baru', ?)
            """,
            (
                payload.name.strip(),
                payload.email.strip(),
                payload.subject.strip(),
                payload.message.strip(),
                now,
            ),
        )
        row = conn.execute(
            "SELECT * FROM contact_messages WHERE id = ?", (cur.lastrowid,)
        ).fetchone()
        return dict(row)


def list_contact_messages(db_path: Path | None = None) -> list[dict[str, Any]]:
    conn = get_connection(db_path)
    try:
        rows = conn.execute(
            "SELECT * FROM contact_messages ORDER BY created_at DESC, id DESC"
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


def authenticate_admin(
    email: str, password: str, db_path: Path | None = None
) -> dict[str, Any]:
    with db_transaction(db_path) as conn:
        user = conn.execute(
            "SELECT * FROM admin_users WHERE LOWER(email) = ?",
            (email.strip().lower(),),
        ).fetchone()
        if not user or not verify_password(password, user["password_hash"], user["salt"]):
            raise DomainError("Email atau kata sandi admin salah.", 401)

        token = secrets.token_urlsafe(32)
        now = _now_iso()
        expires = (datetime.now(timezone.utc) + timedelta(hours=24)).strftime(
            "%Y-%m-%dT%H:%M:%SZ"
        )
        conn.execute(
            """
            INSERT INTO admin_sessions (token, user_id, expires_at, created_at)
            VALUES (?, ?, ?, ?)
            """,
            (token, user["id"], expires, now),
        )
        return {
            "token": token,
            "expires_at": expires,
            "user": {
                "id": user["id"],
                "email": user["email"],
                "name": user["name"],
                "role": user["role"],
            },
        }


def get_admin_by_token(token: str, db_path: Path | None = None) -> dict[str, Any] | None:
    if not token:
        return None
    conn = get_connection(db_path)
    try:
        row = conn.execute(
            """
            SELECT u.id, u.email, u.name, u.role, s.expires_at
            FROM admin_sessions s
            JOIN admin_users u ON u.id = s.user_id
            WHERE s.token = ?
            """,
            (token,),
        ).fetchone()
        if not row:
            return None
        if row["expires_at"] < _now_iso():
            return None
        return {
            "id": row["id"],
            "email": row["email"],
            "name": row["name"],
            "role": row["role"],
        }
    finally:
        conn.close()


def revoke_admin_token(token: str, db_path: Path | None = None) -> None:
    with db_transaction(db_path) as conn:
        conn.execute("DELETE FROM admin_sessions WHERE token = ?", (token,))
