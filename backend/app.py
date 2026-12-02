"""FastAPI application entry point for Spirice Hub."""

from __future__ import annotations

import csv
import io
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from fastapi import Depends, FastAPI, Header, HTTPException, Query
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles

from .schemas import (
    AdminLoginRequest,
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
from .seed import seed_database
from .services import (
    DomainError,
    authenticate_admin,
    compute_production_planning,
    create_b2b_request,
    create_b2c_order,
    create_contact_message,
    create_product,
    delete_product,
    get_admin_by_token,
    get_admin_overview_and_reports,
    get_product,
    list_b2b_requests,
    list_b2c_orders,
    list_contact_messages,
    list_inventory_batches,
    list_products,
    list_stock_movements,
    record_stock_in,
    record_stock_out,
    revoke_admin_token,
    track_b2b_request,
    track_b2c_order,
    update_b2b_request,
    update_b2c_order_status,
    update_product,
)

FRONTEND_DIR = Path(__file__).resolve().parent.parent / "frontend"


@asynccontextmanager
async def lifespan(_app: FastAPI):
    seed_database()
    yield


app = FastAPI(
    title="Spirice Hub API",
    description="Integrated Digital Food Commerce & Management Platform",
    version="1.0.0",
    lifespan=lifespan,
)


@app.exception_handler(DomainError)
async def domain_error_handler(_request, exc: DomainError):
    return JSONResponse(status_code=exc.status_code, content={"detail": exc.message})


def require_admin(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    """Validate Bearer token for protected admin endpoints."""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Autentikasi admin diperlukan.")
    token = authorization.removeprefix("Bearer ").strip()
    admin = get_admin_by_token(token)
    if not admin:
        raise HTTPException(status_code=401, detail="Sesi admin tidak valid atau kedaluwarsa.")
    return admin


# --- Public Health & Catalog ---

@app.get("/api/health")
def health_check():
    return {"status": "ok", "service": "Spirice Hub", "version": "1.0.0"}


@app.get("/api/products")
def api_list_products(
    category: str | None = Query(default=None),
    search: str | None = Query(default=None),
):
    return {"items": list_products(include_inactive=False, category=category, search=search)}


@app.get("/api/products/{product_id}")
def api_get_product(product_id: int):
    return get_product(product_id)


# --- Public B2C Orders ---

@app.post("/api/orders", status_code=201)
def api_create_order(payload: B2CCheckoutRequest):
    return create_b2c_order(payload)


@app.get("/api/orders/track/{order_code}")
def api_track_order(order_code: str):
    return track_b2c_order(order_code)


# --- Public B2B Wholesale Requests ---

@app.post("/api/b2b", status_code=201)
def api_create_b2b(payload: B2BCreateRequest):
    return create_b2b_request(payload)


@app.get("/api/b2b/track/{request_code}")
def api_track_b2b(request_code: str):
    return track_b2b_request(request_code)


# --- Public Contact ---

@app.post("/api/contact", status_code=201)
def api_create_contact(payload: ContactCreateRequest):
    return create_contact_message(payload)


# --- Admin Auth ---

@app.post("/api/admin/login")
def api_admin_login(payload: AdminLoginRequest):
    return authenticate_admin(payload.email, payload.password)


@app.post("/api/admin/logout")
def api_admin_logout(authorization: str | None = Header(default=None)):
    if authorization and authorization.startswith("Bearer "):
        revoke_admin_token(authorization.removeprefix("Bearer ").strip())
    return {"message": "Logout berhasil."}


@app.get("/api/admin/me")
def api_admin_me(admin: dict[str, Any] = Depends(require_admin)):
    return {"user": admin}


# --- Admin Dashboard & Management ---

@app.get("/api/admin/overview")
def api_admin_overview(_admin: dict[str, Any] = Depends(require_admin)):
    return get_admin_overview_and_reports()


@app.get("/api/admin/products")
def api_admin_products(_admin: dict[str, Any] = Depends(require_admin)):
    return {"items": list_products(include_inactive=True)}


@app.post("/api/admin/products", status_code=201)
def api_admin_create_product(
    payload: ProductCreate, _admin: dict[str, Any] = Depends(require_admin)
):
    return create_product(payload)


@app.patch("/api/admin/products/{product_id}")
def api_admin_update_product(
    product_id: int,
    payload: ProductUpdate,
    _admin: dict[str, Any] = Depends(require_admin),
):
    return update_product(product_id, payload)


@app.delete("/api/admin/products/{product_id}")
def api_admin_delete_product(
    product_id: int, _admin: dict[str, Any] = Depends(require_admin)
):
    return delete_product(product_id)


@app.get("/api/admin/orders")
def api_admin_orders(
    status: str | None = Query(default=None),
    _admin: dict[str, Any] = Depends(require_admin),
):
    return {"items": list_b2c_orders(status=status)}


@app.patch("/api/admin/orders/{order_id}")
def api_admin_update_order(
    order_id: int,
    payload: B2CStatusUpdate,
    _admin: dict[str, Any] = Depends(require_admin),
):
    return update_b2c_order_status(order_id, payload)


@app.get("/api/admin/inventory/batches")
def api_admin_batches(
    product_id: int | None = Query(default=None),
    _admin: dict[str, Any] = Depends(require_admin),
):
    return {
        "batches": list_inventory_batches(product_id=product_id),
        "movements": list_stock_movements(limit=40),
    }


@app.post("/api/admin/inventory/in", status_code=201)
def api_admin_stock_in(
    payload: StockInRequest, _admin: dict[str, Any] = Depends(require_admin)
):
    return record_stock_in(payload)


@app.post("/api/admin/inventory/out")
def api_admin_stock_out(
    payload: StockOutRequest, _admin: dict[str, Any] = Depends(require_admin)
):
    return record_stock_out(payload)


@app.get("/api/admin/b2b")
def api_admin_b2b(
    status: str | None = Query(default=None),
    _admin: dict[str, Any] = Depends(require_admin),
):
    return {"items": list_b2b_requests(status=status)}


@app.patch("/api/admin/b2b/{req_id}")
def api_admin_update_b2b(
    req_id: int,
    payload: B2BAdminUpdate,
    _admin: dict[str, Any] = Depends(require_admin),
):
    return update_b2b_request(req_id, payload)


@app.get("/api/admin/production-plan")
def api_admin_production_plan(_admin: dict[str, Any] = Depends(require_admin)):
    return compute_production_planning()


@app.get("/api/admin/messages")
def api_admin_messages(_admin: dict[str, Any] = Depends(require_admin)):
    return {"items": list_contact_messages()}


@app.get("/api/admin/reports/csv")
def api_admin_export_csv(_admin: dict[str, Any] = Depends(require_admin)):
    plan = compute_production_planning()
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "SKU",
            "Produk",
            "Terjual",
            "Pesanan Belum Dipenuhi",
            "Pipeline B2B Pending",
            "Stok Fisik Layak Jual",
            "Stok Dialokasikan",
            "Target Buffer",
            "Rekomendasi Produksi",
            "Prioritas",
        ]
    )
    for item in plan["items"]:
        writer.writerow(
            [
                item["sku"],
                item["product_name"],
                item["sold_qty"],
                item["unfulfilled_total"],
                item["pending_b2b_pipeline_qty"],
                item["physical_sellable_stock"],
                item["allocated_stock"],
                item["target_buffer_stock"],
                item["recommended_production"],
                item["priority"],
            ]
        )

    return Response(
        content=buf.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": "attachment; filename=spirice-demand-production-report.csv"
        },
    )


# --- Frontend Static Hosting ---

if FRONTEND_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(FRONTEND_DIR)), name="static")


@app.get("/")
def serve_index():
    return FileResponse(str(FRONTEND_DIR / "index.html"))


@app.get("/admin")
def serve_admin():
    return FileResponse(str(FRONTEND_DIR / "admin.html"))
