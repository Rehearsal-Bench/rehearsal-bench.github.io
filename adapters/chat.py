"""Optional trusted Chat Completions adapter, called once per observation."""
import json
import os
import sys
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def request_for(observation, config):
    url = config["RB_CHAT_URL"]
    target = urlsplit(url)
    local = target.hostname in ("localhost", "127.0.0.1", "::1")
    if target.scheme != "https" and not (local and target.scheme == "http"):
        raise ValueError("use HTTPS or local HTTP")
    body = {"model": config["RB_MODEL"], "messages": [
        {"role": "system", "content": '请选择一个合法动作。仅返回一个 JSON 对象 {"action":"动作名"}。'},
        {"role": "user", "content": json.dumps(observation, ensure_ascii=False)}
    ]}
    headers = {"Content-Type": "application/json"}
    if config.get("RB_API_KEY"):
        headers["Authorization"] = "Bearer " + config["RB_API_KEY"]
    return Request(url, data=json.dumps(body).encode(), headers=headers)


def complete(observation, config, transport):
    with transport.open(request_for(observation, config), timeout=50) as response:
        return json.load(response)["choices"][0]["message"]["content"]


if __name__ == "__main__":
    print(complete(json.load(sys.stdin), os.environ, build_opener(NoRedirect)))
