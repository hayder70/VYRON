#include "app/clockwidget.h"
#include "app/desktoplayer.h"
#include "app/shell.h"
#include "core/store.h"
#include <QApplication>
#include <QDateTime>
#include <QDir>
#include <QFile>
#include <QLockFile>
#include <QPainter>
#include <QStandardPaths>

/* --snapshot FILE draws the three styles into a picture and ends: used to look at the design. */
static int snapshot(const QString &file)
{
    QImage sheet(1180, 560, QImage::Format_ARGB32_Premultiplied);
    QPainter p(&sheet);
    QLinearGradient sky(0, 0, 0, 560);
    sky.setColorAt(0, QColor("#14275a"));
    sky.setColorAt(1, QColor("#8a5a8c"));
    p.fillRect(sheet.rect(), sky);
    const QDateTime when(QDate(2026, 12, 30), QTime(10, 24, 36));
    for (int i = 0; i < 6; ++i) {
        ClockSettings s;
        s.material = Material(i % 3);
        s.seconds = i >= 3;
        s.arabic = i >= 3;
        s.accent = QColor(i >= 3 ? "#ffd28a" : "#bcd0ff");
        ClockWidget clock(s);
        p.save();
        p.translate(8 + (i % 3) * 392, i >= 3 ? 300 : 60);
        clock.paint(p, when);
        p.restore();
    }
    p.end();
    return sheet.save(file) ? 0 : 1;
}

int main(int argc, char **argv)
{
    QApplication app(argc, argv);
    app.setApplicationName("VYRON Native");
    app.setApplicationVersion(VYRON_VERSION);
    app.setOrganizationName("URUK ARC-7");
    app.setQuitOnLastWindowClosed(false);
    app.setWindowIcon(Shell::icon());

    const QStringList args = app.arguments();
    const int shot = args.indexOf("--snapshot");
    if (shot > 0 && shot + 1 < args.size())
        return snapshot(args[shot + 1]);

    const QString folder = QStandardPaths::writableLocation(QStandardPaths::AppLocalDataLocation);
    QDir().mkpath(folder);
    QLockFile once(folder + "/running.lock");
    if (!once.tryLock())
        return 0; // already running

    Store store(folder);
    ClockWidget clock(ClockSettings::fromJson(store.load().value("clock").toObject()));
    Shell shell(store, clock);
    // --ready FILE: written after the clock is first drawn, so a build machine can time the start.
    const int ready = args.indexOf("--ready");
    if (ready > 0 && ready + 1 < args.size())
        QObject::connect(&clock, &ClockWidget::painted, &app, [file = args[ready + 1]] {
            QFile out(file);
            if (!out.exists() && out.open(QIODevice::WriteOnly))
                out.write("ready");
        });
    clock.place();
    clock.show();
    desktoplayer::watch(&clock, [](const QWidget *w) {
        return static_cast<const ClockWidget *>(w)->settings().layer == Layer::Desktop;
    });
    return app.exec();
}
