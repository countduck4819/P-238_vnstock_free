import re
import sys

from flask import Flask, json, jsonify, request
from flask_cors import CORS
from routes import blueprints
from scheduler import start_scheduler
from waitress import serve

app = Flask(__name__)
CORS(app, resources={r"/api/*": {"origins": "*"}})

SYMBOL_PATTERN = re.compile(r"[A-Za-z0-9]{2,12}")


@app.before_request
def reject_invalid_symbol():
    """`symbol` được ghép vào tên file cache nên chỉ nhận chữ và số."""
    symbol = (request.view_args or {}).get("symbol")
    if symbol is not None and not SYMBOL_PATTERN.fullmatch(symbol.strip()):
        return jsonify({"error": "Mã chứng khoán không hợp lệ"}), 400


@app.route("/")
def index():
    return json.dumps({
        "service": "FinSight Python Data & AI Service",
        "status": "online",
        "web_ui": "http://localhost:3000",
        "api_endpoints": [
            "/api/stock/<symbol>",
            "/api/listing",
            "/api/vnindex",
            "/api/finance/<symbol>",
            "/api/news",
            "/api/wave-h120/latest",
            "/api/wave-v6/latest",
            "/health"
        ]
    }), 200, {"Content-Type": "application/json"}

@app.route("/health")
@app.route("/api/health")
def health():
    return json.dumps({"status": "ok"}), 200, {"Content-Type": "application/json"}

# Cấu hình toàn cục để Flask JSON không escape unicode
app.config['JSON_AS_ASCII'] = False

# Đảm bảo provider JSON mới của Flask (>=2.3) cũng dùng UTF-8
json.provider.DefaultJSONProvider.ensure_ascii = False

# (Tuỳ chọn, nhưng nên có) đảm bảo output console UTF-8
sys.stdout.reconfigure(encoding='utf-8')

# Đăng ký blueprint cho các route
for bp in blueprints:
    app.register_blueprint(bp)


if __name__ == "__main__":
    # Khởi động scheduler chạy nền (auto update mỗi 1 tiếng)
    start_scheduler()

    # Waitress thay cho server phát triển của Flask. Phải là một tiến trình duy
    # nhất vì giới hạn tần suất và cache vnstock nằm trong bộ nhớ.
    serve(app, host="0.0.0.0", port=6060, threads=16)
