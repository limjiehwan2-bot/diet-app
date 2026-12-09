import re, sys
p = sys.argv[1]
s = open(p, encoding="utf-8").read()

# 1) 이모지 제거
s = re.sub(r'(\{ id: "[blds]", name: "[^"]+"), icon: "[^"]+" \}', r'\1 }', s)
s = s.replace("<h2>💧 물 섭취</h2>", "<h2>물 섭취</h2>").replace("<h2>💧 물 직접 입력</h2>", "<h2>물 직접 입력</h2>")

# 2) 오늘 화면 마크업 교체
s = s.replace("    const R = 66, C = 2 * Math.PI * R;\n", "")
start = s.index('    <section class="card" aria-label="칼로리 현황">')
end = s.index("    ${MEALS.map((m) => {")
new = '''    <section class="card hero ${state}" aria-label="칼로리 현황">
      <p class="label">오늘 먹은 칼로리</p>
      <p class="big"><b>${n0(kcal)}</b><span>kcal</span></p>
      <div class="meter" role="img" aria-label="권장 ${n0(t.kcal)}kcal 중 ${n0(kcal)}kcal 섭취"><i style="width:${Math.min(pct, 1) * 100}%"></i></div>
      <div class="cap"><span>${Math.round(pct * 100)}%</span><span>권장 ${n0(t.kcal)} kcal</span></div>
      <p class="headline">${msg}</p>
    </section>

    <section class="card water" aria-label="물 섭취 현황">
      <div class="row"><h2>물</h2><span class="muted">목표 ${n0(t.water)} ml</span></div>
      <p class="big amt"><b>${n0(water)}</b><span>ml</span></p>
      <div class="meter" role="img" aria-label="물 섭취 ${Math.round(wPct)}%"><i style="width:${wPct}%"></i></div>
      <div class="cap"><span>${Math.round(wPct)}%</span><span>${water >= t.water ? "목표를 달성했어요" : `${n0(wRem)} ml 남음 · 250ml 컵 약 ${Math.ceil(wRem / 250)}잔`}</span></div>
      <div class="quick">
        <button data-act="water" data-ml="150">+150</button><button data-act="water" data-ml="250">+250</button>
        <button data-act="water" data-ml="500">+500</button><button data-act="water-custom">직접</button>
      </div>
      <button class="link" data-act="water-undo" ${wl.length ? "" : "disabled"}>${wl.length ? `마지막 기록 취소 (${n0(wl[wl.length - 1])}ml)` : "기록한 물이 없어요"}</button>
    </section>

'''
s = s[:start] + new + s[end:]

a = s.index('      return `<section class="card" aria-label="${m.name}">')
b = s.index('    }).join("")}`;\n  }')
new_meal = '''      return `<section class="card" aria-label="${m.name}">
        <div class="meal-head"><h2>${m.name}</h2><span class="kc">${n0(sum)} kcal</span>
          <button class="addbtn" data-act="add-food" data-meal="${m.id}">추가</button></div>
        ${list.length ? `<div class="items">${list.map(itemRow).join("")}</div>` : `<p class="empty">아직 기록이 없어요</p>`}
      </section>`;
'''
s = s[:a] + new_meal + s[b:]
open(p, "w", encoding="utf-8").write(s)
print("ok")
