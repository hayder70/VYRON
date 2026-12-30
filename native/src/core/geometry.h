#pragma once
#include <QList>
#include <QRect>

/* Keeps a widget on a screen that exists, and lets it click into place at edges and middles. */
namespace geometry {
QRect onScreen(QRect widget, const QList<QRect> &screens);
QPoint snap(QRect widget, const QRect &screen, int reach = 14);
QPoint firstPlace(const QSize &size, const QRect &screen);
}
