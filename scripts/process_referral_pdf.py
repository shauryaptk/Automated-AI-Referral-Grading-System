#!/usr/bin/env python3
"""
CLI script for processing referral PDF documents.
"""

import argparse
import asyncio
import logging
import os
import sys
import uuid
from pathlib import Path
from typing import Optional
import orjson

# Add src to path for imports
sys.path.insert(0, str(Path(__file__).parent.parent / "src"))

from app.common.bus import Bus, settings
from app.common.schemas import ReferralPayload
from app.services.extraction.util.pdf_processing import extract_pdf_text
from app.logger.db import SupabaseDB


def setup_logging(verbose: bool = False) -> None:
    """Configure logging based on verbosity level."""
    level = logging.DEBUG if verbose else logging.INFO
    logging.basicConfig(
        level=level,
        format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
        datefmt='%Y-%m-%d %H:%M:%S'
    )


def validate_pdf_path(pdf_path: str) -> Path:
    """
    Validate that the provided PDF path exists and is readable.
    
    Args:
        pdf_path: Path to PDF file as string
        
    Returns:
        Validated Path object
        
    Raises:
        argparse.ArgumentTypeError: If path is invalid
    """
    path = Path(pdf_path)
    
    if not path.exists():
        raise argparse.ArgumentTypeError(f"PDF file does not exist: {pdf_path}")
    
    if not path.is_file():
        raise argparse.ArgumentTypeError(f"Path is not a file: {pdf_path}")
    
    if path.suffix.lower() != '.pdf':
        raise argparse.ArgumentTypeError(f"File is not a PDF: {pdf_path}")
    
    if not path.stat().st_size > 0:
        raise argparse.ArgumentTypeError(f"PDF file is empty: {pdf_path}")
    
    return path


def get_available_pdfs(dummy_data_path: Path) -> list[Path]:
    """
    Get list of available PDF files in the dummy data directory.
    
    Args:
        dummy_data_path: Path to dummy data directory
        
    Returns:
        List of PDF file paths
    """
    if not dummy_data_path.exists():
        return []
    
    return list(dummy_data_path.glob("*.pdf"))


async def process_pdf_referral(
    pdf_path: Path, 
    ref_id: Optional[str] = None,
    dry_run: bool = False,
    ruleset_id: Optional[str] = None
) -> tuple[str, str]:
    """
    Process a PDF referral document and send it through the pipeline.
    
    Args:
        pdf_path: Path to the PDF file
        ref_id: Optional custom referral ID, generates UUID if not provided
        dry_run: If True, only extract text without sending to queue
        ruleset_id: Optional ruleset ID for enhanced processing
        
    Returns:
        Tuple of (referral_id, extracted_text)
        
    Raises:
        Exception: If PDF processing or message sending fails
    """
    logger = logging.getLogger(__name__)
    
    # Generate referral ID if not provided
    if ref_id is None:
        db = SupabaseDB()

        ref_id = db.new_request()
    
    logger.info(f"Processing PDF: {pdf_path.name}")
    logger.info(f"Referral ID: {ref_id}")
    
    try:
        # Extract text from PDF
        logger.debug("Extracting text from PDF...")
        extracted_text = extract_pdf_text(pdf_path)
        
        if not extracted_text.strip():
            raise ValueError("No text could be extracted from PDF")
        
        logger.info(f"Successfully extracted {len(extracted_text)} characters from PDF")
        
        if dry_run:
            logger.info("Dry run mode - skipping message queue publication")
            return ref_id, extracted_text

        # Create referral payload with optional ruleset
        referral_payload = {
            "ref_id": ref_id,
            "content": extracted_text,
            "ruleset_id": ruleset_id
        }
        
        payload = ReferralPayload(**referral_payload)
        
        # Send to message queue
        logger.debug("Connecting to message bus...")
        bus = Bus()
        await bus.start()
        
        logger.debug(f"Publishing to queue: {settings.q_referral}")
        await bus.publish(settings.q_referral, payload.model_dump())
        
        await bus.close()
        
        logger.info(f"Successfully sent referral {ref_id} to processing pipeline")
        
        return ref_id, extracted_text
        
    except Exception as e:
        logger.error(f"Failed to process PDF {pdf_path.name}: {e}")
        raise


def create_parser() -> argparse.ArgumentParser:
    """Create and configure argument parser."""
    parser = argparse.ArgumentParser(
        description="Process referral PDF documents through the automation pipeline",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  # Process a PDF with standard LLM (default)
  %(prog)s --dummy "David Kumar Document.pdf"

  # Process with enhanced structured ruleset
  %(prog)s --dummy "David Kumar Document.pdf" --ruleset bariatric_surgery_v1

  # Process with custom referral ID and ruleset
  %(prog)s /path/to/referral.pdf --ref-id CUSTOM-001 --ruleset bariatric_surgery_v1

  # Process but don't wait for pipeline results
  %(prog)s --dummy "David Kumar Document.pdf" --no-wait

  # Dry run - extract text only, don't send to queue
  %(prog)s /path/to/referral.pdf --dry-run

  # List available dummy data PDFs
  %(prog)s --list-pdfs

  # Only extract and display text content
  %(prog)s --dummy "David Kumar Document.pdf" --extract-only

  # Process with verbose output and custom timeout
  %(prog)s --dummy "David Kumar Document.pdf" --verbose --timeout 60
        """
    )
    
    # Main positional argument
    parser.add_argument(
        'pdf_path',
        type=validate_pdf_path,
        nargs='?',
        help='Path to the PDF referral document to process'
    )
    
    # Optional arguments
    parser.add_argument(
        '--ref-id',
        type=str,
        help='Custom referral ID (UUID will be generated if not provided)'
    )
    
    parser.add_argument(
        '--dry-run',
        action='store_true',
        help='Extract text only, do not send to message queue'
    )
    
    parser.add_argument(
        '--verbose', '-v',
        action='store_true',
        help='Enable verbose logging'
    )
    
    # Dummy data specific options
    # Check if we're running in container (/app) or locally
    if Path("/app").exists():
        dummy_data_path = Path("/app/referral-data")
    else:
        dummy_data_path = Path(__file__).parent.parent / "referral-data"
    
    parser.add_argument(
        '--list-pdfs',
        action='store_true',
        help=f'List available PDF files in {dummy_data_path}'
    )
    
    parser.add_argument(
        '--dummy',
        type=str,
        metavar='FILENAME',
        help=f'Process a PDF from the dummy data directory: {dummy_data_path}'
    )
    
    parser.add_argument(
        '--extract-only',
        action='store_true',
        help='Only extract and print text content, do not process through pipeline'
    )
    
    parser.add_argument(
        '--ruleset',
        type=str,
        metavar='RULESET_ID',
        help='Use structured ruleset for grading (e.g., bariatric_surgery_v1). If not provided, uses standard LLM processing'
    )
    
    return parser


async def main() -> int:
    """Main CLI entry point."""
    parser = create_parser()
    args = parser.parse_args()
    
    # Setup logging
    setup_logging(args.verbose)
    logger = logging.getLogger(__name__)
    
    # Check if we're running in container (/app) or locally
    if Path("/app").exists():
        dummy_data_path = Path("/app/referral-data")
    else:
        dummy_data_path = Path(__file__).parent.parent / "referral-data"

    try:
        # Handle list PDFs option
        if args.list_pdfs:
            pdfs = get_available_pdfs(dummy_data_path)
            if pdfs:
                print("Available PDF files in dummy data directory:")
                for pdf in sorted(pdfs):
                    print(f"  - {pdf.name}")
            else:
                print(f"No PDF files found in {dummy_data_path}")
            return 0
        
        # Determine PDF path
        pdf_path = None
        
        if args.dummy:
            # Process dummy data file
            dummy_pdf = dummy_data_path / args.dummy
            if not dummy_pdf.exists():
                print(f"Error: Dummy data file not found: {args.dummy}")
                available_pdfs = get_available_pdfs(dummy_data_path)
                if available_pdfs:
                    print("Available files:")
                    for pdf in sorted(available_pdfs):
                        print(f"  - {pdf.name}")
                return 1
            pdf_path = dummy_pdf
        elif args.pdf_path:
            # Use provided path
            pdf_path = args.pdf_path
        else:
            # No PDF specified
            print("Error: No PDF file specified.")
            print("Use --help for usage information or --list-pdfs to see available files.")
            return 1
        
        # Validate PDF path one more time
        try:
            pdf_path = validate_pdf_path(str(pdf_path))
        except argparse.ArgumentTypeError as e:
            print(f"Error: {e}")
            return 1
        
        # Display ruleset information
        if args.ruleset:
            print(f"📋 Using ruleset: {args.ruleset}")
        else:
            print("🤖 Using standard LLM processing (no ruleset)")
        
        # Handle extract-only mode
        if args.extract_only:
            logger.info("Extract-only mode - displaying text content")
            try:
                text = extract_pdf_text(pdf_path)
                print("\n" + "="*60)
                print(f"EXTRACTED TEXT FROM: {pdf_path.name}")
                print("="*60)
                print(text)
                print("="*60)
                print(f"Total characters: {len(text)}")
                return 0
            except Exception as e:
                print(f"Error extracting text: {e}")
                return 1
        
        # Process the PDF
        ref_id, extracted_text = await process_pdf_referral(
            pdf_path=pdf_path,
            ref_id=args.ref_id,
            dry_run=args.dry_run,
            ruleset_id=args.ruleset
        )
        
        # Output results
        print(f"\n✅ Successfully processed: {pdf_path.name}")
        print(f"📋 Referral ID: {ref_id}")
        print(f"📄 Extracted text length: {len(extracted_text)} characters")
        
        if args.dry_run:
            print("🔍 Dry run mode - no message sent to queue")
        else:
            print(f"📤 Sent to queue: {settings.q_referral}")
        
        if args.verbose:
            print(f"\n📖 Text preview (first 200 chars):")
            print(f"{extracted_text[:200]}...")
        
        return 0
        
    except KeyboardInterrupt:
        logger.info("Operation cancelled by user")
        return 130
    except Exception as e:
        logger.error(f"Unexpected error: {e}")
        if args.verbose:
            logger.exception("Full traceback:")
        return 1


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))