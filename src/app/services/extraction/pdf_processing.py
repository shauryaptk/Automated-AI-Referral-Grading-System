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
    pdf_path = Path(pdf_path)

    if not pdf_path.exists():
        raise FileNotFoundError(f"PDF file not found: {pdf_path}")

    try:
        with pdfplumber.open(pdf_path) as pdf:
            page_texts: list[str] = []
            for page in pdf.pages:
                text = page.extract_text()
                # Fallback: if primary extraction fails or is too short, use words
                if not text or len(text.strip()) < 10:
                    try:
                        words = page.extract_words(use_text_flow=True)
                        if words:
                            text = " ".join(w.get("text", "") for w in words).strip()
                    except Exception:
                        pass
                if text:
                    page_texts.append(text)
            return ("\n\n".join(page_texts)).strip()

    except Exception as e:
        raise Exception(f"Error processing PDF: {e}")


# Example for testing
if __name__ == "__main__":

    text = extract_pdf_text(
        "/Users/mehulkilla/Documents/Uni/Year4/761/project-project-team-4/Referral Dummy Data/David Kumar Document.pdf"
    )
    print(text)
