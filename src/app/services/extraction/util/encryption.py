from cryptography.fernet import Fernet
from typing import Dict, Any

def encrypt_data(data: Dict[str, Any]):
    """
    This function takes a dictionary containing sensitive information (such as extracted PII)
    and encrypts all string values and string lists using a newly generated encryption key.
    The function supports both individual strings and lists of strings as dictionary values.
    """
    
    # Generate a new encryption key for this data
    key = Fernet.generate_key()
    fernet = Fernet(key)
    
    result = {}
    for k, v in data.items():
        # Handle list values by encrypting each item individually
        if isinstance(v, list):
            encrypted_list = [fernet.encrypt(item.encode()).decode() for item in v]
            result[k] = encrypted_list
        # Handle string values directly
        elif isinstance(v, str):
            result[k] = fernet.encrypt(v.encode()).decode()
        else:
            # Reject unsupported data types
            raise ValueError("Unsupported data type for encryption")
    
    return key, result