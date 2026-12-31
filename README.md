# PP Man Studio

A local Windows music studio for recording guitar and vocals, arranging lyrics, and making tracks with ACE-Step 1.5 Turbo.

## Get started

Use Windows 10 or 11 x64 with a recent NVIDIA driver, at least 4 GB dedicated VRAM, 16 GB RAM recommended and about 35 GB free. Open PowerShell and paste this line.

```powershell
& ([scriptblock]::Create((Invoke-RestMethod https://raw.githubusercontent.com/MrDirtyDaniel/PP-Man-Studio/main/Download.ps1)))
```

This runs [the downloader](Download.ps1) and opens the PP Man Studio folder in your Windows user folder. It uses portable Git if needed. No administrator rights, GitHub login or Hugging Face login required.

1. Double-click **RUN ME TO INSTALL.bat** once. Press Enter for the recommended model. Keep the window open until it says "I'm all done!"
2. Share **Tell Daniel.txt** with Daniel if you want help. It contains your hardware and model names. Nothing is sent automatically.
3. Double-click **RUN ME TO START.bat**. Wait for your browser to open. Choose a local nickname and try **Examples** or **Record**.
4. To stop, close the terminal. Before updating, close Studio and double-click **CLICK ME TO UPDATE.bat**. Keep the folder in place.

Read the [recording guide](Guitar%20and%20voice.txt) or [setup instructions](README.txt). The updater fetches main and only fast-forwards unmodified installations. It rebuilds the interface when needed. Your model weights, library, recordings and settings stay local. Use the command above to get a Git checkout. GitHub's Download ZIP omits update history.

## Credits

PP Man Studio downloads [ACE-Step 1.5](https://github.com/ACE-Music/ACE-Step-1.5) and [ACE-Step UI](https://github.com/fspecii/ace-step-ui) during installation. The original projects and model weights retain their respective licenses.
