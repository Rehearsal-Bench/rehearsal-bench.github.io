import io
import json
import unittest
from unittest.mock import Mock

from adapters.chat import complete, request_for


class ChatTests(unittest.TestCase):
    def test_fake_provider(self):
        transport = Mock()
        transport.open.return_value = io.BytesIO(json.dumps({
            "choices":[{"message":{"content":'{"action":"short"}'}}]
        }).encode())
        observation = {"rules":"测试","legal_actions":["short","long"]}
        config = dict(RB_CHAT_URL="https://example.invalid/v1/chat/completions",
                      RB_MODEL="example-model", RB_API_KEY="test-token")
        self.assertEqual(complete(observation, config, transport), '{"action":"short"}')
        req = transport.open.call_args.args[0]
        self.assertEqual(req.get_header("Authorization"), "Bearer test-token")
        payload = json.loads(req.data)
        self.assertEqual(json.loads(payload["messages"][1]["content"]), observation)
        self.assertNotIn(b"test-token", req.data)

    def test_insecure_remote(self):
        with self.assertRaises(ValueError):
            request_for({}, {"RB_CHAT_URL":"http://example.invalid/"})
