import pdfplumber
from pathlib import Path


def extract_pdf_text(pdf_path: str | Path) -> str:
    """
    Extract all text from a PDF file and return as a string.

    Args:
        pdf_path: Path to the PDF file

    Returns:
        All extracted text as a single string
    """
    # Convert to Path object for consistent handling
    pdf_path = Path(pdf_path)

    # Validate that the PDF file exists before attempting to open
    if not pdf_path.exists():
        raise FileNotFoundError(f"PDF file not found: {pdf_path}")

    try:
        with pdfplumber.open(pdf_path) as pdf:
            page_texts: list[str] = []
            for page in pdf.pages:
                # Attempt primary text extraction method
                text = page.extract_text()
                # Fallback: if primary extraction fails or is too short, use words
                if not text or len(text.strip()) < 10:
                    try:
                        # Extract individual words and join them as fallback method
                        words = page.extract_words(use_text_flow=True)
                        if words:
                            text = " ".join(w.get("text", "") for w in words).strip()
                    except Exception:
                        pass
                # Only add non-empty pages to the result
                if text:
                    page_texts.append(text)
            # Join all pages with double newlines for readability
            return ("\n\n".join(page_texts)).strip()

    except Exception as e:
        raise Exception(f"Error processing PDF: {e}")

