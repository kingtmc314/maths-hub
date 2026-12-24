#!/usr/bin/env python3
import re, sys

def strip(path):
    with open(path, "r") as f:
        content = f.read()
    original = len(content)
    new = re.sub(r"""<script\s+id="manus-runtime"[^>]*>.*?</script>""", "", content, flags=re.DOTALL)
    with open(path, "w") as f:
        f.write(new)
    print(f"Removed {original - len(new):,} bytes from {path}")

strip(sys.argv[1] if len(sys.argv) > 1 else "index.html")
