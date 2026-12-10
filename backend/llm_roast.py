"""Optional wording only; the model never decides the verdict.

Plug-and-play LLM providers via .env (no Google AI Studio required):
  1. DeepSeek official  (DEEPSEEK_API_KEY, DEEPSEEK_BASE_URL, DEEPSEEK_MODEL)
  2. OpenAI-compatible  (OPENAI_COMPAT_API_KEY, OPENAI_COMPAT_BASE_URL, OPENAI_COMPAT_MODEL)
     — works with OpenRouter free DeepSeek, Cerebras, Together, Fireworks, etc.
  3. Groq               (GROQ_API_KEY, GROQ_MODEL)
  4. Gemini (optional)  (GEMINI_API_KEY)
  5. Deterministic fallback (zero network, never fails)
"""
import os
import httpx

SYSTEM_PROMPT = (
    "You are Ray, a sharp, no-nonsense Solana trading reality check. "
    "Write exactly two short, punchy plain-English sentences explaining the deterministic token verdict. "
    "Never invent numbers, never contradict the verdict, and mention the safer counter-pick if provided."
)


def fallback(verdict: dict, pick: dict | None, token: dict | None = None) -> str:
    symbol = (token or {}).get('symbol') or 'this token'
    reasons = ', '.join(verdict.get('flags') or []) or 'no guardrail flags triggered'
    alternative = pick['symbol'] if pick and pick.get('symbol') else 'a liquid Solana asset'
    return (
        f"Ray's verdict on {symbol} is {verdict['verdict']}: {reasons}. "
        f"Consider {alternative} instead, and always verify risks before signing."
    )


def _provider_order() -> list[str]:
    forced = os.getenv('LLM_PROVIDER', 'auto').strip().lower()
    if forced == 'none':
        return []
    default = ['deepseek', 'openai_compat', 'groq', 'gemini']
    if forced in default:
        return [forced] + [p for p in default if p != forced]
    return default


def active_llm_provider() -> str:
    """Return the name of the highest-priority configured LLM provider (or 'fallback')."""
    for provider in _provider_order():
        if provider == 'deepseek' and os.getenv('DEEPSEEK_API_KEY', '').strip():
            return f"deepseek ({os.getenv('DEEPSEEK_MODEL', 'deepseek-chat').strip()})"
        if provider == 'openai_compat' and os.getenv('OPENAI_COMPAT_API_KEY', '').strip() and os.getenv('OPENAI_COMPAT_BASE_URL', '').strip():
            return f"openai_compat ({os.getenv('OPENAI_COMPAT_MODEL', 'deepseek/deepseek-chat-v3-0324:free').strip()})"
        if provider == 'groq' and os.getenv('GROQ_API_KEY', '').strip():
            return f"groq ({os.getenv('GROQ_MODEL', 'llama-3.3-70b-versatile').strip()})"
        if provider == 'gemini' and os.getenv('GEMINI_API_KEY', '').strip():
            return 'gemini (gemini-2.5-flash)'
    return 'deterministic_fallback'


async def _call_openai_chat(client: httpx.AsyncClient, base_url: str, api_key: str, model: str, user_prompt: str) -> str | None:
    url = base_url.rstrip('/')
    if not url.endswith('/chat/completions'):
        url = f'{url}/chat/completions'
    headers = {'Authorization': f'Bearer {api_key}', 'Content-Type': 'application/json'}
    # Optional OpenRouter attribution headers when using openrouter.ai
    if 'openrouter.ai' in url:
        headers['HTTP-Referer'] = 'https://ray-seeker.app'
        headers['X-Title'] = 'Ray Solana Reality Check'
    r = await client.post(
        url,
        headers=headers,
        json={
            'model': model,
            'messages': [
                {'role': 'system', 'content': SYSTEM_PROMPT},
                {'role': 'user', 'content': user_prompt},
            ],
            'temperature': 0.4,
            'max_tokens': 140,
        },
    )
    r.raise_for_status()
    content = r.json()['choices'][0]['message']['content']
    return content.strip() if isinstance(content, str) and content.strip() else None


async def roast(verdict: dict, pick: dict | None, token: dict | None = None) -> str:
    base_summary = fallback(verdict, pick, token)
    user_prompt = f"Explain this deterministic verdict in exactly two short sentences without inventing any data: {base_summary}"
    timeout = float(os.getenv('LLM_TIMEOUT_SECONDS', '8'))

    async with httpx.AsyncClient(timeout=timeout) as client:
        for provider in _provider_order():
            try:
                if provider == 'deepseek' and (key := os.getenv('DEEPSEEK_API_KEY', '').strip()):
                    base = os.getenv('DEEPSEEK_BASE_URL', 'https://api.deepseek.com/v1').strip()
                    model = os.getenv('DEEPSEEK_MODEL', 'deepseek-chat').strip()
                    text = await _call_openai_chat(client, base, key, model, user_prompt)
                    if text:
                        return text

                elif provider == 'openai_compat' and (key := os.getenv('OPENAI_COMPAT_API_KEY', '').strip()):
                    base = os.getenv('OPENAI_COMPAT_BASE_URL', '').strip()
                    if not base:
                        continue
                    model = os.getenv('OPENAI_COMPAT_MODEL', 'deepseek/deepseek-chat-v3-0324:free').strip()
                    text = await _call_openai_chat(client, base, key, model, user_prompt)
                    if text:
                        return text

                elif provider == 'groq' and (key := os.getenv('GROQ_API_KEY', '').strip()):
                    model = os.getenv('GROQ_MODEL', 'llama-3.3-70b-versatile').strip()
                    text = await _call_openai_chat(client, 'https://api.groq.com/openai/v1', key, model, user_prompt)
                    if text:
                        return text

                elif provider == 'gemini' and (key := os.getenv('GEMINI_API_KEY', '').strip()):
                    r = await client.post(
                        'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
                        headers={'x-goog-api-key': key},
                        json={'contents': [{'parts': [{'text': f'{SYSTEM_PROMPT}\n\n{user_prompt}'}]}]},
                    )
                    r.raise_for_status()
                    text = r.json()['candidates'][0]['content']['parts'][0]['text']
                    if isinstance(text, str) and text.strip():
                        return text.strip()
            except (httpx.HTTPError, KeyError, IndexError, ValueError, TypeError):
                continue

    return base_summary
