# Reads the window of the RAD Video Tools that REDcode started (src/rad.ts) and says how far they are. They never end by
# themselves: this closes their window when it says Done!, and an error box once it is read. Only that one process is touched.
param([Parameter(Mandatory = $true)][int]$ToolId)
$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
Add-Type @"
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
public static class RadWindows {
  delegate bool Each(IntPtr window, IntPtr more);
  [DllImport("user32.dll")] static extern bool EnumWindows(Each each, IntPtr more);
  [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr window, Each each, IntPtr more);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint process);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowTextW(IntPtr window, StringBuilder text, int size);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassNameW(IntPtr window, StringBuilder text, int size);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr SendMessageTimeoutW(IntPtr window, uint message, IntPtr size, StringBuilder text, uint how, uint wait, out IntPtr result);
  [DllImport("user32.dll")] static extern bool PostMessageW(IntPtr window, uint message, IntPtr a, IntPtr b);
  static string Title(IntPtr w) { var s = new StringBuilder(256); GetWindowTextW(w, s, 256); return s.ToString(); }
  static string Class(IntPtr w) { var s = new StringBuilder(64); GetClassNameW(w, s, 64); return s.ToString(); }
  public static void Close(IntPtr w) { PostMessageW(w, 0x10, IntPtr.Zero, IntPtr.Zero); }
  /** Each window of the process: whether it is a dialog, its handle, and its words. */
  public static List<object[]> Of(uint process) {
    var found = new List<object[]>();
    EnumWindows((w, m) => {
      uint p;
      GetWindowThreadProcessId(w, out p);
      if (p != process) return true;
      if (Class(w) != "#32770") { found.Add(new object[] { false, w, Title(w) }); return true; }
      var words = new List<string>();
      EnumChildWindows(w, (c, n) => {
        if (Class(c).ToLowerInvariant() != "static") return true;
        var s = new StringBuilder(600);
        IntPtr r;
        SendMessageTimeoutW(c, 0x0D, (IntPtr)600, s, 2, 500, out r);
        if (s.Length > 0) words.Add(s.ToString());
        return true;
      }, IntPtr.Zero);
      found.Add(new object[] { true, w, string.Join(" ", words) });
      return true;
    }, IntPtr.Zero);
    return found;
  }
}
"@
$last = ""
$empty = 0
while (Get-Process -Id $ToolId -ErrorAction SilentlyContinue) {
  foreach ($w in [RadWindows]::Of($ToolId)) {
    $dialog, $handle, $words = $w
    if ($dialog) {
      # Its words can come a moment after the box.
      if (-not $words -and ++$empty -lt 20) { continue }
      $say = "says " + ($words -replace "\s+", " ").Trim()
      if ($words -and $say -ne $last) { Write-Output $say; $last = $say }
      [RadWindows]::Close($handle)
    } elseif ($words -match " - Done!$") {
      [RadWindows]::Close($handle)
    } elseif ($words -match "^(\d+)%") {
      $say = "percent " + $Matches[1]
      if ($say -ne $last) { Write-Output $say; $last = $say }
    }
  }
  Start-Sleep -Milliseconds 200
}
