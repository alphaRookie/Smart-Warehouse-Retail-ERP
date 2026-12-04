from datetime import date, datetime, timedelta
from decimal import Decimal
from django.conf import settings
from django.core.cache import cache
from django.db.models import Sum, Count, F, Q, ExpressionWrapper, DecimalField
from django.db.models.functions import TruncDate, Coalesce
from django.utils import timezone
from django_redis import get_redis_connection

from inventory.models import Product, Sales, Shelf, OrderPrediction, SpoilageCheck

CACHE_TTL = 60 * 5  # Cache results in Redis for 5 minutes


def _resolve_date_range(filters: dict, default_days: int = 30):
    """Turn frontend date inputs (days OR start_date/end_date) into start/end datetimes."""
    now = timezone.now()
    today = now.date()

    start_str = filters.get("start_date")
    end_str = filters.get("end_date")

    if start_str and end_str:
        start_d = date.fromisoformat(str(start_str))
        end_d = date.fromisoformat(str(end_str))
    else:
        days = int(filters.get("days") or default_days)
        end_d = today
        start_d = today - timedelta(days=days)

    start_dt = timezone.make_aware(datetime.combine(start_d, datetime.min.time()))
    end_dt = timezone.make_aware(datetime.combine(end_d, datetime.max.time()))
    return start_dt, end_dt, start_d, end_d


def _apply_sales_filters(qs, filters: dict):
    """Apply optional product, weather type, or shelf category filters to a Sales queryset."""
    if filters.get("product_id"):
        qs = qs.filter(product_id=filters["product_id"])
    if filters.get("weather_type"):
        qs = qs.filter(product__type=filters["weather_type"])
    if filters.get("category"):
        qs = qs.filter(product__shelves__category=filters["category"]).distinct()
    return qs


def _cache_key(prefix: str, filters: dict) -> str:
    """Build a unique Redis key from all active filter values."""
    clean = "&".join(f"{k}={v}" for k, v in sorted(filters.items()) if v is not None)
    return f"analytics:{prefix}:{clean or 'default'}"



def get_kpis_summary(filters: dict | None = None) -> dict:
    """Get summary cards: revenue, profit, units sold, spoilage saved, and expired loss."""
    filters = filters or {}
    key = _cache_key("kpis", filters)
    if (cached := cache.get(key)) is not None:
        return cached

    start_dt, end_dt, start_d, end_d = _resolve_date_range(filters, default_days=30)

    # Filter sales by date and any optional product/category/weather filters
    sales_qs = _apply_sales_filters(
        Sales.objects.filter(created_at__range=(start_dt, end_dt)),
        filters,
    )

    # Sum revenue, units, and profit (revenue - unit_cost * qty)
    totals = sales_qs.aggregate(
        revenue=Sum("total_revenue"),
        units_sold=Sum("quantity_sold"),
        profit=Sum(
            ExpressionWrapper(
                F("total_revenue") - (F("product__unit_cost") * F("quantity_sold")),
                output_field=DecimalField(max_digits=12, decimal_places=2),
            )
        ),
    )

    total_revenue = totals["revenue"] or Decimal("0.00")
    total_profit = totals["profit"] or Decimal("0.00")
    total_units_sold = totals["units_sold"] or 0

    # Calculate cost of active stock that already expired
    expired_qs = Product.objects.filter(
        is_deleted=False,
        quantity__gt=0,
        expire_date__lte=timezone.localdate(),
    )
    if filters.get("product_id"):
        expired_qs = expired_qs.filter(id=filters["product_id"])
    if filters.get("weather_type"):
        expired_qs = expired_qs.filter(type=filters["weather_type"])

    expired_loss = expired_qs.aggregate(
        loss=Sum(
            ExpressionWrapper(
                F("quantity") * F("unit_cost"),
                output_field=DecimalField(max_digits=12, decimal_places=2),
            )
        )
    )["loss"] or Decimal("0.00")

    # Calculate revenue from risky items that sold before expiring
    flagged_ids = SpoilageCheck.objects.filter(
        created_at__range=(start_dt, end_dt)
    ).values_list("product_id", flat=True).distinct()

    spoilage_saved = sales_qs.filter(product_id__in=flagged_ids).aggregate(
        saved=Sum("total_revenue")
    )["saved"] or Decimal("0.00")

    result = {
        "start_date": start_d.isoformat(),
        "end_date": end_d.isoformat(),
        "total_revenue": float(total_revenue),
        "total_profit": float(total_profit),
        "profit_margin_pct": round(float(total_profit / total_revenue * 100), 2) if total_revenue > 0 else 0.0,
        "total_units_sold": total_units_sold,
        "spoilage_saved_value": float(spoilage_saved),
        "expired_loss_value": float(expired_loss),
    }

    cache.set(key, result, timeout=CACHE_TTL)
    return result


def get_sales_trends(filters: dict | None = None) -> list[dict]:
    """Get daily revenue, profit, and units sold for line/area charts."""
    filters = filters or {}
    key = _cache_key("sales_trends", filters)
    if (cached := cache.get(key)) is not None:
        return cached

    start_dt, end_dt, _, _ = _resolve_date_range(filters, default_days=30)

    sales_qs = _apply_sales_filters(
        Sales.objects.filter(created_at__range=(start_dt, end_dt)),
        filters,
    )

    # Group sales by day
    daily_qs = (
        sales_qs.annotate(date=TruncDate("created_at"))
        .values("date")
        .annotate(
            revenue=Sum("total_revenue"),
            units_sold=Sum("quantity_sold"),
            profit=Sum(
                ExpressionWrapper(
                    F("total_revenue") - (F("product__unit_cost") * F("quantity_sold")),
                    output_field=DecimalField(max_digits=12, decimal_places=2),
                )
            ),
        )
        .order_by("date")
    )

    result = [
        {
            "date": row["date"].isoformat(),
            "revenue": float(row["revenue"] or 0),
            "profit": float(row["profit"] or 0),
            "units_sold": row["units_sold"] or 0,
        }
        for row in daily_qs
    ]

    cache.set(key, result, timeout=CACHE_TTL)
    return result


def invalidate_analytics_cache() -> None:
    """Clear cached analytics in Redis when new sales or predictions are saved."""
    conn = get_redis_connection("default")
    keys = conn.keys("*analytics:*")
    if keys:
        conn.delete(*keys)
