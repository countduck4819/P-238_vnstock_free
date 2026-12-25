import json
import os
import threading
import time
from datetime import datetime, timedelta

from core import vnstock_client
from core.fetchers import fetch_stock
from core.market_stats import summarize_candles
from core.paths import data_path
from flask import Blueprint, jsonify, request

stock_bp = Blueprint("stock_bp", __name__)

HISTORY_START = "2015-01-01"
OVERVIEW_CACHE_SECONDS = 15
OVERVIEW_REFRESH_SECONDS = 300

# Tên hiển thị -> mã thử lần lượt ở nguồn dữ liệu.
MARKET_INDICES = {
    "VNINDEX": ("VNINDEX",),
    "VN30": ("VN30",),
    "HNXINDEX": ("HNXINDEX",),
    "UPCOMINDEX": ("UPCOMINDEX", "UPINDEX"),
}

# Luôn giữ sẵn giá các mã này (VN30) kể cả khi chưa ai mở trang của chúng.
DEFAULT_WARM_SYMBOLS = (
    "ACB,BCM,BID,BVH,CTG,FPT,GAS,GVR,HDB,HPG,LPB,MBB,MSN,MWG,PLX,"
    "SAB,SHB,SSB,SSI,STB,TCB,TPB,VCB,VHM,VIB,VIC,VJC,VNM,VPB,VRE"
)
WARM_SYMBOLS = [
    symbol.strip().upper()
    for symbol in os.environ.get(
        "STOCK_WARM_SYMBOLS", DEFAULT_WARM_SYMBOLS
    ).split(",")
    if symbol.strip()
]


@stock_bp.route("/api/stock/<symbol>")
def get_stock(symbol):
    try:
        end = datetime.today()
        start_str = request.args.get("start", HISTORY_START)
        end_str = request.args.get("end", end.strftime("%Y-%m-%d"))

        data = fetch_stock(symbol.upper(), start_str, end_str)
        return jsonify(data)
    except Exception as e:
        print(f"❌ Lỗi fetch {symbol}:", e)
        return jsonify({"error": "Không lấy được dữ liệu giá"}), 500


_overview_cache = {}
_overview_last_fetch = 0.0

# Tóm tắt từng file nến kèm mtime: chỉ file vừa đổi mới phải đọc lại.
_summary_cache: dict[str, tuple[int, dict | None]] = {}
_index_summaries: dict[str, dict] = {}


def _build_overview_from_candles():
    overview = {}
    stocks_dir = data_path("stocks")
    if not os.path.exists(stocks_dir):
        return overview

    for fname in os.listdir(stocks_dir):
        if not fname.endswith(".json") or fname.startswith("."):
            continue
        sym = fname[:-5].upper()
        path = os.path.join(stocks_dir, fname)
        try:
            mtime = os.stat(path).st_mtime_ns
            cached = _summary_cache.get(sym)
            if cached is None or cached[0] != mtime:
                with open(path, encoding="utf-8") as f:
                    rows = json.load(f)
                summary = (
                    summarize_candles(sym, rows)
                    if isinstance(rows, list)
                    else None
                )
                cached = (mtime, summary)
                _summary_cache[sym] = cached
            if cached[1]:
                overview[sym] = cached[1]
        except Exception as exc:
            print(f"⚠️ Bỏ qua cache {fname}: {exc}")
    return overview


def _symbols_to_refresh():
    stocks_dir = data_path("stocks")
    cached = []
    if os.path.exists(stocks_dir):
        cached = [
            fname[:-5].upper()
            for fname in os.listdir(stocks_dir)
            if fname.endswith(".json") and not fname.startswith(".")
        ]
    return list(dict.fromkeys([*cached, *WARM_SYMBOLS]))


def _refresh_indices():
    today = datetime.today()
    start = (today - timedelta(days=400)).strftime("%Y-%m-%d")

    for name, source_symbols in MARKET_INDICES.items():
        for source_symbol in source_symbols:
            try:
                df = vnstock_client.index_history(
                    source_symbol, start, today.strftime("%Y-%m-%d")
                )
                rows = [
                    {**row, "time": str(row["time"])[:10]}
                    for row in df.to_dict("records")
                ]
                summary = summarize_candles(name, rows)
                if summary:
                    _index_summaries[name] = summary
                    break
            except Exception as exc:
                print(f"⚠️ Không cập nhật được chỉ số {source_symbol}: {exc}")


_overview_refresh_lock = threading.Lock()
_overview_refreshing = False
_overview_last_refresh = 0.0


def _refresh_market_data():
    """Cập nhật chỉ số và nến, chạy nền và tuần tự để giữ quota free."""
    global _overview_refreshing, _overview_last_refresh

    try:
        _refresh_indices()
        today = datetime.today().strftime("%Y-%m-%d")

        for sym in _symbols_to_refresh():
            try:
                fetch_stock(sym, HISTORY_START, today)
            except Exception as exc:
                print(f"⚠️ Không cập nhật được {sym}: {exc}")
    finally:
        with _overview_refresh_lock:
            _overview_refreshing = False
            _overview_last_refresh = time.time()


def _start_overview_refresh():
    global _overview_refreshing

    with _overview_refresh_lock:
        recently = time.time() - _overview_last_refresh < OVERVIEW_REFRESH_SECONDS
        if _overview_refreshing or recently:
            return

        _overview_refreshing = True

    threading.Thread(
        target=_refresh_market_data,
        name="stocks-overview-refresh",
        daemon=True,
    ).start()


@stock_bp.route("/api/stocks/overview")
def get_stocks_overview():
    """Giá, % thay đổi và chỉ báo của phiên đã đóng gần nhất."""
    global _overview_cache, _overview_last_fetch
    now = time.time()

    if _overview_cache and now - _overview_last_fetch < OVERVIEW_CACHE_SECONDS:
        return jsonify(_overview_cache)

    # Cập nhật chạy nền: request không phải chờ hàng trăm lượt gọi vnstock.
    _start_overview_refresh()

    overview = {**_build_overview_from_candles(), **_index_summaries}
    if overview:
        _overview_cache = overview
        _overview_last_fetch = now
    return jsonify(_overview_cache)
