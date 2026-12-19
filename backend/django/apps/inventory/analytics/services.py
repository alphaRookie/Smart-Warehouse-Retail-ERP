import math
from datetime import date, datetime, timedelta
from decimal import Decimal
from django.core.cache import cache
from django.db.models import Sum, Count, F, Q, ExpressionWrapper, DecimalField, Subquery, OuterRef, IntegerField
from django.db.models.functions import TruncDate, Coalesce, ExtractHour, ExtractWeekDay
from django.utils import timezone
from django_redis import get_redis_connection

from inventory.models import Product, Sales, Shelf, OrderPrediction, SpoilageCheck, ProductShelf

CACHE_TTL = 60 * 5  # keep saved dashboard numbers in Redis RAM for 5 mins so DB doesn't re-calculate every refresh


def _resolve_date_range(filters: dict, default_days: int = 30):
    """Turn frontend date inputs (days OR start_date/end_date) into start/end datetimes."""
    now = timezone.now()
    today = now.date()

    start_str = filters.get("start_date")
    end_str = filters.get("end_date")

    # if user picked custom start & end date in calendar, use that
    if start_str and end_str:
        start_d = date.fromisoformat(str(start_str))
        end_d = date.fromisoformat(str(end_str))
    else:
        # otherwise fallback to quick buttons like "last 7 days" or "last 30 days"
        days = int(filters.get("days") or default_days)
        end_d = today
        start_d = today - timedelta(days=days)

    # stretch start to 00:00:00 and end to 23:59:59 so we don't miss sales at edge hours
    start_dt = timezone.make_aware(datetime.combine(start_d, datetime.min.time()))
    end_dt = timezone.make_aware(datetime.combine(end_d, datetime.max.time()))
    return start_dt, end_dt, start_d, end_d

def _apply_sales_filters(qs, filters: dict):
    """Apply optional product, weather type, or shelf category filters to a Sales queryset."""
    # narrow down the sales list only if frontend sent specific dropdown filters
    if filters.get("product_id"):
        qs = qs.filter(product_id=filters["product_id"])
    if filters.get("weather_type"):
        qs = qs.filter(product__type=filters["weather_type"])
    if filters.get("category"):
        # distinct() prevents double counting if 1 product sits on 2 shelves of the same category
        qs = qs.filter(product__shelves__category=filters["category"]).distinct()
    return qs

def _cache_key(prefix: str, filters: dict) -> str:
    """Build a unique Redis key from all active filter values."""
    # turn active filters into a neat text label (e.g., "days=30&weather_type=HEAT_BOOST") so each filter combo has its own cache slot
    clean = "&".join(f"{k}={v}" for k, v in sorted(filters.items()) if v is not None)
    return f"analytics:{prefix}:{clean or 'default'}"


# ---------- Financial Analytic Part ----------
def get_kpis_summary(filters: dict | None = None) -> dict:
    """Get summary cards: revenue, profit, units sold, spoilage saved, and expired loss."""
    filters = filters or {}
    key = _cache_key("kpis", filters)
    # check Redis scratchpad first; if already calculated recently, return instantly
    if (cached := cache.get(key)) is not None:
        return cached

    start_dt, end_dt, start_d, end_d = _resolve_date_range(filters, default_days=30)

    # grab all sales inside the chosen date window and apply any dropdown filters
    sales_qs = _apply_sales_filters(
        Sales.objects.filter(created_at__range=(start_dt, end_dt)),
        filters,
    )

    # add up total money in, total items sold, and pure profit (money in minus modal cost)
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

    # fallback to 0 if there were zero sales so math below doesn't crash on None
    total_revenue = totals["revenue"] or Decimal("0.00")
    total_profit = totals["profit"] or Decimal("0.00")
    total_units_sold = totals["units_sold"] or 0

    # find active items sitting in warehouse that already passed their expire_date (dead money)
    expired_qs = Product.objects.filter(
        is_deleted=False,
        quantity__gt=0,
        expire_date__lte=timezone.localdate(),
    )
    if filters.get("product_id"):
        expired_qs = expired_qs.filter(id=filters["product_id"])
    if filters.get("weather_type"):
        expired_qs = expired_qs.filter(type=filters["weather_type"])

    # multiply leftover expired stock by its modal cost to see how much money was wasted
    expired_loss = expired_qs.aggregate(
        loss=Sum(
            ExpressionWrapper(
                F("quantity") * F("unit_cost"),
                output_field=DecimalField(max_digits=12, decimal_places=2),
            )
        )
    )["loss"] or Decimal("0.00")

    # grab IDs of risky items that our spoilage checker warned about in this period
    flagged_ids = SpoilageCheck.objects.filter(
        created_at__range=(start_dt, end_dt)
    ).values_list("product_id", flat=True).distinct()

    # sum revenue from those warned items that actually managed to sell before expiring (money rescued)
    spoilage_saved = sales_qs.filter(product_id__in=flagged_ids).aggregate(
        saved=Sum("total_revenue")
    )["saved"] or Decimal("0.00")

    result = {
        "start_date": start_d.isoformat(),
        "end_date": end_d.isoformat(),
        "total_revenue": float(total_revenue),
        "total_profit": float(total_profit),
        "profit_margin_pctg": round(float(total_profit / total_revenue * 100), 2) if total_revenue > 0 else 0.0,
        "total_units_sold": total_units_sold,
        "spoilage_saved_value": float(spoilage_saved),
        "expired_loss_value": float(expired_loss),
    }

    # save finished card numbers into Redis for 5 mins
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

    # chop timestamps into plain calendar dates (TruncDate) and squash each day into 1 chart point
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



# ---------- Inventory (shelf and product) Health Part ----------
def get_inventory_health(filters: dict | None = None) -> dict:
    """Get top sellers, <10% sell-through dead stock, and shelf capacity + product breakdown."""
    filters = filters or {}
    key = _cache_key("inventory_health_v2", filters)
    if (cached := cache.get(key)) is not None:
        return cached

    start_dt, end_dt, start_d, end_d = _resolve_date_range(filters, default_days=30)
    limit = int(filters.get("limit") or 5)

    # 1. Top-selling products (already provides units_sold + revenue for the custom tooltip)
    sales_qs = _apply_sales_filters(
        Sales.objects.filter(created_at__range=(start_dt, end_dt)),
        filters,
    )
    top_qs = (
        sales_qs.values("product__id", "product__name")
        .annotate(units_sold=Sum("quantity_sold"), revenue=Sum("total_revenue"))
        .order_by("-units_sold")[:limit]
    )
    top_products = [
        {
            "product_id": item["product__id"],
            "name": item["product__name"],
            "units_sold": item["units_sold"] or 0,
            "revenue": float(item["revenue"] or 0),
        }
        for item in top_qs
    ]

    # 2. Dead stock: items on shelves where < 10% of total stock was sold
    # Math: units_sold / (units_sold + allocated_stock) < 0.10  =>  9 * units_sold < allocated_stock
    products_qs = Product.objects.filter(is_deleted=False)
    if filters.get("weather_type"):
        products_qs = products_qs.filter(type=filters["weather_type"])

    # Subquery 1: Exact shelf stock per product (prevents join multiplication)
    stock_subquery = (
        ProductShelf.objects.filter(product=OuterRef("pk"))
        .values("product")
        .annotate(total=Sum("quantity"))
        .values("total")[:1]
    )

    # Subquery 2: Exact period sales per product (prevents join multiplication)
    sales_subquery = (
        Sales.objects.filter(
            product=OuterRef("pk"),
            created_at__range=(start_dt, end_dt),
        )
        .values("product")
        .annotate(total=Sum("quantity_sold"))
        .values("total")[:1]
    )

    dead_qs = (
        products_qs.annotate(
            allocated_stock=Coalesce(Subquery(stock_subquery, output_field=IntegerField()), 0),
            recent_sales=Coalesce(Subquery(sales_subquery, output_field=IntegerField()), 0),
        )
        .annotate(nine_x_sales=F("recent_sales") * 9)
        .filter(allocated_stock__gt=0, nine_x_sales__lt=F("allocated_stock"))
        .values("id", "name", "allocated_stock", "recent_sales")
        .order_by("recent_sales", "-allocated_stock")[:limit]
    )
    dead_stock = [
        {
            "product_id": item["id"],
            "name": item["name"],
            "current_stock": item["allocated_stock"],
            "units_sold": item["recent_sales"],
        }
        for item in dead_qs
    ]

    # 3. Stock usage per shelf + product breakdown for shelf click drill-down
    shelves_qs = Shelf.objects.all()
    if filters.get("shelf_id"):
        shelves_qs = shelves_qs.filter(id=filters["shelf_id"])
    if filters.get("category"):
        shelves_qs = shelves_qs.filter(category=filters["category"])

    shelves_data = (
        shelves_qs.annotate(
            total_items=Coalesce(Sum("product_allocations__quantity"), 0),
            distinct_products=Count(
                "product_allocations__product",
                filter=Q(
                    product_allocations__quantity__gt=0,
                    product_allocations__product__is_deleted=False,
                ),
                distinct=True,
            ),
        )
        .values("id", "category", "max_shelf_capacity", "total_items", "distinct_products")
        .order_by("id")
    )

    # Map period sales by product_id without joining Sales onto Shelf allocations
    sales_by_product = dict(
        sales_qs.values("product_id")
        .annotate(total_sold=Coalesce(Sum("quantity_sold"), 0))
        .values_list("product_id", "total_sold")
    )

    # Group allocated products per shelf
    alloc_rows = (
        shelves_qs.filter(
            product_allocations__quantity__gt=0,
            product_allocations__product__is_deleted=False,
        )
        .values(
            "id",
            "max_shelf_capacity",
            "product_allocations__product__id",
            "product_allocations__product__name",
            "product_allocations__quantity",
        )
        .order_by("id", "-product_allocations__quantity")
    )

    products_by_shelf: dict[int, list[dict]] = {}
    for row in alloc_rows:
        pid = row["product_allocations__product__id"]
        products_by_shelf.setdefault(row["id"], []).append(
            {
                "product_id": pid,
                "name": row["product_allocations__product__name"],
                "current_stock": row["product_allocations__quantity"],
                "max_stock": row["max_shelf_capacity"] or 100,
                "units_sold": sales_by_product.get(pid, 0),
            }
        )

    shelf_utilization = []
    for s in shelves_data:
        cap = s["max_shelf_capacity"] or 0
        pctg = round((s["total_items"] / cap) * 100, 1) if cap > 0 else 0.0
        shelf_utilization.append(
            {
                "shelf_id": s["id"],
                "category": s["category"],
                "total_items": s["total_items"],
                "max_capacity": cap,
                "utilization_pctg": pctg,
                "distinct_products": s["distinct_products"],
                "products": products_by_shelf.get(s["id"], []),
            }
        )

    result = {
        "start_date": start_d.isoformat(),
        "end_date": end_d.isoformat(),
        "top_products": top_products,
        "dead_stock": dead_stock,
        "shelf_utilization": shelf_utilization,
    }

    cache.set(key, result, timeout=CACHE_TTL)
    return result


# ---------- Hourly Rush Heatmap & Daily Bar Curve ----------
HOURS_24 = list(range(24))  # 0..23 so frontend can slice custom shift hours or show full 24H
DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]


def get_sales_perf(filters: dict | None = None) -> dict:
    """Build 1-hour Day x Hour rush heatmap with top products per hour."""
    filters = filters or {}
    # bump cache prefix so old Redis payloads containing order_dots are ignored
    key = _cache_key("sales_timing_heatmap", filters)
    if (cached := cache.get(key)) is not None:
        return cached

    start_dt, end_dt, start_d, end_d = _resolve_date_range(filters, default_days=30)

    sales_qs = _apply_sales_filters(
        Sales.objects.filter(created_at__range=(start_dt, end_dt)),
        filters,
    )

    # 1. group sales by weekday, exact hour (0..23), and product in one DB query
    raw_slots = (
        sales_qs.annotate(
            weekday=ExtractWeekDay("created_at"),
            hour=ExtractHour("created_at"),
        )
        .values("weekday", "hour", "product_id", "product__name")
        .annotate(
            units=Coalesce(Sum("quantity_sold"), 0),
            revenue=Coalesce(Sum("total_revenue"), Decimal("0.00")),
            orders=Count("id"),
        )
    )

    # buckets to accumulate heatmap square totals and per-hour product leaderboards
    grid_totals = {}    # {(day_idx, hour): {"units": int, "revenue": float, "orders": int}}
    slot_products = {}  # {"day_idx-hour": {prod_id: {"name": str, "units_sold": int, "revenue": float}}}

    for row in raw_slots:
        day_idx = (row["weekday"] - 2) % 7  # shift Django Sunday=1..Saturday=7 into 0=Mon..6=Sun
        hour = int(row["hour"])             # 0..23
        slot_key = f"{day_idx}-{hour}"

        # add units & revenue into this exact Day x Hour square
        cell = grid_totals.setdefault((day_idx, hour), {"units": 0, "revenue": 0.0, "orders": 0})
        cell["units"] += row["units"]
        cell["revenue"] += float(row["revenue"])
        cell["orders"] += row["orders"]

        # track which products sold inside this exact Day x Hour slot
        prod_map = slot_products.setdefault(slot_key, {})
        p_entry = prod_map.setdefault(
            row["product_id"],
            {"product_id": row["product_id"], "name": row["product__name"], "units_sold": 0, "revenue": 0.0},
        )
        p_entry["units_sold"] += row["units"]
        p_entry["revenue"] += float(row["revenue"])

    # build all 168 squares (7 days x 24 hours) so empty hours still render cleanly as 0
    heatmap_matrix = []
    for day_idx, day_name in enumerate(DAY_NAMES):
        for hour in HOURS_24:
            stats = grid_totals.get((day_idx, hour), {"units": 0, "revenue": 0.0, "orders": 0})
            heatmap_matrix.append(
                {
                    "slot_key": f"{day_idx}-{hour}",
                    "day_idx": day_idx,
                    "day_name": day_name,
                    "hour": hour,
                    "hour_label": f"{hour:02d}:00",
                    "units_sold": stats["units"],
                    "revenue": round(stats["revenue"], 2),
                    "order_count": stats["orders"],
                }
            )

    # keep top 5 products per Day x Hour slot so clicking any square shows rush drivers instantly
    top_products_by_slot = {
        s_key: sorted(prods.values(), key=lambda x: x["units_sold"], reverse=True)[:5]
        for s_key, prods in slot_products.items()
    }

    # return only heatmap fields needed by SalesPerformance (order_dots & outlier math removed)
    result = {
        "start_date": start_d.isoformat(),
        "end_date": end_d.isoformat(),
        "hours": HOURS_24,
        "day_names": DAY_NAMES,
        "heatmap_matrix": heatmap_matrix,
        "top_products_by_slot": top_products_by_slot,
    }

    cache.set(key, result, timeout=CACHE_TTL)
    return result


# ---------- K-Means Product Strategy Clusters ----------
def get_product_segmentation(filters: dict | None = None) -> dict:
    """Cluster every active product by Units Sold (X) vs Net Profit (Y) into 4 strategy tribes."""
    filters = filters or {}
    key = _cache_key("product_clusters", filters)
    if (cached := cache.get(key)) is not None:
        return cached

    start_dt, end_dt, start_d, end_d = _resolve_date_range(filters, default_days=30)

    # grab active catalog products first so 0-sale products still show up in "Dead Weight"
    products_qs = Product.objects.filter(is_deleted=False)
    if filters.get("product_id"):
        products_qs = products_qs.filter(id=filters["product_id"])
    if filters.get("weather_type"):
        products_qs = products_qs.filter(type=filters["weather_type"])
    if filters.get("category"):
        products_qs = products_qs.filter(shelves__category=filters["category"]).distinct()

    # sum units sold, revenue, and net profit per product inside the chosen date window
    sales_qs = _apply_sales_filters(
        Sales.objects.filter(created_at__range=(start_dt, end_dt)),
        filters,
    )
    sales_map = {
        row["product_id"]: row
        for row in sales_qs.values("product_id").annotate(
            units_sold=Coalesce(Sum("quantity_sold"), 0),
            revenue=Coalesce(Sum("total_revenue"), Decimal("0.00")),
            profit=Coalesce(
                Sum(
                    ExpressionWrapper(
                        F("total_revenue") - (F("product__unit_cost") * F("quantity_sold")),
                        output_field=DecimalField(max_digits=12, decimal_places=2),
                    )
                ),
                Decimal("0.00"),
            ),
        )
    }

    raw_items = []
    for p in products_qs.order_by("id"):
        s = sales_map.get(p.id, {})
        units = int(s.get("units_sold", 0))
        rev = float(s.get("revenue", 0.0))
        profit = float(s.get("profit", 0.0))
        margin = round((profit / rev) * 100, 1) if rev > 0 else 0.0

        raw_items.append(
            {
                "product_id": p.id,
                "name": p.name,
                "weather_type": p.type,
                "current_stock": p.quantity,
                "units_sold": units,
                "total_revenue": round(rev, 2),
                "total_profit": round(profit, 2),
                "profit_margin_pct": margin,
            }
        )

    if not raw_items:
        result = {
            "start_date": start_d.isoformat(),
            "end_date": end_d.isoformat(),
            "cluster_summary": [],
            "product_dots": [],
        }
        cache.set(key, result, timeout=CACHE_TTL)
        return result

    # --- Inline 2D K-Means clustering on (units_sold, total_profit) ---
    points = [(item["units_sold"], item["total_profit"]) for item in raw_items]
    n = len(points)
    k = 4
    max_iter = 25

    if n < k:
        # fallback when fewer than 4 products exist: split by median X and median Y
        xs = sorted(p[0] for p in points)
        ys = sorted(p[1] for p in points)
        med_x = xs[n // 2]
        med_y = ys[n // 2]
        cluster_ids = [
            (1 if x >= med_x else 0) + (2 if y >= med_y else 0)
            for x, y in points
        ]
    else:
        # Z-score scale X (units) and Y (profit $) so big dollar figures don't overpower unit counts
        mean_x = sum(p[0] for p in points) / n
        mean_y = sum(p[1] for p in points) / n
        std_x = math.sqrt(sum((p[0] - mean_x) ** 2 for p in points) / n) or 1.0
        std_y = math.sqrt(sum((p[1] - mean_y) ** 2 for p in points) / n) or 1.0
        norm_pts = [((p[0] - mean_x) / std_x, (p[1] - mean_y) / std_y) for p in points]

        # start with 4 corner centroids (Low/Low, High/Low, Low/High, High/High) for consistent results
        centroids = [(-1.0, -1.0), (1.0, -1.0), (-1.0, 1.0), (1.0, 1.0)]
        cluster_ids = [0] * n

        # repeat assign-to-nearest-center -> move-center-to-average until dots stop switching groups
        for _ in range(max_iter):
            changed = False
            for i, (px, py) in enumerate(norm_pts):
                best_c = min(
                    range(k),
                    key=lambda c: (px - centroids[c][0]) ** 2 + (py - centroids[c][1]) ** 2,
                )
                if cluster_ids[i] != best_c:
                    cluster_ids[i] = best_c
                    changed = True

            if not changed:
                break

            for c in range(k):
                members = [norm_pts[i] for i in range(n) if cluster_ids[i] == c]
                if members:
                    centroids[c] = (
                        sum(m[0] for m in members) / len(members),
                        sum(m[1] for m in members) / len(members),
                    )

    # compute catalog averages so each cluster center gets an actionable business label
    avg_units = sum(item["units_sold"] for item in raw_items) / len(raw_items)
    avg_profit = sum(item["total_profit"] for item in raw_items) / len(raw_items)

    # map each raw cluster_id -> strategy tribe, and merge if two clusters fall into the same quadrant
    cid_to_label = {}
    summary_by_label = {}

    for cid in range(4):
        members = [raw_items[i] for i in range(len(raw_items)) if cluster_ids[i] == cid]
        if not members:
            continue
        c_units = sum(m["units_sold"] for m in members) / len(members)
        c_profit = sum(m["total_profit"] for m in members) / len(members)

        high_vol = c_units >= avg_units
        high_prof = c_profit >= avg_profit

        if high_vol and high_prof:
            label = "Star Winners"
            hint = "High demand & high profit — protect stock and keep prime shelf spots"
        elif high_vol and not high_prof:
            label = "Traffic Drivers"
            hint = "Sells fast at thin margins — bundle with higher-margin items"
        elif not high_vol and high_prof:
            label = "Niche Gems"
            hint = "Strong profit per sale — boost visibility to grow volume"
        else:
            label = "Dead Weight"
            hint = "Low volume & weak profit — reduce reorder quantities or discount"

        cid_to_label[cid] = (label, hint)

        # merge stats under the same label so the frontend legend never shows duplicate tribe names
        if label not in summary_by_label:
            summary_by_label[label] = {
                "label": label,
                "action_hint": hint,
                "count": 0,
                "_sum_units": 0.0,
                "_sum_profit": 0.0,
            }
        summary_by_label[label]["count"] += len(members)
        summary_by_label[label]["_sum_units"] += sum(m["units_sold"] for m in members)
        summary_by_label[label]["_sum_profit"] += sum(m["total_profit"] for m in members)

    # finalize clean averages per strategy tribe
    cluster_summary = [
        {
            "label": info["label"],
            "action_hint": info["action_hint"],
            "count": info["count"],
            "avg_units": round(info["_sum_units"] / info["count"], 1),
            "avg_profit": round(info["_sum_profit"] / info["count"], 2),
        }
        for info in summary_by_label.values()
    ]

    # attach tribe label & action hint to every product dot
    for idx, item in enumerate(raw_items):
        label, hint = cid_to_label[cluster_ids[idx]]
        item["cluster_label"] = label
        item["action_hint"] = hint

    result = {
        "start_date": start_d.isoformat(),
        "end_date": end_d.isoformat(),
        "avg_units_threshold": round(avg_units, 1),
        "avg_profit_threshold": round(avg_profit, 2),
        "cluster_summary": cluster_summary,
        "product_dots": raw_items,
    }

    cache.set(key, result, timeout=CACHE_TTL)
    return result


def invalidate_analytics_cache() -> None:
    """Clear cached analytics in Redis when new sales or predictions are saved."""
    conn = get_redis_connection("default")
    keys = conn.keys("*analytics:*")
    if keys:
        conn.delete(*keys)
