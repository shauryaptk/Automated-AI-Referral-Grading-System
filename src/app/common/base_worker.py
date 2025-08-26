import asyncio

class BaseWorker:
    def __init__(self, bus_class, queue_name, handler, tag, input_schema=None):
        self.bus_class = bus_class
        self.queue_name = queue_name
        self.handler = handler
        self.tag = tag
        self.input_schema = input_schema
        self.bus = None

    async def _validated_handler(self, payload):
        if self.input_schema:
            try:
                data = self.input_schema(**payload)
            except Exception as e:
                print(f"{self.tag} Invalid payload: {e}", flush=True)
                return
            await self.handler(self, data)
        else:
            await self.handler(self, payload)

    async def run(self):
        while True:
            try:
                self.bus = self.bus_class()
                await self.bus.start()
                #print(f"{self.tag} Started. Listening on {self.queue_name}", flush=True)
                await self.bus.consume(self.queue_name, self._validated_handler)
            except Exception as e:
                print(f"{self.tag} Connection error: {e}. Retrying in 5 seconds...", flush=True)
                await asyncio.sleep(5)
