#include "app/desktoplayer.h"
#include <QWidget>

#ifdef Q_OS_WIN
#include <QTimer>
#include <windows.h>

namespace {

QWidget *widget = nullptr;
bool (*wanted)(const QWidget *) = nullptr;
bool raised = false;

bool isDesktop(HWND window)
{
    wchar_t name[32] = {};
    GetClassNameW(window, name, 32);
    return !wcscmp(name, L"Progman") || !wcscmp(name, L"WorkerW");
}

void put(HWND where)
{
    SetWindowPos(HWND(widget->winId()), where, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
}

/* Raise only if it is the desktop that hides the widget: a program covering it stays on top. */
void look()
{
    if (!widget->isVisible() || !wanted(widget) || !isDesktop(GetForegroundWindow()))
        return;
    RECT r;
    GetWindowRect(HWND(widget->winId()), &r);
    const HWND there = WindowFromPoint(POINT{(r.left + r.right) / 2, (r.top + r.bottom) / 2});
    if (there && isDesktop(GetAncestor(there, GA_ROOT))) {
        put(HWND_TOPMOST);
        raised = true;
    }
}

void CALLBACK moved(HWINEVENTHOOK, DWORD, HWND window, LONG, LONG, DWORD, DWORD)
{
    if (!window)
        return;
    if (isDesktop(window)) {
        // The order of the windows settles a moment after the desktop takes the focus.
        for (int delay : {100, 500})
            QTimer::singleShot(delay, widget, look);
        return;
    }
    wchar_t name[32] = {};
    GetClassNameW(window, name, 32);
    if (raised && wcscmp(name, L"Shell_TrayWnd") != 0) { // the taskbar alone changes nothing
        raised = false;
        if (wanted(widget)) {
            put(HWND_NOTOPMOST);
            put(HWND_BOTTOM);
        }
    }
}

}

void desktoplayer::sink(QWidget *target)
{
    SetWindowPos(HWND(target->winId()), HWND_BOTTOM, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
}

void desktoplayer::watch(QWidget *target, bool (*when)(const QWidget *))
{
    widget = target;
    wanted = when;
    SetWinEventHook(EVENT_SYSTEM_FOREGROUND, EVENT_SYSTEM_FOREGROUND, nullptr, moved, 0, 0,
                    WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS);
}
#else
void desktoplayer::sink(QWidget *) {}
void desktoplayer::watch(QWidget *, bool (*)(const QWidget *)) {}
#endif
