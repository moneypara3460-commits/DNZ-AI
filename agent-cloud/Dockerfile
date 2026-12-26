FROM python:3.13-slim
WORKDIR /app
COPY worker.py /app/worker.py
RUN mkdir -p /data && chown -R 10001:10001 /data /app
USER 10001:10001
ENV PYTHONUNBUFFERED=1 DNZ_AGENT_DB=/data/jobs.sqlite3
EXPOSE 8080
CMD ["python","/app/worker.py"]
