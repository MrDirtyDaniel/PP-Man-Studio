PP Man Studio for Windows 10/11 x64 (NVIDIA)
=============================================
Use a recent NVIDIA driver, 16 GB or more RAM and about 35 GB free.
Use an internal NTFS drive and a short folder path. Internet required for setup.
This package downloads software and public model weights. No Hugging Face login needed.

1. Open the PP Man Studio folder that the download command created.
2. Double-click RUN ME TO INSTALL.bat. Review the GPU name and press Enter for automatic
   setup. Leave the window open until it says "I'm all done!". Downloads are several GB.
3. Send Daniel the contents of Tell Daniel.txt. This includes your hardware
   specs and installed model names. The installer never sends it for you.
4. Double-click RUN ME TO START.bat for PP Man Studio at http://127.0.0.1:3000. First startup may take several minutes.
   If no browser opens, visit http://127.0.0.1:3000 once the server is ready.
   When asked for a username, type a nickname like MusicFan and continue.
   This is a local profile. No email, password or Hugging Face token is needed.
5. In Create, open Studio > Examples. Click Use example on a song you like.
   Edit the style or lyrics, then click Create. Studio > Learn has more tips.
   Use Builder to arrange verses and choruses. Click Use lyrics to apply edits.
6. Close the terminal window to stop the app and release GPU memory.

RUN ME TO START.bat starts both interfaces. Gradio is available at http://127.0.0.1:7860.
Use Gradio.bat instead for Gradio alone. Close the launcher before switching
or reinstalling. Keep ports 3000, 3001 and 7860 free. The installer downloads
a private Node.js runtime and builds the UI. No system Node or Git needed.

Turbo generates audio on every tier. The optional planner helps turn prompts
into song structure and lyrics. Automatic choices use GPU 0 total VRAM.
4 to under 6 GB    No planner (limited memory, short clips recommended)
6 to under 12 GB   0.6B
12 to under 24 GB  1.7B
24 GB and up       4B
Capacity is rounded to the nearest GB. Actual free memory varies.
Use Enter for automatic selection or type a listed choice such as None.

Trouble? Close games and other AI apps. Try batch size 1 and shorter clips.
Run RUN ME TO INSTALL.bat again to retry interrupted downloads or select a smaller
planner. Earlier downloads stay on disk. Keep the folder in its original
location. To relocate, extract a fresh copy and reinstall. To uninstall,
save any outputs you want, close the terminal and delete the install folder.

Project and license information: https://github.com/ACE-Music/ACE-Step-1.5
Models: https://huggingface.co/ACE-Step
Python installer: https://github.com/astral-sh/uv

UI: https://github.com/fspecii/ace-step-ui

For microphone recording, open Guitar and voice.txt.

To update, close Studio and double-click CLICK ME TO UPDATE.bat.
