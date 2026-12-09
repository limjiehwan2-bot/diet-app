from playwright.sync_api import sync_playwright
import json

OUT = "C:/Users/HDEC/diet-app-tools/shots/"
FAKE = "sk-ant-api03-" + "a" * 30
errors, calls = [], []
mode = {"v": "ok"}

def api(route):
    req = route.request
    calls.append({"headers": req.headers, "body": json.loads(req.post_data)})
    cors = {"access-control-allow-origin": "*", "access-control-allow-headers": "*"}
    if req.method == "OPTIONS":
        return route.fulfill(status=204, headers=cors)
    if mode["v"] == "401":
        return route.fulfill(status=401, headers=cors, content_type="application/json",
                             body=json.dumps({"error": {"type": "authentication_error", "message": "invalid x-api-key"}}))
    if mode["v"] == "notfood":
        inp = {"is_food": False, "name": "책상", "unit": "1개", "kcal": 0, "note": "음식이 아님"}
    else:
        inp = {"is_food": True, "name": "떡국찜닭", "unit": "1인분(약 450g)", "kcal": 620, "note": "닭고기·떡·감자 포함, 양념 보통"}
    route.fulfill(status=200, headers=cors, content_type="application/json", body=json.dumps(
        {"id": "msg_x", "type": "message", "role": "assistant", "model": "claude-haiku-5-5",
         "content": [{"type": "tool_use", "id": "tu_1", "name": "report_food", "input": inp}],
         "stop_reason": "tool_use", "usage": {"input_tokens": 1, "output_tokens": 1}}))

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(**p.devices["iPhone 14"], locale="ko-KR")
    pg = ctx.new_page()
    pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.route("https://api.anthropic.com/**", api)
    pg.goto("http://localhost:8765/index.html"); pg.wait_for_timeout(400)

    # 1) 창 위치: 위쪽에 뜨는지 (키보드로 화면이 줄어든 상황을 낮은 뷰포트로 흉내)
    pg.click('[data-act=add-food][data-meal=b]')
    box = pg.locator(".sheet").bounding_box()
    print("SHEET top/bottom:", round(box["y"]), round(box["y"] + box["height"]), "viewport h:", pg.viewport_size["height"])
    pg.screenshot(path=OUT + "10-sheet-top.png")
    pg.set_viewport_size({"width": 390, "height": 430})
    pg.wait_for_timeout(200)
    box = pg.locator(".sheet").bounding_box()
    print("SHORT viewport sheet bottom <= 430:", round(box["y"] + box["height"]) <= 430)
    pg.set_viewport_size({"width": 390, "height": 844})

    # 2) 목록에 없는 음식 → AI 버튼 → 키 없음 화면
    pg.fill("#q", "떡국찜닭"); pg.wait_for_timeout(150)
    print("NOHIT:", pg.inner_text(".nohit").replace("\n", " | "))
    pg.screenshot(path=OUT + "11-nohit.png")
    pg.click('[data-act=ask-ai]'); pg.wait_for_timeout(150)
    print("NOKEY screen:", pg.inner_text("#sheet-body")[:60].replace("\n", " | "))
    pg.screenshot(path=OUT + "12-nokey.png")
    pg.fill("#ai-key", "wrong"); pg.click('[data-act=ai-key-save]')
    print("BAD KEY toast:", pg.inner_text("#toast"))

    # 3) 정상 키 → AI 결과가 입력칸에 미리 채워짐
    pg.fill("#ai-key", FAKE); pg.click('[data-act=ai-key-save]'); pg.wait_for_selector(".ainote")
    print("AI detail: per=", pg.input_value("#per"), "name=", pg.input_value("#c-name"), "basis=", pg.inner_text(".form .muted"), "total=", pg.inner_text("#total"))
    bb = pg.locator("[data-act=item-save]").bounding_box()
    print("SAVE button bottom:", round(bb["y"] + bb["height"]), "of viewport", pg.viewport_size["height"])
    pg.screenshot(path=OUT + "13-ai-result.png")
    c = calls[-1]
    print("REQ headers ok:", c["headers"].get("x-api-key") == FAKE, c["headers"].get("anthropic-version"), c["headers"].get("anthropic-dangerous-direct-browser-access"))
    print("REQ body:", c["body"]["model"], c["body"]["tool_choice"], c["body"]["messages"])
    pg.click('[data-act=qty][data-d="1"]')   # 1.5인분
    print("TOTAL x1.5:", pg.inner_text("#total"))
    pg.click('[data-act=item-save]'); pg.wait_for_timeout(200)
    st = pg.evaluate("JSON.parse(localStorage.getItem('sikdan.v1'))")
    print("SAVED item:", st["logs"][list(st["logs"])[0]]["items"][0]["kcal"], "| custom:", st["custom"])
    print("KEY not in backup db:", "sk-ant" not in json.dumps(st))

    # 4) 두 번째 검색: 이제 '내 음식'에서 바로 나옴 (AI 호출 없음)
    n = len(calls)
    pg.click('[data-act=add-food][data-meal=l]'); pg.fill("#q", "떡국찜닭"); pg.wait_for_timeout(150)
    print("2nd search first row:", pg.inner_text(".res").replace("\n", " | "), "| new API calls:", len(calls) - n)
    pg.keyboard.press("Escape")

    # 5) 오류 경로: 음식 아님 / 401
    pg.fill("#q", "책상"); mode["v"] = "notfood"; pg.press("#q", "Enter")   # 엔터로도 AI 호출
    pg.wait_for_selector(".ai-lead"); print("NOT FOOD:", pg.inner_text(".ai-lead"))
    pg.click('[data-act=sheet-back]'); pg.fill("#q", "마라샹궈"); mode["v"] = "401"; pg.click('[data-act=ask-ai]')
    pg.wait_for_selector(".ai-lead"); print("401:", pg.inner_text(".ai-lead"), "| btn:", pg.inner_text(".btn-row").replace("\n", " / "))
    pg.screenshot(path=OUT + "14-ai-error.png")
    pg.click('[data-act=sheet-close]')

    # 6) 내 정보의 키 관리 카드
    pg.click('#tabbar [data-v=settings]'); pg.wait_for_timeout(200)
    print("SETTINGS AI card:", pg.inner_text("section:has(#ai-key-s) .note").split("\n")[0])
    pg.locator("section:has(#ai-key-s)").screenshot(path=OUT + "15-settings-ai.png")
    b.close()
print("ERRORS:", errors)
