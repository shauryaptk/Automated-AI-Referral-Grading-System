<div align="center">
  <h1 align="center">~📜 Referral Automation 📜~</h1>
  <p align="center">
    Automated referral grading, reporting, and monitoring using Python microservices
  </p>
</div>

## About This Project

To be added...

## Features
- Microservice architecture (extraction, grading, reporting)
- RabbitMQ to establish asynchronous message passing
- Prometheus and Grafana for metric collection and visualisation

## Dependencies
- [Docker](https://docs.docker.com/get-docker/)
- [Docker Compose](https://docs.docker.com/compose/) *(Comes with Docker Desktop on Windows/Mac)*

## Quick Start

1. Clone this repository:
   ```sh
   git clone REPO_URL
   cd REPO_NAME
   ```
2. Copy and edit environment variables:
   ```sh
   cp .env.example .env
   ```
   Add Supabase URL (Supabase Dashboard > Connect > Connection String > Direct Connection):
   `SUPABASE_DB_URL=postgresql://postgres:<PASSWORD>@<HOST>:6543/postgres`
   
3. Build and start all services:
   ```sh
   docker compose up --build
   ```

4. Install local DeepSeek Model using the format "docker-compose exec ollama ollama pull deepseek-r1:{MODEL}b" e.g
   ```sh
   docker-compose exec ollama ollama pull deepseek-r1:1.5b
   ```

5. Change your DEEPSEEK_MODEL env variable to the model you chose e.g
   ```text
   DEEPSEEK_MODEL=deepseek-r1:1.5b
   ```

6. Close the docker project and rebuild it

7. After all services have initialized, test functionality: (Bus Service - Local LLM)
   ```sh
   docker compose exec extraction uv run python scripts/basic_publish.py
   ```


## Usage

### Monitoring
You can monitor the status of RabbitMQ queues through the Grafana dashboard exposed at http://localhost:3000.

To sign into Grafana use the following login details:
```
username:
    admin
password:
    admin
```

## Project Structure
```
├── src/app/common/         # Shared logic
├── src/app/services/       # Microservices
├── scripts/                # Utility scripts
├── ...                     # Config files
```

## Acknowledgements
- Team acknowledgements here

