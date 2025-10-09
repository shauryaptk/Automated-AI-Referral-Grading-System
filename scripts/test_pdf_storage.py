#!/usr/bin/env python3
"""
Test script for PDF storage functionality
"""
import os
import sys
from pathlib import Path

# Add src to path
sys.path.insert(0, str(Path(__file__).parent / "src"))

from app.logger.db import SupabaseDB


def test_supabase_storage():
    """Test Supabase Storage connection and bucket access"""
    print("Testing Supabase Storage setup...")
    
    try:
        db = SupabaseDB()
        print("✓ Connected to Supabase")
        
        # Check if bucket exists by trying to list files
        try:
            response = db.client.storage.from_("referral-pdfs").list()
            print("✓ 'referral-pdfs' bucket is accessible")
            print(f"  Found {len(response)} files in bucket")
        except Exception as e:
            print(f"✗ Error accessing 'referral-pdfs' bucket: {e}")
            print("  Make sure you created the bucket in Supabase Dashboard")
            return False
        
        # Test database schema
        try:
            result = db.client.table("requests").select("id, filename, storage_path, status").limit(1).execute()
            print("✓ Database schema updated with new columns")
        except Exception as e:
            print(f"✗ Error checking database schema: {e}")
            print("  Make sure you ran the SQL migration")
            return False
        
        print("\n✅ All tests passed! PDF storage is configured correctly.")
        return True
        
    except Exception as e:
        print(f"✗ Failed to connect to Supabase: {e}")
        print("  Check your SUPABASE_URL and SUPABASE_KEY environment variables")
        return False


if __name__ == "__main__":
    success = test_supabase_storage()
    sys.exit(0 if success else 1)
