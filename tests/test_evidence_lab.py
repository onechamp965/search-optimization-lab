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

if __name__ == "__main__":
    unittest.main()
