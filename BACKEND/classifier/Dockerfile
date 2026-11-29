# Bharat Setu — local ML classifier (TF-IDF + LinearSVC intent router, finance
# sub-intent, civic risk) and spaCy entity extraction. Needs no API keys.
FROM python:3.11-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 \
    CLASSIFIER_HOST=0.0.0.0 PORT=5001
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt \
    # English NER model; if the download fails the service uses rule-based extraction
    && (python -m spacy download en_core_web_sm || echo "spaCy model not installed — using rule fallback")
COPY server.py model.pkl ./
EXPOSE 5001
CMD ["python", "server.py"]
