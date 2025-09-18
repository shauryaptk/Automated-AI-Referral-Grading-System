import asyncio, orjson
from aio_pika import connect_robust, Message
from app.common.settings import settings

queues = [
    settings.q_referral,  # incoming
    settings.q_data,  # extracted
    settings.q_structured,  # defined
    settings.q_reports,  # outgoing
    settings.q_events,  # progress events
]

tag = "[Bus]"


class Bus:
    async def start(self):
        try:
            self.conn = await asyncio.wait_for(
                connect_robust(settings.amqp_url), timeout=10
            )
        except asyncio.TimeoutError:
            raise RuntimeError(f"{tag} Timeout")
        except Exception as e:
            raise RuntimeError(f"{tag} connect_robust failed: {e}") from e

        self.channel = await self.conn.channel()
        for queue in queues:
            await self.channel.declare_queue(queue, durable=True)
        # print(f"{tag} Connected and queues declared", flush=True)

    async def publish(self, queue: str, payload: dict):
        await self.channel.default_exchange.publish(
            Message(body=orjson.dumps(payload)), routing_key=queue
        )

    async def consume(self, queue: str, handler):
        declared_queue = await self.channel.declare_queue(queue, durable=True)

        async def _callback(msg):
            try:
                await handler(orjson.loads(msg.body))
                await msg.ack()
            except Exception as e:
                await msg.nack(requeue=False)
                print(f"{tag} Handler error on {queue}: {e}", flush=True)

        await declared_queue.consume(_callback, no_ack=False)
        # print(f"{tag} Consuming from {queue}", flush=True)

        await asyncio.Future()

    async def close(self):
        if self.channel:
            await self.channel.close()
        if self.conn:
            await self.conn.close()
