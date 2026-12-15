"""Run against the local Firestore emulator loaded with firestore.rules."""
import base64
import json
import os
import time
import uuid
from urllib.error import HTTPError
from urllib.request import Request, urlopen

HOST = os.environ.get("FIRESTORE_EMULATOR_HOST", "127.0.0.1:8789")
if not HOST.startswith(("localhost:", "127.0.0.1:")):
    raise SystemExit("Use a loopback Firestore emulator")
DB = "projects/demo-syntax/databases/(default)/documents"
ROOT = "http://" + HOST + "/v1/" + DB
ID = str(uuid.uuid4())
PATH = "/users/owner/projects/" + ID


def credentials(uid, provider):
    def encode(value):
        return base64.urlsafe_b64encode(json.dumps(value).encode()).decode().rstrip("=")
    now = int(time.time())
    payload = {"sub": uid, "user_id": uid, "aud": "demo-syntax",
               "iss": "https://securetoken.google.com/demo-syntax", "iat": now, "exp": now + 3600,
               "firebase": {"sign_in_provider": provider}}
    return {"Authorization": "Bearer " + encode({"alg": "none", "typ": "JWT"}) + "." + encode(payload) + "."}


def request(path, *, write=None, uid="owner", provider="google.com", expect=(200,)):
    headers = credentials(uid, provider) if uid else {}
    body = None
    if write:
        body = json.dumps({"writes": [write]}).encode()
        headers["Content-Type"] = "application/json"
    req = Request(ROOT + path, data=body, headers=headers)
    try:
        with urlopen(req) as response:
            status, data = response.status, json.load(response)
    except HTTPError as exc:
        status, data = exc.code, json.load(exc)
    assert status in expect, (status, expect, data)
    return data


def timestamp(key):
    return {"fieldPath": key, "setToServerValue": "REQUEST_TIME"}


def create(id):
    fields = {k: {"stringValue": v} for k, v in
              dict(name="Average", filename="a.py", source="print(17 / 2)", language="python").items()}
    return {"update": {"name": DB + id, "fields": fields}, "currentDocument": {"exists": False},
            "updateTransforms": [timestamp("updatedAt"), timestamp("createdAt")]}


def update(fields, version=None):
    write = {"update": {"name": DB + PATH, "fields": fields}, "updateMask": {"fieldPaths": list(fields)},
             "updateTransforms": [timestamp("updatedAt")]}
    if version:
        write["currentDocument"] = {"updateTime": version}
    return write


if __name__ == "__main__":
    request(":commit", write=create(PATH))
    old = request(PATH)
    rev1 = {"revision": {"integerValue": "1"}}
    for uid, provider in [(None, ""), ("another", "google.com"), ("owner", "anonymous")]:
        args = dict(uid=uid, provider=provider, expect=(403,))
        request(PATH, **args)
        request("/users/owner/projects", **args)
        for write in [create(PATH + "-other"), update(rev1), {"delete": DB + PATH}]:
            request(":commit", write=write, **args)
    for field, bad in [("name", ""), ("name", "a"*101), ("filename", ""), ("filename", "a"*256),
                       ("source", ""), ("source", "a"*12001), ("language", "ruby"), ("extra", "x")]:
        fields = {field: {"stringValue": bad}}
        bad_create = create(PATH + "-bad")
        bad_create["update"]["fields"].update(fields)
        request(":commit", write=bad_create, expect=(403,))
        request(":commit", write=update({**rev1, **fields}), expect=(403,))
    for key in ["name", "source", "filename", "language"]:
        for value in [None, {"integerValue": "12"}]:
            invalid = create(PATH + "-invalid")
            if value is None:
                del invalid["update"]["fields"][key]
            else:
                invalid["update"]["fields"][key] = value
            request(":commit", write=invalid, expect=(403,))
    for key in ["createdAt", "updatedAt"]:
        invalid = create(PATH + "-time")
        invalid["updateTransforms"] = [t for t in invalid["updateTransforms"] if t["fieldPath"] != key]
        invalid["update"]["fields"][key] = {"timestampValue": "2021-01-01T00:00:00Z"}
        request(":commit", write=invalid, expect=(403,))
    request(":commit", write=update({**rev1, "createdAt": {"timestampValue": "2021-01-01T00:00:00Z"}}), expect=(403,))
    bad_time = update(rev1)
    del bad_time["updateTransforms"]
    request(":commit", write=bad_time, expect=(403,))
    for r in [0, 2]:
        request(":commit", write=update({"revision": {"integerValue": str(r)}}), expect=(403,))
    no_revision = update({"name": {"stringValue": "test"}})
    request(":commit", write=no_revision, expect=(403,))
    invalid = create(PATH + "-revision")
    invalid["update"]["fields"]["revision"] = {"integerValue": "1"}
    request(":commit", write=invalid, expect=(403,))
    request(":commit", write=update(rev1, old["updateTime"]))
    current = request(PATH)
    assert current["fields"]["createdAt"] == old["fields"]["createdAt"]
    assert current["fields"]["updatedAt"] != old["fields"]["updatedAt"]
    request(":commit", write=update(rev1), expect=(403,))
    request(":commit", write=update({"revision": {"integerValue": "2"}}, old["updateTime"]), expect=(400,409,))
    request(":commit", write={"delete": DB + PATH, "currentDocument": {"updateTime": old["updateTime"]}}, expect=(400,409,))
    assert request(PATH)["updateTime"] == current["updateTime"]
    request(":commit", write={"delete": DB + PATH, "currentDocument": {"updateTime": current["updateTime"]}})
    request(PATH, expect=(404,))
    print("Passed owner CRUD, legacy migration, field/timestamp validation, revision checks, stale update/delete, guest/anonymous/cross-user denial.")
