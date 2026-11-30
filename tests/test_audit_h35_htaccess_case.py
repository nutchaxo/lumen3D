import re, pathlib
src = (pathlib.Path(__file__).resolve().parent.parent / "api" / ".htaccess").read_text(encoding="utf-8")
m = re.search(r'<FilesMatch "([^"]+)"', src)
assert m, "FilesMatch missing"
assert m.group(1).startswith("(?i)"), "deny pattern must be case-insensitive"
print("ok")
