@echo off
rem Swarm CLI entry: .\swarm.cmd <command>
set PYTHONUTF8=1
py -3 "%~dp0tools\swarm\swarm.py" %*
