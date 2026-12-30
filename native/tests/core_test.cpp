#include "core/geometry.h"
#include "core/settings.h"
#include "core/store.h"
#include <QFile>
#include <QJsonArray>
#include <QJsonDocument>
#include <QTemporaryDir>
#include <QTest>

static void write(const QString &file, const QByteArray &text)
{
    QFile out(file);
    QVERIFY(out.open(QIODevice::WriteOnly));
    out.write(text);
}

class CoreTest : public QObject {
    Q_OBJECT
private slots:
    void settingsRoundTrip()
    {
        ClockSettings s;
        s.hour24 = s.seconds = s.arabic = true;
        s.material = Material::Bare;
        s.layer = Layer::OnTop;
        s.scale = 170;
        s.accent = QColor("#7dffc4");
        s.position = QPoint(-200, 40); // a screen left of the main one
        QCOMPARE(ClockSettings::fromJson(s.toJson()).toJson(), s.toJson());
    }
    void badValuesBecomeDefaults()
    {
        const ClockSettings s = ClockSettings::fromJson({{"scale", 1e18}, {"material", "lava"}, {"accent", "red; x"}, {"hour24", "yes"}, {"position", QJsonArray{1e12, 2}}});
        QCOMPARE(s.scale, ClockSettings::MaxScale);
        QCOMPARE(int(s.material), int(Material::Glass));
        QCOMPARE(s.accent, ClockSettings().accent);
        QCOMPARE(s.hour24, false);
        QVERIFY(!s.position);
    }
    void savesAndKeepsBackups()
    {
        QTemporaryDir dir;
        for (int run = 1; run <= 8; ++run) { // eight starts of the program
            Store store(dir.path());
            store.load();
            QVERIFY(store.save({{"run", run}}));
            QVERIFY(store.save({{"run", run}})); // a second save in one run makes no second backup
        }
        Store store(dir.path());
        QCOMPARE(store.load().value("run").toInt(), 8);
        QVERIFY(QFile::exists(store.backupPath(Store::Backups)));
        QVERIFY(!QFile::exists(store.backupPath(Store::Backups + 1)));
    }
    void damagedFileComesBackFromBackup()
    {
        QTemporaryDir dir;
        for (int run = 1; run <= 2; ++run) {
            Store store(dir.path());
            store.load();
            store.save({{"run", run}});
        }
        write(dir.path() + "/settings.json", "{ half a fi");
        Store store(dir.path());
        QCOMPARE(store.load().value("run").toInt(), 1);
        QCOMPARE(store.source(), Store::Source::Backup);
        QVERIFY(QFile::exists(dir.path() + "/settings.damaged.json"));
    }
    void newerFileIsNotOverwritten()
    {
        QTemporaryDir dir;
        write(dir.path() + "/settings.json", "{\"version\": 99, \"later\": true}");
        Store store(dir.path());
        store.load();
        QVERIFY(!store.save({{"run", 1}}));
    }
    void widgetsStayOnAScreen()
    {
        const QList<QRect> screens{{0, 0, 1920, 1040}, {1920, 0, 1280, 1024}};
        QCOMPARE(geometry::onScreen({2000, 100, 380, 190}, screens).topLeft(), QPoint(2000, 100));
        QCOMPARE(geometry::onScreen({5000, 3000, 380, 190}, screens).topLeft(), QPoint(1540, 850)); // that monitor is gone
        QCOMPARE(geometry::onScreen({-90, -40, 380, 190}, screens).topLeft(), QPoint(0, 0));
    }
    void snapping()
    {
        const QRect screen(0, 0, 1920, 1040);
        QCOMPARE(geometry::snap({22, 600, 380, 190}, screen), QPoint(16, 600));
        QCOMPARE(geometry::snap({775, 420, 380, 190}, screen), QPoint(770, 425));
        QCOMPARE(geometry::snap({300, 300, 380, 190}, screen), QPoint(300, 300));
    }
};

QTEST_GUILESS_MAIN(CoreTest)
#include "core_test.moc"
