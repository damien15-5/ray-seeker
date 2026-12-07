"""Optional wording only; the model never decides the verdict."""
import os
import httpx

def fallback(verdict, pick):
    reasons = ', '.join(verdict['flags']) or 'no guardrail flags'
    alternative = pick['symbol'] if pick else 'another liquid asset'
    return f"Ray's verdict is {verdict['verdict']}: {reasons}. Consider {alternative}, but verify its risks too."

async def roast(verdict, pick):
    prompt = f"Write exactly two short sentences explaining this deterministic token verdict without inventing data: {fallback(verdict, pick)}"
    async with httpx.AsyncClient(timeout=8) as client:
        if key := os.getenv('GEMINI_API_KEY'):
            try:
                r = await client.post('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent', headers={'x-goog-api-key': key}, json={'contents': [{'parts': [{'text': prompt}]}]})
                r.raise_for_status()
                return r.json()['candidates'][0]['content']['parts'][0]['text']
            except (httpx.HTTPError, KeyError, IndexError, ValueError): pass
        if key := os.getenv('GROQ_API_KEY'):
            try:
                r = await client.post('https://api.groq.com/openai/v1/chat/completions', headers={'Authorization': f'Bearer {key}'}, json={'model': 'llama-3.3-70b-versatile', 'messages': [{'role': 'user', 'content': prompt}]})
                r.raise_for_status()
                return r.json()['choices'][0]['message']['content']
            except (httpx.HTTPError, KeyError, IndexError, ValueError): pass
    return fallback(verdict, pick)
