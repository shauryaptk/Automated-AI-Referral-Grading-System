from cryptography.fernet import Fernet
from typing import Dict, Any

def encrypt_data(data: Dict[str, Any]):
    key = Fernet.generate_key()
    fernet = Fernet(key)
    
    result = {}
    for k, v in data.items():
        if isinstance(v, list):
            encrypted_list = [fernet.encrypt(item.encode()).decode() for item in v]
            result[k] = encrypted_list
        elif isinstance(v, str):
            result[k] = fernet.encrypt(v.encode()).decode()
        else:
            raise ValueError("Unsupported data type for encryption")
    return key, result