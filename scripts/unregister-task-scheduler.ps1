<#
.SYNOPSIS
    Unregisters Windows Scheduled Task for Playwright Offline Report daily merge.
.DESCRIPTION
    Safely removes the Scheduled Task named 'GitDailyMerge-PlaywrightOfflineReport'
    from Windows Task Scheduler.
#>
[CmdletBinding()]
param(
    [string]$TaskName = "GitDailyMerge-PlaywrightOfflineReport"
)

$ErrorActionPreference = "Stop"

Write-Host "Checking for scheduled task: $TaskName..." -ForegroundColor Cyan

$existingTask = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue

if ($existingTask) {
    try {
        Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
        Write-Host "Scheduled task '$TaskName' has been successfully unregistered." -ForegroundColor Green
    } catch {
        Write-Error "Failed to unregister scheduled task '$TaskName': $_"
        exit 1
    }
} else {
    Write-Host "Scheduled task '$TaskName' does not exist. Nothing to unregister." -ForegroundColor Yellow
}
