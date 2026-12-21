#!/usr/bin/env python3
"""Assemble the self-contained index.html from the adjacent source files."""
from pathlib import Path

SRC = Path(__file__).resolve().parent


def read(name):
    return (SRC / name).read_bytes()


def main():
    app = b"\n".join((
        read("numeric_base.js"),
        read("exact_solutions.js"),
        read("live_solutions.js"),
        read("animated_solution.js"),
        read("zoom_app.js"),
    ))
    css = b"\n".join(read(name) for name in (
        "vibrant.css", "numeric.css", "animated_solution.css", "compact.css",
    ))
    zoom_css = b"\n".join(read(name) for name in ("zoom.css", "bilingual.css"))
    html = (read("zoom_template.html")
            .replace(b"#122337", b"#302179")
            .replace(b"/*__CSS__*/", css)
            .replace(b"/*__ZOOM_CSS__*/", zoom_css)
            .replace(b"/*__GEOMETRY__*/", read("locus_geometry.js"))
            .replace(b"/*__APP__*/", app))
    output = SRC.parent / "index.html"
    output.write_bytes(html)
    print(f"Assembled {output} ({len(html)} bytes)")


if __name__ == "__main__":
    main()
