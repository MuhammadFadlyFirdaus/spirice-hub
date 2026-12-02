"""Pydantic schemas for Spirice Hub API."""

from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, Field, field_validator


class NutritionInfo(BaseModel):
    serving_size: str = Field(..., min_length=2)
    energy_kcal: float = Field(..., ge=0)
    protein_g: float = Field(..., ge=0)
    carbs_g: float = Field(..., ge=0)
    fat_g: float = Field(..., ge=0)
    fiber_g: float = Field(..., ge=0)
    spirulina_mg: float = Field(..., ge=0)
    iron_mg: float = Field(..., ge=0)


class ProductCreate(BaseModel):
    sku: str = Field(..., min_length=3, max_length=32)
    name: str = Field(..., min_length=3, max_length=120)
    category: Literal["Single Pack", "Bundling", "Pantry Pack"]
    tagline: str = Field(..., min_length=4, max_length=180)
    description: str = Field(..., min_length=10, max_length=1500)
    price: int = Field(..., gt=0)
    weight_grams: int = Field(..., gt=0)
    composition: str = Field(..., min_length=5)
    nutrition: NutritionInfo
    serving_instructions: str = Field(..., min_length=5)
    storage_instructions: str = Field(..., min_length=5)
    target_buffer_stock: int = Field(20, ge=0)
    daily_production_capacity: int = Field(150, gt=0)
    badge_color: str = Field("#1B4332", pattern=r"^#[0-9A-Fa-f]{6}$")
    is_featured: bool = False


class ProductUpdate(BaseModel):
    name: str | None = Field(None, min_length=3, max_length=120)
    category: Literal["Single Pack", "Bundling", "Pantry Pack"] | None = None
    tagline: str | None = Field(None, min_length=4, max_length=180)
    description: str | None = Field(None, min_length=10, max_length=1500)
    price: int | None = Field(None, gt=0)
    weight_grams: int | None = Field(None, gt=0)
    composition: str | None = Field(None, min_length=5)
    nutrition: NutritionInfo | None = None
    serving_instructions: str | None = Field(None, min_length=5)
    storage_instructions: str | None = Field(None, min_length=5)
    target_buffer_stock: int | None = Field(None, ge=0)
    daily_production_capacity: int | None = Field(None, gt=0)
    badge_color: str | None = Field(None, pattern=r"^#[0-9A-Fa-f]{6}$")
    is_featured: bool | None = None
    is_active: bool | None = None


class CartItemInput(BaseModel):
    product_id: int = Field(..., gt=0)
    qty: int = Field(..., gt=0, le=500)


class B2CCheckoutRequest(BaseModel):
    customer_name: str = Field(..., min_length=2, max_length=100)
    customer_phone: str = Field(..., min_length=8, max_length=25)
    customer_email: str = Field("", max_length=120)
    shipping_address: str = Field(..., min_length=6, max_length=400)
    shipping_method: Literal["Ambil di Hub Kampus", "Reguler", "Instant"]
    payment_method: Literal["QRIS", "Transfer Bank", "COD"]
    notes: str = Field("", max_length=300)
    items: list[CartItemInput] = Field(..., min_length=1)

    @field_validator("customer_phone")
    @classmethod
    def validate_phone(cls, value: str) -> str:
        cleaned = value.strip()
        if not any(ch.isdigit() for ch in cleaned):
            raise ValueError("Nomor telepon harus berisi angka.")
        return cleaned


class B2CStatusUpdate(BaseModel):
    status: Literal[
        "Menunggu Konfirmasi",
        "Diproses",
        "Dikirim",
        "Selesai",
        "Dibatalkan",
    ]
    payment_status: Literal["Menunggu Pembayaran", "Lunas", "Dibatalkan"] | None = None


class B2BItemInput(BaseModel):
    product_id: int = Field(..., gt=0)
    qty: int = Field(..., ge=10, le=50000)


class B2BCreateRequest(BaseModel):
    organization_name: str = Field(..., min_length=3, max_length=150)
    organization_type: Literal[
        "Organisasi Mahasiswa",
        "Penyelenggara Acara",
        "Komunitas",
        "Koperasi",
        "Mitra Usaha",
    ]
    pic_name: str = Field(..., min_length=2, max_length=100)
    pic_phone: str = Field(..., min_length=8, max_length=25)
    pic_email: str = Field(..., min_length=5, max_length=120)
    delivery_location: str = Field(..., min_length=5, max_length=300)
    needed_date: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    notes: str = Field("", max_length=600)
    items: list[B2BItemInput] = Field(..., min_length=1)


class B2BAdminItemQuote(BaseModel):
    item_id: int = Field(..., gt=0)
    quoted_unit_price: int = Field(..., gt=0)


class B2BAdminUpdate(BaseModel):
    status: Literal[
        "Diajukan",
        "Ditinjau",
        "Penawaran Dikirim",
        "Disetujui",
        "Dipenuhi",
        "Ditolak",
    ]
    admin_notes: str = Field("", max_length=500)
    quoted_total: int | None = Field(None, ge=0)
    item_quotes: list[B2BAdminItemQuote] | None = None


class StockInRequest(BaseModel):
    product_id: int = Field(..., gt=0)
    batch_code: str = Field(..., min_length=3, max_length=40)
    qty: int = Field(..., gt=0, le=100000)
    produced_date: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    expiry_date: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$")
    notes: str = Field("", max_length=250)


class StockOutRequest(BaseModel):
    batch_id: int = Field(..., gt=0)
    qty: int = Field(..., gt=0, le=100000)
    movement_type: Literal["OUT", "WRITE_OFF"] = "WRITE_OFF"
    reason: str = Field(..., min_length=3, max_length=250)


class ContactCreateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    email: str = Field(..., min_length=5, max_length=120)
    subject: str = Field(..., min_length=3, max_length=150)
    message: str = Field(..., min_length=8, max_length=1500)


class AdminLoginRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=120)
    password: str = Field(..., min_length=4, max_length=120)
