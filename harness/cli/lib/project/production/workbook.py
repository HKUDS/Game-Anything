"""Convert typed XLSX sheets into immutable build inputs. Requires openpyxl."""
import argparse
import hashlib
import json
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile

from openpyxl import load_workbook


def convert(path):
    """Read one workbook revision and preserve sheet and cell order."""
    # Parse and fingerprint the same bytes even if the editor saves again.
    data = path.read_bytes()
    with ZipFile(BytesIO(data)) as archive:
        if sum(item.file_size for item in archive.infolist()) > 64 * 1024 * 1024:
            raise ValueError("Unpacked workbook exceeds 64 MiB")
    book = load_workbook(BytesIO(data), read_only=True, data_only=False, keep_links=False)
    sheets = []
    try:
        for sheet in book.worksheets:
            if (sheet.max_row or 0) > 10001 or (sheet.max_column or 0) > 100:
                raise ValueError(f"Oversized sheet {sheet.title}")
            # Do not let a stale dimension in a saved XLSX silently truncate data.
            sheet.reset_dimensions()
            rows = []
            for number, cells in enumerate(sheet.iter_rows(), 1):
                if number > 10001 or not cells or len(cells) > 100:
                    raise ValueError(f"Invalid row size at {sheet.title}!R{number}")
                row = []
                for index, cell in enumerate(cells, 1):
                    if cell.data_type in ("f", "e") or cell.value is None or cell.is_date:
                        raise ValueError(f"Invalid value at {sheet.title}!R{number}C{index}")
                    value = cell.value
                    row.append(str(value).lower() if isinstance(value, bool) else str(value))
                if rows and len(row) != len(rows[0]):
                    raise ValueError(f"Wrong width at {sheet.title}!R{number}")
                rows.append(row)
            if len(rows) < 2:
                raise ValueError(f"Missing data in {sheet.title}")
            sheets.append({"name": sheet.title, "columns": rows[0], "rows": rows[1:]})
    finally:
        book.close()
    return {"source": hashlib.sha256(data).hexdigest(), "sheets": sheets}


def main():
    """Append one or more source revisions without replacing existing history."""
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    parser.add_argument("books", type=Path, nargs="+")
    parser.add_argument("--base", type=Path)
    args = parser.parse_args()
    history = json.loads(args.base.read_text(encoding="utf8"))["history"] if args.base else []
    history.extend(convert(path) for path in args.books)
    with args.output.open("x", encoding="utf8") as handle:
        json.dump({"history": history, "active": len(history)}, handle, ensure_ascii=False, indent=2)


if __name__ == "__main__":
    main()
