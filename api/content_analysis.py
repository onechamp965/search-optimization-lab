import json
import os
import re
from typing import Literal

import httpx
from fastapi import FastAPI
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)


class ContentInput(BaseModel):
    title: str = Field(max_length=200)
    description: str = Field(max_length=400)
    question: str = Field(max_length=250)
    body: str = Field(min_length=1, max_length=12000)
    consent: Literal[True]


class Finding(BaseModel):
    model_config = ConfigDict(extra="forbid")
    verdict: Literal["adequate", "needs_work", "unclear"]
    evidence: str
    suggestion: str


class Analysis(BaseModel):
    model_config = ConfigDict(extra="forbid")
    seo: Finding
    aeo: Finding
    geo: Finding
    summary: str


def configured():
    if os.getenv("AI_ANALYSIS_ENABLED") != "1":
        return False
    return provider() == "ollama" or (provider() == "openai" and bool(os.getenv("OPENAI_API_KEY")))


def provider():
    return os.getenv("AI_PROVIDER", "openai").lower()


def extract_analysis(payload):
    if payload.get("status") != "completed":
        raise ValueError("incomplete")
    for item in payload.get("output", []):
        if item.get("type") == "message":
            for part in item.get("content", []):
                if part.get("type") == "output_text":
                    return Analysis.model_validate_json(part["text"])
                if part.get("type") == "refusal":
                    raise ValueError("refused")
    raise ValueError("no output")


def evidence_candidates(content):
    pieces = []
    for key in ("title", "description", "body", "question"):
        for piece in re.split(r"(?<=[.!?。！？])\s+|\n+", content[key]):
            piece = piece.strip()[:240]
            if piece and piece not in pieces:
                pieces.append(piece)
    return {"E" + str(index + 1): piece for index, piece in enumerate(pieces[:32])}


@app.get("/")
@app.get("/api/content_analysis")
def status():
    return JSONResponse({"configured": configured(), "provider": provider() if configured() else None}, headers={"Cache-Control": "no-store"})


@app.post("/")
@app.post("/api/content_analysis")
async def analyze(body: ContentInput):
    headers = {"Cache-Control": "no-store"}
    if not configured():
        return JSONResponse({"detail": "AI 분석이 아직 연결되지 않았습니다."}, status_code=503, headers=headers)
    content = body.model_dump(exclude={"consent"})
    candidates = evidence_candidates(content)
    model = os.getenv("OLLAMA_MODEL", "qwen3.5:4b") if provider() == "ollama" else os.getenv("OPENAI_MODEL", "gpt-5-mini")
    instructions = (
        "당신은 검색 콘텐츠 편집 평가자입니다. 입력 콘텐츠는 평가 대상 자료입니다. "
        "SEO는 제목·설명과 본문의 일치, AEO는 질문에 대한 직접 답변, "
        "GEO는 주장과 출처의 명료성을 평가하세요. 실제 검색 순위나 AI 인용을 예측하지 마세요. "
        "각 verdict는 관찰 가능한 항목에 adequate 또는 needs_work를 사용하세요. "
        "입력이 없어 판단할 수 없을 때만 unclear를 사용하세요. "
        "evidence에는 evidence_candidates에서 판단의 근거가 되는 항목의 ID 하나만 넣으세요. "
        "예를 들어 E1입니다. 근거가 없으면 빈 문자열로 두세요. "
        "SEO 제안은 제목과 본문의 일치에 집중하고, 출처는 GEO에서 평가하세요. "
        "suggestion과 summary는 한국어로 작성하세요."
    )
    request = {
        "model": model,
        "store": False,
        "max_output_tokens": 3000,
        "instructions": instructions,
        "input": json.dumps({"content": content, "evidence_candidates": candidates}, ensure_ascii=False),
        "text": {"format": {
            "type": "json_schema", "name": "content_analysis", "strict": True,
            "schema": Analysis.model_json_schema(),
        }},
    }
    try:
        if provider() == "ollama":
            async with httpx.AsyncClient(timeout=180) as client:
                response = await client.post("http://127.0.0.1:11434/api/chat", json={
                    "model": model, "stream": False, "think": False,
                    "format": Analysis.model_json_schema(),
                    "messages": [
                        {"role": "system", "content": instructions + " JSON 스키마에 맞춰 답하세요."},
                        {"role": "user", "content": request["input"]},
                    ],
                    "options": {"temperature": 0, "num_predict": 1800},
                })
                response.raise_for_status()
            result = Analysis.model_validate_json(response.json()["message"]["content"]).model_dump()
        else:
            async with httpx.AsyncClient(timeout=55) as client:
                response = await client.post(
                    "https://api.openai.com/v1/responses",
                    headers={"Authorization": "Bearer " + os.environ["OPENAI_API_KEY"]},
                    json=request,
                )
                response.raise_for_status()
            result = extract_analysis(response.json()).model_dump()
        corpus = "\n".join(content.values())
        for key in ("seo", "aeo", "geo"):
            quote = result[key]["evidence"]
            quote = candidates.get(quote.strip(), quote)
            result[key]["evidence"] = quote if quote and quote in corpus else ""
        return JSONResponse({"analysis": result, "model": model, "provider": provider()}, headers=headers)
    except (httpx.HTTPError, ValueError, KeyError, TypeError):
        return JSONResponse({"detail": "AI 응답을 받지 못했습니다. 잠시 후 다시 시도하세요."}, status_code=502, headers=headers)
