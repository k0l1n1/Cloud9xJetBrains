FROM python:3.12-slim
WORKDIR /project
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY apps/api/app apps/api/app
COPY apps/web/src/catalog.json apps/web/src/agents.json apps/web/src/
WORKDIR /project/apps/api
CMD ["python","-m","uvicorn","app.main:app","--host","0.0.0.0","--port","8127"]
