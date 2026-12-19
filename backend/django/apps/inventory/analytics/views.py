from datetime import date
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .services import (
    get_kpis_summary, get_sales_trends,
    get_inventory_health,
    get_sales_perf,
    get_product_segmentation,
)


def _extract_filters(request, default_days: int = 30) -> tuple[dict | None, str | None]:
    """Read and validate optional query params from the frontend."""
    params = request.query_params
    filters = {}

    # check if frontend sent custom calendar dates (start_date & end_date)
    if params.get("start_date") or params.get("end_date"):
        try:
            date.fromisoformat(params.get("start_date", ""))
            date.fromisoformat(params.get("end_date", ""))
            filters["start_date"] = params["start_date"]
            filters["end_date"] = params["end_date"]
        except ValueError:
            return None, "start_date and end_date must be valid YYYY-MM-DD dates."
    else:
        # otherwise use quick preset days (like 7, 14, 30) and make sure it's a valid number
        try:
            days = int(params.get("days", default_days))
            if days < 1 or days > 365:
                return None, "days must be between 1 and 365."
            filters["days"] = days
        except ValueError:
            return None, "days must be an integer."

    # validate optional IDs and list limits (must be whole positive numbers)
    for key in ("product_id", "shelf_id", "limit"):
        if params.get(key) is not None:
            try:
                val = int(params[key])
                if val < 1:
                    return None, f"{key} must be positive."
                filters[key] = val
            except ValueError:
                return None, f"{key} must be an integer."

    # normalize optional dropdown text filters to UPPERCASE so they match DB choices
    if params.get("category"):
        filters["category"] = params["category"].upper()
    if params.get("weather_type"):
        filters["weather_type"] = params["weather_type"].upper()

    return filters, None


class FinancialAnalyticAPIView(APIView):
    # block unauthenticated visitors
    permission_classes = [IsAuthenticated]

    def get(self, request):
        # clean & validate URL query params first; stop early if user sent bad inputs
        filters, error = _extract_filters(request, default_days=30)
        if error:
            return Response({"detail": error}, status=status.HTTP_400_BAD_REQUEST)
        # combine top KPI cards + daily chart line into 1 response so frontend only calls once
        return Response(
            {
                "kpis": get_kpis_summary(filters),
                "sales_trends": get_sales_trends(filters),
            },
            status=status.HTTP_200_OK,
        )


class InventoryHealthAnalyticsAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        # validate filters then return top sellers, dead stock, and shelf capacity bars
        filters, error = _extract_filters(request, default_days=30)
        if error:
            return Response({"detail": error}, status=status.HTTP_400_BAD_REQUEST)
        return Response(get_inventory_health(filters), status=status.HTTP_200_OK)


class SalesPerformanceAnalyticsAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        filters, error = _extract_filters(request, default_days=30) # validate date/category/weather query params first; return 400 early if invalid
        if error:
            return Response({"detail": error}, status=status.HTTP_400_BAD_REQUEST)
        return Response(get_sales_perf(filters), status=status.HTTP_200_OK)


class ProductClustersAnalyticsAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        filters, error = _extract_filters(request, default_days=30) # validate filters then return 4 K-Means product clusters + action hints
        if error:
            return Response({"detail": error}, status=status.HTTP_400_BAD_REQUEST)
        return Response(get_product_segmentation(filters), status=status.HTTP_200_OK)
