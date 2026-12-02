"""End-to-end API & business-logic tests for Spirice Hub."""

from __future__ import annotations

import os
from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient


@pytest.fixture()
def client(tmp_path, monkeypatch):
    db_file = tmp_path / "test_spirice.db"
    monkeypatch.setenv("SPIRICE_DB_PATH", str(db_file))

    from backend.app import app
    from backend.seed import seed_database

    seed_database(db_file, force=True)
    with TestClient(app) as tc:
        yield tc


def _admin_headers(client: TestClient) -> dict[str, str]:
    res = client.post(
        "/api/admin/login",
        json={"email": "admin@spirice.id", "password": "spirice2026"},
    )
    assert res.status_code == 200
    token = res.json()["token"]
    return {"Authorization": f"Bearer {token}"}


def test_public_pages_and_catalog(client: TestClient):
    assert client.get("/").status_code == 200
    assert client.get("/admin").status_code == 200
    assert client.get("/api/health").json()["status"] == "ok"

    res = client.get("/api/products")
    assert res.status_code == 200
    items = res.json()["items"]
    assert len(items) == 6

    # Spicy Rendang has 30 physical sellable, 10 allocated (open seed order), 5 expired (must NOT count!)
    rendang = next(p for p in items if p["sku"] == "SPR-RND-200")
    assert rendang["physical_sellable"] == 30
    assert rendang["available_to_sell"] == 20
    assert rendang["expired_stock"] == 5


def test_fefo_allocation_and_order_lifecycle(client: TestClient):
    headers = _admin_headers(client)
    products = client.get("/api/products").json()["items"]
    orig = next(p for p in products if p["sku"] == "SPR-ORI-180")
    # Seed has B-ORI-2611A (15 remaining, 2 allocated = 13 free, exp +6d) & B-ORI-2611B (30 free, exp +55d)
    assert orig["available_to_sell"] == 43

    # Order 16 units -> must take remaining 13 from B-ORI-2611A first, then 3 from B-ORI-2611B!
    order_res = client.post(
        "/api/orders",
        json={
            "customer_name": "Budi Santoso",
            "customer_phone": "081299988877",
            "customer_email": "budi@example.com",
            "shipping_address": "Jl. Kukusan Teknik No. 8, Depok",
            "shipping_method": "Reguler",
            "payment_method": "QRIS",
            "items": [{"product_id": orig["id"], "qty": 16}],
        },
    )
    assert order_res.status_code == 201
    order = order_res.json()
    assert order["subtotal"] == 16 * 18000
    assert order["total_amount"] == 16 * 18000 + 8000

    allocs = order["batch_allocations"]
    assert len(allocs) == 2
    assert allocs[0]["batch_code"] == "B-ORI-2611A"
    assert allocs[0]["qty"] == 13
    assert allocs[1]["batch_code"] == "B-ORI-2611B"
    assert allocs[1]["qty"] == 3

    # Check Production Planning BEFORE shipping order
    plan_before = client.get("/api/admin/production-plan", headers=headers).json()
    orig_plan_before = next(i for i in plan_before["items"] if i["sku"] == "SPR-ORI-180")

    # Ship the order -> physical stock drops by 16 AND unfulfilled drops by 16 => rec stays INVARIANT!
    ship_res = client.patch(
        f"/api/admin/orders/{order['id']}",
        headers=headers,
        json={"status": "Dikirim"},
    )
    assert ship_res.status_code == 200
    assert all(a["allocation_status"] == "DEDUCTED" for a in ship_res.json()["batch_allocations"])

    plan_after = client.get("/api/admin/production-plan", headers=headers).json()
    orig_plan_after = next(i for i in plan_after["items"] if i["sku"] == "SPR-ORI-180")
    assert orig_plan_after["recommended_production"] == orig_plan_before["recommended_production"]
    assert orig_plan_after["sold_qty"] == orig_plan_before["sold_qty"] + 16


def test_order_cancellation_restores_stock(client: TestClient):
    headers = _admin_headers(client)
    products = client.get("/api/products").json()["items"]
    veggie = next(p for p in products if p["sku"] == "SPR-VEG-185")
    initial_avail = veggie["available_to_sell"]

    order = client.post(
        "/api/orders",
        json={
            "customer_name": "Dewi Lestari",
            "customer_phone": "0811223344",
            "shipping_address": "Kos Melati No. 3",
            "shipping_method": "Ambil di Hub Kampus",
            "payment_method": "COD",
            "items": [{"product_id": veggie["id"], "qty": 5}],
        },
    ).json()

    after_order = client.get(f"/api/products/{veggie['id']}").json()["available_to_sell"]
    assert after_order == initial_avail - 5

    client.patch(
        f"/api/admin/orders/{order['id']}",
        headers=headers,
        json={"status": "Dibatalkan"},
    )
    after_cancel = client.get(f"/api/products/{veggie['id']}").json()["available_to_sell"]
    assert after_cancel == initial_avail


def test_insufficient_stock_rejected(client: TestClient):
    products = client.get("/api/products").json()["items"]
    veggie = next(p for p in products if p["sku"] == "SPR-VEG-185")
    res = client.post(
        "/api/orders",
        json={
            "customer_name": "Tester",
            "customer_phone": "081200001111",
            "shipping_address": "Alamat Lengkap 123",
            "shipping_method": "Reguler",
            "payment_method": "QRIS",
            "items": [{"product_id": veggie["id"], "qty": 450}],
        },
    )
    assert res.status_code == 409


def test_b2b_workflow_and_production_planning_formula(client: TestClient):
    headers = _admin_headers(client)
    # Seed already has Rendang: 10 open B2C + 90 approved B2B = 100 unfulfilled; 30 physical sellable; 25 buffer
    # Recommended = max(0, 100 + 25 - 30) = 95
    plan = client.get("/api/admin/production-plan", headers=headers).json()
    rendang_plan = next(i for i in plan["items"] if i["sku"] == "SPR-RND-200")
    assert rendang_plan["unfulfilled_total"] == 100
    assert rendang_plan["physical_sellable_stock"] == 30
    assert rendang_plan["target_buffer_stock"] == 25
    assert rendang_plan["recommended_production"] == 95

    # Submit a new B2B request
    needed = (date.today() + timedelta(days=7)).isoformat()
    b2b_res = client.post(
        "/api/b2b",
        json={
            "organization_name": "Himpunan Mahasiswa Gizi",
            "organization_type": "Organisasi Mahasiswa",
            "pic_name": "Rizky Akbar",
            "pic_phone": "08123456789",
            "pic_email": "rizky@hmg.org",
            "delivery_location": "Aula Fakultas Ilmu Kesehatan",
            "needed_date": needed,
            "items": [{"product_id": rendang_plan["product_id"], "qty": 30}],
        },
    )
    assert b2b_res.status_code == 201
    req = b2b_res.json()
    assert req["status"] == "Diajukan"

    # Public tracking works
    track = client.get(f"/api/b2b/track/{req['request_code']}")
    assert track.status_code == 200
    assert track.json()["organization_name"] == "Himpunan Mahasiswa Gizi"

    # Admin approves B2B -> increases unfulfilled B2B & recommended production by 30!
    upd = client.patch(
        f"/api/admin/b2b/{req['id']}",
        headers=headers,
        json={
            "status": "Disetujui",
            "quoted_total": 570000,
            "admin_notes": "Harga khusus disetujui.",
        },
    )
    assert upd.status_code == 200
    plan2 = client.get("/api/admin/production-plan", headers=headers).json()
    rendang_plan2 = next(i for i in plan2["items"] if i["sku"] == "SPR-RND-200")
    assert rendang_plan2["recommended_production"] == 125


def test_admin_auth_and_csv_and_writeoff(client: TestClient):
    # Unauthenticated access must fail
    assert client.get("/api/admin/overview").status_code == 401

    headers = _admin_headers(client)
    assert client.get("/api/admin/overview", headers=headers).status_code == 200

    # Expired batch write-off works
    batches = client.get("/api/admin/inventory/batches", headers=headers).json()["batches"]
    expired_batch = next(b for b in batches if b["fefo_status"] == "Kedaluwarsa")
    wo = client.post(
        "/api/admin/inventory/out",
        headers=headers,
        json={
            "batch_id": expired_batch["id"],
            "qty": expired_batch["available_to_sell"],
            "movement_type": "WRITE_OFF",
            "reason": "Pemusnahan batch kedaluwarsa",
        },
    )
    assert wo.status_code == 200
    assert wo.json()["qty_remaining"] == 0

    csv_res = client.get("/api/admin/reports/csv", headers=headers)
    assert csv_res.status_code == 200
    assert "SKU,Produk,Terjual" in csv_res.text
