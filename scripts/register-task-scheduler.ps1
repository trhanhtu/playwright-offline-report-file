<#
.SYNOPSIS
    Registers Windows Scheduled Task for Playwright Offline Report daily merge.
.DESCRIPTION
    Creates or updates a Scheduled Task named 'GitDailyMerge-PlaywrightOfflineReport'
    scheduled to execute every night at 21:00 (9:00 PM).
    Configures resilient settings: StartWhenAvailable, AllowStartIfOnBatteries, DontStopIfGoingOnBatteries.
#>
[CmdletBinding()]
param(
    [string]$TaskName = "GitDailyMerge-PlaywrightOfflineReport",
    [string]$ExecutionTime = "21:00"
)

$ErrorActionPreference = "Stop"

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$TargetScript = Join-Path $RepoRoot "scripts\auto-daily-merge.ps1"

if (-not (Test-Path $TargetScript)) {
    Write-Error "Target script not found at expected path: $TargetScript"
    exit 1
}

Write-Host "Registering Scheduled Task: $TaskName" -ForegroundColor Cyan
Write-Host "Repository Root: $RepoRoot" -ForegroundColor DarkGray
Write-Host "Target Script:   $TargetScript" -ForegroundColor DarkGray
Write-Host "Execution Time:  $ExecutionTime daily" -ForegroundColor DarkGray

# 1. Define Task Action
$Action = New-ScheduledTaskAction `
    -Execute "powershell.exe" `
    -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$TargetScript`"" `
    -WorkingDirectory $RepoRoot

# 2. Define Task Trigger (Daily at specified time, e.g. 21:00)
$TriggerTime = [datetime]::ParseExact($ExecutionTime, "HH:mm", [System.Globalization.CultureInfo]::InvariantCulture)
$Trigger = New-ScheduledTaskTrigger -Daily -At $TriggerTime

# 3. Define Resilient Settings
# StartWhenAvailable: Run task as soon as possible after scheduled time if computer was off/asleep
# AllowStartIfOnBatteries: Run even if laptop is on battery
# DontStopIfGoingOnBatteries: Do not abort if switched to battery during run
$Settings = New-ScheduledTaskSettingsSet `
    -StartWhenAvailable `
    -AllowStartIfOnBatteries `
    -DontStopIfGoingOnBatteries

# 4. Register Scheduled Task
try {
    $registeredTask = Register-ScheduledTask `
        -TaskName $TaskName `
        -Action $Action `
        -Trigger $Trigger `
        -Settings $Settings `
        -Description "Daily automated git merge from day-XX milestone branches into main for playwright-offline-report-file" `
        -Force

    Write-Host "`nTask '$TaskName' registered successfully!" -ForegroundColor Green

    # Display task verification info
    $taskInfo = Get-ScheduledTaskInfo -TaskName $TaskName -ErrorAction SilentlyContinue
    if ($taskInfo) {
        Write-Host "Task State:     $($registeredTask.State)" -ForegroundColor Green
        Write-Host "Next Run Time:  $($taskInfo.NextRunTime)" -ForegroundColor Green
    }
} catch {
    Write-Error "Failed to register scheduled task: $_"
    exit 1
}
