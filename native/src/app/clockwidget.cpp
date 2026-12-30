#include "app/clockwidget.h"
#include "app/desktoplayer.h"
#include "core/geometry.h"
#include <QContextMenuEvent>
#include <QDateTime>
#include <QGuiApplication>
#include <QLocale>
#include <QMouseEvent>
#include <QPainter>
#include <QPainterPath>
#include <QScreen>

static constexpr QSize BASE(380, 190);

static QList<QRect> screens()
{
    QList<QRect> all{QGuiApplication::primaryScreen()->availableGeometry()};
    for (QScreen *screen : QGuiApplication::screens())
        if (screen != QGuiApplication::primaryScreen())
            all << screen->availableGeometry();
    return all;
}

ClockWidget::ClockWidget(ClockSettings settings) : m_settings(std::move(settings))
{
    setAttribute(Qt::WA_TranslucentBackground);
    setAttribute(Qt::WA_ShowWithoutActivating);
    setWindowTitle("VYRON clock");
    setCursor(Qt::OpenHandCursor);
    m_timer.setSingleShot(true);
    m_timer.setTimerType(Qt::PreciseTimer);
    connect(&m_timer, &QTimer::timeout, this, &ClockWidget::tick);
    flags();
    resize(wanted());
}

QSize ClockWidget::wanted() const
{
    QSize size = BASE * (m_settings.scale / 100.0);
    if (!m_settings.date)
        size.setHeight(size.height() * 2 / 3);
    return size;
}

void ClockWidget::flags()
{
    Qt::WindowFlags f = Qt::FramelessWindowHint | Qt::Tool;
    if (m_settings.layer == Layer::Desktop) {
#ifdef Q_OS_WIN
        // Not Qt's stays-on-bottom flag: it would also undo the lift after "Show desktop".
        f |= Qt::WindowDoesNotAcceptFocus; // a click does not bring it over the programs
#else
        f |= Qt::WindowStaysOnBottomHint;
#endif
    }
    if (m_settings.layer == Layer::OnTop)
        f |= Qt::WindowStaysOnTopHint;
    if (m_settings.clickThrough)
        f |= Qt::WindowTransparentForInput;
    if (f != windowFlags())
        setWindowFlags(f); // hides the window; the caller shows it again
}

void ClockWidget::apply(const ClockSettings &settings)
{
    const QPoint centre = geometry().center();
    const bool shown = isVisible();
    m_settings = settings;
    flags();
    QRect next(QPoint(), wanted());
    next.moveCenter(centre);
    setGeometry(geometry::onScreen(next, screens()));
    m_settings.position = pos();
    if (shown) {
        show();
        tick();
    }
    update();
    emit changed();
}

/* The saved place, pulled back onto a screen if that monitor is gone. */
void ClockWidget::place()
{
    const QPoint at = m_settings.position.value_or(geometry::firstPlace(wanted(), screens().first()));
    setGeometry(geometry::onScreen(QRect(at, wanted()), screens()));
}

void ClockWidget::tick()
{
    update();
    const int step = m_settings.seconds ? 1000 : 60000;
    const int past = int(QDateTime::currentMSecsSinceEpoch() % step);
    m_timer.start(step - past + 20);
}

void ClockWidget::showEvent(QShowEvent *)
{
    if (m_settings.layer == Layer::Desktop)
        desktoplayer::sink(this);
    tick();
}
void ClockWidget::hideEvent(QHideEvent *) { m_timer.stop(); }

void ClockWidget::paintEvent(QPaintEvent *)
{
    QPainter painter(this);
    paint(painter, QDateTime::currentDateTime());
    emit painted();
}

void ClockWidget::paint(QPainter &p, const QDateTime &now) const
{
    const ClockSettings &s = m_settings;
    const qreal k = s.scale / 100.0;
    p.setRenderHints(QPainter::Antialiasing | QPainter::TextAntialiasing);
    p.scale(k, k);
    const QRectF card(6, 6, BASE.width() - 12, (s.date ? BASE.height() : BASE.height() * 2 / 3) - 12);

    if (s.material != Material::Bare) {
        const bool solid = s.material == Material::Solid;
        QLinearGradient ground(card.topLeft(), card.bottomLeft());
        ground.setColorAt(0, QColor(34, 38, 52, solid ? 255 : 165));
        ground.setColorAt(1, QColor(12, 14, 22, solid ? 255 : 190));
        p.setPen(QPen(QColor(255, 255, 255, 34), 1));
        p.setBrush(ground);
        p.drawRoundedRect(card, 26, 26);
    } else {
        p.fillRect(card, QColor(0, 0, 0, 1)); // nearly clear, so it can still be dragged
    }

    const QLocale locale(s.arabic ? QLocale::Arabic : QLocale::English);
    const QString hours = s.hour24 ? now.toString("HH") : QString::number((now.time().hour() + 11) % 12 + 1);
    const QString minutes = now.toString("mm");
    const QString side = s.hour24 ? QString() : (now.time().hour() < 12 ? "AM" : "PM");

    QFont big = font();
    big.setFamilies({"Segoe UI Variable Display", "Segoe UI", "Inter", "DejaVu Sans"});
    big.setPixelSize(84);
    big.setWeight(QFont::Light);
    QFont small = big;
    small.setPixelSize(17);
    small.setWeight(QFont::DemiBold);

    const QFontMetricsF wide(big), narrow(small);
    const qreal colon = 30;
    const bool extra = s.seconds || !side.isEmpty();
    const qreal asideWidth = extra ? 36 : 0;
    const qreal total = wide.horizontalAdvance(hours) + colon + wide.horizontalAdvance(minutes) + asideWidth;
    qreal x = card.center().x() - total / 2;
    const qreal baseline = card.top() + 90;

    const auto text = [&](qreal left, qreal base, const QString &value, const QFont &face, const QColor &colour) {
        p.setFont(face);
        if (s.material == Material::Bare) { // a soft shadow keeps it readable on any picture
            p.setPen(QColor(0, 0, 0, 150));
            p.drawText(QPointF(left + 1.5, base + 2), value);
        }
        p.setPen(colour);
        p.drawText(QPointF(left, base), value);
    };

    text(x, baseline, hours, big, Qt::white);
    x += wide.horizontalAdvance(hours);
    p.setPen(Qt::NoPen);
    p.setBrush(QColor(255, 255, 255, 120));
    p.drawEllipse(QPointF(x + colon / 2, baseline - 42), 4.5, 4.5);
    p.drawEllipse(QPointF(x + colon / 2, baseline - 14), 4.5, 4.5);
    x += colon;
    text(x, baseline, minutes, big, s.accent);
    x += wide.horizontalAdvance(minutes) + 8;
    if (!side.isEmpty())
        text(x, baseline - 44, side, small, s.accent);
    if (s.seconds)
        text(x, baseline - 18, now.toString("ss"), small, Qt::white);

    if (!s.date)
        return;
    const qreal line = baseline + 22, middle = card.center().x();
    p.setPen(QPen(QColor(255, 255, 255, 55), 1));
    p.drawLine(QPointF(middle - 110, line), QPointF(middle - 12, line));
    p.drawLine(QPointF(middle + 12, line), QPointF(middle + 110, line));
    p.setPen(Qt::NoPen);
    p.setBrush(s.accent);
    QPainterPath diamond;
    diamond.addPolygon(QPolygonF({{middle, line - 4}, {middle + 4, line}, {middle, line + 4}, {middle - 4, line}}));
    p.drawPath(diamond);
    QString day = locale.toString(now.date(), s.arabic ? "dddd، d MMMM yyyy" : "dddd, d MMMM yyyy");
    for (QChar &c : day) // the same digits as the time above
        if (c.unicode() >= 0x0660 && c.unicode() <= 0x0669)
            c = QChar('0' + c.unicode() - 0x0660);
    text(middle - narrow.horizontalAdvance(day) / 2, line + 34, day, small, Qt::white);
}

void ClockWidget::mousePressEvent(QMouseEvent *event)
{
    if (event->button() != Qt::LeftButton || m_settings.locked)
        return;
    m_dragging = true;
    m_grab = event->globalPosition().toPoint() - pos();
    setCursor(Qt::ClosedHandCursor);
}

void ClockWidget::mouseMoveEvent(QMouseEvent *event)
{
    if (!m_dragging)
        return;
    const QPoint at = event->globalPosition().toPoint() - m_grab;
    QScreen *screen = QGuiApplication::screenAt(event->globalPosition().toPoint());
    const QRect area = (screen ? screen : QGuiApplication::primaryScreen())->availableGeometry();
    // Alt held: move freely, without clicking into place.
    move(event->modifiers() & Qt::AltModifier ? at : geometry::snap(QRect(at, size()), area));
}

void ClockWidget::mouseReleaseEvent(QMouseEvent *)
{
    if (!m_dragging)
        return;
    m_dragging = false;
    setCursor(Qt::OpenHandCursor);
    setGeometry(geometry::onScreen(geometry(), screens()));
    m_settings.position = pos();
    emit changed();
}

void ClockWidget::wheelEvent(QWheelEvent *event)
{
    if (m_settings.locked || !event->angleDelta().y())
        return;
    ClockSettings next = m_settings;
    next.scale = qBound(ClockSettings::MinScale, next.scale + (event->angleDelta().y() > 0 ? 10 : -10), ClockSettings::MaxScale);
    apply(next);
}

void ClockWidget::contextMenuEvent(QContextMenuEvent *event) { emit menuAsked(event->globalPos()); }
