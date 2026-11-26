from django.conf import settings
from django.db import models
from django.db.models import Q
from django.db.models.functions import Lower

from apps.common.models import AppendOnlyModel


class Product(models.Model):
    name = models.CharField(max_length=200)
    sku = models.CharField(max_length=64)
    description = models.TextField(blank=True)
    category = models.CharField(max_length=100, blank=True, db_index=True)
    unit_price = models.DecimalField(max_digits=12, decimal_places=2)
    # PositiveIntegerField adds a CHECK (>= 0) constraint in the database, a
    # last line of defence behind the application-level stock checks.
    stock_quantity = models.PositiveIntegerField(default=0)
    reorder_level = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        constraints = [
            # Case-insensitive uniqueness enforced by the database itself
            # (functional unique index on LOWER(sku)).
            models.UniqueConstraint(Lower("sku"), name="catalog_product_sku_ci_unique"),
            models.CheckConstraint(
                condition=Q(unit_price__gt=0), name="catalog_product_unit_price_positive"
            ),
        ]

    def __str__(self) -> str:
        return f"{self.sku} - {self.name}"

    @property
    def is_low_stock(self) -> bool:
        return self.stock_quantity <= self.reorder_level


class StockAdjustment(AppendOnlyModel):
    """Append-only ledger of manual stock changes."""

    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name="adjustments")
    previous_quantity = models.PositiveIntegerField()
    change_quantity = models.IntegerField()
    new_quantity = models.PositiveIntegerField()
    reason = models.CharField(max_length=255)
    changed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="stock_adjustments"
    )
    changed_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-changed_at", "-id"]
        constraints = [
            models.CheckConstraint(
                condition=~Q(change_quantity=0), name="catalog_adjustment_change_nonzero"
            ),
        ]

    def __str__(self) -> str:
        return f"{self.product.sku}: {self.change_quantity:+d} ({self.reason})"
