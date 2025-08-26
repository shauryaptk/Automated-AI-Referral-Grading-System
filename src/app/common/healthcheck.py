import os
import sys
import asyncio
from aio_pika import connect_robust

async def check_amqp():
    amqp_url = os.environ.get("AMQP_URL")
    if not amqp_url:
        print("AMQP_URL not set in environment", flush=True)
        sys.exit(1)
    try:
        connection = await connect_robust(amqp_url, timeout=5)
        await connection.close()
        sys.exit(0)
    except Exception as e:
        print(f"Healthcheck failed: {e}", flush=True)
        sys.exit(1)

if __name__ == "__main__":
    asyncio.run(check_amqp())
