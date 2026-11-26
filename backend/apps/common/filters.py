from rest_framework.filters import OrderingFilter


class StableOrderingFilter(OrderingFilter):
    """
    OrderingFilter that always appends a primary-key tie-breaker.

    Sorting on a non-unique column (e.g. created_at, name) alone can return
    rows with equal sort keys in any order, so records could repeat or vanish
    between pages. Appending "-id" makes every ordering total and therefore
    deterministic.
    """

    tie_breaker = "-id"

    def get_ordering(self, request, queryset, view):
        ordering = list(super().get_ordering(request, queryset, view) or [])
        if not any(field.lstrip("-") in {"id", "pk"} for field in ordering):
            ordering.append(self.tie_breaker)
        return ordering
