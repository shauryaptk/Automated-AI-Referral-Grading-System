from dataclasses import dataclass
from typing import Pattern, Callable
import re

@dataclass
class Rule:
    name: str
    pattern: Pattern
    redact: Callable[[re.Match], str]
    extract: Callable[[re.Match], str]