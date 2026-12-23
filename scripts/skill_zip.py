"""Build or check the portable Markdown-only skill in an exclusive ZIP."""
import io
from pathlib import Path
import sys
from zipfile import ZIP_STORED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
PATHS = ["SKILL.md", "references/mental-models.md", "references/bias-catalog.md",
         "templates/thinking-ledger.md", "templates/report-review.md"]


def contents():
    for name in PATHS:
        path = ROOT / name
        if path.is_symlink() or not path.is_file() or path.parent.is_symlink():
            raise ValueError("Expected a regular Markdown source")
        yield "falsify/" + name, path.read_text(encoding="utf-8").encode("utf-8")


def build():
    buffer = io.BytesIO()
    with ZipFile(buffer, "w", ZIP_STORED) as archive:
        for name, data in contents():
            entry = ZipInfo(name, (1980, 1, 1, 0, 0, 0))
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, data)
    return buffer.getvalue()


def main():
    option = sys.argv[1:]
    data = build()
    with ZipFile(io.BytesIO(data)) as archive:
        expected = dict(contents())
        if archive.testzip() or archive.namelist() != list(expected):
            raise ValueError("Unexpected skill archive layout")
        for name, source in expected.items():
            if archive.read(name) != source:
                raise ValueError("Unexpected skill archive contents")
    if option == ["--check"]:
        if data != (ROOT / "assets/falsify-skill.zip").read_bytes():
            raise ValueError("Refresh assets/falsify-skill.zip from the canonical skill")
        print("Portable skill verified. Five Markdown files, fixed timestamps.")
    elif len(option) == 1 and option[0].endswith(".zip"):
        with Path(option[0]).open("xb") as f:
            f.write(data)
    else:
        raise SystemExit("Use --check or a new .zip path")


if __name__ == "__main__":
    main()
