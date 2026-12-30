#pragma once
#include <QColor>
#include <QJsonObject>
#include <QPoint>
#include <optional>

enum class Material { Glass, Solid, Bare };
enum class Layer { Desktop, Normal, OnTop };

/* The clock's settings. Anything missing or out of range in a file becomes the default. */
struct ClockSettings {
    bool hour24 = false;
    bool seconds = false;
    bool date = true;
    bool locked = false;
    bool clickThrough = false;
    bool arabic = false;
    Material material = Material::Glass;
    Layer layer = Layer::Desktop;
    int scale = 100; // per cent, 60 to 240
    QColor accent{"#bcd0ff"};
    std::optional<QPoint> position;

    static constexpr int MinScale = 60;
    static constexpr int MaxScale = 240;
    static ClockSettings fromJson(const QJsonObject &json);
    QJsonObject toJson() const;
};
