#include "app/shell.h"
#include <QActionGroup>
#include <QCoreApplication>
#include <QDir>
#include <QPainter>
#include <QSettings>

static const char *RUN = "HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Run";

QIcon Shell::icon()
{
    QPixmap art(64, 64);
    art.fill(Qt::transparent);
    QPainter p(&art);
    p.setRenderHint(QPainter::Antialiasing);
    p.setPen(Qt::NoPen);
    p.setBrush(QColor(20, 24, 38));
    p.drawEllipse(2, 2, 60, 60);
    p.setPen(QPen(QColor("#bcd0ff"), 6, Qt::SolidLine, Qt::RoundCap, Qt::RoundJoin));
    p.drawPolyline(QPolygon({{18, 20}, {32, 46}, {46, 20}}));
    p.end();
    return QIcon(art);
}

QString Shell::say(const char *english, const char *arabic) const
{
    return QString::fromUtf8(m_clock.settings().arabic ? arabic : english);
}

Shell::Shell(Store &store, ClockWidget &clock) : m_store(store), m_clock(clock)
{
    m_later.setSingleShot(true);
    m_later.setInterval(400); // several changes in a row are written once
    connect(&m_later, &QTimer::timeout, this, &Shell::keep);
    connect(&clock, &ClockWidget::changed, &m_later, qOverload<>(&QTimer::start));
    connect(qApp, &QCoreApplication::aboutToQuit, this, [this] { if (m_later.isActive()) keep(); });
    connect(&clock, &ClockWidget::menuAsked, this, [this](const QPoint &at) { fill(); m_menu.popup(at); m_menu.activateWindow(); });
    connect(&m_menu, &QMenu::aboutToShow, this, &Shell::fill);
    m_tray.setIcon(icon());
    m_tray.setToolTip("VYRON");
    m_tray.setContextMenu(&m_menu);
    connect(&m_tray, &QSystemTrayIcon::activated, this, [this](QSystemTrayIcon::ActivationReason why) {
        if (why == QSystemTrayIcon::Trigger)
            m_clock.setVisible(!m_clock.isVisible());
    });
    fill();
    m_tray.show();
}

void Shell::keep()
{
    m_later.stop();
    m_store.save(QJsonObject{{"clock", m_clock.settings().toJson()}});
}

void Shell::fill()
{
    m_menu.clear();
    qDeleteAll(m_menu.findChildren<QMenu *>(Qt::FindDirectChildrenOnly));
    const ClockSettings s = m_clock.settings();
    m_menu.setLayoutDirection(s.arabic ? Qt::RightToLeft : Qt::LeftToRight);

    const auto set = [this](auto change) {
        ClockSettings next = m_clock.settings();
        change(next);
        m_clock.apply(next);
    };
    const auto check = [&](QMenu *menu, const QString &label, bool on, auto change) {
        QAction *action = menu->addAction(label);
        action->setCheckable(true);
        action->setChecked(on);
        connect(action, &QAction::triggered, this, [set, change] { set(change); });
    };

    m_menu.addAction(m_clock.isVisible() ? say("Hide the clock", "إخفاء الساعة") : say("Show the clock", "إظهار الساعة"),
                     this, [this] { m_clock.setVisible(!m_clock.isVisible()); });
    m_menu.addSeparator();
    check(&m_menu, say("24-hour time", "نظام 24 ساعة"), s.hour24, [](ClockSettings &c) { c.hour24 = !c.hour24; });
    check(&m_menu, say("Seconds", "الثواني"), s.seconds, [](ClockSettings &c) { c.seconds = !c.seconds; });
    check(&m_menu, say("Date", "التاريخ"), s.date, [](ClockSettings &c) { c.date = !c.date; });

    QMenu *style = m_menu.addMenu(say("Style", "الشكل"));
    check(style, say("Glass", "زجاج"), s.material == Material::Glass, [](ClockSettings &c) { c.material = Material::Glass; });
    check(style, say("Solid", "مصمت"), s.material == Material::Solid, [](ClockSettings &c) { c.material = Material::Solid; });
    check(style, say("Text only", "نص فقط"), s.material == Material::Bare, [](ClockSettings &c) { c.material = Material::Bare; });

    QMenu *colour = m_menu.addMenu(say("Colour", "اللون"));
    const struct { const char *en, *ar, *hex; } COLOURS[] = {{"Moon", "قمري", "#bcd0ff"}, {"Sakura", "وردي", "#ffc4d8"}, {"Aurora", "أخضر", "#7dffc4"}, {"Sunset", "ذهبي", "#ffd28a"}, {"White", "أبيض", "#ffffff"}};
    for (const auto &c : COLOURS) {
        const QColor value(c.hex);
        check(colour, say(c.en, c.ar), s.accent == value, [value](ClockSettings &k) { k.accent = value; });
    }

    QMenu *size = m_menu.addMenu(say("Size", "الحجم"));
    for (int scale : {80, 100, 130, 170, 220})
        check(size, QString("%1%").arg(scale), s.scale == scale, [scale](ClockSettings &c) { c.scale = scale; });

    QMenu *layer = m_menu.addMenu(say("Position", "طبقة العرض"));
    check(layer, say("On the desktop, behind programs", "على سطح المكتب خلف البرامج"), s.layer == Layer::Desktop, [](ClockSettings &c) { c.layer = Layer::Desktop; });
    check(layer, say("Like a normal window", "مثل أي نافذة"), s.layer == Layer::Normal, [](ClockSettings &c) { c.layer = Layer::Normal; });
    check(layer, say("Always on top", "فوق كل النوافذ"), s.layer == Layer::OnTop, [](ClockSettings &c) { c.layer = Layer::OnTop; });

    check(&m_menu, say("Lock in place", "تثبيت المكان"), s.locked, [](ClockSettings &c) { c.locked = !c.locked; });
    check(&m_menu, say("Let clicks pass through", "تمرير النقرات من خلالها"), s.clickThrough, [](ClockSettings &c) { c.clickThrough = !c.clickThrough; });
    check(&m_menu, "العربية", s.arabic, [](ClockSettings &c) { c.arabic = !c.arabic; });

#ifdef Q_OS_WIN
    // Off unless the person turns it on. Only this user's own start-up entry is touched.
    QAction *start = m_menu.addAction(say("Start with Windows", "التشغيل مع ويندوز"));
    start->setCheckable(true);
    start->setChecked(QSettings(RUN, QSettings::NativeFormat).contains("VYRONNative"));
    connect(start, &QAction::triggered, this, [](bool on) {
        QSettings run(RUN, QSettings::NativeFormat);
        if (on)
            run.setValue("VYRONNative", '"' + QDir::toNativeSeparators(QCoreApplication::applicationFilePath()) + '"');
        else
            run.remove("VYRONNative");
    });
#else
    Q_UNUSED(RUN)
#endif

    m_menu.addSeparator();
    m_menu.addAction(say("Exit", "خروج"), qApp, &QCoreApplication::quit);
}
