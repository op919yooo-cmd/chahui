@echo off
rem Windows desktop build, uses the compiler that ships with Windows
cd /d "%~dp0"
if not exist out mkdir out
"%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /codepage:65001 /target:winexe /optimize+ /win32icon:icon.ico /r:System.Windows.Forms.dll /out:out\ChahuiSetup.exe Setup.cs
