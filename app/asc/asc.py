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
            b = r.read()
            return json.loads(b) if b.strip() else {}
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

# TestFlight の内部テスト：グループ「内部」を作り（全部の版を配る）、このアカウントの人（パールさん）を入れる。
# 内部テストは Apple の審査なしで、届いたらすぐ iPhone の TestFlight アプリに出る。
app_id = apps[0]["id"]
groups = [g for g in call("GET", f"/v1/apps/{app_id}/betaGroups?limit=50")["data"] if g["attributes"].get("isInternalGroup")]
if groups:
    gid = groups[0]["id"]
    print("内部テストのグループあり:", groups[0]["attributes"]["name"])
else:
    gid = call("POST", "/v1/betaGroups", {"data": {"type": "betaGroups",
        "attributes": {"name": "内部", "isInternalGroup": True, "hasAccessToAllBuilds": True},
        "relationships": {"app": {"data": {"type": "apps", "id": app_id}}}}})["data"]["id"]
    print("内部テストのグループを作りました")
have = {t["attributes"].get("email") for t in call("GET", f"/v1/betaGroups/{gid}/betaTesters?limit=200")["data"]}
for u in call("GET", "/v1/users?limit=50")["data"]:
    a = u["attributes"]
    email = a.get("username")
    if not email or email in have:
        continue
    try:
        call("POST", "/v1/betaTesters", {"data": {"type": "betaTesters",
            "attributes": {"email": email, "firstName": a.get("firstName") or "", "lastName": a.get("lastName") or ""},
            "relationships": {"betaGroups": {"data": [{"type": "betaGroups", "id": gid}]}}}})
        print("内部テストに入れました:", email[:3] + "…")
    except urllib.error.HTTPError:
        print("内部テストに入れられませんでした（手で入れる）")

# TestFlight の公開リンク（外部テスト）：グループ「公開」を作り、最新の処理済みの版を入れて、Apple のベータ審査に出す。
# 審査用の連絡先（電話・メール）は contact.json.enc に暗号にして置いてある（合言葉は ASC_PASS）。公開リンクはログに出す。
import subprocess
CONTACT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "contact.json.enc")
try:
    if os.path.exists(CONTACT) and os.environ.get("ASC_PASS"):
        ct = json.loads(subprocess.run(["openssl", "enc", "-d", "-aes-256-cbc", "-pbkdf2", "-iter", "200000", "-in", CONTACT, "-pass", "env:ASC_PASS"],
                                       check=True, capture_output=True).stdout)
        me = [u["attributes"] for u in call("GET", "/v1/users?limit=50")["data"] if "ACCOUNT_HOLDER" in (u["attributes"].get("roles") or [])]
        me = me[0] if me else {}
        # テストの説明・意見の送り先・プライバシーポリシー（日本語）
        loc = {"locale": "ja", "description": "タクシー運転手のための乗務記録アプリ（テスト版）。乗車・降車をワンタップで記録し、日報の写真読み取り、目標までの残り、近くの乗り場やライブカメラ、みんなの記録からの答えを出します。",
               "feedbackEmail": ct["email"], "privacyPolicyUrl": "https://aiflexnavi-hash.github.io/drive-log/privacy.html", "marketingUrl": "https://minnavi.net/driver/"}
        have = [x for x in call("GET", f"/v1/apps/{app_id}/betaAppLocalizations?limit=50")["data"] if x["attributes"]["locale"] == "ja"]
        if have:
            call("PATCH", f"/v1/betaAppLocalizations/{have[0]['id']}", {"data": {"type": "betaAppLocalizations", "id": have[0]["id"], "attributes": {k: v for k, v in loc.items() if k != "locale"}}})
        else:
            call("POST", "/v1/betaAppLocalizations", {"data": {"type": "betaAppLocalizations", "attributes": loc, "relationships": {"app": {"data": {"type": "apps", "id": app_id}}}}})
        rd = call("GET", f"/v1/apps/{app_id}/betaAppReviewDetail")["data"]
        call("PATCH", f"/v1/betaAppReviewDetails/{rd['id']}", {"data": {"type": "betaAppReviewDetails", "id": rd["id"], "attributes": {
            "contactFirstName": me.get("firstName") or "yoshimasa", "contactLastName": me.get("lastName") or "sakamoto", "contactPhone": ct["phone"], "contactEmail": ct["email"],
            "demoAccountRequired": False, "notes": "ログインは不要です。開くとすぐ使えます。乗務を始めると位置を記録します（乗務の記録のため。乗務を終えると止まります）。"}}})
        print("ベータ審査の情報を入れました")
        ext = [g for g in call("GET", f"/v1/apps/{app_id}/betaGroups?limit=50")["data"] if not g["attributes"].get("isInternalGroup")]
        if ext:
            eg = ext[0]
        else:
            eg = call("POST", "/v1/betaGroups", {"data": {"type": "betaGroups", "attributes": {"name": "公開", "publicLinkEnabled": True, "publicLinkLimitEnabled": False, "feedbackEnabled": True},
                                                           "relationships": {"app": {"data": {"type": "apps", "id": app_id}}}}})["data"]
            print("外部テストのグループ「公開」を作りました")
        if not eg["attributes"].get("publicLinkEnabled"):
            eg = call("PATCH", f"/v1/betaGroups/{eg['id']}", {"data": {"type": "betaGroups", "id": eg["id"], "attributes": {"publicLinkEnabled": True, "publicLinkLimitEnabled": False}}})["data"]
        builds = [b for b in call("GET", f"/v1/builds?filter[app]={app_id}&sort=-uploadedDate&limit=5")["data"] if b["attributes"].get("processingState") == "VALID" and not b["attributes"].get("expired")]
        if builds:
            b = builds[0]
            try:
                call("POST", f"/v1/betaGroups/{eg['id']}/relationships/builds", {"data": [{"type": "builds", "id": b["id"]}]})
            except urllib.error.HTTPError:
                pass
            try:
                call("POST", "/v1/betaAppReviewSubmissions", {"data": {"type": "betaAppReviewSubmissions", "relationships": {"build": {"data": {"type": "builds", "id": b["id"]}}}}})
                print("ベータ審査に出しました: ビルド", b["attributes"].get("version"))
            except urllib.error.HTTPError:
                print("ベータ審査は出し済みか、出せませんでした: ビルド", b["attributes"].get("version"))
        print("PUBLIC_LINK:", eg["attributes"].get("publicLink"))
except Exception as e:
    print("::warning::公開リンクの準備で止まりました:", str(e)[:300])
