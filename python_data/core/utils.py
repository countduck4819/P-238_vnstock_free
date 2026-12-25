import os, time

from core.atomic_json import write_json_atomic
from core.paths import DATA_DIR

EXPORT_DIR = DATA_DIR

def save_json(filename, data):
    try:
        file_path = os.path.join(EXPORT_DIR, filename)
        write_json_atomic(file_path, data, indent=2, default=str)
        print(f"Saved {filename} ({len(data)} records) at {time.strftime('%Y-%m-%d %H:%M:%S')}")
    except Exception as e:
        print(f"Lỗi khi lưu {filename}:", e)
