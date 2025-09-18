FROM python:3.12-slim

RUN pip install --no-cache-dir uv

WORKDIR /app

COPY pyproject.toml README.md /app/

RUN uv pip install --system -e .

COPY ./src /app/src

COPY ./scripts /app/scripts

COPY "./referral-data" "/app/referral-data"

RUN mkdir -p /app/output

ENV PYTHONPATH=/app/src

CMD ["uv", "run", "--", "python", "-c", "-u"]
