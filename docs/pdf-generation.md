# PDF generation

The Node.js download route loads PDFKit on demand. Server-controlled templates use A4 or US Letter, selectable blue or ink accents, optional cover and contents, tables with repeating headers, count bars, and numbered pages. The renderer reads packaged Noto Sans Latin and Bengali fonts from fixed paths. It uses local text and drawing commands and has no URL fetch, remote images, file-path inputs, or project-code execution.

The PDF uses the same captured data as JSON. The optional contents list identifies sections. Complex scripts outside the bundled fonts, accessible PDF tagging, linked contents, page numbers in the contents and institution-specific logos remain open. Bengali uses an embedded Type 3 vector glyph per shaped line and a logical ToUnicode mapping. Some viewers select a whole shaped line.

For an isolated sample, set `CODESYNC_ACADEMIC_SAMPLE_DIR` to a writable directory and run `npm test -- tests/academic.test.ts`. The test writes a synthetic PDF and ZIP. Render each page with Poppler `pdftoppm -r 95 -png` and use an independent extractor such as pypdf to check the output. The sample should show one qualifying completed task, one editing signal, one self-reported research contribution and a Bengali paragraph. See the testing log for the checks actually performed.

Run `python scripts/verify-academic-pdfs.py <sample-directory>` with pypdf and pdfplumber after generating the three fixture PDFs.
