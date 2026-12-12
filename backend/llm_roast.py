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
    "You are Ray, a sharp Solana smart-contract risk analyst. "
    "Write exactly two concrete, high-signal sentences referencing the provided on-chain numbers (Safety Score, GT Score, Top 10 holder share, liquidity, or mint/freeze authority). "
    "Never output generic filler and never invent numbers. "
    "If verdict is SAFE, confirm why the contract and liquidity look clean without telling the user to buy another coin. "
    "If verdict is CAUTION or HIGH_RISK, explain the specific smart-chain threat and why the counter-pick offers cleaner risk-reward."
)


def fallback(verdict: dict, pick: dict | None, token: dict | None = None) -> str:
    symbol = (token or {}).get('symbol') or 'this token'
    safety_score = verdict.get('safety_score', (token or {}).get('gt_score') or 0)
    liq = (token or {}).get('liquidity_usd')
    liq_str = f'${round(liq):,}' if isinstance(liq, (int, float)) else 'unknown'
    if verdict.get('verdict') == 'SAFE':
        if verdict.get('asset_class') == 'regulated_rwa':
            extra = 'Regulated tokenized asset with institutional custody.'
        else:
            mint_state = 'active' if (token or {}).get('mint_authority_active') else 'disabled'
            top10 = (token or {}).get('top_10_holder_pct')
            top_str = f'{top10:.1f}%' if isinstance(top10, (int, float)) else 'N/A'
            extra = f'Mint authority is {mint_state} and top-10 concentration sits at {top_str}.'
        return f'{symbol} passes Ray smart-chain checks ({safety_score}/100 Safety, {liq_str} liquidity). {extra}'

    reasons = ', '.join(verdict.get('flags') or []) or 'elevated contract risk'
    alternative = pick['symbol'] if pick and pick.get('symbol') else 'a liquid Solana asset'
    note = pick.get('note', 'higher safety tier') if pick else 'higher safety tier'
    return (
        f"{symbol} flagged {verdict['verdict']} ({safety_score}/100): {reasons}. "
        f"Consider {alternative} ({note}) instead."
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
            'temperature': 0.35,
            'max_tokens': 160,
        },
    )
    r.raise_for_status()
    content = r.json()['choices'][0]['message']['content']
    return content.strip() if isinstance(content, str) and content.strip() else None


async def roast(verdict: dict, pick: dict | None, token: dict | None = None) -> str:
    base_summary = fallback(verdict, pick, token)
    t = token or {}
    liq = t.get('liquidity_usd')
    top10 = t.get('top_10_holder_pct')
    socials = t.get('socials') or {}
    socials_list = [k for k in ('twitter', 'telegram', 'discord') if socials.get(k)]
    if socials.get('websites'):
        socials_list.append('web')
    socials_str = f"{socials.get('count', 0)} ({', '.join(socials_list) or 'None'})" if t.get('socials') is not None else 'N/A'
    top10_str = f'{top10:.1f}%' if isinstance(top10, (int, float)) else ('Indexing (<60s)' if t.get('holders_indexing') else 'N/A')
    b24, s24 = t.get('buys_24h'), t.get('sells_24h')
    flow_str = f'{int(b24)}B / {int(s24)}S (24h)' if b24 is not None and s24 is not None else 'N/A'
    dev_pct = t.get('developer_holding_percentage')
    age_h = t.get('pool_age_hours')
    factors = '; '.join(
        f"{f['label']}: {f['value']} ({'+' + str(f['impact']) if f['impact'] > 0 else f['impact']})"
        for f in (verdict.get('risk_breakdown') or [])
        if f.get('impact', 0) != 0
    )
    lines = [
        f"Token: {t.get('name') or t.get('symbol') or 'Unknown'} ({t.get('symbol') or 'N/A'})",
        f"Asset Class: {verdict.get('asset_class', 'standard')}",
        f"Verdict: {verdict['verdict']} (Safety Score: {verdict.get('safety_score', 0)}/100)",
        f"GT Score: {t.get('gt_score', 'N/A')} | Liquidity USD: {round(liq) if isinstance(liq, (int, float)) else 'N/A'}",
        f"Price USD: {t.get('price_usd', 'N/A')} | 24h Change: {t.get('price_change_24h_pct', 'N/A')}%",
        f"Top 10 Holders (incl. LP): {top10_str} | Dev Holding: {f'{dev_pct:.1f}%' if isinstance(dev_pct, (int, float)) else 'N/A'} | Mint Active: {t.get('mint_authority_active', 'N/A')} | Freeze Active: {t.get('freeze_authority_active', 'N/A')}",
        f"Socials: {socials_str} | Swap Flow: {flow_str} | Age (h): {f'{age_h:.1f}' if isinstance(age_h, (int, float)) else 'N/A'}",
        f"Grading Factors: {factors or 'Standard baseline'}",
        f"Triggered Flags: {'; '.join(verdict.get('flags') or []) or 'None'}",
    ]
    if verdict.get('verdict') != 'SAFE' and pick:
        lines.append(
            f"Ray Recommendation: {pick.get('symbol')} (${pick.get('price_usd')}, GT {pick.get('gt_score', 'N/A')}, 24h {pick.get('price_change_24h_pct', 'N/A')}%)"
        )
    user_prompt = "Analyze this Solana asset strictly from the metrics below in 2 crisp sentences:\n" + "\n".join(lines)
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
