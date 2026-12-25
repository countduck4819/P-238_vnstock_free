"""Ghi JSON theo kiểu thay file một lần.

NestJS đọc trực tiếp các file cache này. Ghi đè tại chỗ khiến nó có lúc đọc
phải file mới ghi được một nửa, nên luôn ghi ra file tạm rồi đổi tên.
"""

from __future__ import annotations

import json
import os
import tempfile


def write_json_atomic(path, data, **dump_options) -> None:
    directory = os.path.dirname(os.fspath(path)) or "."
    os.makedirs(directory, exist_ok=True)

    handle, temp_path = tempfile.mkstemp(dir=directory, prefix=".", suffix=".tmp")
    try:
        with os.fdopen(handle, "w", encoding="utf-8") as file:
            json.dump(data, file, ensure_ascii=False, **dump_options)
        # mkstemp tạo quyền 600; NestJS chạy ở container khác vẫn cần đọc được.
        os.chmod(temp_path, 0o644)
        os.replace(temp_path, path)
    except BaseException:
        if os.path.exists(temp_path):
            os.unlink(temp_path)
        raise
