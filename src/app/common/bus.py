"""
Message bus abstraction for RabbitMQ-based inter-service communication.

This module provides a simplified interface for publishing and consuming messages through
RabbitMQ queues, enabling asynchronous communication between microservices in the referral
processing pipeline.

The Bus class manages connections to RabbitMQ and provides publish/consume methods for
inter-service messaging.
"""

import asyncio, orjson
from aio_pika import connect_robust, Message
from app.common.settings import settings

# Define all queues used in the processing pipeline
queues = [
    settings.q_referral,  # incoming referrals from API
    settings.q_data,  # extracted/sanitized data for grading
    settings.q_structured,  # graded referrals for reporting
    settings.q_reports,  # final reports for output
    settings.q_events,  # progress tracking events
]

tag = "[Bus]"


class Bus:
    """
    Message bus wrapper for RabbitMQ queue operations.
    
    Provides a simplified interface for publishing messages to queues and consuming
    messages from queues with automatic JSON handling, connection management, and
    error recovery.
    """
    async def start(self):
        """
        Initialize RabbitMQ connection and declare all required queues.
        
        Establishes a robust connection to RabbitMQ with timeout, creates a channel,
        and declares all queues as durable to survive broker restarts.
        """
        try:
            # Establish robust connection with automatic reconnection capability
            self.conn = await asyncio.wait_for(
                connect_robust(settings.amqp_url), timeout=10
            )
        except asyncio.TimeoutError:
            raise RuntimeError(f"{tag} Timeout")
        except Exception as e:
            raise RuntimeError(f"{tag} connect_robust failed: {e}") from e

        # Create communication channel for queue operations
        self.channel = await self.conn.channel()
        
        # Declare all queues as durable to persist across broker restarts
        for queue in queues:
            await self.channel.declare_queue(queue, durable=True)
        # print(f"{tag} Connected and queues declared", flush=True)

    async def publish(self, queue: str, payload: dict):
        """
        Publish a message to the specified queue.
        
        Serializes the payload to JSON and publishes it to the queue using the
        default exchange with the queue name as the routing key.
        """
        # Serialize payload to JSON and publish to queue
        await self.channel.default_exchange.publish(
            Message(body=orjson.dumps(payload)), routing_key=queue
        )

    async def consume(self, queue: str, handler):
        """
        Start consuming messages from the specified queue with a handler function.
        
        Declares the queue (if not already declared), sets up a consumer that deserializes
        messages and passes them to the handler, and manages acknowledgments. Messages are
        acknowledged on success or rejected without requeue on handler errors.
        """
        # Ensure queue exists before consuming
        declared_queue = await self.channel.declare_queue(queue, durable=True)

        async def _callback(msg):
            """Internal callback that deserializes messages and handles acknowledgments."""
            try:
                # Deserialize JSON payload and pass to handler
                await handler(orjson.loads(msg.body))
                # Acknowledge successful processing
                await msg.ack()
            except Exception as e:
                # Reject message without requeue on handler errors
                await msg.nack(requeue=False)
                print(f"{tag} Handler error on {queue}: {e}", flush=True)

        # Start consuming messages with manual acknowledgment
        await declared_queue.consume(_callback, no_ack=False)
        # print(f"{tag} Consuming from {queue}", flush=True)

        # Keep consumer running indefinitely
        await asyncio.Future()

    async def close(self):
        """
        Close the channel and connection gracefully.
        
        Ensures proper cleanup of RabbitMQ resources by closing the channel
        and connection in the correct order.
        """
        # Close channel first, then connection
        if self.channel:
            await self.channel.close()
        if self.conn:
            await self.conn.close()
