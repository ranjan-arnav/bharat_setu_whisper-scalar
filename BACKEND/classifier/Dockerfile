# Bharat Setu — local ML classifier (TF-IDF + LinearSVC intent router, finance
# sub-intent, civic risk). Needs no API keys. spaCy NER falls back to rules if
# the English model is not installed.
FROM python:3.11-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 \
    CLASSIFIER_HOST=0.0.0.0 PORT=5001
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY server.py model.pkl ./
EXPOSE 5001
CMD ["python", "server.py"]
