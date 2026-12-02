<#
.SYNOPSIS
    Automated Daily Merge Script for playwright-offline-report-file.
.DESCRIPTION
    Safely merges progressive milestone branches (day-01 to day-30) into main one day at a time.
    Maintains status in .daily-progress.json and logs all actions to logs/daily-merge.log.
    Adheres to Local-First architecture: pushes to remote 'origin' if available, otherwise logs a warning and proceeds.
.PARAMETER DryRun
    Simulates the merge without modifying git history or updating state.
#>
[CmdletBinding()]
param(
    [switch]$DryRun
)

# Determine Repository Root and set working directory
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
Set-Location $RepoRoot

# Ensure logs directory exists
$LogDir = Join-Path $RepoRoot "logs"
if (-not (Test-Path $LogDir)) {
    New-Item -ItemType Directory -Path $LogDir -Force | Out-Null
}
$LogFile = Join-Path $LogDir "daily-merge.log"

function Write-Log {
    param(
        [Parameter(Mandatory = $true)]
        [string]$Message,
        [ValidateSet("INFO", "WARN", "ERROR", "SUCCESS")]
        [string]$Level = "INFO"
    )

    $timestamp = (Get-Date).ToString("yyyy-MM-dd HH:mm:ss")
    $logEntry = "[$timestamp] [$Level] $Message"

    $color = switch ($Level) {
        "INFO"    { "Cyan" }
        "WARN"    { "Yellow" }
        "ERROR"   { "Red" }
        "SUCCESS" { "Green" }
    }

    Write-Host $logEntry -ForegroundColor $color
    Add-Content -Path $LogFile -Value $logEntry -Encoding UTF8
}

function Invoke-Git {
    param(
        [Parameter(Mandatory = $true)]
        [string]$Arguments
    )

    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = "git.exe"
    $psi.Arguments = $Arguments
    $psi.WorkingDirectory = $RepoRoot
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError = $true
    $psi.UseShellExecute = $false
    $psi.CreateNoWindow = $true

    $proc = [System.Diagnostics.Process]::Start($psi)
    $stdout = $proc.StandardOutput.ReadToEnd()
    $stderr = $proc.StandardError.ReadToEnd()
    $proc.WaitForExit()

    $combined = ($stdout + "`n" + $stderr).Trim()

    return [PSCustomObject]@{
        ExitCode = $proc.ExitCode
        Output   = $combined
        StdOut   = $stdout.Trim()
        StdErr   = $stderr.Trim()
    }
}

Write-Log "==========================================================" -Level "INFO"
Write-Log "Starting daily merge routine for playwright-offline-report-file" -Level "INFO"

# Step 1: Check Working Tree Cleanliness
Write-Log "Verifying git working tree cleanliness..." -Level "INFO"
$statusRes = Invoke-Git "status --porcelain"
if ($statusRes.ExitCode -ne 0) {
    Write-Log "Failed to check git status: $($statusRes.Output)" -Level "ERROR"
    exit 1
}

if (-not [string]::IsNullOrWhiteSpace($statusRes.Output)) {
    Write-Log "Working tree is dirty or has uncommitted changes:`n$($statusRes.Output)" -Level "ERROR"
    Write-Log "Please commit or stash your changes before running auto-daily-merge." -Level "ERROR"
    exit 1
}
Write-Log "Working tree is clean." -Level "SUCCESS"

# Step 2: Read and Validate State File
$ProgressFile = Join-Path $RepoRoot ".daily-progress.json"
if (-not (Test-Path $ProgressFile)) {
    Write-Log "Progress file '$ProgressFile' not found. Initializing default state..." -Level "WARN"
    $initialState = [PSCustomObject]@{
        CurrentDay       = 1
        TotalDays        = 30
        LastMergedBranch = $null
        LastMergedDate   = $null
    }
    $utf8NoBom = [System.Text.UTF8Encoding]::new($false)
    [System.IO.File]::WriteAllText($ProgressFile, ($initialState | ConvertTo-Json -Depth 5), $utf8NoBom)
}

try {
    $progressRaw = Get-Content -Path $ProgressFile -Raw -Encoding UTF8
    $progress = $progressRaw | ConvertFrom-Json
} catch {
    Write-Log "Failed to parse progress file '$ProgressFile': $_" -Level "ERROR"
    exit 1
}

$currentDay = [int]$progress.CurrentDay
$totalDays = [int]$progress.TotalDays

Write-Log "Current Progress: Day $currentDay / Total $totalDays" -Level "INFO"

if ($currentDay -gt $totalDays) {
    Write-Log "All $totalDays milestone branches have already been merged into main. Nothing to merge." -Level "SUCCESS"
    Write-Log "==========================================================" -Level "INFO"
    exit 0
}

# Step 3: Identify Target Branch
$targetBranch = "day-{0:D2}" -f $currentDay
Write-Log "Target milestone branch for today: $targetBranch" -Level "INFO"

# Verify branch exists locally
$branchRes = Invoke-Git "branch --list $targetBranch"
if ($branchRes.ExitCode -ne 0 -or [string]::IsNullOrWhiteSpace($branchRes.Output)) {
    Write-Log "Milestone branch '$targetBranch' does not exist in local repository." -Level "ERROR"
    exit 1
}

# Step 4: Checkout Main Branch
Write-Log "Checking out 'main' branch..." -Level "INFO"
$checkoutRes = Invoke-Git "checkout main"
if ($checkoutRes.ExitCode -ne 0) {
    Write-Log "Failed to checkout main branch: $($checkoutRes.Output)" -Level "ERROR"
    exit 1
}

# Dry-run handling
if ($DryRun) {
    Write-Log "[DRY-RUN] Pre-merge simulation successful." -Level "WARN"
    Write-Log "[DRY-RUN] Target branch: $targetBranch" -Level "WARN"
    Write-Log "[DRY-RUN] Command to execute: git merge --no-ff $targetBranch -m `"feat: release milestone $targetBranch into main`"" -Level "WARN"
    Write-Log "[DRY-RUN] Remote push simulation: Checks for 'origin' and pushes main if online." -Level "WARN"
    Write-Log "[DRY-RUN] State file update simulation: CurrentDay advances to $($currentDay + 1)." -Level "WARN"
    Write-Log "Dry-Run completed with 0 errors." -Level "SUCCESS"
    Write-Log "==========================================================" -Level "INFO"
    exit 0
}

# Step 5: Execute Non-Fast-Forward Merge
$mergeMessage = "feat: release milestone $targetBranch into main"
Write-Log "Merging $targetBranch into main (--no-ff)..." -Level "INFO"
$mergeRes = Invoke-Git "merge --no-ff $targetBranch -m `"$mergeMessage`""

if ($mergeRes.ExitCode -ne 0) {
    Write-Log "Merge failed with error code $($mergeRes.ExitCode). Output:`n$($mergeRes.Output)" -Level "ERROR"
    Write-Log "Aborting merge to return working tree to clean state..." -Level "WARN"
    Invoke-Git "merge --abort" | Out-Null
    exit 1
}
Write-Log "Merge of $targetBranch into main completed successfully." -Level "SUCCESS"

# Step 6: Check Git Remote and Push (Local-First Architecture)
Write-Log "Checking for configured git remotes..." -Level "INFO"
$remoteRes = Invoke-Git "remote"
if ($remoteRes.Output -match "\borigin\b") {
    Write-Log "Remote 'origin' detected. Pushing main branch to origin..." -Level "INFO"
    $pushRes = Invoke-Git "push origin main"
    if ($pushRes.ExitCode -ne 0) {
        Write-Log "Warning: Could not push to remote origin (offline or remote unreachable). Continuing in Local-First mode. Details: $($pushRes.Output)" -Level "WARN"
    } else {
        Write-Log "Successfully pushed main branch to origin." -Level "SUCCESS"
    }
} else {
    Write-Log "Notice: Remote 'origin' is not configured. Running in Local-First offline mode as intended." -Level "WARN"
}

# Step 7: Update State File
$progress.LastMergedBranch = $targetBranch
$progress.LastMergedDate = (Get-Date).ToString("yyyy-MM-dd HH:mm:ss")
$progress.CurrentDay = $currentDay + 1

$updatedJson = $progress | ConvertTo-Json -Depth 5
$utf8NoBom = [System.Text.UTF8Encoding]::new($false)
[System.IO.File]::WriteAllText($ProgressFile, $updatedJson, $utf8NoBom)

Write-Log "State updated in .daily-progress.json (Next Day: $($progress.CurrentDay))." -Level "SUCCESS"
Write-Log "Milestone $targetBranch successfully released into main!" -Level "SUCCESS"
Write-Log "==========================================================" -Level "INFO"
exit 0
