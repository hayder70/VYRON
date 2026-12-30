#include "core/settings.h"
#include <QJsonArray>
#include <QRegularExpression>
#include <algorithm>
#include <cmath>

static const char *MATERIALS[] = {"glass", "solid", "bare"};
static const char *LAYERS[] = {"desktop", "normal", "top"};

static int indexOf(const QString &value, const char *const *names, int count, int fallback)
{
    for (int i = 0; i < count; ++i)
        if (value == QLatin1String(names[i]))
            return i;
    return fallback;
}

ClockSettings ClockSettings::fromJson(const QJsonObject &json)
{
    ClockSettings s;
    const auto flag = [&](const char *name, bool &into) {
        if (json.value(name).isBool())
            into = json.value(name).toBool();
    };
    flag("hour24", s.hour24);
    flag("seconds", s.seconds);
    flag("date", s.date);
    flag("locked", s.locked);
    flag("clickThrough", s.clickThrough);
    flag("arabic", s.arabic);
    s.material = Material(indexOf(json.value("material").toString(), MATERIALS, 3, int(s.material)));
    s.layer = Layer(indexOf(json.value("layer").toString(), LAYERS, 3, int(s.layer)));
    const double scale = json.value("scale").toDouble(s.scale);
    s.scale = int(std::clamp(scale, double(MinScale), double(MaxScale)));
    static const QRegularExpression hex("^#[0-9a-fA-F]{6}$");
    if (hex.match(json.value("accent").toString()).hasMatch())
        s.accent = QColor(json.value("accent").toString());
    const QJsonArray at = json.value("position").toArray();
    if (at.size() == 2 && at[0].isDouble() && at[1].isDouble() && std::abs(at[0].toDouble()) < 100000 && std::abs(at[1].toDouble()) < 100000)
        s.position = QPoint(at[0].toInt(), at[1].toInt());
    return s;
}

QJsonObject ClockSettings::toJson() const
{
    QJsonObject json{{"hour24", hour24}, {"seconds", seconds}, {"date", date}, {"locked", locked},
                     {"clickThrough", clickThrough}, {"arabic", arabic},
                     {"material", MATERIALS[int(material)]}, {"layer", LAYERS[int(layer)]},
                     {"scale", scale}, {"accent", accent.name()}};
    if (position)
        json.insert("position", QJsonArray{position->x(), position->y()});
    return json;
}
