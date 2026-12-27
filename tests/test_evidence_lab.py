import unittest
from pydantic import ValidationError
from api.evidence_lab import Evidence, Request, build_result

class CitationTests(unittest.TestCase):
    def setUp(self):
        self.items = [Evidence(id="E1", text="보증 기간은 1년입니다."), Evidence(id="E2", text="용량은 500mL입니다.")]

    def test_exact_quote_from_selected_id(self):
        result = build_result('{"relevant_ids":["E1"]}', self.items)
        self.assertEqual(result, [{"id": "E1", "quote": "보증 기간은 1년입니다."}])

    def test_absent_unknown_and_duplicate(self):
        self.assertEqual(build_result('{"relevant_ids":[]}', self.items), [])
        with self.assertRaises(ValueError): build_result('{"relevant_ids":["E3"]}', self.items)
        with self.assertRaises(ValueError): build_result('{"relevant_ids":["E1","E1"]}', self.items)

    def test_model_cannot_inject_quote(self):
        with self.assertRaises(ValidationError):
            build_result('{"relevant_ids":["E1"],"quote":"보증은 10년"}', self.items)

    def test_request_consent_and_unique_ids(self):
        with self.assertRaises(ValidationError): Request(question="기간은?", evidence=self.items, consent=False)
        with self.assertRaises(ValidationError): Request(question="기간은?", evidence=[self.items[0], self.items[0]], consent=True)

class ProviderEndpointTests(unittest.TestCase):
    def setUp(self):
        from unittest.mock import patch
        from fastapi.testclient import TestClient
        from api.evidence_lab import app
        self.patch = patch.dict("os.environ", {"AI_ANALYSIS_ENABLED": "1", "AI_PROVIDER": "openai", "OPENAI_API_KEY": "test-only", "OPENAI_MODEL": "example-model"})
        self.patch.start()
        self.client = TestClient(app)
        self.body = {"question": "보증 기간은?", "evidence": [{"id": "E1", "text": "보증은 1년입니다."}], "consent": True}

    def tearDown(self):
        self.patch.stop()

    def test_openai_structured_output_is_mapped_to_original(self):
        from unittest.mock import patch, AsyncMock, MagicMock
        response = MagicMock()
        response.json.return_value = {"status": "completed", "output": [{"type": "message", "content": [{"type": "output_text", "text": '{"relevant_ids":["E1"]}'}]}]}
        client = AsyncMock()
        client.__aenter__.return_value.post.return_value = response
        with patch("api.evidence_lab.httpx.AsyncClient", return_value=client):
            result = self.client.post("/api/evidence_lab", json=self.body)
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json()["citations"], [{"id": "E1", "quote": "보증은 1년입니다."}])
        request = client.__aenter__.return_value.post.call_args.kwargs["json"]
        self.assertFalse(request["store"])
        self.assertTrue(request["text"]["format"]["strict"])

    def test_unknown_reference_fails_closed(self):
        from unittest.mock import patch, AsyncMock, MagicMock
        response = MagicMock()
        response.json.return_value = {"status": "completed", "output": [{"type": "message", "content": [{"type": "output_text", "text": '{"relevant_ids":["E2"]}'}]}]}
        client = AsyncMock()
        client.__aenter__.return_value.post.return_value = response
        with patch("api.evidence_lab.httpx.AsyncClient", return_value=client):
            result = self.client.post("/api/evidence_lab", json=self.body)
        self.assertEqual(result.status_code, 502)
        self.assertNotIn("citations", result.json())

if __name__ == "__main__":
    unittest.main()
