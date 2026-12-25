"""Chỉ báo của phiên gần nhất, tính từ nến ngày đã cache.

Hàm thuần, không gọi mạng. Chỉ báo thiếu dữ liệu trả ``None`` thay vì một con
số ước lượng, để giao diện hiện "—" và bộ lọc loại mã đó ra.
"""

from __future__ import annotations

import math

SESSIONS_PER_YEAR = 250
SESSIONS_PER_MONTH = 21
RSI_PERIOD = 14

# Tên chỉ số dùng chung; các mã này không phải cổ phiếu.
INDEX_SYMBOLS = {"VNINDEX", "HNXINDEX", "UPCOMINDEX", "VN30", "VN100", "HNX30"}


def _number(value) -> float | None:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if math.isfinite(number) else None


def _mean(values: list[float], window: int) -> float | None:
    if len(values) < window:
        return None
    return sum(values[-window:]) / window


def _rounded(value: float | None, digits: int = 2) -> float | None:
    return None if value is None else round(value, digits)


def rsi(closes: list[float], period: int = RSI_PERIOD) -> float | None:
    """RSI theo cách làm trơn của Wilder, giống các phần mềm biểu đồ."""
    if len(closes) <= period:
        return None

    deltas = [b - a for a, b in zip(closes, closes[1:])]
    gain = sum(max(d, 0.0) for d in deltas[:period]) / period
    loss = sum(max(-d, 0.0) for d in deltas[:period]) / period

    for delta in deltas[period:]:
        gain = (gain * (period - 1) + max(delta, 0.0)) / period
        loss = (loss * (period - 1) + max(-delta, 0.0)) / period

    if gain == 0 and loss == 0:
        return 50.0
    if loss == 0:
        return 100.0
    return 100 - 100 / (1 + gain / loss)


def summarize_candles(symbol: str, rows: list[dict]) -> dict | None:
    """Tóm tắt phiên cuối của ``rows`` (đã sắp theo ngày tăng dần)."""
    candles = []
    for row in rows:
        close = _number(row.get("close"))
        if close is None or close <= 0:
            continue
        high = _number(row.get("high"))
        low = _number(row.get("low"))
        candles.append(
            {
                "time": str(row.get("time", ""))[:10],
                "close": close,
                "high": high if high and high > 0 else close,
                "low": low if low and low > 0 else close,
                "volume": _number(row.get("volume")) or 0.0,
            }
        )

    if len(candles) < 2:
        return None

    last, prev = candles[-1], candles[-2]
    closes = [candle["close"] for candle in candles]
    year = candles[-SESSIONS_PER_YEAR:]
    full_year = len(year) == SESSIONS_PER_YEAR
    month_ago = (
        closes[-1 - SESSIONS_PER_MONTH]
        if len(closes) > SESSIONS_PER_MONTH
        else None
    )

    return {
        "price": last["close"],
        "change": round((last["close"] / prev["close"] - 1) * 100, 2),
        "prevClose": prev["close"],
        "high": last["high"],
        "low": last["low"],
        "volume": last["volume"],
        "time": last["time"],
        "isIndex": symbol in INDEX_SYMBOLS,
        "avgVolume20": _rounded(
            _mean([candle["volume"] for candle in candles], 20), 0
        ),
        "change1m": (
            round((last["close"] / month_ago - 1) * 100, 2)
            if month_ago
            else None
        ),
        "ma20": _rounded(_mean(closes, 20)),
        "ma50": _rounded(_mean(closes, 50)),
        "rsi14": _rounded(rsi(closes)),
        "high52w": max(c["high"] for c in year) if full_year else None,
        "low52w": min(c["low"] for c in year) if full_year else None,
    }
