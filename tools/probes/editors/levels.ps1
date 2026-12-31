# How loud one program is, over time: a number from 0 to 1 every 50 ms, from Windows' own volume meter. It reads no sound.
# powershell -NoProfile -File levels.ps1 -Name Cyberpunk2077 -Seconds 60 -Out levels.csv
# Then it prints a row per second (the loudest number in each fifth of it), to compare with a sound's known rhythm.
param([string]$Name = "Cyberpunk2077", [int]$Seconds = 30, [string]$Out = "")
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public static class Meter {
  [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class Devices { }
  [Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IDevices { [PreserveSig] int EnumAudioEndpoints(int flow, int mask, out IDeviceList list); [PreserveSig] int GetDefaultAudioEndpoint(int flow, int role, out IDevice device); }
  [Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IDeviceList { [PreserveSig] int GetCount(out int count); [PreserveSig] int Item(int i, out IDevice device); }
  [Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IDevice { [PreserveSig] int Activate(ref Guid id, int context, IntPtr args, [MarshalAs(UnmanagedType.IUnknown)] out object made); }
  [Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IManager { [PreserveSig] int A(); [PreserveSig] int B(); [PreserveSig] int GetSessionEnumerator(out ISessions sessions); }
  [Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface ISessions { [PreserveSig] int GetCount(out int count); [PreserveSig] int GetSession(int i, [MarshalAs(UnmanagedType.IUnknown)] out object session); }
  [Guid("BFB7FF88-7239-4FC9-8FA2-07C950BE9C6D"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IControl {
    [PreserveSig] int A(); [PreserveSig] int B(); [PreserveSig] int C(); [PreserveSig] int D(); [PreserveSig] int E(); [PreserveSig] int F(); [PreserveSig] int G(); [PreserveSig] int H(); [PreserveSig] int I();
    [PreserveSig] int J(); [PreserveSig] int K(); [PreserveSig] int GetProcessId(out int id);
  }
  [Guid("C02216F6-8C67-4B5B-9D00-D008E73E0064"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMeter { [PreserveSig] int GetPeakValue(out float peak); }
  static List<IMeter> meters = new List<IMeter>();
  public static int Find(int[] ids) {
    meters.Clear();
    IDeviceList list; int devices;
    ((IDevices)new Devices()).EnumAudioEndpoints(0, 1, out list);
    list.GetCount(out devices);
    for (int d = 0; d < devices; d++) {
      IDevice device; object made; ISessions sessions; int count; Guid id = typeof(IManager).GUID;
      list.Item(d, out device);
      if (device.Activate(ref id, 23, IntPtr.Zero, out made) != 0) continue;
      if (((IManager)made).GetSessionEnumerator(out sessions) != 0) continue;
      sessions.GetCount(out count);
      for (int i = 0; i < count; i++) {
        object session; int process;
        if (sessions.GetSession(i, out session) != 0) continue;
        ((IControl)session).GetProcessId(out process);
        if (Array.IndexOf(ids, process) >= 0) meters.Add((IMeter)session);
      }
    }
    return meters.Count;
  }
  public static float Peak() { float most = 0, p; foreach (var m in meters) if (m.GetPeakValue(out p) == 0 && p > most) most = p; return most; }
}
'@
$ids = @(Get-Process -Name $Name -ErrorAction SilentlyContinue | ForEach-Object { $_.Id })
if (!$ids.Count) { "No program named $Name is running."; exit 1 }
$n = [Meter]::Find([int[]]$ids)
if (!$n) { "$Name has no sound open."; exit 1 }
$clock = [Diagnostics.Stopwatch]::StartNew(); $all = New-Object Collections.Generic.List[string]; $row = New-Object 'double[]' 5; $second = 0
"$Name, $n sound stream(s). Second: the loudest in each fifth of it"
while ($clock.Elapsed.TotalSeconds -lt $Seconds) {
  $t = $clock.Elapsed.TotalSeconds; $p = [Meter]::Peak()
  $all.Add(("{0:0.000},{1:0.0000}" -f $t, $p))
  if ([math]::Floor($t) -ne $second) { "{0,4}: {1}" -f $second, (($row | ForEach-Object { "{0:0.00}" -f $_ }) -join "  "); $row = New-Object 'double[]' 5; $second = [math]::Floor($t) }
  $i = [math]::Min(4, [math]::Floor(($t - $second) * 5)); if ($p -gt $row[$i]) { $row[$i] = $p }
  Start-Sleep -Milliseconds 50
}
if ($Out) { [IO.File]::WriteAllLines($Out, $all) }
