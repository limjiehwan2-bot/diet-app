from playwright.sync_api import sync_playwright
import json, sys
OUT = "C:/Users/HDEC/diet-app-tools/shots/"
errors = []
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(**p.devices["iPhone 14"], locale="ko-KR")
    pg = ctx.new_page()
    pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto("http://localhost:8765/index.html"); pg.wait_for_timeout(500)
    pg.screenshot(path=OUT + "01-empty.png")

    # 프로필 입력
    pg.click('#tabbar [data-v=settings]')
    pg.fill("#f-age", "34"); pg.fill("#f-height", "175"); pg.fill("#f-weight", "72")
    pg.click('[data-k=goal][data-v=lose]')
    pg.wait_for_timeout(200)
    calc_txt = pg.inner_text("#calc-card")
    print("CALC:", calc_txt.replace("\n", " | "))
    pg.screenshot(path=OUT + "02-settings.png", full_page=True)

    # 음식 추가 (검색)
    pg.click('#tabbar [data-v=today]')
    pg.click('[data-act=add-food][data-meal=b]')
    pg.fill("#q", "ㄱㅂ")
    pg.wait_for_timeout(150)
    print("CHOSEONG results:", pg.inner_text("#results").replace("\n", " | ")[:200])
    pg.screenshot(path=OUT + "03-search.png")
    pg.fill("#q", "공기밥"); pg.click('[data-act=pick][data-i="0"]')
    pg.click('[data-act=qty][data-d="1"]')   # 1.5
    print("TOTAL (공기밥 x1.5):", pg.inner_text("#total"))
    pg.screenshot(path=OUT + "04-detail.png")
    pg.click('[data-act=item-save]')

    # 직접 입력 (1회분) + 저장
    pg.click('[data-act=add-food][data-meal=l]')
    pg.fill("#q", "엄마표 김치전"); pg.click('[data-act=pick-custom]')
    pg.fill("#per", "350"); pg.fill("#qty", "2")
    print("CUSTOM TOTAL:", pg.inner_text("#total"))
    pg.click('[data-act=item-save]')

    # 직접 입력 (100g당)
    pg.click('[data-act=add-food][data-meal=d]')
    pg.click('[data-act=pick-custom]')
    pg.fill("#c-name", "닭가슴살 샐러드(집)"); pg.click('[data-act=c-mode][data-v=g]')
    pg.fill("#per", "120"); pg.fill("#qty", "250")
    print("GRAM TOTAL (120/100g x250g):", pg.inner_text("#total"))
    pg.click('[data-act=item-save]')

    # 물
    pg.click('[data-act=water][data-ml="250"]'); pg.click('[data-act=water][data-ml="500"]')
    pg.click('[data-act=water-custom]'); pg.fill("#w-ml", "350"); pg.click('[data-act=w-save]')
    pg.click('[data-act=water-undo]'); pg.click('[data-act=water][data-ml="150"]')
    pg.wait_for_timeout(200)
    pg.screenshot(path=OUT + "05-today.png", full_page=True)
    print("WATER:", pg.inner_text(".water .amt"))

    # 이전 날짜 + 기록
    pg.click('[data-act=date][data-n="-1"]')
    pg.click('[data-act=add-food][data-meal=d]'); pg.fill("#q", "삼겹살"); pg.click('[data-act=pick][data-i="0"]')
    pg.click('[data-act=item-save]')
    pg.click('[data-act=water][data-ml="500"]')
    pg.click('#tabbar [data-v=history]'); pg.wait_for_timeout(200)
    pg.screenshot(path=OUT + "06-history7.png", full_page=True)
    pg.click('[data-act=range][data-v="30"]'); pg.wait_for_timeout(200)
    pg.screenshot(path=OUT + "07-history30.png", full_page=True)

    # 수정/삭제
    pg.click('#tabbar [data-v=today]'); pg.click('[data-act=date-today]')
    pg.click('[data-act=edit-item] >> nth=0'); pg.wait_for_timeout(150)
    pg.screenshot(path=OUT + "08-edit.png")
    pg.once("dialog", lambda d: d.accept())
    pg.click('[data-act=item-del]')

    # 영속성
    pg.reload(); pg.wait_for_timeout(400)
    st = pg.evaluate("JSON.parse(localStorage.getItem('sikdan.v1'))")
    print("PROFILE:", st["profile"]); print("CUSTOM:", st["custom"]); print("DAYS:", {k: (len(v['items']), v['water']) for k, v in st["logs"].items()})
    print("SW registered:", pg.evaluate("navigator.serviceWorker.getRegistrations().then(r=>r.length)"))

    # 다크 모드
    ctx2 = b.new_context(**p.devices["iPhone 14"], color_scheme="dark")
    pg2 = ctx2.new_page(); pg2.goto("http://localhost:8765/index.html")
    pg2.evaluate("(s)=>localStorage.setItem('sikdan.v1', s)", json.dumps(st)); pg2.reload(); pg2.wait_for_timeout(300)
    pg2.screenshot(path=OUT + "09-dark.png", full_page=True)
    b.close()
print("ERRORS:", errors)
