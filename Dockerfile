FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

# Install curl for healthchecks and build tools for native deps
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl ca-certificates build-essential \
    && rm -rf /var/lib/apt/lists/*

# uv for faster installs
RUN pip install --no-cache-dir uv

WORKDIR /app

# Copy source first (editable install needs code present)
COPY ./src /app/src
COPY pyproject.toml README.md /app/

# Install project (uses pyproject)
RUN uv pip install --system -e .

# Optional: test tools (remove if not needed in runtime image)
RUN uv pip install --system pytest pytest-mock pytest-cov

# App data
COPY ./scripts /app/scripts
COPY "./referral-data" "/app/referral-data"
COPY ./tests /app/tests

RUN mkdir -p /app/output

ENV PYTHONPATH=/app/src

# Safe default; docker-compose should override with per-service commands
CMD ["python", "-c", "print('Image ready')"]