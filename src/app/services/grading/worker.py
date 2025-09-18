import asyncio
import json
import os
import concurrent.futures
import requests
import csv 
from pathlib import Path
from typing import Any, Dict
from app.common.bus import Bus, settings
from app.common.schemas import ExtractedPayload
from app.common.base_worker import BaseWorker
from app.common.specialty_rules import SPECIALTY_GRADING_RULESET, SPECIALTY_NAME
from app.rulesets.prompt_enhancer import get_enhanced_prompt
from app.prompts.manager import load_prompt_template
from app.logger.db import SupabaseDB

tag = "[Grading]"

def _flatten(d: Dict[str, Any], parent: str = "", sep: str = "_") -> Dict[str, Any]:
    out: Dict[str, Any] = {}
    for k, v in (d or {}).items():
        key = f"{parent}{sep}{k}" if parent else k
        if isinstance(v, dict):
            out.update(_flatten(v, key, sep))
        else:
            out[key] = v
    return out

class CsvSink:
    def __init__(self, path: str):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.path.touch(exist_ok=True)
        self.path.resolve()
        print(f"{tag} CSV output path: {self.path}", flush=True)

    def _read_header(self) -> list[str] | None:
        if not self.path.exists() or self.path.stat().st_size == 0:
            return None
        with self.path.open("r", encoding="utf-8", newline="") as f:
            reader = csv.reader(f)
            return next(reader, None)

    def write(self, record: Dict[str, Any]) -> None:
        flat = _flatten(record)
        existing_header = self._read_header()

        if existing_header is None:
            fieldnames = sorted(flat.keys())
            with self.path.open("w", encoding="utf-8", newline="") as f:
                writer = csv.DictWriter(f, fieldnames=fieldnames)
                writer.writeheader()
                writer.writerow({k: flat.get(k, "") for k in fieldnames})
            print(f"{tag} Created CSV and wrote first row: {self.path}", flush=True)
            return

        # Use existing header; ignore unknown keys to keep schema stable
        row = {k: flat.get(k, "") for k in existing_header}
        with self.path.open("a", encoding="utf-8", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=existing_header)
            writer.writerow(row)


sink = CsvSink(settings.output_dir)

db = SupabaseDB()


async def handle_referral(worker: BaseWorker, data: ExtractedPayload):
    print(f"{tag} Got referral: {data.ref_id}", flush=True)
    try:
        await worker.bus.publish(
            settings.q_events,
            {"ref_id": data.ref_id, "step": "grading_started", "service": "grading"},
        )
    except Exception:
        pass

    db.enter_service(tag, data.ref_id)

    print(f"{tag} Got referral: {data.ref_id}", flush=True)
    
    try:
        # Get ruleset ID from payload
        ruleset_id = data.ruleset_id

        if ruleset_id:
            print(f"{tag} Using enhanced prompt with ruleset: {ruleset_id}", flush=True)
        else:
            print(f"{tag} Using standard LLM processing (no ruleset)", flush=True)

        # Run LLM processing with optional ruleset enhancement
        loop = asyncio.get_event_loop()
        with concurrent.futures.ThreadPoolExecutor() as executor:
            output = await loop.run_in_executor(
                executor, process_with_enhanced_llm, data, ruleset_id
            )

        print(f"{tag} LLM processing complete:", flush=True)
        print(output, flush=True)
        sink.write({"ref_id": data.ref_id, "graded_content": output})
        print(f"{tag} Appended grading result to CSV: {settings.output_dir}", flush=True)
        try:
            await worker.bus.publish(
                settings.q_events,
                {
                    "ref_id": data.ref_id,
                    "step": "grading_completed",
                    "service": "grading",
                    "llm_output": output,
                },
            )
        except Exception:
            pass
    except Exception as e:
        print(f"{tag} Error during processing: {e}", flush=True)

    print(f"{tag} Sending referral to {settings.q_structured}", flush=True)

    db.record_grading(data.ref_id, os.getenv("DEEPSEEK_MODEL"), ruleset_id, output)

    await worker.bus.publish(settings.q_structured, data.model_dump())
    try:
        await worker.bus.publish(
            settings.q_events,
            {"ref_id": data.ref_id, "step": "to_reporting", "service": "grading"},
        )
    except Exception:
        pass

    db.leaving_service(tag, data.ref_id)


def process_with_enhanced_llm(data: ExtractedPayload, ruleset_id: str = None):
    """Process referral with LLM, optionally enhanced with ruleset guidance."""
    model = os.getenv("DEEPSEEK_MODEL")
    OLLAMA_URL = "http://ollama:11434/api/generate"

    # Load base prompt from template
    base_prompt = load_prompt_template("medical_evaluation_base")

    # Get enhanced prompt with optional ruleset
    # Trim very long inputs to reduce latency on CPU-only inference
    trimmed_text = data.sanitized_content or ""
    if trimmed_text and len(trimmed_text) > 6000:
        trimmed_text = trimmed_text[:6000]

    enhanced_prompt = get_enhanced_prompt(
        base_prompt=base_prompt,
        referral_text=trimmed_text,
        ruleset_id=ruleset_id,
    )

    payload = {
        "model": model,
        "prompt": enhanced_prompt,
        # Constrain generation for speed and concise JSON output
        "options": {
            "num_predict": 384,
            "temperature": 0.2,
        },
    }

    try:
        response = requests.post(OLLAMA_URL, json=payload, stream=True)
        output = ""
        for line in response.iter_lines():
            if line:
                json_data = json.loads(line.decode("utf-8"))
                if json_data.get("done", False):
                    break
                if "response" in json_data:
                    output += json_data["response"]
        return output.strip()
    except Exception as e:
        return f"Error during LLM processing: {e}"


def main():
    worker = BaseWorker(
        bus_class=Bus,
        input_schema=ExtractedPayload,
        queue_name=settings.q_data,
        handler=handle_referral,
        tag=tag,
    )
    asyncio.run(worker.run())


if __name__ == "__main__":
    main()
