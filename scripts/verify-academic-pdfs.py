"""Verify the synthetic PDF samples emitted by the academic Vitest suite."""
import sys
from pathlib import Path

import pdfplumber
from pypdf import PdfReader

root = Path(sys.argv[1])
samples = {
    "sample-academic-report.pdf": (
        "The monitor records one reading per minute.",
        "বাংলা প্রকল্প প্রতিবেদন",
        "Mixed বাংলা যুক্তাক্ষর report",
    ),
    "sample-academic-english.pdf": ("English sample for independent extraction.",),
    "sample-academic-bengali.pdf": ("শিক্ষার্থীর প্রকল্প প্রতিবেদন", "বাংলা যুক্তাক্ষর পরীক্ষা"),
}
for filename, phrases in samples.items():
    path = root / filename
    reader = PdfReader(path)
    extracted = "\n".join(page.extract_text() for page in reader.pages)
    with pdfplumber.open(path) as document:
        for phrase in phrases:
            assert phrase in extracted, (filename, phrase)
            matches = [
                hit for page in document.pages for hit in page.search(phrase, regex=False)
            ]
            assert any(hit["x1"] > hit["x0"] and hit["bottom"] > hit["top"] for hit in matches), (
                filename, phrase
            )
    print(f"{filename}: {len(reader.pages)} pages, exact text and search positions verified")
