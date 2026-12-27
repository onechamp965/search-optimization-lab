import json
import os
import unittest
from unittest.mock import patch

import httpx

from api.content_analysis import ContentInput, analyze, extract_analysis


class AnalysisTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.body = ContentInput(
            title="검색 도우미", description="메뉴 찾기 안내", question="어떻게 찾나요?",
            body="질문을 입력하면 메뉴를 찾습니다.", consent=True,
        )

    async def test_disabled(self):
        with patch.dict(os.environ, {"AI_ANALYSIS_ENABLED": "0"}):
            self.assertEqual((await analyze(self.body)).status_code, 503)

    async def test_ollama_response_and_evidence(self):
        finding = {"verdict": "needs_work", "evidence": "질문을 입력하면", "suggestion": "절차를 추가하세요."}
        result = {"seo": finding, "aeo": finding, "geo": {**finding, "evidence": "없는 문장"}, "summary": "검토 결과"}
        transport = httpx.MockTransport(lambda request: httpx.Response(
            200, json={"message": {"content": json.dumps(result, ensure_ascii=False)}}
        ))
        client = httpx.AsyncClient
        with patch.dict(os.environ, {"AI_ANALYSIS_ENABLED": "1", "AI_PROVIDER": "ollama"}), \
             patch("api.content_analysis.httpx.AsyncClient", side_effect=lambda **kwargs: client(transport=transport)):
            response = await analyze(self.body)
        data = json.loads(response.body)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(data["provider"], "ollama")
        self.assertEqual(data["analysis"]["seo"]["evidence"], "질문을 입력하면")
        self.assertEqual(data["analysis"]["geo"]["evidence"], "")

    def test_incomplete_openai_response(self):
        with self.assertRaises(ValueError):
            extract_analysis({"status": "incomplete", "output": []})


if __name__ == "__main__":
    unittest.main()
