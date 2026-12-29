FROM python:3.13-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends nodejs && rm -rf /var/lib/apt/lists/*
COPY worker.py browser_reader.py project_builder.py game_pipeline.py game_runtime_test.mjs godot_builder.py github_tool.py repair.py publisher.py app_builder.py app_runtime_test.mjs python_builder.py android_builder.py android_app_schema.py research_pro.py download_pro.py engineer_v4.py project_v4.py /app/
RUN mkdir -p /data && chown -R 10001:10001 /data /app
USER 10001:10001
ENV PYTHONUNBUFFERED=1 DNZ_AGENT_DB=/data/jobs.sqlite3
EXPOSE 8080
CMD ["python","/app/worker.py"]
