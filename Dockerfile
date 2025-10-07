FROM python:3.12-slim

RUN pip install --no-cache-dir uv

WORKDIR /app

COPY pyproject.toml README.md /app/
RUN apt-get update && apt-get install -y build-essential && rm -rf /var/lib/apt/lists/*
RUN uv pip install --system -e .

RUN uv pip install --system pytest pytest-mock pytest-cov

COPY ./src /app/src

COPY ./scripts /app/scripts

COPY "./referral-data" "/app/referral-data"

COPY ./tests /app/tests

RUN mkdir -p /app/output

ENV PYTHONPATH=/app/src

CMD ["uv", "run", "--", "python", "-c", "-u"]