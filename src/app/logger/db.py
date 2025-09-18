import os
import socket
import uuid
import requests
from supabase import create_client, Client


class SupabaseDB:
    '''
        Logging for entering each microserivce, leaivng each microservice (1 Table) (2 function that takes in the microservice, request id, entering/leaving)
        Microservice specific logging
    '''
    def __init__(self):
        self.client: Client = create_client(os.getenv("SUPABASE_URL"),os.getenv("SUPABASE_KEY"))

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
        self.insert("microservices", {"request_id": request_id,"microservice": microservice, "status": "[ENTERING]"})
    
    def leaving_service(self, microservice:str, request_id:str):
        self.insert("microservices", {"request_id": request_id,"microservice": microservice, "status": "[LEAVING]"})
    
    def failed_service(self, microservice:str, request_id:str):
        self.insert("microservices", {"request_id": request_id,"microservice": microservice, "status": "[FAILED]"})
    
    def new_request(self):
        return self.insert("requests", {})[0]
