@echo off
REM Williams Refrigeration landing pages - local preview server
REM Double-click this file, then open http://localhost:8765 in your browser.
cd /d "%~dp0"
set PORT=8765
echo.
echo  Williams Refrigeration - Product Launch Landing Pages
echo  -----------------------------------------------------
echo  Home:              http://localhost:%PORT%/
echo  Holding Cabinets:  http://localhost:%PORT%/holding-cabinets.html
echo  Drop-In Series:    http://localhost:%PORT%/drop-in-series.html
echo.
echo  Press Ctrl+C to stop the server.
echo.
start "" "http://localhost:%PORT%/"
where python >nul 2>nul && (python -m http.server %PORT% & goto :eof)
where py >nul 2>nul && (py -m http.server %PORT% & goto :eof)
where npx >nul 2>nul && (npx --yes http-server -p %PORT% -c-1 & goto :eof)
echo Python or Node.js was not found. You can still open index.html directly by double-clicking it.
pause
