; Two optional boxes in the installer, both off on a first install: a desktop shortcut and starting with Windows.
; A silent install does neither unless asked: /desktopicon /autostart
!include nsDialogs.nsh
!define RUN_KEY "Software\Microsoft\Windows\CurrentVersion\Run"
!define RUN_NAME "com.urukarc7.vyron.desktop"

!ifndef BUILD_UNINSTALLER
  Var vyronDesktopBox
  Var vyronStartBox
  Var vyronDesktop
  Var vyronStart

  !macro customPageAfterChangeDir
    Page custom vyronOptionsShow vyronOptionsLeave

    Function vyronOptionsShow
      ${If} ${isUpdated}
        Abort
      ${EndIf}
      nsDialogs::Create 1018
      Pop $0
      ${If} $LANGUAGE == 1025
        ${NSD_CreateCheckbox} 0 10u 100% 12u "إنشاء اختصار على سطح المكتب"
        Pop $vyronDesktopBox
        ${NSD_CreateCheckbox} 0 30u 100% 12u "تشغيل VYRON عند بدء تشغيل ويندوز"
        Pop $vyronStartBox
      ${Else}
        ${NSD_CreateCheckbox} 0 10u 100% 12u "Create a desktop shortcut"
        Pop $vyronDesktopBox
        ${NSD_CreateCheckbox} 0 30u 100% 12u "Launch VYRON when Windows starts"
        Pop $vyronStartBox
      ${EndIf}
      ; Show what is already there, so running the setup again changes nothing by itself.
      ${If} ${FileExists} "$DESKTOP\${SHORTCUT_NAME}.lnk"
        ${NSD_Check} $vyronDesktopBox
      ${EndIf}
      ReadRegStr $0 HKCU "${RUN_KEY}" "${RUN_NAME}"
      ${If} $0 != ""
        ${NSD_Check} $vyronStartBox
      ${EndIf}
      nsDialogs::Show
    FunctionEnd

    Function vyronOptionsLeave
      ${NSD_GetState} $vyronDesktopBox $vyronDesktop
      ${NSD_GetState} $vyronStartBox $vyronStart
    FunctionEnd
  !macroend

  !macro customInstall
    ${GetParameters} $R0
    ClearErrors
    ${GetOptions} $R0 "/desktopicon" $R1
    ${IfNot} ${Errors}
      StrCpy $vyronDesktop 1
    ${EndIf}
    ClearErrors
    ${GetOptions} $R0 "/autostart" $R1
    ${IfNot} ${Errors}
      StrCpy $vyronStart 1
    ${EndIf}
    ; 1 = ticked, 0 = unticked on the page, empty = never asked (update or silent): leave things as they are.
    ${If} $vyronDesktop == 1
      CreateShortCut "$DESKTOP\${SHORTCUT_NAME}.lnk" "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
      WinShell::SetLnkAUMI "$DESKTOP\${SHORTCUT_NAME}.lnk" "${APP_ID}"
    ${ElseIf} $vyronDesktop == 0
      Delete "$DESKTOP\${SHORTCUT_NAME}.lnk"
    ${EndIf}
    ${If} $vyronStart == 1
      WriteRegStr HKCU "${RUN_KEY}" "${RUN_NAME}" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --background'
    ${ElseIf} $vyronStart == 0
      DeleteRegValue HKCU "${RUN_KEY}" "${RUN_NAME}"
    ${EndIf}
  !macroend
!endif

!macro customUnInstall
  ${IfNot} ${isUpdated}
    Delete "$DESKTOP\${SHORTCUT_NAME}.lnk"
    DeleteRegValue HKCU "${RUN_KEY}" "${RUN_NAME}"
  ${EndIf}
!macroend
