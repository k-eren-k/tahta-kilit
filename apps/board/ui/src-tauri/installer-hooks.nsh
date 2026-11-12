!macro NSIS_HOOK_POSTINSTALL
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "SmartboardLock"
  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Run" "TahtaKilit" '"$INSTDIR\${MAINBINARYNAME}.exe"'
  Exec '"$INSTDIR\${MAINBINARYNAME}.exe"'
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  DeleteRegValue HKLM "Software\Microsoft\Windows\CurrentVersion\Run" "TahtaKilit"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "SmartboardLock"
!macroend
