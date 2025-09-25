from typing import Dict, List, Tuple, Protocol

class IExtractor(Protocol):
    def extract(self, text: str) -> Tuple[str, Dict[str, List[str]]]: ...