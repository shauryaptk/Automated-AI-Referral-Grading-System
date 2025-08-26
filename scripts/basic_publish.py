import asyncio, uuid
from app.common.bus import Bus, settings
from app.common.schemas import ReferralPayload

async def main():
    bus = Bus()
    await bus.start()
    payload = ReferralPayload(ref_id=str(uuid.uuid4()))

    await bus.publish(settings.q_referral, payload.model_dump())

    print(f"Sent {payload.ref_id} to {settings.q_referral}")

    await bus.close()

if __name__ == "__main__":
    asyncio.run(main())