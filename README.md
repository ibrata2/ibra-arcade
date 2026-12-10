# IBRA ARCADE 🎮

<p align="center"><img src="docs/icon.png" width="160"></p>

تطبيق للتلفزيون (Android TV / TV Box / تابلت) يخلّي **الموبايل جويستك**.
تفتح التطبيق على التلفزيون، تمسح الكود بكاميرا الموبايل، ويصير الموبايل عصا تحكم — بدون تنزيل أي تطبيق على الموبايل.

- لحد **4 لاعبين** على نفس الواي فاي، كل واحد بلونه واسمه
- الجويستك والأزرار تتغير حسب اللعبة
- وضع **الماوس**: الموبايل يصير لوحة لمس تحرك مؤشر على التلفزيون
- ريموت التلفزيون يشتغل هم
- فحص وتثبيت التحديث من داخل التطبيق

## الألعاب
| اللعبة | الحالة |
|---|---|
| IBRA RESCUE — حبل النجاة | ✅ تنلعب (تنجاب تلقائياً من مستودعها وقت البناء) |
| IBRA World Tour — جولة حول العالم | ✅ تنلعب |
| IBRA TANK — الدبابة | ✅ تنلعب (النسخة الخفيفة) |
| IBRA ZOMBIE — زومبي جماعي | ✅ لحد 4 لاعبين (لعبة خاصة بالتلفزيون، `games/zombie`) |
| IBRA PENGUINS — البطاريق | قريباً |

## شلون يشتغل
```
الموبايل (متصفح)  ──واي فاي──▶  خادم داخل التطبيق :8080  ──▶  واجهة التلفزيون  ──▶  اللعبة (iframe)
     جويستك                       WebSocket /ws                 تدوس أزرار الكيبورد داخل اللعبة
```
- `app/src/main/java/.../PadServer.java` — خادم ملفات + WebSocket بجافا خالصة (بدون مكتبات)
- `app/src/main/assets/web/tv/` — واجهة التلفزيون
- `app/src/main/assets/web/pad/` — صفحة الجويستك اللي تنفتح بالموبايل
- `app/src/main/assets/web/games.json` — قائمة الألعاب وأزرار كل لعبة

## إضافة لعبة جديدة
1. اللعبة تكون HTML وتنلعب بالكيبورد (الأسهم/Enter/حروف).
2. تنحط بـ `assets/web/games/<id>/` (أو تنجاب بملف البناء مثل حبل النجاة).
3. تنضاف بـ `games.json` ويه أزرارها:
```json
{ "id": "tank", "ready": true, "url": "games/tank/index.html", "players": 2,
  "buttons": [{ "id": "A", "label": "اضرب", "code": "Space" }],
  "keymap": { "2": { "ArrowLeft": "KeyA", "ArrowRight": "KeyD", "Space": "KeyF" } } }
```
- `nav` اختياري: محدد CSS لشاشات قوائم اللعبة (مثل `".screen.show"`) حتى الأسهم تتنقل بين أزرارها.
- `input: "pad"`: اللعبة ما تستلم كيبورد، بس رسائل `ibraPad` فيها رقم اللاعب (لألعاب أكثر من لاعب). وتستلم `ibraPlayers` بقائمة اللاعبين، وتكدر ترسل `ibraVibrate` حتى يهتز موبايل لاعب.
- `keymap` اختياري: يحوّل أزرار لاعب 2/3/4 لأزرار ثانية حتى كل لاعب يتحكم بشخصيته.
- واللعبة تكدر تستلم رقم اللاعب مباشرة:
```js
addEventListener('message', e => { const m = e.data && e.data.ibraPad; if (m) console.log(m.p, m.code, m.down); });
```

## البناء والنشر
كل دفع على `main` يبني APK بـ GitHub Actions وينشره بالإصدارات حسب رقم ملف `VERSION`.

---
برمجة وتطوير **ابراهيم الخزرجي** — [ibraprogram.netlify.app](https://ibraprogram.netlify.app/) · [Telegram](https://t.me/ibraprogram) · TikTok: ibraprogram
