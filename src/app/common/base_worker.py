import asyncio

class BaseWorker:
    """Base class for message queue workers that consume and process messages."""
    
    def __init__(self, bus_class, queue_name, handler, tag, input_schema=None):
        """Initialize worker with message bus configuration and handler."""
        self.bus_class = bus_class
        self.queue_name = queue_name
        self.handler = handler
        self.tag = tag
        self.input_schema = input_schema
        self.bus = None

    async def _validated_handler(self, payload):
        """Validate payload against schema before passing to handler."""
        if self.input_schema:
            try:
                # Validate payload structure using Pydantic schema
                data = self.input_schema(**payload)
            except Exception as e:
                # Log validation errors and skip invalid messages
                print(f"{self.tag} Invalid payload: {e}", flush=True)
                return
            # Pass validated data to handler
            await self.handler(self, data)
        else:
            # Pass raw payload if no schema validation required
            await self.handler(self, payload)

    async def run(self):
        """Run worker with automatic reconnection on failure."""
        while True:
            try:
                # Initialize message bus connection
                self.bus = self.bus_class()
                await self.bus.start()
                #print(f"{self.tag} Started. Listening on {self.queue_name}", flush=True)
                
                # Start consuming messages from queue
                await self.bus.consume(self.queue_name, self._validated_handler)
            except Exception as e:
                # Log connection errors and retry with backoff
                print(f"{self.tag} Connection error: {e}. Retrying in 5 seconds...", flush=True)
                await asyncio.sleep(5)
