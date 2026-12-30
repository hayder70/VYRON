#include "core/store.h"
#include <QDir>
#include <QFile>
#include <QJsonDocument>
#include <QSaveFile>

Store::Store(QString folder) : m_folder(std::move(folder)) {}

QString Store::path() const { return m_folder + "/settings.json"; }
QString Store::backupPath(int n) const { return m_folder + QString("/settings.backup-%1.json").arg(n); }

bool Store::read(const QString &file, QJsonObject &out) const
{
    QFile in(file);
    if (!in.open(QIODevice::ReadOnly) || in.size() > 1024 * 1024)
        return false;
    const QJsonDocument document = QJsonDocument::fromJson(in.readAll());
    if (!document.isObject() || !document.object().value("version").isDouble())
        return false;
    out = document.object();
    return true;
}

QJsonObject Store::load()
{
    QJsonObject data;
    if (read(path(), data)) {
        m_source = Source::File;
    } else {
        if (QFile::exists(path())) { // damaged: keep it for the person to look at
            QFile::remove(m_folder + "/settings.damaged.json");
            QFile::rename(path(), m_folder + "/settings.damaged.json");
        }
        m_source = Source::Fresh;
        for (int n = 1; n <= Backups; ++n) {
            if (read(backupPath(n), data)) {
                m_source = Source::Backup;
                break;
            }
        }
    }
    m_newer = data.value("version").toInt() > Version;
    return data;
}

/* The file as it was when VYRON started becomes backup 1; the oldest one drops off. */
void Store::rotate()
{
    QJsonObject good;
    if (m_rotated || !read(path(), good))
        return;
    QFile::remove(backupPath(Backups));
    for (int n = Backups - 1; n >= 1; --n)
        QFile::rename(backupPath(n), backupPath(n + 1));
    QFile::copy(path(), backupPath(1));
    m_rotated = true;
}

bool Store::save(QJsonObject data)
{
    if (m_newer || !QDir().mkpath(m_folder))
        return false;
    rotate();
    data.insert("version", Version);
    QSaveFile out(path());
    if (!out.open(QIODevice::WriteOnly))
        return false;
    out.write(QJsonDocument(data).toJson());
    return out.commit();
}
