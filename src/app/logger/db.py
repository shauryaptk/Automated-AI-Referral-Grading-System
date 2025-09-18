# supabase_db.py

import os
from supabase import create_client, Client


class SupabaseDB:
    '''
        Logging for entering each microserivce, leaivng each microservice (1 Table) (2 function that takes in the microservice, request id, entering/leaving)
        Microservice specific logging
    '''
    def __init__(self):
        self.client: Client = create_client(os.environ.get("SUPABASE_URL"), os.environ.get("SUPABASE_key"))

    def insert(self, table: str, data: dict):
        response = self.client.table(table).insert(data).execute()
        if response.data:
            return response.data
        else:
            raise Exception(f"Insert failed: {response}")

    def bulk_insert(self, table: str, rows: list[dict]):
        response = self.client.table(table).insert(rows).execute()
        if response.data:
            return response.data
        else:
            raise Exception(f"Bulk insert failed: {response}")

    def enter_service(self, microservice:str, request_id:str):
        self.insert("microservices", {"request_id": request_id,"microserivce": microservice, "status": "Entering"})
    
    def leaving_service(self, microservice:str, request_id:str):
        self.insert("microservices", {"request_id": request_id,"microserivce": microservice, "status": "Leaving"})
    
    def new_request(self, request_id):
        self.insert("request", {"id":request_id})
        
    


# Example usage:
if __name__ == "__main__":
    db = SupabaseDB()

    # Insert a single row
    user = {"name": "Alice", "email": "alice@example.com"}
    print(db.insert("users", user))

    # Insert multiple rows
    users = [
        {"name": "Bob", "email": "bob@example.com"},
        {"name": "Charlie", "email": "charlie@example.com"},
    ]
    print(db.bulk_insert("users", users))
