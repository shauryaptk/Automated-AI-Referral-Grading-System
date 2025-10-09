import os
import socket
import uuid
import requests
from supabase import create_client, Client


class SupabaseDB:
    """
    Logging for entering each microserivce, leaivng each microservice (1 Table) (2 function that takes in the microservice, request id, entering/leaving)
    Microservice specific logging
    - extraction (refid, sanitised outpuit)
    - grading (refid, model used, ruleset used, output)
    """

    def __init__(self):
        self.client: Client = create_client(
            os.getenv("SUPABASE_URL"), os.getenv("SUPABASE_KEY")
        )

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

    def new_request(self):
        return self.insert("requests", {})[0]["id"]

    def enter_service(self, microservice: str, request_id: str):
        self.insert(
            "microservices",
            {
                "request_id": request_id,
                "microservice": microservice,
                "status": "[ENTERING]",
            },
        )

    def leaving_service(self, microservice: str, request_id: str):
        self.insert(
            "microservices",
            {
                "request_id": request_id,
                "microservice": microservice,
                "status": "[LEAVING]",
            },
        )

    def failed_service(self, microservice: str, request_id: str):
        self.insert(
            "microservices",
            {
                "request_id": request_id,
                "microservice": microservice,
                "status": "[FAILED]",
            },
        )

    def record_extraction(self, request_id: str, data: str):
        self.insert("extraction", {"request_id": request_id, "clean_data": data})

    def record_grading(self, request_id: str, model: str, ruleset: str, output: str):
        self.insert(
            "grading",
            {
                "request_id": request_id,
                "model": model,
                "ruleset": ruleset,
                "output": output,
            },
        )

    def record_referral_version(
        self,
        request_id: str,
        priority: str,
        eligibility: str,
        reasoning: str,
        change_message: str,
        clinician_comment: str = None,
        is_active: bool = True,
    ):
        """
        Record a new version of referral grading results in the referral_version table.

        Args:
            request_id: UUID of the request
            priority: Priority level (e.g., "P1 - Urgent", "P2 - Semi-urgent", "P3 - Routine", or None)
            eligibility: Eligibility decision (e.g., "Accept", "Decline", "Manual Review")
            reasoning: LLM reasoning for the decision
            change_message: Description of what changed in this version
            clinician_comment: Optional comment from clinician
            is_active: Whether this is the active version (default True for new versions)
        """
        # If setting a new active version, first deactivate all existing active versions for this request
        if is_active:
            try:
                # Update all existing active versions to inactive
                self.client.table("referral_version").update({"is_active": False}).eq(
                    "request_id", request_id
                ).eq("is_active", True).execute()
            except Exception as e:
                print(
                    f"Warning: Could not deactivate existing versions: {e}", flush=True
                )

        data = {
            "request_id": request_id,
            "priority": priority,
            "eligibility": eligibility,
            "reasoning": reasoning,
            "change_message": change_message,
            "is_active": is_active,
        }

        if clinician_comment:
            data["clinician_comment"] = clinician_comment

        return self.insert("referral_version", data)
