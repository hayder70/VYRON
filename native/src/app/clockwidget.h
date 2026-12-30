#pragma once
#include "core/settings.h"
#include <QTimer>
#include <QWidget>
#include <functional>

/* The clock: one small window painted by hand. It wakes only when what it shows changes. */
class ClockWidget : public QWidget {
    Q_OBJECT
public:
    explicit ClockWidget(ClockSettings settings);
    const ClockSettings &settings() const { return m_settings; }
    void apply(const ClockSettings &settings);
    void place();
    void paint(QPainter &painter, const QDateTime &now) const;

signals:
    void painted();
    void changed();
    void menuAsked(const QPoint &at);

protected:
    void paintEvent(QPaintEvent *) override;
    void mousePressEvent(QMouseEvent *) override;
    void mouseMoveEvent(QMouseEvent *) override;
    void mouseReleaseEvent(QMouseEvent *) override;
    void wheelEvent(QWheelEvent *) override;
    void contextMenuEvent(QContextMenuEvent *) override;
    void showEvent(QShowEvent *) override;
    void hideEvent(QHideEvent *) override;

private:
    void tick();
    QSize wanted() const;
    void flags();
    ClockSettings m_settings;
    QTimer m_timer;
    QPoint m_grab;
    bool m_dragging = false;
};
