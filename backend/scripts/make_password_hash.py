"""生成登录密码哈希，避免在环境变量里保存明文密码。

用法：
    python scripts/make_password_hash.py "你的密码"
输出示例：
    ADMIN_PASSWORD_HASH=pbkdf2_sha256$260000$xxxx$yyyy
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.security import pbkdf2_hash  # noqa: E402


def main() -> None:
    if len(sys.argv) < 2:
        print("用法: python scripts/make_password_hash.py <密码>")
        raise SystemExit(1)
    print("ADMIN_PASSWORD_HASH=" + pbkdf2_hash(sys.argv[1]))


if __name__ == "__main__":
    main()
