"""Chỉ báo phiên gần nhất và cập nhật cache nến khi giá bị điều chỉnh."""
from __future__ import annotations

import json
import sys
from datetime import date, timedelta
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "python_data"))

from core import market_stats  # noqa: E402
from core.fetchers import stock_fetcher  # noqa: E402


def _rows(closes: list[float], start: date = date(2025, 1, 1)) -> list[dict]:
    return [
        {
            "time": (start + timedelta(days=index)).isoformat(),
            "open": close,
            "high": close + 1,
            "low": close - 1,
            "close": close,
            "volume": 1000 + index,
        }
        for index, close in enumerate(closes)
    ]


def test_summary_uses_the_last_two_sessions():
    summary = market_stats.summarize_candles("FPT", _rows([100, 110, 99]))

    assert summary["price"] == 99
    assert summary["prevClose"] == 110
    assert summary["change"] == -10.0
    assert summary["isIndex"] is False
    # Chưa đủ phiên thì không bịa số.
    assert summary["ma20"] is None
    assert summary["rsi14"] is None
    assert summary["high52w"] is None


def test_summary_indicators_with_full_history():
    closes = [50 + index * 0.1 for index in range(260)]
    summary = market_stats.summarize_candles("VNINDEX", _rows(closes))

    assert summary["isIndex"] is True
    assert summary["ma20"] == pytest.approx(sum(closes[-20:]) / 20, abs=0.01)
    assert summary["ma50"] == pytest.approx(sum(closes[-50:]) / 50, abs=0.01)
    assert summary["rsi14"] == 100.0
    assert summary["high52w"] == closes[-1] + 1
    assert summary["low52w"] == closes[-250] - 1


def test_summary_needs_two_valid_sessions():
    assert market_stats.summarize_candles("FPT", _rows([100])) is None
    broken = _rows([100, 101])
    broken[0]["close"] = None
    assert market_stats.summarize_candles("FPT", broken) is None


def test_rsi_matches_wilder_reference():
    # Bộ số mẫu quen thuộc của StockCharts cho RSI(14).
    closes = [
        44.3389, 44.0902, 44.1497, 43.6124, 44.3278, 44.8264, 45.0955, 45.4245,
        45.8433, 46.0826, 45.8931, 46.0328, 45.6140, 46.2820, 46.2820,
    ]
    assert market_stats.rsi(closes) == pytest.approx(70.53, abs=0.02)
    assert market_stats.rsi([10.0] * 20) == 50.0


@pytest.fixture
def cache(tmp_path, monkeypatch):
    monkeypatch.setattr(stock_fetcher, "CACHE_DIR", tmp_path)
    monkeypatch.setattr(stock_fetcher, "_last_attempt", {})
    cached = _rows([100, 102, 104, 106])
    (tmp_path / "FPT.json").write_text(json.dumps(cached), encoding="utf-8")
    monkeypatch.setattr(
        stock_fetcher, "get_target_trading_day", lambda: "2025-01-05"
    )
    return cached


def test_update_appends_new_session(cache, monkeypatch):
    calls = []

    def fake_fetch(symbol, start, end):
        calls.append(start)
        return _rows([100, 102, 104, 106, 108])

    monkeypatch.setattr(stock_fetcher, "_fetch_from_api", fake_fetch)
    data = stock_fetcher.fetch_stock("FPT", "2015-01-01", "2025-01-05")

    assert [row["close"] for row in data] == [100, 102, 104, 106, 108]
    assert len(calls) == 1


def test_update_reloads_history_after_a_price_adjustment(cache, monkeypatch):
    adjusted = _rows([50, 51, 52, 53, 54])
    calls = []

    def fake_fetch(symbol, start, end):
        calls.append(start)
        return adjusted if start == stock_fetcher.HISTORY_START else adjusted[2:]

    monkeypatch.setattr(stock_fetcher, "_fetch_from_api", fake_fetch)
    data = stock_fetcher.fetch_stock("FPT", "2015-01-01", "2025-01-05")

    assert [row["close"] for row in data] == [50, 51, 52, 53, 54]
    assert calls[-1] == stock_fetcher.HISTORY_START


def test_failed_reload_keeps_the_old_consistent_cache(cache, monkeypatch):
    def fake_fetch(symbol, start, end):
        return [] if start == stock_fetcher.HISTORY_START else _rows([50, 51, 52, 53, 54])

    monkeypatch.setattr(stock_fetcher, "_fetch_from_api", fake_fetch)
    data = stock_fetcher.fetch_stock("FPT", "2015-01-01", "2025-01-05")

    assert [row["close"] for row in data] == [100, 102, 104, 106]
