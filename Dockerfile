FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH=/app/src

# Install build tools and runtime dependencies
# build-essential needed for pysimstring and other native extensions
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl ca-certificates build-essential \
    && rm -rf /var/lib/apt/lists/*

# Install uv for faster package management
RUN pip install --no-cache-dir uv

WORKDIR /app

# Copy only dependency files first (better layer caching)
COPY pyproject.toml README.md /app/

# Install dependencies (cached layer if pyproject.toml unchanged)
RUN uv pip install --system -e . && \
    uv pip install --system pytest pytest-mock pytest-cov && \
    apt-get purge -y --auto-remove build-essential && \
    rm -rf /var/lib/apt/lists/*

# Copy application code (changes frequently, so last)
COPY ./src /app/src
COPY ./scripts /app/scripts
COPY "./referral-data" "/app/referral-data"
COPY ./tests /app/tests

RUN mkdir -p /app/output

# Safe default; docker-compose should override with per-service commands
CMD ["python", "-c", "print('Image ready')"]