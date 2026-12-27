# VYRON — Adaptive Desktop Organizer

**by URUK ARC-7** · Free · No activation key · No telemetry · [الشرح بالعربية ↓](#الشرح-بالعربية)

![VYRON tour](docs/vyron-tour.gif)

Video: [vyron-tour.mp4](docs/vyron-tour.mp4)

> **Current state:** VYRON 1.0.0 is an interface you can arrange and customize. It does **not** open the programs on your computer yet; the icons and files you see are examples.

## Download

| System | File |
|---|---|
| Windows 10 / 11 | [VYRON-Setup-1.0.0-Windows10-11.exe](https://github.com/hayder70/VYRON/releases/download/desktop-v1.0.0/VYRON-Setup-1.0.0-Windows10-11.exe) |
| Windows 7 / 8 / 8.1 (32 and 64-bit) | [VYRON-Setup-1.0.0-Windows7-8.exe](https://github.com/hayder70/VYRON/releases/download/desktop-v1.0.0/VYRON-Setup-1.0.0-Windows7-8.exe) |
| Debian / Ubuntu (64-bit) | [vyron_1.0.0_amd64.deb](https://github.com/hayder70/VYRON/releases/download/desktop-v1.0.0/vyron_1.0.0_amd64.deb) |
| Other Linux (64-bit) | [VYRON-1.0.0-x86_64.AppImage](https://github.com/hayder70/VYRON/releases/download/desktop-v1.0.0/VYRON-1.0.0-x86_64.AppImage) |

Checksums: [SHA256SUMS.txt](https://github.com/hayder70/VYRON/releases/download/desktop-v1.0.0/SHA256SUMS.txt)

## Install

**Windows:** run the setup file and follow the steps. You can choose the folder. It adds Desktop and Start menu shortcuts.
The installer is not code-signed, so SmartScreen may warn you: choose **More info**, then **Run anyway**.
To remove it: **Settings → Apps** (Windows 7: **Control Panel → Programs**) → VYRON → Uninstall.

**Debian / Ubuntu:**

```bash
sudo apt install ./vyron_1.0.0_amd64.deb
sudo apt remove vyron-desktop      # to remove
```

**AppImage:** `chmod +x VYRON-1.0.0-x86_64.AppImage`, then run it.

## How to use it

| To do this | Do this |
|---|---|
| Open a group | Click it |
| Move groups, the dock or the logo | Drag them |
| Rename a group | Open it, then double-click its name |
| Add a group | **+** button in the top bar |
| Delete groups | Pencil button, then the trash icon |
| Lock everything in place | Lock button in the top bar |
| Search apps and actions | **Ctrl + K**; arrows to move, Enter to run, Esc to close |
| Alarm, timer, stopwatch | **Clocks** button; set the time with the arrows or by typing |
| Add your own files | **Library → Add files**. Only names and small previews are kept; your files are not moved or changed |
| Sort library items | **Auto-sort**, or drag an item onto a dock circle |
| Swap dock circles | Drag one onto another |
| Change a circle's colour | Right-click it |
| Themes and wallpapers | **Customize → Themes** |
| Icon shape, finish and dock position | **Customize → Icons** |
| Logo, clock position, seconds | **Customize → Layout** |
| Hide the background, keep the tools | **Desktop view** |
| Full screen | **F11** |

### Language and typing

English is the default. To switch to Arabic, open **Customize** and press **Arabic**; press the same button to return.
Names you type yourself (groups, sections) are kept exactly as written.

## Screenshots

### Desktop

![Desktop](docs/screenshots/desktop.jpg)

### An open group

![An open group](docs/screenshots/group.jpg)

### Library

![Library](docs/screenshots/library.jpg)

### Clocks

![Clocks](docs/screenshots/clocks.jpg)

### Themes

![Themes](docs/screenshots/themes.jpg)

### Layout settings

![Layout settings](docs/screenshots/layout.jpg)

### Search

![Search](docs/screenshots/search.jpg)

### Desktop view

![Desktop view](docs/screenshots/desktop-view.jpg)

### Arabic

![Arabic](docs/screenshots/arabic.jpg)

## Limits of the installed program

- It does not launch other programs yet.
- **Images & Web**: uploading your own picture works; Pinterest and extracting pictures from web pages need a server and do not work.
- **Download Project ZIP** needs a server and does not work.
- On very light backgrounds the clock and top buttons are hard to read.
- The Windows 7/8 build uses Electron 22, which no longer receives security updates. It has not been tested on a real Windows 7 or 8 computer.

## Build from source

```bash
npm ci
npm run dev                      # web preview
cd desktop && npm ci && npm run build   # installers, written to desktop/out
```

The earlier Rust version is in the [rust-version](https://github.com/hayder70/VYRON/tree/rust-version) branch.

## License

Free software, GPL-3.0. Use it, share it and change it; shared copies keep the same license. No warranty. [Short notice](LICENSE).

---

<div dir="rtl">

## الشرح بالعربية

**من URUK ARC-7** · مجاني · بلا مفتاح تفعيل · بلا تتبّع

> **الوضع الحالي:** الإصدار 1.0.0 واجهة ترتّبها وتخصصها. **لا يفتح برامج جهازك بعد**، والأيقونات والملفات الظاهرة أمثلة.

### التنزيل

| النظام | الملف |
|---|---|
| ويندوز 10 و11 | [VYRON-Setup-1.0.0-Windows10-11.exe](https://github.com/hayder70/VYRON/releases/download/desktop-v1.0.0/VYRON-Setup-1.0.0-Windows10-11.exe) |
| ويندوز 7 و8 و8.1 (32 و64 بت) | [VYRON-Setup-1.0.0-Windows7-8.exe](https://github.com/hayder70/VYRON/releases/download/desktop-v1.0.0/VYRON-Setup-1.0.0-Windows7-8.exe) |
| ديبيان وأوبونتو (64 بت) | [vyron_1.0.0_amd64.deb](https://github.com/hayder70/VYRON/releases/download/desktop-v1.0.0/vyron_1.0.0_amd64.deb) |
| توزيعات لينكس الأخرى (64 بت) | [VYRON-1.0.0-x86_64.AppImage](https://github.com/hayder70/VYRON/releases/download/desktop-v1.0.0/VYRON-1.0.0-x86_64.AppImage) |

ملف التحقق: [SHA256SUMS.txt](https://github.com/hayder70/VYRON/releases/download/desktop-v1.0.0/SHA256SUMS.txt)

### التثبيت

**ويندوز:** شغّل ملف التثبيت واتبع الخطوات. تستطيع اختيار المجلد، ويُضاف اختصار على سطح المكتب وفي قائمة ابدأ.
المثبّت غير موقّع بشهادة، فإذا ظهر تحذير SmartScreen فاختر **More info** ثم **Run anyway**.
للحذف: **الإعدادات ← التطبيقات** (في ويندوز 7: **لوحة التحكم ← البرامج**) ← VYRON ← إلغاء التثبيت.

**ديبيان وأوبونتو:** `sudo apt install ./vyron_1.0.0_amd64.deb` وللحذف `sudo apt remove vyron-desktop`

**AppImage:** نفّذ `chmod +x VYRON-1.0.0-x86_64.AppImage` ثم شغّله.

### طريقة الاستخدام

| لكي | افعل |
|---|---|
| تفتح مجموعة | انقر عليها |
| تنقل المجموعات أو الشريط أو الشعار | اسحبها |
| تغيّر اسم مجموعة | افتحها ثم انقر مرتين على اسمها |
| تضيف مجموعة | زر **+** في الأعلى |
| تحذف مجموعات | زر القلم ثم أيقونة سلة المهملات |
| تثبّت كل شيء في مكانه | زر القفل في الأعلى |
| تبحث | **Ctrl + K**، الأسهم للتنقل وEnter للتنفيذ وEsc للإغلاق |
| المنبه والمؤقت وساعة الإيقاف | زر **الساعات**، واضبط الوقت بالأسهم أو بالكتابة |
| تضيف ملفاتك | **المكتبة ← إضافة ملفات**. تُحفظ الأسماء ومعاينات صغيرة فقط، ولا تُنقل ملفاتك ولا تتغير |
| ترتّب المكتبة | **فرز تلقائي**، أو اسحب عنصراً إلى إحدى الدوائر |
| تبدّل أماكن الدوائر | اسحب دائرة فوق أخرى |
| تغيّر لون دائرة | انقر عليها بالزر الأيمن |
| الثيمات والخلفيات | **تخصيص ← الثيمات** |
| شكل الأيقونات وموضع الشريط | **تخصيص ← الأيقونات** |
| الشعار وموضع الساعة والثواني | **تخصيص ← التخطيط** |
| تخفي الخلفية وتبقي الأدوات | **وضع سطح المكتب** |
| ملء الشاشة | **F11** |

#### اللغة والكتابة

الإنكليزية هي اللغة الأساسية. للعربية افتح **Customize** واضغط **Arabic**، واضغط الزر نفسه للعودة.
الأسماء التي تكتبها بنفسك تبقى كما كتبتها.

### حدود البرنامج المثبّت

- لا يشغّل برامج أخرى بعد.
- **الصور والويب:** رفع صورتك يعمل، أما Pinterest وجلب الصور من صفحات الويب فيحتاجان خادماً ولا يعملان.
- زر **تنزيل المشروع** يحتاج خادماً ولا يعمل.
- على الخلفيات الفاتحة جداً تصعب قراءة الساعة والأزرار العلوية.
- نسخة ويندوز 7 و8 تستخدم Electron 22 الذي توقفت تحديثاته الأمنية، ولم تُختبر على جهاز ويندوز 7 أو 8 حقيقي.

### الترخيص

برنامج حر بترخيص GPL-3.0: استخدمه وشاركه وعدّله، وتبقى النسخ الموزعة بالترخيص نفسه، دون أي ضمان.

</div>
