# App Store Connect API で、アプリの ID（バンドル ID）を登録し、アプリが作られているか確かめる。
# 使い方: python3 asc.py <AuthKey.p8>   環境変数 ASC_KEY_ID・ASC_ISSUER_ID・BUNDLE
# アプリそのもの（App Store Connect の「マイApp」）は API では作れないので、無ければ止めて知らせる。
import json, os, sys, time, urllib.request, urllib.error
import jwt

KEY_ID, ISSUER, BUNDLE = os.environ["ASC_KEY_ID"], os.environ["ASC_ISSUER_ID"], os.environ["BUNDLE"]
token = jwt.encode(
    {"iss": ISSUER, "iat": int(time.time()), "exp": int(time.time()) + 900, "aud": "appstoreconnect-v1"},
    open(sys.argv[1]).read(), algorithm="ES256", headers={"kid": KEY_ID, "typ": "JWT"})


def call(method, path, body=None):
    req = urllib.request.Request("https://api.appstoreconnect.apple.com" + path, method=method,
                                 data=json.dumps(body).encode() if body else None,
                                 headers={"Authorization": "Bearer " + token, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        print(f"{method} {path} -> {e.code}: {e.read().decode()[:800]}")
        raise


# 乗務記録アプリ（net.minnavi.driver）の ID を登録しておく（登録済みならそのまま）
ids = [b for b in call("GET", f"/v1/bundleIds?filter[identifier]={BUNDLE}&limit=5")["data"]
       if b["attributes"]["identifier"] == BUNDLE]
if ids:
    print("バンドル ID は登録済み:", BUNDLE)
else:
    r = call("POST", "/v1/bundleIds", {"data": {"type": "bundleIds", "attributes": {
        "identifier": BUNDLE, "name": "minnavi driver", "platform": "IOS"}}})
    print("バンドル ID を登録しました:", BUNDLE, r["data"]["id"])

apps = call("GET", f"/v1/apps?filter[bundleId]={BUNDLE}&limit=5")["data"]
if not apps:
    print(f"::error::App Store Connect にアプリ（バンドル ID {BUNDLE}）がまだありません。「マイApp」で新規作成してから、もう一度動かしてください。")
    sys.exit(1)
print("アプリ:", apps[0]["attributes"]["name"], apps[0]["id"])
