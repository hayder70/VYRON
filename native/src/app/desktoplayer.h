#pragma once

class QWidget;

/* Keeps a widget of the desktop layer visible after "Show desktop" (Win+D), which lifts the
 * desktop over ordinary windows. Event driven: nothing runs until Windows reports a change. */
namespace desktoplayer {
void sink(QWidget *widget); // behind the programs
void watch(QWidget *widget, bool (*wanted)(const QWidget *));
}
