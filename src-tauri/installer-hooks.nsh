; Tauri NSIS hooks: wire up / tear down the .md association and context menu.
; The app does the registry work itself (src/assoc.rs), so the portable exe,
; the in-app Settings and the installer all behave the same.
; $IsUpdate / $PassiveMode come from installer-template.nsi.

!macro NSIS_HOOK_PREINSTALL
  ; The app was called "Markdown Viewer" before: remove that install (files,
  ; shortcuts, its registry entries) so only Aime Markdown remains.
  ReadRegStr $R8 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Markdown Viewer" "InstallLocation"
  ${If} $R8 != ""
    ; InstallLocation is stored in quotes.
    StrCpy $R9 $R8 1
    ${If} $R9 == '"'
      StrCpy $R8 $R8 -1 1
    ${EndIf}
    ${If} ${FileExists} "$R8\uninstall.exe"
      DetailPrint "Removing the old Markdown Viewer..."
      ExecWait '"$R8\uninstall.exe" /S _?=$R8'
      Delete "$R8\uninstall.exe"
      RMDir "$R8"
    ${EndIf}
  ${EndIf}
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ${If} $IsUpdate = 1
    ; Update: refresh paths only, keep whatever default app the user chose.
    ExecWait '"$INSTDIR\${MAINBINARYNAME}.exe" --register --silent'
  ${Else}
    ExecWait '"$INSTDIR\${MAINBINARYNAME}.exe" --register --default --silent'
    ; Windows 10/11 require the user to confirm the default app once.
    ${IfNot} ${Silent}
    ${AndIf} $PassiveMode <> 1
      MessageBox MB_OK|MB_ICONINFORMATION "Almost done!$\r$\n$\r$\nTo open .md files with ${PRODUCTNAME} by double-clicking, Windows asks you to confirm once.$\r$\n$\r$\nIf Windows asks which app to use, choose ${PRODUCTNAME} and click $\"Always$\"."
      ExecWait '"$INSTDIR\${MAINBINARYNAME}.exe" --choose-default'
    ${EndIf}
  ${EndIf}
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  ExecWait '"$INSTDIR\${MAINBINARYNAME}.exe" --unregister --silent'
!macroend
