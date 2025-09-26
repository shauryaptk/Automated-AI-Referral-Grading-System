from typing import Protocol

class ISanitizer(Protocol):
    async def sanitize(self, text: str) -> str: ...