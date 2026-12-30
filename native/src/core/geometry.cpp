#include "core/geometry.h"
#include <algorithm>
#include <cstdlib>

namespace geometry {

static long long overlap(const QRect &a, const QRect &b)
{
    const QRect both = a.intersected(b);
    return both.isEmpty() ? 0 : (long long)both.width() * both.height();
}

/* The screen holding most of the widget, or the first one if it is on none (a monitor was removed). */
QRect onScreen(QRect widget, const QList<QRect> &screens)
{
    if (screens.isEmpty())
        return widget;
    QRect best = screens.first();
    for (const QRect &screen : screens)
        if (overlap(widget, screen) > overlap(widget, best))
            best = screen;
    widget.moveLeft(std::clamp(widget.left(), best.left(), std::max(best.left(), best.left() + best.width() - widget.width())));
    widget.moveTop(std::clamp(widget.top(), best.top(), std::max(best.top(), best.top() + best.height() - widget.height())));
    return widget;
}

static int nearest(int at, std::initializer_list<int> stops, int reach)
{
    for (int stop : stops)
        if (std::abs(at - stop) <= reach)
            return stop;
    return at;
}

QPoint snap(QRect widget, const QRect &screen, int reach)
{
    const int gap = 16;
    return {nearest(widget.left(), {screen.left() + gap, screen.left() + (screen.width() - widget.width()) / 2, screen.left() + screen.width() - widget.width() - gap}, reach),
            nearest(widget.top(), {screen.top() + gap, screen.top() + (screen.height() - widget.height()) / 2, screen.top() + screen.height() - widget.height() - gap}, reach)};
}

QPoint firstPlace(const QSize &size, const QRect &screen)
{
    return {screen.left() + (screen.width() - size.width()) / 2, screen.top() + screen.height() / 6};
}

}
