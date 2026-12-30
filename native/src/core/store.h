#pragma once
#include <QJsonObject>
#include <QString>

/* One JSON file with a version number. It is written in one step, earlier copies are kept,
 * and a damaged file is never written over before it has been set aside. */
class Store {
public:
    static constexpr int Version = 1;
    static constexpr int Backups = 5;
    enum class Source { Fresh, File, Backup };

    explicit Store(QString folder);
    QJsonObject load();
    bool save(QJsonObject data);
    Source source() const { return m_source; }
    QString path() const;
    QString backupPath(int n) const;

private:
    bool read(const QString &file, QJsonObject &out) const;
    void rotate();
    QString m_folder;
    Source m_source = Source::Fresh;
    bool m_newer = false; // written by a later VYRON: read, never overwritten
    bool m_rotated = false;
};
