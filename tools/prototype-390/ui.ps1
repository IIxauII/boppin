# PROTOTYPE for #390, never merged. Pictures of the desktop, and the browser's own windows read and pressed through
# Windows' accessibility. Reads a command a line (command|process|argument), answers with a line of JSON.
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Windows.Forms, System.Drawing
Add-Type @"
using System; using System.Runtime.InteropServices;
public class Front { [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow(); [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr w, out uint p); [DllImport("user32.dll")] public static extern bool SetProcessDPIAware(); [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y); [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint x, uint y, uint d, UIntPtr e); }
"@
[Front]::SetProcessDPIAware() | Out-Null
$ErrorActionPreference = "Stop"
$A = [System.Windows.Automation.AutomationElement]
$walker = [System.Windows.Automation.TreeWalker]::ControlViewWalker
function Nodes($process) {
  $script:found = New-Object System.Collections.ArrayList
  $ids = @(Get-Process -Name $process -ErrorAction SilentlyContinue | ForEach-Object Id)
  function Walk($node, $depth) {
    if ($script:found.Count -gt 900 -or $depth -gt 28) { return }
    $child = $walker.GetFirstChild($node)
    while ($child -ne $null) {
      try { [void]$script:found.Add(@{ node = $child; type = $child.Current.ControlType.ProgrammaticName.Replace("ControlType.", ""); name = $child.Current.Name; depth = $depth }); Walk $child ($depth + 1) } catch {}
      $child = $walker.GetNextSibling($child)
    }
  }
  $top = $walker.GetFirstChild($A::RootElement)
  while ($top -ne $null) {
    try { if ($ids -contains $top.Current.ProcessId) { [void]$script:found.Add(@{ node = $top; type = "WINDOW"; name = $top.Current.Name; depth = 0 }); Walk $top 1 } } catch {}
    $top = $walker.GetNextSibling($top)
  }
  return $script:found
}
while (($line = [Console]::In.ReadLine()) -ne $null) {
  $command, $process, $argument = $line.Split("|", 3)
  try {
    $answer = switch ($command) {
      "shot" {
        $b = [System.Windows.Forms.SystemInformation]::VirtualScreen
        $picture = New-Object System.Drawing.Bitmap $b.Width, $b.Height
        $g = [System.Drawing.Graphics]::FromImage($picture)
        $g.CopyFromScreen($b.Left, $b.Top, 0, 0, $picture.Size); $g.Dispose()
        $picture.Save($argument, [System.Drawing.Imaging.ImageFormat]::Png); $picture.Dispose()
        "ok"
      }
      "dump" { (Nodes $process | Where-Object { $_.name } | ForEach-Object { (" " * $_.depth) + $_.type + " " + $_.name }) -join "~~" }
      "press" {
        $hit = Nodes $process | Where-Object { $_.type -match "Button|CheckBox|ListItem|Hyperlink" -and $_.name -match $argument } | Select-Object -First 1
        if (-not $hit) { "nothing to press" } else {
          $p = $null
          if ($hit.node.TryGetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern, [ref]$p)) { $p.Toggle() }
          elseif ($hit.node.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern, [ref]$p)) { $p.Invoke() }
          else { $hit.node.SetFocus(); [System.Windows.Forms.SendKeys]::SendWait(" ") }
          "pressed " + $hit.type + " " + $hit.name
        }
      }
      "click" {
        $x, $y = $argument.Split(" ")
        [Front]::SetCursorPos([int]$x, [int]$y) | Out-Null; Start-Sleep -Milliseconds 100
        [Front]::mouse_event(2, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 60; [Front]::mouse_event(4, 0, 0, 0, [UIntPtr]::Zero)
        "clicked"
      }
      "clickname" {
        $hit = Nodes $process | Where-Object { $_.type -match "Button|CheckBox|ListItem|Hyperlink" -and $_.name -match $argument } | Select-Object -First 1
        if (-not $hit) { "nothing to press" } else {
          $r = $hit.node.Current.BoundingRectangle
          [Front]::SetCursorPos([int]($r.X + $r.Width / 2), [int]($r.Y + $r.Height / 2)) | Out-Null; Start-Sleep -Milliseconds 150
          [Front]::mouse_event(2, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 60; [Front]::mouse_event(4, 0, 0, 0, [UIntPtr]::Zero)
          "clicked " + $hit.type + " " + $hit.name + $(if ($hit.node.Current.IsEnabled) { "" } else { " (greyed out)" })
        }
      }
      "keys" { [System.Windows.Forms.SendKeys]::SendWait($argument); "ok" }
      "front" { $p = 0; [void][Front]::GetWindowThreadProcessId([Front]::GetForegroundWindow(), [ref]$p); (Get-Process -Id $p).ProcessName }
    }
    [Console]::Out.WriteLine((ConvertTo-Json -Compress @{ said = [string]$answer }))
  } catch { [Console]::Out.WriteLine((ConvertTo-Json -Compress @{ wrong = [string]$_ })) }
  [Console]::Out.Flush()
}
