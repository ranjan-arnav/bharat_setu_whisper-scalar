"""
Exports the trained classifiers to JSON so the Next.js app can run them in
TypeScript (src/lib/classifier) — no Python service needed at runtime, which
also makes the app deployable on Vercel.

  python BACKEND/classifier/export_js_models.py

Re-run after retraining model.pkl (train.py) or editing the finance / civic-risk
training data in server.py. Also writes a parity fixture used by
scripts/check-classifier-parity.mjs to prove the TypeScript port gives the same
predictions as scikit-learn.
"""
import json
import os
import sys

import joblib
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(ROOT, 'src', 'lib', 'classifier', 'models')
sys.path.insert(0, HERE)
import server  # noqa: E402  (training data + training functions; Flask app is not started)


def r(values, digits=6):
    """Round floats to keep the JSON small (6 significant digits is plenty)."""
    return [float(f'{v:.{digits}g}') for v in np.asarray(values).ravel()]


def vectorizer_spec(vec):
    vocab = sorted(vec.vocabulary_.items(), key=lambda kv: kv[1])
    return {
        'analyzer': vec.analyzer,
        'ngramRange': list(vec.ngram_range),
        'lowercase': bool(vec.lowercase),
        'sublinearTf': bool(vec.sublinear_tf),
        'norm': vec.norm,
        'terms': [term for term, _ in vocab],  # index = feature column
        'idf': r(vec.idf_),
    }


def export_intent():
    pipe = joblib.load(os.path.join(HERE, 'model.pkl'))
    vec, clf = pipe.steps[0][1], pipe.steps[-1][1]
    classes = [str(c) for c in clf.classes_]
    folds = []
    for cc in clf.calibrated_classifiers_:
        est = cc.estimator
        idx = [classes.index(str(c)) for c in est.classes_]
        folds.append({
            'classIndex': idx,
            'coef': [r(row) for row in est.coef_],
            'intercept': r(est.intercept_),
            # sklearn _SigmoidCalibration: p = 1 / (1 + exp(a * d + b))
            'sigmoid': [[float(c.a_), float(c.b_)] for c in cc.calibrators],
        })
    return pipe, {'type': 'calibrated-linear-svc', 'classes': classes, 'vectorizer': vectorizer_spec(vec), 'folds': folds}


def export_logreg(pipe):
    vec, clf = pipe.steps[0][1], pipe.steps[-1][1]
    return {
        'type': 'logistic-regression',
        'classes': [str(c) for c in clf.classes_],
        'vectorizer': vectorizer_spec(vec),
        'coef': [r(row) for row in clf.coef_],
        'intercept': r(clf.intercept_),
    }


def main():
    os.makedirs(OUT, exist_ok=True)
    intent_pipe, intent = export_intent()
    finance_pipe = server.train_finance_subintent_model()
    civic_pipe = server.train_civic_risk_model()
    models = {
        'intent': intent,
        'finance': export_logreg(finance_pipe),
        'civic-risk': export_logreg(civic_pipe),
    }
    for name, data in models.items():
        path = os.path.join(OUT, f'{name}.json')
        with open(path, 'w', encoding='utf-8') as f:
            json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
        print(f'{name}: {len(data["vectorizer"]["terms"])} features -> {os.path.relpath(path, ROOT)} ({os.path.getsize(path) // 1024} KB)')

    # Parity fixture: sentences + scikit-learn probabilities
    samples = [
        'mere gaon mein paani nahi aa raha', 'bukhar aur sar dard hai', 'someone stole money via UPI',
        'police FIR nahi likh rahi', 'mujhe PM-KISAN ka paisa nahi mila', 'hello', 'street light broken near school',
        'मेरे घर के पास कचरा जमा है', 'loan ki EMI nahi bhar pa raha', 'meri zameen par padosi ne kabza kar liya',
        'how to apply for ayushman card', 'otp share kar diya account se paisa kat gaya', 'water pipeline burst flooding road',
        'electrocution risk from fallen wire', 'garbage not collected for many days', 'mutual fund mein invest kaise karein',
        'cash deposit machine process', 'fasal mein keede lag gaye hain', 'राशन कार्ड कैसे बनवाएं', 'Hospital mein bed nahi mil raha',
    ]
    fixture = {
        'samples': samples,
        'intent': [r(p, 8) for p in intent_pipe.predict_proba(samples)],
        'finance': [r(p, 8) for p in finance_pipe.predict_proba(samples)],
        'civic-risk': [r(p, 8) for p in civic_pipe.predict_proba(samples)],
    }
    fixture_path = os.path.join(ROOT, 'scripts', 'classifier-parity-fixture.json')
    with open(fixture_path, 'w', encoding='utf-8') as f:
        json.dump(fixture, f, ensure_ascii=False, indent=1)
    print('parity fixture ->', os.path.relpath(fixture_path, ROOT))


if __name__ == '__main__':
    main()
