; Per user, no administrator. Settings are kept when uninstalling.
Unicode true
!include "MUI2.nsh"
Name "VYRON Native (preview)"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\VYRON Native"
RequestExecutionLevel user
SetCompressor /SOLID lzma
!define UNINSTALL "Software\Microsoft\Windows\CurrentVersion\Uninstall\VYRONNative"
!define MUI_ICON "${ICON}"
!define MUI_FINISHPAGE_RUN "$INSTDIR\VYRON-Native.exe"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

Section
  nsExec::Exec '"$SYSDIR\taskkill.exe" /F /IM VYRON-Native.exe'
  Sleep 500
  SetOutPath "$INSTDIR"
  File /r "${APPDIR}\*.*"
  CreateShortcut "$SMPROGRAMS\VYRON Native.lnk" "$INSTDIR\VYRON-Native.exe"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  WriteRegStr HKCU "${UNINSTALL}" "DisplayName" "VYRON Native (preview)"
  WriteRegStr HKCU "${UNINSTALL}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINSTALL}" "Publisher" "URUK ARC-7"
  WriteRegStr HKCU "${UNINSTALL}" "DisplayIcon" "$INSTDIR\VYRON-Native.exe"
  WriteRegStr HKCU "${UNINSTALL}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
SectionEnd

Section "Uninstall"
  nsExec::Exec '"$SYSDIR\taskkill.exe" /F /IM VYRON-Native.exe'
  Sleep 500
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "VYRONNative"
  DeleteRegKey HKCU "${UNINSTALL}"
  Delete "$SMPROGRAMS\VYRON Native.lnk"
  RMDir /r "$INSTDIR" ; a fixed folder that only this installer writes to
SectionEnd
