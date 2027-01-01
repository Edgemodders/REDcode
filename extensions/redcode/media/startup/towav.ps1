# The sound of a music or video file as a WAV of 48,000 samples a second, two channels, 16 bits, by Windows' own
# readers (MP3, AAC, M4A, MP4, WMA, FLAC, WAV). Nothing else is needed on the PC. Exit codes: 2, Windows cannot read
# the file or it has no sound; 1, anything else, with the reason as the last line.
param([Parameter(Mandatory)][string]$From, [Parameter(Mandatory)][string]$Folder, [Parameter(Mandatory)][string]$Name)
$ErrorActionPreference = "Stop"
try {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
  $null = [Windows.Storage.StorageFolder, Windows.Storage, ContentType = WindowsRuntime]
  $null = [Windows.Media.Transcoding.MediaTranscoder, Windows.Media.Transcoding, ContentType = WindowsRuntime]
  $null = [Windows.Media.Transcoding.PrepareTranscodeResult, Windows.Media.Transcoding, ContentType = WindowsRuntime]
  $null = [Windows.Media.MediaProperties.MediaEncodingProfile, Windows.Media.MediaProperties, ContentType = WindowsRuntime]
  $null = [Windows.Media.MediaProperties.AudioEncodingProperties, Windows.Media.MediaProperties, ContentType = WindowsRuntime]
  $ways = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq "AsTask" -and $_.GetParameters().Count -eq 1 }
  $asked = $ways | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq "IAsyncOperation``1" } | Select-Object -First 1
  $done = $ways | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq "IAsyncActionWithProgress``1" } | Select-Object -First 1
  function Wait-Result($operation, [type]$kind) { $task = $asked.MakeGenericMethod($kind).Invoke($null, @($operation)); $task.Wait(); $task.Result }

  $file = Wait-Result ([Windows.Storage.StorageFile]::GetFileFromPathAsync($From)) ([Windows.Storage.StorageFile])
  $into = Wait-Result ([Windows.Storage.StorageFolder]::GetFolderFromPathAsync($Folder)) ([Windows.Storage.StorageFolder])
  $to = Wait-Result ($into.CreateFileAsync($Name, [Windows.Storage.CreationCollisionOption]::ReplaceExisting)) ([Windows.Storage.StorageFile])
  $profile = [Windows.Media.MediaProperties.MediaEncodingProfile]::CreateWav([Windows.Media.MediaProperties.AudioEncodingQuality]::High)
  $profile.Audio = [Windows.Media.MediaProperties.AudioEncodingProperties]::CreatePcm(48000, 2, 16)
  $coder = New-Object Windows.Media.Transcoding.MediaTranscoder
  $ready = Wait-Result ($coder.PrepareFileTranscodeAsync($file, $to, $profile)) ([Windows.Media.Transcoding.PrepareTranscodeResult])
  if (-not $ready.CanTranscode) { [Console]::Out.WriteLine("$($ready.FailureReason)"); exit 2 }
  $work = $done.MakeGenericMethod([double]).Invoke($null, @($ready.TranscodeAsync()))
  $work.Wait()
  exit 0
} catch {
  $e = $_.Exception
  while ($e.InnerException) { $e = $e.InnerException }
  [Console]::Out.WriteLine($e.Message)
  exit 1
}
