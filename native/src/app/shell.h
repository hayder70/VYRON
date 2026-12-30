#pragma once
#include "app/clockwidget.h"
#include "core/store.h"
#include <QIcon>
#include <QMenu>
#include <QSystemTrayIcon>
#include <QTimer>

/* The tray icon, the menu (shared with the clock's right-click) and saving. */
class Shell : public QObject {
    Q_OBJECT
public:
    Shell(Store &store, ClockWidget &clock);
    static QIcon icon();

private:
    void fill();
    void keep();
    QString say(const char *english, const char *arabic) const;
    Store &m_store;
    ClockWidget &m_clock;
    QMenu m_menu;
    QSystemTrayIcon m_tray;
    QTimer m_later;
};
